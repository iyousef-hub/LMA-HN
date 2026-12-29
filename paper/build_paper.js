// Builds the IEEE two-column paper (Word) from results/*.json and figures/*.png
const fs = require("fs");
const path = require("path");
const sizeOf = (f) => { const b = fs.readFileSync(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, AlignmentType,
  WidthType, BorderStyle, SectionType, TabStopType, ShadingType, VerticalAlign,
} = require("docx");

const R = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "results", n + ".json")));
const S = R("schemes"), A = R("attacks"), PR = R("primitives"), SC = R("scaling"),
  NET = R("netsim").results, ENV = R("environment");
const FIG = (n) => path.join(__dirname, "..", "figures", n);

// ----------------------------------------------------------------- numbers
const L = "LMA-HN (HMAC-SHA256)", ED = "ECDHE-X25519 + Ed25519", P256 = "ECDHE-P256 + ECDSA-P256",
  RSA = "RSA-2048 signatures", FS = "LMA-HN + X25519 (FS)", L512 = "LMA-HN (HMAC-SHA512)";
const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2), f0 = (x) => Math.round(x).toLocaleString("en-US");
const dev = (k) => S[k].device.median_us, srv = (k) => S[k].server.median_us, by = (k) => S[k].sizes.total;
const ratio = (k) => dev(k) / dev(L);
const net = (scale, k, hops, p) => NET[scale][k].find((r) => r.hops === hops && Math.abs(r.p - p) < 1e-9);
const frames = (k) => Object.values(NET.host_cpu[k][0].frames).reduce((a, b) => a + b, 0);
const N = A["LMA-HN (full)"].replay_to_server.trials;
const TT = A.truncated_tag_forgery, TS = A.timestamp_baseline;
const scaleKeys = Object.keys(SC);

// ----------------------------------------------------------------- refs
const REFS = {
  mirai: 'M. Antonakakis *et al.*, "Understanding the Mirai botnet," in *Proc. 26th USENIX Security Symp.*, Vancouver, BC, Canada, 2017, pp. 1093–1110.',
  rfc7228: 'C. Bormann, M. Ersue, and A. Keranen, "Terminology for constrained-node networks," IETF RFC 7228, May 2014.',
  wander: 'A. Wander, N. Gura, H. Eberle, V. Gupta, and S. C. Shantz, "Energy analysis of public-key cryptography for wireless sensor networks," in *Proc. 3rd IEEE Int. Conf. Pervasive Comput. Commun. (PerCom)*, 2005, pp. 324–328.',
  elhajj: 'M. El-hajj, A. Fadlallah, M. Chamoun, and A. Serhrouchni, "A survey of Internet of Things (IoT) authentication schemes," *Sensors*, vol. 19, no. 5, Art. no. 1141, 2019.',
  rfc2104: 'H. Krawczyk, M. Bellare, and R. Canetti, "HMAC: Keyed-hashing for message authentication," IETF RFC 2104, Feb. 1997.',
  bck96: 'M. Bellare, R. Canetti, and H. Krawczyk, "Keying hash functions for message authentication," in *Advances in Cryptology—CRYPTO ’96*, LNCS, vol. 1109. Berlin, Germany: Springer, 1996, pp. 1–15.',
  fips198: 'National Institute of Standards and Technology, "The keyed-hash message authentication code (HMAC)," FIPS PUB 198-1, Jul. 2008.',
  rfc5869: 'H. Krawczyk and P. Eronen, "HMAC-based extract-and-expand key derivation function (HKDF)," IETF RFC 5869, May 2010.',
  ns78: 'R. M. Needham and M. D. Schroeder, "Using encryption for authentication in large networks of computers," *Commun. ACM*, vol. 21, no. 12, pp. 993–999, Dec. 1978.',
  lowe95: 'G. Lowe, "An attack on the Needham–Schroeder public-key authentication protocol," *Inf. Process. Lett.*, vol. 56, no. 3, pp. 131–133, 1995.',
  iso9798: 'ISO/IEC 9798-4:1999, *Information technology—Security techniques—Entity authentication—Part 4: Mechanisms using a cryptographic check function*, ISO/IEC, Geneva, Switzerland, 1999.',
  turk: 'M. Turkanović, B. Brumen, and M. Hölbl, "A novel user authentication and key agreement scheme for heterogeneous ad hoc wireless sensor networks, based on the Internet of Things notion," *Ad Hoc Netw.*, vol. 20, pp. 96–112, 2014.',
  wazid: 'M. Wazid, A. K. Das, V. Odelu, N. Kumar, M. Conti, and M. Jo, "Design of secure user authenticated key management protocol for generic IoT networks," *IEEE Internet Things J.*, vol. 5, no. 1, pp. 269–282, Feb. 2018.',
  esfahani: 'A. Esfahani *et al.*, "A lightweight authentication mechanism for M2M communications in industrial IoT environment," *IEEE Internet Things J.*, vol. 6, no. 1, pp. 288–296, Feb. 2019.',
  aman: 'M. N. Aman, K. C. Chua, and B. Sikdar, "Mutual authentication in IoT systems using physical unclonable functions," *IEEE Internet Things J.*, vol. 4, no. 5, pp. 1327–1340, Oct. 2017.',
  gope: 'P. Gope and B. Sikdar, "Lightweight and privacy-preserving two-factor authentication scheme for IoT devices," *IEEE Internet Things J.*, vol. 6, no. 1, pp. 580–589, Feb. 2019.',
  dtls13: 'E. Rescorla, H. Tschofenig, and N. Modadugu, "The Datagram Transport Layer Security (DTLS) protocol version 1.3," IETF RFC 9147, Apr. 2022.',
  rfc4279: 'P. Eronen and H. Tschofenig, Eds., "Pre-shared key ciphersuites for Transport Layer Security (TLS)," IETF RFC 4279, Dec. 2005.',
  coap: 'Z. Shelby, K. Hartke, and C. Bormann, "The Constrained Application Protocol (CoAP)," IETF RFC 7252, Jun. 2014.',
  oscore: 'G. Selander, J. Mattsson, F. Palombini, and L. Seitz, "Object security for constrained RESTful environments (OSCORE)," IETF RFC 8613, Jul. 2019.',
  edhoc: 'G. Selander, J. Preuß Mattsson, and F. Palombini, "Ephemeral Diffie-Hellman over COSE (EDHOC)," IETF RFC 9528, Mar. 2024.',
  dy83: 'D. Dolev and A. C. Yao, "On the security of public key protocols," *IEEE Trans. Inf. Theory*, vol. 29, no. 2, pp. 198–208, Mar. 1983.',
  br93: 'M. Bellare and P. Rogaway, "Entity authentication and key distribution," in *Advances in Cryptology—CRYPTO ’93*, LNCS, vol. 773. Berlin, Germany: Springer, 1994, pp. 232–249.',
  ck01: 'R. Canetti and H. Krawczyk, "Analysis of key-exchange protocols and their use for building secure channels," in *Advances in Cryptology—EUROCRYPT 2001*, LNCS, vol. 2045. Berlin, Germany: Springer, 2001, pp. 453–474.',
  ban90: 'M. Burrows, M. Abadi, and R. Needham, "A logic of authentication," *ACM Trans. Comput. Syst.*, vol. 8, no. 1, pp. 18–36, Feb. 1990.',
  kocher: 'P. C. Kocher, "Timing attacks on implementations of Diffie-Hellman, RSA, DSS, and other systems," in *Advances in Cryptology—CRYPTO ’96*, LNCS, vol. 1109. Berlin, Germany: Springer, 1996, pp. 104–113.',
  tamarin: 'S. Meier, B. Schmidt, C. Cremers, and D. Basin, "The TAMARIN prover for the symbolic analysis of security protocols," in *Proc. 25th Int. Conf. Computer Aided Verification (CAV)*, LNCS, vol. 8044. Berlin, Germany: Springer, 2013, pp. 696–701.',
  ed25519: 'D. J. Bernstein, N. Duif, T. Lange, P. Schwabe, and B.-Y. Yang, "High-speed high-security signatures," *J. Cryptogr. Eng.*, vol. 2, no. 2, pp. 77–89, 2012.',
  ieee802154: '*IEEE Standard for Low-Rate Wireless Networks*, IEEE Std 802.15.4-2020, 2020.',
};
const order = [];
const cite = (keys) => keys.split(",").map((k) => {
  k = k.trim(); if (!REFS[k]) throw new Error("missing ref " + k);
  if (!order.includes(k)) order.push(k); return order.indexOf(k) + 1;
});

// ----------------------------------------------------------------- inline markup
// **bold**  *italic*  _{sub}  ^{sup}  [[ref1,ref2]]
const FONT = "Times New Roman";
function runs(text, o = {}) {
  const size = o.size || 20, out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|_\{[^}]+\}|\^\{[^}]+\}|\[\[[^\]]+\]\])/g;
  let last = 0, m;
  const push = (t, extra = {}) => t && out.push(new TextRun({ text: t, font: FONT, size, bold: o.bold, italics: o.italics, smallCaps: o.smallCaps, ...extra }));
  while ((m = re.exec(text))) {
    push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) push(t.slice(2, -2), { bold: true });
    else if (t.startsWith("*")) push(t.slice(1, -1), { italics: true });
    else if (t.startsWith("_{")) push(t.slice(2, -1), { subScript: true, italics: o.italics });
    else if (t.startsWith("^{")) push(t.slice(2, -1), { superScript: true });
    else { const ns = cite(t.slice(2, -2)); push(ns.map((n) => `[${n}]`).join(", ")); }
    last = m.index + t.length;
  }
  push(text.slice(last));
  return out;
}

const COLW = 5040; // 3.5 in column in DXA
const body = [];
const P = (text, o = {}) => body.push(new Paragraph({
  children: runs(text, o), alignment: o.align ?? AlignmentType.JUSTIFIED,
  indent: o.noIndent ? undefined : { firstLine: 202 }, spacing: { after: o.after ?? 0, before: o.before ?? 0, line: 230 },
  keepNext: o.keepNext,
}));
let secNo = 0, subNo = 0;
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const H1 = (t) => { subNo = 0; body.push(new Paragraph({
  children: [new TextRun({ text: `${ROMAN[secNo++]}. `, font: FONT, size: 20 }), new TextRun({ text: t, font: FONT, size: 20, smallCaps: true })],
  alignment: AlignmentType.CENTER, spacing: { before: 180, after: 80 }, keepNext: true })); };
const H2 = (t) => body.push(new Paragraph({
  children: [new TextRun({ text: `${String.fromCharCode(65 + subNo++)}. ${t}`, font: FONT, size: 20, italics: true })],
  spacing: { before: 100, after: 50 }, keepNext: true }));
const EQ = (text, n) => body.push(new Paragraph({
  children: [new TextRun({ text: "\t", font: FONT }), ...runs(text, { italics: false }), new TextRun({ text: `\t(${n})`, font: FONT, size: 20 })],
  tabStops: [{ type: TabStopType.CENTER, position: COLW / 2 }, { type: TabStopType.RIGHT, position: COLW }],
  spacing: { before: 60, after: 60 } }));
const BUL = (text, label) => body.push(new Paragraph({
  children: [new TextRun({ text: label ? `${label}\t` : "•\t", font: FONT, size: 20 }), ...runs(text)],
  alignment: AlignmentType.JUSTIFIED, indent: { left: 288, hanging: 288 },
  tabStops: [{ type: TabStopType.LEFT, position: 288 }], spacing: { after: 20, line: 230 } }));

let figNo = 0, tabNo = 0;
function FIGURE(file, caption, widthIn = 3.45) {
  const { w, h } = sizeOf(FIG(file));
  const wpx = widthIn * 96, hpx = (wpx * h) / w;
  body.push(new Paragraph({ children: [new ImageRun({ type: "png", data: fs.readFileSync(FIG(file)),
    transformation: { width: wpx, height: hpx }, altText: { title: caption, description: caption, name: file } })],
    alignment: AlignmentType.CENTER, spacing: { before: 100, after: 40 }, keepNext: true }));
  body.push(new Paragraph({ children: [new TextRun({ text: `Fig. ${++figNo}. `, font: FONT, size: 16 }), ...runs(caption, { size: 16 })],
    alignment: AlignmentType.JUSTIFIED, spacing: { after: 140 } }));
  return figNo;
}
const B0 = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const BL = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
function TABLE(caption, header, rows, widths, notes) {
  tabNo++;
  body.push(new Paragraph({ children: [new TextRun({ text: `TABLE ${ROMAN[tabNo - 1]}`, font: FONT, size: 16 })],
    alignment: AlignmentType.CENTER, spacing: { before: 120 }, keepNext: true }));
  body.push(new Paragraph({ children: runs(caption, { size: 16, smallCaps: true }), alignment: AlignmentType.CENTER, spacing: { after: 60 }, keepNext: true }));
  const total = widths.reduce((a, b) => a + b, 0);
  const mk = (cells, isHead, isLast) => new TableRow({ cantSplit: true, tableHeader: isHead, children: cells.map((c, i) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    margins: { top: 20, bottom: 20, left: 50, right: 50 },
    borders: { top: isHead ? BL : B0, bottom: isHead || isLast ? BL : B0, left: B0, right: B0 },
    children: [new Paragraph({ children: runs(String(c), { size: 15, bold: isHead }), alignment: i === 0 ? AlignmentType.LEFT : AlignmentType.CENTER, keepNext: !isLast })] })) });
  body.push(new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, alignment: AlignmentType.CENTER,
    borders: { top: B0, bottom: B0, left: B0, right: B0, insideHorizontal: B0, insideVertical: B0 },
    rows: [mk(header, true, false), ...rows.map((r, i) => mk(r, false, i === rows.length - 1))] }));
  body.push(new Paragraph({ children: notes ? runs(notes, { size: 14 }) : [], spacing: { before: 30, after: 140 }, alignment: AlignmentType.JUSTIFIED }));
  return tabNo;
}

// =================================================================== CONTENT
const abs = `The Internet of Things (IoT) connects billions of devices that are too constrained in energy, memory and bandwidth to run certificate-based handshakes, yet must still authenticate one another before exchanging data. This paper presents LMA-HN, a three-message mutual authentication and key establishment protocol that relies only on HMAC-SHA256, HKDF and 128-bit random nonces over a pre-shared key. Both parties contribute a fresh nonce, every tag is domain-separated by direction and bound to both identities, and verification is constant-time. We implement the protocol and five baselines with production cryptographic libraries and evaluate them with a reproducible simulation framework. In ${f0(N)}-trial Dolev–Yao attack experiments, the full protocol rejected every replay, reflection, impersonation and message-modification attempt, while ablated variants that omit the server nonce, the device nonce or the direction labels were broken in 100% of trials. On the evaluation host, a complete handshake cost ${f1(dev(L))} µs of device-side computation, ${f0(ratio(ED))}× less than an X25519/Ed25519 authenticated key exchange and ${f0(ratio(RSA))}× less than RSA-2048 signatures, and required ${by(L)} bytes in three IEEE 802.15.4 frames, ${f0(100 * (1 - by(L) / by(ED)))}% fewer bytes than the Ed25519 baseline. In a lossy three-hop network simulation at 20% frame loss, ${f0(100 * net("constrained_x100", L, 3, 0.2).success_rate)}% of LMA-HN handshakes completed versus ${f0(100 * net("constrained_x100", ED, 3, 0.2).success_rate)}% for the Ed25519 baseline. We also release a Tamarin model, discuss the protocol's limits, in particular the lack of forward secrecy in its basic mode, and describe an optional ephemeral-key extension that restores it.`;

const P_intro = () => {
  H1("Introduction");
  P(`IoT deployments in homes, factories, hospitals and cities rely on small devices that sense, actuate and report over low-power wireless links. Many of these devices are deployed in the open, run on batteries for years, and are built around microcontrollers with tens of kilobytes of RAM [[rfc7228]]. Weak or absent device authentication has had real consequences: the Mirai botnet grew to roughly 600,000 compromised embedded devices and launched some of the largest denial-of-service attacks ever recorded [[mirai]].`);
  P(`Public-key protocols such as DTLS 1.3 [[dtls13]] provide strong authentication, but their computation, code size and message sizes are a burden for the most constrained nodes [[wander]], [[rfc7228]]. For this reason a large body of work proposes "lightweight" schemes built from hash functions, XOR and, increasingly, physical unclonable functions (PUFs) [[turk]], [[wazid]], [[esfahani]], [[aman]], [[gope]]; a survey of this design space is given in [[elhajj]]. Many such schemes, however, combine ad hoc constructions whose security depends on subtle details, and published cryptanalyses of earlier schemes show how easily freshness or binding can be lost.`);
  P(`This paper takes a deliberately conservative approach. We ask how far one can get with a single, well-analysed primitive—HMAC [[rfc2104]], [[bck96]]—used in a classic challenge–response pattern with fresh nonces from both sides [[ns78]], [[iso9798]], and we measure the result rather than only arguing it. The contributions are:`);
  BUL(`**LMA-HN**, a three-message mutual authentication protocol with session-key derivation that uses only HMAC-SHA256, HKDF [[rfc5869]] and 128-bit nonces, with explicit direction labels, identity binding and constant-time verification (Section IV).`, "1)");
  BUL(`A security analysis in the Dolev–Yao model [[dy83]], a concrete forgery bound, and a Tamarin [[tamarin]] model released for mechanised verification (Section V).`, "2)");
  BUL(`An open, reproducible evaluation: ${f0(N)}-trial attack experiments including an ablation that shows each design element is necessary, micro-benchmarks against five baselines built on real cryptographic libraries, and a Monte-Carlo IEEE 802.15.4 network simulation (Section VI).`, "3)");
  P(`The rest of the paper is organised as follows. Section II reviews background and related work, Section III defines the system and threat model, Section IV specifies LMA-HN, Section V analyses its security, Section VI reports the experiments, Section VII discusses limitations, and Section VIII concludes.`);
};

const P_bg = () => {
  H1("Background and Related Work");
  H2("HMAC and HKDF");
  P(`HMAC computes *H*((*K* ⊕ opad) ‖ *H*((*K* ⊕ ipad) ‖ *m*)) for an iterated hash *H* [[rfc2104]]. Bellare, Canetti and Krawczyk proved that HMAC is a pseudorandom function (PRF) under assumptions on the compression function [[bck96]], and it is standardised in FIPS 198-1 [[fips198]]. HKDF builds a two-step extract-and-expand key derivation function on HMAC and is the KDF used by TLS 1.3, DTLS 1.3 and EDHOC [[rfc5869]], [[dtls13]], [[edhoc]]. These properties make HMAC a natural single building block for constrained devices: one hash core supports authentication, key derivation and integrity.`);
  H2("Nonce-Based Challenge–Response");
  P(`Using fresh random challenges to guarantee timeliness goes back to Needham and Schroeder [[ns78]]; Lowe's attack on their public-key protocol [[lowe95]] showed that omitting a party's identity from a protected message enables man-in-the-middle attacks, a lesson LMA-HN applies by binding both identities into every tag. ISO/IEC 9798-4 standardises entity authentication with a cryptographic check function such as a MAC [[iso9798]]. Timestamps can replace one round trip but require synchronised clocks and a replay cache; we quantify this trade-off in Section VI.`);
  H2("Lightweight IoT Authentication");
  P(`Turkanović *et al.* proposed a hash/XOR user authentication and key agreement scheme for heterogeneous wireless sensor networks [[turk]], and Wazid *et al.* designed a three-factor user-authenticated key management protocol for generic IoT networks [[wazid]]. Esfahani *et al.* proposed a mechanism for industrial machine-to-machine communication based only on hash and XOR operations [[esfahani]]. To resist device capture, Aman *et al.* [[aman]] and Gope and Sikdar [[gope]] use PUFs, the latter as one factor of a two-factor scheme. These works mainly target user-to-device or PUF-equipped scenarios. LMA-HN targets the common device-to-gateway case with a provisioned key and no special hardware, and favours a minimal, auditable design over additional features.`);
  H2("Standards for Constrained Networks");
  P(`The IETF stack for constrained nodes includes CoAP [[coap]], OSCORE for object security [[oscore]] and EDHOC, a compact authenticated Diffie–Hellman exchange that provides forward secrecy and identity protection [[edhoc]]. TLS and DTLS support pre-shared-key cipher suites [[rfc4279]], [[dtls13]]. LMA-HN is not a replacement for these standards; it isolates the authentication core so that its cost and its security can be measured, and it can supply the keying material for a record layer such as OSCORE.`);
};

const P_model = () => {
  H1("System and Threat Model");
  H2("System Model");
  P(`We consider a population of devices *D*_{i} and a server or gateway *S*. During manufacture or onboarding, each device is provisioned with a unique identifier ID_{D} and a uniformly random 256-bit key *K* shared only with *S*. *S* keeps a table ID_{D} → *K*. Devices can generate random numbers and compute SHA-256; no public-key operations, PUFs or synchronised clocks are required. Table I summarises the notation.`);
  TABLE("Notation", ["Symbol", "Meaning"], [
    ["*D*, *S*", "Device and server (gateway)"],
    ["ID_{D}, ID_{S}", "64-bit identifiers"],
    ["*K*", "256-bit pre-shared long-term key"],
    ["*K*_{a}", "Authentication key derived from *K*"],
    ["*N*_{D}, *N*_{S}", "128-bit random nonces"],
    ["*T*_{S}, *T*_{D}", "HMAC tags of *S* and *D* (*t* bits)"],
    ["*SK*", "256-bit session key"],
    ["‖", "Concatenation of fixed-length fields"],
  ], [1500, 3540]);
  H2("Adversary Model");
  P(`The adversary follows the Dolev–Yao model [[dy83]]: it controls the network and can eavesdrop, drop, replay, reorder, modify and inject messages, and can start any number of concurrent sessions with honest parties. It does not know *K* for uncompromised devices. In the computational view we model HMAC as a PRF and HKDF as a secure KDF [[bck96]], [[rfc5869]]. We also consider timing side channels in tag verification [[kocher]]. Physical extraction of *K* from a captured device is outside the scope of the basic protocol and is discussed in Section VII.`);
  H2("Security Goals");
  BUL(`**Device authentication:** *S* accepts *D* only if *D* took part in that same session.`, "G1");
  BUL(`**Server authentication:** *D* accepts *S* only if *S* took part in that same session.`, "G2");
  BUL(`**Freshness:** replayed or reflected messages are rejected.`, "G3");
  BUL(`**Integrity:** any modification of a protocol field causes rejection.`, "G4");
  BUL(`**Session-key secrecy and uniqueness:** each run yields a fresh *SK* unknown to the adversary.`, "G5");
  BUL(`**Efficiency:** a small, constant number of symmetric operations and messages that fit in single link-layer frames.`, "G6");
};

const P_proto = () => {
  H1("The Proposed LMA-HN Protocol");
  H2("Key Separation");
  P(`Both parties derive an authentication key once from the long-term key, so that the key used for tags never directly keys the session-key derivation:`);
  EQ(`*K*_{a} = HKDF-Expand(*K*, "LMA-HN auth", 32).`, 1);
  H2("Message Flow");
  P(`Fig. 1 shows the protocol. The device starts a session by sending its identifier and a fresh nonce (M1). The server looks up *K*, draws its own nonce and returns it with a tag (M2):`, { keepNext: true });
  EQ(`*T*_{S} = HMAC(*K*_{a}, "S2D" ‖ ID_{S} ‖ ID_{D} ‖ *N*_{D} ‖ *N*_{S}).`, 2);
  P(`The device recomputes *T*_{S} and compares in constant time. A match proves that the responder knows *K* and produced the tag after seeing *N*_{D}, so *D* authenticates *S*. The device then returns (M3):`);
  EQ(`*T*_{D} = HMAC(*K*_{a}, "D2S" ‖ ID_{D} ‖ ID_{S} ‖ *N*_{S} ‖ *N*_{D}).`, 3);
  P(`The server verifies *T*_{D} against its pending state, deletes that state (each challenge is single-use) and accepts. Both sides derive the session key:`);
  EQ(`*SK* = HKDF(*K*, salt = *N*_{D} ‖ *N*_{S}, info = "sk" ‖ ID_{D} ‖ ID_{S}).`, 4);
  FIGURE("fig1_protocol.png", `LMA-HN message flow. All fields have fixed lengths, so concatenation is unambiguous. *K*_{a} is derived from *K* by (1).`);
  H2("Design Rationale");
  P(`Each element addresses a concrete attack, and Section VI-B removes them one at a time to confirm this experimentally.`);
  BUL(`*Server nonce* *N*_{S} makes *T*_{D} fresh for the server; without it, a recorded (M1, M3) pair can be replayed.`);
  BUL(`*Device nonce* *N*_{D} makes *T*_{S} fresh for the device; without it, a recorded M2 can be replayed to the device.`);
  BUL(`*Direction labels* "S2D"/"D2S" separate the two tag domains. Without them, a symmetric design that MACs the same input in both directions lets an attacker reflect *T*_{S} back as *T*_{D}.`);
  BUL(`*Identity binding* places both identifiers inside the MAC input, following the lesson of Lowe's attack [[lowe95]], so a tag cannot be redirected to another session partner.`);
  BUL(`*Constant-time comparison* removes the byte-by-byte timing signal that an early-exit comparison would leak [[kocher]].`);
  H2("Parameters and Encoding");
  P(`Nonces are 128 bits, so the probability that any nonce repeats among 2^{32} sessions is below 2^{-63}. Tags are full 256-bit HMAC-SHA256 outputs (*t* = 256); they may be truncated to 128 bits where bandwidth is tight, as in many IETF profiles. With a one-byte type field, M1, M2 and M3 are ${S[L].sizes.M1}, ${S[L].sizes.M2} and ${S[L].sizes.M3} bytes, ${by(L)} bytes in total, and each fits in a single IEEE 802.15.4 frame [[ieee802154]].`);
  H2("Denial-of-Service and Forward-Secrecy Extensions");
  P(`The server stores at most one pending entry (*N*_{D}, *N*_{S}, *t*_{0}) per device, overwritten by a newer M1 and discarded after a timeout, which bounds the state an attacker can create to the number of registered identifiers. Where that is not enough, *N*_{S} can be made a stateless cookie, *N*_{S} = HMAC(*K*_{c}, ID_{D} ‖ *N*_{D} ‖ epoch), so the server keeps no state until M3 arrives. The basic protocol does not provide forward secrecy: an attacker who later learns *K* and recorded a session can recompute *SK*. The optional **LMA-HN+FS** mode adds an X25519 ephemeral public key to M1 and M2, covers them with the same tags, and mixes the Diffie–Hellman secret into (4). Its cost is measured in Section VI.`);
};

const P_sec = () => {
  H1("Security Analysis");
  H2("Informal Analysis");
  P(`*Replay (G3).* A replayed M1 makes *S* issue a fresh *N*_{S}; the old *T*_{D} was computed over a different *N*_{S} and fails. A replayed M2 fails at *D* because it was computed over an old *N*_{D}. A replayed M3 finds no pending state, because that state is deleted on first use.`);
  P(`*Reflection (G3).* *T*_{S} and *T*_{D} use different labels and field orders, so an adversary cannot submit one in place of the other.`);
  P(`*Impersonation (G1, G2).* Producing a valid tag on a fresh nonce requires *K*_{a}. Under the PRF assumption on HMAC this succeeds with probability at most 2^{-t} per attempt, plus the PRF advantage.`);
  P(`*Man-in-the-middle and modification (G4).* Every field of M1 and M2 is an input to a tag that the other party checks, and M3 consists of the tag itself, so any change causes rejection. Because the identities are bound, relaying a session between different parties also fails.`);
  P(`*Session key (G5).* *SK* is an HKDF output keyed by *K* and salted with two fresh nonces, so it is fresh in every run and independent of the tags, which use the separate key *K*_{a}.`);
  H2("Concrete Bound");
  P(`Following the entity-authentication framework of Bellare and Rogaway [[br93]], replace HMAC with a random function. An adversary that makes *q* online forgery attempts and observes *s* honest sessions wins only if it guesses a tag, or if a nonce repeats so that an old tag becomes valid again. This gives`, { keepNext: true });
  EQ(`Adv ≤ Adv^{prf}_{HMAC} + *q*/2^{t} + *s*^{2}/2^{128}.`, 5);
  P(`For *t* = 256 and *s* = 2^{32} sessions, the last two terms are negligible. The key-exchange part follows the session-key secrecy notion of Canetti and Krawczyk [[ck01]], without forward secrecy in the basic mode. A full reduction is left to future work.`);
  H2("BAN-Logic View");
  P(`In BAN logic [[ban90]], *D* sees {*N*_{D}, *N*_{S}}_{K} with *K* a shared good key, believes *N*_{D} is fresh, and therefore concludes that *S* recently said *N*_{S}; the symmetric argument applies to *S* with *N*_{S}. Both parties end believing that the other holds *K* and is currently active, which is mutual authentication.`);
  H2("Mechanised Model");
  P(`A Tamarin [[tamarin]] model (formal/lma_hn.spthy in the released artifacts) encodes the protocol with HMAC as a keyed free function, long-term key reveal, and lemmas for executability, injective agreement in both directions, and session-key secrecy. **The model is provided for independent verification; this paper does not report Tamarin results**, because the prover could not be executed in our build environment.`);
};

const P_eval = () => {
  H1("Experimental Evaluation");
  H2("Setup and Reproducibility");
  P(`LMA-HN and all baselines are implemented in Python ${ENV.python} using the cryptography ${ENV.cryptography} library (${ENV.openssl}) and Python's hmac module. Experiments ran on an ${ENV.cpu_model} (${ENV.machine}, Linux). The baselines are: (i) LMA-HN with HMAC-SHA512; (ii) LMA-HN+FS; (iii) a SIGMA-style authenticated ECDHE using X25519 and Ed25519 [[ed25519]] with HMAC key confirmation; (iv) the same with P-256 ECDH and ECDSA; and (v) an ISO/IEC 9798-3-style mutual challenge–response with RSA-2048-PSS signatures (authentication only). Public keys are assumed pre-installed, so certificate sizes and validation are excluded, which favours the public-key baselines. A single script (run_all.py) regenerates every number and figure. Unit tests (pytest) check correctness and the attack outcomes.`);

  H2("Security Experiments and Ablation");
  P(`We implemented a programmable Dolev–Yao adversary and ran ${f0(N)} independent trials of each attack against the full protocol and against three ablated variants (Fig. 5). Against the full protocol, none of the replays to *S* or *D*, reflections, random-tag impersonations of either party, or single-bit modifications of a random field in M1–M3 succeeded. The ${f0(A["LMA-HN (full)"].mitm_bitflip.trials)} modification trials were spread across all six fields, and every one was detected. All ${f0(A.session_key_uniqueness.trials)} session keys derived under one long-term key were distinct. Each ablation, by contrast, was broken by exactly the attack its missing element prevents, in 100% of trials. This confirms that the server nonce, the device nonce and the direction labels are each necessary.`);
  FIGURE("fig5_ablation.png", `Attack success rates (${f0(N)} trials per cell). Removing any single design element enables the corresponding attack every time; the full protocol resists all of them.`);
  const tt = (k) => TT[k];
  P(`To check the forgery model in (5), we truncated the tag and counted successful random-tag impersonations (Table II). The observed counts match the expected *q*/2^{t}, and no forgery occurred with 128-bit tags. Table II also shows the risk of a common alternative: a one-pass message authenticated with HMAC over a timestamp, accepted within a ±2 s window. Replaying a captured message after a random delay of 0–4 s succeeded in ${f1(100 * TS.no_cache.successes / TS.no_cache.trials)}% of trials, matching the half of the delay range that falls inside the window. Adding a replay cache removed the attack (0%), but at the cost of synchronised clocks and per-message server state, neither of which LMA-HN needs.`);
  TABLE("Forgery and Replay Validation", ["Experiment", "Trials", "Successes", "Expected"], [
    ["Random tag, *t* = 8", f0(tt("8-bit").trials), f0(tt("8-bit").successes), f1(tt("8-bit").theoretical)],
    ["Random tag, *t* = 16", f0(tt("16-bit").trials), f0(tt("16-bit").successes), f1(tt("16-bit").theoretical)],
    ["Random tag, *t* = 128", f0(tt("128-bit").trials), f0(tt("128-bit").successes), "≈ 0"],
    ["Timestamp HMAC, no cache", f0(TS.no_cache.trials), f0(TS.no_cache.successes), "—"],
    ["Timestamp HMAC + cache", f0(TS.with_cache.trials), f0(TS.with_cache.successes), "0"],
  ], [2040, 1000, 1000, 1000], `Expected forgeries = trials/2^{t}. Timestamp window ±${TS.no_cache.window_s} s, replay delay uniform in [0, ${2 * TS.no_cache.window_s}] s.`);

  H2("Computation Cost");
  const pr = (k) => f2(PR[k].median_us);
  P(`Table III gives the median cost of the primitives (${f0(PR["HMAC-SHA256 (64 B)"].n)} runs each). A complete LMA-HN handshake on the device uses two HMACs, one constant-time comparison, one 16-byte random draw and one HKDF call. Fig. 2 and Table IV report the per-role cost of complete handshakes (${f0(S[L].device.n)} runs, after warm-up). The device side of LMA-HN took a median of ${f2(dev(L))} µs, compared with ${f1(dev(ED))} µs for X25519/Ed25519 (${f1(ratio(ED))}×), ${f1(dev(P256))} µs for P-256 (${f1(ratio(P256))}×) and ${f1(dev(RSA))} µs for RSA-2048 (${f1(ratio(RSA))}×). The forward-secure mode costs ${f1(dev(FS))} µs, still ${f1(dev(ED) / dev(FS))}× less than the signature-based exchange, because it adds a Diffie–Hellman operation but no signatures. These absolute numbers come from a server-class CPU and an interpreted language. On a microcontroller every scheme is slower, but the gap should widen rather than shrink, because public-key arithmetic is far more expensive than hashing on small cores [[wander]].`);
  TABLE("Primitive Costs on the Evaluation Host", ["Primitive", "Median (µs)", "p95 (µs)"],
    Object.keys(PR).map((k) => [k, pr(k), f2(PR[k].p95_us)]), [2640, 1200, 1200]);
  FIGURE("fig2_compute.png", `Computation per complete handshake for device (solid) and server (hatched), median with 5th–95th percentile whiskers, log scale.`);
  TABLE("Handshake Cost Summary", ["Scheme", "Device (µs)", "Server (µs)", "Bytes", "Frames", "FS"],
    [L, L512, FS, ED, P256, RSA].map((k) => [k.replace(" signatures", "").replace("ECDHE-", "").replace("(HMAC-SHA256)", "SHA-256").replace("(HMAC-SHA512)", "SHA-512").replace(" + X25519 (FS)", "+FS"), f1(dev(k)), f1(srv(k)), by(k), frames(k), [FS, ED, P256].includes(k) ? "Yes" : "No"]),
    [1820, 700, 700, 600, 620, 600], `FS = forward secrecy. Frames = IEEE 802.15.4 frames for M1+M2+M3 with 94 B of usable payload per frame. RSA provides authentication only (no key exchange).`);

  H2("Communication Cost");
  P(`Fig. 3 breaks down the message sizes. LMA-HN needs ${by(L)} bytes in ${frames(L)} frames, against ${by(ED)} bytes in ${frames(ED)} frames for the Ed25519 exchange and ${by(RSA)} bytes in ${frames(RSA)} frames for RSA-2048. Every LMA-HN message fits in one frame, so the protocol needs no 6LoWPAN fragmentation. This matters because a fragmented message is lost if any one fragment is lost. Under the radio model below, the loss-free on-air time is ${f2(NET.host_cpu[L][0].airtime_ms_no_loss)} ms for LMA-HN and ${f2(NET.host_cpu[ED][0].airtime_ms_no_loss)} ms for the Ed25519 exchange. Since radio energy scales roughly with on-air time, LMA-HN uses less transmit energy as well as less computation.`);
  FIGURE("fig3_bytes.png", `Bytes per handshake by message and number of IEEE 802.15.4 frames required.`);

  H2("Network Simulation");
  const a = (k, h, p) => net("constrained_x100", k, h, p);
  P(`We simulated ${f0(a(L, 1, 0).runs)} handshakes per configuration over an IEEE 802.15.4 link at 250 kbit/s [[ieee802154]]. The model uses 127-byte frames with 39 bytes of PHY, MAC and 6LoWPAN overhead, unslotted CSMA/CA backoff, independent per-frame loss rates from 0% to 30% on each of 1 or 3 hops, and a retransmission timer of 1 s doubled on each retry for up to four retries, similar to CoAP timers [[coap]]. To approximate a constrained device, the measured device-side computation was multiplied by 100; this factor is an assumption, not a measurement. All schemes were driven by the same random stream (common random numbers). Fig. 4 shows the results. With no loss over one hop, an LMA-HN handshake took ${f1(a(L, 1, 0).mean_ms)} ms on average, compared with ${f1(a(ED, 1, 0).mean_ms)} ms for Ed25519 and ${f1(a(RSA, 1, 0).mean_ms)} ms for RSA. At 10% loss these became ${f0(a(L, 1, 0.1).mean_ms)}, ${f0(a(ED, 1, 0.1).mean_ms)} and ${f0(a(RSA, 1, 0.1).mean_ms)} ms, as retransmission timers dominate. Over three hops at 20% loss, ${f1(100 * a(L, 3, 0.2).success_rate)}% of LMA-HN handshakes completed within the retry budget, against ${f1(100 * a(ED, 3, 0.2).success_rate)}% for Ed25519 and ${f1(100 * a(RSA, 3, 0.2).success_rate)}% for RSA. Because none of its messages is fragmented, LMA-HN degrades much more gracefully as the link worsens.`);
  FIGURE("fig4_latency.png", `Simulated IEEE 802.15.4 handshakes with device computation scaled ×100: (a) mean latency of completed handshakes over one hop; (b) share of handshakes that complete within the retry budget over three hops.`);

  H2("Server Scalability");
  P(`Table V reports server throughput as the number of registered devices grows from ${f0(+scaleKeys[0])} to ${f0(+scaleKeys[scaleKeys.length - 1])}. Each device needs only ${SC[scaleKeys[0]].per_device_state_bytes} bytes of persistent state (identifier, *K* and *K*_{a}). A single Python core sustained ${f0(SC[scaleKeys[scaleKeys.length - 1]].handshakes_per_s)} handshakes per second with 100,000 devices. The moderate decline is due to CPU cache effects in the key table, not to the protocol, whose lookup is O(1).`);
  TABLE("Server Throughput (one CPU core)", ["Registered devices", "µs / handshake", "Handshakes / s"],
    scaleKeys.map((k) => [f0(+k), f1(SC[k].server_us_per_handshake), f0(SC[k].handshakes_per_s)]), [1880, 1580, 1580]);
};

const P_disc = () => {
  H1("Discussion and Limitations");
  P(`*Forward secrecy.* The basic protocol does not provide forward secrecy (Section IV-E). Deployments where recorded traffic must stay confidential after a device is compromised should use LMA-HN+FS or a standard such as EDHOC [[edhoc]].`);
  P(`*Key provisioning and capture.* Security depends on *K* staying secret. Keys must be unique per device, so that one captured device does not expose the others, and should be kept in secure storage where available. PUF-based schemes [[aman]], [[gope]] address device capture at the cost of additional hardware.`);
  P(`*Privacy.* ID_{D} is sent in clear, so a passive observer can link sessions. Identity protection, for example with rotating pseudonyms, is left to future work.`);
  P(`*Measurement scope.* Timing was measured on a server CPU in Python, not on microcontroller firmware, and the network results come from a simulation with stated assumptions. The ratios between schemes and the message sizes are robust conclusions; the absolute latencies are not. Porting the protocol to an MCU, measuring its energy, and running the released Tamarin model are the natural next steps.`);
};

const P_conc = () => {
  H1("Conclusion");
  P(`LMA-HN shows that mutual authentication with session-key establishment for constrained IoT devices can be built from a single, well-understood primitive. Fresh nonces from both parties, direction labels, identity binding and constant-time comparison are each necessary: removing any one of them made the corresponding attack succeed in every trial of our experiments, while the full protocol resisted all attacks. The protocol needs ${by(L)} bytes in three unfragmented frames and about ${f0(ratio(ED))}× less device computation than an Ed25519-based exchange on our host, and it stays reliable on lossy multi-hop links. All code, data and the formal model are released so that these results can be reproduced and extended.`);
};

// ----------------------------------------------------------------- assemble
const AUTH = [
  ["Yousef A. Alghamdi", ["MSc in Artificial Intelligence", "Department of Computer Science, College of Computers and Information Technology,", "Taif University, Saudi Arabia"], "youssefbinaziz@gmail.com"],
  ["Mahdi Masoud", ["Prof. of Artificial Intelligence", "Computer Science Department", "College of Computers and Information Technology", "Taif University, Saudi Arabia"], "mmasud@tu.edu.sa"],
];
const authCell = ([name, role, mail]) => new TableCell({
  width: { size: 5400, type: WidthType.DXA }, borders: { top: B0, bottom: B0, left: B0, right: B0 },
  margins: { left: 60, right: 60 },
  children: [
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: name, font: FONT, size: 22 })] }),
    ...role.map((t) =>
      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: t, font: FONT, size: 18, italics: true })] })),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: mail, font: FONT, size: 18 })] }),
  ] });

// Build body in order so citations are numbered by first appearance
const absPara = new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { after: 120, line: 220 },
  children: [new TextRun({ text: "Abstract", font: FONT, size: 18, bold: true, italics: true }),
    new TextRun({ text: "—", font: FONT, size: 18, bold: true }), ...runs(abs, { size: 18, bold: true })] });
const kwPara = new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { after: 160, line: 220 },
  children: [new TextRun({ text: "Index Terms", font: FONT, size: 18, bold: true, italics: true }),
    new TextRun({ text: "—HMAC, nonces, mutual authentication, lightweight cryptography, Internet of Things, key establishment, replay attack, IEEE 802.15.4.", font: FONT, size: 18, bold: true })] });
P_intro(); P_bg(); P_model(); P_proto(); P_sec(); P_eval(); P_disc(); P_conc();

body.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 180, after: 80 }, keepNext: true,
  children: [new TextRun({ text: "References", font: FONT, size: 20, smallCaps: true })] }));
order.forEach((k, i) => body.push(new Paragraph({
  children: [new TextRun({ text: `[${i + 1}]\t`, font: FONT, size: 16 }), ...runs(REFS[k], { size: 16 })],
  indent: { left: 400, hanging: 400 }, tabStops: [{ type: TabStopType.LEFT, position: 400 }],
  alignment: AlignmentType.JUSTIFIED, spacing: { after: 30 } })));
const unused = Object.keys(REFS).filter((k) => !order.includes(k));
if (unused.length) console.warn("Unused refs:", unused);

const PAGE = { size: { width: 12240, height: 15840 }, margin: { top: 1080, bottom: 1440, left: 900, right: 900 } };
const doc = new Document({
  creator: "Yousef A. Al-Ghamdi; Mahdi Masoud",
  title: "Lightweight Mutual Authentication Using HMAC and Nonces",
  styles: { default: { document: { run: { font: FONT, size: 20 } } } },
  sections: [
    { properties: { page: PAGE, column: { count: 1 } }, children: [
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 },
        children: [new TextRun({ text: "Lightweight Mutual Authentication Using HMAC and Nonces", font: FONT, size: 48 })] }),
      new Table({ width: { size: 10800, type: WidthType.DXA }, columnWidths: [5400, 5400],
        borders: { top: B0, bottom: B0, left: B0, right: B0, insideHorizontal: B0, insideVertical: B0 },
        rows: [new TableRow({ children: AUTH.map(authCell) })] }),
      new Paragraph({ spacing: { after: 120 }, children: [] }),
    ] },
    { properties: { page: PAGE, type: SectionType.CONTINUOUS, column: { count: 2, space: 360, equalWidth: true } },
      children: [absPara, kwPara, ...body] },
  ],
});
Packer.toBuffer(doc).then((b) => {
  const out = path.join(__dirname, "LMA-HN_IEEE_Paper.docx");
  fs.writeFileSync(out, b); console.log("wrote", out, "refs:", order.length, "figs:", figNo, "tables:", tabNo);
});
