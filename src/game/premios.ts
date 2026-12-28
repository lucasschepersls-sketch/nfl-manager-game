/**
 * NFL Honors: prêmios individuais, All-Pro e líderes estatísticos da temporada regular.
 * Calculados no fim da semana 18 (antes dos playoffs, como na NFL) e anunciados na
 * semana do Super Bowl. Cada conquista vira um patch no cartão do jogador.
 */
import { ehPressao } from './papel';
import { anotarMoral } from './termometro';
import type { GameState, Player, PlayerStats, Pos } from './types';
import { computeStandings } from './tiebreakers';
import { addEvento } from './eventos';
import { notify } from './messaging';
import { pushNews, teamById } from './season';
import { clamp } from './rng';
import { votarHomemDoAno } from './homemDoAno';
import { carreiraAteAgora } from './seasonStats';

export type PremioId = 'mvp' | 'opoy' | 'dpoy' | 'oroy' | 'droy' | 'cpoy' | 'coy' | 'moy';
export type LiderId = 'py' | 'ptd' | 'ry' | 'rtd' | 'rec' | 'recYds' | 'recTD' | 'sacks' | 'intDef' | 'tackles';
export type MarcoId = 'passe' | 'tdpasse' | 'corrida' | 'recepcao' | 'sacks' | 'int';
export type PatchId = PremioId | 'allpro1' | 'allpro2' | 'probowl' | 'campeao' | 'gracas' | `lider_${LiderId}` | `marco_${MarcoId}`;

/** Marcos de carreira (totais históricos que a NFL celebra). */
export const MARCOS: Record<MarcoId, { k: keyof PlayerStats; v: number; nome: string; curto: string }> = {
  passe: { k: 'py', v: 40000, nome: '40.000 jardas de passe na carreira', curto: '40K PASSE' },
  tdpasse: { k: 'ptd', v: 300, nome: '300 TDs de passe na carreira', curto: '300 TD' },
  corrida: { k: 'ry', v: 10000, nome: '10.000 jardas corridas na carreira', curto: '10K CORRIDA' },
  recepcao: { k: 'recYds', v: 10000, nome: '10.000 jardas recebidas na carreira', curto: '10K RECEP.' },
  sacks: { k: 'sacks', v: 100, nome: '100 sacks na carreira', curto: '100 SACKS' },
  int: { k: 'intDef', v: 50, nome: '50 interceptações na carreira', curto: '50 INT' },
};

export interface Finalista { playerId: string; nome: string; pos: Pos; teamId: string; linha: string; pontos: number }
export interface PremioTemporada {
  id: PremioId;
  vencedor: Finalista | null;
  /** técnico do ano: nome do técnico e time (vencedor fica nulo) */
  tecnico?: { nome: string; teamId: string; linha: string; usuario: boolean };
  finalistas: Finalista[];
}
export interface LiderTemporada { id: LiderId; playerId: string; nome: string; pos: Pos; teamId: string; valor: number }
export interface AllProVaga { pos: Pos; time: 1 | 2; playerId: string; nome: string; teamId: string }
export interface PremiosTemporada {
  temporada: number;
  anunciado: boolean;
  premios: PremioTemporada[];
  lideres: LiderTemporada[];
  allPro: AllProVaga[];
}

export const PREMIO_INFO: Record<PremioId, { nome: string; sigla: string; desc: string }> = {
  mvp: { nome: 'Jogador Mais Valioso', sigla: 'MVP', desc: 'Melhor jogador da temporada regular' },
  opoy: { nome: 'Jogador Ofensivo do Ano', sigla: 'OPOY', desc: 'Melhor jogador de ataque' },
  dpoy: { nome: 'Jogador Defensivo do Ano', sigla: 'DPOY', desc: 'Melhor jogador de defesa' },
  oroy: { nome: 'Calouro Ofensivo do Ano', sigla: 'OROY', desc: 'Melhor novato de ataque' },
  droy: { nome: 'Calouro Defensivo do Ano', sigla: 'DROY', desc: 'Melhor novato de defesa' },
  cpoy: { nome: 'Retorno do Ano', sigla: 'CPOY', desc: 'Volta por cima depois de lesão ou temporada ruim' },
  coy: { nome: 'Técnico do Ano', sigla: 'COY', desc: 'Maior salto do time em relação ao ano anterior' },
  moy: { nome: 'Homem do Ano (Walter Payton)', sigla: 'MOY', desc: 'Trabalho social e exemplo dentro e fora de campo' },
};

export const LIDER_INFO: Record<LiderId, { nome: string; curto: string; un: string }> = {
  py: { nome: 'Jardas de passe', curto: 'Passe', un: 'jds' },
  ptd: { nome: 'TDs de passe', curto: 'TD passe', un: 'TD' },
  ry: { nome: 'Jardas corridas', curto: 'Corrida', un: 'jds' },
  rtd: { nome: 'TDs corridos', curto: 'TD corrida', un: 'TD' },
  rec: { nome: 'Recepções', curto: 'Recepções', un: 'rec' },
  recYds: { nome: 'Jardas recebidas', curto: 'Recepção', un: 'jds' },
  recTD: { nome: 'TDs recebidos', curto: 'TD recepção', un: 'TD' },
  sacks: { nome: 'Sacks', curto: 'Sacks', un: 'sacks' },
  intDef: { nome: 'Interceptações', curto: 'INT', un: 'INT' },
  tackles: { nome: 'Tackles', curto: 'Tackles', un: 'tkl' },
};
export const LIDERES: LiderId[] = ['py', 'ptd', 'ry', 'rtd', 'rec', 'recYds', 'recTD', 'sacks', 'intDef', 'tackles'];

/** Vagas do All-Pro (1º e 2º times), como a AP: 3 WR, 5 OL, 4 DL, 3 LB, 2 CB, 2 S. */
const VAGAS: Record<Pos, number> = { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 2, S: 2, K: 1, P: 1 };
const ATAQUE: Pos[] = ['QB', 'RB', 'WR', 'TE'];
const DEFESA: Pos[] = ['DL', 'LB', 'CB', 'S'];

/* ---------- pontuação ---------- */

export function pontosAtaque(st: PlayerStats): number {
  return st.py / 25 + st.ptd * 4 - st.int * 2 + st.ry / 10 + st.rtd * 6 + st.recYds / 10 + st.recTD * 6 + st.rec * 0.5;
}
export function pontosDefesa(st: PlayerStats): number {
  return st.sacks * 4 + st.intDef * 5 + st.ff * 3 + st.fumbleRec * 2 + st.passesDefended * 1.2 + st.tackles * 0.35 + st.safeties * 4 + (st.defTD ?? 0) * 6;
}

/** O LB interno soma muito em tackles e cobertura: para prêmio, conta um pouco menos que os sacks de quem pressiona. */
const interno = (p: Player) => p.pos === 'LB' && !ehPressao(p);
const brutoDef = (p: Player): number => (pontosDefesa(p.stats) - p.stats.tackles * 0.2) * (interno(p) ? 1.1 : 1);
/** Peso do prêmio por posição: DL vive de sacks e DB de cobertura, então cada um é medido pelo que se espera dele. */
const PESO_DEF: Partial<Record<Pos, number>> = { DL: 1.08, LB: 1.12, CB: 1.24, S: 1.31 };
const pontosPremioDef = (p: Player): number => brutoDef(p) * (PESO_DEF[p.pos] ?? 1);

/** Quantos líderes de cada posição formam a régua do prêmio de Ofensivo do Ano e do Retorno do Ano. */
const ELITE: Partial<Record<Pos, number>> = { QB: 8, RB: 8, WR: 12, TE: 6, DL: 12, LB: 10, CB: 8, S: 8 };
/** Ajustes finos: RB e WR dividem o Ofensivo do Ano perto de meio a meio, com QB e TE atrás; no Retorno, QB leva perto de metade, como na NFL. */
const PESO_OPOY: Partial<Record<Pos, number>> = { QB: 0.98, RB: 1.09, WR: 0.99, TE: 0.85 };
const PESO_RETORNO: Partial<Record<Pos, number>> = { QB: 1.04, RB: 1.1, WR: 1.1, LB: 0.94, CB: 0.92, S: 0.88 };

/** Calouros do ano: poucos candidatos, então o peso por posição segue quem costuma vencer (QB, RB e WR dividem; pass rusher leva boa parte da defesa). */
const PESO_CALOURO: Partial<Record<Pos, number>> = { QB: 0.84, RB: 0.85, WR: 1.14, TE: 1.2, DL: 1.2, LB: 1.16, CB: 1.25, S: 1.26 };
const notaCalouro = (p: Player): number => (ATAQUE.includes(p.pos) ? pontosAtaque(p.stats) : brutoDef(p)) * (PESO_CALOURO[p.pos] ?? 1);

export function linhaStats(p: Player): string {
  const st = p.stats;
  const n = (v: number) => v.toLocaleString('pt-BR');
  if (p.pos === 'QB') return `${n(st.py)} jds, ${st.ptd} TD, ${st.int} INT`;
  if (p.pos === 'RB') return `${n(st.ry)} jds corridas, ${st.rtd + st.recTD} TD`;
  if (p.pos === 'WR' || p.pos === 'TE') return `${st.rec} rec, ${n(st.recYds)} jds, ${st.recTD} TD`;
  if (p.pos === 'K') return `${st.fgM}/${st.fgT} FG`;
  if (p.pos === 'P') return `${st.punts} punts, média ${st.punts ? (st.puntYds / st.punts).toFixed(1) : '0'}`;
  if (p.pos === 'OL') return `${st.jogos} jogos, OVR ${p.ovr}`;
  return `${st.tackles} tkl, ${st.sacks} sacks, ${st.intDef} INT`;
}

const fin = (p: Player, pontos: number): Finalista => ({ playerId: p.id, nome: p.nome, pos: p.pos, teamId: p.teamId!, linha: linhaStats(p), pontos: Math.round(pontos * 10) / 10 });

/** Nota para o All-Pro: OVR + produção relativa (OL, K e P pesam mais o OVR). */
function notaAllPro(p: Player): number {
  const st = p.stats;
  if (ATAQUE.includes(p.pos)) return p.ovr + pontosAtaque(st) / (p.pos === 'QB' ? 12 : 7);
  if (DEFESA.includes(p.pos)) return p.ovr + pontosDefesa(st) * (interno(p) ? 0.85 : 1) / 3;
  if (p.pos === 'K') return p.ovr + (st.fgT ? (st.fgM / st.fgT) * 20 : 0) + st.fgM * 0.3;
  if (p.pos === 'P') return p.ovr + (st.punts ? st.puntYds / st.punts - 40 : 0);
  return p.ovr + st.jogos * 0.4;
}

/* ---------- cálculo ---------- */

const notaMvp = (st: Player['stats'], wp: number, pos: Pos) => pontosAtaque(st) * (0.55 + wp) * (pos === 'QB' ? 1.12 : pos === 'RB' ? 0.95 : 0.82);   // WR e TE nunca foram MVP na NFL: a temporada histórica deles rende o OPOY

export type CorridaId = 'mvp' | 'dpoy' | 'oroy' | 'droy';
/** Corrida a um prêmio: ranking completo com a mesma fórmula da votação final. */
export function corrida(s: GameState, id: CorridaId, minJogos: number): Finalista[] {
  const tab = computeStandings(s);
  const wp = (p: Player) => tab.get(p.teamId!)?.winPct ?? 0.5;
  const ataque = id === 'mvp' || id === 'oroy';
  const nota = (p: Player) => id === 'mvp' ? notaMvp(p.stats, wp(p), p.pos)
    : id === 'dpoy' ? pontosPremioDef(p) * (0.85 + wp(p) * 0.3)
    : notaCalouro(p);
  return s.players
    .filter(p => p.teamId && p.stats.jogos >= minJogos && (ataque ? ATAQUE : DEFESA).includes(p.pos) && (id === 'oroy' || id === 'droy' ? p.rookie : true))
    .map(p => ({ p, v: nota(p) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).map(x => fin(x.p, x.v));
}
export const corridaMvp = (s: GameState, minJogos: number) => corrida(s, 'mvp', minJogos);

export function calcularPremios(s: GameState, minJogos = 10): PremiosTemporada {
  const tab = computeStandings(s);
  const min = minJogos;
  const ativos = s.players.filter(p => p.teamId && p.stats.jogos >= min);
  const winPct = (p: Player) => tab.get(p.teamId!)?.winPct ?? 0.5;
  const top = (lista: Player[], nota: (p: Player) => number, n = 5) =>
    lista.map(p => ({ p, v: nota(p) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, n).map(x => fin(x.p, x.v));
  const atq = ativos.filter(p => ATAQUE.includes(p.pos));
  const def = ativos.filter(p => DEFESA.includes(p.pos));

  // MVP: produção × campanha, com o peso histórico do QB (quase todo MVP da NFL é QB)
  const mvp = top(atq, p => notaMvp(p.stats, winPct(p), p.pos));
  // OPOY e Retorno: cada um contra os melhores da própria posição (100 = nível dos líderes), para nenhuma posição sair na frente só pela conta
  const bruto = (p: Player) => ATAQUE.includes(p.pos) ? pontosAtaque(p.stats) : brutoDef(p);
  const nivel = new Map((Object.keys(ELITE) as Pos[]).map(k => { const l = ativos.filter(p => p.pos === k).map(bruto).sort((a, b) => b - a).slice(0, ELITE[k]!); return [k, l.length ? l.reduce((a, v) => a + v, 0) / l.length : 0]; }));
  const relativo = (p: Player, peso: Partial<Record<Pos, number>>) => { const n = nivel.get(p.pos) ?? 0; return n > 0 ? bruto(p) / n * 100 * (peso[p.pos] ?? 1) : 0; };
  // o MVP fica fora do OPOY: na NFL de hoje os votos se dividem e o prêmio vai para outro jogador
  const opoy = top(atq.filter(p => p.id !== mvp[0]?.playerId), p => relativo(p, PESO_OPOY));
  const dpoy = top(def, p => pontosPremioDef(p) * (0.85 + winPct(p) * 0.3));
  const oroy = top(atq.filter(p => p.rookie), notaCalouro);
  const droy = top(def.filter(p => p.rookie), notaCalouro);
  // Retorno do ano: temporada anterior curta ou fraca, agora em alto nível
  const cpoy = top(ativos.filter(p => {
    const ant = p.hist?.[p.hist.length - 1];
    return !p.rookie && p.id !== mvp[0]?.playerId && !!ant && ant[0] === s.settings.temporada - 1 && ant[3] <= 8 && p.stats.jogos >= Math.round(min * 1.3) && p.ovr >= 76;
  }), p => { const v = relativo(p, PESO_RETORNO); return v && v + (8 - p.hist![p.hist!.length - 1][3]) * 2; });

  // Técnico do ano: só com campanha positiva; salto em relação à campanha anterior + campanha atual
  const coyRank = s.teams.map(t => {
    const r = tab.get(t.id); const antes = t.histCampanha?.[0] ?? 0.5;
    return { t, r, v: ((r?.winPct ?? 0.5) - antes) * 100 + (r?.winPct ?? 0.5) * 40 };
  }).sort((a, b) => Number((b.r?.winPct ?? 0) > 0.5) - Number((a.r?.winPct ?? 0) > 0.5) || b.v - a.v);
  const hcDe = (id: string) => s.staff.find(x => x.teamId === id && x.funcao === 'Técnico Principal')?.nome ?? 'Técnico';
  const coyT = coyRank[0];

  const premio = (id: PremioId, lista: Finalista[]): PremioTemporada => ({ id, vencedor: lista[0] ?? null, finalistas: lista });
  const premios: PremioTemporada[] = [
    premio('mvp', mvp), premio('opoy', opoy), premio('dpoy', dpoy), premio('oroy', oroy), premio('droy', droy), premio('cpoy', cpoy),
    {
      id: 'coy', vencedor: null, finalistas: [],
      tecnico: coyT ? { nome: hcDe(coyT.t.id), teamId: coyT.t.id, usuario: coyT.t.id === s.userTeam, linha: `${coyT.r?.wins ?? 0}-${coyT.r?.losses ?? 0}${coyT.r?.ties ? `-${coyT.r.ties}` : ''} (antes: ${Math.round((coyT.t.histCampanha?.[0] ?? 0.5) * 17)} vitórias)` } : undefined,
    },
  ];

  // líderes (mínimo de jogos não se aplica: total acumulado, como no ranking oficial)
  const comTime = s.players.filter(p => p.teamId);
  const lideres: LiderTemporada[] = [];
  for (const id of LIDERES) {
    const p = [...comTime].sort((a, b) => b.stats[id] - a.stats[id])[0];
    if (p && p.stats[id] > 0) lideres.push({ id, playerId: p.id, nome: p.nome, pos: p.pos, teamId: p.teamId!, valor: Math.round(p.stats[id] * 10) / 10 });
  }

  // All-Pro: 1º e 2º times por posição
  const allPro: AllProVaga[] = [];
  for (const pos of Object.keys(VAGAS) as Pos[]) {
    const lista = s.players.filter(p => p.teamId && p.pos === pos && p.stats.jogos >= min).sort((a, b) => notaAllPro(b) - notaAllPro(a));
    lista.slice(0, VAGAS[pos] * 2).forEach((p, i) => allPro.push({ pos, time: i < VAGAS[pos] ? 1 : 2, playerId: p.id, nome: p.nome, teamId: p.teamId! }));
  }
  return { temporada: s.settings.temporada, anunciado: false, premios, lideres, allPro };
}

/* ---------- patches ---------- */

export interface PatchInfo { label: string; titulo: string; cor: string; tipo: 'premio' | 'allpro' | 'lider' | 'honra' }
export function patchInfo(id: PatchId): PatchInfo {
  if (id === 'campeao') return { label: 'SUPER BOWL', titulo: 'Campeão do Super Bowl (anel)', cor: '#7a5a12', tipo: 'honra' };
  if (id === 'gracas') return { label: 'AÇÃO DE GRAÇAS', titulo: 'MVP do jogo de Ação de Graças (troféu Madden)', cor: '#a8561c', tipo: 'honra' };
  if (id === 'probowl') return { label: 'PRO BOWL', titulo: 'Pro Bowl', cor: '#1d4f91', tipo: 'honra' };
  if (id === 'allpro1') return { label: 'ALL-PRO', titulo: 'All-Pro · 1º time', cor: '#c8a028', tipo: 'allpro' };
  if (id === 'allpro2') return { label: 'ALL-PRO 2', titulo: 'All-Pro · 2º time', cor: '#8c97a8', tipo: 'allpro' };
  if (id.startsWith('marco_')) {
    const m = MARCOS[id.slice(6) as MarcoId];
    return { label: m.curto, titulo: `Marco: ${m.nome}`, cor: '#5b4636', tipo: 'honra' };
  }
  if (id.startsWith('lider_')) {
    const l = LIDER_INFO[id.slice(6) as LiderId];
    return { label: l.curto.toUpperCase(), titulo: `Líder da NFL em ${l.nome.toLowerCase().replace('tds', 'TDs')}`, cor: '#2f7d5b', tipo: 'lider' };
  }
  const cores: Record<PremioId, string> = { mvp: '#c8a028', opoy: '#2563c9', dpoy: '#b3263a', oroy: '#3a8fb7', droy: '#c2552b', cpoy: '#6c4fb3', coy: '#444', moy: '#1f7a6d' };
  const p = PREMIO_INFO[id as PremioId];
  return { label: p.sigla, titulo: p.nome, cor: cores[id as PremioId], tipo: 'premio' };
}

/** Ordem de exibição: prêmios, All-Pro, líderes. */
export function ordemPatch(id: PatchId): number {
  const prem: PatchId[] = ['campeao', 'mvp', 'opoy', 'dpoy', 'oroy', 'droy', 'cpoy', 'moy'];
  if (prem.includes(id)) return prem.indexOf(id);
  if (id === 'allpro1') return 10;
  if (id === 'allpro2') return 11;
  if (id === 'probowl') return 12;
  if (id === 'gracas') return 13;
  if (id.startsWith('marco_')) return 15;
  return 20;
}

/** Todas as conquistas do jogador: prêmios guardados + Pro Bowls e títulos lidos da trajetória. */
export function patchesDe(p: Pick<Player, 'patches' | 'eventos'>): { ano: number; id: PatchId }[] {
  const out = [...(p.patches ?? [])];
  for (const e of p.eventos ?? []) {
    if (e.txt === 'Selecionado ao Pro Bowl') out.push({ ano: e.ano, id: 'probowl' });
    else if (e.txt.startsWith('Campeão do Super Bowl')) out.push({ ano: e.ano, id: 'campeao' });
  }
  return out;
}

/** Conquistas agrupadas por tipo, na ordem de exibição. */
export function patchesAgrupados(p: Pick<Player, 'patches' | 'eventos'>): [PatchId, number[]][] {
  const g = new Map<PatchId, number[]>();
  for (const x of patchesDe(p)) g.set(x.id, [...(g.get(x.id) ?? []), x.ano]);
  return [...g.entries()].map(([k, v]) => [k, v.sort((a, b) => a - b)] as [PatchId, number[]])
    .sort((a, b) => ordemPatch(a[0]) - ordemPatch(b[0]) || b[1].length - a[1].length);
}

/** Prêmio recente (última temporada ou a anterior) valoriza o jogador no mercado. */
export function bonusPremio(p: Pick<Player, 'patches' | 'hist'> & { pos?: Pos }): { mult: number; motivo: string } | null {
  if (!p.patches?.length) return null;
  const ref = p.hist?.[p.hist.length - 1]?.[0] ?? Math.max(...p.patches.map(x => x.ano));
  const recentes = p.patches.filter(x => x.ano >= ref - 1);
  const tabela: [PatchId, number, string][] = [['mvp', 1.12, 'MVP'], ['opoy', 1.08, 'Jogador Ofensivo do Ano'], ['dpoy', 1.08, 'Jogador Defensivo do Ano'], ['allpro1', 1.05, 'All-Pro 1º time'], ['allpro2', 1.02, 'All-Pro 2º time']];
  for (const [id, mult, motivo] of tabela) {
    const x = recentes.find(r => r.id === id);
    // o QB já está no topo do mercado e é quem mais ganha MVP: o prêmio pesa um quarto
    if (x) return { mult: p.pos === 'QB' ? 1 + (mult - 1) / 4 : mult, motivo: `${motivo} ${x.ano}` };
  }
  return null;
}

function darPatch(s: GameState, playerId: string, id: PatchId) {
  const p = s.players.find(x => x.id === playerId);
  if (!p) return;
  (p.patches ??= []).push({ ano: s.settings.temporada, id });
  registrarGaleria(s, p, id);
}

/* ---------- galeria da franquia ---------- */

/** [ano, patch, playerId, nome, pos, time] — guarda a conquista com o time da época, mesmo depois que o jogador sai ou se aposenta. */
export type ItemGaleria = [number, PatchId, string, string, Pos, string];
export function registrarGaleria(s: GameState, p: Player, id: PatchId) {
  if (!p.teamId) return;
  (s.galeria ??= []).push([s.settings.temporada, id, p.id, p.nome, p.pos, p.teamId]);
}

/** Conquistas de jogadores enquanto vestiam a camisa do time (inclui saves antigos, lendo a trajetória). */
export function galeriaDoTime(s: GameState, teamId: string): ItemGaleria[] {
  const out = (s.galeria ?? []).filter(x => x[5] === teamId);
  const visto = new Set(out.map(x => `${x[0]}|${x[1]}|${x[2]}`));
  for (const p of [...s.players, ...s.faPool]) {
    for (const x of patchesDe(p)) {
      const timeAno = p.hist?.find(h => h[0] === x.ano)?.[1] ?? (x.ano === s.settings.temporada ? p.teamId : null);
      const k = `${x.ano}|${x.id}|${p.id}`;
      if (timeAno === teamId && !visto.has(k)) { visto.add(k); out.push([x.ano, x.id, p.id, p.nome, p.pos, teamId]); }
    }
  }
  return out.sort((a, b) => b[0] - a[0] || ordemPatch(a[1]) - ordemPatch(b[1]));
}

/** Marcos de carreira à vista: total (carreira + temporada atual) a até 15% do número redondo. */
export function marcosProximos(s: Pick<GameState, 'settings'>, p: Pick<Player, 'careerStats' | 'stats' | 'patches'>): { id: MarcoId; nome: string; falta: number; total: number; meta: number }[] {
  const out: { id: MarcoId; nome: string; falta: number; total: number; meta: number }[] = [];
  for (const [mid, m] of Object.entries(MARCOS) as [MarcoId, typeof MARCOS[MarcoId]][]) {
    if (p.patches?.some(x => x.id === `marco_${mid}`)) continue;
    const total = carreiraAteAgora(s, p)[m.k];
    const falta = m.v - total;
    if (falta > 0 && falta <= m.v * 0.15) out.push({ id: mid, nome: m.nome, falta: Math.ceil(falta), total, meta: m.v });
  }
  return out;
}

/** Fim de temporada (carreira já somada): entrega patches de marcos de carreira. */
export function checarMarcos(s: GameState, p: Player) {
  const c = p.careerStats; if (!c) return;
  for (const [mid, m] of Object.entries(MARCOS) as [MarcoId, typeof MARCOS[MarcoId]][]) {
    const id = `marco_${mid}` as PatchId;
    if (c[m.k] < m.v || p.patches?.some(x => x.id === id)) continue;
    (p.patches ??= []).push({ ano: s.settings.temporada, id });
    registrarGaleria(s, p, id);
    addEvento(p, s.settings.temporada, `Marco: ${m.nome}`);
    if (p.teamId) pushNews(s, 'MARCO', `${p.nome} (${p.pos}, ${teamById(s, p.teamId).sigla}) alcança ${m.nome}.`);
  }
}

/** Semana 18: calcula e guarda (ainda sem anunciar). */
export function registrarPremios(s: GameState) {
  s.premios ??= [];
  if (s.premios.some(x => x.temporada === s.settings.temporada)) return;
  const pr = calcularPremios(s), fin = votarHomemDoAno(s);
  pr.premios.push({ id: 'moy', vencedor: fin[0] ?? null, finalistas: fin });
  s.premios.push(pr);
}

/** Prêmios calculados antes da regra (save nos playoffs): se o MVP também estava com o OPOY, ele passa ao finalista seguinte. */
function separarOpoy(pr: PremiosTemporada) {
  const mvp = pr.premios.find(x => x.id === 'mvp')?.vencedor?.playerId, o = pr.premios.find(x => x.id === 'opoy');
  if (!mvp || !o) return;
  o.finalistas = o.finalistas.filter(f => f.playerId !== mvp); o.vencedor = o.finalistas[0] ?? null;
}

/** Semana do Super Bowl: NFL Honors. Entrega os patches e avisa. */
export function anunciarPremios(s: GameState) {
  const pr = s.premios?.find(x => x.temporada === s.settings.temporada);
  if (!pr || pr.anunciado) return;
  pr.anunciado = true;
  separarOpoy(pr);
  const ano = s.settings.temporada;
  for (const x of pr.premios) {
    if (!x.vencedor) continue;
    darPatch(s, x.vencedor.playerId, x.id);
    const p = s.players.find(y => y.id === x.vencedor!.playerId);
    if (p) { addEvento(p, ano, `${PREMIO_INFO[x.id].nome} (${PREMIO_INFO[x.id].sigla})`); p.moral = clamp(p.moral + 6, 15, 99); anotarMoral(s, p, 6, `ganhou o ${PREMIO_INFO[x.id].sigla}`); }
  }
  const moy = pr.premios.find(x => x.id === 'moy')?.vencedor;
  if (moy) { const t = teamById(s, moy.teamId); t.reputacao = Math.min(100, t.reputacao + 2); }
  for (const v of pr.allPro) {
    darPatch(s, v.playerId, v.time === 1 ? 'allpro1' : 'allpro2');
    const p = s.players.find(y => y.id === v.playerId);
    if (p) addEvento(p, ano, `All-Pro (${v.time}º time)`);
  }
  for (const l of pr.lideres) darPatch(s, l.playerId, `lider_${l.id}`);

  const sig = (id: string) => teamById(s, id).sigla;
  const mvp = pr.premios.find(x => x.id === 'mvp')?.vencedor;
  const coy = pr.premios.find(x => x.id === 'coy')?.tecnico;
  if (coy?.usuario) {
    // Técnico do Ano para você: a franquia ganha prestígio e a diretoria, paciência
    const t = teamById(s, s.userTeam);
    t.reputacao = Math.min(100, t.reputacao + 4);
    if (s.contratoTecnico) s.contratoTecnico.paciencia = Math.min(12, s.contratoTecnico.paciencia + 3);
    (s.tecnicoDoAno ??= []).push(ano);
  }
  pushNews(s, 'NFL HONORS', `${mvp ? `${mvp.nome} (${mvp.pos}, ${sig(mvp.teamId)}) é o MVP de ${ano}: ${mvp.linha}.` : 'Sem MVP nesta temporada.'}${coy ? ` Técnico do ano: ${coy.nome} (${sig(coy.teamId)}).` : ''}${moy ? ` Homem do Ano: ${moy.nome} (${sig(moy.teamId)}).` : ''}`);
  const meus = [
    ...pr.premios.filter(x => x.vencedor?.teamId === s.userTeam).map(x => `${PREMIO_INFO[x.id].sigla}: ${x.vencedor!.nome}`),
    ...(coy?.usuario ? ['Técnico do ano: você (+4 de reputação da franquia, +3 de paciência da diretoria)'] : []),
    ...pr.allPro.filter(v => v.teamId === s.userTeam).map(v => `All-Pro ${v.time}º time: ${v.nome} (${v.pos})`),
    ...pr.lideres.filter(l => l.teamId === s.userTeam).map(l => `Líder em ${LIDER_INFO[l.id].nome.toLowerCase()}: ${l.nome}`),
  ];
  notify(s, {
    category: 'pro_bowl', sender: 'NFL Honors', senderIcon: '🏆', priority: meus.length ? 'urgent' : 'normal',
    subject: meus.length ? `NFL Honors ${ano}: ${meus.length} conquista(s) do seu time` : `NFL Honors ${ano}`,
    body: [
      ...pr.premios.map(x => x.id === 'coy'
        ? `${PREMIO_INFO.coy.sigla}: ${x.tecnico ? `${x.tecnico.nome} (${sig(x.tecnico.teamId)})` : '—'}`
        : `${PREMIO_INFO[x.id].sigla}: ${x.vencedor ? `${x.vencedor.nome} (${x.vencedor.pos}, ${sig(x.vencedor.teamId)}) · ${x.vencedor.linha}` : '—'}`),
      ...(meus.length ? ['', 'Do seu time:', ...meus] : []),
    ].join('\n'),
    availableActions: [{ id: 'goto-premios', label: 'Ver premiação', kind: 'goto', screen: 'premios' }],
  });
}
