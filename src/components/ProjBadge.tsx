/** Escolha geral projetada pelo board de consenso (#12 · R1). Verde quando o prospecto está caindo. */
export function ProjBadge({ proj, atual }: { proj?: number; atual?: number }) {
  if (!proj) return <span className="text-faint">—</span>;
  const round = Math.min(7, Math.ceil(proj / 32));
  const caindo = atual != null && atual > proj + Math.max(4, Math.round(proj * 0.15));
  const fora = proj > 224;
  return (
    <span className="whitespace-nowrap" title={fora ? 'Projeção: não draftado' : `Projeção do consenso: ${proj}ª escolha geral, ${round}ª rodada${caindo ? `. Está caindo: a escolha atual é a ${atual}ª` : ''}`}>
      {fora ? <span className="text-faint">UDFA</span> : <>
        <b className={caindo ? 'text-grass' : 'text-ink'}>#{proj}</b>
        <span className="ml-1 text-[11px] text-faint">R{round}</span>
        {caindo && <span className="ml-1 text-[11px] font-semibold text-grass">caindo</span>}
      </>}
    </span>
  );
}
