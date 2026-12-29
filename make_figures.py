"""Generate paper figures from results/*.json into figures/."""
import json
import os

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

os.makedirs("figures", exist_ok=True)
plt.rcParams.update({
    "font.family": "STIXGeneral", "mathtext.fontset": "stix", "font.size": 8,
    "axes.labelsize": 8, "axes.titlesize": 8, "legend.fontsize": 6.5,
    "xtick.labelsize": 7, "ytick.labelsize": 7, "axes.linewidth": 0.6,
    "savefig.dpi": 300, "savefig.bbox": "tight", "savefig.pad_inches": 0.02,
})
W = 3.45  # IEEE single column width (in)
C = {"LMA-HN (HMAC-SHA256)": "#1f4e79", "LMA-HN (HMAC-SHA512)": "#2e75b6",
     "LMA-HN + X25519 (FS)": "#70a0d0", "ECDHE-X25519 + Ed25519": "#c55a11",
     "ECDHE-P256 + ECDSA-P256": "#e08a3c", "RSA-2048 signatures": "#7f7f7f"}
L = lambda n: json.load(open(f"results/{n}.json"))


def fig_protocol():
    fig, ax = plt.subplots(figsize=(W, 2.55))
    ax.set_xlim(0, 10); ax.set_ylim(0, 10.4); ax.axis("off")
    for x, t, s in [(1.4, "Device D", "(ID$_D$, $K$)"), (8.6, "Server S", "(ID$_S$, {ID$_D$:$K$})")]:
        ax.add_patch(plt.Rectangle((x - 1.25, 9.25), 2.5, 1.0, fc="#dbe7f3", ec="#1f4e79", lw=0.7))
        ax.text(x, 9.9, t, ha="center", va="center", weight="bold")
        ax.text(x, 9.5, s, ha="center", va="center", fontsize=6.5)
        ax.plot([x, x], [0.2, 9.25], color="#1f4e79", lw=0.7, ls=(0, (3, 2)))
    def arrow(y, right, top, bottom):
        x0, x1 = (1.4, 8.6) if right else (8.6, 1.4)
        ax.annotate("", (x1, y), (x0, y), arrowprops=dict(arrowstyle="-|>", lw=0.8, color="black"))
        ax.text(5, y + 0.22, top, ha="center", va="bottom", fontsize=7)
        if bottom:
            ax.text(5, y - 0.2, bottom, ha="center", va="top", fontsize=6.3, style="italic")
    ax.text(1.4, 8.55, "$N_D \\leftarrow \\{0,1\\}^{128}$", ha="center", fontsize=6.5,
            bbox=dict(fc="white", ec="none", pad=0.5))
    arrow(7.7, True, "M1: ID$_D$, $N_D$", None)
    ax.text(8.6, 6.75, "$N_S \\leftarrow \\{0,1\\}^{128}$", ha="center", fontsize=6.5,
            bbox=dict(fc="white", ec="none", pad=0.5))
    arrow(5.6, False, "M2: ID$_S$, $N_S$, $T_S$",
          "$T_S$ = HMAC($K_a$, 'S2D'$\\|$ID$_S$$\\|$ID$_D$$\\|$$N_D$$\\|$$N_S$)")
    ax.text(1.4, 4.45, "verify $T_S$ (const.-time)", ha="center", fontsize=6.3,
            bbox=dict(fc="white", ec="none", pad=0.5))
    arrow(3.3, True, "M3: ID$_D$, $T_D$",
          "$T_D$ = HMAC($K_a$, 'D2S'$\\|$ID$_D$$\\|$ID$_S$$\\|$$N_S$$\\|$$N_D$)")
    ax.text(8.6, 2.2, "verify $T_D$", ha="center", fontsize=6.3,
            bbox=dict(fc="white", ec="none", pad=0.5))
    ax.text(5, 0.75, "$SK$ = HKDF($K$, salt=$N_D$$\\|$$N_S$, info='sk'$\\|$ID$_D$$\\|$ID$_S$)",
            ha="center", fontsize=6.8,
            bbox=dict(fc="#f2f2f2", ec="#7f7f7f", lw=0.5, pad=2))
    fig.savefig("figures/fig1_protocol.png")


def fig_compute():
    s = L("schemes")
    names = list(s)[::-1]
    fig, ax = plt.subplots(figsize=(W, 1.85))
    y = np.arange(len(names))
    for role, off, hatch in [("device", 0.19, None), ("server", -0.19, "////")]:
        med = [s[n][role]["median_us"] for n in names]
        lo = [s[n][role]["median_us"] - s[n][role]["p05_us"] for n in names]
        hi = [s[n][role]["p95_us"] - s[n][role]["median_us"] for n in names]
        ax.barh(y + off, med, 0.36, xerr=[lo, hi], color=[C[n] for n in names],
                hatch=hatch, ec="white" if hatch else None, lw=0,
                error_kw=dict(lw=0.5, capsize=1.5), label=role.capitalize())
        p95 = [s[n][role]["p95_us"] for n in names]
        for yi, m, q in zip(y + off, med, p95):
            ax.text(q * 1.15, yi, f"{m:.1f}", va="center", fontsize=5.8)
    ax.set_yticks(y); ax.set_yticklabels(names)
    ax.set_xscale("log"); ax.set_xlim(1, 8000)
    ax.set_xlabel("Computation per handshake (µs, median, log scale)")
    ax.legend(loc="upper right", frameon=False)
    ax.grid(axis="x", lw=0.3, alpha=0.5)
    fig.savefig("figures/fig2_compute.png")


def fig_bytes():
    s = L("schemes"); net = L("netsim")["results"]["host_cpu"]
    names = list(s)
    fig, ax = plt.subplots(figsize=(W, 1.7))
    x = np.arange(len(names)); bottom = np.zeros(len(names))
    for m, col in zip(("M1", "M2", "M3"), ("#9dc3e6", "#2e75b6", "#1f4e79")):
        v = np.array([s[n]["sizes"][m] for n in names])
        ax.bar(x, v, 0.6, bottom=bottom, color=col, label=m)
        bottom += v
    for xi, n in zip(x, names):
        fr = sum(net[n][0]["frames"].values())
        ax.text(xi, bottom[xi] + 8, f"{int(bottom[xi])} B / {fr} fr.", ha="center", fontsize=6)
    ax.set_xticks(x)
    SHORT = {"LMA-HN (HMAC-SHA256)": "LMA-HN\nSHA-256", "LMA-HN (HMAC-SHA512)": "LMA-HN\nSHA-512",
             "LMA-HN + X25519 (FS)": "LMA-HN\n+FS", "ECDHE-X25519 + Ed25519": "X25519+\nEd25519",
             "ECDHE-P256 + ECDSA-P256": "P-256+\nECDSA", "RSA-2048 signatures": "RSA-\n2048"}
    ax.set_xticklabels([SHORT[n] for n in names], fontsize=6.3)
    ax.set_ylabel("Bytes per handshake"); ax.set_ylim(0, 660)
    ax.legend(frameon=False, ncol=3, loc="upper left")
    ax.grid(axis="y", lw=0.3, alpha=0.5)
    fig.savefig("figures/fig3_bytes.png")


def fig_latency():
    net = L("netsim")["results"]["constrained_x100"]
    fig, axes = plt.subplots(1, 2, figsize=(W, 1.8))
    marks = "os^Dvx"
    for (n, rows), mk in zip(net.items(), marks):
        r1 = [r for r in rows if r["hops"] == 1]
        r3 = [r for r in rows if r["hops"] == 3]
        axes[0].plot([100 * r["p"] for r in r1], [r["mean_ms"] for r in r1], marker=mk, ms=2.5,
                     lw=0.8, color=C[n], label=n)
        axes[1].plot([100 * r["p"] for r in r3], [100 * r["success_rate"] for r in r3], marker=mk,
                     ms=2.5, lw=0.8, color=C[n])
    axes[0].set_title("(a) Mean latency, 1 hop"); axes[0].set_yscale("log")
    axes[0].set_ylabel("Latency (ms)")
    axes[1].set_title("(b) Completion rate, 3 hops"); axes[1].set_ylabel("Completed (%)")
    for ax in axes:
        ax.set_xlabel("Frame loss rate (%)"); ax.grid(lw=0.3, alpha=0.5)
    h, l = axes[0].get_legend_handles_labels()
    fig.legend(h, l, loc="upper center", ncol=2, frameon=False, bbox_to_anchor=(0.5, 1.2), fontsize=6)
    fig.tight_layout(w_pad=0.8)
    fig.savefig("figures/fig4_latency.png")


def fig_ablation():
    a = L("attacks")
    rows = ["LMA-HN (full)", "no server nonce", "no device nonce", "no direction labels"]
    cols = [("replay_to_server", "Replay\nto S"), ("replay_to_device", "Replay\nto D"),
            ("reflection", "Reflec-\ntion"), ("device_impersonation", "Imperso-\nnate D"),
            ("server_impersonation", "Imperso-\nnate S"), ("mitm_bitflip", "MITM\nmodify")]
    M = np.zeros((len(rows), len(cols)))
    for i, r in enumerate(rows):
        for j, (c, _) in enumerate(cols):
            d = a[r][c]
            M[i, j] = 100 * d.get("successes", d.get("undetected", 0)) / d["trials"]
    fig, ax = plt.subplots(figsize=(W, 1.55))
    im = ax.imshow(M, cmap="Reds", vmin=0, vmax=100, aspect="auto")
    for i in range(len(rows)):
        for j in range(len(cols)):
            ax.text(j, i, f"{M[i,j]:.0f}%", ha="center", va="center", fontsize=6.5,
                    color="white" if M[i, j] > 50 else "black")
    ax.set_xticks(range(len(cols))); ax.set_xticklabels([c[1] for c in cols], fontsize=6)
    ax.set_yticks(range(len(rows))); ax.set_yticklabels(rows, fontsize=6.5)
    n = a[rows[0]][cols[0][0]]["trials"]
    cb = fig.colorbar(im, ax=ax, fraction=0.04, pad=0.02); cb.ax.tick_params(labelsize=6)
    cb.set_label(f"Attack success (%), n={n}", fontsize=6)
    fig.savefig("figures/fig5_ablation.png")


if __name__ == "__main__":
    for f in (fig_protocol, fig_compute, fig_bytes, fig_latency, fig_ablation):
        f(); print("ok", f.__name__)
