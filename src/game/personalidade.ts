/**
 * Personalidade: traço fixo de cada jogador, derivado do id (não ocupa o save e vale para saves antigos).
 * Muda o quanto a moral balança, as conversas, as redes e as negociações.
 */
import { raizId } from './ids';
import type { Player } from './types';

export type Personalidade = 'lider' | 'explosivo' | 'reservado' | 'mercenario' | 'equilibrado';
type Quem = Pick<Player, 'id'>;

export const PERSONALIDADE_INFO: Record<Personalidade, { label: string; desc: string }> = {
  lider: { label: 'Líder', desc: 'Moral mais alta e estável. Como titular, puxa a moral do grupo; como capitão, conta em dobro. Valoriza a lealdade na renovação.' },
  explosivo: { label: 'Explosivo', desc: 'Vitórias, derrotas e promessas quebradas mexem 50% mais com ele. Reclama nas redes.' },
  reservado: { label: 'Reservado', desc: 'A moral balança menos. Raramente procura você ou posta, mas uma conversa vale mais.' },
  mercenario: { label: 'Mercenário', desc: 'O salário pesa mais, e a lealdade quase nada. Ganhar abaixo do mercado derruba a moral.' },
  equilibrado: { label: 'Equilibrado', desc: 'Sem traço marcante: reage como a média do elenco.' },
};

function hash(codigo: string, sal: number): number {
  const id = raizId(codigo);
  let h = 2166136261 ^ sal;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}

export function personalidade(p: Quem): Personalidade {
  const v = hash(p.id, 7) % 100;
  return v < 14 ? 'lider' : v < 30 ? 'explosivo' : v < 50 ? 'reservado' : v < 65 ? 'mercenario' : 'equilibrado';
}
/** Temperamento de −4 a +4: dois jogadores na mesma situação não têm a mesma moral. */
export const temperamento = (p: Quem) => (hash(p.id, 31) % 9) - 4;

/** Quanto um acontecimento mexe com ele. */
export const reacao = (p: Quem, d: number) => {
  const t = personalidade(p);
  return Math.round(d * (t === 'explosivo' ? 1.5 : t === 'lider' || t === 'reservado' ? 0.7 : 1));
};

/** Bônus de lealdade ao renovar com o próprio clube. */
export const lealdadeDe = (p: Quem) => { const t = personalidade(p); return t === 'mercenario' ? 2 : t === 'lider' ? 14 : 10; };
/** O que pesa ao escolher entre propostas: dinheiro, duração e time competitivo. */
export const pesosEscolha = (p: Quem) => { const t = personalidade(p); return t === 'mercenario' ? { sal: 0.78, dur: 0.14, comp: 0.08 } : t === 'lider' ? { sal: 0.45, dur: 0.2, comp: 0.35 } : { sal: 0.6, dur: 0.2, comp: 0.2 }; };
/** Procura da IA na free agency, em pontos de nota: líderes são disputados, explosivos afastam. */
export const procuraIA = (p: Quem) => { const t = personalidade(p); return t === 'lider' ? 5 : t === 'explosivo' ? -5 : 0; };

/** O mercenário dá peso extra à nota do salário (70 = valor de mercado). */
export const ajusteSalario = (p: Quem, notaSalario: number) =>
  personalidade(p) === 'mercenario' ? Math.max(-15, Math.round((notaSalario - 70) * 0.3)) : 0;
