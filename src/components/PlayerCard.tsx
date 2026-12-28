import { qtd } from '../game/texto';
import { prazoLesao } from '../game/injuries';
import { nomePapel } from '../game/papel';
import { ListaNegociacoes } from './Negociacoes';
import { negociacoesCom } from '../game/negociacoes';
import { MapaTemporada, MapasLadoALado } from './MapaTemporada';
import { marcosProximos } from '../game/premios';
import { TagCapitao, TagFicha, TagPersonalidade, TagVisitasIA } from './Tracos';
import { Insignias, PatchesDoJogador } from './Patches';
import { carreiraAteAgora } from '../game/seasonStats';
import { textoIncentivo } from '../game/incentivos';
import { useEffect, useRef, type ReactNode } from 'react';
import { usePersistentState } from '../state/persist';
import { AcoesCartao } from './AcoesCartao';
import { useGame } from '../state/store';
import { ATTR_FULL, ATTR_KEYS, OVR_WEIGHTS, POS_LABEL, POS_STATS } from '../game/data';
import { deadCapIfCut } from '../game/contracts';
import { estimateAspect } from '../game/scouting';
import { ehProspecto } from '../game/ficha';
import { Ovr, PosBadge, TeamCrest, TimeSigla } from './ui';
import { Portrait } from './Portrait';
import { LineChart, Legend, SERIES } from './charts';
import { RetiredCard } from './RetiredCard';
import { projecaoOvr } from '../game/valor';
import type { AttrKey, GameState, Player, PlayerStats } from '../game/types';

export function findPlayer(g: GameState, id: string): Player | undefined {
  return g.players.find(p => p.id === id) ?? g.faPool.find(p => p.id === id) ?? g.draftClass.find(p => p.id === id);
}

/** Jogadores da mesma tabela, lista ou painel, na ordem da tela: é por onde as setas do cartão passam. */
function listaDe(el: HTMLElement): string[] | undefined {
  const ids = (r: Element | null) => r ? [...new Set([...r.querySelectorAll<HTMLElement>('.player-link[data-pid]')].map(x => x.dataset.pid!))] : [];
  const perto = ids(el.closest('table, ol, ul')), l = perto.length > 1 ? perto : ids(el.closest('.panel'));
  return l.length > 1 ? l : undefined;
}

/** Nome clicável que abre o cartão do jogador. */
export function PlayerLink({ p, className = '', face = false }: { p: Pick<Player, 'id' | 'nome'> & Partial<Pick<Player, 'teamId'>>; className?: string; face?: boolean }) {
  const { dispatch } = useGame();
  return (
    <button type="button" data-pid={p.id} className={`player-link ${face ? 'inline-flex items-center gap-2' : ''} ${className}`}
      onClick={e => { e.stopPropagation(); dispatch({ type: 'OPEN_CARD', playerId: p.id, lista: listaDe(e.currentTarget) }); }}>
      {face && <Portrait p={{ id: p.id, nome: p.nome, teamId: p.teamId ?? null }} size={26} />}
      {p.nome}
    </button>
  );
}

/** Colunas do histórico: as estatísticas distintas da posição (OL só tem jogos). */
const histCols = (pos: Player['pos']) => POS_STATS[pos].map((k, i) => ({ ...k, i })).filter((k, i, a) => k.k !== 'jogos' && a.findIndex(x => x.k === k.k) === i);

const STATUS_LABEL = { TIT: 'Titular', RES: 'Reserva', PS: 'Practice squad', IR: 'Injured reserve' } as const;

function StatRow({ p, stats, label }: { p: Player; stats: PlayerStats; label: string }) {
  const keys = POS_STATS[p.pos].filter((k, i, a) => a.findIndex(x => x.k === k.k) === i);
  const extra = p.pos === 'QB' && stats.att > 0 ? [{ label: 'Aproveitamento', v: `${Math.round(stats.cmp / stats.att * 100)}%` }]
    : p.pos === 'RB' && stats.car > 0 ? [{ label: 'Jardas/carregada', v: (stats.ry / stats.car).toFixed(1) }]
    : p.pos === 'K' && stats.fgT > 0 ? [{ label: 'Aproveitamento', v: `${Math.round(stats.fgM / stats.fgT * 100)}%` }]
    : p.pos === 'P' && stats.punts > 0 ? [{ label: 'Média', v: (stats.puntYds / stats.punts).toFixed(1) }] : [];
  const cells = [{ label: 'Jogos', v: String(stats.jogos) }, ...keys.filter(k => k.k !== 'jogos').map(k => ({ label: k.label, v: String(Math.round(stats[k.k])) })), ...extra];
  return (
    <div>
      <div className="mb-1.5 text-[12px] text-faint">{label}</div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {cells.map(c => (
          <div key={c.label} className="rounded-md border border-line2 bg-panel2 px-2 py-1.5">
            <div className="text-[18px] font-bold leading-tight text-ink">{c.v}</div>
            <div className="text-[11px] text-faint">{c.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PlayerCard() {
  const { st, dispatch } = useGame();
  const close = useRef<HTMLButtonElement>(null);
  const g = st.game;
  const p = g && st.cardId ? findPlayer(g, st.cardId) : undefined;
  // quem saiu do jogo com o cartão aberto (corte, troca de fase) some da lista
  const lista = g ? (st.cardLista ?? []).filter(id => id === st.cardId || findPlayer(g, id)) : [];
  const pos = p ? lista.indexOf(p.id) : -1;
  const irPara = (d: number) => { const id = pos >= 0 ? lista[pos + d] : undefined; if (id) dispatch({ type: 'OPEN_CARD', playerId: id, lista: st.cardLista }); };
  useEffect(() => {
    if (!p) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { dispatch({ type: 'CLOSE_CARD' }); return; }
      if (st.compareId || st.search || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input, select, textarea')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); irPara(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); irPara(1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const aberto = !!p;
  useEffect(() => { if (aberto) close.current?.focus(); }, [aberto]);
  if (g && !p && st.cardId && g.aposentados?.[st.cardId]) return <RetiredCard g={g} id={st.cardId} a={g.aposentados[st.cardId]} />;
  if (!g || !p) return null;
  const q = st.compareId ? findPlayer(g, st.compareId) : undefined;
  if (q) return <CompareCard g={g} a={p} b={q} onClose={() => dispatch({ type: 'CLOSE_CARD' })} onBack={() => dispatch({ type: 'COMPARE', playerId: null })} />;

  const team = p.teamId ? g.teams.find(t => t.id === p.teamId) : undefined;
  const sigla = (id: string) => g.teams.find(t => t.id === id)?.sigla ?? id.toUpperCase();
  const pesos = new Map<AttrKey, number>(OVR_WEIGHTS[p.pos]);
  const attrs = [...ATTR_KEYS].sort((a, b) => (pesos.get(b.k) ?? 0) - (pesos.get(a.k) ?? 0));
  const prospecto = ehProspecto(p);
  const revelado = !prospecto || estimateAspect(p, 'ovr').exact;
  // o combine mede o físico: velocidade (40 jardas), força (supino → bloqueio) e fôlego
  const attrVisivel = (k: AttrKey) => revelado || (!!p.scout?.combine && (k === 'velocidade' || k === 'bloqueio' || k === 'resistencia'));
  const ovrTxt = revelado ? null : estimateAspect(p, 'ovr').label;
  const potTxt = revelado ? p.pot : estimateAspect(p, 'pot').label;
  const hist = p.hist ?? [];
  // na offseason o ano encerrado já está no histórico: o ponto atual é o da próxima temporada
  const anoAtual = g.settings.fase === 'OFF' ? g.settings.temporada + 1 : g.settings.temporada;
  const proj = p.teamId || g.faPool.includes(p) ? projecaoOvr(g, p, 3) : [];
  const anos = p.contract?.capHits.length ?? p.contrato;
  const isMine = p.teamId === g.userTeam;
  const conversas = negociacoesCom(g, p.id);
  const nTraj = (p.eventos?.length ?? 0) + (p.draft && !p.eventos?.some(e => e.txt.startsWith('Draftado')) ? 1 : 0);

  return (
    <div className="card-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3"
      onClick={() => dispatch({ type: 'CLOSE_CARD' })}>
      <div role="dialog" aria-modal="true" aria-labelledby="pc-name"
        className="player-card relative flex max-h-[min(700px,calc(100dvh-24px))] w-full max-w-[760px] flex-col overflow-hidden rounded-xl border border-line bg-panel"
        onClick={e => e.stopPropagation()}>
        <div className="flex shrink-0 items-center gap-3 border-b border-line2 py-3 pl-4 pr-12 sm:gap-4 sm:pl-5 sm:pr-14" style={{ borderTop: `5px solid ${team?.cor ?? 'var(--color-line)'}` }}>
          <div className="relative shrink-0">
            <Portrait p={p} size={72} className="rounded-lg" />
            {team && <span className="absolute -bottom-2 -right-2"><TeamCrest cor={team.cor} cor2={team.cor2} sigla={team.sigla} conf={team.conf} size={30} /></span>}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="pc-name" className="font-hand break-words text-[20px] sm:truncate sm:text-[26px] leading-tight text-ink">{p.nome}</h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-dim">
              <PosBadge pos={p.pos} /> <span className={p.pos === 'LB' ? '' : 'hidden sm:inline'}>{nomePapel(p) ?? POS_LABEL[p.pos]}</span>
              <span>{p.idade} anos</span>
              <span>{team ? `${team.cidade} ${team.nome}` : prospecto ? `Prospecto${p.scout?.college ? `, ${p.scout.college}` : ''}` : 'Free agent'}</span>
              {p.teamId && <span className="tag">{STATUS_LABEL[p.status]}</span>}
              <TagCapitao p={p} />
              {p.despedida && <span className="tag border-gold/60 text-gold" title="Avisou que se aposenta no fim da temporada">Última temporada</span>}
              {(!prospecto || p.scout?.entrevista) && <TagPersonalidade p={p} sempre />}
              <TagFicha p={p} />
              {prospecto && <TagVisitasIA p={p} />}
              {p.lesao > 0 && <span className="tag border-blood/60 text-blood">{p.lesaoTipo ?? 'Lesão'}: {prazoLesao(g, p)}</span>}
              {p.suspenso && <span className="tag border-blood/60 text-blood">Suspensão de {p.suspenso.jogos} jogo{p.suspenso.jogos > 1 ? 's' : ''}{p.suspenso.recurso ? ', em recurso' : ''}</span>}
            </div>
          </div>
          <div className="text-center">
            <div className="text-[40px] font-bold leading-none">{ovrTxt ? <span className="text-[28px] text-dim">{ovrTxt}</span> : <Ovr v={p.ovr} />}</div>
            <div className="mt-1 text-[11.5px] text-faint">nota · pot. {potTxt}</div>
            <button className="btn btn-ghost btn-sm mt-1.5" onClick={() => dispatch({ type: 'SEARCH', mode: 'compare' })}>Comparar</button>
          </div>
          <button ref={close} className="btn btn-ghost btn-sm absolute right-3 top-3" aria-label="Fechar cartão" onClick={() => dispatch({ type: 'CLOSE_CARD' })}>✕</button>
        </div>

        {pos >= 0 && lista.length > 1 && (
          <nav className="flex shrink-0 items-center justify-between gap-2 border-b border-line2 px-3 py-1 text-[12px] text-faint" aria-label="Jogadores da lista">
            <button type="button" className="btn btn-sm btn-ghost" disabled={pos === 0} title="Seta para a esquerda" onClick={() => irPara(-1)}>‹ Anterior</button>
            <span data-posicao>{pos + 1} de {lista.length}</span>
            <button type="button" className="btn btn-sm btn-ghost" disabled={pos === lista.length - 1} title="Seta para a direita" onClick={() => irPara(1)}>Próximo ›</button>
          </nav>)}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-corpo-cartao tabIndex={0} aria-label="Dados do jogador">
        <AcoesCartao key={p.id} g={g} p={p} />
        <div className="grid gap-5 p-5 md:grid-cols-[1fr_1.1fr]">
          <section aria-label="Qualidades">
            <h3 className="mb-2 text-[13px] font-semibold text-dim">Qualidades</h3>
            <ul className="space-y-1.5">
              {attrs.filter(({ k }) => pesos.get(k)).map(({ k }) => {
                const v = p.attrs[k]; const w = pesos.get(k) ?? 0;
                const cor = v >= 80 ? 'var(--color-grass)' : v >= 65 ? 'var(--color-ice)' : v >= 50 ? 'var(--color-faint)' : 'var(--color-blood)';
                return (
                  <li key={k} className={w ? '' : 'opacity-55'}>
                    <div className="flex justify-between text-[12.5px]">
                      <span className="text-ink">{ATTR_FULL[k]}{w >= 20 && <span className="ml-1.5 text-[11px] text-gold">chave</span>}</span>
                      <b className="text-ink">{attrVisivel(k) ? v : '?'}</b>
                    </div>
                    <div className="bar mt-0.5 w-full" style={{ height: 7 }}><i style={{ width: `${attrVisivel(k) ? v : 0}%`, background: cor }} /></div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[12px] text-faint">Pesam pouco na posição: {attrs.filter(({ k }) => !pesos.get(k)).map(({ k }) => `${ATTR_FULL[k].toLowerCase()} ${attrVisivel(k) ? p.attrs[k] : '?'}`).join(', ')}.</p>
            {!revelado && <p className="mt-2 text-[12px] text-faint">Complete os relatórios de scouting para revelar todas as qualidades{p.scout?.combine ? '' : '; o combine revela o físico'}.</p>}
            {p.scout?.combine && (
              <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                {([['40 jardas', `${p.scout.combine.quarenta.toFixed(2)}s`], ['Supino', `${p.scout.combine.supino} rep.`], ['Salto', `${p.scout.combine.salto}"`], ['3-cone', `${p.scout.combine.cone.toFixed(2)}s`]] as const).map(([k, v]) => (
                  <div key={k} className="rounded-md border border-line2 bg-panel2 px-1 py-1.5"><div className="font-semibold text-ink">{v}</div><div className="text-[11px] text-faint">{k}</div></div>
                ))}
              </div>
            )}
          </section>

          <section aria-label="Contrato e carreira" className="space-y-4">
            <div className="grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-3">
              {[
                ['Salário', `$${p.salario.toFixed(1)}M`],
                ['Contrato', `${anos} ano${anos === 1 ? '' : 's'}`],
                ['Garantido', p.contract ? `$${p.contract.guaranteed.toFixed(1)}M` : '—'],
                ...(isMine ? [['Dead cap se cortar', `$${deadCapIfCut(p).toFixed(1)}M`]] : []),
                ['Moral', String(Math.round(p.moral))],
                ['Clutch', String(Math.round(p.clutchRating))],
                ['Pro Bowls', String(p.careerProBowls ?? 0)],
                ['Títulos', String(p.careerChampionships ?? 0)],
                ['Jogos na carreira', String(p.jogosCarreira)],
              ].map(([k, v]) => (
                <div key={k}><div className="text-[11.5px] text-faint">{k}</div><div className="font-semibold text-ink">{v}</div></div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-4 border-t border-line2 p-5">
          {p.stats.jogos > 0
            ? <StatRow p={p} stats={p.stats} label={`Temporada ${g.settings.temporada}`} />
            : <p className="text-[13px] text-faint">Ainda não entrou em campo na temporada {g.settings.temporada}.</p>}
          <div className="space-y-2">
          <AnoAnterior g={g} p={p} />
          {!!g.mapaAno?.jog[p.id] && <Secao id="mapa" titulo={`Mapa de ${g.mapaAno.ano}`} resumo={`${g.mapaAno.jog[p.id].length / 3} jogadas`}><MapaTemporada g={g} p={p} /></Secao>}
          {temPremios(g, p) && <Secao id="premios" titulo="Prêmios e marcos" resumo={`${qtd(p.careerProBowls ?? 0, 'Pro Bowl')}, ${qtd(p.careerChampionships ?? 0, 'título')}`}><PatchesDoJogador p={p} /></Secao>}
          {p.careerStats && p.careerStats.jogos > 0 && <Secao id="carreira" titulo="Números da carreira" resumo={`${carreiraAteAgora(g, p).jogos} jogos`}><StatRow p={p} stats={carreiraAteAgora(g, p)} label="Carreira" /></Secao>}
          <CarreiraContratual p={p} />
          {conversas.length > 0 && <Secao id="propostas" titulo="Suas propostas" resumo={`${conversas.length} proposta${conversas.length > 1 ? 's' : ''}`}><ListaNegociacoes itens={conversas.slice(0, 12)} /></Secao>}
          {nTraj > 0 && <Secao id="trajetoria" titulo="Trajetória" resumo={qtd(nTraj, 'evento')}><Trajetoria g={g} p={p} /></Secao>}
          {hist.length >= 2 && (
            <Secao id="evolucao" titulo="Evolução da nota" resumo={`${hist[0][2]} em ${hist[0][0]}, ${p.ovr} hoje`}>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2"><span className="text-[12px] text-faint">Evolução da nota por temporada</span>
                <Legend items={[{ name: 'OVR', color: SERIES[0] }, { name: 'Projeção pela idade', color: SERIES[0], kind: 'dash' }, { name: 'Potencial hoje', color: 'rgb(var(--ink-rgb) / .45)', kind: 'dash' }]} /></div>
              <LineChart height={150} x={[...hist.map(h => h[0]), anoAtual, ...proj.map((_, k) => anoAtual + k + 1)]} refY={p.pot} refLabel={`Potencial ${p.pot}`}
                series={[{ name: 'OVR', color: SERIES[0], values: [...hist.map(h => h[2]), p.ovr, ...proj.map(() => null)] },
                  { name: 'Projeção', color: SERIES[0], dash: true, values: [...hist.map(() => null), p.ovr, ...proj] }]}
                xTitle={i => i < hist.length ? `${hist[i][0]} · ${sigla(hist[i][1])} · ${hist[i][3]} jogos` : i === hist.length ? `${anoAtual} (atual)` : `${anoAtual + i - hist.length} (projeção, ${p.idade + i - hist.length} anos)`} />
              <p className="mt-1 text-[11.5px] text-faint">Projeção pela curva de idade dos {p.pos} da liga: {proj.map((v, k) => `${anoAtual + k + 1}: ${v}`).join(' · ')}.</p>
            </Secao>
          )}
          {hist.length > 0 && (
            <Secao id="temporadas" titulo="Temporada a temporada" resumo={qtd(hist.length, 'temporada')}><div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Ano</th><th>Time</th><th className="num">Nota</th><th className="num">Jogos</th>
                  {histCols(p.pos).map(k => <th key={k.i} className="num">{k.label}</th>)}</tr></thead>
                <tbody>
                  {[...hist].reverse().map(h => (
                    <tr key={h[0]}><td>{h[0]}</td><td><TimeSigla t={g.teams.find(t => t.id === h[1])} size={16} /></td><td className="num"><Ovr v={h[2]} /></td><td className="num">{h[3]}</td>
                      {histCols(p.pos).map(k => <td key={k.i} className="num">{h[4 + k.i]}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div></Secao>
          )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

/** Este ano contra o anterior: por jogo, para comparar mesmo no meio da temporada. */
function AnoAnterior({ g, p }: { g: GameState; p: Player }) {
  const ant = [...(p.hist ?? [])].reverse().find(h => h[0] < g.settings.temporada);
  if (!ant || !ant[3] || !p.stats.jogos) return null;
  const j = p.stats.jogos, f1 = (v: number) => v.toFixed(1).replace('.', ',');
  const linhas = [
    { label: 'Nota', a: ant[2], b: p.ovr, nota: true, menor: false },
    ...histCols(p.pos).map(k => ({ label: k.label, a: Number(ant[4 + k.i]) / ant[3], b: p.stats[k.k] / j, nota: false, menor: p.pos === 'QB' && k.k === 'int' })),
  ];
  const chave = linhas[1], pct = chave && chave.a > 0 ? Math.round((chave.b / chave.a - 1) * 100) : null;
  return (
    <Secao id="anoanterior" titulo={`${g.settings.temporada} contra ${ant[0]}`} resumo={pct == null ? `nota ${ant[2]} para ${p.ovr}` : `${chave.label.toLowerCase()} por jogo ${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%`}>
      <div className="overflow-x-auto"><table className="tbl">
        <thead><tr><th>Por jogo</th><th className="num">{ant[0]}</th><th className="num">{g.settings.temporada}</th><th className="num">Diferença</th></tr></thead>
        <tbody>{linhas.map(l => { const d = Math.round((l.b - l.a) * 10) / 10, bom = l.menor ? d < 0 : d > 0; return (
          <tr key={l.label}><td>{l.label}</td><td className="num">{l.nota ? l.a : f1(l.a)}</td><td className="num">{l.nota ? l.b : f1(l.b)}</td>
            <td className={`num ${d === 0 ? 'text-faint' : bom ? 'text-grass' : 'text-blood'}`}>{d === 0 ? 'igual' : `${d > 0 ? '▲' : '▼'} ${l.nota ? Math.abs(d) : f1(Math.abs(d))}`}</td></tr>); })}</tbody>
      </table></div>
      <p className="mt-1.5 text-[11.5px] text-faint">{ant[3]} jogos em {ant[0]}{ant[1] !== p.teamId ? ` pelo ${g.teams.find(t => t.id === ant[1])?.sigla ?? ant[1].toUpperCase()}` : ''}, {j} em {g.settings.temporada}.</p>
    </Secao>
  );
}

const temPremios = (g: GameState, p: Player) => !!p.patches?.length || marcosProximos(g, p).length > 0;

/** Bloco que abre e fecha; o que você deixa aberto continua aberto no próximo cartão. */
function Secao({ id, titulo, resumo, children }: { id: string; titulo: string; resumo?: string; children: ReactNode }) {
  const [aberta, setAberta] = usePersistentState(`cartao.${id}`, false);
  return (
    <section className="rounded border border-line2">
      <button type="button" className="flex w-full items-baseline gap-2 px-3 py-2 text-left text-[13px]" aria-expanded={aberta} data-secao={id} onClick={() => setAberta(!aberta)}>
        <span className="text-faint" aria-hidden>{aberta ? '▾' : '▸'}</span><b className="font-semibold text-ink">{titulo}</b>{resumo && <span className="ml-auto text-[12px] text-faint">{resumo}</span>}
      </button>
      {aberta && <div className="border-t border-line2 p-3">{children}</div>}
    </section>
  );
}

/** Linha do tempo: draft, contratos, trocas, prêmios e títulos. */
function Trajetoria({ g, p }: { g: GameState; p: Player }) {
  const ev = [...(p.eventos ?? [])];
  if (p.draft && !ev.some(e => e.txt.startsWith('Draftado'))) {
    const t = g.teams.find(x => x.id === p.draft!.teamId);
    ev.unshift({ ano: p.draft.ano, txt: `Draftado por ${t?.sigla ?? '?'} · R${p.draft.round}, escolha #${p.draft.pick}` });
  }
  if (!ev.length) return null;
  const anos = [...new Set(ev.map(e => e.ano))].sort((a, b) => b - a);
  return (
    <div>
      <div className="mb-1.5 text-[12px] text-faint">Trajetória</div>
      <ol className="border-l-2 border-line2 pl-3">
        {anos.map(a => (
          <li key={a} className="relative pb-2 last:pb-0">
            <span className="absolute -left-[17px] top-[5px] h-2 w-2 rounded-full bg-gold" />
            <span className="font-mono text-[11.5px] text-faint">{a}</span>
            {ev.filter(e => e.ano === a).map((e, i) => <div key={i} className="text-[13px] text-ink">{e.txt}</div>)}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Notas e números que o usuário pode ver (prospecto não revelado fica oculto). */
const known = (p: Player) => !ehProspecto(p) || estimateAspect(p, 'ovr').exact;

function CompareCard({ g, a, b, onClose, onBack }: { g: GameState; a: Player; b: Player; onClose: () => void; onBack: () => void }) {
  const { dispatch } = useGame();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onBack(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);
  const pesos = new Map<AttrKey, number>(OVR_WEIGHTS[a.pos]);
  const attrs = [...ATTR_KEYS].sort((x, y) => (pesos.get(y.k) ?? 0) - (pesos.get(x.k) ?? 0));
  const ka = known(a), kb = known(b);
  const team = (p: Player) => p.teamId ? g.teams.find(t => t.id === p.teamId) : undefined;
  const anos = (p: Player) => p.contract?.capHits.length ?? p.contrato;
  const linhas: { label: string; va: number | null; vb: number | null; fmt?: (v: number) => string; menorMelhor?: boolean }[] = [
    { label: 'Nota', va: ka ? a.ovr : null, vb: kb ? b.ovr : null },
    { label: 'Potencial', va: ka ? a.pot : null, vb: kb ? b.pot : null },
    { label: 'Idade', va: a.idade, vb: b.idade, menorMelhor: true },
    { label: 'Salário', va: a.teamId ? a.salario : null, vb: b.teamId ? b.salario : null, fmt: v => `$${v}M`, menorMelhor: true },
    { label: 'Contrato (anos)', va: a.teamId ? anos(a) : null, vb: b.teamId ? anos(b) : null },
    ...POS_STATS[a.pos].filter((k, i, arr) => arr.findIndex(x => x.k === k.k) === i)
      .map(k => ({ label: `${k.label} (temp.)`, va: a.stats[k.k] ?? 0, vb: b.stats[k.k] ?? 0 })),
  ];
  const cell = (v: number | null, o: number | null, menor?: boolean, fmt?: (v: number) => string) => {
    const melhor = v != null && o != null && v !== o && (menor ? v < o : v > o);
    return <td className={`num ${melhor ? 'font-bold text-grass' : ''}`}>{v == null ? '?' : fmt ? fmt(v) : Math.round(v * 10) / 10}</td>;
  };
  const Head = ({ p }: { p: Player }) => {
    const t = team(p);
    return (
      <th className="w-[38%] text-left">
        <div className="flex items-center gap-2">
          <Portrait p={p} size={48} />
          <button className="player-link font-hand text-[20px] leading-tight" onClick={() => dispatch({ type: 'OPEN_CARD', playerId: p.id })}>{p.nome}</button>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[12px] font-normal text-faint"><PosBadge pos={p.pos} />{t ? <TimeSigla t={t} size={16} /> : ehProspecto(p) ? 'Prospecto' : 'Free agent'}</div>
      </th>
    );
  };
  return (
    <div className="card-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Comparação: ${a.nome} e ${b.nome}`}
        className="player-card relative flex max-h-[min(700px,calc(100dvh-24px))] w-full max-w-[760px] flex-col overflow-hidden rounded-xl border border-line bg-panel" onClick={e => e.stopPropagation()}>
        <div className="flex shrink-0 items-center gap-2 border-b border-line2 px-5 py-3">
          <button className="btn btn-ghost btn-sm" onClick={onBack}>‹ Voltar ao cartão</button>
          <button className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: 'SEARCH', mode: 'compare' })}>Trocar jogador</button>
          <button className="btn btn-ghost btn-sm ml-auto" aria-label="Fechar" onClick={onClose}>✕</button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-5">
          <table className="tbl">
            <thead><tr><th className="text-left"></th><Head p={a} /><Head p={b} /></tr></thead>
            <tbody>
              <tr><td className="align-top text-dim">Prêmios</td><td><Insignias fonte={a} size={32} vazio="—" /></td><td><Insignias fonte={b} size={32} vazio="—" /></td></tr>
              {linhas.map(l => <tr key={l.label}><td className="text-dim">{l.label}</td>{cell(l.va, l.vb, l.menorMelhor, l.fmt)}{cell(l.vb, l.va, l.menorMelhor, l.fmt)}</tr>)}
              {attrs.map(({ k }) => (
                <tr key={k} className={pesos.get(k) ? '' : 'opacity-55'}>
                  <td className="text-dim">{ATTR_FULL[k]}{(pesos.get(k) ?? 0) >= 20 && <span className="ml-1.5 text-[11px] text-gold">chave</span>}</td>
                  {cell(ka ? a.attrs[k] : null, kb ? b.attrs[k] : null)}{cell(kb ? b.attrs[k] : null, ka ? a.attrs[k] : null)}
                </tr>
              ))}
            </tbody>
          </table>
          <MapasLadoALado g={g} a={a} b={b} />
          {a.pos !== b.pos && <p className="mt-3 text-[12px] text-faint">Posições diferentes: as qualidades seguem os pesos de {a.pos}.</p>}
        </div>
      </div>
    </div>
  );
}

/** Contrato ano a ano, incentivos, tags, pactos, impasses e leilão da FA num lugar só. */
function CarreiraContratual({ p }: { p: Player }) {
  const { st } = useGame();
  const g = st.game!;
  const sigla = (id: string) => g.teams.find(t => t.id === id)?.sigla ?? id;
  const impasseAgora = !!(p.holdout || p.holdin);
  const nImp = (p.impasses?.length ?? 0) + (impasseAgora ? 1 : 0);
  const caps = p.contract?.capHits ?? [];
  // na offseason, o 1º ano do contrato é a próxima temporada
  const ano0 = g.settings.temporada + (g.settings.fase === 'OFF' ? 1 : 0);
  const extras = [nImp && qtd(nImp, 'impasse'), p.tagAnos?.length && qtd(p.tagAnos.length, 'tag'), p.leilao?.lances.length && 'leilão na FA', p.pacto && 'pacto'].filter(Boolean);
  if (!p.teamId && !extras.length) return null;
  return (
    <details className="rounded border border-line2 px-3 py-2" open={impasseAgora}>
      <summary className="cursor-pointer text-[12px] text-faint">
        Carreira contratual{caps.length ? ` · ${qtd(caps.length, 'ano')} de contrato` : ''}{extras.length ? ` · ${extras.join(' · ')}` : ''}{p.holdout ? ' · em holdout agora' : p.holdin ? ' · em hold-in agora' : ''}
      </summary>
      <div className="mt-2 space-y-2.5 text-[12px] text-dim">
        {caps.length > 0 && (
          <div>
            <div className="mb-1 text-[11px] text-faint">Cap hit por temporada</div>
            <div className="flex flex-wrap gap-1.5">{caps.map((h, i) => {
              const livre = p.contract?.saidaApos != null && i >= p.contract.saidaApos;
              return <span key={i} className={`tag ${livre ? 'border-grass/60 text-grass' : i === 0 ? 'border-gold/70 text-goldhi' : 'border-line text-dim'}`} title={livre ? 'Sem garantia: cortar não gera dead cap' : undefined}>{ano0 + i}: ${h.toFixed(1)}M{livre ? ' · livre' : ''}</span>;
            })}</div>
          </div>
        )}
        <ul className="space-y-0.5 font-mono text-[11.5px]">
          {p.incentivo && <li><span className="text-faint">Incentivo</span> ${p.incentivo.valor.toFixed(1)}M por {textoIncentivo(p, p.incentivo.tipo)}</li>}
          {p.tagAnos?.length ? <li><span className="text-faint">Franchise tag</span> {p.tagAnos.join(', ')}</li> : null}
          {p.pacto && <li><span className="text-faint">Pacto</span> sem impasse até {p.pacto}</li>}
        </ul>
        {nImp > 0 && (
          <div>
            <div className="mb-1 text-[11px] text-faint">Impasses</div>
            <ul className="space-y-0.5 font-mono text-[11.5px]">
              {impasseAgora && <li className="flex gap-2"><span className="w-12 shrink-0 text-faint">agora</span><b className={p.holdout ? 'text-blood' : 'text-gold'}>{p.holdout ? 'Holdout' : 'Hold-in'}</b><span>{p.holdoutSemanas ?? 0} sem.{p.multasImpasse ? ` · multas $${p.multasImpasse.toFixed(1)}M` : ''} · em andamento</span></li>}
              {[...(p.impasses ?? [])].reverse().map((x, i) => (
                <li key={i} className="flex gap-2"><span className="w-12 shrink-0 text-faint">{x.temporada}</span><b className={x.tipo === 'holdout' ? 'text-blood' : 'text-gold'}>{x.tipo === 'holdout' ? 'Holdout' : 'Hold-in'}</b><span>{x.semanas} sem.{x.multas ? ` · multas $${x.multas.toFixed(1)}M` : ''} · {x.fim}</span></li>
              ))}
            </ul>
          </div>
        )}
        {p.leilao && p.leilao.lances.length > 0 && (
          <div>
            <div className="mb-1 text-[11px] text-faint">Leilão da free agency {p.leilao.temporada}: venceu o {sigla(p.leilao.vencedor)}</div>
            <ol className="space-y-0.5">
              {p.leilao.lances.map((l, i) => {
                const antes = p.leilao!.lances.slice(0, i).some(x => x.teamId === l.teamId);
                return <li key={i} className="flex gap-2"><span className="w-12 shrink-0 text-faint">dia {l.dia}</span><b className={l.teamId === p.leilao!.vencedor ? 'text-grass' : 'text-ink'}>{sigla(l.teamId)}</b><span>{antes ? 'sobe para' : 'entra com'} ${l.base.toFixed(1)}M/ano × {l.anos}</span></li>;
              })}
            </ol>
          </div>
        )}
      </div>
    </details>
  );
}
