import { fichaConhecida } from '../game/ficha';
import { eliteConfirmado } from '../game/scouting';
import { TagEncaixe, TagFicha, TagPersonalidade } from '../components/Tracos';
import { personalidade, PERSONALIDADE_INFO } from '../game/personalidade';
import { memo, startTransition, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { usePersistentState } from '../state/persist';
import { useGame } from '../state/store';
import { teamById, playersOf } from '../game/season';
import { estimateAspect, ordenarProspectos, GRADE_MEANING } from '../game/scouting';
import { Panel, PosBadge, Ovr, GradeBadge, Bar, TimeSigla } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import type { GameState, Player } from '../game/types';
import { AvisosDoPlano, SalaDeGuerra } from '../components/SalaDeGuerra';
import { alvosCaindo, escolhaDoPlano } from '../game/planoDraft';
import { gmDe } from '../game/donos';
import { onClock, overallPick, projectedPicks, reacaoTexto, tradeDownOffers, tradeUpOffers, chancePedirMais } from '../game/livedraft';
import { ProjBadge } from '../components/ProjBadge';
import { TeamCrest } from '../components/ui';
import { carenciasElenco } from '../game/valor';
import { BoardPanel } from './Scouting';
import { QuadroPosicoes } from '../components/QuadroPosicoes';
import { AlvosDraft } from '../components/Alvos';

/** Linhas da tabela, fora do redesenho do relógio (um por segundo). */
const Linhas = memo(function Linhas({ g, l, max, proj, carencias, isUser, aoVivo, cmp, setCmp, porNota }: { porNota: boolean; g: GameState; l: Player[]; max: number; proj: Map<string, number>; carencias: ReturnType<typeof carenciasElenco>; isUser: boolean; aoVivo: boolean; cmp: string[]; setCmp: Dispatch<SetStateAction<string[]>> }) {
  const { dispatch } = useGame(), d = g.draftState!, carPos = new Map(carencias.map((c, i) => [c.pos, i]));
  const alternarCmp = (id: string) => setCmp(c => c.includes(id) ? c.filter(x => x !== id) : [...c.slice(-1), id]);
  return (
    <>
                {l.slice(0, max).map((p: Player) => {
                  const ovr = estimateAspect(p, 'ovr');
                  const pot = estimateAspect(p, 'pot');
                  const isElite = eliteConfirmado(p);
                  return (
                    <tr key={p.id} style={isElite ? { boxShadow: 'inset 3px 0 0 var(--color-goldhi)' } : undefined}>
                      <td className={`num ${porNota ? 'max-sm:!hidden' : ''}`}><ProjBadge proj={proj.get(p.id)} atual={d.done ? undefined : (d.round - 1) * 32 + d.pick + 1} /></td>
                      <td><PosBadge pos={p.pos} /></td>
                      <td><div className="w-[230px] whitespace-normal max-sm:w-[150px]">
                        <PlayerLink p={p} face />
                        {p.scout?.entrevista && <span className="ml-1.5"><TagPersonalidade p={p} sempre /></span>}
                        <span className="ml-1"><TagFicha p={p} /> <TagEncaixe p={p} /></span>
                        {isElite && <span className="tag ml-2 border-goldhi/70 text-goldhi">★ Craque</span>}
                        {carPos.has(p.pos) && carPos.get(p.pos)! < 3 && <span className="tag ml-1.5 border-blood/60 text-blood" title={carencias[carPos.get(p.pos)!].motivos.join('; ')}>carência</span>}
                        <button type="button" className={`ml-1.5 text-[11px] ${p.scout?.onBoard ? '' : 'opacity-30 grayscale hover:opacity-80'}`} aria-pressed={!!p.scout?.onBoard}
                          title={p.scout?.onBoard ? 'No seu board (clique para tirar)' : 'Pôr no seu board'} onClick={() => dispatch({ type: 'TOGGLE_BOARD', playerId: p.id })}>📌</button>
                        <button type="button" className={`ml-1.5 text-[11px] ${cmp.includes(p.id) ? 'font-bold text-gold' : 'text-faint hover:text-ink'}`} aria-pressed={cmp.includes(p.id)}
                          title="Comparar com outro prospecto" onClick={() => alternarCmp(p.id)}>⇄</button>
                        {(p.scout?.aiHeat ?? 0) > 0 && <span className="ml-1.5 text-goldhi" title={`${p.scout?.aiHeat} GM(s) da IA investigaram`}>🔥{p.scout?.aiHeat}</span>}
                      </div></td>
                      <td className="num" title={ovr.exact ? `OVR exato: ${ovr.center}` : 'Estimativa do scout — investigue para refinar'}>
                        <GradeBadge grade={ovr.grade} exact={ovr.exact} title={GRADE_MEANING[ovr.grade]} />
                        <span className="ml-1.5 font-mono text-[11.5px] text-faint">{ovr.center}{!ovr.exact && <span className="max-sm:hidden">{ovr.label.slice(`${ovr.center}`.length)}</span>}</span>
                      </td>
                      <td className="num" title={pot.exact ? `Potencial exato: ${pot.center}` : 'Estimativa do scout — investigue para refinar'}>
                        <GradeBadge grade={pot.grade} exact={pot.exact} title={GRADE_MEANING[pot.grade]} />
                        <span className="ml-1.5 font-mono text-[11.5px] text-faint">{pot.center}{!pot.exact && <span className="max-sm:hidden">{pot.label.slice(`${pot.center}`.length)}</span>}</span>
                      </td>
                      <td className="text-dim">{p.scout?.college ?? '—'}</td>
                      <td className="num">{p.idade}</td>
                      <td className="num">
                        <span className="inline-flex gap-[3px]" title={`${p.scout?.reports ?? 0}/3 relatórios`}>
                          {[...Array(p.scout?.maxReports ?? 3)].map((_, i) => (
                            <span key={i} className="inline-block h-[8px] w-[8px] rounded-full"
                              style={{ background: i < (p.scout?.reports ?? 0) ? 'var(--color-goldhi)' : 'var(--color-line2)' }} />
                          ))}
                        </span>
                      </td>
                      <td>
                        {isUser && !d.done && (
                          <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'DRAFT_PICK', playerId: p.id, live: aoVivo })}>Draftar</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
    </>
  );
});

export function DraftScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const d = g.draftState;
  const [ord, setOrd] = usePersistentState<'proj' | 'pot' | 'ovr'>('draft.ord', 'proj');
  const [aoVivo, setAoVivo] = usePersistentState('draft.live', true);
  const [filtro, setFiltro] = useState<Player['pos'] | 'ALL'>('ALL');
  const [relogio, setRelogio] = useState(90);
  const [cmp, setCmp] = useState<string[]>([]);
  const alternarCmp = (id: string) => setCmp(c => c.includes(id) ? c.filter(x => x !== id) : [...c.slice(-1), id]);
  const clockTeam = g.draftState && !g.draftState.done ? onClock(g) : null;
  const pickKey = g.draftState ? `${g.draftState.round}-${g.draftState.pick}` : '';
  const minhaVez = clockTeam === g.userTeam;
  // IA escolhe uma por vez, com pausa para acompanhar o ticker
  useEffect(() => {
    if (!aoVivo || !clockTeam || minhaVez) return;
    const t = setTimeout(() => dispatch({ type: 'DRAFT_STEP' }), 1100);
    return () => clearTimeout(t);
  }, [aoVivo, clockTeam, minhaVez, pickKey, dispatch]);
  // relógio da sua escolha
  useEffect(() => { setRelogio(90); }, [pickKey]);
  // o relógio redesenha a tela a cada segundo; as ligações só mudam com o jogo
  const ligacoes = useMemo(() => ({ descer: tradeDownOffers(g), subir: tradeUpOffers(g) }), [g]);
  useEffect(() => {
    if (!aoVivo || !minhaVez) return;
    if (relogio <= 0) { dispatch({ type: 'DRAFT_TIMEOUT' }); return; }
    const t = setTimeout(() => setRelogio(r => r - 1), 1000);
    return () => clearTimeout(t);
  }, [aoVivo, minhaVez, relogio, dispatch]);

  const proj = useMemo(() => projectedPicks(g), [g.draftClass, g.draftState?.projecao]); // eslint-disable-line react-hooks/exhaustive-deps
  const prospects = useMemo(() =>
    ordenarProspectos(g.draftClass.filter(p => filtro === 'ALL' || p.pos === filtro), ord, proj),
    [g.draftClass, ord, proj, filtro]);

  // plano da sala de guerra: alvo caindo pausa o draft uma vez, para dar tempo de ligar
  const caindo = useMemo(() => alvosCaindo(g), [g]), plano = useMemo(() => escolhaDoPlano(g), [g]), avisados = useRef(new Set<string>());
  useEffect(() => { const novos = caindo.filter(a => !avisados.current.has(a.p.id)); if (!novos.length) return; novos.forEach(a => avisados.current.add(a.p.id)); if (!minhaVez) setAoVivo(false); }, [caindo]); // eslint-disable-line react-hooks/exhaustive-deps
  const carencias = useMemo(() => carenciasElenco(g, g.userTeam).slice(0, 5), [g]);
  // abre com as linhas visíveis e completa a lista logo depois
  const [linhas, setLinhas] = useState(30);
  useEffect(() => { const t = setTimeout(() => startTransition(() => setLinhas(120)), 80); return () => clearTimeout(t); }, []);

  if (!d) {
    return (
      <Panel title="Draft de novatos">
        <p className="font-mono text-[13px] text-dim">
          O Draft acontece na Fase 3 da offseason. A ordem é definida pela campanha: pior time escolhe primeiro,
          o campeão por último. São 7 rodadas (32 escolhas cada).
        </p>
      </Panel>
    );
  }

  const current = clockTeam ?? d.order[d.pick];
  const isUser = current === g.userTeam;
  const currentTeam = current ? teamById(g, current) : null;
  const total = 7 * 32 + Object.values(d.comp ?? {}).reduce((a, l) => a + l.length, 0);
  const done = overallPick(d) - 1;
  const mine = playersOf(g, g.userTeam).filter(p => p.rookie && p.contrato === 4);
  const userPosInRound = d.order.indexOf(g.userTeam) + 1;
  const carPos = new Map(carencias.map((c, i) => [c.pos, i]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 border border-line bg-panel2 px-4 py-2.5">
        <span className="font-mono text-[12px] text-dim">
          As notas de <b className="text-ink">Overall</b> e <b className="text-ink">Potencial</b> são estimativas do seu scouting.
          Prospectos com <span className="text-goldhi">3 relatórios</span> podem surpreender no combine (±5).
        </span>
        <button className="btn btn-sm btn-ghost ml-auto" onClick={() => dispatch({ type: 'SCREEN', screen: 'scouting' })}>
          Abrir Scouting Board »
        </button>
      </div>

      <div className="panel px-5 py-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div>
            <div className="font-disp text-[13px] font-semibold text-faint">No relógio</div>
            <div className="font-disp text-[26px] font-bold leading-tight">
              {d.done ? 'Draft encerrado' : <>Rodada {d.round}/7 — escolha {d.pick + 1}/32</>}
            </div>
          </div>
          {!d.done && currentTeam && (
            <div className="flex items-center gap-2.5">
              <TeamCrest key={currentTeam.id} {...currentTeam} size={44} />
              <div>
                <div className="font-disp text-[18px] font-bold leading-none">{currentTeam.cidade} {currentTeam.nome}</div>
                {isUser
                  ? <span className="tag border-gold/60 text-gold blink">SUA ESCOLHA — selecione abaixo</span>
                  : <span className="font-mono text-[11.5px] text-dim">sala de guerra decidindo…</span>}
                {d.pick >= 32
                  ? <span className="ml-2 text-[11.5px] text-grass">escolha compensatória</span>
                  : currentTeam.id !== d.order[d.pick] && <span className="ml-2 text-[11.5px] text-faint">pick via <TimeSigla t={teamById(g, d.order[d.pick])} size={15} /></span>}
              </div>
            </div>
          )}
          <div className="ml-auto flex flex-col items-end gap-2">
            <div className="w-52">
              <div className="mb-1 flex justify-between font-mono text-[11px] text-faint">
                <span>progresso</span><span>{done}/{total}</span>
              </div>
              <Bar pct={(done / total) * 100} color="var(--color-gold)" />
            </div>
            {!d.done && (
              <div className="flex flex-wrap justify-end gap-2">
                <button className={`btn btn-sm ${aoVivo ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={aoVivo} onClick={() => setAoVivo(v => !v)}>
                  {aoVivo ? '⏸ Pausar draft ao vivo' : '▶ Draft ao vivo'}
                </button>
                {!isUser && <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'DRAFT_AUTO' })}>Pular até minha escolha »</button>}
                <button className="btn btn-sm btn-ghost" title="Nas suas escolhas, a IA pega primeiro quem estiver no seu board" onClick={() => dispatch({ type: 'DRAFT_ALL' })}>Deixar a IA draftar tudo</button>
              </div>
            )}
          </div>
        </div>
      </div>

      {!d.done && <AvisosDoPlano caindo={caindo} plano={plano} subir={isUser ? undefined : ligacoes.subir.find(o => o.idx === d.pick && !o.mudo)?.idx} onDraftar={id => dispatch({ type: 'DRAFT_PICK', playerId: id, live: aoVivo })} onSubir={idx => dispatch({ type: 'DRAFT_TRADE_UP', idx })} />}
      {!isUser && !d.done && (() => {
        const ups = ligacoes.subir;
        if (!ups.length) return null;
        return (
          <section className="panel px-5 py-3" style={{ borderLeft: '4px solid var(--color-ice)' }} aria-label="Ligar para subir" data-ligar-subir>
            <div className="text-[13.5px] font-semibold text-ink">Ligar para subir <span className="font-normal text-dim">sua próxima é a {d.round}.{ups[0].myIdx + 1}</span></div>
            <ul className="mt-1.5 grid gap-2">{ups.map(o => { const t = teamById(g, o.teamId); return (
              <li key={o.idx} className="flex flex-wrap items-center gap-2 text-[12.5px]">
                <TeamCrest {...t} size={20} />
                <span className="min-w-[180px] flex-1 text-dim"><b className="text-ink">{gmDe(g, t.id).nome}</b>, {t.sigla}: {o.mudo ? 'não atende. Ainda lembra da última troca com você.' : <>dá a <b className="text-ink">{d.round}.{o.idx + 1}</b> pela sua {d.round}.{o.myIdx + 1} e uma {o.extraRound}ª rodada.</>}</span>
                {!o.mudo && <button className="btn btn-sm btn-ghost border-ice/60 text-ice" onClick={() => dispatch({ type: 'DRAFT_TRADE_UP', idx: o.idx })}>Subir para a {d.round}.{o.idx + 1}</button>}
              </li>); })}</ul>
          </section>
        );
      })()}

      {isUser && !d.done && (
        <div className="panel flex flex-wrap items-center gap-4 px-5 py-3" style={{ borderLeft: '4px solid var(--color-gold)' }}>
          {aoVivo && (
            <div className="text-center" aria-live="polite">
              <div className={`font-hand text-[34px] leading-none ${relogio <= 15 ? 'text-blood' : 'text-ink'}`}>{Math.floor(relogio / 60)}:{String(relogio % 60).padStart(2, '0')}</div>
              <div className="text-[11px] text-faint">no relógio</div>
            </div>
          )}
          <div className="min-w-0 flex-1" data-telefone>
            <div className="text-[13.5px] font-semibold text-ink">Telefone tocando na sala de guerra</div>
            {(() => {
              // ao vivo, as ligações chegam ao longo do relógio e cada uma vale por 35 segundos
              const todas = ligacoes.descer.map((o, i) => ({ o, chega: 85 - i * 14, vence: 85 - i * 14 - 35 }));
              const visiveis = aoVivo ? todas.filter(x => relogio <= x.chega && relogio > x.vence) : todas;
              if (!visiveis.length) return <div className="text-[12.5px] text-dim">{todas.length && aoVivo && relogio > todas[todas.length - 1].vence ? 'Aguardando ligações…' : 'Nenhuma oferta para descer nesta escolha.'}{aoVivo ? ' Se o relógio zerar, o scout escolhe por você.' : ''}</div>;
              return (
                <div className="mt-1.5 grid gap-2">
                  {visiveis.map(({ o, vence }) => {
                    const t = teamById(g, o.teamId);
                    return (
                      <div key={o.teamId} className="flex flex-wrap items-center gap-2 text-[12.5px]">
                        <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={18} />
                        <span className="min-w-[180px] flex-1 text-dim"><b className="text-ink">{gmDe(g, t.id).nome}</b>, {t.sigla}{o.alvo ? `, quer subir por um ${o.alvo.pos}` : ''}: oferece a {o.round}.{o.idx + 1} e uma {o.extraRound}ª rodada{o.futuro ? ` de ${g.settings.temporada + 2}` : ''}{o.melhorada ? ' (oferta final)' : ''}{aoVivo && <span className="ml-1 text-faint">· {relogio - vence}s</span>}</span>
                        <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'DRAFT_TRADE_DOWN', teamId: o.teamId })}>Aceitar</button>
                        {!o.melhorada && <button className="btn btn-sm btn-ghost" title="Chance de melhorar a escolha extra em uma rodada; senão ele desliga" onClick={() => dispatch({ type: 'DRAFT_PEDIR_MAIS', teamId: o.teamId })}>Pedir mais ({Math.round(chancePedirMais(g, o.teamId) * 100)}%)</button>}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {cmp.length > 0 && <CompararProspectos ids={cmp} proj={proj} carPos={carPos} carencias={carencias} onClear={() => setCmp([])} onRemove={alternarCmp} />}

      <QuadroPosicoes g={g} sel={filtro} onSel={setFiltro} />
      {!d.done && <AlvosDraft g={g} sel={filtro} onDraftar={isUser ? id => dispatch({ type: 'DRAFT_PICK', playerId: id, live: aoVivo }) : undefined} onBoard={id => dispatch({ type: 'TOGGLE_BOARD', playerId: id })} />}
      <div className="grid gap-5 lg:grid-cols-[1fr_290px]">
        <Panel title={`Prospectos universitários — ${prospects.length} ${filtro === 'ALL' ? 'disponíveis' : filtro}`} pad={false}
          right={
            <div className="flex gap-2">
              {(['proj', 'pot', 'ovr'] as const).map(o => (
                <button key={o} className={`btn btn-sm ${ord === o ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setOrd(o)}>
                  {o === 'proj' ? 'Projeção' : o === 'pot' ? 'Potencial' : 'OVR atual'}
                </button>
              ))}
            </div>
          }>
          <div className="max-h-[560px] overflow-y-auto">
            <table className="tbl">
              <thead><tr><th className={`num ${ord !== 'proj' ? 'max-sm:!hidden' : ''}`} title="Escolha geral projetada pelo consenso, com peso de posição tirado dos drafts reais">Proj.</th><th>POS</th><th>Prospecto</th><th className={`num ${ord === 'ovr' ? '!text-gold' : ''}`} aria-sort={ord === 'ovr' ? 'descending' : undefined}>Overall{ord === 'ovr' && ' ▼'}</th><th className={`num ${ord === 'pot' ? '!text-gold' : ''}`} aria-sort={ord === 'pot' ? 'descending' : undefined}>Potencial{ord === 'pot' && ' ▼'}</th><th>College</th><th className="num">Idade</th><th className="num">Rel.</th><th /></tr></thead>
              <tbody>
                <Linhas g={g} l={prospects} max={linhas} proj={proj} carencias={carencias} isUser={isUser} aoVivo={aoVivo} cmp={cmp} setCmp={setCmp} porNota={ord !== 'proj'} />
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-5">
          <SalaDeGuerra />
          <BoardPanel />
          <Panel title="Carências do elenco" pad={false}>
            {carencias.length === 0 ? <p className="px-4 py-4 text-[12.5px] text-faint">Nenhuma posição abaixo da liga: escolha o melhor disponível.</p> : (
              <ul>
                {carencias.map((c, i) => (
                  <li key={c.pos} className="border-b border-line2 px-3.5 py-2 text-[12.5px]">
                    <div className="flex items-center gap-2">
                      <PosBadge pos={c.pos} />
                      <span className={`font-semibold ${i < 3 ? 'text-ink' : 'text-dim'}`}>{i < 3 ? 'Prioridade' : 'Atenção'}</span>
                      <span className="ml-auto h-[6px] w-16 overflow-hidden rounded-full bg-line2"><span className="block h-full bg-blood" style={{ width: `${Math.min(100, c.nota * 10)}%` }} /></span>
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-faint">{c.motivos.join('; ')}</div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Últimas escolhas" pad={false}>
            {(d.log ?? []).length === 0 ? <p className="px-4 py-4 text-[12.5px] text-faint">O ticker mostra cada escolha e a reação da torcida.</p> : (
              <ul aria-live="polite">
                {[...(d.log ?? [])].slice(-8).reverse().map(e => {
                  const t = teamById(g, e.teamId);
                  const cor = e.reacao === 'roubo' ? 'text-grass' : e.reacao === 'reach' ? 'text-blood' : 'text-faint';
                  return (
                    <li key={`${e.round}-${e.pick}`} className={`border-b border-line2 px-3.5 py-2 text-[12.5px] ${e.teamId === g.userTeam ? 'bg-raise' : ''}`}>
                      <div className="flex items-center gap-2">
                        <span className="w-9 text-[11px] text-faint">{e.round}.{e.pick}</span>
                        <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={18} />
                        <PosBadge pos={e.pos} />
                        <span className="truncate font-semibold">{e.nome}</span>
                      </div>
                      <div className={`ml-11 text-[11.5px] ${cor}`}>{reacaoTexto(e)}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <Panel title="Minhas escolhas" pad={false}>
            {mine.length === 0 ? (
              <p className="px-4 py-4 font-mono text-[12px] text-faint">
                Você escolhe na posição {userPosInRound} de cada rodada. Nenhum novato contratado ainda.
              </p>
            ) : (
              mine.map(p => (
                <div key={p.id} className="flex items-center gap-2.5 border-b border-line2 px-3.5 py-[7px] font-mono text-[12px]">
                  <PosBadge pos={p.pos} />
                  <span className="truncate">{p.nome}</span>
                  <span className="ml-auto text-faint">{p.scout?.college ?? ''}</span>
                  <Ovr v={p.ovr} pot={p.pot} />
                </div>
              ))
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function CompararProspectos({ ids, proj, carPos, carencias, onClear, onRemove }: {
  ids: string[]; proj: Map<string, number>; carPos: Map<Player['pos'], number>; carencias: ReturnType<typeof carenciasElenco>;
  onClear: () => void; onRemove: (id: string) => void;
}) {
  const { st } = useGame();
  const g = st.game!;
  const ps = ids.map(id => g.draftClass.find(p => p.id === id)).filter((p): p is Player => !!p);
  if (!ps.length) return null;
  if (ps.length === 1) return (
    <div className="panel px-4 py-2.5 text-[12.5px] text-dim">Comparando <b className="text-ink">{ps[0].nome}</b>: clique em ⇄ em outro prospecto. <button className="btn btn-sm btn-ghost ml-2" onClick={onClear}>Limpar</button></div>
  );
  const [a, b] = ps;
  type Linha = { k: string; v: (p: Player) => number | null; fmt: (n: number, p: Player) => string; menor?: boolean };
  const est = (p: Player, k: 'ovr' | 'pot') => estimateAspect(p, k);
  const linhas: Linha[] = [
    { k: 'Projeção (escolha geral)', v: p => proj.get(p.id) ?? null, fmt: n => `#${n}`, menor: true },
    { k: 'Overall estimado', v: p => est(p, 'ovr').center, fmt: (_, p) => est(p, 'ovr').label },
    { k: 'Potencial estimado', v: p => est(p, 'pot').center, fmt: (_, p) => est(p, 'pot').label },
    { k: 'Idade', v: p => p.idade, fmt: n => `${n}`, menor: true },
    { k: '40 jardas', v: p => p.scout?.combine?.quarenta ?? null, fmt: n => `${n.toFixed(2)}s`, menor: true },
    { k: 'Supino (reps)', v: p => p.scout?.combine?.supino ?? null, fmt: n => `${n}` },
    { k: 'Salto vertical', v: p => p.scout?.combine?.salto ?? null, fmt: n => `${n}` },
    { k: '3-cone', v: p => p.scout?.combine?.cone ?? null, fmt: n => `${n.toFixed(2)}s`, menor: true },
    { k: 'Relatórios', v: p => p.scout?.reports ?? 0, fmt: n => `${n}/3` },
  ];
  const enc = (p: Player) => carPos.has(p.pos) ? `carência nº ${carPos.get(p.pos)! + 1}: ${carencias[carPos.get(p.pos)!].motivos[0]}` : 'posição sem carência';
  return (
    <Panel title="Comparar prospectos" right={<button className="btn btn-sm btn-ghost" onClick={onClear}>Limpar</button>} pad={false}>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th />{[a, b].map(p => (
            <th key={p.id} className="num"><span className="inline-flex items-center gap-1.5"><PosBadge pos={p.pos} /><PlayerLink p={p} /><button className="text-faint hover:text-blood" aria-label={`Tirar ${p.nome} da comparação`} onClick={() => onRemove(p.id)}>✕</button></span></th>))}</tr></thead>
          <tbody>
            <tr><td className="text-dim">College</td>{[a, b].map(p => <td key={p.id} className="num">{p.scout?.college ?? '–'}</td>)}</tr>
            {linhas.map(l => {
              const va = l.v(a), vb = l.v(b);
              const melhor = va == null || vb == null || va === vb ? null : (l.menor ? va < vb : va > vb) ? a.id : b.id;
              return <tr key={l.k}><td className="text-dim">{l.k}</td>{[a, b].map(p => { const v = l.v(p); return <td key={p.id} className={`num ${melhor === p.id ? 'font-semibold text-grass' : ''}`}>{v == null ? '–' : l.fmt(v, p)}</td>; })}</tr>;
            })}
            <tr><td className="text-dim">Personalidade</td>{[a, b].map(p => <td key={p.id} className="num">{p.scout?.entrevista ? PERSONALIDADE_INFO[personalidade(p)].label : <span className="text-faint">sem entrevista</span>}</td>)}</tr>
            <tr><td className="text-dim">Histórico</td>{[a, b].map(p => <td key={p.id} className="num">{!fichaConhecida(p) ? <span className="text-faint">sem entrevista</span> : p.ficha ? <TagFicha p={p} /> : 'Limpo'}</td>)}</tr>
            <tr><td className="text-dim">Visita ao CT</td>{[a, b].map(p => <td key={p.id} className="num">{p.scout?.visita ? <TagEncaixe p={p} /> : <span className="text-faint">sem visita</span>}</td>)}</tr>
            <tr><td className="text-dim">Encaixe no elenco</td>{[a, b].map(p => <td key={p.id} className={`num text-[12px] ${carPos.has(p.pos) ? 'text-blood' : 'text-faint'}`}>{enc(p)}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="px-4 py-2 text-[11.5px] text-faint">Notas são estimativas do seu scouting; mais relatórios estreitam a faixa. Verde marca o melhor dos dois em cada linha.</p>
    </Panel>
  );
}

