"""
Computation and communication benchmarks.

Every scheme is implemented with real primitives from the `cryptography`
library (OpenSSL backend) and Python's hmac module, and timed with
time.perf_counter_ns. Times are per complete handshake, split by role.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import platform
import statistics
import time
from dataclasses import replace

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, ed25519, padding, rsa, x25519
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from .protocol import (ID_LEN, NONCE_LEN, M1, M2, M3, Device, Server, Variant,
                       wire_sizes, derive_session_key, tag_s, tag_d,
                       derive_auth_key)

ID_D, ID_S = b"DEV00001", b"GATEWAY1"
RAW = serialization.Encoding.Raw, serialization.PublicFormat.Raw


def _hkdf(ikm, salt, info=b"sk"):
    return HKDF(hashes.SHA256(), 32, salt=salt, info=info).derive(ikm)


def _stats(ns):
    us = sorted(x / 1000 for x in ns)
    n = len(us)
    return {"n": n, "median_us": statistics.median(us),
            "mean_us": statistics.fmean(us), "stdev_us": statistics.pstdev(us),
            "p05_us": us[int(0.05 * n)], "p95_us": us[int(0.95 * n) - 1]}


# ---------------------------------------------------------------------------
# Scheme implementations: each returns (device_ns, server_ns, sizes)
# ---------------------------------------------------------------------------
class LMA:
    label = "LMA-HN (HMAC-SHA256)"

    def __init__(self, v=Variant()):
        k = os.urandom(32)
        self.v = v
        self.dev = Device(ID_D, ID_S, k, v)
        self.srv = Server(ID_S, {ID_D: k}, v)
        self.sizes = wire_sizes(v)

    def run(self):
        pc = time.perf_counter_ns
        t0 = pc(); m1 = self.dev.start(); t1 = pc()
        m2 = self.srv.on_m1(m1); t2 = pc()
        m3 = self.dev.on_m2(m2); t3 = pc()
        self.srv.on_m3(m3); t4 = pc()
        return (t1 - t0) + (t3 - t2), (t2 - t1) + (t4 - t3)


class LMA512(LMA):
    label = "LMA-HN (HMAC-SHA512)"

    def __init__(self):
        super().__init__(replace(Variant(), hash_name="sha512", tag_len=32))


class LMAFS:
    """LMA-HN with optional ephemeral X25519 for forward secrecy:
    X25519 public keys ride in M1/M2 and are covered by the HMAC tags."""
    label = "LMA-HN + X25519 (FS)"

    def __init__(self):
        self.k = os.urandom(32)
        self.v = Variant()
        self.ka = derive_auth_key(self.k, self.v)
        s = wire_sizes(self.v)
        self.sizes = {"M1": s["M1"] + 32, "M2": s["M2"] + 32, "M3": s["M3"]}
        self.sizes["total"] = sum(self.sizes[m] for m in ("M1", "M2", "M3"))

    def run(self):
        pc, v, ka = time.perf_counter_ns, self.v, self.ka
        t0 = pc()
        nd = os.urandom(NONCE_LEN); ed = x25519.X25519PrivateKey.generate()
        Ed = ed.public_key().public_bytes(*RAW)
        t1 = pc()
        ns = os.urandom(NONCE_LEN); es = x25519.X25519PrivateKey.generate()
        Es = es.public_key().public_bytes(*RAW)
        ts = tag_s(ka, v, ID_D, ID_S, nd + Ed, ns + Es)
        zs = es.exchange(x25519.X25519PublicKey.from_public_bytes(Ed))
        t2 = pc()
        assert hmac.compare_digest(ts, tag_s(ka, v, ID_D, ID_S, nd + Ed, ns + Es))
        td = tag_d(ka, v, ID_D, ID_S, nd + Ed, ns + Es)
        zd = ed.exchange(x25519.X25519PublicKey.from_public_bytes(Es))
        skd = _hkdf(self.k + zd, nd + ns)
        t3 = pc()
        assert hmac.compare_digest(td, tag_d(ka, v, ID_D, ID_S, nd + Ed, ns + Es))
        sks = _hkdf(self.k + zs, nd + ns)
        t4 = pc()
        assert skd == sks
        return (t1 - t0) + (t3 - t2), (t2 - t1) + (t4 - t3)


class SigmaEd25519:
    """SIGMA-I-style authenticated ECDHE: X25519 + Ed25519 signatures +
    HMAC key confirmation (certificate-less, raw public keys pre-installed)."""
    label = "ECDHE-X25519 + Ed25519"

    def __init__(self):
        self.sk_d = ed25519.Ed25519PrivateKey.generate()
        self.sk_s = ed25519.Ed25519PrivateKey.generate()
        self.pk_d, self.pk_s = self.sk_d.public_key(), self.sk_s.public_key()
        self.sizes = {"M1": 1 + ID_LEN + NONCE_LEN + 32,
                      "M2": 1 + ID_LEN + NONCE_LEN + 32 + 64 + 32,
                      "M3": 1 + ID_LEN + 64 + 32}
        self.sizes["total"] = sum(self.sizes.values())

    def run(self):
        pc = time.perf_counter_ns
        t0 = pc()
        nd = os.urandom(16); ed = x25519.X25519PrivateKey.generate()
        Ed = ed.public_key().public_bytes(*RAW)
        t1 = pc()
        ns = os.urandom(16); es = x25519.X25519PrivateKey.generate()
        Es = es.public_key().public_bytes(*RAW)
        z = es.exchange(x25519.X25519PublicKey.from_public_bytes(Ed))
        k = _hkdf(z, nd + ns)
        sig_s = self.sk_s.sign(b"S" + Ed + Es + nd + ns)
        mac_s = hmac.new(k, b"S" + ID_S, hashlib.sha256).digest()
        t2 = pc()
        z2 = ed.exchange(x25519.X25519PublicKey.from_public_bytes(Es))
        k2 = _hkdf(z2, nd + ns)
        self.pk_s.verify(sig_s, b"S" + Ed + Es + nd + ns)
        assert hmac.compare_digest(mac_s, hmac.new(k2, b"S" + ID_S, hashlib.sha256).digest())
        sig_d = self.sk_d.sign(b"D" + Es + Ed + ns + nd)
        mac_d = hmac.new(k2, b"D" + ID_D, hashlib.sha256).digest()
        t3 = pc()
        self.pk_d.verify(sig_d, b"D" + Es + Ed + ns + nd)
        assert hmac.compare_digest(mac_d, hmac.new(k, b"D" + ID_D, hashlib.sha256).digest())
        t4 = pc()
        return (t1 - t0) + (t3 - t2), (t2 - t1) + (t4 - t3)


class SigmaP256:
    label = "ECDHE-P256 + ECDSA-P256"

    def __init__(self):
        c = ec.SECP256R1()
        self.c = c
        self.sk_d, self.sk_s = ec.generate_private_key(c), ec.generate_private_key(c)
        self.pk_d, self.pk_s = self.sk_d.public_key(), self.sk_s.public_key()
        # compressed point = 33 B; DER ECDSA signature <= 72 B (measured below)
        sig = len(self.sk_d.sign(b"x", ec.ECDSA(hashes.SHA256())))
        self.sizes = {"M1": 1 + ID_LEN + NONCE_LEN + 33,
                      "M2": 1 + ID_LEN + NONCE_LEN + 33 + sig + 32,
                      "M3": 1 + ID_LEN + sig + 32}
        self.sizes["total"] = sum(self.sizes.values())

    def run(self):
        pc, c, A = time.perf_counter_ns, self.c, ec.ECDSA(hashes.SHA256())
        enc = (serialization.Encoding.X962, serialization.PublicFormat.CompressedPoint)
        t0 = pc()
        nd = os.urandom(16); ed = ec.generate_private_key(c)
        Ed = ed.public_key().public_bytes(*enc)
        t1 = pc()
        ns = os.urandom(16); es = ec.generate_private_key(c)
        Es = es.public_key().public_bytes(*enc)
        z = es.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(c, Ed))
        k = _hkdf(z, nd + ns)
        sig_s = self.sk_s.sign(b"S" + Ed + Es + nd + ns, A)
        mac_s = hmac.new(k, b"S", hashlib.sha256).digest()
        t2 = pc()
        z2 = ed.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(c, Es))
        k2 = _hkdf(z2, nd + ns)
        self.pk_s.verify(sig_s, b"S" + Ed + Es + nd + ns, A)
        assert hmac.compare_digest(mac_s, hmac.new(k2, b"S", hashlib.sha256).digest())
        sig_d = self.sk_d.sign(b"D" + Es + Ed + ns + nd, A)
        t3 = pc()
        self.pk_d.verify(sig_d, b"D" + Es + Ed + ns + nd, A)
        t4 = pc()
        return (t1 - t0) + (t3 - t2), (t2 - t1) + (t4 - t3)


class RSAChallenge:
    """ISO/IEC 9798-3-style mutual challenge-response with RSA-2048 PSS
    signatures (authentication only, no key exchange)."""
    label = "RSA-2048 signatures"

    def __init__(self):
        self.sk_d = rsa.generate_private_key(65537, 2048)
        self.sk_s = rsa.generate_private_key(65537, 2048)
        self.pk_d, self.pk_s = self.sk_d.public_key(), self.sk_s.public_key()
        self.pad = padding.PSS(mgf=padding.MGF1(hashes.SHA256()),
                               salt_length=padding.PSS.DIGEST_LENGTH)
        self.sizes = {"M1": 1 + ID_LEN + NONCE_LEN,
                      "M2": 1 + ID_LEN + NONCE_LEN + 256,
                      "M3": 1 + ID_LEN + 256}
        self.sizes["total"] = sum(self.sizes.values())

    def run(self):
        pc, H, P = time.perf_counter_ns, hashes.SHA256(), self.pad
        t0 = pc(); nd = os.urandom(16); t1 = pc()
        ns = os.urandom(16)
        sig_s = self.sk_s.sign(b"S" + nd + ns + ID_D, P, H)
        t2 = pc()
        self.pk_s.verify(sig_s, b"S" + nd + ns + ID_D, P, H)
        sig_d = self.sk_d.sign(b"D" + ns + nd + ID_S, P, H)
        t3 = pc()
        self.pk_d.verify(sig_d, b"D" + ns + nd + ID_S, P, H)
        t4 = pc()
        return (t1 - t0) + (t3 - t2), (t2 - t1) + (t4 - t3)


SCHEMES = [LMA, LMA512, LMAFS, SigmaEd25519, SigmaP256, RSAChallenge]


def bench_schemes(iters: int = 3000, warmup: int = 200) -> dict:
    out = {}
    for cls in SCHEMES:
        s = cls()
        for _ in range(warmup):
            s.run()
        dev, srv = [], []
        for _ in range(iters):
            d, sv = s.run()
            dev.append(d); srv.append(sv)
        out[s.label] = {"device": _stats(dev), "server": _stats(srv),
                        "total": _stats([a + b for a, b in zip(dev, srv)]),
                        "sizes": s.sizes}
    return out


def bench_primitives(iters: int = 20000) -> dict:
    k, msg = os.urandom(32), os.urandom(64)
    ops = {
        "HMAC-SHA256 (64 B)": lambda: hmac.new(k, msg, hashlib.sha256).digest(),
        "HMAC-SHA512 (64 B)": lambda: hmac.new(k, msg, hashlib.sha512).digest(),
        "compare_digest (32 B)": lambda: hmac.compare_digest(msg[:32], msg[32:]),
        "HKDF-SHA256 (32 B out)": lambda: _hkdf(k, msg[:32]),
        "os.urandom(16)": lambda: os.urandom(16),
    }
    out = {}
    for name, f in ops.items():
        for _ in range(500):
            f()
        ts = []
        for _ in range(iters):
            t = time.perf_counter_ns(); f(); ts.append(time.perf_counter_ns() - t)
        out[name] = _stats(ts)
    return out


def bench_server_scaling(sizes=(100, 1_000, 10_000, 100_000), iters=20000) -> dict:
    """Server-side handshake throughput as the device population grows."""
    out = {}
    for n in sizes:
        keys = {f"D{i:07d}".encode(): os.urandom(32) for i in range(n)}
        srv = Server(ID_S, keys)
        ids = list(keys)
        devs = {i: Device(i, ID_S, keys[i]) for i in ids[:256]}
        sample = list(devs)
        t_srv = 0
        for j in range(iters):
            d = devs[sample[j % len(sample)]]
            m1 = d.start()
            t = time.perf_counter_ns(); m2 = srv.on_m1(m1); t_srv += time.perf_counter_ns() - t
            m3 = d.on_m2(m2)
            t = time.perf_counter_ns(); srv.on_m3(m3); t_srv += time.perf_counter_ns() - t
        out[n] = {"handshakes_per_s": iters / (t_srv / 1e9),
                  "server_us_per_handshake": t_srv / iters / 1000,
                  "per_device_state_bytes": ID_LEN + 32 + 32}
    return out


def environment() -> dict:
    import cryptography
    from cryptography.hazmat.backends.openssl import backend
    return {"python": platform.python_version(), "machine": platform.machine(),
            "processor": platform.processor() or platform.machine(),
            "cpu_model": _cpu_model(), "os": platform.platform(),
            "cryptography": cryptography.__version__,
            "openssl": backend.openssl_version_text()}


def _cpu_model():
    try:
        for line in open("/proc/cpuinfo"):
            if line.startswith("model name"):
                return line.split(":", 1)[1].strip()
    except OSError:
        pass
    return "unknown"
