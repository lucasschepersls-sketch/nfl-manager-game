import { qtd } from '../game/texto';
import { arvoreAtual, cargoDe, CUSTO_TREINADOR, nivelComoCoord, podePromover, treinadores } from '../game/treinadores';
import { useGame } from '../state/store';
import { Panel, PosBadge, TimeSigla } from '../components/ui';
import { fmtM } from '../game/season';
import { rankTalento } from '../game/coordinators';
import type { Staff } from '../game/types';

const Estrelas = ({ n }: { n: number }) => <span className="whitespace-nowrap" aria-label={`${n} de 5 estrelas`}><span className="text-goldhi">{'★'.repeat(n)}</span><span className="text-faint">{'★'.repeat(5 - n)}</span></span>;
const corRank = (r: number) => r <= 8 ? 'var(--color-grass)' : r <= 20 ? 'var(--color-ink)' : 'var(--color-blood)';

/** Comissão técnica: contratos, estrelas ganhas e perdidas e o retrospecto dos coordenadores. */
export function StaffScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const staff = g.staff.filter(x => x.teamId === g.userTeam);
  const coords = staff.filter(x => x.funcao === 'Coordenador Ofensivo' || x.funcao === 'Coordenador Defensivo');
  const as = g.assedio, alvo = as && staff.find(m => m.id === as.staffId), rival = as && g.teams.find(t => t.id === as.teamId);
  return (
    <div className="space-y-5">
      {as && alvo && rival && (
        <Panel title={`${rival.sigla} quer ${alvo.nome}`}>
          <p className="text-[13px] text-dim">O {rival.cidade} {rival.nome} oferece o cargo de técnico principal. Segurar custa {fmtM(as.bonus)} do caixa e salário de {fmtM(as.salario)} por ano; liberar rende uma escolha extra de 3ª rodada. Sem resposta até o fim das renovações, ele sai.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-gold btn-sm" onClick={() => dispatch({ type: 'ASSEDIO', segurar: true })}>Segurar ({fmtM(as.bonus)})</button>
            <button className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: 'ASSEDIO', segurar: false })}>Liberar</button>
          </div>
        </Panel>)}
      <Panel title="Comissão técnica" pad={false} right={g.settings.fase === 'OFF'
        ? <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'SCREEN', screen: 'offseason' })}>Mercado de técnicos</button>
        : <span className="text-[12px] text-faint">O mercado abre na offseason</span>}>
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>Função</th><th>Profissional</th><th>Nível</th><th>Última mudança</th><th className="num">Experiência</th><th className="num">Salário</th><th className="num">Contrato</th></tr></thead>
          <tbody>{staff.map(m => {
            const u = [...(m.evolucao ?? [])].reverse().find(e => e.de !== e.para);
            return (
              <tr key={m.id}>
                <td className="text-dim">{m.funcao}</td>
                <td>{m.nome}{m.isHuman && <span className="tag ml-2 border-ice/60 text-ice">VOCÊ</span>}</td>
                <td><Estrelas n={m.nivel} /></td>
                <td className="text-[12px]">{u ? <span className={u.para > u.de ? 'text-grass' : 'text-blood'}>{u.para > u.de ? 'ganhou' : 'perdeu'} estrela em {u.ano}</span> : <span className="text-faint">–</span>}</td>
                <td className="num">{m.experiencia} anos</td>
                <td className="num">{fmtM(m.salario)}</td>
                <td className="num">{m.isHuman ? '–' : qtd(m.contrato, 'ano')}</td>
              </tr>);
          })}</tbody>
        </table></div>
      </Panel>
      {treinadores(g).length > 0 && (
        <Panel title="Treinadores de posição" pad={false} right={<span className="text-[12px] text-faint">{fmtM(CUSTO_TREINADOR)} por temporada cada</span>}>
          <div className="overflow-x-auto"><table className="tbl"><tbody>{treinadores(g).map(x => (
            <tr key={x.playerId}><td><PosBadge pos={x.pos} /></td><td>{x.nome}</td><td className="text-dim">desde {x.desde}</td><td className="text-grass">+{Math.round(x.bonus * 100)}% de evolução até 24 anos</td>
              <td className="whitespace-nowrap text-right">{podePromover(g, x) && <button className="btn btn-sm btn-gold mr-1.5" title="Você paga a rescisão do coordenador atual" onClick={() => dispatch({ type: 'TREINADOR', playerId: x.playerId, acao: 'promover' })}>Promover a {cargoDe(x)!.toLowerCase()} ({'★'.repeat(nivelComoCoord(x))})</button>}<button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'TREINADOR', playerId: x.playerId, acao: 'dispensar' })}>Dispensar</button></td></tr>))}</tbody></table></div>
        </Panel>)}
      {(g.arvore?.length ?? 0) > 0 && (
        <Panel title="Sua árvore de treinadores" pad={false}>
          <div className="overflow-x-auto" data-arvore><table className="tbl">
            <thead><tr><th>Nome</th><th>Saiu daqui como</th><th>Ano</th><th>Hoje</th></tr></thead>
            <tbody>{arvoreAtual(g).map(r => (
              <tr key={r.id}><td>{r.nome}</td><td className="text-dim">{r.cargo} <TimeSigla t={g.teams.find(t => t.id === r.teamId)} size={16} /></td><td>{r.ano}</td>
                <td>{r.hoje ? <>{r.hoje.cargo} do <TimeSigla t={g.teams.find(t => t.id === r.hoje!.teamId)} size={16} /> <Estrelas n={r.hoje.nivel} /></> : <span className="text-faint">Sem clube</span>}</td></tr>))}</tbody>
          </table></div>
        </Panel>)}
      <div className="grid gap-5 lg:grid-cols-2">{coords.map(c => <FichaCoordenador key={c.id} c={c} />)}</div>
    </div>
  );
}

function FichaCoordenador({ c }: { c: Staff }) {
  const { st } = useGame();
  const g = st.game!;
  const of = c.funcao === 'Coordenador Ofensivo';
  const un = of ? 'Ataque' : 'Defesa';
  const anos = [...new Set([...(c.carreira ?? []).map(x => x[0]), ...(c.evolucao ?? []).map(x => x.ano)])].sort((a, b) => b - a);
  const ranks = (c.carreira ?? []).map(x => x[2]);
  const hoje = rankTalento(g, of ? 'of' : 'df').get(g.userTeam);
  return (
    <Panel title={c.nome} pad={false} right={<Estrelas n={c.nivel} />}>
      <p className="px-4 pt-3 text-[12.5px] text-dim">{c.funcao}. {hoje ? `Hoje comanda o ${hoje}º elenco ${of ? 'ofensivo' : 'defensivo'} da liga.` : ''}{ranks.length ? ` Média da carreira: ${un.toLowerCase()} em ${(ranks.reduce((a, b) => a + b, 0) / ranks.length).toFixed(0)}º.` : ''}</p>
      {anos.length === 0 ? <p className="px-4 py-4 text-[13px] text-faint">A primeira linha entra no fim desta temporada.</p> : (
        <table className="tbl mt-2">
          <thead><tr><th>Ano</th><th>Time</th><th className="num" title="Posição na liga em pontos (1º = melhor)">{un}</th><th className="num" title="Posição do elenco pelo OVR dos titulares">Elenco</th><th>Estrelas</th></tr></thead>
          <tbody>{anos.map(a => {
            const l = c.carreira?.find(x => x[0] === a), e = c.evolucao?.find(x => x.ano === a);
            return (
              <tr key={a}>
                <td>{a}</td>
                <td>{l?.[1] ?? '–'}</td>
                <td className="num">{l ? <b style={{ color: corRank(l[2]) }}>{l[2]}º</b> : '–'}</td>
                <td className="num text-dim">{e?.talento ? `${e.talento}º` : '–'}</td>
                <td>{e ? <><Estrelas n={e.para} />{e.para !== e.de && <b className={`ml-1.5 text-[12px] ${e.para > e.de ? 'text-grass' : 'text-blood'}`}>{e.para > e.de ? '+1' : '−1'}</b>}</> : <span className="text-faint">–</span>}</td>
              </tr>);
          })}</tbody>
        </table>)}
      <p className="border-t border-line2 px-4 py-2 text-[12px] text-faint">Unidade bem acima do elenco tende a render estrela; bem abaixo, a custar uma.</p>
    </Panel>
  );
}
