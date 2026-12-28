import { qtd } from '../game/texto';
import { useGame } from '../state/store';
import { contrapropostasAtivas, MAX_TENTATIVAS } from '../game/agente';
import { fmtM } from '../game/season';
import { STRUCT_LABEL } from '../game/contracts';
import { Panel } from './ui';

/** Contrapropostas abertas dos agentes: aceitar fecha o contrato na hora. */
export function Contrapropostas({ onAjustar, embutido }: { onAjustar?: (playerId: string, offer: import('../game/types').ContractOffer) => boolean; embutido?: boolean } = {}) {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const lista = contrapropostasAtivas(g);
  if (!lista.length) return null;
  const linhas = lista.map(c => (
        <div key={c.playerId} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line2 px-4 py-2 text-[13px] last:border-b-0">
          <span className="tag whitespace-nowrap border-gold/60 text-gold">CONTRAPROPOSTA</span>
          <b className="min-w-[140px] flex-1 text-ink">{c.nome}</b>
          <span className="text-dim">{fmtM(c.offer.base)}/ano × {c.offer.years} · {STRUCT_LABEL[c.offer.structure].toLowerCase()}</span>
          <span className={c.tentativas >= MAX_TENTATIVAS - 1 ? 'text-blood' : 'text-faint'}>{qtd(MAX_TENTATIVAS - c.tentativas, 'tentativa')} antes de ele desistir</span>
          <span className="flex gap-1">
            <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'CONTRA', playerId: c.playerId, aceitar: true })}>Aceitar</button>
            {onAjustar && <button className="btn btn-sm btn-ghost" title="Leva os números do agente para a mesa de negociação abaixo" onClick={() => onAjustar(c.playerId, c.offer)}>Ajustar</button>}
            <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'CONTRA', playerId: c.playerId, aceitar: false })}>Descartar</button>
          </span>
        </div>
      ));
  if (embutido) return <>{linhas}</>;
  return (
    <Panel title="Contrapropostas dos agentes" pad={false} right={<span className="text-[12px] text-faint">valem até o fim da {g.settings.fase === 'OFF' ? 'fase' : 'semana'}</span>}>
      {linhas}
    </Panel>
  );
}

/** Aviso curto para outras telas: as contrapropostas vivem em Negociações. */
export function AvisoContrapropostas({ ir }: { ir: () => void }) {
  const { st } = useGame();
  const n = contrapropostasAtivas(st.game!).length;
  if (!n) return null;
  return (
    <div className="panel flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
      <span className="flex-1 text-dim"><b className="text-ink">{n} contraproposta{n > 1 ? 's' : ''}</b> de agente esperando resposta.</span>
      <button className="btn btn-sm btn-gold" onClick={ir}>Ver em Negociações »</button>
    </div>
  );
}
