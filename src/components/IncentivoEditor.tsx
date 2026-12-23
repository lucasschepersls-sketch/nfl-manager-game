import type { IncentivoTipo, Player } from '../game/types';
import { INCENTIVO_MAX_PCT, chancePercebida, textoIncentivo, tiposIncentivo } from '../game/incentivos';
import { fmtM } from '../game/season';

/** Incentivo por desempenho na proposta: não conta no cap agora; só paga se o jogador bater a meta. */
export function IncentivoEditor({ p, base, valor, onChange }: {
  p: Player; base: number; valor?: { tipo: IncentivoTipo; valor: number };
  onChange: (v: { tipo: IncentivoTipo; valor: number } | undefined) => void;
}) {
  const tipos = tiposIncentivo(p.pos);
  const tipo = valor?.tipo ?? tipos[0];
  const max = Math.max(1, Math.round(base * INCENTIVO_MAX_PCT * 2) / 2);
  const v = Math.min(valor?.valor ?? 0, max);
  return (
    <div className="mt-3">
      <div className="mb-1 flex justify-between font-mono text-[11.5px] text-dim"><span>Incentivo por desempenho</span><b className="text-ink">{v > 0 ? `${fmtM(v)}/ano` : 'nenhum'}</b></div>
      <input type="range" min={0} max={max} step={0.5} value={v} className="w-full" aria-label="Valor do incentivo"
        onChange={e => { const n = +e.target.value; onChange(n > 0 ? { tipo, valor: n } : undefined); }} />
      {v > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {tipos.map(t => (
            <button key={t} type="button" className={`btn btn-sm ${t === tipo ? 'btn-gold' : 'btn-ghost'}`} onClick={() => onChange({ tipo: t, valor: v })}>
              {textoIncentivo(p.pos, t)}
            </button>
          ))}
        </div>
      )}
      <p className="mt-1 text-[11px] text-faint">
        {v > 0 ? `Não conta no cap agora. Se ele bater a meta, você paga no fim da temporada e o valor entra no cap do ano seguinte. Ele acha que tem ${Math.round(chancePercebida(p, tipo) * 100)}% de chance.`
          : 'Troque salário garantido por bônus atrelado a metas: o jogador valoriza, o cap agradece.'}
      </p>
    </div>
  );
}
