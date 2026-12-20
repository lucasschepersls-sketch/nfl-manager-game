import { useGame } from '../state/store';
import { nivelVestiario, vestiario, VESTIARIO_TXT } from '../game/holdout';

/** Moral média dos titulares e o que ela muda nas respostas à imprensa e nos impasses. */
export function VestiarioChip({ className = '' }: { className?: string }) {
  const { st } = useGame();
  const g = st.game!;
  const v = vestiario(g, g.userTeam);
  const info = VESTIARIO_TXT[nivelVestiario(v)];
  return (
    <span className={`tag whitespace-nowrap ${className}`} style={{ borderColor: info.cor, color: info.cor }}
      title={`Moral média dos 22 principais jogadores: ${v}. ${info.desc}`}>
      Vestiário {info.label.toLowerCase()} · {v}
    </span>
  );
}
