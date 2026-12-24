import { SalaDeGuerra } from '../components/SalaDeGuerra';
import { acertoRumor } from '../game/rumores';
import { MAX_VISITAS, visitasRestantes } from '../game/visitas';
import { fichaConhecida, pesoFicha } from '../game/ficha';
import { TagEncaixe, TagFicha, TagPersonalidade } from '../components/Tracos';
import { useMemo, useState } from 'react';
import { nomeBate, usePersistentState } from '../state/persist';
import { carenciasElenco } from '../game/valor';
import { useGame } from '../state/store';
import { playersOf, projectFirstRound, teamById, timesNaFrente, userPickNumbers, SCOUT_HIRE_COST, fmtM } from '../game/season';
import { accuracyRange, boardOrdenado, eliteConfirmado, entrevistasRestantes, MAX_ENTREVISTAS, estimateAspect, GRADE_MEANING, needGradeFor, REGIOES, regiaoDe } from '../game/scouting';
import { COLLEGES } from '../game/generate';
import { Panel, PosBadge, GradeBadge, Bar, Icons, TeamCrest, TimeSigla } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import { POS_DRAFT_BONUS, projectedPicks } from '../game/livedraft';
import { ProjBadge } from '../components/ProjBadge';
import type { GameState, GradeLetter, Player, Pos } from '../game/types';

const GRADE_RANK: Record<GradeLetter, number> = {
  'A+': 11, 'A': 10, 'A-': 9, 'B+': 8, 'B': 7, 'B-': 6,
  'C+': 5, 'C': 4, 'C-': 3, 'D': 2, 'F': 1,
};
const GRADES: GradeLetter[] = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'];

export function ScoutingScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const myRoster = useMemo(() => playersOf(g, g.userTeam), [g]);

  const [posF, setPosF] = usePersistentState<'ALL' | Pos>('scout.pos', 'ALL');
  const [gradeF, setGradeF] = usePersistentState<'ALL' | GradeLetter>('scout.grade', 'ALL');
  const [needF, setNeedF] = usePersistentState('scout.need', false);
  const [collegeF, setCollegeF] = usePersistentState<'ALL' | string>('scout.college', 'ALL');
  const [boardF, setBoardF] = usePersistentState('scout.board', false);
  const [sleeperF, setSleeperF] = usePersistentState('scout.sleeper', false);
  const [busca, setBusca] = useState('');
  const [ord, setOrd] = usePersistentState<'proj' | 'pot' | 'ovr' | 'need'>('scout.ord', 'proj');
  const proj = useMemo(() => projectedPicks(g), [g.draftClass, g.draftState?.projecao]); // eslint-disable-line react-hooks/exhaustive-deps

  // seu board: o mesmo cálculo do consenso, mas com as SUAS estimativas de scouting
  const meuRank = useMemo(() => {
    const feitos = g.draftState && !g.draftState.done ? (g.draftState.round - 1) * 32 + g.draftState.pick : 0;
    const val = (p: (typeof g.draftClass)[number]) => estimateAspect(p, 'pot').center * 0.7 + estimateAspect(p, 'ovr').center * 0.3 + POS_DRAFT_BONUS[p.pos] - (fichaConhecida(p) ? pesoFicha(p) : 0);
    const ranked = [...g.draftClass].sort((a, b) => val(b) - val(a));
    return new Map(ranked.map((p, i) => [p.id, feitos + i + 1]));
  }, [g.draftClass, g.draftState]);
  const leitura = (id: string, reports: number): 'sleeper' | 'super' | null => {
    if (reports < 1) return null;
    const pr = proj.get(id), mr = meuRank.get(id);
    if (pr == null || mr == null) return null;
    const lim = Math.max(20, pr * 0.2);
    return pr - mr >= lim ? 'sleeper' : mr - pr >= lim ? 'super' : null;
  };
  const rows = useMemo(() => {
    let list = g.draftClass.map(p => {
      const ovr = estimateAspect(p, 'ovr');
      const pot = estimateAspect(p, 'pot');
      const need = needGradeFor(p.pos, myRoster);
      return { p, ovr, pot, need };
    });
    if (posF !== 'ALL') list = list.filter(r => r.p.pos === posF);
    if (gradeF !== 'ALL') list = list.filter(r => GRADE_RANK[r.ovr.grade] >= GRADE_RANK[gradeF]);
    if (needF) list = list.filter(r => GRADE_RANK[r.need] >= GRADE_RANK['B+']);
    if (collegeF !== 'ALL') list = list.filter(r => r.p.scout?.college === collegeF);
    if (boardF) list = list.filter(r => r.p.scout?.onBoard);
    if (busca.trim()) list = list.filter(r => nomeBate(r.p.nome, busca));
    if (sleeperF) list = list.filter(r => leitura(r.p.id, r.p.scout?.reports ?? 0) === 'sleeper');
    return list.sort((a, b) =>
      ord === 'proj' ? (proj.get(a.p.id) ?? 999) - (proj.get(b.p.id) ?? 999)
      : ord === 'pot' ? b.pot.center - a.pot.center
        : ord === 'ovr' ? b.ovr.center - a.ovr.center
          : GRADE_RANK[b.need] - GRADE_RANK[a.need]);
  }, [g.draftClass, myRoster, posF, gradeF, needF, collegeF, boardF, sleeperF, ord, proj, meuRank, busca]); // eslint-disable-line react-hooks/exhaustive-deps

  // a lista cresce ao rolar: desenhar todos de uma vez travava a abertura da tela
  const [limite, setLimite] = useState(50);
  const visitas = visitasRestantes(g);
  const eliteCount = useMemo(
    () => g.draftClass.filter(p => eliteConfirmado(p)).length,
    [g.draftClass],
  );
  const budgetPct = g.scoutBudgetMax > 0 ? (g.scoutBudget / g.scoutBudgetMax) * 100 : 0;
  const restam = entrevistasRestantes(g), temCombine = g.draftClass.some(p => p.scout?.combine);
  const onBoardCount = g.draftClass.filter(p => p.scout?.onBoard).length;

  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4">
        <div>
          <div className="font-disp text-[13px] font-semibold text-faint">Budget de Scouting</div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="font-disp text-[34px] font-extrabold leading-none text-goldhi">{g.scoutBudget}</span>
            <span className="font-mono text-[12px] text-dim">/ {g.scoutBudgetMax} pontos</span>
          </div>
        </div>
        <div className="min-w-[180px] flex-1">
          <Bar pct={budgetPct} color={budgetPct > 40 ? 'var(--color-gold)' : 'var(--color-blood)'} h={10} />
          <div className="mt-1 font-mono text-[11.5px] text-faint">cada investigação custa 1 ponto · restaurado a cada offseason</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-sm" onClick={() => dispatch({ type: 'HIRE_SCOUT' })}>
            {Icons.staff} Olheiro extra · {fmtM(SCOUT_HIRE_COST)}/ano
          </button>
          <button className="btn btn-sm" disabled={!temCombine || !restam || !onBoardCount} data-entrevistar-board
            title={!temCombine ? 'As entrevistas acontecem no combine, quando a free agency abre' : 'Entrevista os do seu board, na ordem, e revela a personalidade de cada um'}
            onClick={() => dispatch({ type: 'ENTREVISTAR' })}>Entrevistar o board ({restam} de {MAX_ENTREVISTAS})</button>
          <span className="tag border-gold/50 text-gold">{eliteCount} A+ confirmado(s)</span>
          <span className="tag border-grass/50 text-grass">{onBoardCount} no board</span>
        </div>
      </div>

      <div className="panel flex flex-wrap items-center gap-2 px-5 py-3 text-[13px]">
        <span className="font-disp font-semibold text-faint">Foco regional dos olheiros:</span>
        {g.scoutRegiao
          ? <span className="text-ink"><b>{g.scoutRegiao}</b> <span className="text-dim">· prospectos de {REGIOES[g.scoutRegiao].join(', ')} ganharam 1 relatório. Troca na próxima offseason.</span></span>
          : <>
              {Object.keys(REGIOES).map(r => (
                <button key={r} className="btn btn-sm" title={REGIOES[r].join(', ')} onClick={() => dispatch({ type: 'SCOUT_REGIAO', regiao: r })}>
                  {r} ({g.draftClass.filter(p => regiaoDe(p.scout?.college) === r).length})
                </button>
              ))}
              <span className="text-[12px] text-faint">Escolha uma por ciclo: os prospectos de lá ganham o 1º relatório grátis.</span>
            </>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input type="search" aria-label="Buscar prospecto por nome" className="min-w-[150px] flex-1 border border-line bg-panel px-2 py-1.5 font-mono text-[11px] text-ink placeholder:text-faint focus:border-gold focus:outline-none sm:flex-none" placeholder="Buscar por nome..." value={busca} onChange={e => setBusca(e.target.value)} />
        <button className={`btn btn-sm ${posF === 'ALL' ? 'btn-gold' : ''}`} onClick={() => setPosF('ALL')}>Todas pos</button>
        {(['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'] as Pos[]).map(p => (
          <button key={p} className={`btn btn-sm ${posF === p ? 'btn-gold' : ''}`} onClick={() => setPosF(p)}>{p}</button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" />
        <select
          className="btn btn-sm bg-panel"
          value={gradeF}
          onChange={e => setGradeF(e.target.value as 'ALL' | GradeLetter)}
        >
          <option value="ALL">Nota mín: qualquer</option>
          {GRADES.map(gr => <option key={gr} value={gr}>Nota mín: {gr}</option>)}
        </select>
        <select
          className="btn btn-sm bg-panel"
          value={collegeF}
          onChange={e => setCollegeF(e.target.value)}
        >
          <option value="ALL">College: todos</option>
          {COLLEGES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <button className={`btn btn-sm ${needF ? 'btn-gold' : ''}`} onClick={() => setNeedF(v => !v)}>Só carências</button>
        <button className={`btn btn-sm ${boardF ? 'btn-gold' : ''}`} onClick={() => setBoardF(v => !v)}>Só no board</button>
        <button className={`btn btn-sm ${sleeperF ? 'btn-gold' : ''}`} onClick={() => setSleeperF(v => !v)} title="Prospectos que o seu scouting vê bem acima do consenso">Só sleepers</button>
        {(posF !== 'ALL' || gradeF !== 'ALL' || needF || collegeF !== 'ALL' || boardF || sleeperF || busca) &&
          <button className="btn btn-sm btn-ghost" onClick={() => { setPosF('ALL'); setGradeF('ALL'); setNeedF(false); setCollegeF('ALL'); setBoardF(false); setSleeperF(false); setBusca(''); }}>Limpar</button>}
        <span className="mx-1 h-5 w-px bg-line" />
        {([['proj', 'Projeção'], ['pot', 'Potencial'], ['ovr', 'Overall'], ['need', 'Necessidade']] as const).map(([o, l]) => (
          <button key={o} className={`btn btn-sm ${ord === o ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setOrd(o)}>{l}</button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <Panel title={`Prospectos — ${rows.length} de ${g.draftClass.length}`} pad={false}>
          <div className="max-h-[600px] overflow-auto" onScroll={e => { const x = e.currentTarget; if (limite < rows.length && x.scrollTop + x.clientHeight > x.scrollHeight - 500) setLimite(limite + 50); }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th className="num" title="Escolha geral projetada pelo consenso, com peso de posição tirado dos drafts reais">Proj.</th><th className="num" title="Posição no SEU board, pelas suas estimativas de scouting">Seu</th><th>POS</th><th>Jogador</th><th>College</th>
                  <th className="num">Overall</th><th className="num">Potencial</th>
                  <th className="num">Need</th><th className="num" title="Velocidade e, embaixo, o tempo nas 40 jardas no combine">Speed</th>
                  <th className="num">Reports</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limite).map(({ p, ovr, pot, need }) => {
                  const sc = p.scout!;
                  const isElite = eliteConfirmado(p);
                  const maxed = sc.reports >= sc.maxReports;
                  return (
                    <tr
                      key={p.id}
                      className={sc.onBoard ? 'bg-[rgba(18,133,90,0.06)]' : undefined}
                      style={isElite ? { boxShadow: 'inset 3px 0 0 var(--color-goldhi)' } : undefined}
                    >
                      <td className="num"><ProjBadge proj={proj.get(p.id)} /></td>
                      <td className="num whitespace-nowrap">
                        <span className="font-mono text-[12px] text-dim">#{meuRank.get(p.id)}</span>
                        {leitura(p.id, sc.reports) === 'sleeper' && <span className="tag ml-1 border-grass/60 text-grass" title="Seu scouting vê este jogador bem acima do consenso — pode cair até você">sleeper</span>}
                        {leitura(p.id, sc.reports) === 'super' && <span className="tag ml-1 border-blood/60 text-blood" title="O consenso gosta mais dele do que o seu scouting — cuidado com o hype">superestimado</span>}
                      </td>
                      <td><PosBadge pos={p.pos} /></td>
                      <td>
                        <PlayerLink p={p} face />
                        {isElite && <span className="tag ml-2 border-goldhi/70 text-goldhi" title="Franchise player (A+)">★ A+</span>}
                        {sc.onBoard && <span className="ml-1.5 text-grass" title="No board">📌</span>}
                      </td>
                      <td className="text-dim">{sc.college}{sc.regional && <span className="ml-1 text-grass" title="Região de foco dos olheiros">●</span>}{sc.senior && <span className="tag ml-1.5 whitespace-nowrap border-ice/50 text-ice" title="Treinou na semana do Senior Bowl">Senior Bowl</span>}
                        {sc.entrevista ? <div className="flex flex-wrap gap-1"><TagPersonalidade p={p} sempre /><TagFicha p={p} /><TagEncaixe p={p} /></div>
                          : sc.combine && <button className="block text-[12px] text-gold hover:underline disabled:text-faint disabled:no-underline" disabled={!restam}
                            title={restam ? `Revela a personalidade. Restam ${restam} entrevistas.` : 'Sem entrevistas neste ciclo'}
                            onClick={() => dispatch({ type: 'ENTREVISTAR', playerId: p.id })}>Entrevistar</button>}
                        {sc.combine && !sc.visita && visitas > 0 && <button className="block text-[12px] text-gold hover:underline" title={`Mede o encaixe no esquema e no vestiário. Restam ${visitas} visitas.`} onClick={() => dispatch({ type: 'VISITA', playerId: p.id })}>Chamar para visita</button>}</td>
                      <td className="num" title={ovr.exact ? `OVR exato: ${ovr.center}` : `Estimativa ±${accuracyRange(sc.reports)}`}>
                        <GradeBadge grade={ovr.grade} exact={ovr.exact} title={`${GRADE_MEANING[ovr.grade]}`} />
                        <span className="ml-1.5 font-mono text-[11.5px] text-faint">{ovr.label}</span>
                      </td>
                      <td className="num" title={pot.exact ? `Potencial exato: ${pot.center}` : `Estimativa ±${accuracyRange(sc.reports)}`}>
                        <GradeBadge grade={pot.grade} exact={pot.exact} title={GRADE_MEANING[pot.grade]} />
                        <span className="ml-1.5 font-mono text-[11.5px] text-faint">{pot.label}</span>
                      </td>
                      <td className="num"><GradeBadge grade={need} title={`Necessidade: ${GRADE_MEANING[need]}`} /></td>
                      <td className="num font-mono text-[12px]">{sc.combine || ovr.exact ? p.attrs.velocidade : <span className="text-faint">–</span>}{sc.combine && <div className="text-[11px] text-faint">{sc.combine.quarenta.toFixed(2)}s</div>}</td>
                      <td className="num">
                        <span className="inline-flex gap-[3px]" title={`${sc.reports}/${sc.maxReports} relatórios`}>
                          {[...Array(sc.maxReports)].map((_, i) => (
                            <span key={i} className="inline-block h-[9px] w-[9px] rounded-full"
                              style={{ background: i < sc.reports ? 'var(--color-goldhi)' : 'var(--color-line2)' }} />
                          ))}
                        </span>
                          <button
                            className="ml-auto block text-[12px] text-gold hover:underline disabled:text-faint disabled:no-underline"
                            disabled={maxed || g.scoutBudget < 1}
                            title={maxed ? 'Relatórios completos' : g.scoutBudget < 1 ? 'Sem pontos de scouting' : `Investigar (1 ponto) — precisão ±${accuracyRange(sc.reports + 1) === 0 ? 'exata' : accuracyRange(sc.reports + 1)}`}
                            onClick={() => dispatch({ type: 'INVESTIGATE', playerId: p.id })}
                          >
                            {maxed ? 'Completo' : 'Investigar'}
                          </button>
                      </td>
                      <td>
                        <div className="flex justify-end gap-1.5">
                          <button
                            className={`btn btn-sm ${sc.onBoard ? 'btn-gold' : 'btn-ghost'}`}
                            title={sc.onBoard ? 'Remover do board' : 'Adicionar ao board'}
                            onClick={() => dispatch({ type: 'TOGGLE_BOARD', playerId: p.id })}
                          >
                            {sc.onBoard ? 'No board' : 'Board'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr><td colSpan={11} className="py-8 text-center font-mono text-[12.5px] text-faint">Nenhum prospecto corresponde aos filtros.</td></tr>
                )}
              </tbody>
            </table>
            {rows.length > limite && <button className="btn btn-sm btn-ghost m-2" onClick={() => setLimite(limite + 50)}>Mostrar mais {Math.min(50, rows.length - limite)} de {rows.length - limite}</button>}
          </div>
        </Panel>

        <div className="space-y-4">
          <SalaDeGuerra />
          <BoardPanel />
          <Rumores />
          <MockDraftPanel />
          <Panel title="Escala de notas" pad={false}>
            <div className="px-3.5 py-2.5">
              {GRADES.map(gr => (
                <div key={gr} className="flex items-center justify-between border-b border-line2 py-[5px] last:border-0">
                  <GradeBadge grade={gr} />
                  <span className="font-mono text-[11px] text-dim">{GRADE_MEANING[gr]}</span>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Como funciona">
            <ul className="space-y-2 font-mono text-[11.5px] leading-relaxed text-dim">
              <li><span className="text-goldhi">◆</span> Sem relatório, a nota é uma faixa larga (±15). Investigar reduz a incerteza: ±10, ±5 e então <span className="text-ink">exata</span>.</li>
              <li><span className="text-goldhi">◆</span> O <span className="text-ink">combine</span> acontece quando a Free Agency abre: 40 jardas, supino, salto e 3-cone revelam o físico de cada prospecto.</li>
              <li><span className="text-goldhi">◆</span> Um prospecto com <span className="text-ink">3 relatórios</span> tem 10% de chance de surpreender no dia do draft (±5 de rating).</li>
              <li><span className="text-goldhi">◆</span> <span className="text-goldhi">★ A+</span> aparece quando os 3 relatórios confirmam um craque (nota 90 ou mais). São poucos por classe.</li>
              <li><span className="text-goldhi">◆</span> A <span className="text-ink">visita ao CT</span> (até {MAX_VISITAS} por ciclo) mede o encaixe no esquema dos seus coordenadores e no vestiário. Bom encaixe chega com mais moral e evolui até 15% mais rápido nas 2 primeiras temporadas.</li>
              <li><span className="text-goldhi">◆</span> No <span className="text-ink">dia de visitas</span>, cada rival recebe 5 prospectos e tende a escolhê-los. No seu board, em vermelho, quem escolhe antes de você.</li>
              <li><span className="text-goldhi">◆</span> A <span className="text-ink">entrevista</span> ou os 3 relatórios revelam lesões na faculdade e problemas fora de campo. Os outros times já sabem: quem tem histórico cai na projeção.</li>
              <li><span className="text-goldhi">◆</span> <span className="text-grass">Need</span> reflete a carência do seu elenco naquela posição.</li>
              <li><span className="text-goldhi">◆</span> O budget volta cheio a cada offseason; olheiros extras dão +2.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** Interesses vazados pelos rivais, para os seus olheiros apurarem. */
function Rumores() {
  const { st, dispatch } = useGame();
  const g = st.game!, l = g.rumores ?? [];
  const proj = useMemo(() => projectedPicks(g), [g.draftClass, g.draftState?.projecao]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l.length) return null;
  return (
    <Panel title="Rumores do draft" pad={false}>
      <p className="px-4 pt-3 text-[12px] text-faint">Interesses que vazaram dos rivais. Metade costuma ser cortina de fumaça. Apurar custa 1 ponto de scouting.</p>
      <ul className="divide-y divide-line2 px-4 pb-2" data-rumores>{l.map(r => {
        const t = teamById(g, r.teamId), p = g.draftClass.find(x => x.id === r.pid), escolhido = p ? undefined : g.players.find(x => x.id === r.pid)?.draft?.teamId;
        return (
          <li key={r.pid} className="py-2 text-[13px]">
            <div className="flex items-center gap-2"><TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={20} /><b>{t.sigla}</b><span className="text-dim">quer</span><PosBadge pos={r.pos} />
              {p ? <PlayerLink p={p} className="min-w-0 flex-1 truncate" /> : <span className="min-w-0 flex-1 truncate">{r.nome}</span>}{p && <span className="text-[12px] text-faint">#{proj.get(p.id) ?? '–'}</span>}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px]">
              {!p ? <span className="text-dim">{escolhido ? escolhido === r.teamId ? 'Era verdade: foi a escolha deles.' : `Foi escolhido pelo ${teamById(g, escolhido).sigla}.` : 'Saiu do draft.'}</span>
                : r.parecer ? <span className={r.parecer.real ? 'text-blood' : 'text-grass'}>{r.parecer.real ? 'Parece verdade' : 'Parece blefe'} ({r.parecer.confianca}% de confiança)</span>
                : <button className="btn btn-sm btn-ghost" disabled={g.scoutBudget < 1} title={g.scoutBudget < 1 ? 'Sem pontos de scouting' : undefined} onClick={() => dispatch({ type: 'APURAR', playerId: r.pid })}>Apurar ({acertoRumor(g, r.pid)}% de acerto)</button>}
            </div>
          </li>);
      })}</ul>
    </Panel>
  );
}

/** Quem deve sobrar na sua próxima escolha, pela projeção de consenso. */
function DisponiveisNaVez() {
  const { st } = useGame();
  const g = st.game!;
  const proj = useMemo(() => projectedPicks(g), [g.draftClass, g.draftState?.projecao]); // eslint-disable-line react-hooks/exhaustive-deps
  const picks = useMemo(() => userPickNumbers(g), [g]);
  const carencias = useMemo(() => carenciasElenco(g, g.userTeam).slice(0, 5), [g]);
  if (!picks.length) return null;
  const carPos = new Map(carencias.map((c, i) => [c.pos, i]));
  const tomados = new Set((g.draftState?.log ?? []).map(l => l.playerId));
  const usados = new Set<string>();
  // para cada uma das suas próximas escolhas: quem deve sobrar e quem atende a uma carência
  const plano = picks.slice(0, 4).map(n => {
    const disp = g.draftClass
      .filter(p => !tomados.has(p.id) && !usados.has(p.id) && (proj.get(p.id) ?? 999) >= n - 2)
      .sort((a, b) => (proj.get(a.id) ?? 999) - (proj.get(b.id) ?? 999))
      .slice(0, 12);
    const nota = (p: Player) => (carPos.has(p.pos) ? 6 - carPos.get(p.pos)! : 0) * 2 + (estimateAspect(p, 'pot').center ?? 60) / 10 - ((proj.get(p.id) ?? n) - n) / 16;
    const alvo = [...disp].filter(p => carPos.has(p.pos)).sort((a, b) => nota(b) - nota(a))[0] ?? disp[0];
    if (alvo) usados.add(alvo.id);
    return { n, alvo, outros: disp.filter(p => p.id !== alvo?.id).slice(0, 4) };
  });
  const Linha = ({ p, destaque }: { p: Player; destaque?: boolean }) => (
    <div className={`flex items-center gap-2 py-1 text-[12.5px] ${destaque ? 'font-semibold' : ''}`}>
      <span className="w-10 text-right font-mono text-[11px] text-faint">#{proj.get(p.id) ?? '–'}</span>
      <PosBadge pos={p.pos} />
      <PlayerLink p={p} className="min-w-0 flex-1 truncate" />
      {carPos.has(p.pos) && <span className="text-[10px] text-blood" aria-label="carência" title={`Carência: ${carencias[carPos.get(p.pos)!].motivos.join('; ')}`}>●</span>}
      <GradeBadge grade={estimateAspect(p, 'pot').grade} />
    </div>
  );
  return (
    <div className="border-t border-line2 px-3 py-2">
      <div className="mb-1 text-[12px] font-semibold text-ink">Seu plano de draft</div>
      {carencias.length > 0 && <div className="mb-1.5 text-[11.5px] text-faint"><span className="text-blood">●</span> carência: {carencias.map(c => c.pos).join(', ')}</div>}
      {plano.map(({ n, alvo, outros }) => (
        <div key={n} className="mb-2">
          <div className="text-[11.5px] text-dim">Escolha #{n} (R{Math.ceil(n / 32)}): {alvo ? 'alvo sugerido' : 'sem projeção'}</div>
          {alvo && <Linha p={alvo} destaque />}
          {outros.length > 0 && <details className="text-[12px]"><summary className="cursor-pointer text-faint">outros que devem estar lá ({outros.length})</summary>{outros.map(p => <Linha key={p.id} p={p} />)}</details>}
        </div>
      ))}
      {picks.length > 4 && <div className="mt-1 font-mono text-[11px] text-faint">Depois: {picks.slice(4, 10).map(x => `#${x}`).join(', ')}{picks.length > 10 ? '…' : ''}</div>}
    </div>
  );
}

/** Sua ordem de preferência: se o relógio zerar na sua escolha, o scout pega o primeiro disponível daqui. */
export function BoardPanel() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const lista = boardOrdenado(g);
  const naFrente = useMemo(() => timesNaFrente(g), [g]);
  const proj = useMemo(() => projectedPicks(g), [g.draftClass, g.draftState?.projecao]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Panel title="Seu board" pad={false} right={<span className="text-[11px] text-faint">{lista.length} alvos</span>}>
      {!lista.length ? <p className="px-3.5 py-3 text-[12.5px] text-faint">Marque prospectos com “Board” para montar sua ordem. Se o relógio zerar na sua escolha, o scout segue essa ordem.</p> : (
        <ol className="max-h-[320px] overflow-y-auto px-2 py-1.5">
          {lista.map((p, i) => (
            <li key={p.id} className="border-b border-line2 py-1 text-[12.5px] last:border-0">
              <div className="flex items-center gap-1.5">
              <span className="w-5 text-right font-mono text-[11px] text-faint">{i + 1}</span>
              <PosBadge pos={p.pos} />
              <PlayerLink p={p} className="min-w-0 flex-1 truncate" />
              <span className="font-mono text-[10.5px] text-faint" title="Projeção do consenso">#{proj.get(p.id) ?? '–'}</span>
              <button className="btn btn-sm btn-ghost px-1.5" disabled={i === 0} aria-label={`Subir ${p.nome}`} onClick={() => dispatch({ type: 'BOARD_MOVE', playerId: p.id, dir: -1 })}>↑</button>
              <button className="btn btn-sm btn-ghost px-1.5" disabled={i === lista.length - 1} aria-label={`Descer ${p.nome}`} onClick={() => dispatch({ type: 'BOARD_MOVE', playerId: p.id, dir: 1 })}>↓</button>
              </div>
              {p.scout?.visitasIA && <RivaisQueReceberam g={g} p={p} naFrente={naFrente} />}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

/** Quem recebeu o prospecto no dia de visitas; em destaque, quem escolhe antes de você. */
function RivaisQueReceberam({ g, p, naFrente }: { g: GameState; p: Player; naFrente: Set<string> }) {
  const l = p.scout!.visitasIA!, antes = l.filter(id => naFrente.has(id)).length;
  return (
    <div className="ml-6 mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-faint" data-rivais>
      <span>Visitou</span>{l.map(id => { const t = teamById(g, id); return <span key={id} className={`inline-flex items-center gap-1 ${naFrente.has(id) ? 'font-semibold text-blood' : ''}`} title={naFrente.has(id) ? 'Escolhe antes de você' : undefined}><TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={14} />{t.sigla}</span>; })}
      {antes > 0 && <span className="text-blood">{antes === 1 ? '1 escolhe' : `${antes} escolhem`} antes de você</span>}
    </div>);
}

/** Projeção dos analistas para a 1ª rodada, com a ordem do draft atual ou a projetada pela campanha. */
function MockDraftPanel() {
  const { st } = useGame();
  const g = st.game!;
  const mock = useMemo(() => (g.draftClass.length ? projectFirstRound(g) : []), [g]);
  if (!mock.length) return null;
  return (
    <Panel title="Mock draft" pad={false} right={<span className="font-mono text-[11px] text-faint">1ª rodada</span>}>
      <ol className="max-h-[420px] overflow-y-auto px-3 py-2">
        {mock.map(m => {
          const t = teamById(g, m.teamId);
          const meu = m.teamId === g.userTeam;
          const ovr = estimateAspect(m.player, 'ovr');
          return (
            <li key={m.pick} className={`flex items-center gap-2 border-b border-line2 py-1.5 text-[12.5px] last:border-0 ${meu ? 'font-semibold text-goldhi' : ''}`}>
              <span className="w-5 text-right font-mono text-faint">{m.pick}</span>
              <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={18} />
              <span className="w-14 text-faint"><TimeSigla t={t} size={16} /></span>
              <PosBadge pos={m.player.pos} />
              <PlayerLink p={m.player} className="min-w-0 flex-1 truncate" />
              <GradeBadge grade={ovr.grade} exact={ovr.exact} />
            </li>
          );
        })}
      </ol>
      <DisponiveisNaVez />
      <p className="border-t border-line2 px-3.5 py-2 text-[11.5px] text-faint">Projeção pelo que os GMs sabem hoje; muda com scouting, combine e free agency.</p>
    </Panel>
  );
}
