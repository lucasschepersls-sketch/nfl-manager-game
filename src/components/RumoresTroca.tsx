/** Quem o jornal diz estar disponível e quem do seu elenco pediu para sair. */
import type { GameState } from '../game/types';
import { rumoresAtivos } from '../game/mercadoRumores';
import { custoNegar, pedidosVivos } from '../game/pedidoTroca';
import { fmtM } from '../game/season';
import { useGame } from '../state/store';
import { PlayerLink } from './PlayerCard';
import { Ovr, PosBadge, TeamCrest, TimeSigla } from './ui';

export function RumoresTroca({ g, onMontar }: { g: GameState; onMontar: (teamId: string, playerId: string) => void }) {
  const l = rumoresAtivos(g); if (!l.length) return null;
  return (
    <div className="panel px-3 py-3" data-rumores-troca>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-3 text-[13px]"><b className="text-ink">Rumores de troca</b><span className="text-faint">fonte forte costuma acertar; fonte fraca erra mais do que acerta</span></div>
      <ul>{l.map(r => { const p = g.players.find(x => x.id === r.playerId)!, t = g.teams.find(x => x.id === r.teamId)!; return (
        <li key={r.playerId} className="flex items-center gap-2 border-t border-line2 py-1.5 text-[12.5px]"><TeamCrest {...t} size={20} /><PosBadge pos={p.pos} /><Ovr v={p.ovr} />
          <span className="min-w-0 flex-1"><PlayerLink p={p} className="block max-w-full truncate" /><span className="block text-[11.5px] text-faint">{p.idade} anos, {fmtM(p.salario)}, <span className={r.forte ? 'text-grass' : ''}>fonte {r.forte ? 'forte' : 'fraca'}</span></span></span>
          <button className="btn btn-sm btn-ghost" aria-label={`Montar troca por ${p.nome}`} onClick={() => onMontar(t.id, p.id)}>Montar</button></li>); })}</ul>
    </div>
  );
}

const ESTADO = { aberto: 'espera sua resposta', aceito: 'você está procurando uma troca', negado: 'você negou, mas o pedido continua', retirado: '' } as const;
/** Pedidos de troca do seu elenco. Com `so`, mostra só o desse jogador (cartão). */
export function PedidosTroca({ g, so }: { g: GameState; so?: string }) {
  const { dispatch } = useGame(), l = pedidosVivos(g).filter(p => !so || p.id === so); if (!l.length) return null;
  return (
    <div className={so ? 'border-b border-line2 px-5 py-2 text-[12.5px]' : 'panel border-l-2 border-l-blood px-3 py-3 text-[12.5px]'} data-pedidos-troca>
      {!so && <b className="text-[13px] text-ink">Pedidos de troca</b>}
      <ul>{l.map(p => { const pd = p.pedidoTroca!; return (
        <li key={p.id} className={so ? '' : 'mt-1 border-t border-line2 pt-2'}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">{so ? <b className="text-blood">Pediu para ser trocado</b> : <><PosBadge pos={p.pos} /><PlayerLink p={p} /><Ovr v={p.ovr} /></>}<span className="text-dim">{pd.motivo}; {ESTADO[pd.estado]}</span>
            <span className="ml-auto flex gap-1.5">{pd.estado !== 'aceito' && <button className="btn btn-sm btn-gold" title="Entra no bloco; os times que ele quer ligam primeiro" onClick={() => dispatch({ type: 'PEDIDO_TROCA', playerId: p.id, negar: false })}>Procurar troca</button>}{pd.estado === 'aberto' && <button className="btn btn-sm btn-ghost" title={`Moral −${custoNegar(p)}, e o grupo sente`} onClick={() => dispatch({ type: 'PEDIDO_TROCA', playerId: p.id, negar: true })}>Negar</button>}</span></div>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1"><span className="text-faint">Quer ir para</span>{pd.destinos.map(d => <span key={d.teamId} className="inline-flex items-center gap-1.5"><b className="text-ink"><TimeSigla t={g.teams.find(t => t.id === d.teamId)} /></b><span className="text-dim">{d.motivo}</span></span>)}</div>
        </li>); })}</ul>
    </div>
  );
}
