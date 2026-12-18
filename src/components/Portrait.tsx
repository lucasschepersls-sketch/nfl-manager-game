import { useMemo } from 'react';
import { useGame } from '../state/store';
import type { Player } from '../game/types';
import { portraitDataUrl } from '../game/portrait';
import idx from '../game/portraits.json';

const REAL = idx as unknown as { n: number; cols: number; index: Record<string, [string, number]> };
/** ids dos jogadores criados a partir dos elencos reais */
const isReal = (id: string) => /^r(\d|fa2-)/.test(id);

/** Retrato em pixel art: foto real pixelada quando existe; senão um rosto gerado com a camisa do time. */
export function Portrait({ p, size = 40, className = '' }: { p: Pick<Player, 'id' | 'nome' | 'teamId'>; size?: number; className?: string }) {
  const { st } = useGame();
  const team = p.teamId ? st.game?.teams.find(t => t.id === p.teamId) : undefined;
  const real = isReal(p.id) ? REAL.index[p.nome] : undefined;
  const gerado = useMemo(() => (real ? '' : portraitDataUrl(p.id, team?.cor, team?.cor2)), [real, p.id, team?.cor, team?.cor2]);
  const box = {
    width: size, height: size, imageRendering: 'pixelated' as const,
    background: team ? `linear-gradient(180deg, ${team.cor}33, ${team.cor}10)` : 'rgb(var(--ink-rgb) / 0.06)',
  };
  return (
    <span className={`portrait inline-block shrink-0 overflow-hidden rounded-md border border-line align-middle ${className}`} style={box} aria-hidden="true">
      {real ? (
        <span className="block h-full w-full" style={{
          backgroundImage: `url(${import.meta.env.BASE_URL}portraits/${real[0]}.png)`,
          backgroundSize: `${REAL.cols * size}px auto`,
          backgroundPosition: `-${(real[1] % REAL.cols) * size}px -${Math.floor(real[1] / REAL.cols) * size}px`,
          imageRendering: 'pixelated',
        }} />
      ) : gerado ? <img src={gerado} width={size} height={size} alt="" style={{ imageRendering: 'pixelated' }} /> : null}
    </span>
  );
}
