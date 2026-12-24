/**
 * Dificuldade da carreira. Só mexe na tolerância do dono, na boa vontade de quem negocia e no fundo do vestiário:
 * o placar dos jogos nunca é ajustado.
 */
import type { GameState } from './types';

export type Dificuldade = 'facil' | 'normal' | 'dificil';
export const DIFICULDADES: Record<Dificuldade, { label: string; desc: string }> = {
  facil: { label: 'Fácil', desc: 'Sem demissão no primeiro ano, dono paciente, contratos mais fáceis de fechar e vestiário que não desaba.' },
  normal: { label: 'Normal', desc: 'O dono cobra resultado desde o primeiro ano e os jogadores negociam sem favor.' },
  dificil: { label: 'Difícil', desc: 'Dono impaciente e agentes mais duros na mesa.' },
};
const REGRAS: Record<Dificuldade, { paciencia: number; contratos: number; pisoMoral: number; poupaAno1: boolean }> = {
  facil: { paciencia: 10, contratos: 10, pisoMoral: 58, poupaAno1: true },
  normal: { paciencia: 0, contratos: 0, pisoMoral: 0, poupaAno1: false },
  dificil: { paciencia: -4, contratos: -6, pisoMoral: 0, poupaAno1: false },
};
/** Saves de antes desta opção seguem no Normal, que é a regra antiga. */
export const dificuldadeDe = (s: GameState): Dificuldade => s.dificuldade ?? 'normal';
const regras = (s: GameState) => REGRAS[dificuldadeDe(s)];

/** Pontos a mais (ou a menos) de tolerância na nota mínima para demissão. */
export const pacienciaDificuldade = (s: GameState) => regras(s).paciencia;
/** Pontos na chance de um jogador aceitar a sua proposta. */
export const boaVontade = (s: GameState) => regras(s).contratos;
/** No Fácil, ninguém é demitido na primeira temporada da carreira. */
export const semDemissao = (s: GameState) => regras(s).poupaAno1 && s.settings.temporada === ANO_INICIAL;
export const ANO_INICIAL = 2026;

/** Antes de cada jogo: no Fácil, a moral do seu time não passa do fundo do poço. */
export function segurarVestiario(s: GameState): boolean {
  const piso = regras(s).pisoMoral; let mexeu = false;
  if (!piso) return false;
  const t = s.teams.find(x => x.id === s.userTeam)!;
  if (t.moral < piso) { t.moral = piso; mexeu = true; }
  for (const p of s.players) if (p.teamId === s.userTeam && p.moral < piso) { p.moral = piso; mexeu = true; }
  return mexeu;
}
