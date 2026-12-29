"""
LMA-HN: Lightweight Mutual Authentication using HMAC and Nonces.

Three-message challenge-response protocol between a constrained device D
and a server/gateway S that share a long-term pre-shared key K.

  M1  D -> S : ID_D, N_D
  M2  S -> D : ID_S, N_S, T_S = HMAC(K_a, "S2D" | ID_S | ID_D | N_D | N_S)
  M3  D -> S : T_D = HMAC(K_a, "D2S" | ID_D | ID_S | N_S | N_D)

  K_a = HKDF-Expand(K, "LMA-HN auth")                    (key separation)
  SK  = HKDF(K, salt = N_D | N_S, info = "LMA-HN sk" | ID_D | ID_S)

All tag comparisons are constant-time (hmac.compare_digest).
Each protocol variant flag below disables one design element so that the
ablation experiments can show why it is needed.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import struct
import time
from dataclasses import dataclass, field
from typing import Dict, Optional

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF, HKDFExpand

NONCE_LEN = 16          # 128-bit nonces
ID_LEN = 8              # 64-bit identifiers
TAG_LEN = 32            # full HMAC-SHA256 tag (truncation configurable)


class AuthError(Exception):
    pass


@dataclass
class Variant:
    """Design switches. The default is the full proposed protocol."""
    name: str = "LMA-HN"
    hash_name: str = "sha256"
    tag_len: int = TAG_LEN
    direction_labels: bool = True      # "S2D"/"D2S" domain separation
    server_nonce: bool = True          # S contributes fresh N_S
    device_nonce: bool = True          # D contributes fresh N_D
    bind_identities: bool = True       # IDs inside the MAC input
    constant_time: bool = True         # compare_digest vs ==
    timestamp_window: Optional[float] = None  # timestamp instead of N_S


def _hash_mod(name: str):
    return {"sha256": hashlib.sha256, "sha512": hashlib.sha512,
            "sha1": hashlib.sha1}[name]


def _crypto_hash(name: str):
    return {"sha256": hashes.SHA256(), "sha512": hashes.SHA512(),
            "sha1": hashes.SHA1()}[name]


def derive_auth_key(k: bytes, v: Variant) -> bytes:
    return HKDFExpand(_crypto_hash(v.hash_name), 32, b"LMA-HN auth").derive(k)


def derive_session_key(k: bytes, nd: bytes, ns: bytes, idd: bytes, ids: bytes,
                       v: Variant) -> bytes:
    return HKDF(_crypto_hash(v.hash_name), 32, salt=nd + ns,
                info=b"LMA-HN sk" + idd + ids).derive(k)


def mac(key: bytes, v: Variant, label: bytes, *parts: bytes) -> bytes:
    data = (label if v.direction_labels else b"") + b"".join(parts)
    return hmac.new(key, data, _hash_mod(v.hash_name)).digest()[: v.tag_len]


def tag_s(k_a, v, idd, ids, nd, ns):
    """Server->Device tag. With direction labels the two tags use distinct
    labels and field orders; without them the naive symmetric construction
    MAC(K, ID_D|ID_S|N_D|N_S) is used for both directions."""
    if v.direction_labels:
        return mac(k_a, v, b"S2D", ids, idd, nd, ns)
    return mac(k_a, v, b"", idd, ids, nd, ns)


def tag_d(k_a, v, idd, ids, nd, ns):
    if v.direction_labels:
        return mac(k_a, v, b"D2S", idd, ids, ns, nd)
    return mac(k_a, v, b"", idd, ids, nd, ns)


def tag_eq(a: bytes, b: bytes, v: Variant) -> bool:
    return hmac.compare_digest(a, b) if v.constant_time else a == b


# --------------------------------------------------------------------------
# Messages (wire format: fixed-length fields, 1-byte type header)
# --------------------------------------------------------------------------
@dataclass
class M1:
    id_d: bytes
    n_d: bytes

    def encode(self) -> bytes:
        return b"\x01" + self.id_d + self.n_d


@dataclass
class M2:
    id_s: bytes
    n_s: bytes
    t_s: bytes

    def encode(self) -> bytes:
        return b"\x02" + self.id_s + self.n_s + self.t_s


@dataclass
class M3:
    id_d: bytes
    t_d: bytes

    def encode(self) -> bytes:
        return b"\x03" + self.id_d + self.t_d


# --------------------------------------------------------------------------
# Parties
# --------------------------------------------------------------------------
@dataclass
class Device:
    id_d: bytes
    id_s: bytes
    k: bytes
    v: Variant = field(default_factory=Variant)
    rng: callable = os.urandom

    def __post_init__(self):
        self.k_a = derive_auth_key(self.k, self.v)
        self.pending_nd: Optional[bytes] = None
        self.session_key: Optional[bytes] = None
        self.peer_authenticated = False

    def start(self) -> M1:
        self.pending_nd = self.rng(NONCE_LEN) if self.v.device_nonce else b"\x00" * NONCE_LEN
        self.peer_authenticated = False
        return M1(self.id_d, self.pending_nd)

    def on_m2(self, m: M2) -> M3:
        if self.pending_nd is None:
            raise AuthError("no pending session")
        nd = self.pending_nd
        idd, ids = (self.id_d, m.id_s) if self.v.bind_identities else (b"", b"")
        expect = tag_s(self.k_a, self.v, idd, ids, nd, m.n_s)
        if self.v.timestamp_window is not None:
            ts = struct.unpack(">d", m.n_s[:8])[0]
            if abs(time.time() - ts) > self.v.timestamp_window:
                raise AuthError("stale timestamp")
        if not tag_eq(expect, m.t_s, self.v):
            raise AuthError("server tag invalid")
        self.peer_authenticated = True
        t_d = tag_d(self.k_a, self.v, idd, ids, nd, m.n_s)
        self.session_key = derive_session_key(self.k, nd, m.n_s, self.id_d, m.id_s, self.v)
        self.pending_nd = None            # single use
        return M3(self.id_d, t_d)


@dataclass
class Server:
    id_s: bytes
    keys: Dict[bytes, bytes]                  # ID_D -> K
    v: Variant = field(default_factory=Variant)
    rng: callable = os.urandom
    session_timeout: float = 5.0

    def __post_init__(self):
        self.k_a = {d: derive_auth_key(k, self.v) for d, k in self.keys.items()}
        self.pending: Dict[bytes, tuple] = {}   # ID_D -> (n_d, n_s, t0)
        self.sessions: Dict[bytes, bytes] = {}  # ID_D -> SK
        self.authenticated: Dict[bytes, int] = {}

    def on_m1(self, m: M1) -> M2:
        if m.id_d not in self.keys:
            raise AuthError("unknown device")
        if self.v.timestamp_window is not None:
            n_s = struct.pack(">d", time.time()) + b"\x00" * (NONCE_LEN - 8)
        elif self.v.server_nonce:
            n_s = self.rng(NONCE_LEN)
        else:
            n_s = b"\x00" * NONCE_LEN
        self.pending[m.id_d] = (m.n_d, n_s, time.time())
        idd, ids = (m.id_d, self.id_s) if self.v.bind_identities else (b"", b"")
        t_s = tag_s(self.k_a[m.id_d], self.v, idd, ids, m.n_d, n_s)
        return M2(self.id_s, n_s, t_s)

    def on_m3(self, m: M3) -> bytes:
        st = self.pending.pop(m.id_d, None)      # single use (pop)
        if st is None:
            raise AuthError("no pending session")
        n_d, n_s, t0 = st
        if time.time() - t0 > self.session_timeout:
            raise AuthError("session timeout")
        idd, ids = (m.id_d, self.id_s) if self.v.bind_identities else (b"", b"")
        expect = tag_d(self.k_a[m.id_d], self.v, idd, ids, n_d, n_s)
        if not tag_eq(expect, m.t_d, self.v):
            raise AuthError("device tag invalid")
        sk = derive_session_key(self.keys[m.id_d], n_d, n_s, m.id_d, self.id_s, self.v)
        self.sessions[m.id_d] = sk
        self.authenticated[m.id_d] = self.authenticated.get(m.id_d, 0) + 1
        return sk


def handshake(dev: Device, srv: Server) -> bytes:
    m1 = dev.start()
    m2 = srv.on_m1(m1)
    m3 = dev.on_m2(m2)
    sk = srv.on_m3(m3)
    assert sk == dev.session_key
    return sk


def wire_sizes(v: Variant = Variant()) -> dict:
    m1 = 1 + ID_LEN + NONCE_LEN
    m2 = 1 + ID_LEN + NONCE_LEN + v.tag_len
    m3 = 1 + ID_LEN + v.tag_len
    return {"M1": m1, "M2": m2, "M3": m3, "total": m1 + m2 + m3}
