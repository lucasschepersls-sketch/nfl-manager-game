#!/usr/bin/env python3
"""
Monta src/game/realRosters.json com os elencos reais da NFL.

Fonte: nflverse (https://github.com/nflverse/nflverse-data), dados públicos.
  - rosters/roster_<ano>.csv        quem está em cada time e com que status
  - snap_counts/snap_counts_<ano>.csv  participação em campo jogo a jogo
  - stats_player/stats_player_reg_<1999..ano>.csv  produção de todas as temporadas da carreira
  - snap_counts/snap_counts_<2012..ano>.csv  participação, também para estimar notas passadas
  - contracts/historical_contracts.parquet  contratos (OverTheCap): salário, anos, garantias

Os dados não trazem notas de habilidade. Cada jogador recebe um índice de
qualidade (snaps, posição no draft, produção da carreira inteira com peso maior
nas temporadas recentes, mercado e idade) e esse índice é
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
FIRST = 1999
stats_by_year = {y: fetch(f'stats_player/stats_player_reg_{y}.csv', f'stats_{y}.csv') for y in range(FIRST, YEAR + 1)}
stats_prev = stats_by_year[YEAR - 1]
st = {r["player_id"]: r for r in stats_prev}
snaps_by_year = {y: fetch(f'snap_counts/snap_counts_{y}.csv', f'snaps_{y}.csv') for y in range(2012, YEAR + 1)}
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

TEAM_FIX = {'LA': 'LAR', 'STL': 'LAR', 'OAK': 'LV', 'SD': 'LAC'}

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
    jogou = defaultdict(int)
    for r in rows:
        if r['game_type'] != 'REG': continue
        pct = max(fnum(r['offense_pct']), fnum(r['defense_pct']))
        tot[r['pfr_player_id']] += pct
        if pct > 0: jogou[r['pfr_player_id']] += 1
        games[r['team']].add(r['week'])
    weeks = max((len(w) for w in games.values()), default=17)
    # lesão não é falta de nível: com 3+ jogos vale a participação por jogo disputado (com desconto)
    return {k: max(v / weeks, 0.9 * v / jogou[k] if jogou[k] >= 3 else 0.0) for k, v in tot.items()}

share_now, share_prev, share_prev2 = snap_share(snaps_now), snap_share(snaps_prev), snap_share(snaps_prev2)

# ---------- produção por temporada, por posição (por jogo, para não punir temporada curta) ----------
def production_row(pos, s):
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

def stats_pos(p):
    p = (p or '').upper()
    if p in ('QB', 'WR', 'TE', 'K', 'P'): return p
    if p in ('RB', 'FB', 'HB'): return 'RB'
    if p in ('DE', 'DT', 'NT', 'DL'): return 'DL'
    if p in ('LB', 'OLB', 'ILB', 'MLB'): return 'LB'
    if p in ('CB', 'DB'): return 'CB'
    if p in ('S', 'FS', 'SS', 'SAF'): return 'S'
    return None

def per_game(pos, row):
    v = production_row(pos, row)
    if v is None: return None
    gms = fnum(row.get('games'))
    if gms < 1: return None
    return v if pos == 'P' else v / gms

# percentil de produção por jogo dentro da posição, temporada a temporada (mínimo de 4 jogos)
MINJ = 4
season_rows = {y: {r['player_id']: r for r in rows} for y, rows in stats_by_year.items()}
season_pct = {}   # (ano, gsis, pos) -> percentil
for y, rows in stats_by_year.items():
    pools = defaultdict(list)
    for r in rows:
        sp = stats_pos(r.get('position'))
        if sp and fnum(r.get('games')) >= MINJ:
            v = per_game(sp, r)
            if v is not None: pools[sp].append(v)
    for vals in pools.values(): vals.sort()
    season_pct[y] = pools

def pct_in(vals, v):
    if not vals or v is None: return None
    lo = sum(1 for x in vals if x < v)
    return lo / max(1, len(vals) - 1)

def season_prod_pct(y, pos, gsis):
    r = season_rows[y].get(gsis)
    if not r or fnum(r.get('games')) < MINJ: return None, 0
    return pct_in(season_pct[y].get(pos, []), per_game(pos, r)), fnum(r.get('games'))

def career_production(pos, gsis):
    """Carreira inteira com peso maior no recente: cada temporada vale 0,6× a seguinte e
    conta menos quando foi curta; o pico (3 melhores temporadas) amortece um ano ruim."""
    num = den = 0.0
    picos = []
    for y in range(FIRST, YEAR + 1):
        pc, gms = season_prod_pct(y, pos, gsis)
        if pc is None: continue
        w = 0.6 ** (YEAR - y)
        conf = min(1.0, gms / (10 if y == YEAR else 12))
        num += w * conf * pc; den += w * conf
        if gms >= 8: picos.append(pc)
    if den == 0: return None
    recent = num / den
    pico = sum(sorted(picos, reverse=True)[:3]) / min(3, len(picos)) if picos else recent
    return 0.7 * recent + 0.3 * pico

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

# participação por temporada (2012+), para estimar a nota de temporadas passadas
share_by_year = {y: snap_share(rows) for y, rows in snaps_by_year.items()}
share_pools = {}
def share_pct(y, pos, pfr):
    v = share_by_year.get(y, {}).get(pfr)
    if v is None: return None
    key = (y, pos)
    if key not in share_pools:
        share_pools[key] = sorted(share_by_year[y].values())
    return pct_in(share_pools[key], v)

def full_history(pos, gsis, pfr):
    """Todas as temporadas da carreira até a anterior ao jogo: [ano, time, pct_estimado, jogos, s1, s2, s3]."""
    out = []
    for y in range(FIRST, YEAR):
        r = season_rows[y].get(gsis)
        if not r or not fnum(r.get('games')): continue
        g = lambda k: fnum(r.get('def_tackles_solo')) + fnum(r.get('def_tackle_assists')) if k == 'TACKLES' else fnum(r.get(k))
        team = TEAM_FIX.get(r.get('recent_team'), r.get('recent_team')) or ''
        pc, _ = season_prod_pct(y, pos, gsis)
        sh = share_pct(y, pos, pfr)
        est = pc if sh is None else sh if pc is None else 0.8 * pc + 0.2 * sh
        out.append([y, team.lower(), est, int(g('games'))] + [int(round(g(k))) for k in STAT_COLS[pos]])
    return out

# estatísticas de carreira no formato do jogo (mesma ordem de CAREER_KEYS em realRosters.ts)
CAREER_KEYS = [
    ('jogos', 'games'), ('cmp', 'completions'), ('att', 'attempts'), ('py', 'passing_yards'), ('ptd', 'passing_tds'), ('int', 'passing_interceptions'),
    ('car', 'carries'), ('ry', 'rushing_yards'), ('rtd', 'rushing_tds'), ('rec', 'receptions'), ('recYds', 'receiving_yards'), ('recTD', 'receiving_tds'),
    ('tackles', 'TACKLES'), ('sacks', 'def_sacks'), ('intDef', 'def_interceptions'), ('ff', 'def_fumbles_forced'), ('fumbleRec', 'fumble_recovery_opp'),
    ('passesDefended', 'def_pass_defended'), ('safeties', 'def_safeties'), ('fgM', 'fg_made'), ('fgT', 'fg_att'),
    ('extraPointsMade', 'pat_made'), ('extraPointsAttempted', 'pat_att'), ('punts', 'pt_att'), ('puntYds', 'pt_yards'),
    ('puntReturns', 'punt_returns'), ('puntReturnYds', 'punt_return_yards'), ('kickReturns', 'kickoff_returns'), ('kickReturnYds', 'kickoff_return_yards'),
]
MARCOS = {'passe': ('passing_yards', 40000), 'tdpasse': ('passing_tds', 300), 'corrida': ('rushing_yards', 10000),
          'recepcao': ('receiving_yards', 10000), 'sacks': ('def_sacks', 100), 'int': ('def_interceptions', 50)}

def career(gsis):
    """Totais da carreira (até a temporada anterior) e o ano em que cada marco foi alcançado."""
    tot = [0.0] * len(CAREER_KEYS)
    acum = defaultdict(float); marcos = []
    for y in range(FIRST, YEAR):
        r = season_rows[y].get(gsis)
        if not r: continue
        for i, (_, k) in enumerate(CAREER_KEYS):
            tot[i] += fnum(r.get('def_tackles_solo')) + fnum(r.get('def_tackle_assists')) if k == 'TACKLES' else fnum(r.get(k))
        for mid, (k, v) in MARCOS.items():
            antes = acum[k]; acum[k] += fnum(r.get(k))
            if antes < v <= acum[k]: marcos.append([y, mid])
    if not any(tot): return None, []
    return [int(round(x)) for x in tot], marcos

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
        prod=career_production(pos, r['gsis_id']),
        h=season_line(pos, r['gsis_id']),
        hist=full_history(pos, r['gsis_id'], r['pfr_id']),
        car=career(r['gsis_id']),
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
    if p['status'] == 'RES' or p['now'] < 0.5 * p['prev']: p['now'] = max(p['now'], 0.9 * p['prev'])

for p in players:
    prod = pct_of(by_pos[p['pos']], p['prod'])
    c = p['contract']
    market = pct_of(pay[p['pos']], c['cap_pct']) if c and not c['rookie_deal'] else None
    if c and c.get('peak'):  # um contrato de elite no passado também conta, com desconto
        hist = 0.85 * pct_of(pay[p['pos']], c['peak'])
        market = hist if market is None else max(market, hist)
    draft = (1 - math.log(p['pick']) / math.log(262)) if p['pick'] else 0.0
    young = max(0.0, 1 - p['exp'] / 5)  # o draft pesa mais nos primeiros anos
    # idade pesa menos quando a produção recente segue alta (o recente já capta a queda)
    age_pen = max(0, p['idade'] - 32) * 0.03 * (1 - 0.5 * (p['prod'] or 0))
    if p['pos'] in ('K', 'P'):
        score = 0.6 * prod + 0.28 * min(1, p['now'] * 1.5 + p['prev'] + 0.5 * p['prev2']) + 0.12 * min(1, p['exp'] / 8)
    elif p['pos'] == 'OL':
        # linha ofensiva não tem estatística própria: participação em campo e carreira
        score = (0.42 * min(1, p['now']) + 0.24 * min(1, p['prev']) + 0.12 * min(1, p['prev2'])
                 + 0.12 * draft * (0.4 + 0.6 * young) + 0.10 * min(1, p['exp'] / 6))
        if market is not None: score = 0.72 * score + 0.28 * market
    else:
        # produção da carreira inteira (recente pesa mais) + participação nas três últimas temporadas
        score = (0.30 * min(1, p['now']) + 0.13 * min(1, p['prev']) + 0.06 * min(1, p['prev2']) + 0.35 * prod
                 + 0.10 * draft * (0.4 + 0.6 * young) + 0.06 * min(1, p['exp'] / 6))
        if market is not None:  # quem o mercado paga caro tende a ser bom
            score = 0.75 * score + 0.25 * market
    p['score'] = score - age_pen

for p in players:
    if p['nome'] in os.environ.get('DEBUG_NOMES', '').split(','):
        print('DEBUG', p['nome'], p['pos'], p['status'], 'snaps', round(p['now'], 2), round(p['prev'], 2), round(p['prev2'], 2),
              'prod', p['prod'] and round(p['prod'], 2), 'pick', p['pick'], 'exp', p['exp'], 'score', round(p['score'], 3), 'contrato', p['contract'] and round(p['contract']['cap_pct'], 3))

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

# ---------- técnicos principais reais (calendário do nflverse: técnico de cada jogo) ----------
def build_coaches():
    dst_g = os.path.join(CACHE, 'games.csv')
    if not os.path.exists(dst_g):
        urllib.request.urlretrieve(f'{BASE}/schedules/games.csv', dst_g)
    games = list(csv.DictReader(open(dst_g, encoding='utf-8')))
    atual, rec = {}, defaultdict(lambda: {'v': 0, 'd': 0, 'e': 0, 'temps': set(), 'pv': 0})
    for g in sorted(games, key=lambda g: (int(g['season']), int(g['week']))):
        for lado, outro in (('home', 'away'), ('away', 'home')):
            nome = g[f'{lado}_coach']; team = TEAM_FIX.get(g[f'{lado}_team'], g[f'{lado}_team'])
            if not nome: continue
            if int(g['season']) == YEAR: atual[team] = nome
            # a temporada YEAR é a que o jogo simula: o retrospecto real vai até a anterior
            if g['result'] in ('', None) or int(g['season']) >= YEAR: continue
            a, b = fnum(g[f'{lado}_score']), fnum(g[f'{outro}_score'])
            r = rec[nome]; r['temps'].add(int(g['season']))
            if a > b: r['v'] += 1; r['pv'] += g['game_type'] != 'REG'
            elif a < b: r['d'] += 1
            else: r['e'] += 1
    # [nome, temporadas como técnico principal (antes de YEAR), vitórias, derrotas, empates, vitórias em playoffs]
    return {t: [n, len(rec[n]['temps']), rec[n]['v'], rec[n]['d'], rec[n]['e'], rec[n]['pv']] for t, n in sorted(atual.items())}

coaches = build_coaches()

KEYS = ['nome', 'pos', 'idade', 'exp', 'pick', 'college', 'jersey', 'ovr']
def hist_out(p):
    # nota estimada de cada temporada passada: percentil (produção e participação) na tabela da posição,
    # sem passar da nota atual + 6 para jovens (ninguém era melhor quando novato)
    out = []
    for y, team, est, *rest in p['hist']:
        ovr = to_ovr(QUANT[p['pos']], est) if est is not None else p['ovr']
        anos_antes = YEAR - y
        if p['idade'] - anos_antes <= 26: ovr = min(ovr, p['ovr'] + 6)
        out.append([y, team, ovr] + rest)
    return out
def pack(p, status):
    car, marcos = p['car']
    return [p[k] for k in KEYS] + contract_fields(p) + [status, p.get('h'), hist_out(p), car, marcos]
# QBs que se aposentaram antes desta temporada: podem ser chamados de volta no jogo (nota definida à mão)
APOSENTADOS = [('Russell Wilson', 'WilsRu00', '1988-11-29', 2012, 75, 'Wisconsin', 3, 72),
               ('Philip Rivers', 'RivePh00', '1981-12-08', 2004, 4, 'NC State', 17, 68),
               ('Teddy Bridgewater', 'BridTe00', '1992-11-10', 2014, 32, 'Louisville', 5, 65)]
retired = []
for nome, pfr, nasc, estreia, pick, college, jersey, ovr in APOSENTADOS:
    gsis = next(i for y in range(YEAR - 1, FIRST, -1) for i, r in season_rows[y].items() if r.get('player_display_name') == nome and r.get('position') == 'QB')
    q = dict(nome=nome, pos='QB', idade=age_of(nasc), exp=YEAR - estreia, pick=pick, college=college, jersey=jersey, ovr=ovr, contract=None,
             h=season_line('QB', gsis), hist=full_history('QB', gsis, pfr), car=career(gsis))
    linha = pack(q, 'FA')
    for h in linha[13]:  # poucos jogos não dizem o nível do ano
        if h[3] < 6: h[2] = min(h[2], ovr + 2)
    retired.append(linha)
json.dump(retired, open(os.path.join(ROOT, 'src', 'game', 'aposentadosReais.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
out = {
    'season': YEAR,
    'source': 'nflverse-data (rosters, snap_counts, stats_player)',
    'fields': KEYS + ['capPct', 'anosRestantes', 'garantidoPorAno', 'status', 'temporadaAnterior', 'historico', 'carreira', 'marcos'],
    'careerKeys': [k for k, _ in CAREER_KEYS],
    'teams': {t: [pack(p, 'A') for p in g['ACT']] + [pack(p, 'PS') for p in g['DEV']] for t, g in sorted(teams.items())},
    'freeAgents': [pack(p, 'FA') for p in fa],
    'coaches': coaches,
}
dst = os.path.join(ROOT, 'src', 'game', 'realRosters.json')
json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'{dst}: {len(out["teams"])} times, {sum(len(v) for v in out["teams"].values())} jogadores, {len(fa)} free agents')
