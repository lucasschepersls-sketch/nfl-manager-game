/** O que dá para fazer com o jogador sem sair do cartão. */
import { useState } from 'react';
import { useGame } from '../state/store';
import { capitaesPorUnidade, ehCapitao, podeSerCapitao, unidadeDoCapitao } from '../game/capitaes';
import { cabeNaUnidade, UNIDADE_INFO, UNIDADES } from '../game/unidades';
import { emFisio, motivoFisio, noPlano, vagasFisio } from '../game/fisio';
import { esperaConversa, opcoesConversa } from '../game/termometro';
import { faOpen, pendentesDoUsuario } from '../game/season';
import { entrevistasRestantes } from '../game/scouting';
import { visitasRestantes } from '../game/visitas';
import { acertoRumor } from '../game/rumores';
import { rumoresAtivos } from '../game/mercadoRumores';
import { PedidosTroca } from './RumoresTroca';
import { blefesRestantes, chanceBlefe, podeVazar } from '../game/blefe';
import { TRADE_DEADLINE_WEEK } from '../game/trades';
import type { GameState, Player } from '../game/types';

/** Free agent: proposta. Prospecto: relatório, entrevista, visita, board e o vazamento de interesse. */
function AcoesFora({ g, p }: { g: GameState; p: Player }) {
  const { st, dispatch } = useGame();
  const c = p.scout, prospecto = g.draftClass.some(x => x.id === p.id);
  if (!prospecto) {
    if (!g.faPool.some(x => x.id === p.id)) return null;
    const aberto = faOpen(g);
    return <div className="flex flex-wrap items-center gap-2 border-b border-line2 px-5 py-2 text-[13px]" data-acoes>
      <button className="btn btn-sm btn-ghost" disabled={!aberto || !!st.live} onClick={() => dispatch({ type: 'ABRIR_COM', screen: 'mercado', playerId: p.id })}>Fazer proposta</button>
      {!aberto && <span className="text-[12px] text-faint">O mercado está fechado nesta fase da offseason.</span>}</div>;
  }
  if (!c) return null;
  const maxed = c.reports >= c.maxReports, entrevistas = entrevistasRestantes(g), visitas = visitasRestantes(g), rumor = g.rumores?.find(r => r.pid === p.id), vazou = !!g.blefes?.includes(p.id), restam = blefesRestantes(g);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line2 px-5 py-2 text-[13px]" data-acoes>
      <button className="btn btn-sm btn-ghost" aria-pressed={c.onBoard} onClick={() => dispatch({ type: 'TOGGLE_BOARD', playerId: p.id })}>{c.onBoard ? 'Tirar do board' : 'Pôr no board'}</button>
      <button className="btn btn-sm btn-ghost" disabled={maxed || g.scoutBudget < 1} title={`${g.scoutBudget} ponto(s) de scouting`} onClick={() => dispatch({ type: 'INVESTIGATE', playerId: p.id })}>{maxed ? 'Relatórios completos' : `Investigar (${c.reports} de ${c.maxReports})`}</button>
      {c.combine && !c.entrevista && <button className="btn btn-sm btn-ghost" disabled={!entrevistas} title={`Restam ${entrevistas} entrevistas`} onClick={() => dispatch({ type: 'ENTREVISTAR', playerId: p.id })}>Entrevistar</button>}
      {c.combine && !c.visita && <button className="btn btn-sm btn-ghost" disabled={!visitas} title={`Restam ${visitas} visitas`} onClick={() => dispatch({ type: 'VISITA', playerId: p.id })}>Receber no CT</button>}
      {podeVazar(g) && <button className="btn btn-sm btn-ghost" disabled={vazou || !restam} title={`Se acreditarem (${chanceBlefe(g, p.id)}% de chance), os rivais o escolhem mais cedo e outro nome sobra para você. Restam ${restam}.`}
        onClick={() => dispatch({ type: 'VAZAR', playerId: p.id })}>{vazou ? (c.vazado ? 'Interesse vazado: acreditaram' : 'Interesse vazado: não colou') : `Vazar interesse (${chanceBlefe(g, p.id)}%)`}</button>}
      {rumor && <div className="flex w-full flex-wrap items-center gap-2 text-[12px]" data-rumor><span className="text-dim">Rumor: o {g.teams.find(t => t.id === rumor.teamId)?.sigla} quer escolher este prospecto.</span>
        {rumor.parecer ? <span className={rumor.parecer.real ? 'text-blood' : 'text-grass'}>{rumor.parecer.real ? 'Parece verdade' : 'Parece blefe'} ({rumor.parecer.confianca}% de confiança)</span>
          : <button className="btn btn-sm btn-ghost" disabled={g.scoutBudget < 1} onClick={() => dispatch({ type: 'APURAR', playerId: p.id })}>Apurar ({acertoRumor(g, p.id)}% de acerto)</button>}</div>}
    </div>
  );
}

export function AcoesCartao({ g, p }: { g: GameState; p: Player }) {
  return p.teamId ? <AcoesElenco g={g} p={p} /> : <AcoesFora g={g} p={p} />;
}

function AcoesElenco({ g, p }: { g: GameState; p: Player }) {
  const { st, dispatch } = useGame();
  const [conversa, setConversa] = useState(false);
  const meu = p.teamId === g.userTeam;
  const { fase, semana } = g.settings;
  const mercadoFechado = fase === 'PO' || (fase === 'REG' && semana > TRADE_DEADLINE_WEEK);
  const semTroca = p.status === 'PS' || p.status === 'IR' ? 'Só jogadores do elenco principal entram em trocas' : mercadoFechado ? 'O prazo de trocas acabou' : null;
  const trocar = (
    <button className="btn btn-sm btn-ghost" disabled={!!semTroca || !!st.live} title={semTroca ?? undefined} onClick={() => dispatch({ type: 'ABRIR_COM', screen: 'trades', playerId: p.id })}>{meu ? 'Trocar' : 'Propor troca'}</button>);
  if (!meu) return <div className="flex flex-wrap items-center gap-2 border-b border-line2 px-5 py-2 text-[13px]" data-acoes>{trocar}{semTroca && <span className="text-[12px] text-faint">{semTroca}.</span>}{(() => { const r = rumoresAtivos(g).find(x => x.playerId === p.id); return r && <span className="text-[12px] text-dim">Rumor: disponível para troca (fonte {r.forte ? 'forte' : 'fraca'}).</span>; })()}</div>;

  const renova = !p.tag && (p.holdout || p.holdin || p.contrato <= 2 || (fase === 'OFF' && pendentesDoUsuario(g).some(x => x.id === p.id)));
  const fisio = emFisio(p), motivo = motivoFisio(p), cheio = noPlano(g).length >= vagasFisio(g);
  const semFisio = fisio ? null : p.status === 'PS' ? 'O plano é para o elenco principal' : !motivo ? 'O plano é para quem tem lesão no histórico ou 30+ anos' : cheio ? `O departamento médico já atende ${vagasFisio(g)} jogadores` : null;
  const espera = esperaConversa(g, p.id);
  const capitao = ehCapitao(g, p), un = unidadeDoCapitao(g, p), por = capitaesPorUnidade(g);
  const vagas = capitao || !podeSerCapitao(g, p) ? [] : UNIDADES.filter(u => cabeNaUnidade(p, u));
  return (<>
    <PedidosTroca g={g} so={p.id} />
    <div className="border-b border-line2 px-5 py-2 text-[13px]" data-acoes>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-sm btn-ghost" disabled={!renova || !!st.live} title={renova ? undefined : p.tag ? 'Está com a tag nesta temporada' : 'Dá para renovar nos 2 últimos anos de contrato'} onClick={() => dispatch({ type: 'ABRIR_COM', screen: 'negociacoes', playerId: p.id })}>Renovar</button>
        {trocar}
        <button className="btn btn-sm btn-ghost" disabled={!!semFisio} title={semFisio ?? motivo ?? undefined} onClick={() => dispatch({ type: 'FISIO', playerId: p.id, entrar: !fisio })}>{fisio ? 'Tirar da fisioterapia' : 'Pôr na fisioterapia'}</button>
        <button className="btn btn-sm btn-ghost" disabled={!!espera} aria-expanded={conversa} onClick={() => setConversa(!conversa)}>{espera ? `Conversa em ${espera} sem.` : 'Conversar'}</button>
        {capitao && <button className="btn btn-sm btn-ghost" title="Perder a braçadeira custa 6 de moral" onClick={() => dispatch({ type: 'CAPITAO', playerId: p.id, nomear: false })}>Tirar a braçadeira{un ? ` (${UNIDADE_INFO[un].label.toLowerCase()})` : ''}</button>}
        {vagas.map(u => <button key={u} className="btn btn-sm btn-ghost" disabled={!!por[u]} title={por[u] ? `${por[u]!.nome} já é capitão dessa unidade` : `Moral +4 e efeito em ${UNIDADE_INFO[u].efeito}`}
          onClick={() => dispatch({ type: 'CAPITAO', playerId: p.id, nomear: true, unidade: u })}>Capitão: {UNIDADE_INFO[u].label.toLowerCase()}</button>)}
      </div>
      {conversa && !espera && (
        <div className="mt-2 grid gap-2 sm:grid-cols-3" data-conversa>
          {opcoesConversa(g, p).map(o => (
            <button key={o.id} disabled={!o.ok} className="btn btn-sm btn-ghost h-auto flex-col items-start whitespace-normal text-left" title={o.ok ? undefined : 'Não cabe agora'}
              onClick={() => { dispatch({ type: 'CONVERSAR', playerId: p.id, opcao: o.id }); setConversa(false); }}>
              <span className="font-semibold">{o.label}</span><span className="text-[11px] font-normal text-faint">{o.desc}</span>
            </button>))}
        </div>)}
    </div>
  </>);
}
