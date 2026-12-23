import type { Player } from '../game/types';
import { riscoTag, tagSeguida, valorTag, valorTransicao } from '../game/holdout';
import { fmtM } from '../game/season';
import { useGame } from '../state/store';

const COR = { baixo: 'text-grass', medio: 'text-gold', alto: 'text-blood' } as const;
const NOME = { baixo: 'baixo', medio: 'médio', alto: 'alto' } as const;

/** Franchise tag com custo e risco de holdout antes de aplicar. pendente = contrato já encerrado (fase de renovações). */
export function TagBotao({ p, pendente, compacto }: { p: Player; pendente?: boolean; compacto?: boolean }) {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const usada = g.tagTemporada === g.settings.temporada;
  const valor = valorTag(g, p);
  const r = riscoTag(g, p);
  const titulo = usada ? 'A franchise tag já foi usada nesta offseason'
    : `1 ano por ${fmtM(valor)} (${tagSeguida(g, p) ? '2ª tag seguida: 120% do salário anterior' : `média dos 5 maiores salários de ${p.pos}`}). Risco de holdout no camp: ${NOME[r.nivel]} (${r.motivo}).`;
  const onClick = () => dispatch(pendente ? { type: 'TAG_PENDING', playerId: p.id } : { type: 'TAG', playerId: p.id });
  if (compacto) return (
    <button className="btn btn-sm btn-ghost" disabled={usada} title={titulo} onClick={onClick}>
      Tag {fmtM(valor)} <span className={COR[r.nivel]}>· risco {NOME[r.nivel]}</span>
    </button>
  );
  const vt = valorTransicao(g, p);
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className="flex flex-wrap gap-1.5">
        <button className="btn" disabled={usada} title={titulo} onClick={onClick}>Franchise tag · {fmtM(valor)}</button>
        <button className="btn btn-ghost" disabled={usada}
          title={usada ? 'A tag já foi usada nesta offseason' : `1 ano por ${fmtM(vt)} (média dos 10 maiores salários de ${p.pos}). Outros times podem fazer offer sheet na Free Agency: você iguala ou ele sai sem compensação.`}
          onClick={() => dispatch(pendente ? { type: 'TAG_PENDING', playerId: p.id, transicao: true } : { type: 'TAG', playerId: p.id, transicao: true })}>Tag de transição · {fmtM(vt)}</button>
      </span>
      <span className="font-mono text-[11px] text-faint">Risco de holdout: <b className={COR[r.nivel]}>{NOME[r.nivel]}</b> · {r.motivo}</span>
    </span>
  );
}
