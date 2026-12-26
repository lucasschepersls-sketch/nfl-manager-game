/** Capitães por unidade: um no ataque, um na defesa e um nos especialistas, cada um com efeito próprio em campo. */
import type { Player, Pos } from './types';
import { personalidade } from './personalidade';

export type Unidade = 'ataque' | 'defesa' | 'especialistas';
export type CapitaesUnidade = Partial<Record<Unidade, Player>>;
export const UNIDADES: Unidade[] = ['ataque', 'defesa', 'especialistas'];
export const UNIDADE_INFO: Record<Unidade, { label: string; artigo: string; efeito: string }> = {
  ataque: { label: 'Ataque', artigo: 'o ataque', efeito: 'passe, corrida e proteção' },
  defesa: { label: 'Defesa', artigo: 'a defesa', efeito: 'cobertura, pressão e defesa da corrida' },
  especialistas: { label: 'Especialistas', artigo: 'os especialistas', efeito: 'field goals, punts e retornos' },
};
const ATAQUE: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL'], DEFESA: Pos[] = ['DL', 'LB', 'CB', 'S'];
/** Especialistas: chutadores, ou um reserva que joga nos times especiais. */
export const cabeNaUnidade = (p: Player, u: Unidade) => u === 'ataque' ? ATAQUE.includes(p.pos) : u === 'defesa' ? DEFESA.includes(p.pos)
  : p.pos === 'K' || p.pos === 'P' || (p.status === 'RES' && !['QB', 'OL', 'DL'].includes(p.pos));

export const MORAL_CAPITAO_AJUDA = 60, MORAL_CAPITAO_ATRAPALHA = 45;
/** Pontos que o capitão põe (ou tira) da unidade no jogo. Machucado, não pesa. */
export function forcaCapitao(p?: Player): number {
  if (!p || p.lesao > 0 || p.holdout) return 0;
  if (p.moral < MORAL_CAPITAO_ATRAPALHA) return -0.4;
  if (p.moral < MORAL_CAPITAO_AJUDA) return 0;
  return personalidade(p) === 'lider' ? 0.7 : 0.5;
}

/** Quem é capitão de quê. Saves antigos não guardam a unidade: ela sai da posição. */
export function porUnidade(caps: Player[], un?: Partial<Record<Unidade, string>>): CapitaesUnidade {
  const out: CapitaesUnidade = {}, livres = [...caps];
  for (const u of UNIDADES) { const i = livres.findIndex(p => un?.[u] === p.id); if (i >= 0) out[u] = livres.splice(i, 1)[0]; }
  for (const p of livres) { const u = UNIDADES.find(x => !out[x] && cabeNaUnidade(p, x)); if (u) out[u] = p; }
  return out;
}
