/**
 * Dificuldade da carreira. Só mexe na tolerância do dono, na boa vontade de quem negocia e no fundo do vestiário:
 * em campo, só o Fácil dá uma ajuda, pequena e avisada na descrição.
 */
import type { GameState } from './types';

export type Dificuldade = 'facil' | 'normal' | 'dificil';
export const DIFICULDADES: Record<Dificuldade, { label: string; desc: string }> = {
  facil: { label: 'Fácil', desc: 'Sem demissão no primeiro ano, dono paciente, contratos mais fáceis de fechar e um time que rende um pouco mais em campo.' },
  normal: { label: 'Normal', desc: 'O dono cobra resultado desde o primeiro ano e os jogadores negociam sem favor.' },
  dificil: { label: 'Difícil', desc: 'Dono impaciente e exigente, agentes duros, vestiário que não se empolga e adversários com plano de jogo contra você.' },
};
const REGRAS: Record<Dificuldade, { paciencia: number; contratos: number; pisoMoral: number; tetoMoral: number; poupaAno1: boolean; /** quanto o dono puxa a meta para baixo (+) ou para cima (−) */ cobranca: number; rivalPrepara: boolean; /** pontos de nota a mais em cada setor do seu time */ campo: number }> = {
  facil: { paciencia: 10, contratos: 10, pisoMoral: 58, tetoMoral: 100, poupaAno1: true, cobranca: 4, rivalPrepara: false, campo: 2 },
  normal: { paciencia: 0, contratos: 0, pisoMoral: 0, tetoMoral: 100, poupaAno1: false, cobranca: 0, rivalPrepara: false, campo: 0 },
  dificil: { paciencia: -5, contratos: -10, pisoMoral: 0, tetoMoral: 74, poupaAno1: false, cobranca: -5, rivalPrepara: true, campo: 0 },
};
/** Saves de antes desta opção seguem no Normal, que é a regra antiga. */
export const dificuldadeDe = (s: GameState): Dificuldade => s.dificuldade ?? 'normal';
const regras = (s: GameState) => REGRAS[dificuldadeDe(s)];

/** Pontos a mais (ou a menos) de tolerância na nota mínima para demissão. */
export const pacienciaDificuldade = (s: GameState) => regras(s).paciencia;
/** Pontos na chance de um jogador aceitar a sua proposta. */
export const boaVontade = (s: GameState) => regras(s).contratos;
/** Ajuste na posição de força que o dono enxerga ao definir a meta. */
export const cobrancaDoDono = (s: GameState) => regras(s).cobranca;
/** No Difícil, quem joga contra você chega com plano de jogo e os leilões têm um time a mais. */
export const rivalPrepara = (s: GameState) => regras(s).rivalPrepara;
/** Mandar no próprio campo vale de 1 a 2,2 destes pontos: a ajuda do Fácil fica nessa ordem. */
export const ajudaEmCampo = (s: GameState) => regras(s).campo;
/** No Fácil, ninguém é demitido na primeira temporada da carreira. */
export const semDemissao = (s: GameState) => regras(s).poupaAno1 && s.settings.temporada === ANO_INICIAL;
export const ANO_INICIAL = 2026;

/** Antes de cada jogo: no Fácil a moral não passa do fundo do poço; no Difícil, o vestiário não se empolga além de um ponto. */
export function segurarVestiario(s: GameState): boolean {
  const { pisoMoral: a, tetoMoral: b } = regras(s), t = s.teams.find(x => x.id === s.userTeam)!; let mexeu = false;
  for (const x of [t, ...s.players.filter(p => p.teamId === s.userTeam)]) if (x.moral < a || x.moral > b) { x.moral = Math.max(a, Math.min(b, x.moral)); mexeu = true; }
  return mexeu;
}
