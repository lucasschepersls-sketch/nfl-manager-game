import { TagPersonalidade } from '../components/Tracos';
import { bonusPalavra } from '../game/palavra';
import { boaVontade, DIFICULDADES, dificuldadeDe } from '../game/dificuldade';
import { ajusteSalario, lealdadeDe, PERSONALIDADE_INFO } from '../game/personalidade';
import { bonusPremio } from '../game/premios';
import { VestiarioChip } from '../components/VestiarioChip';
import { IncentivoEditor } from '../components/IncentivoEditor';
import { SaidaEditor } from '../components/SaidaEditor';
import { TagBotao } from '../components/TagBotao';
import { HOLDOUT_LIMITE, podePacto, valorPacto } from '../game/holdout';
import type { Player as Jogador } from '../game/types';
import type { ContractOffer, IncentivoTipo } from '../game/types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../state/store';
import { Contrapropostas } from '../components/Contrapropostas';
import { contrapropostasAtivas } from '../game/agente';
import { teamById, playersOf, capUsed, capHitOf, fmtM, pendentesDoUsuario } from '../game/season';
import { playerHappiness } from '../game/negotiations';
import { AvisoRepetida, ListaNegociacoes } from '../components/Negociacoes';
import { jaRecusou, msgRepetida } from '../game/aceite';
import {
  calcExpectations, negotiationHappiness, happinessVerdict, makeContract,
  STRUCT_DESC, STRUCT_LABEL,
} from '../game/contracts';
import { extensaoAdiada, restructureSaving as restructureSavingVY, riscoHoldout } from '../game/contracts';
import type { ContractStructure, Player } from '../game/types';
import type { Pos } from '../game/types';
import { Panel, PosBadge, Ovr, TeamCrest } from '../components/ui';

type RowKind = 'holdout' | 'renovacao' | 'ultimo' | 'extensao';

const STRUCTS: ContractStructure[] = ['FRONT', 'BALANCED', 'BACK'];
const STRUCT_BARS: Record<ContractStructure, number[]> = {
  FRONT: [35, 30, 22.5, 12.5],
  BALANCED: [25, 25, 25, 25],
  BACK: [12.5, 22.5, 30, 35],
};

const probColor = (v: number) => (v >= 70 ? 'var(--color-grass)' : v >= 40 ? 'var(--color-gold)' : 'var(--color-blood)');

export function NegotiationsScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const infl = g.settings.inflacao;

  const roster = useMemo(() => playersOf(g, g.userTeam), [g]);
  const rows = useMemo(() => {
    const out: { p: Player; kind: RowKind }[] = [];
    for (const p of roster) {
      if (p.tag) continue;
      if (p.holdout || p.holdin) out.push({ p, kind: 'holdout' });
      else if (p.contrato === 1) out.push({ p, kind: 'ultimo' });
      else if (p.contrato === 2) out.push({ p, kind: 'extensao' });
    }
    // offseason: contratos encerrados que ainda podem ser renovados antes do mercado abrir
    if (g.settings.fase === 'OFF') for (const p of pendentesDoUsuario(g)) out.push({ p, kind: 'renovacao' });
    const peso: Record<RowKind, number> = { holdout: 0, renovacao: 1, ultimo: 2, extensao: 3 };
    return out.sort((a, b) => peso[a.kind] - peso[b.kind] || b.p.ovr - a.p.ovr);
  }, [roster, g]);

  const [selId, setSelId] = useState<string | null>(null);
  const [quemHist, setQuemHist] = useState<'ele' | 'todos'>('ele');
  const conversas = g.negociacoes ?? [];
  const [position, setPosition] = useState<Pos | 'ALL'>('ALL');
  const visibleRows = rows.filter(r => position === 'ALL' || r.p.pos === position);
  const sel = visibleRows.find(r => r.p.id === selId)?.p ?? visibleRows[0]?.p ?? null;

  // veio do cartão do jogador ("Renovar")
  useEffect(() => { if (st.foco) { setPosition('ALL'); setSelId(st.foco.playerId); } }, [st.foco?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const [years, setYears] = useState(3);
  const [base, setBase] = useState(5);
  const [bonus, setBonus] = useState(0);
  const [incentivo, setIncentivo] = useState<{ tipo: IncentivoTipo; valor: number } | undefined>(undefined);
  const [structure, setStructure] = useState<ContractStructure>('BALANCED');
  const [saidaApos, setSaidaApos] = useState<number | undefined>(undefined);

  const pulaReset = useRef(false);   // "Ajustar" uma contraproposta: mantém os números do agente
  const ajustar = (id: string, o: ContractOffer) => {
    if (!rows.some(r => r.p.id === id)) return false;
    pulaReset.current = id !== sel?.id;
    setPosition('ALL'); setSelId(id);
    setYears(o.years); setBase(o.base); setBonus(o.bonus); setStructure(o.structure); setIncentivo(o.incentivo); setSaidaApos(o.saidaApos);
    return true;
  };
  useEffect(() => {
    if (!sel) return;
    if (pulaReset.current) { pulaReset.current = false; return; }
    const exp = calcExpectations(sel, infl);
    setYears(exp.anos);
    setBase(Math.round(exp.aav * 10) / 10);
    setBonus(Math.round(exp.aav * exp.anos * 0.1 * 10) / 10);
    setStructure(exp.structure);
    setIncentivo(undefined); setSaidaApos(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId, sel?.id, infl]);

  const doHist = quemHist === 'todos' ? conversas : conversas.filter(n => n.playerId === sel?.id);
  const exp = sel ? calcExpectations(sel, infl) : null;
  const offer: ContractOffer = { years, base, bonus, structure, incentivo, saidaApos: saidaApos && saidaApos < years ? saidaApos : undefined };
  const renovando = !!sel && rows.some(r => r.p.id === sel.id && r.kind === 'renovacao');
  const palavra = sel ? bonusPalavra(g, sel.id) : 0, vontade = boaVontade(g);
  const hap0 = sel ? negotiationHappiness(sel, offer, infl, { lealdade: true, palavra: palavra + vontade }) : null;
  // renovação de contrato encerrado segue a regra do mercado (com bônus de lealdade), como no motor
  const renovMkt = sel && renovando ? playerHappiness(sel, offer, infl, t.reputacao, false) : null;
  const hap = hap0 && renovMkt ? { ...hap0, total: Math.max(0, Math.min(100, renovMkt.value + lealdadeDe(sel!) + palavra + vontade)) } : hap0;
  const repetida = !!sel && jaRecusou(g, sel, offer, o => renovando
    ? Math.max(0, Math.min(100, playerHappiness(sel, o, infl, t.reputacao, false).value + lealdadeDe(sel) + palavra + vontade))
    : negotiationHappiness(sel, o, infl, { lealdade: true, palavra: palavra + vontade }).total);
  const verdict = hap ? happinessVerdict(hap.total) : null;
  const contrato = sel ? makeContract(offer) : null;

  // com a temporada em andamento a extensão começa quando o contrato atual acabar (não pesa no cap deste ano)
  const adiada = !!sel && !renovando && extensaoAdiada(g.settings.fase, sel.contract);
  const anoInicio = adiada ? sel!.contract!.capHits.length : 0;
  const tetoInicio = Math.round(g.settings.cap * Math.pow(1 + g.settings.tvGrowth / 100, anoInicio) * 10) / 10;
  const usado = adiada
    ? Math.round((playersOf(g, g.userTeam).reduce((t, p) => t + (p.contract?.capHits?.[anoInicio] ?? 0), 0) + (anoInicio === 1 ? t.deadCapProx ?? 0 : 0)) * 10) / 10
    : capUsed(g, g.userTeam);
  const usadoSemEle = sel && !renovando && !adiada ? usado - capHitOf(sel) : usado;
  const novoHit = contrato?.capHits[0] ?? 0;
  const capDepois = Math.round((usadoSemEle + novoHit) * 10) / 10;
  const passaTeto = capDepois > tetoInicio;
  const estoura = passaTeto && !adiada;

  const livreBase = Math.round((tetoInicio - usadoSemEle) * 10) / 10;
  const maxBase = sel && exp ? Math.max(0.75, adiada ? Math.round(exp.aav * 1.5 * 10) / 10 : Math.min(livreBase, Math.max(5, Math.round(exp.aav * 2 * 10) / 10))) : 1;
  const canRestructure = !!sel?.contract && sel.contract.capHits.length >= 2 && !sel.contract.restructured;
  const restructureSaving = canRestructure && sel?.contract ? Math.max(0, Math.round((sel.contract.capHits[0] - (sel.salario * 0.4 + sel.salario * 0.6 / sel.contract.capHits.length)) * 10) / 10) : 0;


  return (
    <div className="space-y-5">
      {(() => {
        const impasses = visibleRows.filter(r => r.kind === 'holdout').map(r => r.p);
        const riscos = rows.filter(r => r.kind === 'extensao' && riscoHoldout(r.p, infl, g.settings.temporada)).map(r => r.p);
        const nContra = contrapropostasAtivas(g).length;
        if (!impasses.length && !riscos.length && !nContra) return null;
        const holdouts = impasses.filter(p => p.holdout).length;
        return (
          <Panel title="Pendências" pad={false}
            right={<span className="flex items-center gap-2 text-[12px] text-faint"><VestiarioChip />{[holdouts && `${holdouts} holdout`, impasses.length - holdouts && `${impasses.length - holdouts} hold-in`, nContra && `${nContra} contraproposta(s)`, riscos.length && `${riscos.length} em risco`].filter(Boolean).join(' · ')}</span>}>
            {impasses.map(p => (
              <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line2 px-4 py-2 text-[13px]">
                <span className={`tag whitespace-nowrap ${p.holdout ? 'border-blood/70 text-blood' : 'border-gold/70 text-gold'}`}>{p.holdout ? 'HOLDOUT' : 'HOLD-IN'}</span>
                <b className="text-ink">{p.nome}</b>
                <span className="font-mono text-[12px] text-dim">
                  {p.holdoutSemanas ?? 0} sem. · {p.holdout ? `não treina nem joga, moral −3/sem. · multas ${fmtM(p.multasImpasse ?? 0)}` : 'joga, mas não treina · moral −1/sem.'} · atrito {p.atrito ?? 0}/40 (−{Math.round((p.atrito ?? 0) / 4)}) · volta na sem. {HOLDOUT_LIMITE}
                </span>
                <span className="ml-auto flex gap-1">
                  <button className="btn btn-sm btn-gold" onClick={() => setSelId(p.id)}>Negociar</button>
                  {podePacto(g, p) && <PactoBotao p={p} />}
                  {p.holdout && <button className="btn btn-sm btn-ghost" title={p.multaPerdoada ? 'Voltar a cobrar: o caixa recebe o cheque do jogo, mas o atrito cresce 5 por semana' : 'Perdoar: o caixa não recebe nada, mas o atrito cresce só 2 por semana'}
                    onClick={() => dispatch({ type: 'MULTA_HOLDOUT', playerId: p.id, perdoar: !p.multaPerdoada })}>{p.multaPerdoada ? 'Voltar a multar' : 'Perdoar multas'}</button>}
                </span>
                {p.declaracao && (
                  <div className="flex w-full flex-wrap items-center gap-2 border-l-2 border-ice/60 bg-panel2 px-3 py-1.5">
                    <span className="text-[12.5px] italic text-ink">{p.declaracao.texto}</span>
                    <span className="ml-auto flex gap-1">
                      <button className="btn btn-sm btn-ghost" title="Atrito com o agente +3; elenco +1 de moral (+2 com vestiário unido, 0 se dividido)" onClick={() => dispatch({ type: 'IMPRENSA_IMPASSE', playerId: p.id, resposta: 'defender' })}>Defender o clube</button>
                      <button className="btn btn-sm btn-ghost" title="Jogador +6 de moral, atrito −4; elenco −1 de moral (0 com vestiário unido, −2 se dividido)" onClick={() => dispatch({ type: 'IMPRENSA_IMPASSE', playerId: p.id, resposta: 'ceder' })}>Ceder em público</button>
                      <button className="btn btn-sm btn-ghost" title="Atrito +1" onClick={() => dispatch({ type: 'IMPRENSA_IMPASSE', playerId: p.id, resposta: 'ignorar' })}>Sem comentários</button>
                    </span>
                  </div>
                )}
              </div>
            ))}
            <Contrapropostas onAjustar={ajustar} embutido />
            {riscos.map(p => { const r = riscoHoldout(p, infl, g.settings.temporada)!; return (
              <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line2 px-4 py-2 text-[13px] last:border-b-0">
                <span className="tag whitespace-nowrap border-gold/60 text-gold">RISCO</span>
                <b className="text-ink">{p.nome}</b>
                <span className="font-mono text-[12px] text-dim">ganha {Math.round(r.gap * 100)}% abaixo do mercado ({fmtM(p.salario)} × {fmtM(r.mercado)}): pode entrar em impasse no último ano</span>
                <span className="ml-auto flex gap-1">
                  <button className="btn btn-sm btn-ghost" onClick={() => setSelId(p.id)}>Estender</button>
                  {podePacto(g, p) && <PactoBotao p={p} />}
                </span>
              </div>
            ); })}
            {impasses.some(p => p.holdout) && <p className="px-4 py-1.5 text-[11.5px] text-faint">Trocar também encerra o holdout: times ligam com propostas em Trocas.</p>}
          </Panel>
        );
      })()}

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <Panel title={`Negociáveis (${visibleRows.length})`} pad={false}
          right={<div className="flex items-center gap-2">
            <label className="font-mono text-[11px] text-faint">Posição <select className="sel ml-1" value={position} onChange={e => setPosition(e.target.value as Pos | 'ALL')}>
              <option value="ALL">Todas</option>
              {(['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'] as Pos[]).map(pos => <option key={pos} value={pos}>{pos}</option>)}
            </select></label>
            <span className="font-mono text-[11px] text-faint">inflação ×{infl.toFixed(2).replace('.', ',')}</span>
          </div>}>
          <div className="max-h-[640px] overflow-y-auto">
            {visibleRows.length === 0 && (
              <p className="px-4 py-6 font-mono text-[12.5px] leading-relaxed text-faint">
                Ninguém para negociar agora.<br />Renovações abrem quando um contrato entra nos 2 últimos anos (ou em holdout).
              </p>
            )}
            {visibleRows.map(({ p, kind }) => {
              const isSel = sel?.id === p.id;
              return (
                <button key={p.id}
                  onClick={() => setSelId(p.id)}
                  className={`flex w-full items-center gap-3 border-b border-line2 px-3.5 py-2.5 text-left transition-colors ${isSel ? 'bg-raise' : 'hover:bg-raise/50'}`}
                  style={isSel ? { boxShadow: 'inset 3px 0 0 var(--color-gold)' } : undefined}>
                  <PosBadge pos={p.pos} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-[13px] font-semibold text-ink">{p.nome}</span>
                    <span className="block font-mono text-[11.5px] text-faint">
                      {p.idade}a · OVR <Ovr v={p.ovr} /> · {fmtM(p.salario)}/ano
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                  {kind === 'holdout' && (p.holdout ? <span className="tag whitespace-nowrap blink border-blood/70 text-blood">HOLDOUT</span> : <span className="tag whitespace-nowrap border-gold/70 text-gold">HOLD-IN</span>)}
                  {kind === 'renovacao' && <span className="tag whitespace-nowrap border-blood/60 text-blood" title="Contrato encerrado: sem acordo, vai ao mercado quando a Free Agency abrir">VENCIDO</span>}
                  {kind === 'ultimo' && <span className="tag whitespace-nowrap border-gold/60 text-gold">ÚLTIMO ANO</span>}
                  {kind === 'extensao' && <span className="tag whitespace-nowrap border-ice/60 text-ice">EXTENSÃO</span>}
                  {kind === 'extensao' && riscoHoldout(p, infl, g.settings.temporada) && <span className="tag whitespace-nowrap border-gold/70 text-gold" title={`Ganha ${Math.round(riscoHoldout(p, infl, g.settings.temporada)!.gap * 100)}% abaixo do mercado: no último ano de contrato, pode se recusar a jogar`}>RISCO HOLDOUT</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </Panel>

        {sel && hap && exp && contrato && verdict ? (
          <div className="space-y-5">
            <div className="panel relative overflow-hidden">
              <div className="relative flex flex-wrap items-center gap-4 px-5 py-4">
                <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={44} />
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <PosBadge pos={sel.pos} />
                    <h2 className="truncate font-disp text-[30px] font-extrabold leading-none ">{sel.nome}</h2>
                    {sel.holdout && <span className="tag whitespace-nowrap blink border-blood/70 text-blood" title={`Moral ${sel.moral}, caindo 3 por semana`}>EM HOLDOUT{sel.holdoutSemanas ? ` · ${sel.holdoutSemanas} sem.` : ''}</span>}
                    {sel.holdin && <span className="tag whitespace-nowrap border-gold/70 text-gold" title="Vai ao CT e joga, mas não treina até ter contrato novo">HOLD-IN{sel.holdoutSemanas ? ` · ${sel.holdoutSemanas} sem.` : ''}</span>}
                  </div>
                  <div className="mt-1 font-mono text-[12px] text-dim">
                    {sel.idade} anos · OVR <Ovr v={sel.ovr} /> · moral {sel.moral} · {sel.jogosCarreira} jogos na carreira <TagPersonalidade p={sel} />
                  </div>
                </div>
                <div className="ml-auto text-right">
                  <div className="font-disp text-[13px] font-semibold text-faint">O agente quer</div>
                  <div className="font-disp text-[26px] font-extrabold leading-none text-goldhi">
                    {exp.anos} anos · {fmtM(exp.aav)}/ano
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-dim">{STRUCT_LABEL[exp.structure]} · total ~{fmtM(exp.total)}</div>
                  {(() => { const b = bonusPremio(sel); return b ? <div className="mt-0.5 text-[11.5px] text-goldhi" title="Prêmios da última temporada ou da anterior valorizam o jogador no mercado">🏆 {b.motivo}: pedido +{Math.round((b.mult - 1) * 100)}%</div> : null; })()}
                </div>
              </div>
            </div>

            <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
              <Panel title="Sua oferta">
                <div className="mb-5">
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <span className="font-disp text-[15px] font-semibold text-dim">Duração</span>
                    <span className={`font-disp text-[24px] font-extrabold leading-none ${years === exp.anos ? 'text-grass' : 'text-ink'}`}>
                      {years} ano{years > 1 ? 's' : ''}
                    </span>
                  </div>
                  <input type="range" min={1} max={5} step={1} aria-label="Anos de contrato" value={years} onChange={e => setYears(+e.target.value)} className="w-full" />
                  <div className="mt-0.5 flex justify-between font-mono text-[11.5px] text-faint">
                    <span>1</span><span>2</span><span>3</span><span>4</span><span>5</span>
                  </div>
                </div>

                <div className="mb-5">
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <span className="font-disp text-[15px] font-semibold text-dim">Salário-base</span>
                    <span className={`font-disp text-[24px] font-extrabold leading-none ${base >= exp.aav ? 'text-grass' : base >= exp.aav * 0.9 ? 'text-goldhi' : 'text-blood'}`}>
                      {fmtM(base)}/ano
                    </span>
                  </div>
                  <input type="range" min={0.75} max={Math.max(1, maxBase)} step={0.05} aria-label="Salário base por ano" value={Math.min(base, maxBase)} onChange={e => setBase(+e.target.value)} className="w-full" />
                  <div className="mt-0.5 flex justify-between font-mono text-[11.5px] text-faint">
                    <span>{fmtM(0.75)}</span>
                    <span className="text-gold">pedido: {fmtM(exp.aav)}</span>
                    <span>{fmtM(Math.max(1, maxBase))}</span>
                  </div>
                </div>

                <div className="mb-5">
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <span className="font-disp text-[15px] font-semibold text-dim">Bônus de assinatura</span>
                    <span className="font-disp text-[24px] font-extrabold leading-none text-ink">{fmtM(bonus)}</span>
                  </div>
                  <input type="range" min={0} max={Math.max(1, Math.round(exp.aav * years))} step={0.5} aria-label="Bônus de assinatura" value={bonus} onChange={e => setBonus(+e.target.value)} className="w-full" />
                  <div className="mt-0.5 font-mono text-[11.5px] text-faint">amortizado igualmente nos {years} ano(s) — ajuda a convencer sem elevar tanto o cap hit do ano 1</div>
                </div>
                <IncentivoEditor p={sel} base={base} valor={incentivo} onChange={setIncentivo} />
                <SaidaEditor offer={offer} onChange={setSaidaApos} />

                <div>
                  <div className="mb-2 font-disp text-[15px] font-semibold text-dim">Estrutura de pagamento</div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {STRUCTS.map(st2 => {
                      const on = structure === st2;
                      const pref = exp.structure === st2;
                      return (
                        <button key={st2} onClick={() => setStructure(st2)}
                          className={`border px-2.5 py-2.5 text-left transition-all ${on ? 'border-gold bg-raise' : 'border-line hover:border-line/70 hover:bg-raise/40'}`}
                          style={on ? { boxShadow: '3px 3px 0 rgb(var(--ink-rgb) / 0.14)' } : undefined}>
                          <span className={`block font-disp text-[14px] font-bold leading-none ${on ? 'text-goldhi' : 'text-ink'}`}>
                            {STRUCT_LABEL[st2]}{pref && <span className="ml-1 text-grass">✓</span>}
                          </span>
                          <span className="mt-1.5 flex h-[14px] items-end gap-[2px]">
                            {STRUCT_BARS[st2].slice(0, Math.max(2, years)).map((w, i) => (
                              <span key={i} className="flex-1" style={{ height: `${Math.max(18, w * 2.4)}%`, background: on ? 'var(--color-gold)' : 'var(--color-faint)' }} />
                            ))}
                          </span>
                          <span className="mt-1.5 block font-mono text-[11px] leading-snug text-faint">{STRUCT_DESC[st2]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Panel>

              <div className="space-y-5">
                <Panel title="Resumo da oferta">
                  <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1">
                    <span className="row-span-2 font-disp text-[46px] font-extrabold leading-none tabular-nums" style={{ color: probColor(repetida ? 0 : hap.total) }}>{repetida ? 0 : hap.total}%</span>
                    <span className={`font-disp text-[15px] font-bold ${repetida ? 'text-blood' : verdict.tone === 'good' ? 'text-grass' : verdict.tone === 'mid' ? 'text-gold' : 'text-blood'}`}>{repetida ? 'Já recusada' : verdict.label}</span>
                    <span className="text-[12.5px] text-dim">chance de ele aceitar</span>
                  </div>
                  <div className="rbar my-3" style={{ height: 10 }}>
                    <i style={{ width: `${repetida ? 0 : hap.total}%`, ['--rbar' as string]: probColor(hap.total) }} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[12px]">
                    <div><div className="text-faint">{adiada ? `Cap ${g.settings.temporada + anoInicio}` : 'Cap após assinar'}</div><b style={{ color: passaTeto ? 'var(--color-blood)' : 'var(--color-grass)' }}>{fmtM(capDepois)}</b><span className="text-faint"> / {fmtM(tetoInicio)}</span></div>
                    <div><div className="text-faint">Total</div><b>{fmtM(contrato.total)}</b></div>
                    <div><div className="text-faint">Garantido</div><b className="text-ice">{fmtM(contrato.guaranteed)}</b></div>
                  </div>
                  {estoura && <div className="mt-2 border border-blood/50 bg-[rgba(210,31,60,0.1)] px-2.5 py-1.5 font-mono text-[11px] text-blood">⚠ Estoura o teto em {fmtM(Math.round((capDepois - g.settings.cap) * 10) / 10)}: a oferta será bloqueada.</div>}
                  <details className="mt-3 border-t border-line2 pt-2">
                    <summary className="cursor-pointer text-[12.5px] text-dim">Por que {hap.total}%</summary>
                    <div className="mt-2">

                  {(renovMkt ? [
                    { k: 'Salário', v: renovMkt.partes.salario, w: '40%' },
                    { k: 'Duração', v: renovMkt.partes.duracao, w: '20%' },
                    { k: 'Situação', v: renovMkt.partes.situacao, w: '25%' },
                    { k: 'Moral', v: renovMkt.partes.moral, w: '15%' },
                  ] : [
                    { k: 'Salário', v: hap.salary, w: '40%' },
                    { k: 'Duração', v: hap.years, w: '20%' },
                    { k: 'Estrutura', v: hap.structure, w: '20%' },
                    { k: 'Situação', v: hap.situation, w: '20%' },
                  ]).map(f => (
                    <div key={f.k} className="mb-2">
                      <div className="mb-0.5 flex justify-between font-mono text-[11px] text-dim">
                        <span>{f.k} <span className="text-faint">({f.w})</span></span>
                        <b style={{ color: probColor(f.v) }}>{f.v}</b>
                      </div>
                      <div className="bar" style={{ height: 6 }}><i style={{ width: `${f.v}%`, background: probColor(f.v) }} /></div>
                    </div>
                  ))}
                  <div className="mt-3 flex items-center justify-between border-t border-line2 pt-2.5 font-mono text-[11px]">
                    <span className="text-grass">♥ Bônus de lealdade</span>
                    <b className="text-grass">+{lealdadeDe(sel)}</b>
                  </div>
                  {vontade !== 0 && <div className="flex justify-between font-mono text-[11px]"><span className="text-dim">Dificuldade {DIFICULDADES[dificuldadeDe(g)].label}</span><b className={vontade > 0 ? 'text-grass' : 'text-blood'}>{vontade > 0 ? '+' : ''}{vontade}</b></div>}
                  {palavra !== 0 && <div className="flex justify-between font-mono text-[11px]" title="Promessas que você cumpriu ou quebrou nos últimos anos"><span className="text-dim">Sua palavra</span><b className={palavra > 0 ? 'text-grass' : 'text-blood'}>{palavra > 0 ? '+' : ''}{palavra}</b></div>}
                  {ajusteSalario(sel, renovMkt ? renovMkt.partes.salario : hap.salary) !== 0 && <div className="flex justify-between font-mono text-[11px]" title={PERSONALIDADE_INFO.mercenario.desc}><span className="text-dim">Mercenário: peso do salário</span><b>{ajusteSalario(sel, renovMkt ? renovMkt.partes.salario : hap.salary)}</b></div>}
                  {(sel.atrito ?? 0) >= 4 && <div className="flex justify-between font-mono text-[11px]" title="Multas de holdout azedam a relação com o agente"><span className="text-blood">Atrito com o agente</span><b className="text-blood">−{Math.round((sel.atrito ?? 0) / 4)}</b></div>}
                  {renovMkt && renovMkt.partes.reputacao ? <div className="flex justify-between font-mono text-[11px]"><span className="text-dim">Reputação do clube</span><b className={renovMkt.partes.reputacao > 0 ? 'text-grass' : 'text-blood'}>{renovMkt.partes.reputacao > 0 ? '+' : ''}{renovMkt.partes.reputacao}</b></div> : null}
                  <p className="mt-2 font-mono text-[11.5px] leading-relaxed text-faint">
                    A resposta é firme: repetir a mesma oferta não muda nada. Só uma proposta melhor reabre a conversa.
                  </p>
                    </div>
                  </details>
                  <details className="border-t border-line2 pt-2" open={passaTeto}>
                    <summary className="cursor-pointer text-[12.5px] text-dim">Impacto no cap, ano a ano</summary>
                  <div className="pt-2">
                    <div className="flex flex-wrap gap-1.5">
                      {contrato.capHits.map((h, i) => (
                        <span key={i} className={`tag ${i === 0 ? 'border-gold/70 text-goldhi' : 'border-line text-dim'}`}>
                          {adiada ? g.settings.temporada + anoInicio + i : `Ano ${i + 1}`}: {fmtM(h)}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2.5 space-y-1 font-mono text-[11.5px]">
                      <div className="flex justify-between text-dim" title="Soma de todos os anos (bônus incluído)"><span>Valor total do contrato</span><span className="text-ink">{fmtM(contrato.total)}</span></div>
                      <div className="flex justify-between text-dim" title="Bônus de assinatura + base do ano 1 protegido — o clube paga mesmo se dispensar"><span>Dinheiro garantido</span><span className="text-ice">{fmtM(contrato.guaranteed)}</span></div>
                      <div className="my-1 border-t border-line2" />
                      {adiada && <div className="text-ice">Extensão: o contrato atual segue até o fim; a oferta vale a partir de {g.settings.temporada + anoInicio}.</div>}
                      <div className="flex justify-between text-dim"><span>{adiada ? `Já comprometido em ${g.settings.temporada + anoInicio}` : 'Cap usado (sem ele)'}</span><span>{fmtM(usadoSemEle)}</span></div>
                      <div className="flex justify-between text-dim"><span>+ ano 1 da oferta</span><span className="text-goldhi">{fmtM(novoHit)}</span></div>
                      <div className="flex justify-between font-bold" style={{ color: passaTeto ? 'var(--color-blood)' : 'var(--color-grass)' }}>
                        <span>{adiada ? `Cap ${g.settings.temporada + anoInicio} (projeção)` : 'Cap após assinar'}</span><span>{fmtM(capDepois)} / {fmtM(tetoInicio)}</span>
                      </div>
                    </div>
                    {adiada && passaTeto && (
                      <div className="mt-2 border border-gold/50 px-2.5 py-1.5 font-mono text-[11px] text-goldhi">
                        Passa a projeção de {g.settings.temporada + anoInicio} em {fmtM(Math.round((capDepois - tetoInicio) * 10) / 10)}: dá para assinar, mas será preciso abrir espaço até lá.
                      </div>
                    )}
                    {sel.contract && sel.contract.capHits.length >= 2 && (
                      <div className="mt-3 border-t border-line2 pt-2 font-mono text-[11px]">
                        {sel.contract.restructured
                          ? <span className="text-faint">Contrato já reestruturado nesta vigência.</span>
                          : <span className="text-ice">Reestruturação disponível: libera {fmtM(restructureSaving)} de cap agora e aumenta os anos futuros.</span>}
                      </div>
                    )}
                  </div>
                  </details>
                </Panel>
                <ComparaContratos p={sel} base={base} />
                {conversas.length > 0 && <Panel title="Histórico de propostas"><div className="mb-2 flex gap-1.5">{([['ele', sel.nome], ['todos', 'Todos']] as const).map(([k, l]) => <button key={k} className={`btn btn-sm max-w-[60%] truncate ${quemHist === k ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={quemHist === k} onClick={() => setQuemHist(k)}>{l}</button>)}</div>{doHist.length ? <div className="max-h-[320px] overflow-y-auto"><ListaNegociacoes itens={doHist.slice(0, 40)} nomes={quemHist === 'todos'} /></div> : <p className="text-[12.5px] text-dim">Você ainda não fez proposta a {sel.nome}.</p>}</Panel>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button className="btn btn-gold btn-pulse text-[17px]"
                disabled={estoura || repetida}
                onClick={() => dispatch(renovando ? { type: 'SIGN_OFFER', playerId: sel.id, offer } : { type: 'NEGOTIATE', playerId: sel.id, offer })}>
                Apresentar oferta de {years} ano{years > 1 ? 's' : ''} · {fmtM(base)}/ano »
              </button>
              {repetida && <AvisoRepetida g={g} playerId={sel.id} msg={msgRepetida(sel.nome)} className="order-first basis-full text-[13px] text-blood" />}
              {((sel.contrato === 1 && !sel.tag) || renovando) && <TagBotao p={sel} pendente={renovando} />}
              {canRestructure && (
                <button className="btn btn-ghost border-ice/60 text-ice"
                  onClick={() => dispatch({ type: 'RESTRUCTURE', playerId: sel.id })}>
                  Reestruturar contrato · liberar {fmtM(restructureSaving)}
                </button>
              )}
              {sel && sel.contract && !sel.contract.restructured && sel.contract.capHits.length < 5 && (
                <button className="btn btn-ghost border-blood/50 text-blood" title="Dilui o bônus em mais 2 anos fictícios: libera mais agora, mas o que sobrar vira dead cap quando o contrato acabar"
                  onClick={() => dispatch({ type: 'RESTRUCTURE', playerId: sel.id, voidYears: 2 })}>
                  Com 2 void years · liberar {fmtM(restructureSavingVY(sel, 2))}
                </button>
              )}
              <button className="btn btn-ghost" onClick={() => dispatch({ type: 'SCREEN', screen: 'elenco' })}>Ver elenco</button>
            </div>
          </div>
        ) : (
          <Panel title="Mesa de negociação">
            <p className="font-mono text-[13px] text-dim">Selecione um jogador na lista para abrir a negociação.</p>
          </Panel>
        )}
      </div>
    </div>
  );
}

/** Top-5 salários da liga na posição e onde a oferta atual entraria. */
function ComparaContratos({ p, base }: { p: Jogador; base: number }) {
  const { st } = useGame();
  const g = st.game!;
  const todos = g.players.filter(x => x.pos === p.pos && x.teamId && x.id !== p.id && x.salario > 0).sort((a, b) => b.salario - a.salario);
  const top = todos.slice(0, 5);
  const rank = todos.filter(x => x.salario > base).length + 1;
  const max = Math.max(base, top[0]?.salario ?? 1);
  const linha = (nome: string, sigla: string, ovr: number, sal: number, voce = false) => (
    <div key={nome + sigla} className={`grid grid-cols-[2.2rem_1fr_2.4rem_4.2rem] items-center gap-2 px-3.5 py-1 text-[12px] ${voce ? 'bg-[rgba(212,167,44,0.1)] font-bold text-goldhi' : ''}`}>
      <span className="font-mono text-faint">{sigla}</span>
      <span className="relative truncate">
        <span className="absolute inset-y-0 left-0 -z-0 opacity-25" style={{ width: `${(sal / max) * 100}%`, background: voce ? 'var(--color-gold)' : 'var(--color-line)' }} />
        <span className="relative">{nome}</span>
      </span>
      <span className="num font-mono text-dim">{ovr}</span>
      <span className="num font-mono">{fmtM(sal)}</span>
    </div>
  );
  return (
    <Panel title={`Comparar contratos · ${p.pos}`} pad={false}
      right={<span className="text-[11.5px] text-faint">sua oferta seria a {rank}ª maior da posição</span>}>
      <div className="py-1.5">
        {top.map(x => linha(x.nome, teamById(g, x.teamId!).sigla, x.ovr, x.salario))}
        {linha(`${p.nome} (oferta)`, 'VOCÊ', p.ovr, base, true)}
      </div>
    </Panel>
  );
}

function PactoBotao({ p }: { p: Jogador }) {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const v = valorPacto(g, p);
  const fim = g.settings.temporada + p.contrato - (g.settings.fase === 'OFF' ? 0 : 1);
  return (
    <button className="btn btn-sm btn-ghost border-ice/60 text-ice" title={`Bônus de ${fmtM(v)} no cap desta temporada: ${p.nome} encerra qualquer impasse e não entra em outro até ${fim}. A renovação fica para o fim do contrato.`}
      onClick={() => dispatch({ type: 'PACTO', playerId: p.id })}>Pacto · {fmtM(v)}</button>
  );
}
