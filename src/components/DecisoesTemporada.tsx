/** Suas decisões em campo somadas na temporada: em que tipo de chamada você acerta mais. */
import { useState } from 'react';
import { useGame } from '../state/store';

const sinal = (v: number, casas = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(casas).replace('.', ',')}`;
export function DecisoesTemporada({ titulo }: { titulo?: boolean }) {
  const { st } = useGame();
  const anos = st.game?.decisoesAnos ?? [];
  const [ano, setAno] = useState<number | null>(null);
  const a = anos.find(x => x.ano === ano) ?? anos[anos.length - 1];
  if (!a) return titulo ? null : <p className="text-[13px] text-faint">Jogue partidas nos modos Críticos ou Completo para ver em que tipo de chamada você acerta mais.</p>;
  const l = Object.entries(a.grupos).map(([nome, g]) => ({ nome, ...g, media: g.soma / g.n })).sort((x, y) => y.media - x.media);
  const firmes = l.filter(x => x.n >= 5), melhor = firmes[0], pior = firmes[firmes.length - 1];
  return (
    <div data-decisoes-ano>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        {titulo && <h4 className="text-[13px] font-semibold text-dim">Na temporada</h4>}
        {anos.length > 1 && <select className="sel" aria-label="Temporada das decisões" value={a.ano} onChange={e => setAno(Number(e.target.value))}>{[...anos].reverse().map(x => <option key={x.ano} value={x.ano}>{x.ano}</option>)}</select>}
        <span className="text-[12px] text-faint">{a.ano}, {a.jogos} {a.jogos === 1 ? 'jogo' : 'jogos'}</span>
      </div>
      <div className="overflow-x-auto"><table className="tbl">
        <thead><tr><th>Tipo de chamada</th><th className="num">Vezes</th><th className="num">Ajudaram</th><th className="num">Custaram</th><th className="num" title="Pontos percentuais na chance de vitória, por chamada">Média</th></tr></thead>
        <tbody>{l.map(x => <tr key={x.nome}><td>{x.nome}</td><td className="num">{x.n}</td><td className="num">{x.boas}</td><td className="num">{x.ruins}</td>
          <td className={`num font-semibold ${x.media >= 0.5 ? 'text-grass' : x.media <= -0.5 ? 'text-blood' : ''}`}>{sinal(x.media, 1)}</td></tr>)}</tbody>
      </table></div>
      <p className="mt-2 text-[12.5px] text-dim">{!melhor ? 'Com 5 chamadas do mesmo tipo, dá para dizer onde você acerta mais.'
        : melhor === pior || melhor.media <= 0 ? `Nenhum tipo de chamada com 5 ou mais tentativas está rendendo acima do esperado.` : `Você acerta mais em ${melhor.nome.replace(/^[A-Z]/, c => c.toLowerCase())}.${pior.media < 0 ? ` Onde mais custa: ${pior.nome.replace(/^[A-Z]/, c => c.toLowerCase())}.` : ''}`}</p>
    </div>
  );
}
