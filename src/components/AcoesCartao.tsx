/** O que dá para fazer com o jogador sem sair do cartão. */
import { useState } from 'react';
import { useGame } from '../state/store';
import { capitaesPorUnidade, ehCapitao, podeSerCapitao, unidadeDoCapitao } from '../game/capitaes';
import { cabeNaUnidade, UNIDADE_INFO, UNIDADES } from '../game/unidades';
import { emFisio, motivoFisio, noPlano, vagasFisio } from '../game/fisio';
import { esperaConversa, opcoesConversa } from '../game/termometro';
import { pendentesDoUsuario } from '../game/season';
import { TRADE_DEADLINE_WEEK } from '../game/trades';
import type { GameState, Player } from '../game/types';

export function AcoesCartao({ g, p }: { g: GameState; p: Player }) {
  const { st, dispatch } = useGame();
  const [conversa, setConversa] = useState(false);
  const meu = p.teamId === g.userTeam;
  const { fase, semana } = g.settings;
  const mercadoFechado = fase === 'PO' || (fase === 'REG' && semana > TRADE_DEADLINE_WEEK);
  const semTroca = p.status === 'PS' || p.status === 'IR' ? 'Só jogadores do elenco principal entram em trocas' : mercadoFechado ? 'O prazo de trocas acabou' : null;
  const trocar = (
    <button className="btn btn-sm btn-ghost" disabled={!!semTroca || !!st.live} title={semTroca ?? undefined} onClick={() => dispatch({ type: 'ABRIR_COM', screen: 'trades', playerId: p.id })}>{meu ? 'Trocar' : 'Propor troca'}</button>);
  if (!meu) return <div className="flex flex-wrap items-center gap-2 border-b border-line2 px-5 py-2 text-[13px]" data-acoes>{trocar}{semTroca && <span className="text-[12px] text-faint">{semTroca}.</span>}</div>;

  const renova = !p.tag && (p.holdout || p.holdin || p.contrato <= 2 || (fase === 'OFF' && pendentesDoUsuario(g).some(x => x.id === p.id)));
  const fisio = emFisio(p), motivo = motivoFisio(p), cheio = noPlano(g).length >= vagasFisio(g);
  const semFisio = fisio ? null : p.status === 'PS' ? 'O plano é para o elenco principal' : !motivo ? 'O plano é para quem tem lesão no histórico ou 30+ anos' : cheio ? `O departamento médico já atende ${vagasFisio(g)} jogadores` : null;
  const espera = esperaConversa(g, p.id);
  const capitao = ehCapitao(g, p), un = unidadeDoCapitao(g, p), por = capitaesPorUnidade(g);
  const vagas = capitao || !podeSerCapitao(g, p) ? [] : UNIDADES.filter(u => cabeNaUnidade(p, u));
  return (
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
  );
}
