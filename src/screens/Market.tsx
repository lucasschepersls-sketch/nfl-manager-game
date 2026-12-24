import { TeamCrest } from '../components/ui';
import type { GameState } from '../game/types';
import { boaVontade } from '../game/dificuldade';
import { sobrenome } from '../game/nome';
import { useEffect, useMemo, useRef, useState } from 'react';
import { nomeBate, usePersistentState } from '../state/persist';
import { useGame } from '../state/store';
import { carencias } from '../game/offseason';
import { QuadroPosicoes } from '../components/QuadroPosicoes';
import { AlvosSugeridos, SimuladorCap } from '../components/Alvos';
import type { ItemSim } from '../game/alvos';
import { IncentivoEditor } from '../components/IncentivoEditor';
import { SaidaEditor } from '../components/SaidaEditor';
import { textoIncentivo } from '../game/incentivos';
import { nivelRival } from '../game/rivalidade';
import { textoMemoria } from '../game/gms';
import type { PropostaLeilao } from '../game/fabid';
import { disputa, FA_DIAS, FA_LEILAO_OVR, leilaoAtual, situacao } from '../game/fabid';
import { canSign, capUsed, playersOf, faInSeason, faOpen, pendenteDoUsuario, FA_MAX_ANOS_TEMPORADA, fmtM, notaContratoFA, saldosFA, teamById } from '../game/season';
import { marketValue, playerExpectations, playerHappiness, makeContract, STRUCT_LABEL } from '../game/negotiations';
import { AvisoRepetida, ConversasCom } from '../components/Negociacoes';
import { jaRecusou, msgRepetida } from '../game/aceite';
import { Panel, PosBadge, Ovr, AttrCell, Bar, TimeSigla } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import { ATTR_KEYS, OVR_WEIGHTS } from '../game/data';
import { Legend, LineChart, Radar, SERIES } from '../components/charts';
import type { ContractOffer, ContractStructure, Player } from '../game/types';
import type { Pos } from '../game/types';

const keyAttrs = (pos: Player['pos']) => {
  const map: Record<string, string[]> = {
    QB: ['passe', 'corrida', 'velocidade'], RB: ['corrida', 'recepcao', 'velocidade'],
    WR: ['recepcao', 'velocidade', 'corrida'], TE: ['recepcao', 'bloqueio', 'velocidade'],
    OL: ['bloqueio', 'resistencia', 'corrida'], DL: ['tackle', 'velocidade', 'resistencia'],
    LB: ['tackle', 'velocidade', 'resistencia'], CB: ['recepcao', 'velocidade', 'tackle'],
    S: ['tackle', 'recepcao', 'velocidade'], K: ['chute', 'resistencia', 'velocidade'], P: ['chute', 'resistencia', 'velocidade'],
  };
  return (map[pos] ?? ['passe', 'corrida', 'velocidade']) as (keyof Player['attrs'])[];
};

export function MarketScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const off = g.settings.fase === 'OFF';
  const marketOpen = faOpen(g);
  const emTemporada = faInSeason(g);
  const maxAnos = emTemporada ? FA_MAX_ANOS_TEMPORADA : 5;
  const [ord, setOrd] = usePersistentState<'ovr' | 'idade' | 'salario'>('market.ord', 'ovr');
  const [position, setPosition] = usePersistentState<Pos | 'ALL'>('market.pos', 'ALL');
  const [soCarencias, setSoCarencias] = usePersistentState<boolean>('market.carencias', false);
  const [todos, setTodos] = usePersistentState<boolean>('market.todos', false);
  const [limite, setLimite] = useState(60);
  const [busca, setBusca] = useState('');
  const faltam = useMemo(() => new Set(carencias(g).map(c => c.pos)), [g]);
  const [selId, setSelId] = useState<string | null>(null);
  const [offer, setOffer] = useState<ContractOffer | null>(null);
  const [cmp, setCmp] = useState<string[]>([]);
  const togCmp = (id: string) => setCmp(c => c.includes(id) ? c.filter(x => x !== id) : [...c, id].slice(-3));

  const pool = useMemo(() =>
    g.faPool.filter(p => (position === 'ALL' || p.pos === position)
        && (todos || p.ovr >= 50 || p.origem === g.userTeam)
        && (!soCarencias || faltam.has(p.pos))
        && nomeBate(p.nome, busca))
      .sort((a, b) => ord === 'ovr' ? b.ovr - a.ovr : ord === 'idade' ? a.idade - b.idade : a.salario - b.salario),
    [g.faPool, ord, position, todos, soCarencias, faltam, g.userTeam, busca]);

  const sel = selId ? pool.find(p => p.id === selId) ?? null : null;
  const space = g.settings.cap - capUsed(g, g.userTeam);

  const ofertaPadrao = (p: Player): ContractOffer => {
    const exp = playerExpectations(p, g.settings.inflacao, emTemporada);
    return { years: exp.anos, base: Math.max(1, Math.round(exp.aav)), bonus: emTemporada ? 0 : Math.round(exp.aav * exp.anos * 0.1), structure: 'BALANCED' };
  };
  const openOffer = (p: Player) => {
    setSelId(p.id);
    const atual = leilaoAtual(g)?.propostas.find(x => x.playerId === p.id);
    if (atual) { setOffer({ ...atual.offer }); return; }   // "Melhorar": parte da proposta já enviada
    setOffer(ofertaPadrao(p));
  };
  // lista de "e se": fica só na tela, separada por time e temporada
  const [sim, setSim] = usePersistentState<ItemSim[]>(`market.sim.${g.userTeam}.${g.settings.temporada}`, []);
  const simular = (p: Player, oferta?: ContractOffer) => setSim(l => l.some(i => i.id === p.id) && !oferta ? l.filter(i => i.id !== p.id) : [...l.filter(i => i.id !== p.id), { id: p.id, offer: oferta ?? ofertaPadrao(p) }]);

  const mesa = useRef<HTMLDivElement>(null);
  const irMesa = () => setTimeout(() => mesa.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
  const proporA = (id: string, oferta?: ContractOffer) => {
    const p = g.faPool.find(x => x.id === id);
    if (!p) return;
    setPosition('ALL'); setSoCarencias(false); setBusca(''); if (p.ovr < 50) setTodos(true);
    openOffer(p); if (oferta) setOffer({ ...oferta });
  };
  // veio do cartão do jogador ("Fazer proposta"): limpa os filtros que o esconderiam
  useEffect(() => {
    if (st.foco) proporA(st.foco.playerId);
  }, [st.foco?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const hap = sel && offer ? playerHappiness(sel, offer, g.settings.inflacao, teamById(g, g.userTeam).reputacao, emTemporada) : null, vontade = boaVontade(g);
  if (hap) hap.value = Math.max(0, Math.min(100, hap.value + vontade));
  const repetida = !!sel && !!offer && !pendenteDoUsuario(g, sel) && jaRecusou(g, sel, offer, o => playerHappiness(sel, o, g.settings.inflacao, teamById(g, g.userTeam).reputacao, emTemporada).value + vontade);

  return (
    <div className="space-y-4">
      {emTemporada ? (
        <div className="panel flex flex-wrap items-center justify-between gap-3 border-l-2 border-l-grass px-4 py-3">
          <div>
            <div className="font-disp text-[18px] font-bold text-goldhi">Free agents disponíveis na temporada</div>
            <p className="font-body text-[13px] text-dim">Quem ficou sem time aceita contrato de 1 ou 2 anos e pede bem menos. Elenco cheio? Dispense alguém no Elenco antes de contratar.</p>
          </div>
          <span className="font-mono text-[12px] text-dim">Espaço no cap: <b className="text-goldhi">{fmtM(space)}</b></span>
        </div>
      ) : (
      <div className="panel flex flex-wrap items-center justify-between gap-3 border-l-2 border-l-gold px-4 py-3">
        <div>
          <div className="font-disp text-[18px] font-bold text-goldhi">{marketOpen ? 'Free Agency aberta' : 'Mercado fechado até a Free Agency'}</div>
          <p className="font-body text-[13px] text-dim">{marketOpen ? 'Cubra as carências sem comprometer o cap. Seus RFAs podem ser igualados aqui.' : 'Na fase de renovações, só os seus jogadores com contrato encerrado aceitam ofertas.'}</p>
        </div>
        <div className="flex gap-2"><button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'SCREEN', screen: 'planejamento' })}>Planejamento & Cap</button>
          {!marketOpen && <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'SCREEN', screen: 'offseason' })}>Ir para a fase atual »</button>}</div>
      </div>
      )}
      <LeilaoPainel abrir={id => { const p = g.faPool.find(x => x.id === id); if (p) openOffer(p); }} />
      {g.settings.fase !== 'OFF' && <ProximaClasse />}
      {g.settings.fase === 'OFF' && (g.offPhase ?? 1) <= 2 && <TagsDaIA />}
      <RankingFA />
      <RelatorioFAPorTime />
      {cmp.length > 0 && <Comparador ids={cmp} limpar={() => setCmp([])} remover={togCmp} ofertar={id => { const p = g.faPool.find(x => x.id === id); if (p) openOffer(p); }} space={space} emTemporada={emTemporada} />}
      <QuadroPosicoes g={g} sel={position} onSel={setPosition} />
      {marketOpen && <AlvosSugeridos g={g} sel={position} onOferta={id => { proporA(id); irMesa(); }} simulados={sim} onSimular={p => simular(p)} />}
      {marketOpen && <SimuladorCap g={g} lista={sim} onTirar={id => setSim(l => l.filter(i => i.id !== id))} onLimpar={() => setSim([])} onOferta={i => { proporA(i.id, i.offer); irMesa(); }} />}
      <div ref={mesa} className="grid scroll-mt-20 gap-4 lg:grid-cols-[1fr_340px]">
        <Panel title={<span className="whitespace-nowrap">Agentes livres</span>} pad={false}
          right={
            <div className="flex flex-wrap items-center justify-end gap-2 font-mono text-[11px]">
              <span className="whitespace-nowrap text-faint">{pool.length} de {g.faPool.length} ·</span>
              <input type="search" aria-label="Buscar free agent por nome" className="min-w-[150px] flex-1 border border-line bg-panel px-2 py-1.5 font-mono text-[11px] text-ink placeholder:text-faint focus:border-gold focus:outline-none sm:flex-none" placeholder="Buscar por nome..." value={busca} onChange={e => setBusca(e.target.value)} />
              {(['ovr', 'idade', 'salario'] as const).map(o => (
                <button key={o} className={`btn btn-sm ${ord === o ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setOrd(o)}>
                  {o === 'ovr' ? 'OVR' : o === 'idade' ? 'Idade' : 'Salário'}
                </button>
              ))}
              <button className={`btn btn-sm whitespace-nowrap ${soCarencias ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={soCarencias} title={`Posições abaixo do ideal: ${[...faltam].join(', ') || 'nenhuma'}`} onClick={() => setSoCarencias(v => !v)}>Só carências</button>
              <button className={`btn btn-sm whitespace-nowrap ${todos ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={todos} title="Por padrão, jogadores com OVR abaixo de 50 ficam escondidos" onClick={() => setTodos(v => !v)}>Com OVR &lt; 50</button>
              <select className="sel" aria-label="Filtrar free agents por posição" value={position}
                onChange={e => setPosition(e.target.value as Pos | 'ALL')}>
                <option value="ALL">Todas posições</option>
                {(['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'] as Pos[]).map(pos => <option key={pos} value={pos}>{pos}</option>)}
              </select>
            </div>
          }>
          <div className="max-h-[600px] overflow-y-auto">
            <table className="tbl">
              <thead><tr><th title="Comparar (até 3)">⚖</th><th>POS</th><th>Jogador</th><th className="num">Idade</th><th className="num">OVR</th><th className="num">Atributos</th><th className="num">Valor mercado</th><th /></tr></thead>
              <tbody>
                {pool.slice(0, limite).map(p => {
                  const leilao = leilaoAtual(g);
                  const chk = canSign(g, p);
                  const keys = keyAttrs(p.pos);
                  return (
                    <tr key={p.id} className={cmp.includes(p.id) ? 'bg-[rgba(200,160,40,0.07)]' : undefined}>
                      <td><input type="checkbox" aria-label={`Comparar ${p.nome}`} checked={cmp.includes(p.id)} onChange={() => togCmp(p.id)} /></td>
                      <td><PosBadge pos={p.pos} /></td>
                      <td><PlayerLink p={p} face /></td>
                      <td className="num">{p.idade}</td>
                      <td className="num"><Ovr v={p.ovr} /></td>
                      <td className="num">
                        {keys.map((k, i) => <span key={k}>{i > 0 && <span className="text-faint"> </span>}<AttrCell v={p.attrs[k]} /></span>)}
                      </td>
                      <td className="num text-goldhi">{fmtM(emTemporada ? playerExpectations(p, g.settings.inflacao, true).aav : marketValue(p.ovr, p.idade, g.settings.inflacao, p.pos))}</td>
                      <td>
                        {p.waiver ? (
                          <button className={`btn btn-sm ${(g.waiverPedidos ?? []).includes(p.id) ? 'btn-gold' : ''}`} disabled={p.waiver.de === g.userTeam}
                            title={`Em waivers (dispensado pelo ${teamById(g, p.waiver.de).sigla}). Quem leva assume o contrato; pior campanha tem prioridade.`}
                            onClick={() => dispatch({ type: 'WAIVER_PEDIR', playerId: p.id })}>{(g.waiverPedidos ?? []).includes(p.id) ? 'Pedido ✓' : 'Waiver'}</button>
                        ) : (
                        (() => {
                          const prop = leilao?.propostas.find(x => x.playerId === p.id);
                          if (prop) { const st = situacao(g, prop); return (
                            <button className={`btn btn-sm ${st.lidera ? 'btn-gold' : ''}`} title={`Em leilão · ${st.lidera ? 'você lidera' : `atrás do ${st.melhorRival ? teamById(g, st.melhorRival.teamId).sigla : 'rival'}`} · decide no dia ${prop.decideDia}`}
                              onClick={() => openOffer(p)}>{st.lidera ? 'Liderando' : 'Melhorar'}</button>); }
                          return (
                        <button className="btn btn-sm btn-gold" disabled={!marketOpen && !pendenteDoUsuario(g, p)} title={!marketOpen && !pendenteDoUsuario(g, p) ? 'A Free Agency abre na fase 2' : chk.ok ? 'Fazer oferta' : chk.motivo}
                          onClick={() => openOffer(p)}>Ofertar</button>); })()
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!pool.length && <tr><td colSpan={8} className="py-6 text-center text-faint">Mercado vazio.</td></tr>}
              </tbody>
            </table>
            {pool.length > limite && <button className="btn btn-sm btn-ghost m-2" onClick={() => setLimite(l => l + 60)}>Mostrar mais {Math.min(60, pool.length - limite)} de {pool.length - limite}</button>}
          </div>
        </Panel>

        {/* montador de oferta */}
        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          {sel && offer && hap ? (
            <Panel title={`Oferta — ${sel.nome}`}>
              <div className="mb-3 flex items-center gap-3">
                <PosBadge pos={sel.pos} />
                <div>
                  <div className="font-disp text-[17px] font-bold ">{sel.nome}</div>
                  <div className="font-mono text-[11px] text-faint">OVR {sel.ovr} · {sel.idade} anos · pede ~{fmtM(playerExpectations(sel, g.settings.inflacao, emTemporada).aav)}/ano</div>
                </div>
              </div>

              <label className="block">
                <div className="mb-1 flex justify-between font-mono text-[11.5px] text-dim"><span>Duração</span><b className="text-ink">{offer.years} ano{offer.years > 1 ? 's' : ''}</b></div>
                <input type="range" min={1} max={maxAnos} aria-label="Anos de contrato" value={Math.min(offer.years, maxAnos)} className="w-full"
                  onChange={e => setOffer({ ...offer, years: +e.target.value })} />
              </label>
              <label className="mt-3 block">
                <div className="mb-1 flex justify-between font-mono text-[11.5px] text-dim"><span>Salário/ano</span><b className="text-goldhi">{fmtM(offer.base)}</b></div>
                <input type="range" min={1} max={60} aria-label="Salário base por ano" value={offer.base} className="w-full"
                  onChange={e => setOffer({ ...offer, base: +e.target.value })} />
              </label>
              <label className="mt-3 block">
                <div className="mb-1 flex justify-between font-mono text-[11.5px] text-dim"><span>Bônus assinatura</span><b className="text-ink">{fmtM(offer.bonus)}</b></div>
                <input type="range" min={0} max={30} aria-label="Bônus de assinatura" value={offer.bonus} className="w-full"
                  onChange={e => setOffer({ ...offer, bonus: +e.target.value })} />
              </label>
              <IncentivoEditor p={sel} base={offer.base} valor={offer.incentivo} onChange={inc => setOffer({ ...offer, incentivo: inc })} />
              <SaidaEditor offer={offer} onChange={n => setOffer({ ...offer, saidaApos: n })} />
              <div className="mt-3">
                <div className="mb-1 font-mono text-[11.5px] text-dim">Estrutura</div>
                <div className="flex gap-1.5">
                  {(['FRONT', 'BALANCED', 'BACK'] as ContractStructure[]).map(s2 => (
                    <button key={s2} className={`btn btn-sm flex-1 ${offer.structure === s2 ? 'btn-gold' : 'btn-ghost'}`}
                      onClick={() => setOffer({ ...offer, structure: s2 })}>{STRUCT_LABEL[s2]}</button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-1 flex justify-between font-mono text-[11.5px] text-dim">
                  <span>Probabilidade de aceite</span><b className="text-ink">{repetida ? 'já recusada' : `${hap.value}%`}</b>
                </div>
                <Bar pct={repetida ? 0 : hap.value} color={hap.value >= 70 ? 'var(--color-grass)' : hap.value >= 40 ? 'var(--color-gold)' : 'var(--color-blood)'} />
                <div className="mt-1 font-mono text-[11px] text-faint">
                  Salário {hap.partes.salario} · Duração {hap.partes.duracao} · Situação {hap.partes.situacao} · Moral {hap.partes.moral} · Reputação {hap.partes.reputacao! > 0 ? '+' : ''}{hap.partes.reputacao}
                </div>
              </div>

              {marketOpen && <button className="btn btn-sm btn-ghost mt-3 w-full" onClick={() => simular(sel, offer)}>{sim.some(i => i.id === sel.id) ? 'Atualizar na simulação do cap' : 'Pôr na simulação do cap'}</button>}
              <div className="mt-3 border-t border-line2 pt-2 font-mono text-[11.5px] text-dim">
                <div className="flex justify-between"><span>Cap hit ano 1</span><b className="text-ink">{fmtM(offer.base + offer.bonus / Math.max(1, offer.years))}</b></div>
                <div className="flex justify-between"><span>Espaço após assinar</span>
                  <b style={{ color: space - (offer.base + offer.bonus / Math.max(1, offer.years)) < 0 ? 'var(--color-blood)' : 'var(--color-grass)' }}>
                    {fmtM(space - (offer.base + offer.bonus / Math.max(1, offer.years)))}
                  </b>
                </div>
              </div>

              {g.offPhase === 2 && off && sel.ovr >= FA_LEILAO_OVR && !sel.rfa && (
                (() => {
                  const prop = leilaoAtual(g)?.propostas.find(x => x.playerId === sel.id);
                  if (!prop) return <div className="mt-3 border border-gold/50 px-2 py-1.5 text-[12px] text-dim">Leilão: outros times também vão oferecer. A sua proposta entra na disputa e ele decide em até {FA_DIAS} dias.</div>;
                  const antes = situacao(g, prop);
                  const agora = situacao(g, { ...prop, offer });
                  const r = agora.melhorRival;
                  const pct = (v: number) => Math.min(100, Math.round(v / 1.4 * 100));   // nota máxima teórica ≈ 1,4
                  return (
                    <div className="mt-3 border border-gold/50 px-2.5 py-2 text-[12px]">
                      <div className="mb-1 font-semibold text-ink">Sua oferta × melhor rival</div>
                      <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-0.5 text-dim">
                        <span /><span className="text-faint">oferta</span><span className="text-faint">nota</span>
                        <span>Você</span><span className="num text-ink">{fmtM(offer.base)} × {offer.years}{offer.incentivo?.valor ? ` + ${fmtM(offer.incentivo.valor)}` : ''}</span><b className={`num ${agora.lidera ? 'text-grass' : 'text-blood'}`}>{pct(agora.minha)}</b>
                        {r && <><TimeSigla t={teamById(g, r.teamId)} /><span className="num text-ink">{fmtM(r.base)} × {r.years}{r.inc?.valor ? ` + ${fmtM(r.inc.valor)}` : ''}</span><b className="num text-ink">{pct(agora.notaRival)}</b></>}
                      </div>
                      <div className={`mt-1 ${agora.lidera ? 'text-grass' : 'text-blood'}`}>
                        {agora.lidera ? (antes.lidera ? 'Você continua na frente.' : 'Com esta oferta você passa a liderar.') : 'Ainda atrás: suba salário, anos ou incentivo.'} Decide no dia {prop.decideDia}.
                      </div>
                      <div className="mt-0.5 text-[11px] text-faint">A nota pesa salário (60%), duração (20%) e a força e reputação do time (20%).</div>
                    </div>
                  );
                })()
              )}
              {!canSign(g, sel).ok && <div className="mt-3 border border-blood/50 px-2 py-1.5 font-mono text-[11.5px] text-blood">{canSign(g, sel).motivo} {canSign(g, sel).motivo.includes('53') ? 'Dispense alguém no Elenco antes de assinar.' : ''}</div>}
              {repetida && <AvisoRepetida g={g} playerId={sel.id} msg={msgRepetida(sel.nome)} className="mt-3 text-[12.5px] text-blood" />}
              <ConversasCom g={g} playerId={sel.id} />
              <button className="btn btn-gold mt-4 w-full"
                disabled={repetida || (!marketOpen && !pendenteDoUsuario(g, sel)) || !canSign(g, sel).ok}
                onClick={() => { dispatch({ type: 'SIGN_OFFER', playerId: sel.id, offer }); setSelId(null); setOffer(null); }}>
                Apresentar oferta »
              </button>
              <button className="btn btn-ghost mt-2 w-full" onClick={() => { setSelId(null); setOffer(null); }}>Cancelar</button>
            </Panel>
          ) : (
            <Panel title="Como contratar">
              <p className="font-mono text-[12.5px] leading-relaxed text-dim">
                Clique em <b className="text-gold">Ofertar</b> num agente livre para montar uma proposta.
                A probabilidade de aceite considera salário pedido, duração, momento e moral.
                Contratos usam estruturas <b className="text-ink">frontloaded / balanceada / backloaded</b> com bônus amortizado.
              </p>
              <p className="mt-2 font-mono text-[11.5px] text-faint">Espaço no cap: <b className="text-goldhi">{fmtM(space)}</b></p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

/** Lado a lado: até 3 free agents com custo no cap e impacto no elenco. */
/** Radar dos atributos que mais pesam no OVR da posição: os comparados contra o seu titular. */
function RadarComparacao({ ps, elenco }: { ps: Player[]; elenco: Player[] }) {
  const pos = ps[0].pos;
  const eixos = OVR_WEIGHTS[pos].map(([k]) => k);
  for (const k of ['velocidade', 'resistencia', 'corrida'] as const) if (eixos.length < 5 && !eixos.includes(k)) eixos.push(k);
  const tit = elenco.filter(x => x.pos === pos).sort((a, b) => b.ovr - a.ovr)[0];
  const mesmos = ps.filter(p => p.pos === pos);
  const series: { name: string; color: string; values: number[]; dash?: boolean }[] = [
    ...mesmos.map((p, i) => ({ name: p.nome, color: SERIES[i], values: eixos.map(k => p.attrs[k]) })),
    ...(tit ? [{ name: `${tit.nome} (seu titular)`, color: 'rgb(var(--ink-rgb) / .6)', values: eixos.map(k => tit.attrs[k]), dash: true }] : []),
  ];
  const rot = (k: string) => ATTR_KEYS.find(a => a.k === k)?.s ?? k;
  return (
    <div className="flex flex-wrap items-center gap-4 border-b border-line2 px-4 py-3">
      <Radar axes={eixos.map(rot)} series={series} min={30} max={99} size={230} />
      <div className="min-w-[180px] flex-1 space-y-2">
        <Legend items={series.map(s => ({ name: s.name, color: s.color, kind: s.dash ? 'dash' as const : 'line' as const }))} />
        <p className="text-[12px] text-faint">Eixos: os atributos que mais pesam no OVR de {pos}.{mesmos.length < ps.length ? ' O radar mostra só jogadores da mesma posição do primeiro.' : ''}</p>
      </div>
    </div>
  );
}

function Comparador({ ids, limpar, remover, ofertar, space, emTemporada }: { ids: string[]; limpar: () => void; remover: (id: string) => void; ofertar: (id: string) => void; space: number; emTemporada: boolean }) {
  const { st } = useGame();
  const g = st.game!;
  const ps = ids.map(id => g.faPool.find(p => p.id === id)).filter((p): p is Player => !!p);
  const elenco = playersOf(g, g.userTeam);
  if (!ps.length) return null;
  const keys = keyAttrs(ps[0].pos);
  const linhas: [string, (p: Player) => number, (p: Player) => string, boolean][] = [
    ['OVR', p => p.ovr, p => String(p.ovr), true],
    ['Potencial', p => p.pot, p => String(p.pot), true],
    ['Idade', p => -p.idade, p => String(p.idade), true],
    ['Pede/ano', p => -playerExpectations(p, g.settings.inflacao, emTemporada).aav, p => fmtM(playerExpectations(p, g.settings.inflacao, emTemporada).aav), true],
    ['Anos', p => 0, p => String(playerExpectations(p, g.settings.inflacao, emTemporada).anos), false],
    ['Cap depois', p => space - playerExpectations(p, g.settings.inflacao, emTemporada).aav, p => fmtM(space - playerExpectations(p, g.settings.inflacao, emTemporada).aav), true],
    ['Vs. seu titular', p => p.ovr - Math.max(0, ...elenco.filter(x => x.pos === p.pos).map(x => x.ovr)), p => { const d = p.ovr - Math.max(0, ...elenco.filter(x => x.pos === p.pos).map(x => x.ovr)); return d > 0 ? `+${d}` : String(d); }, true],
    ...keys.map(k => [k[0].toUpperCase() + k.slice(1), (p: Player) => p.attrs[k], (p: Player) => String(p.attrs[k]), true] as [string, (p: Player) => number, (p: Player) => string, boolean]),
  ];
  return (
    <Panel title="Comparar" right={<button className="btn btn-sm btn-ghost" onClick={limpar}>Limpar</button>} pad={false}>
      <RadarComparacao ps={ps} elenco={elenco} />
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th />{ps.map(p => <th key={p.id} className="num"><div className="flex items-center justify-end gap-1"><PosBadge pos={p.pos} /><span className="max-w-[140px] truncate text-[12px] normal-case">{p.nome}</span><button className="text-faint hover:text-blood" aria-label={`Tirar ${p.nome}`} onClick={() => remover(p.id)}>✕</button></div></th>)}</tr></thead>
          <tbody>
            {linhas.map(([rot, val, fmt, cmpOk]) => {
              const melhor = Math.max(...ps.map(val));
              return (
                <tr key={rot}>
                  <td className="text-dim">{rot}</td>
                  {ps.map(p => <td key={p.id} className={`num font-mono text-[12px] ${cmpOk && ps.length > 1 && val(p) === melhor ? 'font-bold text-grass' : ''}`}>{fmt(p)}</td>)}
                </tr>
              );
            })}
            <tr><td />{ps.map(p => <td key={p.id} className="num"><button className="btn btn-sm btn-gold" onClick={() => ofertar(p.id)}>Ofertar</button></td>)}</tr>
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

const space = (g: GameState) => g.settings.cap - capUsed(g, g.userTeam) - (leilaoAtual(g)?.propostas ?? []).reduce((a, x) => a + x.offer.base, 0);

/** Limite por ano: enquanto couber, a comissão responde às ofertas dos outros times por você. */
function LimiteLeilao({ g, pr, sugerido }: { g: GameState; pr: PropostaLeilao; sugerido: number }) {
  const { dispatch } = useGame(), [v, setV] = useState(String(Math.ceil(Math.min(sugerido * 1.1, pr.offer.base + Math.max(0, space(g))) * 2) / 2).replace('.', ',')), n = Number(v.replace(',', '.'));
  if (pr.max != null) return <p className="mt-2 text-[12.5px] text-dim" data-limite>A comissão cobre sozinha até <b className="text-ink">{fmtM(pr.max)} por ano</b>. <button className="text-gold hover:underline" onClick={() => dispatch({ type: 'FA_MAXIMO', playerId: pr.playerId, max: null })}>Tirar o limite</button></p>;
  return (
    <form className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px] text-dim" data-limite onSubmit={e => { e.preventDefault(); if (n > 0) dispatch({ type: 'FA_MAXIMO', playerId: pr.playerId, max: n }); }}>
      <label className="flex items-center gap-1.5">Deixar a comissão cobrir até $<input className="w-16 border border-line bg-panel px-1.5 py-1 text-right tabular-nums text-ink" inputMode="decimal" value={v} onChange={e => setV(e.target.value)} aria-label="Limite por ano, em milhões" />M por ano</label>
      <button className="btn btn-sm btn-ghost" disabled={!(n >= pr.offer.base)}>Definir limite</button>
    </form>
  );
}

function LeilaoPainel({ abrir }: { abrir: (id: string) => void }) {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const L = leilaoAtual(g);
  if (!L) return g.settings.fase === 'OFF' && g.offPhase === 2 ? (
    <p className="panel px-4 py-2.5 text-[13px] text-dim">Free agents com OVR {FA_LEILAO_OVR}+ abrem leilão: sua proposta disputa com outros times e o jogador decide em até {FA_DIAS} dias.</p>
  ) : null;
  return (
    <Panel title={`Leilão da free agency · dia ${Math.min(L.dia, FA_DIAS)} de ${FA_DIAS}`} pad={false}
      right={<button className="btn btn-sm btn-gold" disabled={L.dia > FA_DIAS} onClick={() => dispatch({ type: 'FA_DIA' })}>{L.dia > FA_DIAS ? 'Dias encerrados' : 'Encerrar o dia »'}</button>}>
      {L.propostas.length > 0 && L.dia <= FA_DIAS && <p className="border-b border-line2 px-4 py-2 text-[12.5px] text-dim">Barra maior agrada mais o jogador: pesa o salário, depois os anos e a força do time. A cada dia encerrado, quem está atrás pode subir uns 7%.</p>}
      {L.propostas.length === 0 && <p className="px-4 py-3 text-[13px] text-faint">Nenhuma proposta em aberto. Ofereça contrato a um free agent OVR {FA_LEILAO_OVR}+ para entrar na disputa.</p>}
      {L.propostas.map(pr => {
        const f = g.faPool.find(x => x.id === pr.playerId);
        if (!f) return null;
        const d = disputa(g, pr), top = Math.max(...d.lados.map(x => x.nota)), cabe = d.cobrir ? space(g) - (d.cobrir.base - pr.offer.base) >= 0 : false;
        return (
          <div key={pr.playerId} className="border-b border-line2 px-4 py-3 text-[13px] last:border-b-0" data-leilao={f.id}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <PosBadge pos={f.pos} /><b className="text-ink">{f.nome}</b><span className="text-dim">OVR {f.ovr}</span>
              <span className="text-dim">{pr.decideDia <= L.dia ? 'decide hoje' : pr.decideDia === L.dia + 1 ? 'decide amanhã' : `decide no dia ${pr.decideDia}`}</span>
              <b className={`ml-auto ${d.lidera ? 'text-grass' : 'text-blood'}`}>{d.lidera ? 'Você lidera' : `Você está em ${d.lados.findIndex(x => x.eu) + 1}º`}</b>
            </div>
            <ol className="mt-2 space-y-1" aria-label={`Propostas por ${f.nome}`}>
              {d.lados.map((x, i) => { const tm = teamById(g, x.teamId); return (
                <li key={x.teamId} className="grid grid-cols-[1.2rem_4.2rem_1fr_8.6rem] items-center gap-2">
                  <span className="text-right tabular-nums text-faint">{i + 1}º</span>
                  <span className="inline-flex items-center gap-1.5"><TeamCrest {...tm} size={18} /><b className={x.eu ? 'text-gold' : 'text-ink'} title={nivelRival(g, x.teamId) ? textoMemoria(g, x.teamId) : undefined}>{x.eu ? 'Você' : tm.sigla}{nivelRival(g, x.teamId) >= 2 && <span className="text-blood" aria-label="rival"> !</span>}</b></span>
                  <span className="h-1.5 rounded bg-raise"><span className="block h-full rounded" style={{ width: `${Math.max(6, (x.nota / top - 0.7) / 0.3 * 100)}%`, background: x.eu ? 'var(--color-gold)' : 'var(--color-faint)' }} /></span>
                  <span className="whitespace-nowrap text-right tabular-nums text-dim"><b className="text-ink">{fmtM(x.base)}</b> × {x.years}{x.inc?.valor ? <span title={`Incentivo: ${textoIncentivo(f.pos, x.inc.tipo)}`}> + {fmtM(x.inc.valor)}</span> : null}</span>
                </li>); })}
            </ol>
            <p className="mt-2 text-dim">
              {d.lidera ? d.segundoPrecisa ? <>O {teamById(g, d.segundoPrecisa.teamId).sigla} só passa você com {fmtM(d.segundoPrecisa.base)} por ano.</> : <>Ninguém alcança a sua oferta só com salário.</>
                : d.cobrir ? <>Para liderar: <b className="text-ink">{fmtM(d.cobrir.base)} por ano × {d.cobrir.years}</b>{d.cobrir.base > pr.offer.base ? ` (mais ${fmtM(d.cobrir.base - pr.offer.base)} por ano)` : ''}.{!cabe && <span className="text-blood"> Não cabe no seu teto.</span>}</>
                  : <>Só salário e anos não bastam. Tente um incentivo ou desista deste.</>}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {!d.lidera && d.cobrir && <button className="btn btn-sm btn-gold" disabled={!cabe} onClick={() => dispatch({ type: 'FA_COBRIR', playerId: f.id })}>Cobrir por {fmtM(d.cobrir.base)}</button>}
              <button className="btn btn-sm btn-ghost" onClick={() => abrir(f.id)}>Mudar oferta</button>
              <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'FA_RETIRAR', playerId: f.id })}>Retirar</button>
            </div>
            <LimiteLeilao key={`${f.id}-${pr.max ?? 0}`} g={g} pr={pr} sugerido={d.cobrir?.base ?? pr.offer.base} />
            {(pr.hist?.length ?? 0) > 0 && (
              <details className="w-full text-[12px] text-dim">
                <summary className="cursor-pointer text-faint">Histórico ({pr.hist!.length} lances)</summary>
                <ol className="mt-1 space-y-0.5 pl-1">
                  {pr.hist!.map((h, i) => {
                    const anterior = pr.hist!.slice(0, i).reverse().find(x => x.teamId === h.teamId);
                    const eu = h.teamId === g.userTeam;
                    return (
                      <li key={i} className="flex gap-2">
                        <span className="w-12 shrink-0 text-faint">dia {h.dia}</span>
                        <b className={eu ? 'text-gold' : 'text-ink'}>{eu ? 'Você' : <TimeSigla t={teamById(g, h.teamId)} size={16} />}</b>
                        <span>{anterior ? `sobe para ${fmtM(h.base)}` : `entra com ${fmtM(h.base)}`}/ano × {h.anos}</span>
                      </li>
                    );
                  })}
                </ol>
              </details>
            )}
          </div>
        );
      })}
    </Panel>
  );
}

/** Na temporada: quem deve chegar à próxima free agency e quem já saiu da lista por extensão. */
const COR_NOTA: Record<string, string> = { A: 'text-grass', B: 'text-grass', C: 'text-gold', D: 'text-blood', F: 'text-blood' };

/** As 25 maiores contratações da free agency na liga, com a nota de cada contrato. */
function RankingFA() {
  const { st } = useGame();
  const g = st.game!;
  const [aberto, setAberto] = useState(false);
  const fa = g.faAssinaturas;
  // na offseason mostra a atual; na temporada, a que acabou de passar
  if (!fa || (fa.temporada !== g.settings.temporada && fa.temporada !== g.settings.temporada - 1) || !fa.lista.length) return null;
  const todas = [...fa.lista].sort((a, b) => b.aav * b.anos - a.aav * a.anos).slice(0, 25);
  const minhas = todas.filter(x => x.teamId === g.userTeam);
  const notas = todas.map(x => notaContratoFA(x, g.players.find(p => p.id === x.id)?.idade));
  const lista = todas.slice(0, aberto ? 25 : 8);
  const razao = (xs: typeof fa.lista) => xs.length ? xs.reduce((sum, x) => sum + x.mv / Math.max(0.1, x.aav), 0) / xs.length : 0;
  const meusTodos = fa.lista.filter(x => x.teamId === g.userTeam);
  const cb = meusTodos.length ? { meu: notaContratoFA({ aav: 1, mv: razao(meusTodos), anos: 1 }), liga: notaContratoFA({ aav: 1, mv: razao(fa.lista.filter(x => x.teamId !== g.userTeam)) || 1, anos: 1 }) } : null;
  return (
    <Panel title={`Maiores contratações da free agency ${fa.temporada}`} pad={false}
      right={<span className="text-[12px] text-faint">{fa.lista.length} contratos · {minhas.length} seus no top 25{cb ? <> · seu custo-benefício <b className={COR_NOTA[cb.meu]}>{cb.meu}</b> (liga {cb.liga})</> : null} · nota = valor de mercado ÷ salário</span>}>
      <table className="tbl">
        <thead><tr><th className="num">#</th><th>POS</th><th>Jogador</th><th>De → Para</th><th className="num">OVR</th><th className="num">Contrato</th><th className="num">Mercado</th><th className="num">Nota</th></tr></thead>
        <tbody>{lista.map((x, i) => {
          const p = g.players.find(y => y.id === x.id);
          if (!p) return null;
          const minha = x.teamId === g.userTeam;
          return (
            <tr key={x.id} className={minha ? 'bg-raise' : undefined}>
              <td className="num text-faint">{i + 1}</td><td><PosBadge pos={p.pos} /></td><td><PlayerLink p={p} /></td>
              <td className="whitespace-nowrap text-dim">{x.de ? <TimeSigla t={teamById(g, x.de)} /> : 'livre'} → <b className={minha ? 'text-goldhi' : 'text-ink'}><TimeSigla t={teamById(g, x.teamId)} /></b></td>
              <td className="num"><Ovr v={x.ovr} /></td>
              <td className="num whitespace-nowrap text-goldhi">{fmtM(x.aav)} × {x.anos}</td>
              <td className="num text-dim">{fmtM(x.mv)}</td>
              <td className={`num font-bold ${COR_NOTA[notas[i]]}`}>{notas[i]}</td>
            </tr>
          );
        })}</tbody>
      </table>
      {todas.length > 8 && <button className="btn btn-sm btn-ghost m-2" onClick={() => setAberto(v => !v)}>{aberto ? 'Mostrar menos' : `Ver as ${todas.length}`}</button>}
    </Panel>
  );
}

function RelatorioFAPorTime() {
  const { st } = useGame();
  const g = st.game!;
  const [todos, setTodos] = useState(false);
  const fa = g.faAssinaturas;
  const linhas = useMemo(() => {
    if (!fa || !fa.lista.length) return [];
    const sal = saldosFA(fa.lista, g.teams.map(t => t.id));
    const rs = g.teams.map(t => ({ t, ...sal.get(t.id)! })).sort((a, b) => b.score - a.score);
    // nota por posição relativa na liga
    return rs.map((r, i) => ({ ...r, nota: !r.chegou.length && !r.saiu.length ? '—' : i < 4 ? 'A' : i < 11 ? 'B' : i < 21 ? 'C' : i < 28 ? 'D' : 'F' }));
  }, [fa, g.teams]);
  if (!fa || (fa.temporada !== g.settings.temporada && fa.temporada !== g.settings.temporada - 1) || !linhas.length) return null;
  const meuIdx = linhas.findIndex(r => r.t.id === g.userTeam);
  const visiveis = todos ? linhas : linhas.filter((r, i) => i < 8 || r.t.id === g.userTeam);
  const nomes = (xs: typeof linhas[0]['chegou']) => xs.slice(0, 3).map(x => {
    const p = g.players.find(y => y.id === x.id);
    return p ? `${p.pos} ${sobrenome(p.nome)} (${x.ovr})` : null;
  }).filter(Boolean).join(', ') + (xs.length > 3 ? ` +${xs.length - 3}` : '');
  return (
    <Panel title={`Free agency ${fa.temporada} por time`} pad={false}
      right={<span className="text-[12px] text-faint">você ficou em {meuIdx + 1}º de {linhas.length} · nota pelo saldo de talento e custo-benefício</span>}>
      <table className="tbl">
        <thead><tr><th className="num">#</th><th>Time</th><th>Chegaram</th><th>Saíram</th><th className="num">Saldo</th><th className="num">Nota</th></tr></thead>
        <tbody>{visiveis.map(r => {
          const i = linhas.indexOf(r);
          const meu = r.t.id === g.userTeam;
          return (
            <tr key={r.t.id} className={meu ? 'bg-raise' : undefined}>
              <td className="num text-faint">{i + 1}</td>
              <td className={`whitespace-nowrap font-bold ${meu ? 'text-goldhi' : 'text-ink'}`}><TimeSigla t={r.t} /></td>
              <td className="text-[12px] text-dim">{r.chegou.length ? nomes(r.chegou) : '—'}</td>
              <td className="text-[12px] text-dim">{r.saiu.length ? nomes(r.saiu) : '—'}</td>
              <td className={`num ${r.score >= 0 ? 'text-grass' : 'text-blood'}`}>{r.score >= 0 ? '+' : ''}{Math.round(r.score)}</td>
              <td className={`num font-bold ${COR_NOTA[r.nota] ?? 'text-faint'}`}>{r.nota}</td>
            </tr>
          );
        })}</tbody>
      </table>
      <button className="btn btn-sm btn-ghost m-2" onClick={() => setTodos(v => !v)}>{todos ? 'Mostrar menos' : `Ver os ${linhas.length}`}</button>
      <SaldoFAGrafico atual={{ temporada: fa.temporada, saldos: Object.fromEntries(linhas.map(r => [r.t.id, r.score])) }} />
    </Panel>
  );
}

/** Saldo da FA do usuário ao longo das temporadas, contra a média da divisão e o melhor da liga. */
function SaldoFAGrafico({ atual }: { atual: { temporada: number; saldos: Record<string, number> } }) {
  const { st } = useGame();
  const g = st.game!;
  const hist = [...(g.faHistorico ?? []).filter(h => h.temporada !== atual.temporada), atual].sort((a, b) => a.temporada - b.temporada);
  const meu = teamById(g, g.userTeam);
  const div = g.teams.filter(t => t.conf === meu.conf && t.div === meu.div && t.id !== meu.id).map(t => t.id);
  return (
    <div className="border-t border-line2 px-4 py-3">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] text-faint">Saldo da free agency por temporada</span>
        <Legend items={[{ name: meu.sigla, color: SERIES[0] }, { name: 'Média da divisão', color: SERIES[1] }, { name: 'Melhor da liga', color: 'rgb(var(--ink-rgb) / .45)', kind: 'dash' }]} />
      </div>
      {hist.length < 2
        ? <p className="text-[12.5px] text-faint">O gráfico aparece a partir da 2ª free agency. Nesta: {meu.sigla} {fmtSaldo(atual.saldos[meu.id] ?? 0)}, média da divisão {fmtSaldo(media(div.map(id => atual.saldos[id] ?? 0)))}.</p>
        : <LineChart height={150} x={hist.map(h => h.temporada)} fmt={fmtSaldo} refY={0}
            series={[
              { name: meu.sigla, color: SERIES[0], values: hist.map(h => h.saldos[meu.id] ?? 0) },
              { name: 'Média da divisão', color: SERIES[1], values: hist.map(h => media(div.map(id => h.saldos[id] ?? 0))) },
              { name: 'Melhor da liga', color: 'rgb(var(--ink-rgb) / .45)', dash: true, values: hist.map(h => Math.max(...Object.values(h.saldos))) },
            ]} />}
    </div>
  );
}
const media = (xs: number[]) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0;
const fmtSaldo = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)}`;

function TagsDaIA() {
  const { st } = useGame();
  const g = st.game!;
  const lista = g.tagsIA?.temporada === g.settings.temporada ? g.tagsIA.lista : [];
  if (!lista.length) return null;
  return (
    <Panel title="Fora do mercado pela franchise tag" right={<span className="text-[12px] text-faint">{lista.length} estrela(s) · 1 ano garantido</span>}>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px]">
        {lista.map(e => { const p = g.players.find(x => x.id === e.id); return p ? (
          <li key={e.id} className="flex items-center gap-2"><PosBadge pos={p.pos} /><PlayerLink p={p} /><span className="text-faint">OVR {p.ovr} · <TimeSigla t={teamById(g, e.teamId)} size={16} /> · {fmtM(e.valor)}{p.tagRisco && p.tagRisco !== 'baixo' ? ` · risco de holdout ${p.tagRisco === 'alto' ? 'alto' : 'médio'}` : ''}</span></li>
        ) : null; })}
      </ul>
    </Panel>
  );
}

function ProximaClasse() {
  const { st } = useGame();
  const g = st.game!;
  const [aberto, setAberto] = useState(false);
  const classe = g.players.filter(p => p.teamId && p.teamId !== g.userTeam && p.contrato === 1 && !p.tag).sort((a, b) => b.ovr - a.ovr);
  const ext = g.extensoesIA?.temporada === g.settings.temporada ? g.extensoesIA.lista : [];
  const top = classe.slice(0, aberto ? 30 : 5);
  return (
    <Panel title="Próxima classe de free agents" pad={false}
      right={<span className="text-[12px] text-faint">{classe.filter(p => p.ovr >= 80).length} com OVR 80+ · {ext.length} já estenderam</span>}>
      <div className="grid gap-0 lg:grid-cols-[1.6fr_1fr]">
        <div className="border-line2 lg:border-r">
          <table className="tbl">
            <thead><tr><th>POS</th><th>Jogador</th><th>Time</th><th className="num">Idade</th><th className="num">OVR</th><th className="num">Salário</th></tr></thead>
            <tbody>{top.map(p => (
              <tr key={p.id}><td><PosBadge pos={p.pos} /></td><td><PlayerLink p={p} /></td><td className="text-dim"><TimeSigla t={teamById(g, p.teamId!)} /></td>
                <td className="num">{p.idade}</td><td className="num"><Ovr v={p.ovr} /></td><td className="num text-goldhi">{fmtM(p.salario)}</td></tr>
            ))}</tbody>
          </table>
          {classe.length > 5 && <button className="btn btn-sm btn-ghost m-2" onClick={() => setAberto(v => !v)}>{aberto ? 'Mostrar menos' : `Ver mais (${Math.min(30, classe.length)})`}</button>}
        </div>
        <div className="p-3">
          <div className="mb-1.5 text-[12.5px] font-semibold text-ink">Saíram da classe por extensão</div>
          {ext.length === 0 ? <p className="text-[12.5px] text-faint">Ninguém estendeu ainda. A IA costuma renovar seus destaques nas semanas 6 e 13.</p> : (
            <ul className="space-y-1 text-[12.5px]">
              {ext.map(e => { const p = g.players.find(x => x.id === e.id); return p ? (
                <li key={e.id} className="flex flex-wrap items-center gap-x-2"><PosBadge pos={p.pos} /><PlayerLink p={p} /><span className="text-faint"><TimeSigla t={teamById(g, e.teamId)} size={16} /> · {e.anos}a · {fmtM(e.base)}/ano · sem. {e.semana}</span></li>
              ) : null; })}
            </ul>
          )}
          <p className="mt-2 text-[11.5px] text-faint">Contratos encerrados vão ao mercado na próxima offseason, se o time não renovar antes. No fim da temporada, a IA ainda pode usar a franchise tag nas estrelas (OVR 84+, até 30 anos).</p>
        </div>
      </div>
    </Panel>
  );
}
