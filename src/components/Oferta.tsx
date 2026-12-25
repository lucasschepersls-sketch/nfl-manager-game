import { useMemo } from 'react';
import type { ContractOffer, ContractStructure, Player } from '../game/types';
import { bonusPadrao, propostasProntas, STRUCT_DESC, STRUCT_LABEL } from '../game/contracts';
import { fmtM } from '../game/season';
import { IncentivoEditor } from './IncentivoEditor';
import { SaidaEditor } from './SaidaEditor';

/** O nome vem da chance, não da ordem: com pouco teto, a melhor oferta possível pode ser ruim. */
const nomeDaChance = (v: number) => (v >= 85 ? 'Segura' : v >= 65 ? 'Equilibrada' : v >= 48 ? 'Arriscada' : 'Máximo do teto');
export const corChance = (v: number) => (v >= 70 ? 'var(--color-grass)' : v >= 40 ? 'var(--color-gold)' : 'var(--color-blood)');
const anosTxt = (n: number) => `${n} ano${n > 1 ? 's' : ''}`;

/** Montar a oferta: três propostas prontas, anos e salário. O resto é opcional e fica recolhido. */
export function MontarOferta({ p, offer, onChange, pedido, chance, maxBase, maxAnos = 5, comBonus = true }: {
  p: Player; offer: ContractOffer; onChange: (o: ContractOffer) => void;
  pedido: { anos: number; aav: number; structure: ContractStructure };
  chance: (o: ContractOffer) => number; maxBase: number; maxAnos?: number; comBonus?: boolean;
}) {
  const teto = Math.max(1, Math.round(maxBase * 10) / 10);
  const muda = (x: Partial<ContractOffer>) => { const o = { ...offer, ...x }; onChange({ ...o, bonus: comBonus ? bonusPadrao(o) : 0, saidaApos: o.saidaApos && o.saidaApos < o.years ? o.saidaApos : undefined }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prontas = useMemo(() => propostasProntas(pedido, chance, teto, comBonus), [p, pedido.aav, pedido.anos, teto, comBonus]);
  const finos = [offer.structure !== pedido.structure && STRUCT_LABEL[offer.structure].toLowerCase(), offer.incentivo && 'incentivo', offer.saidaApos && 'cláusula de corte'].filter(Boolean);
  return (
    <div data-oferta>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Propostas prontas">
        {prontas.map(o => { const on = o.base === offer.base && o.years === offer.years && !finos.length, c = chance(o); return (
          <button key={o.base} type="button" aria-pressed={on} onClick={() => onChange(o)} className={`border px-2 py-2 text-left ${on ? 'border-gold bg-raise' : 'border-line hover:bg-raise/40'}`}>
            <span className="block text-[12px] text-dim">{nomeDaChance(c)}</span>
            <span className="block text-[15px] font-bold leading-tight text-ink">{fmtM(o.base)}</span>
            <span className="block text-[11.5px]"><b style={{ color: corChance(c) }}>{c}%</b> <span className="text-faint">de aceitar</span></span>
          </button>); })}
      </div>
      <label className="mt-4 block">
        <span className="mb-1 flex justify-between text-[13px] text-dim"><span>Salário por ano <span className="text-faint">(pede {fmtM(pedido.aav)})</span></span><b className="text-[16px] text-ink">{fmtM(offer.base)}</b></span>
        <input type="range" min={0.8} max={teto} step={0.1} aria-label="Salário base por ano" value={Math.min(offer.base, teto)} className="w-full" onChange={e => muda({ base: +e.target.value })} />
      </label>
      <label className="mt-3 block">
        <span className="mb-1 flex justify-between text-[13px] text-dim"><span>Duração <span className="text-faint">(pede {anosTxt(pedido.anos)})</span></span><b className="text-[16px] text-ink">{anosTxt(offer.years)}</b></span>
        <input type="range" min={1} max={maxAnos} step={1} aria-label="Anos de contrato" value={Math.min(offer.years, maxAnos)} className="w-full" onChange={e => muda({ years: +e.target.value })} />
      </label>
      <details className="mt-3 border-t border-line2 pt-2" data-ajustes>
        <summary className="cursor-pointer text-[12.5px] text-dim">Ajustes finos{finos.length ? `: ${finos.join(', ')}` : ' (opcional)'}</summary>
        <div className="mt-2 text-[12.5px] text-dim">Quando pagar</div>
        <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-label="Quando pagar">
          {(['FRONT', 'BALANCED', 'BACK'] as ContractStructure[]).map(s => (
            <button key={s} type="button" aria-pressed={offer.structure === s} title={STRUCT_DESC[s]} className={`btn btn-sm ${offer.structure === s ? 'btn-gold' : 'btn-ghost'}`} onClick={() => muda({ structure: s })}>{STRUCT_LABEL[s]}</button>))}
        </div>
        <p className="mt-1 text-[11px] text-faint">{STRUCT_DESC[offer.structure]}</p>
        <IncentivoEditor p={p} base={offer.base} valor={offer.incentivo} onChange={incentivo => muda({ incentivo })} />
        <SaidaEditor offer={offer} onChange={saidaApos => muda({ saidaApos })} />
      </details>
    </div>
  );
}
