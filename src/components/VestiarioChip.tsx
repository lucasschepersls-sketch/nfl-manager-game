import { useGame } from '../state/store';
import { lideresVestiario, nivelVestiario, vestiario, VESTIARIO_TXT } from '../game/holdout';

/** Moral média dos titulares e o que ela muda nas respostas à imprensa e nos impasses. */
export function VestiarioChip({ className = '' }: { className?: string }) {
  const { st } = useGame();
  const g = st.game!;
  const v = vestiario(g, g.userTeam);
  const info = VESTIARIO_TXT[nivelVestiario(v)];
  const lid = lideresVestiario(g, g.userTeam);
  const txtLid = lid.length ? ` Líderes (+2 cada): ${lid.map(p => `${p.nome} (${p.pos}, ${p.idade} anos)`).join(', ')}.` : ' Sem líderes: veteranos de 29+ anos, 3+ temporadas no clube, OVR 76+ e moral 70+ seguram o vestiário.';
  return (
    <span className={`tag whitespace-nowrap ${className}`} style={{ borderColor: info.cor, color: info.cor }}
      title={`Um número com a moral dos principais jogadores, os líderes e o entrosamento: ${v} de 99. ${info.desc}${txtLid}`}>
      Vestiário {info.label.toLowerCase()} · {v}{lid.length ? ` · ${lid.length} líder${lid.length > 1 ? 'es' : ''}` : ''}
    </span>
  );
}
