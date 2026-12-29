// LMA-HN defence deck: native PowerPoint shapes/charts, named for animation post-processing.
// Shape objectName format:  A|<effect>|<delayMs>|<label>   (effect: fade, up, left, zoom, wipe)
const pptxgen = require("pptxgenjs");
const fs = require("fs");
const React = require("react");
const RDS = require("react-dom/server");
const sharp = require("sharp");
const fa = require("react-icons/fa");

const R = (n) => JSON.parse(fs.readFileSync(fs.existsSync(n + ".json") ? n + ".json" : "../results/" + n + ".json"));
const S = R("schemes"), NET = R("netsim").results.constrained_x100, SC = R("scaling"), A = R("attacks");
const NOTES = R("notes");

const C = { navy: "14233A", blue: "1F5F9E", orange: "C8641C", light: "F3F5F8", white: "FFFFFF",
  muted: "5A6475", sky: "8FBBE6", card2: "1E3352", line: "D5DAE1", ink: "14233A", pale: "E8EEF6" };
const HF = "Arial", BF = "Calibri";
const W = 13.333, M = 0.6;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.title = "Lightweight Mutual Authentication Using HMAC and Nonces";
pres.author = "Yousef A. Al-Ghamdi";
pres.theme = { headFontFace: HF, bodyFontFace: BF };

async function icon(Comp, color) {
  const svg = RDS.renderToStaticMarkup(React.createElement(Comp, { color: "#" + color, size: 256 }));
  const buf = await sharp(Buffer.from(svg)).resize(256, 256).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}
const N = (eff, d, l) => `A|${eff}|${d}|${l}`;
const shadow = () => ({ type: "outer", color: "000000", blur: 8, offset: 2, angle: 90, opacity: 0.12 });

let slideNo = 0;
function newSlide(dark, alt) {
  const s = pres.addSlide();
  s.background = { color: dark ? C.navy : alt ? C.light : C.white };
  const n = NOTES[slideNo++];
  s.addNotes(`[${n.who} · ${n.time}]\n\n${n.notes}`);
  if (slideNo > 1) s.addText(String(slideNo), { x: W - 1.1, y: 7.0, w: 0.6, h: 0.3, fontFace: BF, fontSize: 10,
    color: dark ? "8A98AD" : "8A93A3", align: "right", margin: 0, isTextBox: true, objectName: "pagenum" });
  return s;
}
function head(s, kicker, title, dark) {
  s.addText(kicker.toUpperCase(), { x: M, y: 0.42, w: 12, h: 0.32, fontFace: HF, fontSize: 12, bold: true,
    charSpacing: 3, color: dark ? C.sky : C.blue, margin: 0, isTextBox: true, objectName: N("fade", 0, "kicker") });
  s.addText(title, { x: M, y: 0.78, w: 12.1, h: 0.95, fontFace: HF, fontSize: 30, bold: true,
    color: dark ? C.white : C.ink, margin: 0, valign: "top", isTextBox: true, objectName: N("up", 150, "title") });
}
function card(s, x, y, w, h, d, label, dark) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08,
    fill: { color: dark ? C.card2 : C.white }, line: { color: dark ? C.card2 : C.line, width: 0.75 },
    shadow: dark ? undefined : shadow(), objectName: N("up", d, label) });
}
function txt(s, text, o) {
  s.addText(text, { fontFace: BF, fontSize: 16, color: C.ink, margin: 0, valign: "top", isTextBox: true, ...o });
}
function stat(s, x, y, w, big, label, color, d, dark) {
  card(s, x, y, w, 2.9, d, "card", dark);
  txt(s, big, { x: x + 0.35, y: y + 0.35, w: w - 0.7, h: 1.1, fontFace: HF, fontSize: 54, bold: true, color,
    valign: "middle", objectName: N("zoom", d + 250, "big") });
  txt(s, label, { x: x + 0.35, y: y + 1.6, w: w - 0.7, h: 1.15, fontSize: 15, color: dark ? "DFE6F0" : "34405A",
    objectName: N("up", d + 100, "label") });
}
function iconCircle(s, x, y, data, bg, d) {
  s.addShape(pres.shapes.OVAL, { x, y, w: 0.62, h: 0.62, fill: { color: bg }, line: { color: bg },
    objectName: N("zoom", d, "iconbg") });
  s.addImage({ data, x: x + 0.15, y: y + 0.15, w: 0.32, h: 0.32, objectName: N("zoom", d, "icon"),
    altText: "icon" });
}

(async () => {
  const IC = {
    bug: await icon(fa.FaBug, C.white), chip: await icon(fa.FaMicrochip, C.white), wifi: await icon(fa.FaWifi, C.white),
    cog: await icon(fa.FaCogs, C.white), search: await icon(fa.FaSearch, C.white), flask: await icon(fa.FaFlask, C.white),
    key: await icon(fa.FaKey, C.white), lock: await icon(fa.FaLock, C.white), eye: await icon(fa.FaEyeSlash, C.white),
    ruler: await icon(fa.FaRulerCombined, C.white), shield: await icon(fa.FaShieldAlt, C.white),
    secret: await icon(fa.FaUserSecret, C.white), server: await icon(fa.FaServer, C.white),
  };

  // 1 COVER ---------------------------------------------------------------
  { const s = newSlide(true);
    txt(s, "CYBER SECURITY RESEARCH PROJECT", { x: M, y: 0.8, w: 8, h: 0.35, fontFace: HF, fontSize: 13, bold: true,
      charSpacing: 3, color: C.sky, objectName: N("fade", 0, "kicker") });
    txt(s, "Lightweight Mutual Authentication Using HMAC & Nonces", { x: M, y: 1.35, w: 7.4, h: 2.4, fontFace: HF,
      fontSize: 42, bold: true, color: C.white, objectName: N("left", 200, "title") });
    txt(s, "LMA-HN: a three-message protocol for constrained IoT devices", { x: M, y: 3.85, w: 7.2, h: 0.5,
      fontSize: 18, color: "C9D2DF", objectName: N("fade", 600, "sub") });
    // motif: device <-> server handshake
    const dx = 8.75, sx = 11.85, top = 1.5;
    [[dx, "Device", IC.chip], [sx, "Server", IC.server]].forEach(([x, l, ic], i) => {
      s.addShape(pres.shapes.OVAL, { x: x - 0.45, y: top, w: 0.9, h: 0.9, fill: { color: i ? C.orange : C.blue },
        line: { color: i ? C.orange : C.blue }, objectName: N("zoom", 400 + i * 150, "node") });
      s.addImage({ data: ic, x: x - 0.22, y: top + 0.23, w: 0.44, h: 0.44, altText: l, objectName: N("zoom", 400 + i * 150, "nodeic") });
      txt(s, l, { x: x - 0.8, y: top + 1.0, w: 1.6, h: 0.35, fontSize: 14, color: "C9D2DF", align: "center",
        objectName: N("fade", 500 + i * 150, "nodel") });
      s.addShape(pres.shapes.LINE, { x, y: top + 1.45, w: 0, h: 2.4, line: { color: "51627C", width: 1.25, dashType: "dash" },
        objectName: N("fade", 600, "life") });
    });
    [["M1", true, 2.25], ["M2", false, 2.95], ["M3", true, 3.65]].forEach(([m, right, yy], i) => {
      const y = top + yy;
      s.addShape(pres.shapes.LINE, { x: dx, y, w: sx - dx, h: 0, flipH: !right,
        line: { color: C.white, width: 2, endArrowType: "triangle" }, objectName: N("wipe" + (right ? "R" : "L"), 900 + i * 350, "arrow") });
      txt(s, m, { x: (dx + sx) / 2 - 0.4, y: y - 0.36, w: 0.8, h: 0.3, fontFace: HF, fontSize: 13, bold: true,
        color: C.sky, align: "center", objectName: N("fade", 1000 + i * 350, "mlabel") });
    });
    txt(s, [{ text: "Yousef A. Al-Ghamdi", options: { bold: true, fontSize: 18, color: C.white, breakLine: true } },
            { text: "youssefbinaziz@gmail.com", options: { fontSize: 14, color: "C9D2DF" } }],
      { x: M, y: 6.05, w: 6, h: 0.8, objectName: N("up", 1300, "author") });
  }

  // 2 PROBLEM -------------------------------------------------------------
  { const s = newSlide(false, true);
    head(s, "The problem", "IoT devices must prove who they are, on a tiny budget");
    const cw = 3.85, g = 0.32;
    [["600k", "Devices taken over by the Mirai botnet, mostly through weak device authentication.", C.orange, IC.bug, C.orange],
     ["KBs", "RAM on small IoT chips: too little for heavy certificate-based security.", C.blue, IC.chip, C.blue],
     ["127 B", "One IEEE 802.15.4 radio frame. Big messages get split, and one lost piece loses it all.", C.blue, IC.wifi, C.blue]]
    .forEach(([b, l, col, ic, bg], i) => {
      const x = M + i * (cw + g), d = 400 + i * 180;
      card(s, x, 2.15, cw, 3.55, d, "card");
      iconCircle(s, x + 0.35, 2.45, ic, bg, d + 120);
      txt(s, b, { x: x + 0.35, y: 3.2, w: cw - 0.7, h: 1.0, fontFace: HF, fontSize: 52, bold: true, color: col,
        valign: "middle", objectName: N("zoom", d + 250, "big") });
      txt(s, l, { x: x + 0.35, y: 4.3, w: cw - 0.7, h: 1.2, fontSize: 15, color: "34405A", objectName: N("up", d + 150, "label") });
    });
    txt(s, "Sources: Antonakakis et al., USENIX Security 2017; RFC 7228; IEEE Std 802.15.4-2020.",
      { x: M, y: 6.95, w: 10, h: 0.3, fontSize: 11, color: C.muted, objectName: N("fade", 1100, "src") });
  }

  // 3 CONTRIBUTIONS -------------------------------------------------------
  { const s = newSlide();
    head(s, "Contributions", "One primitive, three messages, measured end to end");
    const cw = 3.85, g = 0.32;
    [["1", "Protocol", "LMA-HN: mutual authentication plus a session key, from HMAC-SHA256, HKDF and 128-bit nonces only.", IC.cog],
     ["2", "Analysis", "Dolev–Yao analysis, a concrete forgery bound, a BAN-logic view and a released Tamarin model.", IC.search],
     ["3", "Evaluation", "5,000-trial attack experiments with ablation, 5 baselines, and an IEEE 802.15.4 network simulation.", IC.flask]]
    .forEach(([n, h, b, ic], i) => {
      const x = M + i * (cw + g), d = 400 + i * 200, bg = i === 2 ? C.orange : C.blue;
      card(s, x, 2.15, cw, 3.9, d, "card");
      iconCircle(s, x + 0.35, 2.5, ic, bg, d + 150);
      txt(s, `${n} · ${h}`, { x: x + 0.35, y: 3.35, w: cw - 0.7, h: 0.5, fontFace: HF, fontSize: 22, bold: true,
        objectName: N("up", d + 150, "h") });
      txt(s, b, { x: x + 0.35, y: 4.0, w: cw - 0.7, h: 1.8, fontSize: 16, color: "34405A", objectName: N("up", d + 220, "b") });
    });
  }

  // 4 THREAT MODEL ----------------------------------------------------------
  { const s = newSlide(false, true);
    head(s, "System & threat model", "A device, a gateway, a shared key, and an attacker who owns the network");
    card(s, M, 2.1, 5.7, 4.6, 400, "leftcard");
    iconCircle(s, M + 0.35, 2.4, IC.key, C.blue, 500);
    txt(s, "Setup", { x: M + 1.15, y: 2.5, w: 4, h: 0.45, fontFace: HF, fontSize: 20, bold: true, objectName: N("up", 500, "h") });
    const bl = (arr) => arr.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < arr.length - 1 } }));
    txt(s, bl(["Unique 64-bit ID and 256-bit pre-shared key K", "Server keeps a table ID → K", "No PKI, no PUF, no synced clocks"]),
      { x: M + 0.35, y: 3.15, w: 5.1, h: 1.2, fontSize: 15, paraSpaceAfter: 4, objectName: N("up", 650, "list1") });
    iconCircle(s, M + 0.35, 4.45, IC.secret, C.orange, 800);
    txt(s, "Dolev–Yao attacker", { x: M + 1.15, y: 4.55, w: 4, h: 0.45, fontFace: HF, fontSize: 20, bold: true, objectName: N("up", 800, "h2") });
    txt(s, bl(["Listens, replays, drops, changes, injects", "Opens unlimited sessions", "Does not know K"]),
      { x: M + 0.35, y: 5.2, w: 5.1, h: 1.2, fontSize: 15, paraSpaceAfter: 4, objectName: N("up", 950, "list2") });
    const rows = [["Goal", "Meaning"], ["G1 / G2", "Device and server authentication"], ["G3", "Freshness: no replay or reflection"],
      ["G4", "Integrity of every field"], ["G5", "Fresh, secret session key"], ["G6", "Few symmetric ops, one frame per message"]];
    s.addTable(rows.map((r, i) => r.map((c) => ({ text: c, options: { bold: i === 0, color: i === 0 ? C.white : C.ink,
      fill: { color: i === 0 ? C.navy : i % 2 ? C.white : C.pale } } }))),
      { x: 6.75, y: 2.1, w: 5.98, colW: [1.3, 4.68], rowH: 0.62, fontFace: BF, fontSize: 15, valign: "middle",
        border: { type: "solid", pt: 0.5, color: C.line }, margin: [0.04, 0.12, 0.04, 0.12], objectName: N("left", 700, "goals") });
  }

  // 5 PROTOCOL --------------------------------------------------------------
  { const s = newSlide();
    head(s, "The protocol", "LMA-HN in three messages");
    const dx = 1.6, sx = 6.6, top = 2.0;
    [[dx, "Device D", C.blue], [sx, "Server S", C.orange]].forEach(([x, l, col], i) => {
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x - 0.85, y: top, w: 1.7, h: 0.6, rectRadius: 0.08, fill: { color: col },
        line: { color: col }, objectName: N("zoom", 300 + i * 120, "box") });
      txt(s, l, { x: x - 0.85, y: top, w: 1.7, h: 0.6, fontFace: HF, fontSize: 16, bold: true, color: C.white,
        align: "center", valign: "middle", objectName: N("zoom", 300 + i * 120, "boxl") });
      s.addShape(pres.shapes.LINE, { x, y: top + 0.6, w: 0, h: 4.25, line: { color: "9AA5B5", width: 1.25, dashType: "dash" },
        objectName: N("fade", 500, "life") });
    });
    const msgs = [
      ["M1:  ID_D, N_D", "Fresh 128-bit nonce from the device", true, 3.05],
      ["M2:  ID_S, N_S, T_S", "T_S = HMAC(K_a, \"S2D\" ‖ IDs ‖ N_D ‖ N_S)", false, 4.25],
      ["M3:  ID_D, T_D", "T_D = HMAC(K_a, \"D2S\" ‖ IDs ‖ N_S ‖ N_D)", true, 5.45]];
    msgs.forEach(([lab, sub, right, y], i) => {
      const d = 800 + i * 650;
      s.addShape(pres.shapes.LINE, { x: dx, y, w: sx - dx, h: 0, flipH: !right,
        line: { color: C.ink, width: 2.25, endArrowType: "triangle" }, objectName: N(right ? "wipeR" : "wipeL", d, "arrow") });
      txt(s, lab, { x: dx + 0.2, y: y - 0.45, w: sx - dx - 0.4, h: 0.38, fontFace: HF, fontSize: 16, bold: true,
        align: "center", objectName: N("fade", d + 250, "mlab") });
      txt(s, sub, { x: dx + 0.1, y: y + 0.08, w: sx - dx - 0.2, h: 0.34, fontSize: 13, italic: true, color: C.muted,
        align: "center", objectName: N("fade", d + 350, "msub") });
    });
    txt(s, "Both derive  SK = HKDF(K, N_D ‖ N_S, \"sk\" ‖ IDs)", { x: 0.75, y: 6.35, w: 6.7, h: 0.45, fontSize: 15, bold: true,
      color: C.blue, align: "center", fill: { color: C.pale }, objectName: N("up", 2900, "sk") });
    // right column
    card(s, 8.15, 2.0, 4.58, 4.8, 500, "rcard");
    txt(s, "Why it's light", { x: 8.5, y: 2.3, w: 4, h: 0.45, fontFace: HF, fontSize: 20, bold: true, objectName: N("up", 650, "rh") });
    [["123", "bytes in total (25 + 57 + 41)"], ["3", "radio frames, no fragmentation"], ["2", "HMACs per side, plus one HKDF"]]
    .forEach(([b, l], i) => {
      const y = 3.0 + i * 1.18;
      txt(s, b, { x: 8.5, y, w: 1.4, h: 0.9, fontFace: HF, fontSize: 40, bold: true, color: i ? C.blue : C.orange,
        valign: "middle", objectName: N("zoom", 900 + i * 200, "rb") });
      txt(s, l, { x: 9.95, y, w: 2.6, h: 0.9, fontSize: 15, color: "34405A", valign: "middle", objectName: N("fade", 950 + i * 200, "rl") });
    });
  }

  // 6 RATIONALE -------------------------------------------------------------
  { const s = newSlide(false, true);
    head(s, "Design rationale", "Every element blocks one concrete attack");
    const items = [["Server nonce N_S", "Replaying recorded (M1, M3) to the server"], ["Device nonce N_D", "Replaying a recorded M2 to the device"],
      ["Direction labels S2D / D2S", "Reflecting the server's tag back as the device's"], ["Both IDs inside the MAC", "Redirecting a tag to another partner (Lowe-style)"],
      ["Constant-time comparison", "Byte-by-byte timing side channel (Kocher)"], ["Key separation K → K_a", "Tag key ever keying the session key"]];
    items.forEach(([a, b], i) => {
      const col = i % 2, row = Math.floor(i / 2), x = M + col * 6.18, y = 2.1 + row * 1.55, d = 400 + i * 150;
      card(s, x, y, 5.95, 1.35, d, "rcard");
      iconCircle(s, x + 0.3, y + 0.36, IC.shield, i < 3 ? C.orange : C.blue, d + 100);
      txt(s, a, { x: x + 1.15, y: y + 0.2, w: 4.6, h: 0.42, fontFace: HF, fontSize: 17, bold: true, objectName: N("up", d + 100, "a") });
      txt(s, "Blocks: " + b, { x: x + 1.15, y: y + 0.66, w: 4.6, h: 0.5, fontSize: 14, color: "34405A", objectName: N("up", d + 160, "b") });
    });
  }

  // 7 ANALYSIS (dark) ---------------------------------------------------------
  { const s = newSlide(true);
    head(s, "Security analysis", "Forging a tag is as hard as breaking HMAC", true);
    card(s, M, 2.1, 12.13, 1.6, 400, "fcard", true);
    txt(s, [{ text: "Adv  ≤  Adv", options: {} }, { text: "prf", options: { superscript: true } }, { text: "HMAC", options: { subscript: true } },
            { text: "  +  q / 2", options: {} }, { text: "t", options: { superscript: true } }, { text: "  +  s² / 2", options: {} },
            { text: "128", options: { superscript: true } }],
      { x: M + 0.4, y: 2.25, w: 11.3, h: 0.8, fontFace: HF, fontSize: 32, bold: true, color: C.white, valign: "middle",
        objectName: N("zoom", 650, "formula") });
    txt(s, "q = forgery attempts · s = honest sessions · t = tag bits.  With t = 256 and s = 2³², the last two terms are negligible.",
      { x: M + 0.4, y: 3.05, w: 11.3, h: 0.5, fontSize: 15, color: "C9D2DF", objectName: N("fade", 900, "fsub") });
    [["BAN-logic view", "D sees {N_D, N_S} under shared key K and knows N_D is fresh, so S is present right now. The same argument works for S.", IC.search],
     ["Tamarin model", "Released for independent verification. Not run in this work, so no Tamarin results are claimed.", IC.flask]]
    .forEach(([h, b, ic], i) => {
      const x = M + i * 6.18, d = 1100 + i * 220;
      card(s, x, 4.05, 5.95, 2.6, d, "c", true);
      iconCircle(s, x + 0.35, 4.35, ic, i ? C.orange : C.blue, d + 100);
      txt(s, h, { x: x + 1.15, y: 4.45, w: 4.5, h: 0.45, fontFace: HF, fontSize: 20, bold: true, color: C.white, objectName: N("up", d + 100, "h") });
      txt(s, b, { x: x + 0.35, y: 5.15, w: 5.25, h: 1.3, fontSize: 15, color: "DFE6F0", objectName: N("up", d + 180, "b") });
    });
  }

  // 8 ABLATION heatmap --------------------------------------------------------
  { const s = newSlide();
    head(s, "Attack experiments · 5,000 trials per cell", "Full protocol: 0%.  Remove one element: 100%.");
    const rows = ["LMA-HN (full)", "no server nonce", "no device nonce", "no direction labels"];
    const cols = [["replay_to_server", "Replay to S"], ["replay_to_device", "Replay to D"], ["reflection", "Reflection"],
      ["device_impersonation", "Imperson. D"], ["server_impersonation", "Imperson. S"], ["mitm_bitflip", "MITM modify"]];
    const hdr = [{ text: "", options: { fill: { color: C.white } } }, ...cols.map((c) => ({ text: c[1], options: { bold: true, fill: { color: C.navy }, color: C.white, align: "center" } }))];
    const body = rows.map((r) => [{ text: r, options: { bold: true, fill: { color: C.pale }, color: C.ink } },
      ...cols.map(([k]) => { const d = A[r][k]; const v = Math.round(100 * (d.successes ?? d.undetected) / d.trials);
        return { text: v + "%", options: { bold: true, align: "center", color: v > 50 ? C.white : "2E7D4F", fill: { color: v > 50 ? "B23A2E" : "E6F4EC" } } }; })]);
    s.addTable([hdr, ...body], { x: M, y: 2.1, w: 8.4, colW: [2.1, 1.05, 1.05, 1.05, 1.05, 1.05, 1.05], rowH: 0.78, fontFace: BF,
      fontSize: 14, valign: "middle", border: { type: "solid", pt: 1.5, color: C.white }, margin: [0.04, 0.08, 0.04, 0.1],
      objectName: N("zoom", 450, "heat") });
    card(s, 9.35, 2.1, 3.38, 3.9, 800, "rc");
    txt(s, [{ text: "Green", options: { bold: true, color: "2E7D4F" } }, { text: " = attack failed every time.", options: { breakLine: true } },
            { text: " ", options: { breakLine: true, fontSize: 8 } },
            { text: "Red", options: { bold: true, color: "B23A2E" } }, { text: " = attack worked every time.", options: { breakLine: true } },
            { text: " ", options: { breakLine: true, fontSize: 8 } },
            { text: "Each missing element opens exactly the attack it was designed to stop.", options: {} }],
      { x: 9.65, y: 2.4, w: 2.85, h: 3.4, fontSize: 16, color: "34405A", objectName: N("up", 1000, "legend") });
    txt(s, "All 5,000 session keys under one long-term key were distinct.", { x: M, y: 6.15, w: 8.4, h: 0.4, fontSize: 15,
      italic: true, color: C.muted, objectName: N("fade", 1300, "foot") });
  }

  // 9 FORGERY -----------------------------------------------------------------
  { const s = newSlide(false, true);
    head(s, "Validating the model", "Measured forgeries match theory; timestamps leak replays");
    const cw = 3.85, g = 0.32;
    [["769", "Forgeries with an 8-bit tag in 200,000 tries. Theory says 781.", C.blue],
     ["0", "Forgeries with a 128-bit tag in 200,000 tries.", C.blue],
     ["50.4%", "Replays that worked against one-pass timestamp HMAC (±2 s, no cache).", C.orange]]
    .forEach(([b, l, col], i) => stat(s, M + i * (cw + g), 2.3, cw, b, l, col, 400 + i * 220));
    txt(s, "A replay cache brings the timestamp attack to 0%, but needs synced clocks and server state. LMA-HN needs neither.",
      { x: M, y: 5.6, w: 12.1, h: 0.7, fontSize: 16, color: C.muted, objectName: N("fade", 1300, "foot") });
  }

  // 10 COMPUTE chart ------------------------------------------------------------
  const SHORT = { "LMA-HN (HMAC-SHA256)": "LMA-HN SHA-256", "LMA-HN (HMAC-SHA512)": "LMA-HN SHA-512", "LMA-HN + X25519 (FS)": "LMA-HN +FS",
    "ECDHE-X25519 + Ed25519": "X25519 + Ed25519", "ECDHE-P256 + ECDSA-P256": "P-256 + ECDSA", "RSA-2048 signatures": "RSA-2048" };
  const keys = Object.keys(S);
  const chartBase = { catAxisLabelColor: C.muted, valAxisLabelColor: C.muted, catAxisLabelFontFace: BF, valAxisLabelFontFace: BF,
    catAxisLabelFontSize: 13, valAxisLabelFontSize: 12, valGridLine: { color: "E3E7ED", size: 0.75 }, catGridLine: { style: "none" },
    dataLabelFontFace: BF, dataLabelFontSize: 12, dataLabelColor: C.ink };
  { const s = newSlide();
    head(s, "Computation cost · 5,000 handshakes per scheme", "About 24× less device computation than Ed25519");
    const order = [...keys].reverse();
    s.addChart(pres.charts.BAR, [{ name: "Device µs", labels: order.map((k) => SHORT[k]), values: order.map((k) => +S[k].device.median_us.toFixed(1)) }],
      { x: M, y: 2.0, w: 8.2, h: 4.8, barDir: "bar", chartColors: order.map((k) => (k === "LMA-HN (HMAC-SHA256)" ? C.orange : C.blue)),
        ...chartBase, showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.0", valAxisLogScaleBase: 10,
        valAxisMinVal: 1, valAxisMaxVal: 1000, showLegend: false, barGapWidthPct: 45,
        showValAxisTitle: true, valAxisTitle: "Device time per handshake (µs, log scale)", valAxisTitleFontSize: 12, valAxisTitleColor: C.muted,
        objectName: N("wipeR", 450, "chart") });
    txt(s, "8.7 µs", { x: 9.2, y: 2.3, w: 3.6, h: 1.1, fontFace: HF, fontSize: 54, bold: true, color: C.blue, objectName: N("zoom", 1100, "big") });
    txt(s, "Device-side median per LMA-HN handshake", { x: 9.2, y: 3.4, w: 3.5, h: 0.7, fontSize: 16, color: "34405A", objectName: N("fade", 1200, "l") });
    txt(s, [{ text: "Ed25519: 209 µs (24×)", options: { breakLine: true } }, { text: "P-256: 221 µs (25×)", options: { breakLine: true } },
            { text: "RSA-2048: 380 µs (43×)", options: { breakLine: true } }, { text: "Forward-secure mode: 83 µs", options: {} }],
      { x: 9.2, y: 4.3, w: 3.5, h: 1.6, fontSize: 15, color: C.muted, paraSpaceAfter: 4, objectName: N("up", 1350, "l2") });
    txt(s, "Measured in Python on a server CPU.", { x: 9.2, y: 6.2, w: 3.5, h: 0.4, fontSize: 12, italic: true, color: C.muted, objectName: N("fade", 1500, "n") });
  }

  // 11 BYTES chart ----------------------------------------------------------------
  { const s = newSlide(false, true);
    head(s, "Communication cost", "123 bytes, three frames, no fragmentation");
    s.addChart(pres.charts.BAR, ["M1", "M2", "M3"].map((m) => ({ name: m, labels: keys.map((k) => SHORT[k]), values: keys.map((k) => S[k].sizes[m]) })),
      { x: M, y: 2.0, w: 8.2, h: 4.8, barDir: "col", barGrouping: "stacked", chartColors: ["9DC3E6", C.blue, C.navy], ...chartBase,
        catAxisLabelFontSize: 12, showLegend: true, legendPos: "t", legendFontSize: 13, legendFontFace: BF, legendColor: C.muted,
        showValAxisTitle: true, valAxisTitle: "Bytes per handshake", valAxisTitleFontSize: 12, valAxisTitleColor: C.muted,
        barGapWidthPct: 55, objectName: N("wipeU", 450, "chart") });
    txt(s, "−61%", { x: 9.2, y: 2.3, w: 3.6, h: 1.1, fontFace: HF, fontSize: 54, bold: true, color: C.orange, objectName: N("zoom", 1100, "big") });
    txt(s, "Fewer bytes than the Ed25519 exchange (315 B in 5 frames)", { x: 9.2, y: 3.4, w: 3.5, h: 0.9, fontSize: 16, color: "34405A", objectName: N("fade", 1200, "l") });
    txt(s, "Air time: 7.7 ms vs 16.3 ms. Radio energy grows with air time.", { x: 9.2, y: 4.55, w: 3.5, h: 0.9, fontSize: 15, color: C.muted, objectName: N("up", 1350, "l2") });
  }

  // 12 NETWORK chart ----------------------------------------------------------------
  { const s = newSlide();
    head(s, "Network simulation · 20,000 runs per point", "Small messages survive lossy multi-hop links");
    const pick = ["LMA-HN (HMAC-SHA256)", "ECDHE-X25519 + Ed25519", "RSA-2048 signatures"];
    const losses = NET[pick[0]].filter((r) => r.hops === 3).map((r) => Math.round(r.p * 100) + "%");
    s.addChart(pres.charts.LINE, pick.map((k) => ({ name: SHORT[k], labels: losses,
      values: NET[k].filter((r) => r.hops === 3).map((r) => +(100 * r.success_rate).toFixed(1)) })),
      { x: M, y: 2.0, w: 8.2, h: 4.8, chartColors: [C.blue, C.orange, "8A93A3"], lineSize: 3, lineDataSymbol: "circle", lineDataSymbolSize: 8,
        ...chartBase, showLegend: true, legendPos: "t", legendFontSize: 13, legendFontFace: BF, legendColor: C.muted,
        valAxisMinVal: 0, valAxisMaxVal: 100, showValAxisTitle: true, valAxisTitle: "Handshakes completed, 3 hops (%)", valAxisTitleFontSize: 12,
        valAxisTitleColor: C.muted, showCatAxisTitle: true, catAxisTitle: "Frame loss rate", catAxisTitleFontSize: 12, catAxisTitleColor: C.muted,
        objectName: N("wipeR", 450, "chart") });
    txt(s, "91.9%", { x: 9.2, y: 2.3, w: 3.6, h: 1.1, fontFace: HF, fontSize: 54, bold: true, color: C.blue, objectName: N("zoom", 1200, "big") });
    txt(s, [{ text: "completed at 20% loss, 3 hops, vs ", options: {} }, { text: "59.2%", options: { bold: true, color: C.orange } },
            { text: " for Ed25519 and ", options: {} }, { text: "25.4%", options: { bold: true, color: C.orange } }, { text: " for RSA.", options: {} }],
      { x: 9.2, y: 3.4, w: 3.5, h: 1.2, fontSize: 16, color: "34405A", objectName: N("fade", 1300, "l") });
    txt(s, "802.15.4 at 250 kbit/s, CSMA backoff, 1 s timeout doubling, 4 retries. Device compute ×100 (assumed).",
      { x: 9.2, y: 4.85, w: 3.5, h: 1.2, fontSize: 13, color: C.muted, objectName: N("up", 1450, "l2") });
  }

  // 13 SCALE chart -------------------------------------------------------------------
  { const s = newSlide(false, true);
    head(s, "Server scalability · one CPU core", "72 bytes of state per device, O(1) lookup");
    const ks = Object.keys(SC);
    s.addChart(pres.charts.BAR, [{ name: "Handshakes/s", labels: ks.map((k) => (+k).toLocaleString("en-US") + " devices"),
      values: ks.map((k) => Math.round(SC[k].handshakes_per_s)) }],
      { x: M, y: 2.0, w: 8.2, h: 4.8, barDir: "col", chartColors: [C.blue], ...chartBase, showValue: true, dataLabelPosition: "outEnd",
        dataLabelFormatCode: "#,##0", valAxisLabelFormatCode: "#,##0", showLegend: false, barGapWidthPct: 60,
        showValAxisTitle: true, valAxisTitle: "Handshakes per second", valAxisTitleFontSize: 12, valAxisTitleColor: C.muted,
        objectName: N("wipeU", 450, "chart") });
    txt(s, "73k", { x: 9.2, y: 2.3, w: 3.6, h: 1.1, fontFace: HF, fontSize: 54, bold: true, color: C.blue, objectName: N("zoom", 1100, "big") });
    txt(s, "Handshakes per second with 100,000 registered devices", { x: 9.2, y: 3.4, w: 3.5, h: 0.9, fontSize: 16, color: "34405A", objectName: N("fade", 1200, "l") });
    txt(s, "The small drop comes from the CPU cache, not the protocol.", { x: 9.2, y: 4.55, w: 3.5, h: 0.9, fontSize: 15, color: C.muted, objectName: N("up", 1350, "l2") });
  }

  // 14 LIMITS --------------------------------------------------------------------------
  { const s = newSlide();
    head(s, "Limitations", "What LMA-HN does not solve");
    [["Forward secrecy", "Basic mode has none: a later leak of K exposes recorded sessions. Use LMA-HN+FS (X25519) or EDHOC.", IC.lock, C.orange],
     ["Device capture", "Security rests on K staying secret. Use a unique key per device and secure storage.", IC.key, C.orange],
     ["Privacy", "ID_D travels in clear, so sessions can be linked. Rotating pseudonyms are future work.", IC.eye, C.blue],
     ["Measurement scope", "Python on a server CPU plus simulation. Ratios and sizes are solid; real chip timings still need testing.", IC.ruler, C.blue]]
    .forEach(([h, b, ic, bg], i) => {
      const x = M + (i % 2) * 6.18, y = 2.05 + Math.floor(i / 2) * 2.4, d = 400 + i * 200;
      card(s, x, y, 5.95, 2.15, d, "c");
      iconCircle(s, x + 0.35, y + 0.35, ic, bg, d + 120);
      txt(s, h, { x: x + 1.2, y: y + 0.42, w: 4.5, h: 0.45, fontFace: HF, fontSize: 20, bold: true, objectName: N("up", d + 120, "h") });
      txt(s, b, { x: x + 0.35, y: y + 1.1, w: 5.3, h: 0.95, fontSize: 15, color: "34405A", objectName: N("up", d + 200, "b") });
    });
  }

  // 15 CONCLUSION (dark) ----------------------------------------------------------------
  { const s = newSlide(true);
    head(s, "Conclusion", "One primitive is enough for IoT mutual authentication, if every detail is right", true);
    const cw = 3.85, g = 0.32;
    [["0%", "Attack success on the full protocol; 100% when any single element is removed.", C.sky],
     ["24×", "Less device computation than an Ed25519 ECDHE handshake.", C.sky],
     ["123 B", "In three unfragmented frames; 91.9% completion at 20% loss over 3 hops.", "E08A3C"]]
    .forEach(([b, l, col], i) => stat(s, M + i * (cw + g), 2.4, cw, b, l, col, 500 + i * 250, true));
    txt(s, "Next: run it on a real chip, measure energy, and run the Tamarin model.", { x: M, y: 5.75, w: 12.1, h: 0.5, fontSize: 17,
      color: "C9D2DF", objectName: N("fade", 1500, "next") });
  }

  // 16 THANKS ------------------------------------------------------------------------------
  { const s = newSlide(true);
    txt(s, "Thank you", { x: M, y: 2.3, w: 12, h: 1.3, fontFace: HF, fontSize: 60, bold: true, color: C.white, objectName: N("up", 0, "t") });
    txt(s, "Questions and discussion", { x: M, y: 3.6, w: 12, h: 0.6, fontSize: 24, color: C.sky, objectName: N("fade", 400, "q") });
    txt(s, [{ text: "Yousef A. Al-Ghamdi", options: { breakLine: true } }, { text: "github.com/iyousef-hub/LMA-HN", options: {} }],
      { x: M, y: 5.6, w: 12, h: 0.9, fontSize: 15, color: "C9D2DF", objectName: N("fade", 700, "names") });
  }

  await pres.writeFile({ fileName: "raw.pptx" });
  console.log("written");
})();
