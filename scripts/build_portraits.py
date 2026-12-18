#!/usr/bin/env python3
"""
Retratos pixelados dos jogadores reais.

Baixa as fotos oficiais (ESPN) dos jogadores que estão em src/game/realRosters.json,
reduz cada uma para 32x32 com paleta curta (pixel art) e junta tudo em folhas por
time em public/portraits/<SIGLA>.png, mais FA.png para os free agents.
O índice nome -> [folha, posição] vai para src/game/portraits.json.

Uso: python3 scripts/build_portraits.py [cache]
"""
import csv, io, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'scripts', '.cache')
HEADS = os.path.join(CACHE, 'heads')
os.makedirs(HEADS, exist_ok=True)
OUT = os.path.join(ROOT, 'public', 'portraits')
os.makedirs(OUT, exist_ok=True)
N = 32          # pixels por lado
COLS = 8        # retratos por linha na folha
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
    url = f'https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/{espn}.png&w=160&h=116&scale=crop'
    try:
        with urllib.request.urlopen(url, timeout=20) as resp: body = resp.read()
    except Exception:
        body = b''
    open(dst, 'wb').write(body)
    return dst if body else None

ids = sorted({e for lst in sheets.values() for _, e in lst if e})
with ThreadPoolExecutor(16) as ex: list(ex.map(fetch, ids))

def pixelate(path):
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    side = int(h * 0.86)
    x0 = (w - side) // 2
    im = im.crop((x0, 0, x0 + side, side))
    small = im.resize((N, N), Image.LANCZOS)
    alpha = small.split()[3]
    if sum(alpha.histogram()[111:]) < N * N * 0.15: return None  # foto vazia / silhueta
    rgb = ImageEnhance.Contrast(small.convert('RGB')).enhance(1.15)
    rgb = ImageEnhance.Color(rgb).enhance(1.1)
    q = rgb.quantize(colors=20, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGB')
    q.putalpha(alpha.point(lambda v: 255 if v > 110 else 0))
    return q

index, total, ok = {}, 0, 0
for sheet, lst in sheets.items():
    tiles = []
    for nome, espn in lst:
        total += 1
        path = os.path.join(HEADS, f'{espn}.png') if espn else None
        tile = pixelate(path) if path and os.path.exists(path) and os.path.getsize(path) > 0 else None
        if tile is None: continue
        index[nome] = [sheet, len(tiles)]
        tiles.append(tile)
        ok += 1
    if not tiles: continue
    rows = (len(tiles) + COLS - 1) // COLS
    img = Image.new('RGBA', (COLS * N, rows * N), (0, 0, 0, 0))
    for i, t in enumerate(tiles): img.paste(t, ((i % COLS) * N, (i // COLS) * N))
    # paleta única por folha: o arquivo cai para ~1/4 sem mudar o visual
    img.quantize(colors=255, method=Image.FASTOCTREE, dither=Image.NONE).save(os.path.join(OUT, f'{sheet}.png'), optimize=True)

json.dump({'n': N, 'cols': COLS, 'index': index}, open(os.path.join(ROOT, 'src', 'game', 'portraits.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, separators=(',', ':'))
print(f'{ok}/{total} retratos reais em {len(sheets)} folhas')
