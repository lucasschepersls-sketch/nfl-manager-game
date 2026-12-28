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
      <label className="flex items-center justify-between gap-2 text-[12.5px] text-dim">Cláusula de corte
        <select className="sel" value={atual ?? 0} onChange={e => onChange(+e.target.value || undefined)}>
          <option value={0}>Nenhuma</option>
          {opcoes.map(n => <option key={n} value={n}>Saída livre após o ano {n}</option>)}
        </select></label>
      <p className="mt-1 text-[11px] text-faint">
        {atual
          ? `O bônus entra no cap só até o ano ${atual} (${c.capHits.slice(0, atual).map(fmtM).join(', ')}). Depois disso, cortar não deixa dead cap. O agente conta a cláusula como ${fmtM(custo)}/ano a menos.`
          : 'Anos finais sem garantia: cortar depois deles não deixa dead cap, mas o agente pede mais em troca.'}
      </p>
    </div>
  );
}
