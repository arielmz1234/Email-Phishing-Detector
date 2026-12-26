# Draws the README's pictures with the website's own fonts, colours and frame: python docs/images/draw.py
# GitHub doesn't let a README have its own design, so the design comes as pictures. Needs Chrome and Pillow.
import pathlib, subprocess, tempfile
from PIL import Image

OUT = pathlib.Path(__file__).resolve().parent
PUBLIC = OUT.parent.parent / 'app/public'
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
W, S = 1000, 2  # width of a picture, and how much sharper to draw it

INK, MUTED, LINE, BLUE = '#181814', '#6b6761', '#dedad3', '#177ee5'
TINTS = {  # background, text
    'red': ('#f8d4d2', '#b0271f'), 'purple': ('#e5d5f1', '#6b379c'), 'indigo': ('#d4d2f8', '#4237b0'),
    'blue': ('#d0e4f6', '#1257a6'), 'amber': ('#f6e3bf', '#7c4a00'), 'green': ('#d3ecdf', '#0b6845'),
}
ICONS = {
    'red': '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    'purple': '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    'indigo': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8M8 12h5"/>',
    'blue': '<path d="M21.4 11 12.3 20.2a6 6 0 0 1-8.5-8.5L13 2.6a4 4 0 0 1 5.6 5.6l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.500-8.5"/>',
    'amber': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
}


def text(x, y, words, size=16, font='Label', color=INK, anchor='start', weight=400):
    return f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{words}</text>'


def box(x, y, w, h, words, tint=None, note=None, size=17):
    """A tag like the website's. Without a tint it has a thin dark border."""
    back, ink = TINTS[tint] if tint else ('#f0eee9', INK)
    border = '' if tint else f' stroke="{INK}"'
    middle = y + h / 2 + size * 0.35 - (10 if note else 0)
    small = text(x + w / 2, middle + 21, note, 13.5, color=ink, anchor='middle') if note else ''
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{back}"{border}/>' + text(x + w / 2, middle, words, size, color=ink, anchor='middle') + small


def path(d, arrow=True):
    end = ' marker-end="url(#arrow)"' if arrow else ''
    return f'<path d="{d}" fill="none" stroke="#76aee4" stroke-width="2.5" stroke-dasharray="6 5"{end}/>'


def svg(height, *parts):
    arrow = '<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 10 5 0 10z" fill="#76aee4"/></marker></defs>'
    return f'<svg width="{W}" height="{height}" viewBox="0 0 {W} {height}">{arrow}{"".join(parts)}</svg>'


def title(words, note=''):
    return f'<rect x="32" y="33" width="9" height="9" fill="{BLUE}"/>' + text(54, 45, words, 25, 'Heading', weight=500) + text(54, 74, note, 17, 'Reading', MUTED)


pictures = {}

# --- The header -------------------------------------------------------------------------------
icons = ''.join(f'<i style="background:{TINTS[c][0]}"><svg viewBox="0 0 24 24" stroke="{TINTS[c][1]}">{d}</svg></i>' for c, d in ICONS.items())
pictures['header'] = (380, f'''<div class="frame"><div>
  <b>phishing check</b><h1>Is this email trying to trick you?</h1>
  <p>Upload an email and get a risk score, with every warning sign behind it.</p><nav>{icons}</nav>
</div></div>''')

# --- One email's way through the scan -----------------------------------------------------------
top = [('1 Arrives', 'takes 1 of 40 places'), ('2 Is it text?', 'or PDF, Word, zip...'), ('3 Gets a worker', '2 wait for emails'), ('4 Read it', 'sender, links, text')]
row = ''.join(box(32 + i * 248, 110, 192, 64, a, None, b) for i, (a, b) in enumerate(top))
row += ''.join(path(f'M{224 + i * 248} 142H{276 + i * 248}') for i in range(3))
checks = [('5 Sender', 'red', 'Who really sent it?'), ('6 Links', 'purple', 'our own lists'), ('7 Wording', 'indigo', 'Pressure, threats...'), ('8 Attachments', 'blue', 'Can they do harm?')]
row += ''.join(box(32 + i * 248, 250, 192, 64, a, c, b) for i, (a, c, b) in enumerate(checks))
row += path('M872 174V212H128', False) + ''.join(path(f'M{128 + i * 248} 212V248') for i in range(4))
row += ''.join(path(f'M{128 + i * 248} 314V350', False) for i in range(4)) + path('M872 350H128', False) + path('M128 350V388')
last = [('9 Points', 'green', 'each kind counts once'), ('10 Links again', 'purple', 'live list of 128,000'), ('11 History', 'amber', 'what you got before'), ('12 Score', 'green', '0 to 100, then saved')]
row += ''.join(box(32 + i * 248, 390, 192, 64, a, c, b) for i, (a, c, b) in enumerate(last))
row += ''.join(path(f'M{224 + i * 248} 422H{276 + i * 248}') for i in range(3))
pictures['scan'] = (490, svg(490, title('What happens inside the scan', 'Twelve small steps. For a small email, steps 3 to 9 take about half a millisecond.'), row))

# --- The network ----------------------------------------------------------------------------------
n = title('The road an email takes in AWS', 'Each part accepts connections only from the one before it.')
n += box(150, 105, 210, 46, 'Browser') + box(400, 105, 210, 46, 'Gmail add-on')
n += path('M255 151V176H380', False) + path('M505 151V176H380', False) + path('M380 176V198')
n += box(270, 200, 220, 60, 'CloudFront', 'blue', 'HTTPS, port 443')
n += f'<rect x="32" y="292" width="696" height="486" fill="none" stroke="#a9a59e"/>' + text(48, 317, 'Our network', 15, color=MUTED)
n += path('M380 260V322') + box(270, 324, 220, 60, 'Load balancer', 'purple', 'port 80, in both zones')
for x, zone in ((56, 'Zone a'), (392, 'Zone b')):
    n += f'<rect x="{x}" y="424" width="312" height="330" fill="#e8e5de"/>' + text(x + 14, 447, zone, 15, color=MUTED)
n += path('M380 384V404', False) + path('M380 404H212V460') + path('M380 404H548V460')
n += box(112, 462, 200, 60, 'Server a', 'indigo', 'private, port 3000') + box(448, 462, 200, 60, 'Server b', 'indigo', 'private, port 3000')
n += path('M212 522V582') + path('M548 522V552H212', False)
n += box(112, 584, 200, 60, 'Database', 'green', 'PostgreSQL, port 5432') + box(448, 584, 200, 60, 'Standby copy', 'green', 'takes over by itself')
n += path('M312 614H446')
n += ''.join(box(x, 684, 200, 50, 'NAT Gateway', 'amber', 'the way out', 16) for x in (112, 448))
n += path('M112 492H84V709H110') + path('M648 492H676V709H650')
n += path('M548 734V806', False) + path('M212 734V806H860V750')
n += box(752, 652, 216, 96, '', 'amber') + ''.join(text(860, 680 + i * 25, t, 15, color=TINTS['amber'][1], anchor='middle') for i, t in enumerate(('Docker image', 'Database password', 'Logs and numbers')))
n += path('M860 652V586') + box(752, 524, 216, 60, 'CloudWatch', 'blue', 'keeps logs and numbers')
n += path('M860 524V486', False) + ''.join(box(752, 324 + i * 56, 216, 44, t) for i, t in enumerate(('Dashboard', 'Alarm emails', 'Grafana')))
pictures['network'] = (830, svg(830, n))

# --- Time -----------------------------------------------------------------------------------------
t = title('Where the 91 milliseconds go', 'A typical visitor in Israel, with the servers in Stockholm.')
t += f'<rect x="32" y="100" width="842" height="54" fill="{BLUE}"/><rect x="876" y="100" width="92" height="54" fill="#4237b0"/>'
t += text(50, 133, 'The trip there and back, about 82 ms', 17, color='#fff') + text(922, 133, '9 ms', 17, color='#fff', anchor='middle') + text(968, 178, 'our server', 15, color='#4237b0', anchor='end')
t += f'<rect x="32" y="227" width="9" height="9" fill="{BLUE}"/>' + text(54, 239, 'Which step of the scan is the slow one?', 25, 'Heading', weight=500) + text(54, 268, 'It depends on the email. Each bar is one whole scan, on a normal computer.', 17, 'Reading', MUTED)
KEY = [('Reading', '#8a857c'), ('Sender', '#c43a31'), ('Links', '#7d52c7'), ('Wording', '#1b9a8a'), ('Fingerprint', '#b8720a'), ('Other', '#cfcac1')]
scans = [('Small phishing email', '0.5 ms', (.23, .04, .05, .02, .02, .15)), ('Newsletter, 60 links', '2.7 ms', (.46, .07, 1.88, .13, .07, .07)),
         ('100 KB of text', '3.6 ms', (.92, .05, .02, 2.34, .08, .19)), ('5 MB attachment', '76 ms', (60.5, .08, 0, .01, 11.6, 4.2))]
for i, (name, total, parts) in enumerate(scans):
    y, x = 300 + i * 56, 260
    t += text(32, y + 25, name, 16) + text(968, y + 25, total, 17, anchor='end')
    for (label, color), part in zip(KEY, parts):
        w = 610 * part / sum(parts)
        if w >= 3: t += f'<rect x="{x:.1f}" y="{y}" width="{w - 2:.1f}" height="38" fill="{color}"/>'
        if w > 95: t += text(x + w / 2, y + 25, label, 15, color='#181814' if label == 'Other' else '#fff', anchor='middle')
        x += w
x = 260
for label, color in KEY:
    t += f'<rect x="{x}" y="535" width="12" height="12" fill="{color}"/>' + text(x + 18, 546, label, 14, color=MUTED)
    x += 38 + len(label) * 8.6
pictures['time'] = (575, svg(575, t))

# --- Cost -----------------------------------------------------------------------------------------
COST = [('Two NAT Gateways', 2.45), ('Database, two copies', 0.96), ('Load balancer', 0.81), ('Two app servers', 0.52), ('Grafana server', 0.26), ('CPU and memory numbers', 0.18), ('Disks and alarms', 0.09), ('CloudFront', 0)]
c = title('What a day costs: $5.27', 'With everything on. Prices for Stockholm, December 2026, before the free amounts.')
for i, (name, price) in enumerate(COST):
    y, w = 102 + i * 42, 580 * price / 2.45
    c += text(32, y + 21, name, 16) + (f'<path d="M280 {y}h{w - 4:.1f}a4 4 0 0 1 4 4v22a4 4 0 0 1-4 4h-{w - 4:.1f}z" fill="{BLUE}"/>' if price else '')
    c += text(290 + w, y + 21, f'${price:.2f}' if price else 'only when emails come', 16)
pictures['cost'] = (460, svg(460, c))

LIGHT_BLUE = '#8fbdf0'

# --- The limit --------------------------------------------------------------------------------------
# The short test shows the peak, and the long one shows what the site can really hold.
STORY = [('1.0.5', 'A new worker for every email', 16, '', 0, 'not tested'),
         ('1.0.6', 'Two workers are always ready', 300, '', 0, 'failed, even at 50'),
         ('1.0.7', "A slow database doesn't block scans", 500, '', 300, "but 3% weren't saved"),
         ('1.0.8', 'The database tidies little and often', 600, '', 300, 'and every result was saved')]
l = title('From 16 emails a second to 600, on the same two servers', 'Emails a second that got a score, in a short test and in a long one.')
for i, (version, change, short, short_note, long, long_note) in enumerate(STORY):
    y = 114 + i * 112
    l += text(32, y + 8, version, 19) + text(112, y + 8, change, 17, 'Heading', weight=600)
    for k, (name, speed, note, color) in enumerate((('1 minute', short, short_note, LIGHT_BLUE), ('5 minutes', long, long_note, BLUE))):
        top, w = y + 26 + k * 32, 540 * speed / 600
        l += text(112, top + 13, name, 14, color=MUTED)
        if speed:
            l += f'<path d="M212 {top - 4}h{w - 4:.1f}a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4h-{w - 4:.1f}z" fill="{color}"/>' + text(222 + w, top + 14, speed, 18, 'Heading', weight=600)
        l += text(222 + w + 42 if speed else 212, top + 13, note, 14, color=INK)
pictures['limit'] = (565, svg(565, l))

# --- Why it breaks ------------------------------------------------------------------------------
b = title('Why it breaks: two lines fill up', 'One of our two servers, when the site gets 1,000 emails a second.')
road = [('Emails arrive', None, '500 a second'), ('40 places', 'indigo', 'waiting for a scan'), ('200 places', 'green', 'waiting to be saved'), ('5 connections', 'green', 'to the database')]
b += ''.join(box(32 + i * 248, 110, 192, 64, a, c, n) for i, (a, c, n) in enumerate(road)) + ''.join(path(f'M{224 + i * 248} 142H{276 + i * 248}') for i in range(3))
for x, words, tint, note, when in ((280, 'Refused', 'red', '"We\'re very busy"', '7% at 1,000 a second'), (528, 'Score only', 'amber', 'it isn\'t saved', '0.5% at 400, 14% at 1,000')):
    b += path(f'M{x + 96} 174V230') + text(x + 110, 208, 'no room', 14, color=MUTED) + box(x, 232, 192, 64, words, tint, note) + text(x + 96, 322, when, 14, color=MUTED, anchor='middle')
pictures['break'] = (352, svg(352, b))

# --------------------------------------------------------------------------------------------------
# The page (docs/page) shows the drawings as SVG, so it can move their parts.
for name, (_, body) in pictures.items():
    if body.startswith('<svg'):
        (OUT / f'{name}.svg').write_text(body.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ', 1), encoding='utf-8', newline='\n')

base = PUBLIC.as_uri()
fonts = ''.join(f'@font-face{{font-family:{name};src:url({base}/fonts/{file}.woff2);font-weight:100 900}}' for name, file in (('Heading', 'hanken-grotesk'), ('Reading', 'source-serif-4'), ('Label', 'geist-mono')))
html = f'''<!doctype html><meta charset=utf-8><style>{fonts}
*{{box-sizing:border-box;margin:0}} body{{width:{W}px;background:#f0eee9;color:{INK}}} section{{width:{W}px;overflow:hidden}} section>svg{{display:block}}
.frame{{height:100%;padding:18px;background:#7fb9d6 url({base}/frame.svg) center/cover}}
.frame>div{{height:100%;padding:44px 52px;background:#f0eee9}} b{{font:700 25px/1 Heading;letter-spacing:-.03em}}
h1{{margin-top:38px;font:500 53px/1.1 Heading;letter-spacing:-.02em}} p{{margin-top:16px;font:22px/1.4 Reading}}
nav{{display:flex;gap:12px;margin-top:34px}} nav i{{width:44px;height:44px;padding:10px}}
nav svg{{display:block;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}}
</style><body>''' + ''.join(f'<section style="height:{h}px">{body}</section>' for h, body in pictures.values())

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
    folder = pathlib.Path(folder)
    (folder / 'p.html').write_text(html, encoding='utf-8')
    total = sum(h for h, _ in pictures.values())
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', f'--user-data-dir={folder / "profile"}',
                    f'--force-device-scale-factor={S}', f'--window-size={W},{total}', '--virtual-time-budget=4000', f'--screenshot={folder / "p.png"}',
                    (folder / 'p.html').as_uri()], check=True, capture_output=True, timeout=60)
    sheet = Image.open(folder / 'p.png').convert('RGB')

y = 0
for name, (h, _) in pictures.items():
    picture = sheet.crop((0, y * S, W * S, (y + h) * S))
    picture.quantize(200, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(OUT / f'{name}.png', optimize=True)
    y += h
