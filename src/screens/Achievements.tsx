import { useGame } from '../state/store';
import { Panel } from '../components/ui';
import { ACHIEVEMENTS } from '../game/achievements';

export function AchievementsScreen() {
  const { st } = useGame();
  const g = st.game!;
  const feitas = new Map((g.conquistas ?? []).map(c => [c.id, c.ano]));
  return (
    <Panel title="Conquistas" right={<span className="text-[13px] text-dim">{feitas.size} de {ACHIEVEMENTS.length}</span>}>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ACHIEVEMENTS.map(a => {
          const ano = feitas.get(a.id);
          return (
            <li key={a.id} className={`flex items-start gap-3 rounded-lg border px-3.5 py-3 ${ano ? 'border-gold/60 bg-raise' : 'border-line2 opacity-60'}`}>
              <span className={`text-[26px] leading-none ${ano ? '' : 'grayscale'}`} aria-hidden>{a.icon}</span>
              <div>
                <div className="text-[14px] font-semibold text-ink">{a.nome}</div>
                <div className="text-[12.5px] text-dim">{a.desc}</div>
                <div className={`mt-1 text-[11.5px] ${ano ? 'text-gold' : 'text-faint'}`}>{ano ? `Desbloqueada em ${ano}` : 'Bloqueada'}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
