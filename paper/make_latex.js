// Builds the arXiv-ready LaTeX version (IEEEtran) of the paper from the same content as build_paper.js.
// Usage: node make_latex.js OUTDIR    -> OUTDIR/main.tex and OUTDIR/figures/*.png
const fs = require("fs");
const path = require("path");
const out = process.argv[2] || path.join(__dirname, "latex");
const src = fs.readFileSync(path.join(__dirname, "build_paper.js"), "utf8");
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const code = [
  "const fs = require('fs'); const path = require('path');",
  cut("const R = (n)", "// ----------------------------------------------------------------- inline markup"),
  fs.readFileSync(path.join(__dirname, "latex_backend.js"), "utf8"),
  cut("// =================================================================== CONTENT", "// ----------------------------------------------------------------- assemble"),
  cut("const AUTH = [", "const authCell"),
  "module.exports = { abs, P_intro, P_bg, P_model, P_proto, P_sec, P_eval, P_disc, P_conc, body, REFS, order, runs, esc, AUTH, closeList };",
].join("\n");
const modPath = path.join(__dirname, ".latex_build_tmp.js");
fs.writeFileSync(modPath, code);
const M = require(modPath);
fs.unlinkSync(modPath);

const absTex = M.runs(M.abs);
M.P_intro(); M.P_bg(); M.P_model(); M.P_proto(); M.P_sec(); M.P_eval(); M.P_disc(); M.P_conc(); M.closeList();

const authors = M.AUTH.map(([name, lines, mail]) =>
  `\\IEEEauthorblockN{${M.esc(name)}}\n\\IEEEauthorblockA{${lines.flatMap((l) => l.split(/,\s*(?=College)/)).map((l) => "\\textit{" + M.esc(l.replace(/,$/, "")) + "}").join(" \\\\\n")} \\\\\n${M.esc(mail)}}`).join("\n\\and\n");

const disclosure = `\\section*{AI Disclosure Statement}
Parts of the code, the experiments, the figures and the drafting of this manuscript were produced with the assistance of an AI assistant (Claude, Anthropic) under the first author's direction. The authors are responsible for the content, the numbers and the conclusions.`;

const bib = M.order.map((k) => `\\bibitem{${k}}\n${M.runs(M.REFS[k])}`).join("\n\n");

const tex = `\\documentclass[conference]{IEEEtran}
\\usepackage[T1]{fontenc}
\\usepackage[utf8]{inputenc}
\\usepackage{textcomp}
\\usepackage{amsmath,amssymb}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage{array}
\\usepackage{url}

\\begin{document}

\\title{Lightweight Mutual Authentication Using HMAC and Nonces}

\\author{
${authors}
}

\\maketitle

\\begin{abstract}
${absTex}
\\end{abstract}

\\begin{IEEEkeywords}
HMAC, nonces, mutual authentication, lightweight cryptography, Internet of Things, key establishment, replay attack, IEEE 802.15.4.
\\end{IEEEkeywords}

${M.body.join("\n\n")}

${disclosure}

\\begin{thebibliography}{${M.order.length}}
${bib}
\\end{thebibliography}

\\end{document}
`;
fs.mkdirSync(path.join(out, "figures"), { recursive: true });
fs.writeFileSync(path.join(out, "main.tex"), tex);
for (const f of fs.readdirSync(path.join(__dirname, "..", "figures")))
  if (f.endsWith(".png")) fs.copyFileSync(path.join(__dirname, "..", "figures", f), path.join(out, "figures", f));
console.log("wrote", path.join(out, "main.tex"), "refs:", M.order.length);
