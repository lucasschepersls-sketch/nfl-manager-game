import type { GameState } from '../game/types';
import { publicoDesfile } from '../game/desfile';
import { playersOf, teamById } from '../game/season';
import { TeamCrest } from './ui';

const PREDIOS = [[0, 70], [46, 104], [96, 58], [150, 122], [206, 84], [258, 140], [318, 92], [372, 66], [420, 128], [480, 78], [532, 110], [586, 62], [640, 118], [698, 86], [752, 100]];
const papel = Array.from({ length: 90 }, (_, i) => ({ x: (i * 137.5) % 800, y: (i * 61.8) % 175, r: (i * 47) % 180, c: i % 3 }));

/** Fim de ano do campeão: o ônibus aberto passa pela cidade. */
export function Desfile({ g }: { g: GameState }) {
  const ano = g.settings.temporada; if ((g.offPhase ?? 1) !== 1 || g.campeoes.find(c => c.temporada === ano)?.teamId !== g.userTeam) return null;
  const t = teamById(g, g.userTeam), titulos = g.campeoes.filter(c => c.teamId === t.id).length;
  const heroi = playersOf(g, t.id).filter(p => p.status !== 'PS').sort((a, b) => b.ovr - a.ovr)[0];
  return (
    <section className="panel overflow-hidden" data-desfile>
      <div className="relative">
        <svg viewBox="0 0 800 220" preserveAspectRatio="xMidYMax slice" className="block h-[170px] w-full sm:h-[220px]" role="img" aria-label={`Desfile do título em ${t.cidade}`}>
          <rect width="800" height="220" fill={t.cor} />
          <rect width="800" height="220" fill="#fff" opacity=".16" />
          {PREDIOS.map(([x, a], i) => <g key={i}><rect x={x} y={178 - a} width={44} height={a} fill="#000" opacity={i % 2 ? 0.3 : 0.4} />{[...Array(Math.floor(a / 18))].map((_, j) => <rect key={j} x={x + 8 + (j % 2) * 16} y={186 - a + j * 15} width="7" height="7" fill="#ffe9a8" opacity=".55" />)}</g>)}
          <rect y="178" width="800" height="42" fill="#2b2d33" />
          <g transform="translate(300 112)">
            {[24, 52, 80, 108, 136, 164].map((x, i) => <g key={x}><circle cx={x} cy={i % 2 ? 0 : -5} r="7" fill={['#8d5a3b', '#e0b08c', '#5e3b28'][i % 3]} /><path d={`M${x - 9} 24 v-12 q9 -8 18 0 v12 Z`} fill={i % 2 ? '#fff' : t.cor2} /><path d={`M${x + 7} 13 L${x + 13} ${i % 2 ? -12 : -16}`} stroke={i % 2 ? '#fff' : t.cor2} strokeWidth="4" strokeLinecap="round" /></g>)}
            <rect y="22" width="200" height="54" rx="6" fill={t.cor} stroke="#fff" strokeWidth="3" /><rect y="36" width="200" height="8" fill={t.cor2} />
            <text x="100" y="66" textAnchor="middle" fontSize="19" fontWeight="800" fill="#fff" stroke="rgba(0,0,0,.45)" strokeWidth="3" paintOrder="stroke">CAMPEÕES {ano}</text>
            <circle cx="40" cy="80" r="12" fill="#111" stroke="#bbb" strokeWidth="3" /><circle cx="160" cy="80" r="12" fill="#111" stroke="#bbb" strokeWidth="3" />
          </g>
          {[...Array(40)].map((_, i) => <path key={i} d={`M${i * 21 - 8} 222 v-13 a8 8 0 0 1 16 0 v13 Z`} fill={i % 3 ? '#15161a' : t.cor2} />)}
          {papel.map((p, i) => <rect key={i} x={p.x} y={p.y} width="7" height="3.5" transform={`rotate(${p.r} ${p.x} ${p.y})`} fill={[t.cor2, '#fff', '#ffd84d'][p.c]} />)}
        </svg>
      </div>
      <div className="flex flex-wrap items-center gap-4 px-5 py-4">
        <TeamCrest {...t} size={52} />
        <div className="min-w-[220px] flex-1">
          <h2 className="font-disp text-[24px] font-extrabold leading-tight">{t.cidade} para por causa do título</h2>
          <p className="mt-1 text-[13px] text-dim">Cerca de <b className="text-ink">{publicoDesfile(g, ano).toLocaleString('pt-BR')}</b> pessoas foram às ruas{heroi ? <> ver {heroi.nome} e companhia passarem de ônibus aberto</> : ''}.{titulos > 1 ? ` É o ${titulos}º título da franquia na sua liga.` : ''}</p>
        </div>
      </div>
    </section>
  );
}
