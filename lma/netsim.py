"""
Monte-Carlo simulation of handshake latency over a lossy IEEE 802.15.4 link.

Model (stated assumptions, all parameters in PARAMS):
  * 250 kbit/s O-QPSK PHY, 127-byte max PHY payload (IEEE 802.15.4-2.4 GHz).
  * Per-frame overhead: 6 B PHY header (preamble+SFD+len), 23 B MAC header+FCS,
    leaving 104 B; 6LoWPAN+compressed UDP header assumed 10 B -> 94 B of
    protocol payload per frame. Larger messages are fragmented.
  * Each frame is lost independently with probability p (per hop).
    A message is lost if any of its fragments is lost.
  * Unslotted CSMA/CA modelled as a uniform random backoff of 0..7 unit
    backoff periods (320 us each) per frame, plus 192 us turnaround.
  * Computation time per message is taken from the measured benchmark
    (scaled by CPU_SCALE to emulate a slower device, default 1 = host).
  * Retransmission: the sender of a flight retransmits it after RTO
    (initial 1 s, doubled each time, max 4 retransmissions), as in
    CoAP/DTLS-style timers. A handshake fails after the retry budget.
"""
from __future__ import annotations

import math
import random

PARAMS = dict(rate_bps=250_000, phy_overhead=6, mac_overhead=23,
              lowpan_overhead=10, max_phy_payload=127, unit_backoff_s=320e-6,
              turnaround_s=192e-6, rto0=1.0, max_retx=4)


def frames_for(nbytes: int, P=PARAMS) -> int:
    per = P["max_phy_payload"] - P["mac_overhead"] - P["lowpan_overhead"]
    return max(1, math.ceil(nbytes / per))


def airtime(nbytes: int, P=PARAMS) -> float:
    """Total on-air time (s) for one transmission of an nbytes message."""
    nf = frames_for(nbytes, P)
    on_air_bytes = nbytes + nf * (P["phy_overhead"] + P["mac_overhead"] + P["lowpan_overhead"])
    return on_air_bytes * 8 / P["rate_bps"]


def _send(nbytes, p, rng, hops, P):
    """Return (elapsed, delivered) for one attempt over `hops` hops."""
    nf = frames_for(nbytes, P)
    t = 0.0
    for _ in range(hops):
        for _ in range(nf):
            t += rng.randint(0, 7) * P["unit_backoff_s"] + P["turnaround_s"]
        t += airtime(nbytes, P)
        if any(rng.random() < p for _ in range(nf)):
            return t, False
    return t, True


def simulate(sizes: dict, comp_s: dict, p: float, runs: int = 5000,
             hops: int = 1, seed: int = 1, P=PARAMS) -> dict:
    """sizes = {'M1':..,'M2':..,'M3':..}; comp_s = per-message compute time
    of the party producing/processing that message (seconds)."""
    rng = random.Random(seed)
    lat, ok, tx_bytes = [], 0, []
    for _ in range(runs):
        t, sent, fail = 0.0, 0, False
        for m in ("M1", "M2", "M3"):
            rto, delivered, tries = P["rto0"], False, 0
            while not delivered and tries <= P["max_retx"]:
                t += comp_s.get(m, 0.0) if tries == 0 else 0.0
                dt, delivered = _send(sizes[m], p, rng, hops, P)
                sent += sizes[m] * hops
                tries += 1
                if delivered:
                    t += dt
                else:
                    t += rto; rto *= 2
            if not delivered:
                fail = True
                break
        if not fail:
            ok += 1
            lat.append(t)
            tx_bytes.append(sent)
    lat.sort()
    n = len(lat)
    return {"p": p, "runs": runs, "hops": hops, "success_rate": ok / runs,
            "median_ms": 1000 * lat[n // 2] if n else None,
            "mean_ms": 1000 * sum(lat) / n if n else None,
            "p95_ms": 1000 * lat[int(0.95 * n) - 1] if n else None,
            "mean_bytes_on_air": sum(tx_bytes) / n if n else None,
            "frames": {m: frames_for(sizes[m], P) for m in ("M1", "M2", "M3")},
            "airtime_ms_no_loss": 1000 * sum(airtime(sizes[m], P) for m in ("M1", "M2", "M3"))}
