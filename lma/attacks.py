"""
Dolev-Yao style attack experiments. The adversary fully controls the
channel: it can record, replay, drop, modify, reorder and inject messages,
and can open any number of sessions with honest parties, but does not
know the pre-shared key K.

Every experiment returns the number of trials and the number of trials in
which the adversary succeeded (an honest party accepted a forged peer).
"""
from __future__ import annotations

import hashlib
import hmac
import os
import random
import struct
import time
from dataclasses import replace

from .protocol import (M1, M2, M3, AuthError, Device, Server, Variant,
                       handshake, NONCE_LEN)

ID_D = b"DEV00001"
ID_S = b"GATEWAY1"


def fresh_pair(v: Variant, key: bytes | None = None):
    k = key or os.urandom(32)
    return Device(ID_D, ID_S, k, v), Server(ID_S, {ID_D: k}, v)


def _accepts(fn) -> bool:
    try:
        fn()
        return True
    except AuthError:
        return False


# A1 ------------------------------------------------------------------------
def replay_to_server(v: Variant, trials: int) -> dict:
    """Record a complete honest run, then replay its M1 and M3 to the server."""
    wins = 0
    for _ in range(trials):
        dev, srv = fresh_pair(v)
        m1 = dev.start(); m2 = srv.on_m1(m1); m3 = dev.on_m2(m2); srv.on_m3(m3)
        before = srv.authenticated.get(ID_D, 0)
        srv.on_m1(m1)                      # adversary replays M1
        if _accepts(lambda: srv.on_m3(m3)) and srv.authenticated[ID_D] > before:
            wins += 1
    return {"trials": trials, "successes": wins}


# A2 ------------------------------------------------------------------------
def replay_to_device(v: Variant, trials: int) -> dict:
    """Adversary replays a recorded M2 to the device in a new session."""
    wins = 0
    for _ in range(trials):
        dev, srv = fresh_pair(v)
        m1 = dev.start(); m2 = srv.on_m1(m1); dev.on_m2(m2)
        dev.start()                        # new honest session by the device
        if _accepts(lambda: dev.on_m2(m2)):
            wins += 1
    return {"trials": trials, "successes": wins}


# A3 ------------------------------------------------------------------------
def reflection(v: Variant, trials: int) -> dict:
    """Adversary impersonates D: sends M1 with its own nonce, receives the
    server's tag T_S and reflects it back as T_D."""
    wins = 0
    for _ in range(trials):
        _, srv = fresh_pair(v)
        m2 = srv.on_m1(M1(ID_D, os.urandom(NONCE_LEN)))
        if _accepts(lambda: srv.on_m3(M3(ID_D, m2.t_s))):
            wins += 1
    return {"trials": trials, "successes": wins}


# A4 ------------------------------------------------------------------------
def forgery_guess(v: Variant, trials: int) -> dict:
    """Online forgery: adversary impersonates D with a random tag."""
    wins = 0
    _, srv = fresh_pair(v)
    for _ in range(trials):
        srv.on_m1(M1(ID_D, os.urandom(NONCE_LEN)))
        if _accepts(lambda: srv.on_m3(M3(ID_D, os.urandom(v.tag_len)))):
            wins += 1
    return {"trials": trials, "successes": wins,
            "theoretical": trials / 2 ** (8 * v.tag_len)}


def server_forgery_guess(v: Variant, trials: int) -> dict:
    """Adversary impersonates S to the device with a random tag."""
    wins = 0
    dev, _ = fresh_pair(v)
    for _ in range(trials):
        dev.start()
        if _accepts(lambda: dev.on_m2(M2(ID_S, os.urandom(NONCE_LEN),
                                         os.urandom(v.tag_len)))):
            wins += 1
    return {"trials": trials, "successes": wins}


# A5 ------------------------------------------------------------------------
def _flip(b: bytes, rng: random.Random) -> bytes:
    i = rng.randrange(len(b) * 8)
    ba = bytearray(b); ba[i // 8] ^= 1 << (i % 8)
    return bytes(ba)


def mitm_modification(v: Variant, trials: int, seed: int = 7) -> dict:
    """Flip one random bit in one random field of one random message and
    check whether both parties still complete with matching keys."""
    rng = random.Random(seed)
    fields = [("M1", "n_d"), ("M1", "id_d"), ("M2", "n_s"), ("M2", "t_s"),
              ("M2", "id_s"), ("M3", "t_d")]
    per_field = {f"{m}.{f}": [0, 0] for m, f in fields}
    undetected = 0
    for _ in range(trials):
        dev, srv = fresh_pair(v)
        msg, fld = rng.choice(fields)
        key = f"{msg}.{fld}"
        per_field[key][0] += 1
        ok = True
        try:
            m1 = dev.start()
            if msg == "M1":
                m1 = replace(m1, **{fld: _flip(getattr(m1, fld), rng)})
            m2 = srv.on_m1(m1)
            if msg == "M2":
                m2 = replace(m2, **{fld: _flip(getattr(m2, fld), rng)})
            m3 = dev.on_m2(m2)
            if msg == "M3":
                m3 = replace(m3, **{fld: _flip(getattr(m3, fld), rng)})
            sk = srv.on_m3(m3)
            ok = sk == dev.session_key
        except AuthError:
            ok = False
        if ok:
            undetected += 1
            per_field[key][1] += 1
    return {"trials": trials, "undetected": undetected,
            "per_field": {k: {"trials": a, "undetected": b}
                          for k, (a, b) in per_field.items()}}


# A6 ------------------------------------------------------------------------
def session_key_uniqueness(v: Variant, trials: int) -> dict:
    """Fresh session keys for every run with the same long-term key."""
    dev, srv = fresh_pair(v)
    keys = {handshake(dev, srv) for _ in range(trials)}
    return {"trials": trials, "unique_keys": len(keys)}


# A7 ------------------------------------------------------------------------
class OnePassTimestamp:
    """Baseline used by many IoT schemes: D -> S : ID, ts, HMAC(K, ID|ts).
    The server accepts if |now - ts| <= window. No replay cache."""

    def __init__(self, k: bytes, window: float, cache: bool = False):
        self.k, self.window, self.cache = k, window, cache
        self.seen = set()

    def make(self, now: float):
        ts = struct.pack(">d", now)
        return ID_D, ts, hmac.new(self.k, ID_D + ts, hashlib.sha256).digest()

    def verify(self, msg, now: float) -> bool:
        idd, ts, t = msg
        if abs(now - struct.unpack(">d", ts)[0]) > self.window:
            return False
        if not hmac.compare_digest(t, hmac.new(self.k, idd + ts, hashlib.sha256).digest()):
            return False
        if self.cache:
            if ts in self.seen:
                return False
            self.seen.add(ts)
        return True


def timestamp_replay(trials: int, window: float = 2.0, cache: bool = False,
                     seed: int = 11) -> dict:
    """Replay a captured one-pass message after a random delay in [0, 2w]."""
    rng = random.Random(seed)
    wins = 0
    for _ in range(trials):
        s = OnePassTimestamp(os.urandom(32), window, cache)
        t0 = 1_700_000_000.0
        msg = s.make(t0)
        s.verify(msg, t0)                         # honest delivery
        delay = rng.uniform(0, 2 * window)
        if s.verify(msg, t0 + delay):
            wins += 1
    return {"trials": trials, "successes": wins, "window_s": window,
            "cache": cache}


# ---------------------------------------------------------------------------
def variants():
    full = Variant()
    return {
        "LMA-HN (full)": full,
        "no server nonce": replace(full, name="no-NS", server_nonce=False),
        "no device nonce": replace(full, name="no-ND", device_nonce=False),
        "no direction labels": replace(full, name="no-labels", direction_labels=False),
    }


def run_all(n: int = 2000) -> dict:
    out = {}
    for name, v in variants().items():
        out[name] = {
            "replay_to_server": replay_to_server(v, n),
            "replay_to_device": replay_to_device(v, n),
            "reflection": reflection(v, n),
            "device_impersonation": forgery_guess(v, n),
            "server_impersonation": server_forgery_guess(v, n),
            "mitm_bitflip": mitm_modification(v, n),
        }
    out["session_key_uniqueness"] = session_key_uniqueness(Variant(), n)
    # Brute-force model validation with truncated tags
    out["truncated_tag_forgery"] = {
        f"{8*L}-bit": forgery_guess(replace(Variant(), tag_len=L), trials)
        for L, trials in [(1, 200_000), (2, 400_000), (16, 200_000)]
    }
    out["timestamp_baseline"] = {
        "no_cache": timestamp_replay(n, cache=False),
        "with_cache": timestamp_replay(n, cache=True),
    }
    return out
