# Draws the add-on's pictures with the website's own fonts and frame: python gmail-addon/draw-pictures.py
import pathlib, subprocess, tempfile
from PIL import Image
PUBLIC = pathlib.Path(__file__).resolve().parent.parent / 'app/public'
OUT = PUBLIC / 'gmail-addon/images'
W, H, S = 320, 150, 3   # size of one picture, and how much sharper to draw it
ICONS = {
 'sender': ('#f8d4d2','#b0271f','<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
 'links': ('#e5d5f1','#6b379c','<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
 'wording': ('#d4d2f8','#4237b0','<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8M8 12h5"/>'),
 'attachments': ('#d0e4f6','#1257a6','<path d="M21.4 11 12.3 20.2a6 6 0 0 1-8.5-8.5L13 2.6a4 4 0 0 1 5.6 5.6l-9.200 9.200a2 2 0 0 1-2.8-2.8l8.5-8.5"/>'),
 'history': ('#f6e3bf','#7c4a00','<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
}
def banner(score):
    level = '#b0271f' if score >= 60 else '#7c4a00' if score >= 30 else '#0b6845'
    dots = ''.join(f'<i class="{"on" if n < score/5 else ""}"></i>' for n in range(20))
    return f'<div class="b" style="color:{level}"><div><p><b>{score}</b>/100</p><section>{dots}</section></div></div>'
start = '<div class="b"><div class="s"><h1>phishing check</h1><nav>' + ''.join(f'<i style="background:{bg}"><svg viewBox="0 0 24 24" stroke="{fg}">{d}</svg></i>' for bg,fg,d in ICONS.values()) + '</nav></div></div>'
icons = ''.join(f'<div class="icon" style="background:{bg}"><svg viewBox="0 0 24 24" stroke="{fg}">{d}</svg></div>' for bg,fg,d in ICONS.values())
base = PUBLIC.as_uri()
html = f'''<!doctype html><meta charset=utf-8><style>
@font-face{{font-family:Heading;src:url({base}/fonts/hanken-grotesk.woff2);font-weight:100 900}}
@font-face{{font-family:Label;src:url({base}/fonts/geist-mono.woff2);font-weight:100 900}}
*{{box-sizing:border-box;margin:0}} body{{width:{W}px;background:#fff}}
.b{{width:{W}px;height:{H}px;padding:10px;background:#7fb9d6 url({base}/frame.svg) center/cover}}
.b>div{{height:100%;background:#f0eee9;display:grid;align-content:center;justify-items:center;gap:12px}}
p{{color:#6b6761;font:14px Label}} p b{{color:inherit}} .b p b{{font:500 60px/1 Heading;letter-spacing:-.04em}}
section{{display:flex;gap:5px}} section i{{width:8px;height:8px;background:currentColor;opacity:.18}} section .on{{opacity:1}}
.b[style] p b{{color:var(--c)}}
h1{{font:700 27px/1 Heading;letter-spacing:-.03em;color:#181814}} nav{{display:flex;gap:9px}} nav i{{width:32px;height:32px;padding:7px}}
svg{{display:block;width:100%;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}}
.icon{{width:32px;height:32px;padding:7px}}</style><body>{start}{''.join(banner(s) for s in range(0,101,5))}{icons}'''.replace('style="color:','style="--c:')
html = html.replace('.b[style] p b','.b[style] section{color:var(--c)}.b[style] p b')
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
    t = pathlib.Path(t); (t/'p.html').write_text(html, encoding='utf-8')
    total = H*22 + 32*len(ICONS)
    subprocess.run([r'C:\Program Files\Google\Chrome\Application\chrome.exe','--headless=new','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files',f'--user-data-dir={t/"profile"}',f'--force-device-scale-factor={S}',f'--window-size={max(W,500)},{total}','--virtual-time-budget=4000',f'--screenshot={t/"p.png"}',(t/'p.html').as_uri()],check=True,capture_output=True,timeout=60)
    sheet = Image.open(t/'p.png').convert('RGB')
def save(name, box):
    sheet.crop(tuple(v*S for v in box)).quantize(128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(OUT/f'{name}.png', optimize=True)
for n, name in enumerate(['start']+[f'score-{s}' for s in range(0,101,5)]): save(name,(0,n*H,W,(n+1)*H))
for n, name in enumerate(ICONS): save(name,(0,22*H+n*32,32,22*H+(n+1)*32))
