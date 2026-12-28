import type { Match } from '../game/types';
import { seloDoJogo } from '../game/especiais';

/** Etiqueta dos jogos fora dos EUA e da semana de Ação de Graças. */
export function SeloJogo({ m, className = '' }: { m: Match; className?: string }) {
  const s = seloDoJogo(m);
  return s && <span className={`tag whitespace-nowrap border-ice/50 text-ice ${className}`} title={s.dica} data-especial>{s.txt}</span>;
}
