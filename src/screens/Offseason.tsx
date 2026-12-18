import { useMemo, type ReactNode } from 'react';
import { useGame } from '../state/store';
import {
  OFF_PHASES, validateRosterDetailed, capUsed, playersOf, fmtM, teamById, marketValue, pendentesDoUsuario,
} from '../game/season';
import { calcExpectations, franchiseTagValue } from '../game/contracts';
import { Panel, Bar, PosBadge, Ovr, TeamCrest } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import type { GameState, Player, Pos, Screen } from '../game/types';

/** Quantos jogadores um elenco de 53 costuma ter por posição: base para apontar carências. */
const ALVO_POS: Record<Pos, number> = { QB: 3, RB: 4, WR: 6, TE: 3, OL: 9, DL: 9, LB: 7, CB: 6, S: 4, K: 1, P: 1 };

const PASSOS: Record<number, string[]> = {
  1: [
    'Renove quem teve o contrato encerrado e você quer manter. Quem ficar sem renovação vai ao mercado.',
    'Se um jogador pedir caro demais, use a franchise tag (uma por offseason, 1 ano).',
    'Opcional: estenda quem entra no último ano de contrato.',
  ],
  2: [
    'Contrate free agents para cobrir as carências do elenco.',
    'Seus RFAs podem ser igualados agora. Ao fechar o mercado, a IA leva os que sobrarem.',
  ],
  3: [
    'Faça suas escolhas no Draft ou deixe a IA escolher por você.',
    'O Draft precisa chegar ao fim (7 rodadas) para avançar.',
  ],
  4: [
    'Feche com 53 jogadores ativos, mínimos por posição e dentro do cap.',
    'O Auto-Fix corta ou contrata o necessário se você preferir.',
  ],
};

export function OffseasonScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const ph = g.offPhase ?? 1;
  const rules = validateRosterDetailed(g);
  const allOk = rules.every(r => r.ok);
  const nErr = rules.filter(r => !r.ok).length;

  const roster = playersOf(g, g.userTeam);
  const ativos = roster.filter(p => p.status !== 'PS').length;
  const folha = capUsed(g, g.userTeam);
  const espaco = Math.round((g.settings.cap - folha) * 10) / 10;
  const irPara = (destino: Screen) => dispatch({ type: 'SCREEN', screen: destino });

  const pendentes = pendentesDoUsuario(g);
  const meusRfa = g.faPool.filter(p => p.rfa && p.origem === g.userTeam);
  const draftDone = g.draftState?.done ?? false;

  const consequencias: ReactNode = ph === 1
    ? pendentes.length
      ? <>Sem renovação, <b className="text-ink">{pendentes.length}</b> jogador{pendentes.length === 1 ? ' vai' : 'es vão'} ao mercado: {pendentes.slice(0, 4).map(p => p.nome).join(', ')}{pendentes.length > 4 ? '…' : ''}. Os outros times também renovam os seus.</>
      : <>Nenhum contrato pendente. O mercado abre para todos.</>
    : ph === 2
      ? <>A IA faz a última onda de contratações{meusRfa.length ? <> e pode levar <b className="text-blood">{meusRfa.length} RFA{meusRfa.length === 1 ? '' : 's'}</b> seu{meusRfa.length === 1 ? '' : 's'} sem match</> : ''}. Depois, a ordem do Draft é definida.</>
      : ph === 3
        ? draftDone ? <>As escolhas usadas deixam de poder ser trocadas.</> : <>Termine o Draft para seguir.</>
        : allOk ? <>A temporada {g.settings.temporada + 1} começa: cap sobe {g.settings.tvGrowth.toFixed(1).replace('.', ',')}%, novo calendário, moral volta a 75.</> : <>Resolva as pendências abaixo para iniciar a temporada.</>;

  return (
    <div className="space-y-4">
      <div className="panel px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <div className="text-[13px] text-faint">Offseason · rumo à temporada {g.settings.temporada + 1}</div>
            <h2 className="font-disp text-[28px] font-extrabold leading-tight">{OFF_PHASES[ph - 1].titulo}</h2>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-dim">
            <span>Elenco <b className={ativos === 53 ? 'text-grass' : 'text-ink'}>{ativos}/53</b></span>
            <span>Cap livre <b className={espaco < 0 ? 'text-blood' : 'text-grass'}>{fmtM(espaco)}</b></span>
            <span title="Teto da próxima temporada, com o aumento da receita de TV">Cap {g.settings.temporada + 1} <b className="text-ink">{fmtM(Math.round(g.settings.cap * (1 + g.settings.tvGrowth / 100)))}</b></span>
          </div>
        </div>

        <ol className="mt-4 grid grid-cols-4 gap-1.5">
          {OFF_PHASES.map(p => {
            const done = p.n < ph;
            const current = p.n === ph;
            return (
              <li key={p.n} className={`border px-2.5 py-2 ${done ? 'border-grass/50 bg-grass/10' : current ? 'border-gold bg-gold/10' : 'border-line'}`}>
                <div className={`flex items-center gap-2 text-[13.5px] font-bold ${done ? 'text-grass' : current ? 'text-goldhi' : 'text-faint'}`}>
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] ${done ? 'border-grass' : current ? 'border-gold' : 'border-line2'}`}>{done ? '✓' : p.n}</span>
                  <span className="truncate">{p.titulo}</span>
                </div>
                <div className="mt-0.5 hidden text-[11.5px] text-faint md:block">{p.desc}</div>
              </li>
            );
          })}
        </ol>

        <ul className="mt-3 space-y-1 text-[13px] text-dim">
          {PASSOS[ph].map(t => <li key={t} className="flex gap-2"><span className="text-gold" aria-hidden>•</span><span>{t}</span></li>)}
        </ul>
      </div>

      {ph === 1 && <FaseRenov g={g} pendentes={pendentes} irPara={irPara} />}
      {ph === 2 && <FaseFA g={g} meusRfa={meusRfa} espaco={espaco} irPara={irPara} />}
      {ph === 3 && <FaseDraft g={g} irPara={irPara} />}
      {ph === 4 && <FaseValida g={g} rules={rules} allOk={allOk} nErr={nErr} ativos={ativos} folha={folha} espaco={espaco} irPara={irPara} />}

      <div className="panel flex flex-wrap items-center gap-4 px-5 py-3">
        <div className="min-w-[220px] flex-1 text-[13px] text-dim"><span className="mr-1.5 text-faint">Ao avançar:</span>{consequencias}</div>
        {ph < 4 ? (
          <button className="btn btn-gold" onClick={() => dispatch({ type: 'ADVANCE_OFFPHASE' })}
            disabled={ph === 3 && !draftDone}>
            {ph === 1 ? 'Abrir a Free Agency »' : ph === 2 ? 'Fechar o mercado e ir ao Draft »' : 'Ir para o elenco final »'}
          </button>
        ) : (
          <button className="btn btn-gold btn-pulse" disabled={!allOk}
            title={allOk ? '' : rules.find(r => !r.ok)?.detalhe}
            onClick={() => dispatch({ type: 'START_SEASON' })}>
            Iniciar temporada {g.settings.temporada + 1} »
          </button>
        )}
      </div>
    </div>
  );
}

function TipoTag({ p }: { p: Player }) {
  return p.rfa
    ? <span className="tag border-ice/60 text-ice" title="Restricted free agent: menos de 3 temporadas. No mercado, você pode igualar qualquer oferta.">RFA</span>
    : <span className="tag border-line text-dim" title="Unrestricted free agent: pode assinar com qualquer time.">UFA</span>;
}

function FaseRenov({ g, pendentes, irPara }: { g: GameState; pendentes: Player[]; irPara: (s: Screen) => void }) {
  const { dispatch } = useGame();
  const tagUsada = g.tagTemporada === g.settings.temporada;
  const ultimoAno = playersOf(g, g.userTeam).filter(p => !p.tag && p.contrato <= 1).sort((a, b) => b.ovr - a.ovr);
  const ordenados = [...pendentes].sort((a, b) => b.ovr - a.ovr);

  return (
    <div className="space-y-4">
      <Panel title={`Contratos encerrados (${pendentes.length})`} pad={false}
        right={<span className="text-[12px] text-faint">Renovar tem +10% de felicidade pela lealdade</span>}>
        {ordenados.length === 0 ? (
          <p className="px-4 py-5 text-[13px] text-dim">Nenhum jogador seu com contrato encerrado. Pode abrir a Free Agency.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Pos</th><th>Jogador</th><th className="num">Idade</th><th className="num">OVR</th><th>Tipo</th><th className="num">Pedido</th><th /></tr></thead>
              <tbody>
                {ordenados.map(p => {
                  const exp = calcExpectations(p, g.settings.inflacao);
                  const tag = franchiseTagValue(p.pos, g.players);
                  return (
                    <tr key={p.id}>
                      <td><PosBadge pos={p.pos} /></td>
                      <td><PlayerLink p={p} face /></td>
                      <td className="num">{p.idade}</td>
                      <td className="num"><Ovr v={p.ovr} /></td>
                      <td><TipoTag p={p} /></td>
                      <td className="num whitespace-nowrap text-goldhi">{fmtM(exp.aav)}/ano · {exp.anos}a</td>
                      <td className="whitespace-nowrap text-right">
                        <button className="btn btn-sm btn-gold mr-1.5" title="Oferece exatamente o que o agente pede"
                          onClick={() => dispatch({ type: 'SIGN_OFFER', playerId: p.id, offer: { years: exp.anos, base: exp.aav, bonus: 0, structure: exp.structure } })}>
                          Renovar
                        </button>
                        <button className="btn btn-sm btn-ghost" disabled={tagUsada}
                          title={tagUsada ? 'A franchise tag já foi usada nesta offseason' : `1 ano por ${fmtM(tag)} (média dos 5 maiores salários de ${p.pos})`}
                          onClick={() => dispatch({ type: 'TAG_PENDING', playerId: p.id })}>
                          Tag {fmtM(tag)}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title={`Último ano de contrato (${ultimoAno.length})`} pad={false}
        right={<button className="btn btn-sm btn-ghost" onClick={() => irPara('negociacoes')}>Negociar extensões »</button>}>
        {ultimoAno.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-faint">Ninguém entra no último ano de contrato.</p>
        ) : (
          <div className="flex flex-wrap gap-2 p-3">
            {ultimoAno.slice(0, 12).map(p => (
              <span key={p.id} className={`inline-flex items-center gap-1.5 border px-2 py-1 text-[12.5px] ${p.holdout ? 'border-blood/60' : 'border-line2'}`}>
                <PosBadge pos={p.pos} /><PlayerLink p={p} /><Ovr v={p.ovr} />
                {p.holdout && <span className="text-[11px] font-bold text-blood">holdout</span>}
              </span>
            ))}
            {ultimoAno.length > 12 && <span className="self-center text-[12px] text-faint">e mais {ultimoAno.length - 12}</span>}
          </div>
        )}
        <p className="border-t border-line2 px-4 py-2 text-[12px] text-faint">Opcional. Estender agora evita que eles cheguem ao mercado na próxima offseason.</p>
      </Panel>
    </div>
  );
}

function Carencias({ g }: { g: GameState }) {
  const ativos = playersOf(g, g.userTeam).filter(p => p.status !== 'PS');
  const faltas = (Object.keys(ALVO_POS) as Pos[])
    .map(pos => ({ pos, tem: ativos.filter(p => p.pos === pos).length, alvo: ALVO_POS[pos] }))
    .filter(x => x.tem < x.alvo)
    .sort((a, b) => (b.alvo - b.tem) - (a.alvo - a.tem));
  return (
    <Panel title="Carências do elenco" pad={false}>
      {faltas.length === 0
        ? <p className="px-4 py-4 text-[13px] text-grass">Todas as posições com profundidade de um elenco de 53.</p>
        : <div className="flex flex-wrap gap-2 p-3">
            {faltas.map(f => (
              <span key={f.pos} className="inline-flex items-center gap-1.5 border border-line2 px-2 py-1 text-[12.5px]" title={`Elencos costumam ter ${f.alvo} ${f.pos}`}>
                <PosBadge pos={f.pos} /> <b className="text-blood">{f.tem}</b><span className="text-faint">/ {f.alvo}</span>
              </span>
            ))}
          </div>}
    </Panel>
  );
}

function FaseFA({ g, meusRfa, espaco, irPara }: { g: GameState; meusRfa: Player[]; espaco: number; irPara: (s: Screen) => void }) {
  const { dispatch } = useGame();
  const top = useMemo(() => [...g.faPool].sort((a, b) => b.ovr - a.ovr).slice(0, 8), [g.faPool]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel title={`Melhores do mercado · ${g.faPool.length} livres`} pad={false}
        right={<button className="btn btn-sm btn-gold" onClick={() => irPara('mercado')}>Abrir o mercado »</button>}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Pos</th><th>Jogador</th><th>Origem</th><th>Tipo</th><th className="num">Idade</th><th className="num">OVR</th><th className="num">Pedido</th></tr></thead>
            <tbody>
              {top.map(p => {
                const origem = p.origem ? g.teams.find(x => x.id === p.origem) : null;
                return (
                  <tr key={p.id}>
                    <td><PosBadge pos={p.pos} /></td>
                    <td><PlayerLink p={p} face /></td>
                    <td>{origem ? <span className="flex items-center gap-1.5"><TeamCrest {...origem} size={16} />{origem.sigla}</span> : <span className="text-faint">—</span>}</td>
                    <td><TipoTag p={p} /></td>
                    <td className="num">{p.idade}</td>
                    <td className="num"><Ovr v={p.ovr} /></td>
                    <td className="num text-goldhi">{fmtM(marketValue(p, g.settings.inflacao))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="space-y-4">
        <Carencias g={g} />
        <Panel title={`Seus RFAs no mercado (${meusRfa.length})`} pad={false}>
          {meusRfa.length === 0 ? (
            <p className="px-4 py-4 text-[13px] text-faint">Nenhum RFA seu no mercado.</p>
          ) : meusRfa.map(p => {
            const exp = calcExpectations(p, g.settings.inflacao);
            return (
              <div key={p.id} className="flex items-center gap-2.5 border-b border-line2 px-4 py-2 text-[13px]">
                <PosBadge pos={p.pos} /><PlayerLink p={p} /><Ovr v={p.ovr} />
                <button className="btn btn-sm btn-ghost ml-auto border-ice/60 text-ice" title={`Iguala o pedido: ${fmtM(exp.aav)}/ano por ${exp.anos} anos`}
                  onClick={() => dispatch({ type: 'SIGN_OFFER', playerId: p.id, offer: { years: exp.anos, base: exp.aav, bonus: 0, structure: exp.structure } })}>
                  Igualar {fmtM(exp.aav)}
                </button>
              </div>
            );
          })}
        </Panel>
        <p className="px-1 text-[12px] text-faint">Cap livre agora: <b className={espaco < 0 ? 'text-blood' : 'text-grass'}>{fmtM(espaco)}</b>. Os jogadores escolhem entre ofertas por salário (60%), duração (20%) e competitividade (20%).</p>
      </div>
    </div>
  );
}

function FaseDraft({ g, irPara }: { g: GameState; irPara: (s: Screen) => void }) {
  const { dispatch } = useGame();
  const draft = g.draftState;
  const done = draft?.done ?? false;
  const minhas = g.pickOwners.map((round, r) => ({ r: r + 1, n: round.filter(c => c.owner === g.userTeam && !c.consumed).length })).filter(x => x.n > 0);
  const quentes = useMemo(() => [...g.draftClass].sort((a, b) => (b.scout?.aiHeat ?? 0) - (a.scout?.aiHeat ?? 0)).slice(0, 5), [g.draftClass]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel title="Draft de novatos" pad={false}>
        <div className="flex flex-wrap gap-x-8 gap-y-2 px-4 py-4 text-[13.5px] text-dim">
          <span>Rodada <b className="text-ink">{done ? 'encerrado' : `${draft?.round ?? 1}/7`}</b></span>
          <span>Prospectos <b className="text-ink">{g.draftClass.length}</b></span>
          <span>Suas escolhas <b className="text-ink">{minhas.length ? minhas.map(m => `R${m.r}${m.n > 1 ? `×${m.n}` : ''}`).join(' · ') : 'nenhuma restante'}</b></span>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3">
          <button className="btn btn-gold" onClick={() => irPara('draft')}>{done ? 'Ver o Draft' : 'Ir ao Draft »'}</button>
          {!done && <button className="btn btn-ghost" onClick={() => dispatch({ type: 'DRAFT_ALL' })}>Deixar a IA escolher por mim</button>}
          <button className="btn btn-ghost" onClick={() => irPara('scouting')}>Scouting</button>
        </div>
        <p className="border-t border-line2 px-4 py-2 text-[12px] text-faint">Ordem inversa da campanha: o campeão escolhe por último.</p>
      </Panel>

      <Panel title="Mais cotados pela IA" pad={false}>
        {quentes.map(p => (
          <div key={p.id} className="flex items-center gap-2.5 border-b border-line2 px-4 py-2 text-[13px]">
            <PosBadge pos={p.pos} />
            <div className="min-w-0"><PlayerLink p={p} /><div className="text-[11.5px] text-faint">{p.scout?.college}</div></div>
            <Ovr v={p.ovr} pot={p.pot} />
            <span className="ml-auto text-[12px] text-goldhi" title="GMs da IA que investigaram o prospecto">{p.scout?.aiHeat ?? 0} GMs</span>
          </div>
        ))}
      </Panel>
    </div>
  );
}

function FaseValida({ g, rules, allOk, nErr, ativos, folha, espaco, irPara }: {
  g: GameState; rules: ReturnType<typeof validateRosterDetailed>; allOk: boolean; nErr: number;
  ativos: number; folha: number; espaco: number; irPara: (s: Screen) => void;
}) {
  const { dispatch } = useGame();
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel title="Checklist do elenco" pad={false}
        right={allOk ? <span className="tag border-grass/60 text-grass">Tudo certo</span> : <span className="tag border-blood/60 text-blood">{nErr} pendência{nErr > 1 ? 's' : ''}</span>}>
        <div className="divide-y divide-line2">
          {rules.map(r => (
            <div key={r.id} className={`flex items-center gap-3 px-4 py-2.5 ${r.ok ? '' : 'bg-blood/5'}`}>
              <span className={`grid h-6 w-6 shrink-0 place-items-center border font-bold ${r.ok ? 'border-grass/60 text-grass' : 'border-blood/60 text-blood'}`}>{r.ok ? '✓' : '✗'}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px]">{r.label}</div>
                <div className={`text-[12px] ${r.ok ? 'text-faint' : 'text-blood'}`}>{r.detalhe}</div>
              </div>
              {!r.ok && r.destino && <button className="btn btn-sm btn-ghost" onClick={() => irPara(r.destino as Screen)}>{r.acao} »</button>}
            </div>
          ))}
        </div>
        {!allOk && (
          <div className="border-t border-line px-4 py-3">
            <button className="btn" onClick={() => dispatch({ type: 'AUTO_FIX' })}>Auto-Fix: cortar e contratar o necessário</button>
          </div>
        )}
      </Panel>

      <div className="space-y-4">
        <Panel title="Elenco e cap">
          <div className="mb-1 flex justify-between text-[12.5px] text-dim"><span>Elenco ativo</span><b className={ativos === 53 ? 'text-grass' : 'text-blood'}>{ativos}/53</b></div>
          <Bar pct={(ativos / 53) * 100} color={ativos === 53 ? 'var(--color-grass)' : 'var(--color-blood)'} />
          <div className="mb-1 mt-3 flex justify-between text-[12.5px] text-dim"><span>Folha salarial</span><b className={folha <= g.settings.cap ? 'text-ink' : 'text-blood'}>{fmtM(folha)} / {fmtM(g.settings.cap)}</b></div>
          <Bar pct={(folha / g.settings.cap) * 100} color={folha > g.settings.cap ? 'var(--color-blood)' : 'var(--color-grass)'} />
          <p className="mt-2 text-[12px] text-faint">Espaço livre: <b className={espaco < 0 ? 'text-blood' : 'text-grass'}>{fmtM(espaco)}</b></p>
        </Panel>
        <Carencias g={g} />
      </div>
    </div>
  );
}

/** Faixa mostrada nas outras telas durante a offseason: onde você está e como voltar ao painel. */
export function OffseasonStrip() {
  const { st, dispatch } = useGame();
  const g = st.game;
  if (!g || g.settings.fase !== 'OFF' || st.screen === 'offseason' || st.screen === 'home') return null;
  const ph = g.offPhase ?? 1;
  const pend = ph === 1 ? pendentesDoUsuario(g).length : 0;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 border border-gold/40 bg-gold/5 px-4 py-2 text-[13px]">
      <span className="font-bold text-goldhi">Offseason · fase {ph}/4: {OFF_PHASES[ph - 1].titulo}</span>
      <span className="text-dim">{pend ? `${pend} contrato${pend === 1 ? '' : 's'} encerrado${pend === 1 ? '' : 's'} para decidir` : OFF_PHASES[ph - 1].desc}</span>
      <button className="btn btn-sm btn-gold ml-auto" onClick={() => dispatch({ type: 'SCREEN', screen: 'offseason' })}>Painel da offseason »</button>
    </div>
  );
}
