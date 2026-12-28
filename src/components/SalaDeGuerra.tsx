/** Plano do draft por rodada e os avisos de alvo caindo. */
import { useMemo } from 'react';
import { projectedPicks } from '../game/livedraft';
import { candidatos, minhasEscolhas, rodadaDoPlano, type AlvoCaindo } from '../game/planoDraft';
import { useGame } from '../state/store';
import type { Player, Pos } from '../game/types';
import { PlayerLink } from './PlayerCard';
import { Panel, PosBadge } from './ui';

const POSICOES: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S'];
export function SalaDeGuerra() {
  const { st, dispatch } = useGame(), g = st.game!;
  const linhas = useMemo(() => { if (!g.draftClass.length) return []; const proj = projectedPicks(g); return minhasEscolhas(g).map(e => { const x = rodadaDoPlano(g, e.rodada), l = e.feita ? [] : candidatos(g, e.gerais[0], x?.pos, proj), alvo = g.draftClass.find(p => p.id === x?.alvo); return { e, x, alvo, proj, l: alvo && !l.includes(alvo) ? [alvo, ...l] : l }; }); }, [g]);
  if (!linhas.some(l => !l.e.feita)) return null;
  const vazio = linhas.every(l => !l.x);
  return (
    <Panel title="Sala de guerra" pad={false} right={<button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'PLANO_DRAFT' })}>{vazio ? 'Sugerir plano' : 'Refazer'}</button>}>
      {vazio && <p className="px-3.5 pt-3 text-[12.5px] text-dim">Escolha a posição e o alvo de cada rodada. Se um alvo cair, você recebe um aviso; se o relógio zerar, o scout segue o plano.</p>}
      <ul data-plano>{linhas.filter(l => !l.e.feita).map(({ e, x, alvo, proj, l }) => (
        <li key={e.rodada} className="border-b border-line2 px-3.5 py-2 text-[12.5px] last:border-0">
          <div className="mb-1 flex justify-between gap-2"><b className="text-ink">{e.rodada}ª rodada</b><span className="text-faint">{g.draftState ? e.gerais.map(n => `#${n}`).join(', ') : `${e.gerais.length} escolha${e.gerais.length > 1 ? 's' : ''}`}</span></div>
          <div className="flex gap-1.5">
            <select className="sel w-[74px] shrink-0" aria-label={`Posição da ${e.rodada}ª rodada`} value={x?.pos ?? ''} onChange={v => dispatch({ type: 'PLANO_DRAFT', rodada: e.rodada, pos: (v.target.value || undefined) as Pos | undefined })}><option value="">Pos.</option>{POSICOES.map(p => <option key={p}>{p}</option>)}</select>
            <select className="sel min-w-0 flex-1" aria-label={`Alvo da ${e.rodada}ª rodada`} value={alvo?.id ?? ''} onChange={v => dispatch({ type: 'PLANO_DRAFT', rodada: e.rodada, pos: x?.pos, alvo: v.target.value || undefined })}><option value="">Sem alvo</option>{l.map(p => <option key={p.id} value={p.id}>{p.nome} ({p.pos}, #{proj.get(p.id)})</option>)}</select>
          </div>
          {x?.alvo && !alvo && <p className="mt-1 text-blood">O alvo desta rodada já saiu.</p>}
        </li>))}</ul>
    </Panel>
  );
}

export function AvisosDoPlano({ caindo, plano, subir, onDraftar, onSubir }: { caindo: AlvoCaindo[]; plano: { p: Player; alvo: boolean } | null; /** escolha de agora, se dá para comprar */ subir?: number; onDraftar: (id: string) => void; onSubir: (idx: number) => void }) {
  if (!caindo.length && !plano) return null;
  return (
    <section className="panel px-5 py-3 text-[13px]" style={{ borderLeft: '4px solid var(--color-grass)' }} role="status" aria-label="Avisos da sala de guerra" data-avisos-plano>
      {plano && <div className="flex flex-wrap items-center gap-2"><span className="min-w-[180px] flex-1 text-dim">{plano.alvo ? 'Seu alvo está livre:' : 'Melhor nome da posição planejada:'} <PosBadge pos={plano.p.pos} /> <PlayerLink p={plano.p} /></span><button className="btn btn-sm btn-gold" onClick={() => onDraftar(plano.p.id)}>Draftar</button></div>}
      {caindo.filter(a => a.p.id !== plano?.p.id).slice(0, 3).map(a => (
        <div key={a.p.id} className="flex flex-wrap items-center gap-2 py-0.5"><span className="min-w-[180px] flex-1 text-dim"><b className="text-grass">Caindo:</b> <PosBadge pos={a.p.pos} /> <PlayerLink p={a.p} />, alvo da {a.rodada}ª rodada. Era #{a.proj} e ainda está livre na #{a.atual}.</span>
          {subir != null && <button className="btn btn-sm btn-ghost" onClick={() => onSubir(subir)}>Subir agora</button>}</div>))}
    </section>
  );
}
