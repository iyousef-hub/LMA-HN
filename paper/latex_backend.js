// LaTeX (IEEEtran) back end for the same content used by build_paper.js.
// make_latex.js splices build_paper.js's numbers, references and content sections between
// LATEX_HEAD (this file's helpers) and the assembler at the bottom of make_latex.js.

const UNI = [["µ", "\\textmu{}"], ["×", "$\\times$"], ["≤", "$\\leq$"], ["≥", "$\\geq$"], ["‖", "$\\|$"],
  ["⊕", "$\\oplus$"], ["→", "$\\rightarrow$"], ["≈", "$\\approx$"], ["±", "$\\pm$"], ["−", "$-$"],
  ["²", "\\textsuperscript{2}"], ["³", "\\textsuperscript{3}"], ["\u2018", "`"], ["\u2019", "'"],
  ["\u201C", "``"], ["\u201D", "''"], ["\u2014", "---"], ["\u2013", "--"]];
function esc(t) {
  t = t.replace(/\\/g, "\\textbackslash{}").replace(/([&%$#_{}])/g, "\\$1").replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
  t = t.replace(/"([^"]*)"/g, "``$1''");
  for (const [a, b] of UNI) t = t.split(a).join(b);
  return t;
}
function runs(text) {
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|_\{[^}]+\}|\^\{[^}]+\}|\[\[[^\]]+\]\])/g;
  let out = "", last = 0, m;
  while ((m = re.exec(text))) {
    out += esc(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out += `\\textbf{${runs(t.slice(2, -2))}}`;
    else if (t.startsWith("*")) out += `\\emph{${runs(t.slice(1, -1))}}`;
    else if (t.startsWith("_{")) out += `\\textsubscript{${runs(t.slice(2, -1))}}`;
    else if (t.startsWith("^{")) out += `\\textsuperscript{${runs(t.slice(2, -1))}}`;
    else { const ks = t.slice(2, -2).split(",").map((k) => k.trim()); cite(ks.join(",")); out += `\\cite{${ks.join(",")}}`; }
    last = m.index + t.length;
  }
  return out + esc(text.slice(last));
}
const body = [];
let listOpen = false;
const closeList = () => { if (listOpen) { body.push("\\end{itemize}\n"); listOpen = false; } };
const P = (text, o = {}) => { closeList(); body.push((o.noIndent ? "\\noindent " : "") + runs(text) + "\n"); };
const H1 = (t) => { closeList(); body.push(`\\section{${esc(t)}}`); };
const H2 = (t) => { closeList(); body.push(`\\subsection{${esc(t)}}`); };
const EQS = {
  1: "K_a = \\mathrm{HKDF\\text{-}Expand}(K, \\text{``LMA-HN auth''}, 32)",
  2: "T_S = \\mathrm{HMAC}\\bigl(K_a, \\text{``S2D''} \\,\\|\\, \\mathit{ID}_S \\,\\|\\, \\mathit{ID}_D \\,\\|\\, N_D \\,\\|\\, N_S\\bigr)",
  3: "T_D = \\mathrm{HMAC}\\bigl(K_a, \\text{``D2S''} \\,\\|\\, \\mathit{ID}_D \\,\\|\\, \\mathit{ID}_S \\,\\|\\, N_S \\,\\|\\, N_D\\bigr)",
  4: "SK = \\mathrm{HKDF}\\bigl(K,\\ \\text{salt} = N_D \\| N_S,\\ \\text{info} = \\text{``sk''} \\| \\mathit{ID}_D \\| \\mathit{ID}_S\\bigr)",
  5: "\\mathrm{Adv} \\leq \\mathrm{Adv}^{\\mathrm{prf}}_{\\mathrm{HMAC}} + \\frac{q}{2^{t}} + \\frac{s^{2}}{2^{128}}",
};
const EQ = (text, n) => { closeList(); body.push(`\\begin{equation}\n${EQS[n]}\n\\label{eq:${n}}\n\\end{equation}`); };
const BUL = (text, label) => {
  if (!listOpen) { body.push("\\begin{itemize}"); listOpen = true; }
  body.push(`\\item${label ? `[${esc(label)}]` : ""} ${runs(text)}`);
};
let figNo = 0, tabNo = 0;
function FIGURE(file, caption) {
  closeList();
  figNo++;
  body.push(`\\begin{figure}[!t]\n\\centering\n\\includegraphics[width=\\columnwidth]{figures/${file}}\n\\caption{${runs(caption)}}\n\\label{fig:${figNo}}\n\\end{figure}`);
  return figNo;
}
function TABLE(caption, header, rows, widths, notes) {
  closeList();
  tabNo++;
  const n = header.length;
  const spec = n === 2 ? "@{}l p{0.70\\columnwidth}@{}" : "@{}l" + "c".repeat(n - 1) + "@{}";
  const line = (r) => r.map((c) => runs(String(c))).join(" & ") + " \\\\";
  let t = `\\begin{table}[!t]\n\\caption{${runs(caption)}}\n\\label{tab:${tabNo}}\n\\centering\n\\footnotesize\n\\setlength{\\tabcolsep}{${n > 4 ? 3 : 5}pt}\n`;
  t += `\\begin{tabular}{${spec}}\n\\toprule\n${header.map((h) => `\\textbf{${runs(h)}}`).join(" & ")} \\\\\n\\midrule\n`;
  t += rows.map(line).join("\n") + "\n\\bottomrule\n\\end{tabular}\n";
  if (notes) t += `\\par\\smallskip\\parbox{\\columnwidth}{\\scriptsize ${runs(notes)}}\n`;
  t += "\\end{table}";
  body.push(t);
  return tabNo;
}
