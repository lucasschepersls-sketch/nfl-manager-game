/**
 * Líderes de carreira da franquia: soma de todas as temporadas de cada jogador vestindo
 * a camisa do time (histórico real + temporadas simuladas). Quem se aposenta fica guardado
 * em s.lideresFranquia para não sumir da lista.
 */
import type { GameState, Player, PlayerStats, Pos } from './types';
import { POS_STATS } from './data';

export const CHAVES_LIDER: { k: keyof PlayerStats; label: string }[] = [
  { k: 'py', label: 'Jardas de passe' }, { k: 'ptd', label: 'TDs de passe' },
  { k: 'ry', label: 'Jardas corridas' }, { k: 'rtd', label: 'TDs corridos' },
  { k: 'rec', label: 'Recepções' }, { k: 'recYds', label: 'Jardas recebidas' }, { k: 'recTD', label: 'TDs recebidos' },
  { k: 'tackles', label: 'Tackles' }, { k: 'sacks', label: 'Sacks' }, { k: 'intDef', label: 'Interceptações' },
  { k: 'fgM', label: 'Field goals' },
];
/** [playerId, nome, pos, total, temporadas, de, até] */
export type LinhaLider = [string, string, Pos, number, number, number, number];

/** Totais de um jogador por time, a partir do histórico (e da temporada em andamento). */
function totaisPorTime(s: GameState, p: Player, comAtual: boolean) {
  const out = new Map<string, { tot: Partial<Record<keyof PlayerStats, number>>; anos: number[] }>();
  const idx = POS_STATS[p.pos];
  const add = (team: string, ano: number, get: (k: keyof PlayerStats) => number) => {
    const e = out.get(team) ?? { tot: {}, anos: [] };
    if (!e.anos.includes(ano)) e.anos.push(ano);
    for (const { k } of CHAVES_LIDER) {
      if (!idx.some(d => d.k === k)) continue;
      e.tot[k] = (e.tot[k] ?? 0) + get(k);
    }
    out.set(team, e);
  };
  for (const h of p.hist ?? []) add(h[1], h[0], k => Number(h[4 + idx.findIndex(d => d.k === k)] ?? 0));
  if (comAtual && p.teamId && p.stats.jogos > 0) add(p.teamId, s.settings.temporada, k => Number(p.stats[k] ?? 0));
  return out;
}

/** Guarda os totais de quem se aposenta (top 10 de cada estatística por time). */
export function registrarLideres(s: GameState, p: Player) {
  s.lideresFranquia ??= {};
  for (const [team, e] of totaisPorTime(s, p, false)) {
    if (!s.teams.some(t => t.id === team)) continue;
    const tb = (s.lideresFranquia[team] ??= {});
    for (const [k, v] of Object.entries(e.tot)) {
      if (!v) continue;
      const lista = (tb[k] ??= []).filter(l => l[0] !== p.id);
      lista.push([p.id, p.nome, p.pos, Math.round(v), e.anos.length, Math.min(...e.anos), Math.max(...e.anos)]);
      tb[k] = lista.sort((a, b) => b[3] - a[3]).slice(0, 10);
    }
  }
}

/** Ranking de carreira da franquia numa estatística: aposentados guardados + elenco atual da liga. */
export function lideresDaFranquia(s: GameState, teamId: string, k: keyof PlayerStats, n = 10): (LinhaLider & { ativo?: boolean })[] {
  const comAtual = s.settings.fase !== 'OFF';
  const linhas = new Map<string, LinhaLider>();
  for (const l of s.lideresFranquia?.[teamId]?.[k] ?? []) linhas.set(l[0], l);
  const ativos = new Set<string>();
  for (const p of s.players) {
    if (!POS_STATS[p.pos].some(d => d.k === k)) continue;
    const e = totaisPorTime(s, p, comAtual).get(teamId);
    const v = e?.tot[k];
    if (!e || !v) continue;
    linhas.set(p.id, [p.id, p.nome, p.pos, Math.round(v), e.anos.length, Math.min(...e.anos), Math.max(...e.anos)]);
    ativos.add(p.id);
  }
  return [...linhas.values()].sort((a, b) => b[3] - a[3]).slice(0, n).map(l => Object.assign([...l] as LinhaLider, { ativo: ativos.has(l[0]) }));
}

/** Resumo de quem se aposentou, para o cartão: lendas, Hall of Fame, top 5 da sua franquia ou 6+ temporadas com pico 84+. */
export interface Aposentado {
  nome: string; pos: Pos; idade: number; ano: number; numero?: number;
  hist: NonNullable<Player['hist']>; pico: number;
  carreira: [string, number][];
  patches?: Player['patches'];
  proBowls?: number; titulos?: number;
}
export function registrarAposentado(s: GameState, p: Player) {
  const hist = p.hist ?? [];
  const pico = Math.max(p.ovr, ...hist.map(h => h[2]));
  const notavel = (s.lendas ?? []).some(l => l.playerId === p.id) || s.hallOfFame.some(h => h.playerId === p.id)
    || (s.lideresFranquia?.[s.userTeam] && Object.values(s.lideresFranquia[s.userTeam]).some(l => l.slice(0, 5).some(x => x[0] === p.id)));
  if (!notavel && (hist.length < 6 || pico < 84)) return;
  const cs = p.careerStats;
  const defs = [{ k: 'jogos' as keyof PlayerStats, label: 'Jogos' }, ...POS_STATS[p.pos].filter((d, i, a) => d.k !== 'jogos' && a.findIndex(x => x.k === d.k) === i)];
  (s.aposentados ??= {})[p.id] = {
    nome: p.nome, pos: p.pos, idade: p.idade, ano: s.settings.temporada, numero: p.numero, hist: hist.map(h => [...h] as typeof h), pico,
    carreira: defs.map(d => [d.label, Math.round(Number(cs?.[d.k] ?? 0))]),
    patches: p.patches?.length ? [...p.patches] : undefined, proBowls: p.careerProBowls || undefined, titulos: p.careerChampionships || undefined,
  };
}
