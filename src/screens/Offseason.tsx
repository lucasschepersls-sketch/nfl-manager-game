import { ResumoOff } from '../components/ResumoOff';
import { TagBotao } from '../components/TagBotao';
import { useMemo, type ReactNode } from 'react';
import { usePersistentState } from '../state/persist';
import { capHitOf } from '../game/season';
import {
  renewCandidates, offseasonGrades, carencias, cutImpact, staffBuyout, interesseStaff, junhoSplit, cortesJunhoRestantes, CORTES_JUNHO_MAX, TENDER_NOME, tenderValor, opcao5Elegiveis, opcao5Valor,
} from '../game/offseason';
import { AvisoContrapropostas } from '../components/Contrapropostas';
import { useGame } from '../state/store';
import {
  OFF_PHASES, validateRosterDetailed, capUsed, playersOf, fmtM, teamById, marketValue, pendentesDoUsuario,
} from '../game/season';
import { calcExpectations } from '../game/contracts';
import { estimateAspect } from '../game/scouting';
import { AvancarOffseason } from '../components/Controls';
import { LinkSiglas, Termo } from '../components/Ajuda';
import { Panel, Bar, PosBadge, Ovr, TeamCrest, TimeSigla } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import type { GameState, Player, Screen, Staff } from '../game/types';


const RESOLVE: Record<number, string> = {
  1: 'A comissão renova titulares e reservas úteis que cabem no teto. Você ainda pode mexer antes de avançar.',
  2: 'A comissão disputa reforços, cobre as carências e guarda espaço para os novatos.',
  3: 'A comissão faz as suas escolhas nas 7 rodadas.',
  4: 'A comissão corta e contrata até fechar 53 dentro do teto e escala os melhores.',
};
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
    '“Acertar o elenco” corta ou contrata o necessário por você.',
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
  const ativos = roster.filter(p => (p.status !== 'PS' && p.status !== 'IR')).length;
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
            <span>Elenco <b className={ativos === 53 ? 'text-grass' : 'text-ink'}>{ativos}/53</b>{ativos < 53 && <span className="text-faint"> (faltam {53 - ativos})</span>}</span>
            <span>Cap livre <b className={espaco < 0 ? 'text-blood' : 'text-grass'}>{fmtM(espaco)}</b></span>
            <span title="Teto da próxima temporada, com o aumento da receita de TV">Cap {g.settings.temporada + 1} <b className="text-ink">{fmtM(Math.round(g.settings.cap * (1 + g.settings.tvGrowth / 100)))}</b></span>
          </div>
        </div>

        <p className="mt-3 text-[13px] text-dim"><span className="text-faint">Agora: </span>{PASSOS[ph][0]}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2" data-guia-off>
          {(ph !== 3 || !draftDone) && <button className={`btn ${ph === 4 && allOk ? 'btn-ghost' : 'btn-gold'}`} title={RESOLVE[ph]} onClick={() => dispatch({ type: 'RESOLVER_FASE' })}>Resolver por mim</button>}
          <span className="min-w-[200px] flex-1 text-[12.5px] text-dim">{RESOLVE[ph]}</span>
          <LinkSiglas grupo="Offseason" />
        </div>

        <OffTimeline ph={ph} temporada={g.settings.temporada} cortesIA={g.cortesJunhoIA?.temporada === g.settings.temporada ? g.cortesJunhoIA.lista.length : 0} />

      </div>

      <AvisoContrapropostas ir={() => irPara('negociacoes')} />
      {ph === 1 && <FaseRenov g={g} pendentes={pendentes} irPara={irPara} />}
      {ph === 2 && <FaseFA g={g} meusRfa={meusRfa} espaco={espaco} irPara={irPara} />}
      {ph === 3 && <FaseDraft g={g} irPara={irPara} />}
      {ph === 4 && <FaseValida g={g} rules={rules} allOk={allOk} nErr={nErr} ativos={ativos} folha={folha} espaco={espaco} irPara={irPara} />}

      <CortesDaLiga g={g} ph={ph} irPara={irPara} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {ph <= 3 && <Minicamp g={g} />}
        {ph <= 3 && <ComissaoMercado g={g} />}
        {ph !== 3 && <CortesJunho g={g} />}
      </div>

      <div className="panel flex flex-wrap items-center gap-4 px-5 py-3">
        <div className="min-w-[220px] flex-1 text-[13px] text-dim"><span className="mr-1.5 text-faint">Ao avançar:</span>{consequencias}</div>
        <AvancarOffseason curto />
      </div>
    </div>
  );
}

function TipoTag({ p }: { p: Player }) {
  return p.rfa
    ? <span className="tag border-ice/60 text-ice" title="Restricted free agent: menos de 3 temporadas. No mercado, você pode igualar qualquer oferta."><Termo k="RFA" /></span>
    : <span className="tag border-line text-dim" title="Unrestricted free agent: pode assinar com qualquer time."><Termo k="UFA" /></span>;
}

function FaseRenov({ g, pendentes, irPara }: { g: GameState; pendentes: Player[]; irPara: (s: Screen) => void }) {
  const { dispatch } = useGame();
  const ultimoAno = playersOf(g, g.userTeam).filter(p => !p.tag && p.contrato <= 1).sort((a, b) => b.ovr - a.ovr);
  const ordenados = [...pendentes].sort((a, b) => b.ovr - a.ovr);

  return (
    <div className="space-y-4">
      <Panel title={`Contratos encerrados (${pendentes.length})`} pad={false}
        right={<span className="flex items-center gap-2"><span className="hidden text-[12px] text-faint md:inline">Lealdade dá +10% de felicidade</span>{pendentes.length > 0 && <button className="btn btn-sm btn-ghost" title="Montar proposta com duração, bônus e incentivos" onClick={() => irPara('negociacoes')}>Negociar valores »</button>}</span>}>
        {ordenados.length > 0 && <RenovarLote g={g} />}
        {ordenados.length === 0 ? (
          <p className="px-4 py-5 text-[13px] text-dim">Nenhum jogador seu com contrato encerrado. Pode abrir a Free Agency.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Pos</th><th>Jogador</th><th className="num">Idade</th><th className="num">OVR</th><th>Tipo</th><th className="num">Pedido</th><th /></tr></thead>
              <tbody>
                {ordenados.map(p => {
                  const exp = calcExpectations(p, g.settings.inflacao);
                  return (
                    <tr key={p.id}>
                      <td><PosBadge pos={p.pos} /></td>
                      <td><PlayerLink p={p} face />{p.exTitular && <span className="tag ml-1.5 border-gold/60 text-gold" title="Era titular na temporada passada">titular</span>}</td>
                      <td className="num">{p.idade}</td>
                      <td className="num"><Ovr v={p.ovr} /></td>
                      <td><TipoTag p={p} /></td>
                      <td className="num whitespace-nowrap text-goldhi">{fmtM(exp.aav)}/ano · {exp.anos}a</td>
                      <td className="whitespace-nowrap text-right">
                        <button className="btn btn-sm btn-ghost mr-1.5" title="Oferece exatamente o que o agente pede"
                          onClick={() => dispatch({ type: 'SIGN_OFFER', playerId: p.id, offer: { years: exp.anos, base: exp.aav, bonus: 0, structure: exp.structure } })}>
                          Renovar
                        </button>
                        <TagBotao p={p} pendente compacto />
                        {p.rfa && (
                          <select className="sel ml-1.5" aria-label={`Tender de RFA para ${p.nome}`} value=""
                            title="Tender: ele fica 1 ano por um valor fixo. Se outro time fizer offer sheet, você iguala ou recebe a escolha da rodada do tender."
                            onChange={e => e.target.value && dispatch({ type: 'TENDER_RFA', playerId: p.id, nivel: +e.target.value as 0 | 1 | 2 })}>
                            <option value="">Tender…</option>
                            {([1, 2, 0] as const).map(n => <option key={n} value={n}>{TENDER_NOME[n]} · {fmtM(tenderValor(g, n))}</option>)}
                          </select>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {opcao5Elegiveis(g).length > 0 && (
        <Panel title="Opção de 5º ano · escolhas de 1ª rodada" pad={false}>
          {opcao5Elegiveis(g).map(p => (
            <div key={p.id} className="flex flex-wrap items-center gap-2 border-b border-line2 px-4 py-2 text-[13px]">
              <PosBadge pos={p.pos} /><PlayerLink p={p} /><Ovr v={p.ovr} />
              <span className="text-faint">#{p.draft?.pick} em {p.draft?.ano}</span>
              <button className="btn btn-sm btn-gold ml-auto" title="Adiciona o 5º ano ao contrato de novato, valor garantido"
                onClick={() => dispatch({ type: 'OPCAO5', playerId: p.id })}>Exercer · {fmtM(opcao5Valor(g, p))} no 5º ano</button>
            </div>
          ))}
          <p className="px-4 py-2 text-[12px] text-faint">Sem a opção, ele entra no último ano do contrato. Extensões de novatos só valem depois de 3 temporadas.</p>
        </Panel>
      )}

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
  const faltas = carencias(g);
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
        {(g.offerSheets?.length ?? 0) > 0 && (
          <Panel title={`Offer sheets pelos seus jogadores (${g.offerSheets!.length})`} pad={false}>
            {g.offerSheets!.map(sh => {
              const p = g.players.find(x => x.id === sh.playerId);
              const t = g.teams.find(x => x.id === sh.teamId);
              if (!p || !t) return null;
              return (
                <div key={sh.playerId} className="border-b border-line2 px-4 py-2.5 text-[13px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <PosBadge pos={p.pos} /><PlayerLink p={p} /><Ovr v={p.ovr} />
                    <span className="flex items-center gap-1 text-dim"><TeamCrest {...t} size={16} />{t.sigla} oferece <b className="text-goldhi">{fmtM(sh.base)}/ano · {sh.anos}a</b></span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'OFFER_SHEET', playerId: p.id, igualar: true })}>Igualar</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'OFFER_SHEET', playerId: p.id, igualar: false })}>
                      Liberar {sh.comp ? `e levar a ${sh.comp}ª rodada de ${t.sigla}` : '(sem compensação)'}
                    </button>
                  </div>
                </div>
              );
            })}
            <p className="px-4 py-2 text-[12px] text-faint">Sem resposta, você iguala ao fechar a Free Agency (se couber no cap).</p>
          </Panel>
        )}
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
    <>
    <Panel title="Sua offseason até aqui" pad={false}><ResumoOff /></Panel>
    <UdfaPromissores g={g} />
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel title="Elenco final: notas e pendências" pad={false}
        right={allOk ? <span className="tag border-grass/60 text-grass">Tudo certo</span> : <span className="tag border-blood/60 text-blood">{nErr} pendência{nErr > 1 ? 's' : ''}</span>}>
        <BoletimFaixa g={g} />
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
      </Panel>

      <div className="space-y-4">
        <Carencias g={g} />
      </div>
    </div>
    </>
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

function RenovarLote({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const [min, setMin] = usePersistentState<number>('off.renovarMin', 70);
  const { lista, custo } = renewCandidates(g, min);
  const livre = Math.round((g.settings.cap - capUsed(g, g.userTeam)) * 10) / 10;
  const depois = Math.round((livre - custo) * 10) / 10;
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-line2 bg-panel2 px-4 py-2.5 text-[13px]">
      <label className="flex items-center gap-2 text-dim">Renovar todos com OVR
        <select className="sel" value={min} onChange={e => setMin(Number(e.target.value))} aria-label="OVR mínimo para renovar em lote">
          {[60, 65, 70, 75, 80].map(v => <option key={v} value={v}>{v}+</option>)}
        </select>
      </label>
      <span className="text-dim">{lista.length} jogador{lista.length === 1 ? '' : 'es'} · <b className="text-goldhi">{fmtM(custo)}</b>/ano no cap · cap livre depois <b className={depois < 0 ? 'text-blood' : 'text-grass'}>{fmtM(depois)}</b></span>
      <button className="btn btn-sm btn-gold ml-auto" disabled={!lista.length || depois < 0}
        title={depois < 0 ? 'O custo passa do cap livre' : 'Oferece a cada um exatamente o que o agente pede'}
        onClick={() => dispatch({ type: 'RENEW_ALL', minOvr: min })}>Renovar {lista.length}</button>
    </div>
  );
}

function Minicamp({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const feito = g.minicampTemporada === g.settings.temporada;
  const jovens = playersOf(g, g.userTeam).filter(p => p.idade <= 25).length;
  return (
    <Panel title="Minicamp">
      {feito
        ? <p className="text-[13px] text-dim">Minicamp desta offseason já feito.</p>
        : <>
            <p className="text-[13px] text-dim">Treino com os {jovens} jogadores de até 25 anos. Uma vez por offseason.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button className="btn btn-ghost flex-col items-start text-left" onClick={() => dispatch({ type: 'MINICAMP', intensidade: 'leve' })}>
                <b>Leve</b><span className="text-[12px] font-normal opacity-85">Evolução pequena, sem risco.</span>
              </button>
              <button className="btn btn-ghost flex-col items-start text-left" onClick={() => dispatch({ type: 'MINICAMP', intensidade: 'intenso' })}>
                <b>Intenso</b><span className="text-[12px] font-normal opacity-85">Evolui mais, 5% de chance de lesão leve.</span>
              </button>
            </div>
          </>}
    </Panel>
  );
}

function ComissaoMercado({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const meus = g.staff.filter(x => x.teamId === g.userTeam);
  const [funcao, setFuncao] = usePersistentState<string>('off.staffFuncao', '');
  const funcoes = [...new Set((g.staffMercado ?? []).map(c => c.funcao))];
  const lista = [...(g.staffMercado ?? [])].filter(c => !funcao || c.funcao === funcao).sort((a, b) => a.funcao.localeCompare(b.funcao) || b.nivel - a.nivel);
  const caixa = teamById(g, g.userTeam).dinheiro;
  return (
    <Panel title="Técnicos disponíveis" pad={false} right={<span className="flex items-center gap-2 text-[12px] text-faint">
      <select className="sel" aria-label="Filtrar por função" value={funcao} onChange={e => setFuncao(e.target.value)}>
        <option value="">Todas as funções</option>{funcoes.map(f => <option key={f} value={f}>{f}</option>)}
      </select>Caixa {fmtM(caixa)}</span>}>
      {lista.length === 0 ? <p className="px-4 py-4 text-[13px] text-faint">Ninguém disponível.</p> : (
        <div className="max-h-[300px] overflow-y-auto">
          {lista.map(c => {
            const atual = meus.find(x => x.funcao === c.funcao);
            const multa = staffBuyout(atual);
            const melhor = !atual || c.nivel > atual.nivel;
            const int = interesseStaff(g, c);
            return (
              <div key={c.id} className="flex items-center gap-3 border-b border-line2 px-4 py-2 text-[13px]">
                <div className="min-w-0 flex-1">
                  <div className="truncate"><b className="text-ink">{c.nome}</b> <span className="text-faint">· {c.funcao}</span></div>
                  <div className="text-[12px] text-faint">
                    <span className="text-goldhi">{'★'.repeat(c.nivel)}</span>{'☆'.repeat(5 - c.nivel)} · {fmtM(c.salario)}/ano · {c.contrato} anos
                    {atual && <> · atual: {atual.nome} {'★'.repeat(atual.nivel)}</>}
                  </div>
                  {c.carreira?.length ? <CarreiraCoord c={c} atual={atual} /> : null}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-[11.5px]" style={{ color: int >= 65 ? 'var(--color-grass)' : int >= 40 ? 'var(--color-goldhi)' : 'var(--color-blood)' }}>Interesse {int}%</span>
                  <div className="flex gap-1">
                    <button className={`btn btn-sm ${melhor ? 'btn-gold' : 'btn-ghost'}`} disabled={multa > caixa}
                      title={multa ? `Rescisão de ${atual!.nome}: ${fmtM(multa)} do caixa` : 'Vaga aberta'}
                      onClick={() => dispatch({ type: 'HIRE_STAFF', staffId: c.id })}>
                      Propor{multa ? ` (−${fmtM(multa)})` : ''}
                    </button>
                    {int < 95 && (
                      <button className="btn btn-sm btn-ghost" disabled={multa > caixa}
                        title={`Salário +25% (${fmtM(c.salario * 1.25)}/ano): interesse sobe para ${interesseStaff(g, c, true)}%`}
                        onClick={() => dispatch({ type: 'HIRE_STAFF', staffId: c.id, premium: true })}>
                        +25%
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="border-t border-line2 px-4 py-2 text-[12px] text-faint">Nível dos coordenadores pesa nas jogadas; médico e preparador, nas lesões e na fadiga. Trocar alguém paga metade do contrato restante. Se recusar, o profissional some do mercado; +25% no salário aumenta o interesse.</p>
    </Panel>
  );
}

/** Retrospecto do coordenador: posição da unidade na liga por temporada, comparada ao seu atual. */
function CarreiraCoord({ c, atual }: { c: Staff; atual?: Staff }) {
  const un = c.funcao === 'Coordenador Ofensivo' ? 'ataque' : 'defesa';
  const media = (x: Staff) => x.carreira?.length ? x.carreira.reduce((a, r) => a + r[2], 0) / x.carreira.length : null;
  const m = media(c), ma = atual ? media(atual) : null;
  const cor = (r: number) => r <= 8 ? 'var(--color-grass)' : r <= 20 ? 'var(--color-ink)' : 'var(--color-blood)';
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-faint" title={`Posição do ${un} na liga em cada temporada (1º = melhor)`}>
      <span>{un}:</span>
      {c.carreira!.map(([ano, sigla, r]) => <span key={ano} className="tabular-nums"><span style={{ color: cor(r) }}>{r}º</span> {sigla} {String(ano).slice(2)}</span>)}
      {m != null && <span className="text-dim">· média {m.toFixed(0)}º{ma != null && <> (atual {ma.toFixed(0)}º)</>}</span>}
    </div>
  );
}

function CortesJunho({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const restam = cortesJunhoRestantes(g);
  const candidatos = playersOf(g, g.userTeam)
    .filter(p => !p.tag && p.contrato >= 2)
    .map(p => ({ p, ...junhoSplit(p), hit: capHitOf(p) }))
    .filter(x => x.prox > 0 && x.hit - x.agora > 1)
    .sort((a, b) => (b.hit - b.agora) - (a.hit - a.agora))
    .slice(0, 6);
  return (
    <Panel title="Cortes pós-1º de junho" pad={false} className="lg:col-span-2" right={<span className="text-[12px] text-faint">{restam} de {CORTES_JUNHO_MAX} restantes</span>}>
      <p className="px-4 pt-3 text-[12.5px] text-dim">O dead cap é dividido: parte nesta temporada, o resto na seguinte. Bom para liberar espaço agora.</p>
      {candidatos.length === 0 ? <p className="px-4 py-3 text-[13px] text-faint">Nenhum contrato longo que valha cortar assim.</p> : (
        <div className="mt-2 overflow-x-auto"><table className="tbl">
          <thead><tr><th>Jogador</th><th className="num">Libera agora</th><th className="num">Dead comum</th><th className="num">Dead junho</th><th /></tr></thead>
          <tbody>
            {candidatos.map(({ p, total, agora, prox, hit }) => (
              <tr key={p.id}>
                <td><span className="inline-flex items-center gap-1.5"><PosBadge pos={p.pos} /><PlayerLink p={p} /><Ovr v={p.ovr} /></span></td>
                <td className="num text-grass">{fmtM(Math.round((hit - agora) * 10) / 10)}</td>
                <td className="num text-dim">{fmtM(total)}</td>
                <td className="num text-dim" title="este ano + próximo">{fmtM(agora)} + {fmtM(prox)}</td>
                <td className="text-right"><button className="btn btn-sm btn-ghost" disabled={restam <= 0}
                  onClick={() => { const ci = cutImpact(g, p, true); if (window.confirm(`${ci.estrela ? '⚠ ESTRELA DO ELENCO\n\n' : ''}Dispensar com corte pós-1º de junho?\n\n${ci.texto}`)) dispatch({ type: 'RELEASE_JUNE', playerId: p.id }); }}>Cortar</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </Panel>
  );
}

/** Notas da offseason em faixa compacta, no topo do checklist da fase 4. */
function BoletimFaixa({ g }: { g: GameState }) {
  const notas = offseasonGrades(g);
  const cor = { grass: 'text-grass border-grass/60', gold: 'text-goldhi border-gold/60', blood: 'text-blood border-blood/60' };
  return (
    <div className="grid gap-2 border-b border-line2 p-3 sm:grid-cols-2">
      {notas.map(n => (
        <div key={n.area} className="flex items-center gap-2.5" title={n.detalhe}>
          <span className={`grid h-8 w-8 shrink-0 place-items-center border-2 font-disp text-[16px] font-extrabold ${cor[n.tom]}`}>{n.nota}</span>
          <div className="min-w-0"><div className="text-[13px] font-semibold text-ink">{n.area}</div><div className="truncate text-[11.5px] text-dim">{n.detalhe}</div></div>
        </div>
      ))}
    </div>
  );
}


/** Calendário da offseason, com as datas de referência da NFL real. */
const MARCOS: { n: number; quando: string; itens: [string, string][] }[] = [
  { n: 1, quando: 'fev–mar', itens: [['até 4/mar', 'Franchise tag'], ['até 11/mar', 'Renovações e tenders de RFA']] },
  { n: 2, quando: 'março', itens: [['12/mar', 'Novo ano da liga: mercado abre'], ['3 dias', 'Leilão pelas estrelas'], ['', 'Offer sheets pelos RFAs']] },
  { n: 3, quando: 'abril', itens: [['24–26/abr', 'Draft, 7 rodadas'], ['ao vivo', 'Trocas na sala de guerra']] },
  { n: 4, quando: 'mai–jun', itens: [['maio', 'Minicamp de novatos'], ['1º/jun', 'Cortes pós 1º de junho'], ['', 'Elenco de 53 e cap ok']] },
  { n: 5, quando: 'jul–set', itens: [['julho', 'Reunião com o dono'], ['2 semanas', 'Training camp e waivers'], ['set', 'Semana 1']] },
];

function OffTimeline({ ph, temporada, cortesIA }: { ph: number; temporada: number; cortesIA: number }) {
  return (
    <ol className="mt-4 grid gap-1.5 sm:grid-cols-5" aria-label="Calendário da offseason">
      {MARCOS.map(m => {
        const done = m.n < ph, current = m.n === ph;
        const titulo = m.n <= 4 ? OFF_PHASES[m.n - 1].titulo : `Pré-temporada ${temporada + 1}`;
        return (
          <li key={m.n} aria-current={current ? 'step' : undefined}
            className={`relative border px-2.5 py-2 ${done ? 'border-grass/50 bg-grass/10' : current ? 'border-gold bg-gold/10' : 'border-line'}`}>
            <div className="text-[11px] text-faint">{m.quando}</div>
            <div className={`flex items-center gap-2 text-[13.5px] font-bold ${done ? 'text-grass' : current ? 'text-goldhi' : 'text-faint'}`}>
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] ${done ? 'border-grass' : current ? 'border-gold' : 'border-line2'}`}>{done ? '✓' : m.n}</span>
              <span className="truncate">{titulo}</span>
            </div>
            <ul className={`mt-1 space-y-0.5 text-[11.5px] ${current ? 'text-dim' : 'text-faint'} ${current ? '' : 'hidden sm:block'}`}>
              {m.itens.map(([d, t]) => <li key={t} className="flex gap-1.5"><span className="w-[58px] shrink-0 tabular-nums opacity-80">{d}</span><span>{t}{t.startsWith('Cortes pós') && cortesIA > 0 && <b className="ml-1 text-gold">· {cortesIA} da IA</b>}</span></li>)}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

/** Veteranos que a IA cortou depois de 1º de junho: ficam no mercado a partir da fase 4. */
function CortesDaLiga({ g, ph, irPara }: { g: GameState; ph: number; irPara: (s: Screen) => void }) {
  const c = g.cortesJunhoIA;
  if (!c || c.temporada !== g.settings.temporada || !c.lista.length) return null;
  const linhas = c.lista.map(x => ({ ...x, p: g.faPool.find(f => f.id === x.id) ?? g.players.find(f => f.id === x.id) })).filter(x => x.p);
  return (
    <Panel title={`Cortes pós-1º de junho da liga (${linhas.length})`} pad={false}
      right={ph === 4 ? <button className="btn btn-sm btn-gold" onClick={() => irPara('mercado')}>Ver no mercado »</button> : <span className="text-[12px] text-faint">disponíveis na fase 4</span>}>
      {linhas.map(({ id, de, motivo, p }) => (
        <div key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line2 px-4 py-2 text-[13px] last:border-b-0">
          <PosBadge pos={p!.pos} /><span className="min-w-[140px] flex-1"><PlayerLink p={p!} /></span>
          <Ovr v={p!.ovr} /><span className="text-faint">{p!.idade}a</span>
          <span className="text-dim">cortado pelo <TimeSigla t={teamById(g, de)} size={16} /> · {motivo === 'rebuild' ? 'reconstrução' : 'abrir espaço no cap'}</span>
          <span className={p!.teamId ? 'text-faint' : 'text-grass'}>{p!.teamId ? <>assinou com <TimeSigla t={teamById(g, p!.teamId)} size={16} /></> : 'livre'}</span>
        </div>
      ))}
    </Panel>
  );
}

/** Fase 4: os não draftados com mais potencial (segundo o seu scouting) custam o mínimo. */
function UdfaPromissores({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const lista = g.faPool
    .filter(p => p.udfa === g.settings.temporada)
    .map(p => ({ p, est: estimateAspect(p, 'pot') }))
    .filter(x => x.est.center >= 68)
    .sort((a, b) => b.est.center - a.est.center)
    .slice(0, 8);
  if (!lista.length) return null;
  return (
    <Panel title="Não draftados promissores" pad={false} right={<span className="text-[12px] text-faint">contrato mínimo de 3 anos</span>}>
      {lista.map(({ p, est }) => {
        const base = Math.max(0.8, Math.round(calcExpectations(p, g.settings.inflacao).aav * 10) / 10);
        return (
          <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line2 px-4 py-2 text-[13px] last:border-b-0">
            <PosBadge pos={p.pos} /><span className="min-w-[140px] flex-1"><PlayerLink p={p} face /></span>
            <span className="text-faint">{p.idade}a · {p.scout?.college ?? ''}</span>
            <Ovr v={p.ovr} />
            <span className="text-dim" title="Potencial estimado pelo seu scouting">pot <b className="text-ink">{est.label}</b></span>
            <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'SIGN_OFFER', playerId: p.id, offer: { years: 3, base, bonus: 0, structure: 'BALANCED' } })}>Contratar · {fmtM(base)}/ano</button>
          </div>
        );
      })}
      <p className="px-4 py-2 text-[12px] text-faint">Quem sobra do draft costuma aceitar o mínimo. Bom para completar o elenco de 53 ou o practice squad.</p>
    </Panel>
  );
}
