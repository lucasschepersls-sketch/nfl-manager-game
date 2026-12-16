import { useGame } from '../state/store';
import { playersOf, teamById } from '../game/season';
import { DEF_FORMS, OFF_FORMS, startersFor } from '../game/data';
import { Panel, PosBadge, Ovr } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import type { DefForm, OffForm, Player, Pos } from '../game/types';

type Spot = [Pos, number, number, number]; // posição, índice no depth chart, x%, y%

const OL: Spot[] = [30, 40, 50, 60, 70].map((x, i) => ['OL', i, x, 22] as Spot);
const OFF_SPOTS: Record<OffForm, Spot[]> = {
  '11': [['WR', 0, 7, 22], ['WR', 1, 93, 22], ['WR', 2, 86, 44], ...OL, ['TE', 0, 80, 24], ['QB', 0, 50, 44], ['RB', 0, 50, 72]],
  '12': [['WR', 0, 7, 22], ['WR', 1, 93, 22], ...OL, ['TE', 0, 80, 24], ['TE', 1, 20, 24], ['QB', 0, 50, 44], ['RB', 0, 50, 72]],
  '21': [['WR', 0, 7, 22], ['WR', 1, 93, 22], ...OL, ['TE', 0, 80, 24], ['QB', 0, 50, 42], ['RB', 1, 50, 63], ['RB', 0, 50, 84]],
};
const SEC: Spot[] = [['CB', 0, 7, 74], ['CB', 1, 93, 74], ['S', 0, 33, 20], ['S', 1, 67, 20]];
const DEF_SPOTS: Record<DefForm, Spot[]> = {
  '43': [['DL', 0, 35, 76], ['DL', 1, 45, 76], ['DL', 2, 55, 76], ['DL', 3, 65, 76], ['LB', 0, 50, 48], ['LB', 1, 30, 50], ['LB', 2, 70, 50], ...SEC],
  '34': [['DL', 0, 50, 76], ['DL', 1, 38, 76], ['DL', 2, 62, 76], ['LB', 0, 42, 48], ['LB', 1, 58, 48], ['LB', 2, 22, 70], ['LB', 3, 78, 70], ...SEC],
  nickel: [['DL', 0, 35, 76], ['DL', 1, 45, 76], ['DL', 2, 55, 76], ['DL', 3, 65, 76], ['LB', 0, 42, 50], ['LB', 1, 58, 50], ['CB', 2, 82, 56], ...SEC],
};
const OFF_POS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL'];
const DEF_POS: Pos[] = ['DL', 'LB', 'CB', 'S'];

const lastName = (n: string) => n.split(' ').slice(1).join(' ') || n;

/** Mesma ordem que o motor usa: titulares saudáveis primeiro, depois reservas, por nota. */
function depthOf(roster: Player[], pos: Pos) {
  return roster.filter(p => p.pos === pos && p.status !== 'PS')
    .sort((a, b) => (a.lesao > 0 ? 1 : 0) - (b.lesao > 0 ? 1 : 0)
      || (a.status === b.status ? b.ovr - a.ovr : a.status === 'TIT' ? -1 : 1));
}

export function DepthChartScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const roster = playersOf(g, t.id);
  const ataque = t.tactics.ataque ?? '11';
  const defesa = t.tactics.defesa ?? '43';
  const slots = startersFor(t.tactics);

  const promote = (p: Player) => {
    const atual = depthOf(roster, p.pos).filter(x => x.status === 'TIT');
    const vagas = slots[p.pos] ?? 1;
    if (atual.length >= vagas) dispatch({ type: 'SET_STATUS', playerId: atual[atual.length - 1].id, status: 'RES' });
    dispatch({ type: 'SET_STATUS', playerId: p.id, status: 'TIT' });
  };

  const Field = ({ spots, label }: { spots: Spot[]; label: string }) => (
    <div className="overflow-x-auto">
      <div className="depth-field relative min-w-[620px]" style={{ height: 290 }} role="img" aria-label={label}>
        <div className="absolute inset-x-0 border-t-2 border-dashed border-gold/50" style={{ top: spots === OFF_SPOTS[ataque] ? '11%' : '89%' }} />
        {spots.map(([pos, i, x, y]) => {
          const p = depthOf(roster, pos)[i];
          return (
            <div key={`${pos}${i}`} className="depth-spot absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}
              title={p ? `${p.nome} · ${pos} · ${p.ovr}${p.lesao ? ' · lesionado' : ''}` : `${pos} vazio`}>
              <div className="flex items-center justify-between gap-1"><PosBadge pos={pos} />{p && <Ovr v={p.ovr} />}</div>
              <div className={`mt-0.5 truncate text-[11.5px] ${p?.lesao ? 'text-blood line-through' : 'text-ink'}`}>{p ? lastName(p.nome) : 'vazio'}</div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const Depth = ({ posList }: { posList: Pos[] }) => (
    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {posList.map(pos => {
        const lista = depthOf(roster, pos);
        const vagas = slots[pos] ?? 1;
        const tit = lista.filter(p => p.status === 'TIT').length;
        return (
          <div key={pos} className="rounded-md border border-line2 bg-panel2 p-2">
            <div className="mb-1 flex items-center justify-between">
              <PosBadge pos={pos} />
              <span className={`text-[11.5px] ${tit === vagas ? 'text-faint' : 'text-blood'}`}>{tit}/{vagas} titulares</span>
            </div>
            <ol className="space-y-0.5">
              {lista.map((p, i) => (
                <li key={p.id} className={`flex items-center gap-2 text-[12.5px] ${i < vagas ? 'font-semibold text-ink' : 'text-dim'}`}>
                  <span className="w-4 text-right font-mono text-faint">{i + 1}</span>
                  <span className={`flex-1 truncate ${p.lesao ? 'text-blood' : ''}`}><PlayerLink p={p} />{p.lesao ? ` (${p.lesao} sem.)` : ''}</span>
                  <Ovr v={p.ovr} />
                  {p.status !== 'TIT' && !p.lesao
                    ? <button className="btn btn-ghost !px-2 !py-0.5 text-[11px]" onClick={() => promote(p)} aria-label={`Promover ${p.nome} a titular`}>Subir</button>
                    : <span className="w-[46px]" />}
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );

  const Picker = <K extends string>({ forms, value, onPick }: { forms: Record<K, { label: string; desc: string }>; value: K; onPick: (k: K) => void }) => (
    <div className="grid gap-2 sm:grid-cols-3">
      {(Object.keys(forms) as K[]).map(k => (
        <button key={k} aria-pressed={value === k} disabled={value === k}
          className={`btn flex-col items-start text-left ${value === k ? 'btn-gold' : 'btn-ghost'}`}
          onClick={() => onPick(k)}>
          <b className="text-[14px]">{forms[k].label}</b>
          <span className="text-[11.5px] font-normal opacity-85">{forms[k].desc}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[640px] text-[13px] text-dim">
          A formação define quantos titulares cada posição leva a campo. Trocar a formação remonta o depth chart com os melhores saudáveis.
        </p>
        <button className="btn btn-gold" onClick={() => dispatch({ type: 'AUTO_DEPTH' })}>Montar com os melhores</button>
      </div>
      <Panel title="Ataque">
        <Picker forms={OFF_FORMS} value={ataque} onPick={k => dispatch({ type: 'FORMATION', ataque: k })} />
        <div className="mt-4"><Field spots={OFF_SPOTS[ataque]} label={`Formação ofensiva ${OFF_FORMS[ataque].label}`} /></div>
        <Depth posList={OFF_POS} />
      </Panel>
      <Panel title="Defesa">
        <Picker forms={DEF_FORMS} value={defesa} onPick={k => dispatch({ type: 'FORMATION', defesa: k })} />
        <div className="mt-4"><Field spots={DEF_SPOTS[defesa]} label={`Formação defensiva ${DEF_FORMS[defesa].label}`} /></div>
        <Depth posList={DEF_POS} />
      </Panel>
    </div>
  );
}
