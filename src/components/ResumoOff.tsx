import { useMemo } from 'react';
import { useGame } from '../state/store';
import { resumoDaOffseason, type Movimento } from '../game/resumoOff';
import { PlayerLink } from './PlayerCard';
import { PosBadge } from './ui';

const Delta = ({ de, para, sufixo = '' }: { de: number; para: number; sufixo?: string }) => { const d = para - de; return <span className={d > 0 ? 'text-grass' : d < 0 ? 'text-blood' : 'text-faint'}>{d > 0 ? `+${d}` : d < 0 ? `−${-d}` : 'igual'}{d ? sufixo : ''}</span>; };

/** Uma linha para o título recolhido. */
export function frasesOff(r: NonNullable<ReturnType<typeof resumoDaOffseason>>): string {
  const d = r.agora.forca - r.antes.forca;
  return `Força ${r.antes.forca} → ${r.agora.forca}${d ? ` (${d > 0 ? '+' : '−'}${Math.abs(d)})` : ''}, ${r.chegaram.length} chegaram e ${r.sairam.length} saíram`;
}

/** Quem saiu, quem chegou e o que mudou em cada posição desde o fim da temporada. */
export function ResumoOff() {
  const g = useGame().st.game!, r = useMemo(() => resumoDaOffseason(g), [g]);
  if (!r) return null;
  const lista = (titulo: string, l: Movimento[]) => (
    <div className="min-w-0"><div className="mb-1 text-[12px] text-faint">{titulo} ({l.length})</div>
      <ul className="space-y-1 text-[13px]">{l.slice(0, 7).map(p => { const x = g.players.find(y => y.id === p.id) ?? g.faPool.find(y => y.id === p.id); return (
        <li key={p.id} className="flex items-center gap-2"><PosBadge pos={p.pos} /><span className="min-w-0 truncate">{x ? <PlayerLink p={x} /> : p.nome}</span><b className="tabular-nums text-ink">{p.ovr}</b><span className="ml-auto whitespace-nowrap text-[12px] text-dim">{p.onde}</span></li>); })}
        {l.length > 7 && <li className="text-faint">e mais {l.length - 7}</li>}{!l.length && <li className="text-faint">Ninguém.</li>}</ul></div>
  );
  return (
    <div className="grid gap-x-8 gap-y-4 px-4 py-3 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.2fr]" data-resumo-off>
      <p className="text-[13px] text-dim md:col-span-2 xl:col-span-3">Força do time: <b className="text-ink">{r.antes.forca}</b> ({r.antes.lugar}ª da liga) no fim de {r.ano}, <b className="text-ink">{r.agora.forca}</b> ({r.agora.lugar}ª) agora. Conta também quem evoluiu ou envelheceu.</p>
      {lista('Chegaram', r.chegaram)}{lista('Saíram', r.sairam)}
      <div className="min-w-0 md:col-span-2 xl:col-span-1"><div className="mb-1 text-[12px] text-faint">Titulares por posição</div>
        <table className="w-full text-[13px]"><thead className="sr-only"><tr><th>Posição</th><th>Média</th><th>Mudança</th><th>Lugar na liga</th></tr></thead>
          <tbody>{r.posicoes.map(p => <tr key={p.pos}><td className="py-0.5"><PosBadge pos={p.pos} /></td><td className="tabular-nums text-dim">{p.de.media} → <b className="text-ink">{p.para.media}</b></td><td className="tabular-nums"><Delta de={p.de.media} para={p.para.media} /></td><td className="text-right tabular-nums text-dim">{p.para.lugar}º na liga</td></tr>)}</tbody></table></div>
    </div>
  );
}
