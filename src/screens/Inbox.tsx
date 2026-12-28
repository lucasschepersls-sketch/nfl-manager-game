import { qtd } from '../game/texto';
import { DecisoesTemporada } from '../components/DecisoesTemporada';
/* ============================================================
 * 📧 Inbox centralizado — mensagens persistentes, avaliação da
 * diretoria, demissão/recolocação e resultados Pro Bowl/Super Bowl.
 * ============================================================ */

import { PressActions } from '../components/PressActions';
import { useEffect, useMemo, useState } from 'react';
import { Dobra } from '../components/Dobra';
import { useGame } from '../state/store';
import { teamById, fmtM } from '../game/season';
import { donoDe, PERSONA, personaDe } from '../game/donos';
import { folgaDoDono, humorDe, nomeHumor } from '../game/dono';
import { activeOwnerGoal, OWNER_STYLE_LABEL } from '../game/ownership';
import { CATEGORY_META, PRIORITY_META, coletivaPendente, isInformativa, soNaMidia, ROSTER_QUALITY_LABEL, chanceEntrevista, opcoesContrato } from '../game/messaging';
import type { CoachPerformance, JobInterviewResponse, JobOpening, Message } from '../game/types';
import { Panel, TeamCrest, Bar } from '../components/ui';

function securityZone(overall: number): { label: string; color: string } {
  if (overall >= 60) return { label: 'Cargo seguro', color: 'var(--color-grass)' };
  if (overall >= 40) return { label: 'Sob pressão', color: 'var(--color-gold)' };
  return { label: 'Risco de demissão', color: 'var(--color-blood)' };
}

/* ---------- barra de avaliação com rótulo ---------- */
function ScoreRow({ label, value }: { label: string; value: number }) {
  const color = value >= 60 ? 'var(--color-grass)' : value >= 40 ? 'var(--color-gold)' : 'var(--color-blood)';
  return (
    <div className="mb-2.5">
      <div className="mb-1 flex justify-between font-mono text-[11px] text-dim">
        <span>{label}</span><b className="text-ink">{value}</b>
      </div>
      <Bar pct={value} color={color} />
    </div>
  );
}

/* ---------- payload: avaliação da diretoria ---------- */
function PerfPayload({ perf }: { perf: CoachPerformance }) {
  return (
    <div className="mt-3 border border-line2 bg-pitcho/60 p-3">
      <div className="mb-2 font-disp text-[13px] font-bold text-goldhi">Boletim de avaliação</div>
      <ScoreRow label="Campanha (vitórias)" value={perf.winPctScore} />
      <ScoreRow label="Progresso nos playoffs" value={perf.playoffProgressScore} />
      <ScoreRow label="Desenvolvimento de jogadores" value={perf.playerDevelopmentScore} />
      <ScoreRow label="Gestão do teto salarial" value={perf.capManagementScore} />
      <ScoreRow label="Relação com a mídia" value={perf.mediaRelationsScore} />
      <ScoreRow label="Meta da diretoria" value={perf.ownerGoalScore ?? 50} />
      <div className="mt-2 flex items-center justify-between border-t border-line2 pt-2">
        <span className="font-disp text-[14px] font-bold text-dim">Nota geral</span>
        <span className="font-disp text-[22px] font-extrabold" style={{ color: securityZone(perf.overallRating).color }}>
          {perf.overallRating}/100
        </span>
      </div>
    </div>
  );
}

/* ---------- payload: Pro Bowl (resumo; elencos completos na tela dedicada) ---------- */
function ProBowlPayload({ msg }: { msg: Message }) {
  const afc = (msg.dataPayload?.afc ?? []) as unknown[];
  const nfc = (msg.dataPayload?.nfc ?? []) as unknown[];
  const starters = (msg.dataPayload?.starters ?? []) as unknown[];
  const reserves = (msg.dataPayload?.reserves ?? []) as unknown[];
  if (!afc.length && !nfc.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 border border-line2 bg-pitcho/60 p-3 font-mono text-[11.5px]">
      <span>AFC <b className="text-ice">{afc.length}</b> selecionados</span>
      <span>NFC <b className="text-grass">{nfc.length}</b> selecionados</span>
      <span>Seu time <b className="text-goldhi">{starters.length + reserves.length}</b> · {qtd(starters.length, 'titular', 'titulares')}, {qtd(reserves.length, 'reserva')}</span>
    </div>
  );
}

/* ---------- payload: relatório de treino ---------- */
function TrainingPayload({ msg }: { msg: Message }) {
  const results = (msg.dataPayload?.results ?? []) as { nome: string; attrs?: string; ovrDe?: number; ovrPara?: number }[];
  if (!results.length || results[0].attrs === undefined) return null;
  return (
    <div className="mt-3 border border-line2 p-3">
      <div className="mb-1.5 text-[12.5px] font-semibold text-dim">Quem evoluiu na semana</div>
      {results.map((r, i) => (
        <div key={i} className="flex items-baseline gap-2 py-[3px] text-[12.5px]">
          <span className="shrink-0">{r.nome}</span>
          <span className="truncate text-dim">{r.attrs}</span>
          <span className={`ml-auto shrink-0 tabular-nums ${r.ovrPara! > r.ovrDe! ? 'font-bold text-grass' : 'text-faint'}`}>{r.ovrPara! > r.ovrDe! ? `${r.ovrDe} → ${r.ovrPara}` : `OVR ${r.ovrPara}`}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- payload: Super Bowl (MVP, placar, jogada do jogo) ---------- */
function SuperBowlPayload({ msg }: { msg: Message }) {
  const mvp = msg.dataPayload?.mvp as { nome: string; pos: string; linha: string } | null;
  const jogada = (msg.dataPayload?.jogada ?? null) as string | null;
  const placar = (msg.dataPayload?.placar ?? null) as string | null;
  if (!mvp && !jogada && !placar) return null;
  return (
    <div className="mt-3 border border-gold/40 bg-gold/[0.06] p-3">
      <div className="mb-1.5 font-disp text-[12.5px] font-bold text-goldhi">Resumo do Super Bowl</div>
      {placar && (
        <div className="py-[3px] font-mono text-[12px]">
          <span className="text-dim">Placar final: </span><b className="text-ink">{placar}</b>
        </div>
      )}
      {mvp && (
        <div className="py-[3px] font-mono text-[12px]">
          <span className="text-goldhi">🏅 MVP: </span><b className="text-ink">{mvp.nome}</b>
          <span className="text-dim"> ({mvp.pos}) — {mvp.linha}</span>
        </div>
      )}
      {jogada && (
        <div className="py-[3px] font-mono text-[12px]">
          <span className="text-ice">⚡ Jogada do jogo: </span><span className="text-ink">{jogada}</span>
        </div>
      )}
    </div>
  );
}

/** Avisos sem decisão: relatórios, prazos e resultados que antes enchiam a caixa. */
export function AvisosDoClube() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const [todos, setTodos] = useState(false);
  const l = useMemo(() => g.messages.filter(m => isInformativa(m) && !soNaMidia(m)).sort((a, b) => b.createdAt - a.createdAt), [g.messages]);
  return (
    <Dobra id="avisos-clube" titulo="Avisos do clube" resumo={l[0]?.subject ?? 'Nenhum ainda'}>
      {!l.length && <p className="p-4 text-[13px] text-faint">Nenhum aviso ainda.</p>}
      <div data-avisos>{l.slice(0, todos ? undefined : 3).map(m => (
        <details key={m.id} className="border-b border-line2 px-4 py-2 last:border-b-0">
          <summary className="cursor-pointer text-[13px]"><b className="text-ink">{m.subject}</b> <span className="text-[11.5px] text-faint">{m.sender}, {m.season === g.settings.temporada ? '' : `${m.season}, `}sem. {m.week}</span></summary>
          <CorpoMensagem m={m} />
          {(m.availableActions ?? []).filter(a => a.kind === 'goto' && a.screen && (a.screen !== 'offseason' || g.settings.fase === 'OFF')).map(a => <button key={a.id} className="btn btn-sm btn-ghost mt-2" onClick={() => dispatch({ type: 'SCREEN', screen: a.screen! })}>{a.label}</button>)}
        </details>))}</div>
      {l.length > 3 && <button className="px-4 py-2 text-[12.5px] text-gold hover:underline" aria-expanded={todos} onClick={() => setTodos(!todos)}>{todos ? 'Só os recentes' : `Mostrar todos (${l.length})`}</button>}
    </Dobra>
  );
}

function CorpoMensagem({ m }: { m: Message }) {
  return <>
    <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-dim">{m.body}</p>
    {m.category === 'front_office' && m.dataPayload?.perf ? <PerfPayload perf={m.dataPayload.perf as CoachPerformance} /> : null}
    {m.category === 'pro_bowl' && <ProBowlPayload msg={m} />}
    {m.category === 'training' && <TrainingPayload msg={m} />}
    {m.category === 'super_bowl' && <SuperBowlPayload msg={m} />}
  </>;
}

export function InboxScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const [arquivo, setArquivo] = useState(false);
  const [boletim, setBoletim] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const lastPerf = g.coachHistory[g.coachHistory.length - 1];
  const prevPerf = g.coachHistory[g.coachHistory.length - 2];
  const trend = lastPerf && prevPerf ? lastPerf.overallRating - prevPerf.overallRating : 0;

  const filtered = useMemo(() => {
    return g.messages
      // a caixa guarda só o que pede decisão, o que é urgente e o que você marcou; a que acabou de ser respondida fica até trocar
      .filter(m => arquivo ? m.isArchived || isInformativa(m) : (!m.isArchived && !isInformativa(m)) || m.id === selectedId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [g.messages, arquivo, selectedId]);

  const selected = filtered.find(m => m.id === selectedId) ?? filtered[0] ?? null;
  
  // marca como lida automaticamente quando a mensagem é exibida no painel
  // (resolve o caso da primeira mensagem auto-selecionada nunca ser marcada)
  useEffect(() => {
    if (selected && coletivaPendente(selected) && selectedId !== selected.id) setSelectedId(selected.id);
    if (selected && !selected.isRead) dispatch({ type: 'MSG_READ', id: selected.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, selected?.isRead]);

  const open = (m: Message) => {
    setSelectedId(m.id);
    if (!m.isRead) dispatch({ type: 'MSG_READ', id: m.id });
  };

  const runAction = (a: NonNullable<Message['availableActions']>[number]) => {
    if (a.kind === 'goto' && a.screen) {
      if (a.filtroStaff) try { localStorage.setItem('tagm-ui:off.staffFuncao', JSON.stringify(a.filtroStaff)); } catch { /* sem storage */ }
      dispatch({ type: 'SCREEN', screen: a.screen });
    }
    else if (a.kind === 'apply_job' && a.jobId != null) dispatch({ type: 'APPLY_JOB', jobId: a.jobId });
    else if (a.kind === 'conversar' && a.playerId && a.opcao) dispatch({ type: 'CONVERSAR', playerId: a.playerId, opcao: a.opcao });
    else if (a.kind === 'dono' && a.resposta) dispatch({ type: 'RESPONDER_DONO', resposta: a.resposta });
    else if (a.kind === 'pedido_troca' && a.playerId) dispatch({ type: 'PEDIDO_TROCA', playerId: a.playerId, negar: !!a.segurar });
    else if (a.kind === 'camp') dispatch({ type: 'CAMP_RESP', id: a.id });
    else if (a.kind === 'retorno') dispatch({ type: 'RETORNO', playerId: a.playerId });
    else if (a.kind === 'despedida' && a.playerId) dispatch({ type: 'DESPEDIDA', playerId: a.playerId, pedir: !!a.segurar });
    else if (a.kind === 'treinador' && a.playerId) dispatch({ type: 'TREINADOR', playerId: a.playerId, acao: a.id === 'tr_prom' ? 'promover' : a.id === 'tr_lib' ? 'liberar' : a.segurar ? 'contratar' : 'recusar' });
    else if (a.kind === 'conflito' && a.lado) dispatch({ type: 'CONFLITO', lado: a.lado });
    else if (a.kind === 'assedio') dispatch({ type: 'ASSEDIO', segurar: !!a.segurar });
    else if (a.kind === 'job_interview' && a.jobId != null && a.response) dispatch({ type: 'JOB_INTERVIEW', jobId: a.jobId, response: a.response as JobInterviewResponse });
  };

  const zone = lastPerf ? securityZone(lastPerf.overallRating) : null;

  return (
    <div className="space-y-4">
      {/* faixa de segurança do cargo */}
      {lastPerf && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border border-line bg-panel px-4 py-3">
          <div>
            <div className="font-mono text-[11.5px] text-faint">Avaliação da diretoria</div>
            <div className="flex items-baseline gap-2">
              <span className="font-disp text-[30px] font-extrabold leading-none" style={{ color: zone!.color }}>
                {lastPerf.overallRating}
              </span>
              <span className="font-mono text-[12px] text-dim">/100 · Semana {lastPerf.week}</span>
              {trend !== 0 && (
                <span className={`font-mono text-[12px] font-bold ${trend > 0 ? 'text-grass' : 'text-blood'}`}>
                  {trend > 0 ? `▲ +${trend}` : `▼ ${trend}`}
                </span>
              )}
            </div>
          </div>
          <div className="min-w-[200px] flex-1">
            <div className="mb-1 flex justify-between font-mono text-[11px] text-dim">
              <span>Segurança do cargo</span>
              <b style={{ color: zone!.color }}>{zone!.label}</b>
            </div>
            <Bar pct={lastPerf.overallRating} color={zone!.color} />
          </div>
          <button className="btn btn-sm btn-ghost" aria-expanded={boletim} onClick={() => setBoletim(v => !v)}>{boletim ? 'Fechar boletim' : 'Ver boletim'}</button>
          {g.coachFired && (
            <span className="tag border-blood/60 bg-blood/10 px-2 py-1 text-blood">DEMITIDO — procure um novo clube</span>
          )}
        </div>
      )}

      {lastPerf && boletim && <PerfPayload perf={lastPerf} />}

      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <button className={`btn btn-sm ${arquivo ? 'btn-ghost' : 'btn-gold'}`} aria-pressed={!arquivo} onClick={() => { setArquivo(false); setSelectedId(null); }}>Para decidir</button>
        <button className={`btn btn-sm ${arquivo ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={arquivo} onClick={() => { setArquivo(true); setSelectedId(null); }}>Arquivo</button>
        <span className="text-dim">Os avisos do clube saem no <button className="text-gold hover:underline" onClick={() => dispatch({ type: 'SCREEN', screen: 'jornal' })}>Jornal</button>.</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* lista de mensagens */}
        <div className="max-h-[640px] overflow-y-auto border border-line bg-panel">
          {filtered.length === 0 && (
            <div className="p-6 text-center font-mono text-[12px] text-faint">{arquivo ? 'Nada no arquivo.' : 'Nada para decidir agora.'}</div>
          )}
          {filtered.map(m => {
            const meta = CATEGORY_META[m.category];
            const pri = PRIORITY_META[m.priority];
            const active = selected?.id === m.id;
            return (
              <button
                key={m.id}
                onClick={() => open(m)}
                className={`block w-full border-b border-line2 px-3 py-2.5 text-left transition-colors ${active ? 'bg-panel2' : 'hover:bg-panel2/60'}`}
                style={active ? { boxShadow: `inset 3px 0 0 ${meta.color}` } : undefined}
              >
                <div className="flex items-center gap-2">
                  {!m.isRead && <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-gold" />}
                  <span className="shrink-0 text-[13px]">{meta.icon}</span>
                  <span className={`truncate font-mono text-[12.5px] ${m.isRead ? 'text-dim' : 'font-bold text-ink'}`}>
                    {m.subject}
                  </span>
                  {m.isStarred && <span className="shrink-0 text-goldhi">★</span>}
                  {m.priority === 'urgent' && (
                    <span className="ml-auto shrink-0 font-mono text-[11px] font-bold " style={{ color: pri.color }}>● {pri.label}</span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2 pl-6 font-mono text-[11.5px] text-faint">
                  <span>{m.sender}</span>
                  <span>·</span>
                  <span>T{m.season} S{m.week}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* painel de leitura */}
        <div className="max-h-[640px] overflow-y-auto border border-line bg-panel">
          {!selected ? (
            <div className="p-6 text-center font-mono text-[12px] text-faint">Selecione uma mensagem para ler.</div>
          ) : (
            <div className="p-4">
              <div className="mb-3 border-b border-line2 pb-3">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-disp text-[20px] font-bold leading-tight text-ink">{selected.subject}</h3>
                  <span className="tag shrink-0 px-2 py-0.5" style={{ borderColor: PRIORITY_META[selected.priority].color, color: PRIORITY_META[selected.priority].color }}>
                    {PRIORITY_META[selected.priority].label}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2 font-mono text-[11.5px] text-dim">
                  <span className="text-[14px]">{selected.senderIcon}</span>
                  <b className="text-ink">{selected.sender}</b>
                  <span>·</span>
                  <span>Temporada {selected.season}, Semana {selected.week}</span>
                </div>
              </div>

              <p className="whitespace-pre-line font-mono text-[13px] leading-relaxed text-ink/90">{selected.body}</p>

              {soNaMidia(selected) && (
                <button className="btn btn-ghost btn-sm mt-3" onClick={() => dispatch({ type: 'SCREEN', screen: 'midia' })}>Ver em Mídia, no Jornal</button>
              )}
              {selected.category === 'front_office' && selected.dataPayload?.perf ? (
                <PerfPayload perf={selected.dataPayload.perf as CoachPerformance} />
              ) : null}
              {selected.category === 'pro_bowl' && <ProBowlPayload msg={selected} />}
              {selected.category === 'training' && <TrainingPayload msg={selected} />}
              {selected.category === 'super_bowl' && <SuperBowlPayload msg={selected} />}

              {selected.availableActions && selected.availableActions.length > 0 && (
                coletivaPendente(selected) ? <PressActions msg={selected} /> : (
                <div className="mt-4 flex flex-wrap gap-2">
                  {selected.availableActions.filter(a => a.screen !== 'offseason' || g.settings.fase === 'OFF').map(a => (
                    <button key={a.id} onClick={() => runAction(a)} className="btn btn-gold text-[13px]">
                      {a.label} »
                    </button>
                  ))}
                </div>
                )
              )}

              <div className="mt-4 flex gap-2 border-t border-line2 pt-3">
                <button onClick={() => dispatch({ type: 'MSG_STAR', id: selected.id })} className="btn btn-ghost text-[12px]">
                  {selected.isStarred ? '★ Favoritada' : '☆ Favoritar'}
                </button>
                <button onClick={() => dispatch({ type: 'MSG_ARCHIVE', id: selected.id })} className="btn btn-ghost text-[12px]">
                  {selected.isArchived ? 'Desarquivar' : 'Arquivar'}
                </button>
                <button onClick={() => dispatch({ type: 'MSG_DELETE', id: selected.id })} className="btn btn-ghost text-[12px] text-blood">
                  Excluir
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
 * 💼 Mercado de técnicos (vagas abertas)
 * ============================================================ */
const QUALITY_LABEL: Record<JobOpening['teamQuality'], { label: string; color: string }> = {
  contender: { label: 'Contender', color: 'var(--color-goldhi)' },
  playoff_team: { label: 'Playoffs', color: 'var(--color-grass)' },
  rebuilding: { label: 'Reconstrução', color: 'var(--color-ice)' },
  disaster: { label: 'Desastre', color: 'var(--color-blood)' },
};
const EXPECT_LABEL: Record<JobOpening['expectations'], string> = {
  win_now: 'Vencer agora',
  develop_young_players: 'Desenvolver jovens',
  rebuild: 'Reconstruir',
};

/** O dono do clube: jeito, humor e o que pesou nas últimas semanas. */
function HumorDonoPainel() {
  const g = useGame().st.game!, t = teamById(g, g.userTeam), h = humorDe(g), p = PERSONA[personaDe(g, t.id)], dono = donoDe(g, t), folga = folgaDoDono(g);
  const cor = h.v >= 2 ? 'var(--color-grass)' : h.v > -2 ? 'var(--color-dim)' : 'var(--color-blood)';
  return (
    <Panel title={`Humor de ${dono.nome}`} right={<b className="text-[13px]" style={{ color: cor }} data-humor={h.v}>{nomeHumor(h.v)}</b>}>
      <p className="text-[13px] text-dim"><b className="text-ink">Perfil {p.nome}:</b> {p.txt}.</p>
      <div className="relative my-3 h-2 rounded bg-raise" role="img" aria-label={`Humor ${h.v} em uma escala de −10 a 10`}>
        <span className="absolute inset-y-0 left-1/2 w-px bg-line" />
        <span className="absolute inset-y-0 rounded" style={{ background: cor, left: `${h.v < 0 ? 50 + h.v * 5 : 50}%`, width: `${Math.max(1, Math.abs(h.v) * 5)}%` }} />
      </div>
      {h.falas.length ? <ul className="grid gap-x-6 gap-y-1 text-[12.5px] sm:grid-cols-2">{h.falas.slice(0, 6).map((f, i) => <li key={i} className="flex justify-between gap-3"><span className="min-w-0 text-dim">Semana {f.semana}: {f.txt}</span><b className={f.d > 0 ? 'text-grass' : 'text-blood'}>{f.d > 0 ? '+' : '−'}{Math.abs(f.d)}</b></li>)}</ul>
        : <p className="text-[12.5px] text-faint">Nada pesou ainda nesta temporada.</p>}
      <p className="mt-2 text-[12px] text-faint">{folga > 0 ? `Dá ${folga} ponto${folga > 1 ? 's' : ''} de tolerância na nota mínima para demissão.` : folga < 0 ? `Exige ${-folga} ponto${folga < -1 ? 's' : ''} a mais na nota mínima para não demitir.` : 'Hoje não muda a nota mínima para demissão.'}</p>
    </Panel>
  );
}

export function JobsScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const open = g.jobOpenings.filter(j => !j.isFilled);
  const lastPerf = g.coachHistory[g.coachHistory.length - 1];
  const pendingInterview = g.messages.find(message => message.availableActions?.some(action => action.kind === 'job_interview'))
    ?? (g.entrevista && g.entrevista.resultado !== 'recusado'
      ? g.messages.find(m => m.dataPayload?.jobInterviewJobId === g.entrevista!.jobId) : undefined);

  return (
    <div className="space-y-4">
      <EntrevistaPainel />
      {g.contratoTecnico && !g.coachFired && (
        <div className="border border-line2 bg-panel2 px-3 py-2 font-mono text-[12px] text-dim">
          Seu contrato: <b className="text-ink">{g.contratoTecnico.rotulo}</b> até {g.contratoTecnico.ate}
          {' · '}paciência da diretoria {g.contratoTecnico.paciencia >= 0 ? '+' : ''}{g.contratoTecnico.paciencia} na nota mínima para demissão
        </div>
      )}
      {!g.coachFired && <HumorDonoPainel />}
      <Panel title="Suas decisões em campo"><DecisoesTemporada /></Panel>
      <Panel
        title="💼 Mercado de técnicos"
        right={<span className="font-mono text-[11px] text-dim">{qtd(open.length, 'vaga aberta', 'vagas abertas')}</span>}
      >
        {g.coachFired && (
          <div className="mb-3 border border-blood/50 bg-blood/10 px-3 py-2 font-mono text-[12px] text-blood">
            Você está desempregado. Seja contratado por um novo clube para retomar a carreira.
          </div>
        )}
        {lastPerf && (
          <div className="mb-3 font-mono text-[12px] text-dim">
            Sua reputação atual: <b style={{ color: securityZone(lastPerf.overallRating).color }}>{lastPerf.overallRating}/100</b>
            {' '}— quanto maior, mais chances de ser aprovado em vagas de alta pressão.
          </div>
        )}
        {open.length === 0 && (
          <div className="p-4 text-center font-mono text-[12px] text-faint">
            Nenhuma vaga aberta no momento. Técnicos são demitidos durante a temporada conforme os resultados.
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {open.map(j => {
            const team = teamById(g, j.teamId);
            const q = QUALITY_LABEL[j.teamQuality];
            const ownerGoal = activeOwnerGoal(g, j.teamId);
            const priorInterview = g.messages.find(message => message.dataPayload?.jobInterviewJobId === j.id);
            const hasPendingInterview = !!priorInterview?.availableActions?.some(action => action.kind === 'job_interview')
              || (g.entrevista?.jobId === j.id && g.entrevista.resultado !== 'recusado');
            const wasRejected = priorInterview?.dataPayload?.decision === 'rejected';
            const applicationBlocked = hasPendingInterview || wasRejected || (!!pendingInterview && pendingInterview.dataPayload?.jobInterviewJobId !== j.id);
            return (
              <div key={j.id} className="border border-line2 bg-panel2 p-3 transition-transform hover:-translate-y-0.5">
                <div className="flex items-center gap-3">
                  <TeamCrest cor={team.cor} cor2={team.cor2} sigla={team.sigla} conf={team.conf} size={40} />
                  <div className="flex-1">
                    <div className="font-disp text-[16px] font-bold text-ink">{team.cidade} {team.nome}</div>
                    <div className="font-mono text-[11.5px] text-faint">{team.estadioNome}</div>
                  </div>
                  <span className="tag px-2 py-0.5" style={{ borderColor: q.color, color: q.color }}>{q.label}</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[11px] text-dim">
                  <span>Elenco: <b className="text-ink">{ROSTER_QUALITY_LABEL[j.rosterQuality]}</b></span>
                  <span>Cap livre: <b className={j.capSpace >= 0 ? 'text-grass' : 'text-blood'}>{fmtM(j.capSpace)}</b></span>
                  <span>Expectativa: <b className="text-ink">{EXPECT_LABEL[j.expectations]}</b></span>
                  <span>Pressão: <b className="text-goldhi">{j.pressureLevel}/10</b></span>
                  <span className="col-span-2">Picks: <b className="text-ink">{j.draftPicks.length ? j.draftPicks.map(r => `R${r}`).join(', ') : '—'}</b></span>
                  {ownerGoal && <span className="col-span-2">Meta de {donoDe(g, team).nome} ({OWNER_STYLE_LABEL[team.ownerStyle ?? 'balanced']}): <b className="text-ink">{ownerGoal.title}</b></span>}
                </div>
                <button
                  disabled={applicationBlocked}
                  onClick={() => dispatch({ type: 'APPLY_JOB', jobId: j.id })}
                  className="btn btn-gold mt-3 w-full text-[13px]"
                >
                  {hasPendingInterview ? 'ENTREVISTA EM ANDAMENTO ↑' : wasRejected ? 'PROCESSO ENCERRADO' : pendingInterview ? 'CONCLUA A ENTREVISTA ATUAL' : 'SOLICITAR ENTREVISTA »'}
                </button>
                <p className="mt-2 border-t border-line2 pt-2 font-mono text-[11.5px] text-faint">
                  Se você não se candidatar, a franquia promoverá alguém da própria comissão após uma semana. Se não houver um candidato interno, buscará um nome na liga.
                </p>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}

function EntrevistaPainel() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const e = g.entrevista;
  if (!e) return null;
  const team = teamById(g, e.teamId);
  const chance = chanceEntrevista(e);
  const atual = e.perguntas[e.etapa];
  const corChance = chance >= 60 ? 'var(--color-grass)' : chance >= 35 ? 'var(--color-goldhi)' : 'var(--color-blood)';
  return (
    <Panel
      title={`Entrevista: ${team.cidade} ${team.nome}`}
      right={<button className="btn text-[11px]" onClick={() => dispatch({ type: 'ENTREVISTA_SAIR' })}>{e.resultado === 'oferta' ? 'Recusar proposta' : e.resultado ? 'Fechar' : 'Desistir'}</button>}
    >
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-[220px] flex-1 space-y-3">
          <ol className="flex gap-1.5" aria-label="Etapas">
            {e.perguntas.map((p, i) => (
              <li key={p.tema} className={`flex-1 border-b-2 pb-1 font-mono text-[11px] ${i < e.etapa ? 'border-grass text-dim' : i === e.etapa && !e.resultado ? 'border-gold text-ink' : 'border-line2 text-faint'}`}>
                {i + 1}. {p.tema}
              </li>
            ))}
          </ol>
          {e.respostas.map((r, i) => {
            const p = e.perguntas[i];
            const o = p.opcoes.find(x => x.id === r.opcaoId);
            return (
              <div key={i} className="border-l-2 pl-2 text-[12.5px]" style={{ borderColor: r.fit >= 3 ? 'var(--color-grass)' : r.fit >= -2 ? 'var(--color-line2)' : 'var(--color-blood)' }}>
                <div className="text-faint">{p.texto}</div>
                <div className="text-ink">“{o?.label}”</div>
                <div className="font-mono text-[11px] text-dim">{r.reacao} <b style={{ color: r.fit >= 0 ? 'var(--color-grass)' : 'var(--color-blood)' }}>{r.fit >= 0 ? '+' : ''}{r.fit}</b></div>
              </div>
            );
          })}
          {atual && !e.resultado && (
            <div>
              <div className="mb-2 font-disp text-[16px] font-bold text-ink">“{atual.texto}”</div>
              <div className="grid gap-2">
                {atual.opcoes.map(o => (
                  <button key={o.id} className="btn justify-start text-left text-[12.5px]" onClick={() => dispatch({ type: 'ENTREVISTA_RESP', opcaoId: o.id })}>{o.label}</button>
                ))}
              </div>
            </div>
          )}
          {e.resultado === 'oferta' && (
            <div>
              <div className="mb-2 font-disp text-[16px] font-bold text-grass">Proposta recebida. Escolha o contrato:</div>
              <div className="grid gap-2 sm:grid-cols-3">
                {opcoesContrato(e).map(o => (
                  <button key={o.id} className="btn flex-col items-start text-left" onClick={() => dispatch({ type: 'ENTREVISTA_CONTRATO', id: o.id })}>
                    <b className="text-[13px] text-ink">{o.rotulo}</b>
                    <span className="text-[11.5px] font-normal text-dim">{o.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {e.resultado === 'recusado' && (
            <div className="border border-blood/50 bg-blood/10 px-3 py-2 text-[12.5px] text-blood">
              A diretoria escolheu {e.rivais[0]?.nome ?? 'outro candidato'}. Chance final: {e.chanceFinal}%.
            </div>
          )}
        </div>
        <div className="w-full space-y-3 sm:w-56">
          <div>
            <div className="font-mono text-[11px] text-faint">Chance de contratação</div>
            <div className="font-disp text-[30px] font-extrabold leading-none" style={{ color: corChance }}>{e.chanceFinal ?? chance}%</div>
            <div className="font-mono text-[11px] text-dim">base {Math.max(8, Math.min(92, e.base))}% · respostas {chance - Math.max(8, Math.min(92, e.base)) >= 0 ? '+' : ''}{chance - Math.max(8, Math.min(92, e.base))}</div>
          </div>
          <div>
            <div className="mb-1 font-mono text-[11px] text-faint">Concorrentes</div>
            {e.rivais.length === 0 && <div className="text-[12px] text-dim">Só você.</div>}
            {e.rivais.map(r => (
              <div key={r.nome} className="flex justify-between gap-2 border-b border-line2 py-1 text-[12px]">
                <span className="truncate text-ink">{r.nome}</span>
                <span className="shrink-0 font-mono text-[11px] text-dim">{r.sigla} · {'★'.repeat(Math.max(1, Math.min(5, r.nivel)))}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Panel>
  );
}
