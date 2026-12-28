/**
 * Capitães: um por unidade (ataque, defesa, especialistas), escolhidos pelo técnico. Com moral boa, seguram o grupo em sequências
 * de derrotas; com moral baixa, contaminam. Trocar ou dispensar um capitão durante a temporada pesa no vestiário.
 */
import type { GameState, Player } from './types';
import { clamp } from './rng';
import { publishNews } from './messaging';
import { anotarMoral } from './termometro';
import { personalidade } from './personalidade';
import { cabeNaUnidade, MORAL_CAPITAO_AJUDA, MORAL_CAPITAO_ATRAPALHA, porUnidade, UNIDADE_INFO, UNIDADES, type CapitaesUnidade, type Unidade } from './unidades';

export const MAX_CAPITAES = 3;
export { MORAL_CAPITAO_AJUDA, MORAL_CAPITAO_ATRAPALHA };
const PARA_TIRAR = -6, POR_NOMEAR = 4;

export function capitaes(s: GameState): Player[] {
  if (s.capitaes?.teamId !== s.userTeam) return [];
  return s.capitaes.ids.map(id => s.players.find(p => p.id === id && p.teamId === s.userTeam)).filter((p): p is Player => !!p);
}
/** Capitães de um time, por unidade. */
export function capitaesPorUnidade(s: GameState, teamId = s.userTeam): CapitaesUnidade {
  if (teamId === s.userTeam) return porUnidade(capitaes(s), s.capitaes?.un);
  return porUnidade((s.capitaesLiga?.[teamId] ?? []).map(id => s.players.find(p => p.id === id && p.teamId === teamId)).filter((p): p is Player => !!p));
}
export const unidadeDoCapitao = (s: GameState, p: Player): Unidade | undefined => { const c = p.teamId ? capitaesPorUnidade(s, p.teamId) : {}; return UNIDADES.find(u => c[u]?.id === p.id); };
export const podeSerCapitao = (s: GameState, p: Player) => p.teamId === s.userTeam && p.status !== 'PS' && !p.holdout;

/** Quem o vestiário escuta: nota, tempo de casa, idade, moral e perfil de líder. */
const nota = (p: Player) => (personalidade(p) === 'lider' ? 8 : 0) + p.ovr + Math.min(6, p.anosNoTime ?? 0) * 2 + Math.min(8, Math.max(0, p.idade - 24)) + (p.pos === 'QB' ? 5 : 0) + (p.moral - 60) / 5;
const bom = (p: Player, u: Unidade) => cabeNaUnidade(p, u) && (u === 'especialistas' || p.status === 'TIT');
export function sugestaoCapitaes(s: GameState, u: Unidade): Player[] {
  return s.players.filter(p => podeSerCapitao(s, p) && !ehCapitao(s, p) && bom(p, u)).sort((a, b) => nota(b) - nota(a));
}

export function definirCapitao(s: GameState, pid: string, nomear: boolean, unidade?: Unidade): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === pid);
  if (!p) return { ok: false, msg: 'Jogador não encontrado.' };
  if (s.capitaes?.teamId !== s.userTeam) s.capitaes = { teamId: s.userTeam, ids: [] };
  const c = s.capitaes!;
  c.ids = capitaes(s).map(x => x.id);
  const mexer = (d: number, txt: string) => { p.moral = clamp(p.moral + d, 25, 95); anotarMoral(s, p, d, txt); };
  if (nomear) {
    if (c.ids.includes(pid)) return { ok: false, msg: `${p.nome} já é capitão.` };
    if (!podeSerCapitao(s, p)) return { ok: false, msg: 'Só jogadores do elenco principal, sem holdout.' };
    const atual = capitaesPorUnidade(s);
    const u = unidade ?? UNIDADES.find(x => !atual[x] && cabeNaUnidade(p, x));
    if (!u || !cabeNaUnidade(p, u)) return { ok: false, msg: u ? `${p.nome} não joga nessa unidade.` : `A unidade de ${p.nome} já tem capitão.` };
    if (atual[u]) return { ok: false, msg: `${atual[u]!.nome} já é capitão: ${UNIDADE_INFO[u].label.toLowerCase()}.` };
    // guarda a unidade de todos: a partir daqui ninguém muda de lugar sozinho
    c.un = Object.fromEntries(UNIDADES.filter(x => atual[x]).map(x => [x, atual[x]!.id]));
    c.un[u] = pid; c.ids.push(pid); mexer(POR_NOMEAR, 'nomeado capitão');
    return { ok: true, msg: `${p.nome} é capitão: ${UNIDADE_INFO[u].label.toLowerCase()} (moral +${POR_NOMEAR}).` };
  }
  if (!c.ids.includes(pid)) return { ok: false, msg: `${p.nome} não é capitão.` };
  c.ids = c.ids.filter(x => x !== pid);
  if (c.un) for (const u of UNIDADES) if (c.un[u] === pid) delete c.un[u];
  mexer(PARA_TIRAR, 'perdeu a braçadeira de capitão');
  return { ok: true, msg: `${p.nome} não é mais capitão (moral ${PARA_TIRAR}).` };
}

/** Derrotas seguidas na temporada regular. */
export function derrotasSeguidas(s: GameState, teamId = s.userTeam): number {
  const js = s.matches.filter(m => m.jogada && m.fase === 'REG' && (m.casa === teamId || m.fora === teamId)).sort((a, b) => b.rodada - a.rodada);
  let n = 0;
  for (const m of js) {
    const pro = m.casa === teamId ? m.placarCasa! : m.placarFora!, con = m.casa === teamId ? m.placarFora! : m.placarCasa!;
    if (pro >= con) break;
    n++;
  }
  return n;
}

/** Capitão com perfil de líder conta em dobro. */
const pesoAjuda = (l: Player[]) => l.reduce((a, p) => a + (personalidade(p) === 'lider' ? 2 : 1), 0);

/* ---------- capitães dos outros times ---------- */
/** Times da IA nomeiam no começo da temporada regular (e quem ainda não tem, na primeira semana jogada). */
export function nomearCapitaesLiga(s: GameState, refazer = false) {
  const l = refazer || !s.capitaesLiga ? (s.capitaesLiga = {}) : s.capitaesLiga;
  // formato antigo (3 capitães sem olhar a unidade): refaz a lista do time
  const antigo = (t: string) => { const v = l[t].map(id => s.players.find(p => p.id === id && p.teamId === t)).filter((p): p is Player => !!p); return Object.keys(porUnidade(v)).length < v.length; };
  for (const t of s.teams) if (t.id !== s.userTeam && (!l[t.id] || antigo(t.id)))
  {
    const elenco = s.players.filter(p => p.teamId === t.id && p.status !== 'PS' && p.status !== 'IR' && !p.holdout).sort((a, b) => nota(b) - nota(a));
    const ids: string[] = [];
    for (const u of UNIDADES) { const p = elenco.find(x => bom(x, u) && !ids.includes(x.id)); if (p) ids.push(p.id); }
    l[t.id] = ids;
  }
}
export const ehCapitao = (s: GameState, p: Pick<Player, 'id'> & { teamId?: string | null }) => !!p.teamId && (p.teamId === s.userTeam
  ? s.capitaes?.teamId === s.userTeam && s.capitaes.ids.includes(p.id) : !!s.capitaesLiga?.[p.teamId]?.includes(p.id));

/** Mesma regra do usuário: perder um capitão pesa no grupo, e os que ficam seguram as sequências de derrotas. */
export function semanaCapitaesLiga(s: GameState) {
  nomearCapitaesLiga(s);
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    const ids = s.capitaesLiga![t.id];
    const ficou = ids.map(id => s.players.find(p => p.id === id && p.teamId === t.id)).filter((p): p is Player => !!p);
    const grupo = () => s.players.filter(p => p.teamId === t.id && p.status !== 'PS');
    const saiu = ids.length - ficou.length;
    if (saiu) {
      for (const p of grupo()) p.moral = clamp(p.moral - 2 * saiu, 25, 95);
      t.moral = clamp(t.moral - 2 * saiu, 25, 95);
      const nomes = ids.map(id => [...s.players, ...s.faPool].find(p => p.id === id)).filter(p => p && p.teamId !== t.id).map(p => p!.nome);
      s.capitaesLiga![t.id] = ficou.map(p => p.id);
      if (nomes.length) publishNews(s, 'IMPRENSA', `O vestiário do ${t.sigla} sentiu a saída de ${nomes.join(' e ')}, ${nomes.length === 1 ? 'capitão' : 'capitães'} do time.`, { teamIds: [t.id] });
      continue;
    }
    if (!s.matches.some(m => m.jogada && m.fase === 'REG' && m.rodada === s.settings.semana && (m.casa === t.id || m.fora === t.id)) || derrotasSeguidas(s, t.id) < 2) continue;
    const d = pesoAjuda(ficou.filter(p => p.moral >= MORAL_CAPITAO_AJUDA)) - ficou.filter(p => p.moral < MORAL_CAPITAO_ATRAPALHA).length;
    if (d) for (const p of grupo()) p.moral = clamp(p.moral + d, 25, 95);
  }
}

/** Depois do jogo. Devolve o que aconteceu, para o resumo da semana. */
export function efeitoCapitaes(s: GameState, jogou: boolean): string | null {
  if (s.capitaes?.teamId !== s.userTeam) return null;
  const grupo = s.players.filter(p => p.teamId === s.userTeam && p.status !== 'PS');
  // capitão que saiu no meio da temporada
  const saiu = s.capitaes.ids.map(id => s.players.find(p => p.id === id)).filter((p): p is Player => !!p && p.teamId !== s.userTeam);
  if (saiu.length) {
    for (const p of grupo) p.moral = clamp(p.moral - 2 * saiu.length, 25, 95);
    s.capitaes.ids = capitaes(s).map(p => p.id);
    const txt = `A saída de ${saiu.map(p => p.nome).join(' e ')}, ${saiu.length === 1 ? 'capitão' : 'capitães'} do time, pesou no vestiário: moral −${2 * saiu.length} no grupo.`;
    publishNews(s, 'IMPRENSA', txt, { teamIds: [s.userTeam] });
    return txt;
  }
  const seq = derrotasSeguidas(s);
  if (!jogou || seq < 2) return null;
  const caps = capitaes(s);
  const ajuda = caps.filter(p => p.moral >= MORAL_CAPITAO_AJUDA), atrapalha = caps.filter(p => p.moral < MORAL_CAPITAO_ATRAPALHA);
  const d = pesoAjuda(ajuda) - atrapalha.length;
  if (!d) return null;
  for (const p of grupo) p.moral = clamp(p.moral + d, 25, 95);
  return d > 0
    ? `${ajuda.map(p => p.nome).join(', ')} ${ajuda.length > 1 ? 'seguraram' : 'segurou'} o grupo depois de ${seq} derrotas seguidas: moral +${d}.`
    : `${atrapalha.map(p => p.nome).join(', ')}, com moral baixa, ${atrapalha.length > 1 ? 'contaminaram' : 'contaminou'} o grupo: moral ${d}.`;
}
