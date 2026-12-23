/** Quantos jogadores você tem em cada posição e onde falta gente: acompanha as assinaturas e as escolhas do draft. */
import { useMemo, useState } from 'react';
import type { GameState, Pos } from '../game/types';
import { alvosFA, quadroPosicoes } from '../game/offseason';
import { fmtM, playersOf } from '../game/season';
import { PlayerLink } from './PlayerCard';
import { Ovr, PosBadge } from './ui';

export function QuadroPosicoes({ g, sel, onSel }: { g: GameState; sel: Pos | 'ALL'; onSel: (p: Pos | 'ALL') => void }) {
  const q = useMemo(() => quadroPosicoes(g), [g]), faltam = q.filter(x => x.tem < x.alvo), total = q.reduce((a, x) => a + x.tem, 0);
  return (
    <div className="panel px-3 py-3" data-quadro>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px]">
        <b className="text-ink">Seu elenco por posição</b>
        <span className={faltam.length ? 'text-blood' : 'text-grass'}>{faltam.length ? `Falta: ${faltam.map(x => `${x.alvo - x.tem} ${x.pos}`).join(', ')}` : 'Nenhuma posição abaixo do ideal'}</span>
        <span className="ml-auto text-[12px] text-faint">{total} jogadores ativos</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 xl:grid-cols-11">
        {q.map(x => { const falta = x.alvo - x.tem, on = sel === x.pos; return (
          <button key={x.pos} type="button" data-pos={x.pos} aria-pressed={on} onClick={() => onSel(on ? 'ALL' : x.pos)}
            aria-label={`${x.pos}: ${x.tem} de ${x.alvo}${falta > 0 ? `, ${falta === 1 ? 'falta' : 'faltam'} ${falta}` : ''}${x.propostas ? `, ${x.propostas} em proposta` : ''}. Filtrar a lista`}
            className={`rounded-md border px-2 py-1.5 text-left transition-colors ${on ? 'border-gold bg-gold/10' : falta > 0 ? 'border-blood/60 bg-blood/5 hover:border-blood' : 'border-line2 bg-panel2 hover:border-line'}`}>
            <span className="flex items-baseline justify-between gap-1"><b className="text-[12.5px] text-dim">{x.pos}</b><span className="tabular-nums"><b className={`text-[17px] ${falta > 0 ? 'text-blood' : 'text-ink'}`}>{x.tem}</b><span className="text-[11.5px] text-faint">/{x.alvo}</span></span></span>
            <span className="block whitespace-nowrap text-[11px] text-faint">{x.propostas ? <span className="text-goldhi">+{x.propostas} em proposta</span> : x.melhor ? `melhor ${x.melhor}` : 'ninguém'}</span>
          </button>); })}
      </div>
      {sel === 'ALL' ? <p className="mt-1.5 text-[11.5px] text-faint">Quantos você tem e o ideal por posição. Toque para ver quem são e filtrar a lista.</p> : <QuemTenho g={g} pos={sel} />}
    </div>
  );
}

/** Quem você já tem na posição escolhida. */
function QuemTenho({ g, pos }: { g: GameState; pos: Pos }) {
  const l = playersOf(g, g.userTeam).filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr);
  if (!l.length) return <p className="mt-2 text-[13px] text-dim" data-quem>Você não tem ninguém de {pos}.</p>;
  return (
    <div className="mt-2 max-h-[230px] overflow-auto border-t border-line2" data-quem>
      <table className="tbl"><thead><tr><th>Seus {pos}</th><th className="num">Nota</th><th className="num">Idade</th><th className="num">Contrato</th></tr></thead>
        <tbody>{l.map(p => { const anos = p.contract?.capHits.length ?? p.contrato, fora = p.status === 'PS' ? 'practice squad' : p.status === 'IR' ? 'lista de lesionados' : p.lesao > 0 ? `lesão, ${p.lesao} sem.` : ''; return (
          <tr key={p.id}><td><PlayerLink p={p} />{fora && <span className="ml-1.5 text-[11.5px] text-faint">{fora}</span>}</td>
            <td className="num"><Ovr v={p.ovr} /></td><td className="num">{p.idade}</td>
            <td className={`num whitespace-nowrap ${anos <= 1 ? 'text-blood' : ''}`}>{fmtM(p.salario)} × {anos} {anos === 1 ? 'ano' : 'anos'}</td></tr>); })}</tbody></table>
    </div>
  );
}

/** Os melhores free agents para cada carência que cabem no seu cap. */
export function AlvosSugeridos({ g, sel, onOferta }: { g: GameState; sel: Pos | 'ALL'; onOferta: (id: string) => void }) {
  const { livre, grupos } = useMemo(() => alvosFA(g), [g]), [tudo, setTudo] = useState(false);
  const todos = grupos.filter(x => sel === 'ALL' || x.pos === sel), ver = tudo ? todos : todos.slice(0, 3);
  if (!ver.length) return null;
  return (
    <div className="panel px-3 py-3" data-alvos>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-3 text-[13px]"><b className="text-ink">Alvos para as carências</b><span className="text-faint">cabem nos {fmtM(Math.max(0, livre))} livres no cap</span></div>
      <ul>{ver.map(x => (
        <li key={x.pos} className="flex flex-wrap items-center gap-2 border-t border-line2 py-2">
          <span className="flex w-full shrink-0 items-center sm:w-[92px] gap-1.5 text-[12px] text-blood"><PosBadge pos={x.pos} />{x.faltam === 1 ? 'falta 1' : `faltam ${x.faltam}`}</span>
          {x.alvos.length ? x.alvos.map(a => (
            <span key={a.p.id} className="flex min-w-[210px] flex-1 items-center gap-2 rounded-md border border-line2 bg-panel2 px-2 py-1 text-[12.5px]">
              <Ovr v={a.p.ovr} /><span className="min-w-0 flex-1"><PlayerLink p={a.p} className="block truncate" /><span className="whitespace-nowrap text-[11.5px] text-faint">{a.p.idade} anos, pede {fmtM(a.aav)} × {a.anos}</span></span>
              <button className="btn btn-sm btn-ghost" onClick={() => onOferta(a.p.id)} aria-label={`Fazer proposta a ${a.p.nome}`}>Proposta</button>
            </span>)) : <span className="text-[12.5px] text-faint">Ninguém desta posição cabe no cap agora.</span>}
        </li>))}</ul>
      {todos.length > 3 && <button className="btn btn-sm btn-ghost" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `Ver as ${todos.length} posições`}</button>}
    </div>
  );
}
