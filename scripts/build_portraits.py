#!/usr/bin/env python3
"""
Traços dos jogadores reais para os rostos ilustrados.

Baixa as fotos oficiais (ESPN) dos jogadores de src/game/realRosters.json, acha o
rosto (OpenCV) e mede tom de pele, cor e estilo do cabelo, barba e sorriso. O
resultado vai para src/game/portraits.json e o jogo desenha cada jogador real com o
mesmo gerador 2D dos calouros do draft, só que com os traços dele.
Requer: pip install pillow numpy "opencv-python-headless<5"
O índice nome -> [folha, posição] vai para src/game/portraits.json.

Uso: python3 scripts/build_portraits.py [cache]
"""
import csv, io, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'scripts', '.cache')
HEADS = os.path.join(CACHE, 'heads350')
os.makedirs(HEADS, exist_ok=True)
TEAM_FIX = {'LA': 'LAR'}

data = json.load(open(os.path.join(ROOT, 'src', 'game', 'realRosters.json'), encoding='utf-8'))
roster = list(csv.DictReader(open(os.path.join(CACHE, f'roster_{data["season"]}.csv'), encoding='utf-8')))
by_team, by_name = {}, {}
for r in roster:
    if not r.get('espn_id'): continue
    by_team[(r['full_name'], TEAM_FIX.get(r['team'], r['team']))] = r['espn_id']
    by_name.setdefault(r['full_name'], r['espn_id'])

sheets = {t: [(row[0], by_team.get((row[0], t)) or by_name.get(row[0])) for row in rows] for t, rows in data['teams'].items()}
sheets['FA'] = [(row[0], by_name.get(row[0])) for row in data['freeAgents']]

def fetch(espn):
    dst = os.path.join(HEADS, f'{espn}.png')
    if os.path.exists(dst): return dst if os.path.getsize(dst) > 0 else None
    url = f'https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/{espn}.png&w=350&h=254&scale=crop'
    try:
        with urllib.request.urlopen(url, timeout=20) as resp: body = resp.read()
    except Exception:
        body = b''
    open(dst, 'wb').write(body)
    return dst if body else None

ids = sorted({e for lst in sheets.values() for _, e in lst if e})
with ThreadPoolExecutor(16) as ex: list(ex.map(fetch, ids))

def load(path, size=256):
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im is None or im.ndim < 3 or im.shape[2] < 4: return None, None
    h, w = im.shape[:2]
    side = int(h * 0.9); x0 = (w - side) // 2
    im = cv2.resize(im[0:side, x0:x0 + side], (size, size), interpolation=cv2.INTER_AREA)
    return im[:, :, :3].copy(), im[:, :, 3].copy()

# ---------- B: traços ----------
CASC = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
lum = lambda c: 0.299*c[2] + 0.587*c[1] + 0.114*c[0]
hx = lambda c: '#%02x%02x%02x' % (int(c[2]), int(c[1]), int(c[0]))

def feats(path, dbg=None):
    bgr, a = load(path, 256)
    if bgr is None: return None
    S = 256
    m = a > 100
    g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    fs = CASC.detectMultiScale(g, 1.08, 5, minSize=(60, 60))
    if len(fs) == 0: return None
    fx, fy, fw, fh = max(fs, key=lambda r: r[2] * r[3])
    def box(x0, x1, y0, y1):
        X0, X1 = int(fx + x0 * fw), int(fx + x1 * fw); Y0, Y1 = int(fy + y0 * fh), int(fy + y1 * fh)
        if dbg is not None: cv2.rectangle(dbg, (X0, Y0), (X1, Y1), (0, 255, 255), 1)
        return X0, X1, max(0, Y0), min(S, Y1)
    def med(x0, x1, y0, y1):
        X0, X1, Y0, Y1 = box(x0, x1, y0, y1)
        r = bgr[Y0:Y1, X0:X1].reshape(-1, 3); return np.median(r, axis=0) if len(r) else np.zeros(3)
    skin = (med(0.18, 0.32, 0.52, 0.66) + med(0.68, 0.82, 0.52, 0.66)) / 2
    # tom real da pele: pixels do rosto parecidos com a bochecha, sem os brilhos (percentil 35 de luminância)
    X0, X1, Y0, Y1 = box(0.15, 0.85, 0.25, 0.75)
    fp = bgr[Y0:Y1, X0:X1].reshape(-1, 3).astype(np.float32)
    fl = 0.299*fp[:, 2] + 0.587*fp[:, 1] + 0.114*fp[:, 0]
    near = np.linalg.norm(fp - skin, axis=1) < 70
    if near.sum() > 50:
        sel = fp[near]; sl = fl[near]; cut = np.percentile(sl, 35)
        skin = np.median(sel[(sl > np.percentile(sl, 15)) & (sl <= cut)], axis=0)
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    skl = cv2.cvtColor(np.uint8([[skin]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32)
    dist = np.linalg.norm(lab - skl, axis=2)
    # acima da testa
    X0, X1, _, _ = box(0.3, 0.7, 0, 0)
    colm = m[:, X0:X1].any(axis=1); top = int(np.argmax(colm))
    Yf = int(fy + 0.12 * fh)
    reg = bgr[top:Yf, X0:X1]; rm = m[top:Yf, X0:X1]; rd = dist[top:Yf, X0:X1]
    nonskin = (rd > 20) & rm
    frac_hair = nonskin.sum() / max(1, rm.sum())
    hair_h = (Yf - top) / fh
    hair = np.median(reg[nonskin], axis=0) if nonskin.sum() > 30 else skin * 0.35
    # largura no alto da cabeça
    yy = top + int(0.12 * fh); width_top = m[yy].sum() / fw
    # laterais abaixo das orelhas
    hl = cv2.cvtColor(np.uint8([[hair]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32)
    dh = np.linalg.norm(lab - hl, axis=2)
    def side(x0, x1):
        X0, X1, Y0, Y1 = box(x0, x1, 0.62, 0.95)
        mm = m[Y0:Y1, X0:X1]
        return ((dh[Y0:Y1, X0:X1] < 20) & mm).sum() / max(1, mm.size)
    long_hair = (side(-0.12, 0.04) + side(0.96, 1.12)) / 2
    ls = lum(skin)
    dk = lambda c: (ls - lum(c)) / max(ls, 1)
    d_chin = dk(med(0.40, 0.60, 0.95, 1.05)); d_jaw = (dk(med(0.12, 0.22, 0.78, 0.9)) + dk(med(0.78, 0.88, 0.78, 0.9))) / 2
    d_must = dk(med(0.40, 0.60, 0.70, 0.74))
    X0, X1, Y0, Y1 = box(0.36, 0.64, 0.76, 0.86)
    mo = bgr[Y0:Y1, X0:X1].reshape(-1, 3)
    teeth = ((mo.min(axis=1) > 150) & (mo.max(axis=1).astype(int) - mo.min(axis=1) < 50)).mean()
    if frac_hair < 0.25 or hair_h < 0.08: estilo = 'careca'
    elif width_top > 1.25: estilo = 'afro'
    elif long_hair > 0.30: estilo = 'dreads' if lum(hair) < 80 else 'longo'
    elif hair_h < 0.28: estilo = 'buzz'
    elif hair_h > 0.48: estilo = 'topete'
    else: estilo = 'curto'
    if d_chin > 0.3 and d_jaw > 0.25: barba = 'cheia'
    elif d_chin > 0.3: barba = 'cavanhaque' if d_must > 0.15 else 'queixo'
    elif d_must > 0.25: barba = 'bigode'
    elif d_chin > 0.18 or d_jaw > 0.4: barba = 'rala'
    else: barba = 'nada'
    return dict(pele=hx(skin), skinL=round(float(lum(skin)), 1), cabelo=hx(hair), estilo=estilo, barba=barba, sorriso=2 if teeth > 0.15 else 1,
                _dbg=dict(hair_h=round(hair_h, 2), frac=round(float(frac_hair), 2), wtop=round(width_top, 2), long=round(float(long_hair), 2),
                          chin=round(d_chin, 2), jaw=round(d_jaw, 2), must=round(d_must, 2), teeth=round(float(teeth), 2)))


# tom de pele da foto -> paleta do gerador (mesma de src/game/portrait.ts), interpolando
SKIN = ['#f5d2b8', '#e8b998', '#d29d76', '#b57f58', '#966343', '#7a4c31', '#5f3a24', '#4a2c1b']
CUTS = [176, 160, 141, 120, 105, 94, 85, 74]   # luminância medida na foto para cada tom
def skin_from(l):
    rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
    if l >= CUTS[0]: return SKIN[0]
    for i in range(len(CUTS) - 1):
        if CUTS[i + 1] <= l < CUTS[i]:
            t = (CUTS[i] - l) / (CUTS[i] - CUTS[i + 1])
            c = rgb(SKIN[i]) * (1 - t) + rgb(SKIN[i + 1]) * t
            return '#%02x%02x%02x' % tuple(int(v) for v in c)
    return SKIN[-1]

ESTILOS = ['buzz', 'curto', 'afro', 'dreads', 'careca', 'flattop', 'trancas', 'topete', 'longo']
BARBAS = ['nada', 'nada', 'rala', 'cheia', 'cavanhaque', 'bigode', 'queixo']
index, total, ok = {}, 0, 0
for sheet, lst in sheets.items():
    for nome, espn in lst:
        total += 1
        path = os.path.join(HEADS, f'{espn}.png') if espn else None
        if not path or not os.path.exists(path) or os.path.getsize(path) == 0: continue
        f = feats(path)
        if not f: continue
        ok += 1
        # [pele, cabelo, estilo, barba, sorriso]
        index[nome] = [skin_from(f['skinL']), f['cabelo'], ESTILOS.index(f['estilo']), BARBAS.index(f['barba']), f['sorriso']]

json.dump(index, open(os.path.join(ROOT, 'src', 'game', 'portraits.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'{ok}/{total} jogadores reais com traços extraídos')
