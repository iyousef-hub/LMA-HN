"""Add entrance animations and slide transitions to raw.pptx -> LMA-HN_Presentation.pptx.
Shapes named 'A|effect|delay|label' get an entrance effect; all effects on a slide start
automatically when the slide appears ('With Previous' + delay), so the presenter only
clicks to change slides."""
import re, shutil, sys, zipfile
from pathlib import Path

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
SECTION_START = {4, 7, 10, 14}   # push transition when a new section begins

class Ids:
    def __init__(self): self.n = 2
    def __call__(self):
        self.n += 1
        return self.n

def tgt(spid): return f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'

def set_vis(nid, spid):
    return (f'<p:set><p:cBhvr><p:cTn id="{nid()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>'
            f'{tgt(spid)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>'
            f'<p:to><p:strVal val="visible"/></p:to></p:set>')

def anim(nid, spid, attr, frm, to, dur):
    return (f'<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="{nid()}" dur="{dur}" fill="hold"/>'
            f'{tgt(spid)}<p:attrNameLst><p:attrName>{attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst>'
            f'<p:tav tm="0"><p:val><p:strVal val="{frm}"/></p:val></p:tav>'
            f'<p:tav tm="100000"><p:val><p:strVal val="{to}"/></p:val></p:tav></p:tavLst></p:anim>')

def filt(nid, spid, f, dur):
    return (f'<p:animEffect transition="in" filter="{f}"><p:cBhvr><p:cTn id="{nid()}" dur="{dur}"/>{tgt(spid)}'
            f'</p:cBhvr></p:animEffect>')

def effect(nid, spid, eff, delay):
    """returns (presetID, subtype, behaviours xml)"""
    if eff == "fade":
        return 10, 0, set_vis(nid, spid) + filt(nid, spid, "fade", 500)
    if eff == "up":
        return 42, 0, (set_vis(nid, spid) + filt(nid, spid, "fade", 600) +
                       anim(nid, spid, "ppt_x", "#ppt_x", "#ppt_x", 600) +
                       anim(nid, spid, "ppt_y", "#ppt_y+.06", "#ppt_y", 600))
    if eff == "left":
        return 42, 0, (set_vis(nid, spid) + filt(nid, spid, "fade", 700) +
                       anim(nid, spid, "ppt_x", "#ppt_x-.08", "#ppt_x", 700) +
                       anim(nid, spid, "ppt_y", "#ppt_y", "#ppt_y", 700))
    if eff == "zoom":
        return 53, 16, (set_vis(nid, spid) + anim(nid, spid, "ppt_w", "0", "#ppt_w", 450) +
                        anim(nid, spid, "ppt_h", "0", "#ppt_h", 450) + filt(nid, spid, "fade", 450))
    wipe = {"wipeR": (8, "wipe(left)"), "wipeL": (2, "wipe(right)"), "wipeU": (4, "wipe(down)")}
    if eff in wipe:
        sub, f = wipe[eff]
        return 22, sub, set_vis(nid, spid) + filt(nid, spid, f, 700)
    raise ValueError(eff)

def timing(shapes):
    nid = Ids()
    pars = []
    for spid, eff, delay in sorted(shapes, key=lambda t: t[2]):
        outer = nid()
        inner = nid()
        pid, sub, beh = effect(nid, spid, eff, delay)
        pars.append(
            f'<p:par><p:cTn id="{outer}" fill="hold"><p:stCondLst><p:cond delay="{delay}"/></p:stCondLst><p:childTnLst>'
            f'<p:par><p:cTn id="{inner}" presetID="{pid}" presetClass="entr" presetSubtype="{sub}" fill="hold" '
            f'nodeType="withEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>{beh}</p:childTnLst></p:cTn></p:par>'
            f'</p:childTnLst></p:cTn></p:par>')
    grp = nid()
    return ('<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
            '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
            f'<p:par><p:cTn id="{grp}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/>'
            '<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>'
            + "".join(pars) +
            '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn>'
            '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
            '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>'
            '</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>')

def transition(n):
    if n in SECTION_START:
        return '<p:transition spd="slow"><p:push dir="u"/></p:transition>'
    return '<p:transition spd="slow"><p:fade/></p:transition>'

LABELS = {"kicker": "Kicker", "title": "Title"}
tmp = Path("anim_tmp")
if tmp.exists(): shutil.rmtree(tmp)
with zipfile.ZipFile(SRC) as z: z.extractall(tmp)
count = 0
for f in sorted((tmp / "ppt/slides").glob("slide*.xml"), key=lambda p: int(re.findall(r"\d+", p.name)[0])):
    n = int(re.findall(r"\d+", f.name)[0])
    x = f.read_text(encoding="utf-8")
    shapes = []
    def ren(m):
        spid, eff, delay, label = m.group(1), m.group(2), int(m.group(3)), m.group(4)
        shapes.append((spid, eff, delay))
        return f'<p:cNvPr id="{spid}" name="{LABELS.get(label, label.capitalize())} {spid}"'
    x = re.sub(r'<p:cNvPr id="(\d+)" name="A\|(\w+)\|(\d+)\|([^"]*)"', ren, x)
    assert "</p:clrMapOvr>" in x
    x = x.replace("</p:clrMapOvr>", "</p:clrMapOvr>" + transition(n) + (timing(shapes) if shapes else ""), 1)
    f.write_text(x, encoding="utf-8")
    count += len(shapes)
if OUT.exists(): OUT.unlink()
with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
    # [Content_Types].xml first
    files = sorted(p for p in tmp.rglob("*") if p.is_file())
    files.sort(key=lambda p: (p.name != "[Content_Types].xml", str(p)))
    for p in files: z.write(p, p.relative_to(tmp).as_posix())
shutil.rmtree(tmp)
print("animated shapes:", count)
