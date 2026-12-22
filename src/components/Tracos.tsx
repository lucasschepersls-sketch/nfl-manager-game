import type { Player } from '../game/types';
import { useGame } from '../state/store';
import { ehCapitao } from '../game/capitaes';
import { personalidade, PERSONALIDADE_INFO } from '../game/personalidade';

/** "C" de capitão, do seu time ou de qualquer outro. */
export function TagCapitao({ p }: { p: Pick<Player, 'id' | 'teamId'> }) {
  const { st } = useGame();
  if (!st.game || !ehCapitao(st.game, p)) return null;
  return <span className="tag ml-1.5 border-gold/60 text-gold" title="Capitão: se ele sair durante a temporada, o grupo perde 2 de moral" data-capitao>C</span>;
}

/** Personalidade do jogador. Sem `sempre`, quem não tem traço marcante não ganha etiqueta. */
export function TagPersonalidade({ p, sempre = false }: { p: Pick<Player, 'id'>; sempre?: boolean }) {
  const t = personalidade(p);
  if (t === 'equilibrado' && !sempre) return null;
  return <span className="tag" title={PERSONALIDADE_INFO[t].desc} data-personalidade={t}>{PERSONALIDADE_INFO[t].label}</span>;
}
