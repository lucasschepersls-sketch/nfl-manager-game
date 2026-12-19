import type { ContractOffer } from '../game/types';
import { custoSaida, makeContract } from '../game/contracts';
import { fmtM } from '../game/season';

/** Cláusula de corte: anos finais sem garantia. Cortar depois da saída não deixa dead cap; o agente desconta isso da oferta. */
export function SaidaEditor({ offer, onChange }: { offer: ContractOffer; onChange: (saidaApos: number | undefined) => void }) {
  if (offer.years < 2) return null;
  const atual = offer.saidaApos && offer.saidaApos < offer.years ? offer.saidaApos : undefined;
  const opcoes = Array.from({ length: offer.years - 1 }, (_, i) => i + 1);
  const custo = custoSaida({ ...offer, saidaApos: atual });
  const c = makeContract({ ...offer, saidaApos: atual });
  return (
    <div className="mt-3">
      <div className="mb-1 flex justify-between font-mono text-[11.5px] text-dim">
        <span>Cláusula de corte</span>
        <b className="text-ink">{atual ? `saída livre após o ano ${atual}` : 'nenhuma'}</b>
      </div>
      <div className="flex flex-wrap gap-1">
        <button type="button" className={`btn btn-sm ${!atual ? 'btn-gold' : 'btn-ghost'}`} onClick={() => onChange(undefined)}>Sem cláusula</button>
        {opcoes.map(n => (
          <button key={n} type="button" className={`btn btn-sm ${atual === n ? 'btn-gold' : 'btn-ghost'}`} onClick={() => onChange(n)}>Após o ano {n}</button>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-faint">
        {atual
          ? `O bônus entra no cap só até o ano ${atual} (${c.capHits.slice(0, atual).map(fmtM).join(', ')}). Depois disso, cortar não deixa dead cap. O agente conta a cláusula como ${fmtM(custo)}/ano a menos.`
          : 'Anos finais sem garantia: cortar depois deles não deixa dead cap, mas o agente pede mais em troca.'}
      </p>
    </div>
  );
}
