# LMA-HN — Lightweight Mutual Authentication Using HMAC and Nonces

A three-message mutual authentication and key-establishment protocol for constrained IoT devices,
built only from HMAC-SHA256, HKDF and 128-bit nonces over a pre-shared key — with a reproducible
security and performance evaluation.

**Author:** Yousef A. Al-Ghamdi

## Protocol

```
M1  D -> S : ID_D, N_D
M2  S -> D : ID_S, N_S, T_S = HMAC(K_a, "S2D" | ID_S | ID_D | N_D | N_S)
M3  D -> S : T_D = HMAC(K_a, "D2S" | ID_D | ID_S | N_S | N_D)

K_a = HKDF-Expand(K, "LMA-HN auth")
SK  = HKDF(K, salt = N_D | N_S, info = "sk" | ID_D | ID_S)
```

## Key results

| Metric | LMA-HN | X25519 + Ed25519 | RSA-2048 |
|---|---|---|---|
| Device computation per handshake (median) | **8.7 µs** | 209 µs | 380 µs |
| Bytes per handshake | **123 B (3 frames)** | 315 B (5 frames) | 571 B |
| Handshakes completed, 3 hops, 20% frame loss | **91.9%** | 59.2% | 25.4% |

* 5,000-trial Dolev–Yao attack experiments: 0% success against the full protocol (replay, reflection,
  impersonation, bit-flip MITM). Removing the server nonce, the device nonce or the direction labels makes
  the matching attack succeed in 100% of trials.
* Timings were measured in Python on a server CPU (see `results/environment.json`), not on a microcontroller.
  The network simulation's ×100 device-compute factor is an assumption, stated in `lma/netsim.py`.

## Repository layout

```
lma/protocol.py      Protocol implementation (Device, Server, ablation variants)
lma/attacks.py       Dolev–Yao adversary experiments
lma/bench.py         Benchmarks vs X25519/Ed25519, P-256/ECDSA, RSA-2048; server scaling
lma/netsim.py        Monte-Carlo IEEE 802.15.4 handshake simulation
run_all.py           Runs every experiment -> results/*.json
make_figures.py      Builds figures/*.png from results
tests/               pytest unit tests (correctness + attack outcomes)
formal/lma_hn.spthy  Tamarin model (supplied for verification; not executed by the author)
paper/build_paper.js Generates the IEEE two-column Word paper
presentation/        Generates the animated PowerPoint deck (speaker notes included)
docs/                Paper (.docx, .pdf) and presentation (.pptx, .pdf)
results/, figures/   Raw results and figures of the reported run
```

## Reproduce

```bash
pip install -r requirements.txt
python -m pytest -q tests
python run_all.py            # about a minute; --quick for a smoke test
python make_figures.py
cd paper && npm install docx && node build_paper.js
cd ../presentation && npm install pptxgenjs react react-dom react-icons sharp && node build.js && python animate.py raw.pptx LMA-HN_Presentation.pptx
```

## Formal verification (optional)

Install [Tamarin](https://tamarin-prover.github.io) and run `tamarin-prover --prove formal/lma_hn.spthy`.
No Tamarin results are claimed in the paper.
