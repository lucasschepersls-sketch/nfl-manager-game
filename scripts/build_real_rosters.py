#!/usr/bin/env python3
"""
Monta src/game/realRosters.json com os elencos reais da NFL.

Fonte: nflverse (https://github.com/nflverse/nflverse-data), dados públicos.
  - rosters/roster_<ano>.csv        quem está em cada time e com que status
  - snap_counts/snap_counts_<ano>.csv  participação em campo jogo a jogo
  - stats_player/stats_player_reg_<ano-1>.csv  produção da temporada anterior
  - contracts/historical_contracts.parquet  contratos (OverTheCap): salário, anos, garantias

Os dados não trazem notas de habilidade. Cada jogador recebe um índice de
qualidade (snaps, posição no draft, produção e idade) e esse índice é
encaixado, por percentil, na distribuição de OVR que o próprio jogo gera
(scripts/ovr_quantiles.json). Assim a simulação continua calibrada.

Uso:  python3 scripts/build_real_rosters.py [ano] [pasta_de_cache]
Requer: pandas + pyarrow (para ler o parquet de contratos).
"""
import csv, json, math, os, sys, urllib.request
from collections import defaultdict
from datetime import date

YEAR = int(sys.argv[1]) if len(sys.argv) > 1 else 2026
CACHE = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '.cache')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://github.com/nflverse/nflverse-data/releases/download'
SEASON_START = date(YEAR, 9, 1)

os.makedirs(CACHE, exist_ok=True)

def fetch(path, name):
    dst = os.path.join(CACHE, name)
    if not os.path.exists(dst):
        print('baixando', path)
        urllib.request.urlretrieve(f'{BASE}/{path}', dst)
    return list(csv.DictReader(open(dst, encoding='utf-8')))

roster = fetch(f'rosters/roster_{YEAR}.csv', f'roster_{YEAR}.csv')
snaps_now = fetch(f'snap_counts/snap_counts_{YEAR}.csv', f'snaps_{YEAR}.csv')
snaps_prev = fetch(f'snap_counts/snap_counts_{YEAR - 1}.csv', f'snaps_{YEAR - 1}.csv')
snaps_prev2 = fetch(f'snap_counts/snap_counts_{YEAR - 2}.csv', f'snaps_{YEAR - 2}.csv')
stats_prev = fetch(f'stats_player/stats_player_reg_{YEAR - 1}.csv', f'stats_{YEAR - 1}.csv')
def fetch_contracts():
    dst = os.path.join(CACHE, 'contracts.parquet')
    if not os.path.exists(dst):
        print('baixando contratos')
        urllib.request.urlretrieve(f'{BASE}/contracts/historical_contracts.parquet', dst)
    import pandas as pd
    d = pd.read_parquet(dst)
    d = d[d['gsis_id'].notna()]
    # maior fatia do teto que o jogador já recebeu na carreira: memória do mercado
    peak = d.groupby('gsis_id')['apy_cap_pct'].max().to_dict()
    d = d[d['is_active'] == True]
    out = {}
    for r in d.itertuples():
        # o contrato mais recente do jogador vale
        if r.gsis_id in out and out[r.gsis_id]['signed'] >= r.year_signed: continue
        out[r.gsis_id] = dict(signed=int(r.year_signed), years=int(r.years or 1), apy=float(r.apy or 0),
                              cap_pct=float(r.apy_cap_pct or 0), guaranteed=float(r.guaranteed or 0),
                              rookie_deal=(r.draft_year == r.year_signed), peak=float(peak.get(r.gsis_id) or 0))
    return out

contracts = fetch_contracts()
QUANT = json.load(open(os.path.join(os.path.dirname(__file__), 'ovr_quantiles.json')))

TEAM_FIX = {'LA': 'LAR'}

def game_pos(r):
    p, d = r['position'], r['depth_chart_position']
    if p in ('QB', 'WR', 'TE', 'K', 'P', 'LB'): return p
    if p in ('RB', 'FB', 'HB'): return 'RB'
    if p in ('OL', 'T', 'G', 'C', 'OT', 'OG'): return 'OL'
    if p in ('DL', 'DE', 'DT', 'NT'): return 'DL'
    if p in ('DB', 'CB', 'S', 'FS', 'SS', 'SAF'):
        return 'S' if d in ('FS', 'SS', 'S') or p in ('S', 'FS', 'SS', 'SAF') else 'CB'
    return None  # LS e outros: o jogo não tem a posição

def fnum(v):
    try: return float(v)
    except (TypeError, ValueError): return 0.0

# ---------- participação em campo (fração da temporada em campo) ----------
def snap_share(rows):
    tot, games = defaultdict(float), defaultdict(set)
    for r in rows:
        if r['game_type'] != 'REG': continue
        pct = max(fnum(r['offense_pct']), fnum(r['defense_pct']))
        tot[r['pfr_player_id']] += pct
        games[r['team']].add(r['week'])
    weeks = max((len(w) for w in games.values()), default=17)
    return {k: v / weeks for k, v in tot.items()}

share_now, share_prev, share_prev2 = snap_share(snaps_now), snap_share(snaps_prev), snap_share(snaps_prev2)

# ---------- produção da temporada anterior, por posição ----------
st = {r['player_id']: r for r in stats_prev}
def production(pos, gsis):
    s = st.get(gsis)
    if not s: return None
    g = lambda k: fnum(s.get(k))
    if pos == 'QB': return g('passing_epa') + g('rushing_epa') + g('passing_yards') / 400
    if pos == 'RB': return g('rushing_yards') + g('receiving_yards') + 60 * (g('rushing_tds') + g('receiving_tds'))
    if pos in ('WR', 'TE'): return g('receiving_yards') + 60 * g('receiving_tds')
    if pos == 'DL': return 25 * g('def_sacks') + 8 * g('def_qb_hits') + 10 * g('def_tackles_for_loss') + g('def_tackles_solo')
    if pos == 'LB':  # linebacker de cobertura ou de pressão (edge): vale o melhor dos dois perfis
        cobertura = g('def_tackles_solo') + 0.5 * g('def_tackle_assists') + 20 * g('def_sacks') + 25 * g('def_interceptions') + 6 * g('def_pass_defended')
        pressao = 25 * g('def_sacks') + 8 * g('def_qb_hits') + 10 * g('def_tackles_for_loss') + g('def_tackles_solo')
        return max(cobertura, pressao)
    if pos in ('CB', 'S'): return 12 * g('def_pass_defended') + 30 * g('def_interceptions') + g('def_tackles_solo')
    if pos == 'K': return g('fg_made') * (g('fg_pct') or 0) + g('fg_made_50_59') * 2
    if pos == 'P': return (g('pt_net_yards') / g('pt_att')) if g('pt_att') else None
    return None

# linha da temporada anterior para o histórico do cartão: [jogos, stat1, stat2, stat3, time]
STAT_COLS = {
    'QB': ('passing_yards', 'passing_tds', 'passing_interceptions'),
    'RB': ('rushing_yards', 'rushing_tds', 'receiving_yards'),
    'WR': ('receptions', 'receiving_yards', 'receiving_tds'), 'TE': ('receptions', 'receiving_yards', 'receiving_tds'),
    'OL': ('games', 'games', 'games'),
    'DL': ('TACKLES', 'def_sacks', 'def_fumbles_forced'), 'LB': ('TACKLES', 'def_sacks', 'def_interceptions'),
    'CB': ('TACKLES', 'def_interceptions', 'def_pass_defended'), 'S': ('TACKLES', 'def_interceptions', 'def_pass_defended'),
    'K': ('fg_made', 'fg_att', 'pat_made'), 'P': ('pt_att', 'pt_yards', 'games'),
}
def season_line(pos, gsis):
    s = st.get(gsis)
    if not s or not fnum(s.get('games')): return None
    g = lambda k: fnum(s.get('def_tackles_solo')) + fnum(s.get('def_tackle_assists')) if k == 'TACKLES' else fnum(s.get(k))
    team = TEAM_FIX.get(s.get('recent_team'), s.get('recent_team'))
    return [int(g('games'))] + [int(round(g(k))) for k in STAT_COLS[pos]] + [team]

def age_of(birth):
    try:
        y, m, d = map(int, birth.split('-'))
        b = date(y, m, d)
        return SEASON_START.year - b.year - ((SEASON_START.month, SEASON_START.day) < (b.month, b.day))
    except Exception:
        return None

players = []
for r in roster:
    pos = game_pos(r)
    if not pos or r['status'] not in ('ACT', 'RES', 'DEV', 'CUT'): continue
    exp = int(fnum(r['years_exp']))
    pick = int(fnum(r['draft_number'])) or None
    age = age_of(r['birth_date']) or (22 + exp)
    players.append(dict(
        nome=r['full_name'], pos=pos, team=TEAM_FIX.get(r['team'], r['team']), status=r['status'],
        idade=age, exp=exp, pick=pick, college=(r['college'] or '').split(';')[0].strip(),
        jersey=int(fnum(r['jersey_number'])) or None,
        now=share_now.get(r['pfr_id'], 0.0), prev=share_prev.get(r['pfr_id'], 0.0), prev2=share_prev2.get(r['pfr_id'], 0.0),
        prod=production(pos, r['gsis_id']),
        h=season_line(pos, r['gsis_id']),
        contract=contracts.get(r['gsis_id']),
    ))

# percentil de produção dentro da posição (quem não tem dado fica em 0)
by_pos = defaultdict(list)
for p in players:
    if p['prod'] is not None: by_pos[p['pos']].append(p['prod'])
for vals in by_pos.values(): vals.sort()
def pct_of(vals, v):
    if not vals or v is None: return 0.0
    lo = sum(1 for x in vals if x < v)
    return lo / max(1, len(vals) - 1)

# percentil salarial dentro da posição, só para contratos de mercado (fora do contrato de calouro)
pay = defaultdict(list)
for p in players:
    c = p['contract']
    if c and not c['rookie_deal']: pay[p['pos']].append(c['cap_pct'])
for vals in pay.values(): vals.sort()

# lesionados (lista RES) jogaram pouco este ano por causa da lesão, não por falta de nível:
# para eles a participação atual vale a melhor das duas temporadas
for p in players:
    if p['status'] == 'RES': p['now'] = max(p['now'], p['prev'])

for p in players:
    prod = pct_of(by_pos[p['pos']], p['prod'])
    c = p['contract']
    market = pct_of(pay[p['pos']], c['cap_pct']) if c and not c['rookie_deal'] else None
    if c and c.get('peak'):  # um contrato de elite no passado também conta, com desconto
        hist = 0.85 * pct_of(pay[p['pos']], c['peak'])
        market = hist if market is None else max(market, hist)
    draft = (1 - math.log(p['pick']) / math.log(262)) if p['pick'] else 0.0
    young = max(0.0, 1 - p['exp'] / 5)  # o draft pesa mais nos primeiros anos
    age_pen = max(0, p['idade'] - 31) * 0.035
    if p['pos'] in ('K', 'P'):
        score = 0.55 * prod + 0.3 * min(1, p['now'] * 1.5 + p['prev'] + 0.5 * p['prev2']) + 0.15 * min(1, p['exp'] / 8)
    else:
        # três temporadas de participação: a atual pesa mais, a carreira amortece lesões e quedas pontuais
        score = (0.38 * min(1, p['now']) + 0.20 * min(1, p['prev']) + 0.10 * min(1, p['prev2']) + 0.18 * prod
                 + 0.10 * draft * (0.4 + 0.6 * young) + 0.04 * min(1, p['exp'] / 6))
        if market is not None:  # quem o mercado paga caro tende a ser bom
            score = 0.66 * score + 0.34 * market
    p['score'] = score - age_pen

# ---------- elencos: 53 ativos + até 10 no practice squad ----------
teams = defaultdict(lambda: {'ACT': [], 'DEV': []})
for p in players:
    # o jogo começa na pré-temporada: quem está lesionado hoje volta ao elenco ativo
    if p['status'] in ('ACT', 'RES'): teams[p['team']]['ACT'].append(p)
    elif p['status'] == 'DEV': teams[p['team']]['DEV'].append(p)

NEED = {'QB': 2, 'K': 1, 'P': 1}
for t, g in teams.items():
    act = sorted(g['ACT'], key=lambda p: -p['score'])
    dev = sorted(g['DEV'], key=lambda p: -p['score'])
    for pos, n in NEED.items():  # mínimos que o jogo exige no elenco ativo
        while sum(1 for p in act if p['pos'] == pos) < n:
            cand = next((p for p in dev if p['pos'] == pos), None)
            if not cand: break
            dev.remove(cand); act.append(cand)
    while len(act) < 53 and dev:  # vaga de long snapper vira promoção do PS
        act.append(dev.pop(0))
    MINP = {'QB': 2, 'RB': 2, 'WR': 4, 'TE': 2, 'OL': 7, 'DL': 6, 'LB': 4, 'CB': 4, 'S': 3, 'K': 1, 'P': 1}
    MAXP = {'QB': 3, 'RB': 4, 'TE': 4, 'K': 1, 'P': 1}
    cnt = lambda pos: sum(1 for q in act if q['pos'] == pos)
    while len(act) > 53:
        act.sort(key=lambda p: -p['score'])
        # primeiro o excesso em posições que não carregam muitos (3º kicker, 4º QB), depois o mais fraco
        out = next((p for p in reversed(act) if cnt(p['pos']) > MAXP.get(p['pos'], 99)), None) \
            or next(p for p in reversed(act) if cnt(p['pos']) > MINP.get(p['pos'], 1))
        act.remove(out); dev.insert(0, out)
    g['ACT'], g['DEV'] = act, sorted(dev, key=lambda p: -p['score'])[:10]

def to_ovr(table, rank_pct):
    i = min(100, max(0, round(rank_pct * 100)))
    return int(table[i])

def assign(pool, table_key):
    by = defaultdict(list)
    for p in pool: by[p['pos'] if table_key is None else table_key].append(p)
    for key, lst in by.items():
        lst.sort(key=lambda p: p['score'])
        for i, p in enumerate(lst):
            p['ovr'] = to_ovr(QUANT[key], i / max(1, len(lst) - 1))

active = [p for g in teams.values() for p in g['ACT']]
practice = [p for g in teams.values() for p in g['DEV']]
assign(active, None)
assign(practice, 'PS')

on_team = {(p['nome'], p['pos']) for p in active + practice}
cut = sorted((p for p in players if p['status'] == 'CUT' and (p['nome'], p['pos']) not in on_team and p['idade'] <= 34),
             key=lambda p: -p['score'])
fa = []
for pos, n in [('QB', 8), ('RB', 12), ('WR', 18), ('TE', 9), ('OL', 20), ('DL', 18), ('LB', 14), ('CB', 14), ('S', 10), ('K', 4), ('P', 3)]:
    fa += [p for p in cut if p['pos'] == pos][:n]
assign(fa, 'FA')

def contract_fields(p):
    c = p['contract']
    if not c: return [None, None, None]
    left = max(1, min(5, c['signed'] + c['years'] - YEAR))
    return [round(c['cap_pct'], 4), left, round(c['guaranteed'] / max(1, c['years']) / max(c['apy'], 0.01), 3) if c['apy'] else 0]

KEYS = ['nome', 'pos', 'idade', 'exp', 'pick', 'college', 'jersey', 'ovr']
def pack(p, status): return [p[k] for k in KEYS] + contract_fields(p) + [status, p.get('h')]
out = {
    'season': YEAR,
    'source': 'nflverse-data (rosters, snap_counts, stats_player)',
    'fields': KEYS + ['capPct', 'anosRestantes', 'garantidoPorAno', 'status', 'temporadaAnterior'],
    'teams': {t: [pack(p, 'A') for p in g['ACT']] + [pack(p, 'PS') for p in g['DEV']] for t, g in sorted(teams.items())},
    'freeAgents': [pack(p, 'FA') for p in fa],
}
dst = os.path.join(ROOT, 'src', 'game', 'realRosters.json')
json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'{dst}: {len(out["teams"])} times, {sum(len(v) for v in out["teams"].values())} jogadores, {len(fa)} free agents')
