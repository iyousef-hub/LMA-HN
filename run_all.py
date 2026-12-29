"""Run every experiment and write results/*.json. Usage: python run_all.py [--quick]"""
import json
import os
import sys
import time

from lma import attacks, bench, netsim

QUICK = "--quick" in sys.argv
os.makedirs("results", exist_ok=True)


def dump(name, obj):
    with open(f"results/{name}.json", "w") as f:
        json.dump(obj, f, indent=2, default=str)
    print(f"  wrote results/{name}.json")


t0 = time.time()
print("[1/5] environment"); dump("environment", bench.environment())

print("[2/5] security experiments")
dump("attacks", attacks.run_all(300 if QUICK else 5000))

print("[3/5] primitive + scheme benchmarks")
dump("primitives", bench.bench_primitives(2000 if QUICK else 50000))
schemes = bench.bench_schemes(300 if QUICK else 5000)
dump("schemes", schemes)

print("[4/5] server scaling")
dump("scaling", bench.bench_server_scaling(iters=2000 if QUICK else 30000))

print("[5/5] network simulation")
net = {}
losses = [0.0, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30]
for scale_name, scale in [("host_cpu", 1.0), ("constrained_x100", 100.0)]:
    net[scale_name] = {}
    for label, r in schemes.items():
        dev = r["device"]["median_us"] * 1e-6 * scale
        srv = r["server"]["median_us"] * 1e-6
        comp = {"M1": dev * 0.1, "M2": srv, "M3": dev * 0.9}
        net[scale_name][label] = [netsim.simulate(r["sizes"], comp, p,
                                                  runs=500 if QUICK else 20000,
                                                  hops=hops, seed=42)
                                  for hops in (1, 3) for p in losses]
dump("netsim", {"params": netsim.PARAMS, "results": net})
print(f"done in {time.time()-t0:.1f}s")
