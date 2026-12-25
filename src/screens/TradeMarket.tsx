import { TagCapitao } from '../components/Tracos';
import { useEffect, useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { capUsed, fmtM, teamById } from '../game/season';
import { carenciasDeTroca, modoDoTime, rodadaPorJogador, vendaveis } from '../game/aitrades';
import { prazoPassou, TRADE_DEADLINE_WEEK } from '../game/trades';
import { provaveisTagsIA } from '../game/holdout';
import { computeStandings } from '../game/tiebreakers';
import { Panel, PosBadge, Ovr, TeamCrest, TimeSigla } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import { DiaDoPrazo } from '../components/DiaDoPrazo';
import { entrevistasAtivas, textoMemoria } from '../game/gms';
import { rumoresAtivos } from '../game/mercadoRumores';
import { Dobra } from '../components/Dobra';
import { cobraDoGM, donoDe, gmDe, PERFIL_GM } from '../game/donos';
import { DeadlineChip } from '../components/DeadlineChip';
import { AlvosTroca, BlocoTrocas, Contraproposta, DisputaMercado, EntrevistasGM, OferecerJogador } from '../components/Alvos';
import { PedidosTroca, RumoresTroca } from '../components/RumoresTroca';
import type { TradeAsset } from '../game/types';
import { TetoDosTimes } from '../components/TetoDosTimes';
import { pegarAba } from '../components/Pendencias';
import { TradesScreen } from './Trades';
export { DeadlineChip };

const MODO_TXT = { rebuild: 'Vendendo', all_in: 'Comprando', meio: 'Em cima do muro' } as const;
const MODO_COR = { rebuild: 'border-blood/60 text-blood', all_in: 'border-grass/60 text-grass', meio: 'border-line text-dim' } as const;

export function TradeMarketScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const [filtro, setFiltro] = useState<'todos' | 'rebuild' | 'all_in'>('todos');
  const [alvo, setAlvo] = useState<{ teamId: string; playerId: string; dar?: TradeAsset[]; receber?: TradeAsset[]; n: number }>();
  const [aba, setAba] = useState<'propor' | 'postura' | 'teto' | 'tags' | 'trocas'>(() => pegarAba() === 'teto' ? 'teto' : 'propor');
  useEffect(() => { const f = () => { if (pegarAba() === 'teto') setAba('teto'); }; window.addEventListener('tagm-aba', f); return () => window.removeEventListener('tagm-aba', f); }, []);
  // veio do cartão do jogador ("Trocar" ou "Propor troca")
  useEffect(() => {
    const p = st.foco && g.players.find(x => x.id === st.foco!.playerId);
    if (!p?.teamId) return;
    setAlvo(a => ({ teamId: p.teamId!, playerId: p.id, n: (a?.n ?? 0) + 1 })); setAba('propor');
    const t = setTimeout(() => document.getElementById('propor-troca')?.scrollIntoView({ behavior: 'smooth' }), 60);
    return () => clearTimeout(t);
  }, [st.foco?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const montar = (x: { teamId: string; dar: TradeAsset[]; receber: TradeAsset[] }) => { setAlvo(a => ({ ...x, playerId: '', n: (a?.n ?? 0) + 1 })); setTimeout(() => document.getElementById('propor-troca')?.scrollIntoView({ behavior: 'smooth' }), 30); };
  const mirar = (teamId: string, playerId: string) => { setAlvo(a => ({ teamId, playerId, n: (a?.n ?? 0) + 1 })); setTimeout(() => document.getElementById('propor-troca')?.scrollIntoView({ behavior: 'smooth' }), 30); };
  const tags = useMemo(() => g.settings.fase === 'PRE' || g.settings.fase === 'REG' ? provaveisTagsIA(g) : [], [g]);
  const tab = useMemo(() => computeStandings(g), [g]);
  const linhas = useMemo(() => g.teams.map(t => {
    const r = tab.get(t.id);
    const modo = modoDoTime(g, t.id, tab);
    return { t, r, modo, livre: g.settings.cap - capUsed(g, t.id), venda: vendaveis(g, t.id).sort((a, b) => b.ovr - a.ovr).slice(0, 3), precisa: carenciasDeTroca(g, t.id) };
  }).sort((a, b) => (a.r?.winPct ?? 0) - (b.r?.winPct ?? 0)), [g, tab]);
  const meuModo = modoDoTime(g, g.userTeam, tab);
  const sem = g.settings.semana;
  const aberto = !prazoPassou(g);
  const ofertas = g.ofertasTroca ?? [];
  const nBoatos = useMemo(() => rumoresAtivos(g).length + entrevistasAtivas(g).length, [g]);
  const recentes = g.tradeLog.filter(x => x.aceita && x.temporada === g.settings.temporada).slice(0, 10);

  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-center justify-between gap-3 border-l-2 border-l-gold px-4 py-3">
        <div>
          <div className="font-disp text-[18px] font-bold text-goldhi">
            {g.settings.fase !== 'REG' ? 'Mercado de trocas' : aberto ? `Trade deadline: semana ${TRADE_DEADLINE_WEEK} (${sem === TRADE_DEADLINE_WEEK ? 'é nesta' : `faltam ${TRADE_DEADLINE_WEEK - sem}`})` : 'Trade deadline encerrado'}
          </div>
          <p className="text-[13px] text-dim">Da semana 6 ao deadline, quem está em rebuild vende veteranos por escolhas e quem está all-in paga com escolhas pela carência. Seu time: <b className="text-ink">{MODO_TXT[meuModo].toLowerCase()}</b>.</p>
        </div>
        <button className="btn btn-sm btn-ghost" onClick={() => { setAba('propor'); setTimeout(() => document.getElementById('propor-troca')?.scrollIntoView({ behavior: 'smooth' }), 30); }}>Propor troca ↓</button>
      </div>

      <DiaDoPrazo g={g} />
      {ofertas.length > 0 && (
        <Panel title={`Ofertas para você (${ofertas.length})`} pad={false}>
          {ofertas.map(o => {
            const t = teamById(g, o.teamId);
            const p = g.players.find(x => x.id === o.playerId);
            if (!p) return null;
            return (
              <div key={o.id} className="flex flex-wrap items-center gap-2 border-b border-line2 px-4 py-2.5 text-[13px] last:border-0">
                <TeamCrest {...t} size={18} /><b>{t.sigla}</b>
                <span className="text-dim">{o.tipo === 'vender' ? 'quer' : 'oferece'}</span>
                <PosBadge pos={p.pos} /><PlayerLink p={p} /><TagCapitao p={p} /><Ovr v={p.ovr} />
                <span className="text-dim">{o.tipo === 'vender' ? `e paga com uma ${o.round}ª rodada` : `por uma ${o.round}ª rodada sua · ${fmtM(p.salario)}`}</span>
                {o.holdout && <span className="tag whitespace-nowrap border-blood/60 text-blood" title="Uma rodada a menos pelo impasse; o novo time estende o contrato e encerra o holdout">HOLDOUT · −1 rodada</span>}
                {o.ultimoAno && <span className="tag whitespace-nowrap border-gold/60 text-gold" title="Contrato acaba nesta temporada e não foi renovado: o comprador leva só o resto do ano">ÚLTIMO ANO · aluguel</span>}
                <span className="ml-auto flex gap-1.5">
                  <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'RESPOND_TRADE', id: o.id, aceitar: true })}>Aceitar</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'RESPOND_TRADE', id: o.id, aceitar: false })}>Recusar</button>
                </span>
              </div>
            );
          })}
        </Panel>
      )}

      <div role="tablist" className="flex flex-wrap gap-1.5 border-b border-line2 pb-2">
        {([
          ['propor', 'Propor troca'],
          ['postura', 'Postura dos 32 times'],
          ['teto', 'Teto dos times'],
          ...(aberto && tags.length ? [['tags', `Prováveis tags (${tags.length})`]] : []),
          ['trocas', `Trocas da temporada (${recentes.length})`],
        ] as [typeof aba, string][]).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={aba === k} className={`btn btn-sm ${aba === k ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setAba(k)}>{label}</button>
        ))}
      </div>

      {aba === 'tags' && aberto && tags.length > 0 && (
        <Panel title={`Prováveis franchise tags da IA (${tags.length})`} pad={false}
          right={<span className="text-[12px] text-faint">estrelas em último ano · ~60% ficam presas pela tag e nem chegam à free agency</span>}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Time</th><th>POS</th><th>Jogador</th><th className="num">OVR</th><th className="num">Idade</th><th className="num">Salário</th><th className="num">Valor da tag</th><th /></tr></thead>
              <tbody>{tags.slice(0, 10).map(({ p, teamId, valor }) => { const t = teamById(g, teamId); return (
                <tr key={p.id}>
                  <td><span className="flex items-center gap-1.5"><TeamCrest {...t} size={18} />{t.sigla}</span></td>
                  <td><PosBadge pos={p.pos} /></td><td><PlayerLink p={p} /><TagCapitao p={p} /></td>
                  <td className="num"><Ovr v={p.ovr} /></td><td className="num">{p.idade}</td>
                  <td className="num font-mono text-[12px]">{fmtM(p.salario)}</td>
                  <td className="num font-mono text-[12px] text-goldhi">{fmtM(valor)}</td>
                  <td><button className="btn btn-sm btn-gold" onClick={() => { setAlvo(a => ({ teamId, playerId: p.id, n: (a?.n ?? 0) + 1 })); setAba('propor'); setTimeout(() => document.getElementById('propor-troca')?.scrollIntoView({ behavior: 'smooth' }), 50); }}>Montar troca</button></td>
                </tr>
              ); })}</tbody>
            </table>
          </div>
          <p className="px-4 py-1.5 text-[11.5px] text-faint">Trocando antes do deadline, o jogador chega no último ano: você pode estender (começa na próxima temporada) ou usar a sua própria tag.</p>
        </Panel>
      )}

      {aba === 'propor' && <><DisputaMercado g={g} onResponder={cobrir => dispatch({ type: 'DISPUTA', cobrir })} /><Contraproposta g={g} onResponder={aceitar => dispatch({ type: 'TRADE_CONTRA', aceitar })} /><PedidosTroca g={g} /><BlocoTrocas g={g} onPropor={montar} onTirar={playerId => dispatch({ type: 'BLOCO', playerId })} onResponder={(id, aceitar) => dispatch({ type: 'BLOCO_RESP', id, aceitar })} /><AlvosTroca g={g} onPropor={montar} onTripla={troca => dispatch({ type: 'TRADE_TRIPLA', troca })} /><OferecerJogador g={g} onPropor={montar} onBloco={playerId => dispatch({ type: 'BLOCO', playerId })} /></>}
      {aba === 'propor' && <div id="propor-troca" className="scroll-mt-4"><TradesScreen alvo={alvo} /></div>}
      {aba === 'propor' && nBoatos > 0 && <Dobra id="trocas-boatos" titulo="Rumores e entrevistas" resumo={`${nBoatos} ${nBoatos === 1 ? 'pista' : 'pistas'} de quem os outros times vendem`} solto><div className="space-y-4"><EntrevistasGM g={g} onMirar={mirar} onOferecer={(teamId, playerId) => montar({ teamId, dar: [{ kind: 'player', playerId }], receber: [] })} /><RumoresTroca g={g} onMontar={mirar} /></div></Dobra>}

      {aba === 'teto' && <TetoDosTimes g={g} onMirar={(t, p) => { mirar(t, p); setAba('propor'); }} onAssumir={playerId => dispatch({ type: 'ASSUMIR_CONTRATO', playerId })} />}
      {aba === 'postura' && (
        <Panel title="Postura dos 32 times" pad={false}
          right={<div className="flex gap-1.5">{(['todos', 'rebuild', 'all_in'] as const).map(f => (
            <button key={f} className={`btn btn-sm ${filtro === f ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setFiltro(f)}>{f === 'todos' ? 'Todos' : MODO_TXT[f]}</button>
          ))}</div>}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Time</th><th>GM</th><th>Dono</th><th className="num">Campanha</th><th>Postura</th><th className="num">Teto livre</th><th>No mercado</th><th>Procura</th></tr></thead>
              <tbody>
                {linhas.filter(l => filtro === 'todos' || l.modo === filtro).map(({ t, r, modo, livre, venda, precisa }) => (
                  <tr key={t.id} className={t.id === g.userTeam ? 'bg-[rgba(200,160,40,0.07)]' : undefined}>
                    <td><span className="flex items-center gap-1.5"><TeamCrest {...t} size={18} />{t.sigla}</span></td>
                    <td className="min-w-[150px] text-[12px]">{t.id === g.userTeam ? <span className="text-faint">você</span> : <><span className="block text-ink">{gmDe(g, t.id).nome}</span><span className="text-faint" title={PERFIL_GM[gmDe(g, t.id).perfil][1]}>{PERFIL_GM[gmDe(g, t.id).perfil][0]}</span>{textoMemoria(g, t.id, true) && <span className={`block ${cobraDoGM(g, t.id) > 0 ? 'text-blood' : 'text-grass'}`}>{textoMemoria(g, t.id, true)}</span>}</>}</td>
                    <td className="min-w-[120px] text-[12px]">{donoDe(g, t).nome}{donoDe(g, t).cargo === 'presidente' && <span className="block text-faint">presidente</span>}</td>
                    <td className="num font-mono text-[12px]">{r ? `${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ''}` : '—'}</td>
                    <td><span className={`tag ${MODO_COR[modo]}`}>{MODO_TXT[modo]}</span></td>
                    <td className={`num font-mono text-[12px] ${livre < 3 ? 'text-blood' : ''}`}>{fmtM(livre)}</td>
                    <td className="min-w-[220px] text-[12px]"><div className="flex flex-wrap gap-x-2 gap-y-1">{modo === 'rebuild' && venda.length ? venda.map(p => (
                      <span key={p.id} className="inline-flex items-center gap-1 whitespace-nowrap"><PosBadge pos={p.pos} /><PlayerLink p={p} /><span className="text-faint">≈R{rodadaPorJogador(p)}</span></span>
                    )) : <span className="text-faint">—</span>}</div></td>
                    <td className="text-[12px]">{modo === 'all_in' && precisa.length ? precisa.map(pos => <span key={pos} className="mr-1"><PosBadge pos={pos} /></span>) : <span className="text-faint">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {aba === 'trocas' && (
        <Panel title="Trocas da temporada" pad={false}>
          {recentes.length === 0 ? <p className="px-4 py-4 text-[13px] text-faint">Nenhuma troca ainda nesta temporada.</p> : recentes.map(x => (
            <div key={x.id} className="border-b border-line2 px-4 py-2 text-[12.5px] last:border-0">
              <div className="font-mono text-[11px] text-faint">Semana {x.semana} · <TimeSigla t={teamById(g, x.a)} /> ↔ <TimeSigla t={teamById(g, x.b)} />{x.c && <> ↔ <TimeSigla t={teamById(g, x.c)} /></>}</div>
              <div><b>{teamById(g, x.a).sigla}</b> entrega {x.aGives}; <b>{teamById(g, x.b).sigla}</b> entrega {x.bGives}{x.c && <>; <b>{teamById(g, x.c).sigla}</b> entrega {x.cGives}</>}</div>
            </div>
          ))}
        </Panel>
      )}
    </div>
  );
}
