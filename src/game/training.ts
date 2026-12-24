/* ============================================================
 * Treino semanal: foco, intensidade e programa individual.
 *
 * Cada semana (pré-temporada e temporada regular) os jovens (até 26 anos, abaixo do potencial)
 * ganham pontos de atributo conforme idade, espaço até o potencial, snaps, centro de treino,
 * intensidade e se estão no programa individual. O foco direciona os pontos: treinar um foco
 * que não serve à posição do jogador rende menos.
 * A intensidade também tem custo: INTENSO pode machucar no treino e cansa veteranos;
 * LEVE acelera a recuperação de lesões e rende menos evolução.
 * Todos os times treinam (a IA no NORMAL), para a liga evoluir no mesmo ritmo; só o seu time recebe relatório.
 * ============================================================ */

import { bonusEncaixe } from './visitas';
import { emFisio, TREINO_FISIO } from './fisio';
import { bonusTreinador } from './treinadores';
import { bonusMentoria } from './mentores';
import { semTreino } from './reuniaoElenco';
import type { AttrKey, Focus, GameState, Player } from './types';
import { ATTR_FULL, computeOvr, OVR_WEIGHTS } from './data';
import { clamp, type Rng } from './rng';

export type Intensidade = 'LEVE' | 'NORMAL' | 'INTENSO';

export interface TreinoLog {
  semana: number; fase: string; playerId: string; nome: string; pos: Player['pos'];
  attrs: Partial<Record<AttrKey, number>>; ovrDe: number; ovrPara: number; individual?: boolean;
}

/** Estado do centro de treinamento do seu time. */
export interface TrainingCenterState {
  focus: Focus;
  intensity: Intensidade;
  /** programa individual: até 3 jovens com treino dedicado (rendem 60% a mais) */
  playersTraining: string[];
  /** evolução no treino nesta temporada (zera na pré-temporada) */
  log?: TreinoLog[];
  /** lesões sofridas no treino nesta temporada */
  lesoesTreino?: { semana: number; nome: string; semanas: number }[];
  /** plano de desenvolvimento: atributo prioritário de quem está no programa individual */
  planos?: Record<string, AttrKey>;
  /** balanço anual do preparador (últimas 5 temporadas) */
  balancos?: { ano: number; texto: string }[];
}

/** Atributos que contam no OVR da posição, do mais ao menos importante (opções do plano individual). */
export const attrsDaPosicao = (pos: Player['pos']): AttrKey[] => [...OVR_WEIGHTS[pos]].sort((a, b) => b[1] - a[1]).map(([k]) => k);

export const MAX_INDIVIDUAL = 3;

/** Atributos que cada foco trabalha. */
export const FOCUS_ATTRS: Record<Focus, AttrKey[]> = {
  CORRIDA: ['corrida', 'bloqueio'],
  PASSE: ['passe', 'recepcao'],
  DEFESA: ['tackle', 'velocidade'],
  FISICO: ['resistencia', 'velocidade'],
};

export const INTENSIDADE_INFO: Record<Intensidade, { label: string; ganho: number; lesao: number; desc: string }> = {
  LEVE: { label: 'Leve', ganho: 0.75, lesao: 0.01, desc: 'Evolução menor; lesionados se recuperam mais rápido e o elenco descansa.' },
  NORMAL: { label: 'Normal', ganho: 1, lesao: 0.04, desc: 'Equilíbrio entre evolução e desgaste.' },
  INTENSO: { label: 'Intenso', ganho: 1.25, lesao: 0.12, desc: 'Evolução maior, mas risco de lesão no treino e veteranos cansados.' },
};

/** Quanto o foco serve à posição (0 a 1): soma dos pesos dos atributos do foco no OVR da posição. */
export function encaixeFoco(pos: Player['pos'], focus: Focus): number {
  const pesos = new Map(OVR_WEIGHTS[pos]);
  const soma = FOCUS_ATTRS[focus].reduce((a, k) => a + (pesos.get(k) ?? 0), 0);
  return clamp(soma / 45, 0, 1);
}

/** Pontos de atributo esperados por semana para um jogador. */
export function ganhoSemanal(p: Player, snaps: number, ct: number, intensidade: Intensidade, individual: boolean, focus: Focus): number {
  if (p.idade > 26 || p.ovr >= p.pot || p.lesao > 0) return 0;
  const idade = p.idade <= 22 ? 0.36 : p.idade <= 24 ? 0.27 : 0.14;
  const espaco = clamp((p.pot - p.ovr) / 12, 0.15, 1);
  const tempo = 0.55 + 0.45 * clamp(snaps / 50, 0, 1);
  const centro = 0.8 + 0.1 * ct;
  const foco = 0.75 + 0.35 * encaixeFoco(p.pos, focus);
  return idade * espaco * tempo * centro * INTENSIDADE_INFO[intensidade].ganho * (individual ? 1.6 : 1) * foco;
}

/** Sorteia em qual atributo cai cada ponto: pesos da posição, com o foco valendo o dobro. */
function sortearAttr(p: Player, focus: Focus, rng: Rng, prioridade?: AttrKey): AttrKey {
  const focoKeys = FOCUS_ATTRS[focus];
  // plano individual: metade dos pontos vai direto para o atributo escolhido
  if (prioridade && p.attrs[prioridade] < 95 && rng.chance(0.5)) return prioridade;
  const opcoes = OVR_WEIGHTS[p.pos].map(([k, w]) => [k, w * (focoKeys.includes(k) ? 2 : 1)] as [AttrKey, number]);
  const total = opcoes.reduce((a, [, w]) => a + w, 0);
  let r = rng.f(0, total);
  for (const [k, w] of opcoes) { r -= w; if (r <= 0) return k; }
  return opcoes[0][0];
}

/** Plano de treino da IA: foco no lado mais fraco, intensidade normal, os 2 jovens de maior potencial no individual. */
export function planoIA(s: GameState, teamId: string): TrainingCenterState {
  const elenco = s.players.filter(p => p.teamId === teamId && p.status === 'TIT');
  const media = (pos: string[]) => { const l = elenco.filter(p => pos.includes(p.pos)); return l.length ? l.reduce((a, p) => a + p.ovr, 0) / l.length : 70; };
  const ataque = media(['QB', 'RB', 'WR', 'TE', 'OL']), defesa = media(['DL', 'LB', 'CB', 'S']);
  const jovens = s.players.filter(p => p.teamId === teamId && p.idade <= 24 && p.pot > p.ovr).sort((a, b) => (b.pot - b.ovr) - (a.pot - a.ovr)).slice(0, 2);
  return { focus: defesa < ataque - 2 ? 'DEFESA' : ataque < defesa - 2 ? 'PASSE' : 'FISICO', intensity: 'NORMAL', playersTraining: jovens.map(p => p.id),
    planos: Object.fromEntries(jovens.map(p => [p.id, attrsDaPosicao(p.pos)[0]])) };
}

export interface ResultadoTreino { playerId: string; nome: string; improvements: Partial<Record<AttrKey, number>>; ovrDe: number; ovrPara: number }

/**
 * Semana de treino da liga. Devolve só o que aconteceu no seu time (para o relatório).
 * `snaps`: snaps de cada jogador na semana; `excluir`: quem não treina (holdout, hold-in).
 */
export function semanaDeTreino(s: GameState, rng: Rng, snaps: Record<string, number>, excluir: (p: Player) => boolean): { meus: ResultadoTreino[]; lesao?: { nome: string; semanas: number }; recuperados: string[]; cansados: number } {
  const meus: ResultadoTreino[] = [];
  const out: ReturnType<typeof semanaDeTreino> = { meus, recuperados: [], cansados: 0 };
  const userState = s.trainingState;
  userState.playersTraining = (userState.playersTraining ?? []).filter(id => s.players.some(p => p.id === id && p.teamId === s.userTeam)).slice(0, MAX_INDIVIDUAL);
  const mentor = bonusMentoria(s), folga = semTreino(s);   // a reunião de elenco ocupa o treino
  for (const t of s.teams) {
    const meu = t.id === s.userTeam;
    if (meu && folga) continue;
    const plano = meu ? userState : planoIA(s, t.id);
    const elenco = s.players.filter(p => p.teamId === t.id && !excluir(p));
    for (const p of elenco) {
      const individual = plano.playersTraining.includes(p.id);
      const esperado = ganhoSemanal(p, snaps[p.id] ?? 0, t.centroTreino, plano.intensity, individual, plano.focus) * (meu ? (mentor.get(p.id) ?? 1) * bonusTreinador(s, p) * bonusEncaixe(s, p) * (emFisio(p) ? TREINO_FISIO : 1) : 1);
      if (esperado <= 0) continue;
      const mult = meu ? mentor.get(p.id) : undefined, par = mult && s.mentorias?.find(x => x.pupilo === p.id);
      if (mult && par) { par.ovr0 ??= p.ovr; par.extra = Math.round(((par.extra ?? 0) + esperado * (1 - 1 / mult)) * 100) / 100; }
      // pontos inteiros + chance pela fração
      let pontos = Math.floor(esperado) + (rng.chance(esperado - Math.floor(esperado)) ? 1 : 0);
      if (!pontos) continue;
      const ganhos: Partial<Record<AttrKey, number>> = {};
      const ovrDe = p.ovr;
      while (pontos-- > 0) {
        const k = sortearAttr(p, plano.focus, rng, individual ? plano.planos?.[p.id] : undefined);
        if (p.attrs[k] >= 95) continue;
        p.attrs[k] += 1; ganhos[k] = (ganhos[k] ?? 0) + 1;
      }
      if (!Object.keys(ganhos).length) continue;
      p.ovr = Math.min(p.pot, computeOvr(p.pos, p.attrs));
      if (meu) meus.push({ playerId: p.id, nome: p.nome, improvements: ganhos, ovrDe, ovrPara: p.ovr });
    }
    // custo e benefício da intensidade
    const info = INTENSIDADE_INFO[plano.intensity];
    if (rng.chance(info.lesao)) {
      const poupados = new Set([...(s.poupar?.ids ?? []), ...(s.poupadosIA?.ids ?? [])]);   // quem descansa na semana também não treina forte
      const sadios = elenco.filter(p => p.lesao === 0 && p.status !== 'IR' && !poupados.has(p.id));
      const vitima = sadios.length ? rng.pick(sadios) : null;
      if (vitima) {
        const semanas = rng.int(1, plano.intensity === 'INTENSO' ? 3 : 2);
        vitima.lesao = semanas; vitima.lesaoTotal = semanas; vitima.lesaoTipo = rng.pick(['Distensão no treino', 'Torção no treino', 'Contusão no treino']);
        if (meu) out.lesao = { nome: vitima.nome, semanas };
      }
    }
    if (plano.intensity === 'LEVE') {
      for (const p of elenco) if (p.lesao > 1 && rng.chance(0.25)) { p.lesao -= 1; if (meu) out.recuperados.push(p.nome); }
    }
    if (plano.intensity === 'INTENSO') {
      for (const p of elenco) if (p.idade >= 29 && rng.chance(0.3)) { p.moral = clamp(p.moral - 1, 25, 95); if (meu) out.cansados++; }
    }
  }
  // histórico da temporada no seu time
  const log = (userState.log ??= []);
  for (const r of meus) {
    const p = s.players.find(x => x.id === r.playerId)!;
    log.push({ semana: s.settings.semana, fase: s.settings.fase, playerId: r.playerId, nome: r.nome, pos: p.pos, attrs: r.improvements, ovrDe: r.ovrDe, ovrPara: r.ovrPara, individual: userState.playersTraining.includes(r.playerId) });
  }
  if (out.lesao) (userState.lesoesTreino ??= []).push({ semana: s.settings.semana, ...out.lesao });
  if (log.length > 400) userState.log = log.slice(-400);
  return out;
}

/** Zera o histórico da temporada (pré-temporada nova). */
export function novaTemporadaDeTreino(s: GameState) {
  s.trainingState.log = [];
  s.trainingState.lesoesTreino = [];
}

/** Resumo por jogador do treino na temporada (seu time). */
export function resumoTreino(s: GameState): { playerId: string; nome: string; pos: Player['pos']; pontos: number; ovr: number; attrs: Partial<Record<AttrKey, number>>; individual: boolean }[] {
  const m = new Map<string, ReturnType<typeof resumoTreino>[number]>();
  for (const l of s.trainingState.log ?? []) {
    const e = m.get(l.playerId) ?? { playerId: l.playerId, nome: l.nome, pos: l.pos, pontos: 0, ovr: 0, attrs: {}, individual: false };
    for (const [k, v] of Object.entries(l.attrs) as [AttrKey, number][]) { e.attrs[k] = (e.attrs[k] ?? 0) + v; e.pontos += v; }
    e.ovr += l.ovrPara - l.ovrDe; e.individual ||= !!l.individual;
    m.set(l.playerId, e);
  }
  return [...m.values()].sort((a, b) => b.pontos - a.pontos);
}

/** Texto curto de atributos: "Precisão de passe +1, Velocidade +2". */
export const textoAttrs = (a: Partial<Record<AttrKey, number>>) =>
  (Object.entries(a) as [AttrKey, number][]).map(([k, v]) => `${ATTR_FULL[k]} +${v}`).join(', ');

/** Recomendações do preparador para o plano atual. */
export function recomendacoesTreino(s: GameState): string[] {
  const st = s.trainingState;
  const elenco = s.players.filter(p => p.teamId === s.userTeam);
  const jovens = elenco.filter(p => p.idade <= 26 && p.pot > p.ovr);
  const out: string[] = [];
  if (jovens.length) {
    const enc = jovens.reduce((a, p) => a + encaixeFoco(p.pos, st.focus), 0) / jovens.length;
    if (enc < 0.35) {
      const melhor = (Object.keys(FOCUS_ATTRS) as Focus[]).map(f => ({ f, e: jovens.reduce((a, p) => a + encaixeFoco(p.pos, f), 0) / jovens.length })).sort((a, b) => b.e - a.e)[0];
      out.push(`O foco atual serve pouco aos seus ${jovens.length} jovens; ${FOCUS_LABEL[melhor.f]} renderia mais para eles.`);
    }
  }
  const lesionados = elenco.filter(p => p.lesao > 0).length;
  if (st.intensity === 'INTENSO' && lesionados >= 4) out.push(`${lesionados} jogadores lesionados: treino intenso aumenta o risco. Considere a intensidade normal ou leve.`);
  if (st.intensity === 'LEVE' && jovens.length >= 8 && lesionados <= 1) out.push(`Elenco saudável e ${jovens.length} jovens para desenvolver: a intensidade leve está segurando a evolução.`);
  const vagas = MAX_INDIVIDUAL - st.playersTraining.length;
  if (vagas > 0 && jovens.length) out.push(`${vagas} vaga(s) livre(s) no programa individual. Jovens com mais espaço até o potencial rendem mais.`);
  const vets = elenco.filter(p => p.idade >= 29 && p.status === 'TIT').length;
  if (st.intensity === 'INTENSO' && vets >= 8) out.push(`${vets} titulares com 29 anos ou mais sentem o treino intenso (moral cai aos poucos).`);
  return out;
}

export const FOCUS_LABEL: Record<Focus, string> = { CORRIDA: 'Jogo terrestre', PASSE: 'Jogo aéreo', DEFESA: 'Defesa', FISICO: 'Condicionamento' };
