/* ============================================================
 * 🔄 CENTRAL DE TRADES (Trade Machine)
 * Regras aplicadas:
 *  - Trade Deadline (semana 9): depois, só jogador↔jogador.
 *  - Picks já usadas no draft não podem ser trocadas.
 *  - Cap deve comportar os contratos recebidos.
 *  - Roster mínimo de 44 ativos dos dois lados.
 *  - Picks condicionais (Pro Bowl / playoffs → rodada melhor).
 * A IA dos outros GMs avalia valor + necessidade posicional.
 * ============================================================ */

import { TagCapitao } from '../components/Tracos';
import { useEffect, useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { teamById, playersOf, fmtM } from '../game/season';
import {
  validateProposal, evaluateProposal, pickValue, playerValue,
  TRADE_DEADLINE_WEEK, prazoPassou,
  COBRA_RIVAL, rivalDeDivisao,
} from '../game/trades';
import { aceitaCondicional, metasPossiveis, pickLivre, slotParaSubir, textoMeta } from '../game/condicional';
import { SALARIO_CARO, tetoDe } from '../game/tetoRivais';
import { textoMemoria } from '../game/gms';
import { cobraDoGM, gmDe, PERFIL_GM, procuraDoGM } from '../game/donos';
import { Rng, newSeed } from '../game/rng';
import { Panel, PosBadge, Ovr, Bar, TeamCrest, TimeSigla } from '../components/ui';
import type { ConditionalPickCondition, Player, TradeAsset, PickOwner } from '../game/types';

/* ---------- chips selecionáveis ---------- */
function PlayerChip({ p, sel, accent, onClick }: { p: Player; sel: boolean; accent: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title={`${p.nome} · ${p.idade} anos · valor de troca ${playerValue(p).toFixed(0)} pts`}
      className="flex items-center gap-2 border px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5"
      style={{
        borderColor: sel ? accent : 'var(--color-line2)',
        background: sel ? 'rgba(36,87,214,0.06)' : 'transparent',
        boxShadow: sel ? `0 0 0 1px ${accent}, 0 4px 12px rgb(var(--ink-rgb) / 0.14)` : undefined,
      }}
    >
      <PosBadge pos={p.pos} />
      <span className="max-w-[130px] truncate font-mono text-[12px] text-ink">{p.nome}</span><TagCapitao p={p} />
      <span className="font-mono text-[11.5px] text-faint">{p.idade}a</span>
      <Ovr v={p.ovr} />
      <span className="font-disp text-[12px] font-bold transition-opacity" style={{ color: accent, opacity: sel ? 1 : 0 }}>✓</span>
    </button>
  );
}

function PickChip({ label, value, sel, accent, onClick }: { label: string; value: number; sel: boolean; accent: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title={`Valor de troca ${value} pts`}
      className="flex items-center gap-1.5 border px-2.5 py-1.5 font-mono text-[11.5px] transition-all duration-150 hover:-translate-y-0.5"
      style={{
        borderColor: sel ? accent : 'var(--color-line2)',
        color: sel ? accent : 'var(--color-dim)',
        background: sel ? 'rgba(36,87,214,0.06)' : 'transparent',
        boxShadow: sel ? `0 0 0 1px ${accent}, 0 4px 12px rgb(var(--ink-rgb) / 0.14)` : undefined,
      }}
    >
      🏈 {label}
      <span className="text-[11px] opacity-70">({value}pts)</span>
    </button>
  );
}

export function TradesScreen({ alvo }: { alvo?: { teamId: string; playerId: string; /** o que oferecer, já montado */ dar?: TradeAsset[]; receber?: TradeAsset[]; n: number } } = {}) {
  const { st, dispatch } = useGame();
  const g = st.game!;

  const [toId, setToId] = useState(() => g.teams.find(t => t.id !== g.userTeam)!.id);
  const [give, setGive] = useState<TradeAsset[]>([]);
  const [get, setGet] = useState<TradeAsset[]>([]);
  // atalho vindo de outra tela: abre a troca com o time e o jogador já escolhidos
  useEffect(() => {
    if (!alvo) return;
    if (alvo.receber) { setToId(alvo.teamId); setGive(alvo.dar ?? []); setGet(alvo.receber); return; }
    const item: TradeAsset = { kind: 'player', playerId: alvo.playerId };
    if (alvo.teamId === g.userTeam) { setGive([item]); setGet([]); return; }
    setToId(alvo.teamId); setGive(alvo.dar ?? []); setGet([item]);
  }, [alvo?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const [clausula, setClausula] = useState<{ pick: string; rodada: number; condition: ConditionalPickCondition; conditionPlayerId?: string } | null>(null);

  const me = teamById(g, g.userTeam);
  const them = teamById(g, toId);

  const myPlayers = useMemo(() => playersOf(g, g.userTeam).filter(p => (p.status !== 'PS' && p.status !== 'IR')).sort((a, b) => b.ovr - a.ovr), [g]);
  const theirPlayers = useMemo(() => playersOf(g, toId).filter(p => (p.status !== 'PS' && p.status !== 'IR')).sort((a, b) => b.ovr - a.ovr), [g, toId]);

  const afterDeadline = prazoPassou(g);
  const inPlayoffs = g.settings.fase === 'PO';
  const picksLocked = afterDeadline || inPlayoffs;

  /* picks que cada lado detém (não consumidas) */
  const myPicks = useMemo(() => {
    const out: { round: number; slot: number; cell: PickOwner }[] = [];
    g.pickOwners.forEach((row, ri) => row.forEach((cell, si) => {
      if (cell.owner === g.userTeam && pickLivre(cell)) out.push({ round: ri + 1, slot: si, cell });
    }));
    return out;
  }, [g]);
  const theirPicks = useMemo(() => {
    const out: { round: number; slot: number; cell: PickOwner }[] = [];
    g.pickOwners.forEach((row, ri) => row.forEach((cell, si) => {
      if (cell.owner === toId && pickLivre(cell)) out.push({ round: ri + 1, slot: si, cell });
    }));
    return out;
  }, [g, toId]);

  /* picks do draft do ano seguinte (rodadas 1–4) */
  const futuras = (team: string) => {
    const out: { round: number; slot: number; cell: PickOwner; futuro: true }[] = [];
    for (let r = 1; r <= 4; r++) for (let si = 0; si < g.teams.length; si++) {
      const cell = g.pickOwnersFuturo?.[r - 1]?.[si] ?? { owner: g.teams[si].id, from: null };
      if (cell.owner === team) out.push({ round: r, slot: si, cell, futuro: true });
    }
    return out;
  };
  const myFut = useMemo(() => futuras(g.userTeam), [g]); // eslint-disable-line react-hooks/exhaustive-deps
  const theirFut = useMemo(() => futuras(toId), [g, toId]); // eslint-disable-line react-hooks/exhaustive-deps
  const anoFut = g.settings.temporada + 2;
  const futLabel = (pk: { round: number; slot: number; cell: PickOwner }) => `R${pk.round} ${anoFut}${g.teams[pk.slot].id !== pk.cell.owner ? ` (${g.teams[pk.slot].sigla})` : ''}`;
  const futAsset = (pk: { round: number; slot: number }): TradeAsset => ({ kind: 'pick', round: pk.round, slot: pk.slot, futuro: true });

  // a cláusula entra só na escolha marcada; as metas dependem de quem vai para quem paga
  const idPick = (lado: 'give' | 'get', a: TradeAsset) => `${lado}:${a.round}.${a.slot}`;
  const comClausula = (lado: 'give' | 'get', l: TradeAsset[]) => l.map(a => clausula && a.kind === 'pick' && !a.futuro && !a.conditional && idPick(lado, a) === clausula.pick
    ? { ...a, conditional: { baseRound: a.round!, upgradedRound: clausula.rodada, condition: clausula.condition, conditionPlayerId: clausula.conditionPlayerId } } : a);
  const proposal = { from: g.userTeam, to: toId, give: comClausula('give', give), get: comClausula('get', get) };
  const candidatas = aceitaCondicional(g) && !picksLocked ? ([['give', give], ['get', get]] as const).flatMap(([lado, l]) => l.filter(a => a.kind === 'pick' && !a.futuro && a.round! > 1 && !g.pickOwners[a.round! - 1][a.slot!].conditional).map(a => {
    const pagador = lado === 'give' ? g.userTeam : toId, naTroca = new Set([...give, ...get].filter(x => x.kind === 'pick' && !x.futuro).map(x => `${x.round}.${x.slot}`));
    return { id: idPick(lado, a), lado, a, pagador, rodadas: [a.round! - 1, a.round! - 2].filter(r => r >= 1 && slotParaSubir(g, pagador, r, naTroca) >= 0), metas: metasPossiveis(g, pagador, (lado === 'give' ? get : give).filter(x => x.kind === 'player').map(x => x.playerId!)) };
  })).filter(x => x.rodadas.length) : [];
  const alvoClausula = clausula && candidatas.find(x => x.id === clausula.pick), chaveMeta = (m: { condition: string; conditionPlayerId?: string }) => `${m.condition}|${m.conditionPlayerId ?? ''}`;
  // tirou a escolha ou o jogador da meta: a cláusula cai junto
  useEffect(() => { if (clausula && (!alvoClausula || !alvoClausula.rodadas.includes(clausula.rodada) || !alvoClausula.metas.some(m => chaveMeta(m) === chaveMeta(clausula)))) setClausula(null); });
  const val = validateProposal(g, proposal);
  const ev = useMemo(
    () => (give.length && get.length ? evaluateProposal(g, proposal, new Rng(newSeed())) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [g, toId, give, get, clausula],
  );

  /* identidade estável de um asset (inclui cláusula condicional) */
  const key = (a: TradeAsset) =>
    a.kind === 'player'
      ? `p:${a.playerId}`
      : `k:${a.futuro ? 'f' : ''}${a.round}:${a.slot}:${a.conditional?.condition ?? ''}:${a.conditional?.upgradedRound ?? ''}`;

  const toggle = (side: 'give' | 'get', asset: TradeAsset) => {
    const set = side === 'give' ? give : get;
    const setter = side === 'give' ? setGive : setGet;
    const k = key(asset);
    setter(set.some(a => key(a) === k) ? set.filter(a => key(a) !== k) : [...set, asset]);
  };
  const isSelected = (side: 'give' | 'get', asset: TradeAsset) => {
    const set = side === 'give' ? give : get;
    const k = key(asset);
    return set.some(a => key(a) === k);
  };

  const pickLabel = (pk: { round: number; slot: number; cell: PickOwner }) => {
    const from = pk.cell.from && pk.cell.from !== pk.cell.owner ? ` (${teamById(g, pk.cell.from).sigla})` : '';
    const cond = pk.cell.conditional;
    const clause = cond ? ` · vira R${cond.upgradedRound} se ${textoMeta(g, cond, cond.pagador ?? pk.cell.owner)}` : '';
    return `R${pk.round} #${pk.slot + 1}${from}${clause}`;
  };
  const pickAsset = (pk: { round: number; slot: number; cell: PickOwner }): TradeAsset => ({
    kind: 'pick', round: pk.round, slot: pk.slot,
    ...(pk.cell.conditional ? { conditional: pk.cell.conditional } : {}),
  });

  const reset = () => { setGive([]); setGet([]); setClausula(null); };

  return (
    <div className="space-y-4">
      {/* aviso de bloqueio */}
      {(afterDeadline || inPlayoffs) && (
        <div className="border border-blood/50 bg-[rgba(210,31,60,0.08)] px-4 py-3 font-mono text-[12.5px] text-blood">
          {inPlayoffs
            ? '⛔ Trades fechados durante os playoffs.'
            : `⛔ Trade Deadline (semana ${TRADE_DEADLINE_WEEK}) ultrapassado — apenas jogador↔jogador, sem picks.`}
        </div>
      )}

      {/* cabeçalho da negociação */}
      <header className="relative overflow-hidden border border-line bg-panel">
        <div className="relative flex flex-wrap items-center gap-4 px-5 py-4">
          <TeamCrest cor={me.cor} cor2={me.cor2} sigla={me.sigla} conf={me.conf} size={50} />
          <span className="font-disp text-[26px] font-extrabold text-faint">×</span>
          <TeamCrest cor={them.cor} cor2={them.cor2} sigla={them.sigla} conf={them.conf} size={50} />
          <div>
            <h1 className="font-disp text-[26px] font-extrabold leading-none">
              Central de trades
            </h1>
            <p className="mt-1 font-mono text-[11px] text-faint">
              Semana {g.settings.semana} · {g.settings.fase === 'REG' ? 'Temporada Regular' : g.settings.fase === 'PRE' ? 'Pré-temporada' : 'Offseason'}
            </p>
          </div>
          <label className="ml-auto flex items-center gap-2 font-mono text-[12px] text-dim">
            Parceiro:
            <select className="sel" value={toId} onChange={e => { setToId(e.target.value); setGet([]); }}>
              {g.teams.filter(t => t.id !== g.userTeam).map(t => (
                <option key={t.id} value={t.id}>{t.cidade} {t.nome}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {/* colunas de seleção */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* VOCÊ OFERECE */}
        <Panel
          title={`Você oferece — ${me.sigla}`}
          pad={false}
          right={<span className="tag border-blood/50 text-blood">{give.length} item(ns)</span>}
        >
          <div className="max-h-[400px] overflow-y-auto">
            <div className="px-3.5 pt-2 font-disp text-[12px] font-bold text-faint">Jogadores</div>
            <div className="flex flex-wrap gap-1.5 px-3.5 py-2">
              {myPlayers.map(p => (
                <PlayerChip key={p.id} p={p} sel={isSelected('give', { kind: 'player', playerId: p.id })} accent="var(--color-blood)" onClick={() => toggle('give', { kind: 'player', playerId: p.id })} />
              ))}
            </div>
            {!picksLocked && (
              <>
                <div className="px-3.5 pt-1 font-disp text-[12px] font-bold text-faint">Picks de draft</div>
                <div className="flex flex-wrap gap-1.5 px-3.5 pb-3 pt-2">
                  {myPicks.length === 0 && <span className="font-mono text-[11px] text-faint">Nenhuma pick disponível.</span>}
                  {myPicks.map(pk => (
                    <PickChip key={`${pk.round}-${pk.slot}`} label={pickLabel(pk)} value={pickValue(pk.round)} sel={isSelected('give', pickAsset(pk))} accent="var(--color-blood)" onClick={() => toggle('give', pickAsset(pk))} />
                  ))}
                </div>
                <div className="px-3.5 pt-1 font-disp text-[12px] font-bold text-faint">Picks de {anoFut} <span className="font-normal">(valem ~18% menos)</span></div>
                <div className="flex flex-wrap gap-1.5 px-3.5 pb-3 pt-2">
                  {myFut.map(pk => (
                    <PickChip key={`f${pk.round}-${pk.slot}`} label={futLabel(pk)} value={Math.round(pickValue(pk.round) * 0.82)} sel={isSelected('give', futAsset(pk))} accent="var(--color-blood)" onClick={() => toggle('give', futAsset(pk))} />
                  ))}
                </div>
              </>
            )}
            {picksLocked && (
              <div className="px-3.5 pb-3 font-mono text-[11px] text-faint">🔒 Picks bloqueadas (deadline/playoffs).</div>
            )}
          </div>
        </Panel>

        {/* VOCÊ RECEBE */}
        <Panel
          title={`Você recebe — ${them.sigla}`}
          pad={false}
          right={<span className="tag border-grass/50 text-grass">{get.length} item(ns)</span>}
        >
          <div className="max-h-[400px] overflow-y-auto">
            <div className="px-3.5 pt-2 font-disp text-[12px] font-bold text-faint">Jogadores</div>
            <div className="flex flex-wrap gap-1.5 px-3.5 py-2">
              {theirPlayers.map(p => (
                <PlayerChip key={p.id} p={p} sel={isSelected('get', { kind: 'player', playerId: p.id })} accent="var(--color-grass)" onClick={() => toggle('get', { kind: 'player', playerId: p.id })} />
              ))}
            </div>
            {!picksLocked && (
              <>
                <div className="px-3.5 pt-1 font-disp text-[12px] font-bold text-faint">Picks de draft</div>
                <div className="flex flex-wrap gap-1.5 px-3.5 pb-3 pt-2">
                  {theirPicks.length === 0 && <span className="font-mono text-[11px] text-faint">Nenhuma pick disponível.</span>}
                  {theirPicks.map(pk => (
                    <PickChip key={`${pk.round}-${pk.slot}`} label={pickLabel(pk)} value={pickValue(pk.round)} sel={isSelected('get', pickAsset(pk))} accent="var(--color-grass)" onClick={() => toggle('get', pickAsset(pk))} />
                  ))}
                </div>
                <div className="px-3.5 pt-1 font-disp text-[12px] font-bold text-faint">Picks de {anoFut} <span className="font-normal">(valem ~18% menos)</span></div>
                <div className="flex flex-wrap gap-1.5 px-3.5 pb-3 pt-2">
                  {theirFut.map(pk => (
                    <PickChip key={`f${pk.round}-${pk.slot}`} label={futLabel(pk)} value={Math.round(pickValue(pk.round) * 0.82)} sel={isSelected('get', futAsset(pk))} accent="var(--color-grass)" onClick={() => toggle('get', futAsset(pk))} />
                  ))}
                </div>
              </>
            )}
            {picksLocked && (
              <div className="px-3.5 pb-3 font-mono text-[11px] text-faint">🔒 Picks bloqueadas (deadline/playoffs).</div>
            )}
          </div>
        </Panel>
      </div>

      {/* cláusula: uma escolha da troca pode melhorar se a meta sair */}
      {candidatas.length > 0 && <Panel title="Escolha condicional">
        {!alvoClausula || !clausula ? <div className="flex flex-wrap items-center gap-2 text-[13px]" data-condicional="livre"><span className="text-dim">Uma escolha desta troca pode subir de rodada se uma meta for batida:</span>
          {candidatas.map(x => <button key={x.id} className="btn btn-sm btn-ghost" onClick={() => setClausula({ pick: x.id, rodada: x.rodadas[0], condition: x.metas[0].condition, conditionPlayerId: x.metas[0].conditionPlayerId })}>{x.lado === 'give' ? 'Sua' : `Do ${them.sigla}:`} {x.a.round}ª rodada</button>)}</div>
          : <div className="flex flex-wrap items-center gap-2 text-[13px]" data-condicional="ativa"><span>{alvoClausula.lado === 'give' ? 'Sua' : `A do ${them.sigla}, de`} {alvoClausula.a.round}ª rodada vira</span>
            <select className="sel" aria-label="Rodada se a meta sair" value={clausula.rodada} onChange={e => setClausula({ ...clausula, rodada: +e.target.value })}>{alvoClausula.rodadas.map(r => <option key={r} value={r}>{r}ª rodada</option>)}</select><span>se</span>
            <select className="sel max-w-full" aria-label="Meta" value={chaveMeta(clausula)} onChange={e => { const m = alvoClausula.metas.find(x => chaveMeta(x) === e.target.value)!; setClausula({ ...clausula, condition: m.condition, conditionPlayerId: m.conditionPlayerId }); }}>{alvoClausula.metas.map(m => <option key={chaveMeta(m)} value={chaveMeta(m)}>{m.txt} ({m.chance}%)</option>)}</select>
            <button className="btn btn-sm btn-ghost" onClick={() => setClausula(null)}>Tirar a condição</button>
            <p className="w-full text-[12px] text-faint">Batida a meta, {alvoClausula.lado === 'give' ? 'você entrega' : `o ${them.sigla} entrega`} a {clausula.rodada}ª e recebe a {alvoClausula.a.round}ª de volta. Até lá a melhor fica reservada. A chance já conta no valor da troca.</p></div>}
      </Panel>}

      {/* avaliação da proposta */}
      <Panel title="⚖️ Avaliação da proposta">
        {!val.ok ? (
          <ul className="space-y-1.5">
            {val.erros.map((e, i) => <li key={i} className="border-l-2 border-blood pl-3 font-mono text-[12px] text-blood">{e}</li>)}
            {!val.erros.length && <li className="font-mono text-[12px] text-faint">Selecione ao menos 1 item de cada lado.</li>}
          </ul>
        ) : ev ? (
          <div className="space-y-3">
            <div>
              <div className="mb-1 flex justify-between font-mono text-[12px] text-dim">
                <span>Chance de <b className="text-ink">{them.sigla}</b> aceitar</span>
                <b className="text-ink">{ev.chance}% · {ev.parecer}</b>
              </div>
              <Bar pct={ev.chance} color={ev.chance >= 60 ? 'var(--color-grass)' : ev.chance >= 35 ? 'var(--color-gold)' : 'var(--color-blood)'} />
            </div>
            <p className="text-[12.5px] text-dim" data-gm><b className="text-ink">{gmDe(g, them.id).nome}</b>, GM do {them.sigla}: {PERFIL_GM[gmDe(g, them.id).perfil][0]}, {PERFIL_GM[gmDe(g, them.id).perfil][1]}.{textoMemoria(g, them.id) && <span className={`block ${cobraDoGM(g, them.id) > 0 ? 'text-blood' : 'text-grass'}`} data-memoria>{textoMemoria(g, them.id)}</span>}{['apertado', 'aperta'].includes(tetoDe(g, them.id).nivel) && <span className="block text-grass" data-teto-gm>Folha apertada: aceita {tetoDe(g, them.id).nivel === 'apertado' ? 15 : 8}% menos por quem ganha {fmtM(SALARIO_CARO)} ou mais, menos quarterback.</span>}</p>
            {procuraDoGM(g, them.id)?.procura?.length ? <p className="text-[12.5px] text-dim">Na entrevista de chegada, disse que procura {procuraDoGM(g, them.id)!.procura!.join(' e ')}: paga 10% a mais.</p> : null}
            {rivalDeDivisao(g, them.id) && <p className="text-[12.5px] text-dim" data-rival>{them.sigla} é da sua divisão e cobra {Math.round((COBRA_RIVAL - 1) * 100)}% a mais para reforçar você.</p>}
            <div className="grid grid-cols-3 gap-3 font-mono text-[12px]">
              <div className="border border-line2 px-3 py-2">
                <span className="text-faint">Valor entregue</span>
                <div className="font-disp text-[18px] font-bold text-ink">{ev.valueGive} pts</div>
              </div>
              <div className="border border-line2 px-3 py-2">
                <span className="text-faint">Valor recebido</span>
                <div className="font-disp text-[18px] font-bold text-ink">{ev.valueGet} pts</div>
              </div>
              <div className="border border-line2 px-3 py-2">
                <span className="text-faint">Saldo p/ parceiro</span>
                <div className="font-disp text-[18px] font-bold" style={{ color: ev.net >= 0 ? 'var(--color-grass)' : 'var(--color-blood)' }}>
                  {ev.net >= 0 ? '+' : ''}{ev.net} pts
                </div>
              </div>
            </div>
            <div className="flex justify-between border-t border-line2 pt-2 font-mono text-[12px] text-dim">
              <span>Seu cap após a troca</span>
              <b className="text-ink">{fmtM(val.capDepois)} / {fmtM(g.settings.cap)}</b>
            </div>
            <button
              className="btn btn-gold w-full text-[16px]"
              onClick={() => { dispatch({ type: 'TRADE_PROPOSE', to: proposal.to, give: proposal.give, get: proposal.get }); reset(); }}
            >
              Propor troca a {them.sigla} »
            </button>
          </div>
        ) : (
          <p className="font-mono text-[12.5px] text-faint">Monte a troca selecionando itens dos dois lados para ver a avaliação.</p>
        )}
      </Panel>

      {/* histórico de negociações */}
      {g.tradeLog.length > 0 && (
        <Panel title="📜 Histórico de negociações" pad={false}>
          <div className="max-h-[260px] overflow-y-auto">
            {g.tradeLog.slice(0, 20).map(tr => {
              const a = teamById(g, tr.a); const b = teamById(g, tr.b);
              return (
                <div key={tr.id} className="flex items-center gap-3 border-b border-line2 px-4 py-2 font-mono text-[12px]">
                  <span className={`tag shrink-0 ${tr.aceita ? 'border-grass/60 text-grass' : 'border-blood/60 text-blood'}`}>
                    {tr.aceita ? 'FECHADA' : 'RECUSADA'}
                  </span>
                  <span className="inline-flex items-center gap-1.5"><TimeSigla t={a} className="font-bold" /><TimeSigla t={b} className="font-bold" />{tr.c && <TimeSigla t={teamById(g, tr.c)} className="font-bold" />}</span>
                  <span className="truncate text-dim">{tr.c ? `troca de três: ${tr.aGives}; ${tr.bGives}; ${tr.cGives}` : `envia ${tr.aGives} e recebe ${tr.bGives}`}</span>
                  <span className="ml-auto shrink-0 text-faint">Sem {tr.semana}</span>
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}
