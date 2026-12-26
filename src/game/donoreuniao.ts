/**
 * Reunião anual com o dono (pré-temporada): você define o orçamento, negocia a meta e faz um pedido
 * de investimento. As escolhas mexem no caixa, na meta e na paciência da diretoria nesta temporada.
 */
import type { GameState, OwnerGoal, OwnerGoalKind } from './types';
import type { Rng } from './rng';
import { clamp } from './rng';
import { activeOwnerGoal } from './ownership';
import { donoDe } from './donos';
import { fmtM, pushNews, teamById } from './season';

export type Orcamento = 'enxuto' | 'normal' | 'agressivo';
export type MetaPosicao = 'aceitar' | 'aliviar' | 'subir';
export type Pedido = 'nenhum' | 'centroTreino' | 'estadio' | 'olheiros' | 'caixa';
export interface Reuniao { temporada: number; orcamento: Orcamento; meta: MetaPosicao; pedido: Pedido; paciencia: number; resumo: string[] }

export const ORCAMENTO_TXT: Record<Orcamento, string> = {
  enxuto: 'Enxuto: sem dinheiro novo, mas o dono fica mais paciente (+2)',
  normal: 'Normal: nada muda',
  agressivo: 'Agressivo: o dono põe $20M no caixa e cobra mais (−3 de paciência)',
};
export const META_TXT: Record<MetaPosicao, string> = {
  aceitar: 'Aceitar a meta proposta',
  aliviar: 'Pedir uma meta mais realista (pode irritar o dono)',
  subir: 'Prometer mais: meta mais difícil, +$10M e +2 de reputação',
};
export const PEDIDO_TXT: Record<Pedido, string> = {
  nenhum: 'Nada por enquanto',
  centroTreino: 'Reforma do centro de treino (+1 nível)',
  estadio: 'Reforma do estádio (+1 nível)',
  olheiros: 'Mais olheiros (+2 pontos de scouting)',
  caixa: 'Verba extra de $12M',
};

const ESCADA: OwnerGoalKind[] = ['win_games', 'make_playoffs', 'win_division', 'reach_super_bowl', 'win_super_bowl'];
const TITULO: Record<OwnerGoalKind, (t: number) => [string, string]> = {
  win_games: t => [`Vencer ${t} jogos`, `Alcance pelo menos ${t} vitórias.`],
  make_playoffs: () => ['Classificar-se aos playoffs', 'Garanta uma vaga na pós-temporada.'],
  win_division: () => ['Conquistar a divisão', 'Termine a temporada como campeão da divisão.'],
  reach_super_bowl: () => ['Chegar ao Super Bowl', 'Conquiste a conferência e dispute o título.'],
  win_super_bowl: () => ['Conquistar o Super Bowl', 'Leve a franquia ao título da NFL.'],
  develop_young_players: t => ['Desenvolver o núcleo jovem', `Dê participação relevante a ${t} jogadores de até 25 anos.`],
};

function mudarMeta(g: OwnerGoal, dir: -1 | 1): void {
  if (g.kind === 'develop_young_players') {
    if (dir < 0) g.target = Math.max(2, g.target - 1); else { g.kind = 'make_playoffs'; g.target = 0; }
  } else if (g.kind === 'win_games' && ((dir < 0 && g.target > 5) || (dir > 0 && g.target < 10))) {
    g.target += dir;
  } else {
    const i = ESCADA.indexOf(g.kind);
    const j = clamp(i + dir, 0, ESCADA.length - 1);
    g.kind = ESCADA[j];
    g.target = g.kind === 'win_games' ? (dir < 0 ? 8 : 6) : 0;
  }
  [g.title, g.description] = TITULO[g.kind](g.target);
}

export function reuniaoPendente(s: GameState): boolean {
  return s.settings.fase === 'PRE' && s.reuniao?.temporada !== s.settings.temporada && !!activeOwnerGoal(s);
}

export function pacienciaReuniao(s: GameState): number {
  return s.reuniao?.temporada === s.settings.temporada ? s.reuniao.paciencia : 0;
}

/** Chance de o dono topar a meta mais leve ou o pedido (mostrada antes de decidir). */
export function chancesReuniao(s: GameState, orc: Orcamento, meta: MetaPosicao): { aliviar: number; pedido: number } {
  const rating = s.coachHistory[s.coachHistory.length - 1]?.overallRating ?? 55;
  const t = teamById(s, s.userTeam);
  const estilo = t.ownerStyle ?? 'balanced';
  const aliviar = clamp(Math.round(35 + (rating - 50) * 0.8 + (estilo === 'patient' ? 15 : estilo === 'win_now' ? -15 : 0)), 10, 85);
  const pedido = clamp(Math.round(40 + (rating - 50) * 0.7 + (orc === 'agressivo' ? -10 : orc === 'enxuto' ? 10 : 0) + (meta === 'subir' ? 15 : meta === 'aliviar' ? -15 : 0)), 10, 90);
  return { aliviar, pedido };
}

export function fazerReuniao(s: GameState, orc: Orcamento, meta: MetaPosicao, pedido: Pedido, rng: Rng): { ok: boolean; msg: string } {
  if (!reuniaoPendente(s)) return { ok: false, msg: 'A reunião deste ano já aconteceu.' };
  const t = teamById(s, s.userTeam);
  const goal = activeOwnerGoal(s)!;
  const ch = chancesReuniao(s, orc, meta);
  const resumo: string[] = [];
  let paciencia = 0;
  if (orc === 'enxuto') { paciencia += 2; resumo.push('Orçamento enxuto: o dono gostou da disciplina.'); }
  if (orc === 'agressivo') { t.dinheiro = Math.round((t.dinheiro + 20) * 10) / 10; paciencia -= 3; resumo.push(`Orçamento agressivo: ${fmtM(20)} no caixa, cobrança maior.`); }
  const antes = goal.title;
  if (meta === 'aliviar') {
    if (rng.chance(ch.aliviar / 100)) { mudarMeta(goal, -1); resumo.push(`Meta revista: de "${antes}" para "${goal.title}".`); }
    else { paciencia -= 2; resumo.push(`O dono não aceitou mexer na meta ("${antes}") e ficou desconfiado.`); }
  }
  if (meta === 'subir') {
    mudarMeta(goal, 1);
    t.dinheiro = Math.round((t.dinheiro + 10) * 10) / 10; t.reputacao = Math.min(100, t.reputacao + 2);
    resumo.push(`Você prometeu "${goal.title}": ${fmtM(10)} a mais e torcida animada.`);
  }
  if (pedido !== 'nenhum') {
    if (rng.chance(ch.pedido / 100)) {
      if (pedido === 'centroTreino' || pedido === 'estadio') t[pedido] = Math.min(5, t[pedido] + 1);
      if (pedido === 'olheiros') { s.scoutBudgetMax += 2; s.scoutBudget += 2; }
      if (pedido === 'caixa') t.dinheiro = Math.round((t.dinheiro + 12) * 10) / 10;
      resumo.push(`Pedido aprovado: ${PEDIDO_TXT[pedido].toLowerCase()}.`);
    } else resumo.push(`Pedido negado: ${PEDIDO_TXT[pedido].toLowerCase()}.`);
  }
  if (!resumo.length) resumo.push(`Tudo mantido: orçamento normal e meta "${goal.title}" aceita.`);
  s.reuniao = { temporada: s.settings.temporada, orcamento: orc, meta, pedido, paciencia, resumo };
  pushNews(s, 'DIRETORIA', `Reunião com ${donoDe(s, t).nome} (${t.sigla}): ${resumo.join(' ')}`);
  return { ok: true, msg: resumo.join(' ') || 'Reunião feita.' };
}
