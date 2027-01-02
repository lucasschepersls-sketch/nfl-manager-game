/** Lista única do que espera uma decisão sua: a mesma na visão geral e no botão do topo. */
import { arrumar } from './texto';
import type { GameState, Screen } from './types';
import { capUsed, fmtM, pendentesDoUsuario, playersOf, teamById, validateRoster } from './season';
import { preWeekIssues } from './checks';
import { IR_RETORNOS, podeVoltarIr } from './injuries';
import { ofertasBlocoAtivas } from './bloco';
import { ofertasAtivas } from './aitrades';
import { nomeAsset } from './trades';
import { disputaAtual } from './disputa';
import { podeAbrirDia } from './diaPrazo';
import { reuniaoPendente } from './donoreuniao';
import { donoDe } from './donos';
import { activeOwnerGoal } from './ownership';
import { reencontros } from './magoas';
import { contrapropostasAtivas } from './agente';
import { riscoHoldout } from './contracts';
import { isInformativa } from './messaging';
import { assistenteFaz } from './assistente';
import { MAX_MENTORIAS, mentorias, paresPossiveis } from './mentores';
import { situacao } from './fabid';
import { alivios } from './tetoRivais';

export type Destino = { tela: Screen; aba?: string } | { cartao: string } | { dobra: string } | { acao: 'aceitar-dono' };
export interface Pendencia {
  k: string; txt: string; botao: string; vai: Destino;
  /** agora: trava ou custa caro se você avançar; depois: vale a pena, mas pode esperar */
  tom: 'agora' | 'depois';
  alt?: { txt: string; vai: Destino };
}

export function pendencias(g: GameState): Pendencia[] {
  const { fase, semana } = g.settings, off = fase === 'OFF', ph = g.offPhase ?? 1, out: Pendencia[] = [], meus = playersOf(g, g.userTeam);
  const p = (x: Pendencia) => { out.push(x); }, sigla = (id: string) => teamById(g, id).sigla, nome = (id: string) => g.players.find(x => x.id === id)?.nome ?? 'um jogador';
  // elenco: na offseason só trava na última fase
  if (!off || ph === 4) {
    const erros = validateRoster(g).erros;
    erros.slice(0, 3).forEach((e, i) => p({ k: `e${i}`, txt: e, tom: 'agora', vai: { tela: off ? 'offseason' : 'elenco' }, botao: 'Resolver' }));
    if (erros.length > 3) p({ k: 'emais', txt: `Mais ${erros.length - 3} problema${erros.length > 4 ? 's' : ''} de elenco`, tom: 'agora', vai: { tela: off ? 'offseason' : 'elenco' }, botao: 'Ver' });
    const teto = capUsed(g, g.userTeam) > g.settings.cap && erros.some(e => /cap|teto/i.test(e));
    preWeekIssues(g).filter(i => !(teto && i.tela === 'financas')).slice(0, 4).forEach((i, n) => p({ k: `w${n}`, txt: i.texto, tom: 'agora', vai: { tela: i.tela }, botao: 'Resolver' }));
  }
  for (const x of meus.filter(x => podeVoltarIr(g, x) && (g.irRetornos ?? 0) < IR_RETORNOS)) p({ k: `ir${x.id}`, txt: `${x.nome} (${x.pos}) se recuperou e pode voltar do IR`, tom: 'agora', vai: { tela: 'dm' }, botao: 'Ver' });
  if (podeAbrirDia(g)) p({ k: 'prazo', txt: 'Dia do prazo final: acompanhe o mercado hora a hora', tom: 'agora', vai: { tela: 'mercado-trocas' }, botao: 'Abrir' });
  const d = disputaAtual(g); if (d) p({ k: 'disputa', txt: `${sigla(d.rival)} entrou na disputa por ${nome(d.alvo)}`, tom: 'agora', vai: { tela: 'mercado-trocas' }, botao: 'Responder' });
  if (off && ph === 2 && g.faLeilao?.temporada === g.settings.temporada) for (const x of g.faLeilao.propostas) {
    const f = g.faPool.find(y => y.id === x.playerId); if (f && !situacao(g, x).lidera) p({ k: `l${x.playerId}`, txt: `Você está atrás na disputa por ${f.nome} (${f.pos})`, tom: 'agora', vai: { tela: 'mercado' }, botao: 'Cobrir' });
  }
  if (off && ph === 1) {
    const l = pendentesDoUsuario(g).sort((a, b) => b.ovr - a.ovr);
    if (l.length) p({ k: 'renov', txt: `${l.length} contrato${l.length > 1 ? 's' : ''} para decidir antes de abrir o mercado, a começar por ${l[0].nome} (${l[0].pos}, ${l[0].ovr})`, tom: 'agora', vai: { tela: 'offseason' }, botao: 'Decidir' });
  }
  for (const h of meus.filter(x => x.holdout || x.holdin)) p({ k: h.id, txt: `${h.nome} está em ${h.holdout ? 'holdout' : 'hold-in'}${h.holdoutSemanas ? ` há ${h.holdoutSemanas} semana(s)` : ''}: ${h.holdout ? 'não treina nem joga' : 'joga, mas não treina'}, moral ${h.moral}`, tom: h.holdout ? 'agora' : 'depois', vai: { tela: 'negociacoes' }, botao: 'Negociar' });
  for (const o of ofertasAtivas(g)) p({ k: o.id, txt: `${sigla(o.teamId)} ${o.tipo === 'vender' ? 'quer' : 'oferece'} ${nome(o.playerId)} por uma ${o.round}ª rodada`, tom: 'depois', vai: { tela: 'mercado-trocas' }, botao: 'Ver oferta' });
  for (const o of ofertasBlocoAtivas(g)) p({ k: o.id, txt: `${sigla(o.teamId)} paga ${o.receber.map(a => nomeAsset(g, a)).join(' e ')} por ${nome(o.playerId)}`, tom: 'depois', vai: { tela: 'mercado-trocas' }, botao: 'Ver' });
  if (reuniaoPendente(g)) p({ k: 'dono', txt: `${donoDe(g, teamById(g, g.userTeam)).nome} propõe a meta do ano: ${activeOwnerGoal(g)!.title}`, tom: 'depois', vai: { dobra: 'reuniao' }, botao: 'Negociar', alt: { txt: 'Aceitar', vai: { acao: 'aceitar-dono' } } });
  if ((fase === 'PRE' || fase === 'REG') && (g.mentoriasMinhas || !assistenteFaz(g, 'treino')) && mentorias(g).length < MAX_MENTORIAS) {
    const x = paresPossiveis(g)[0]; if (x) p({ k: 'mentor', txt: `${x.mentor.nome} pode ser mentor de ${x.pupilo.nome} (${x.pupilo.pos})`, tom: 'depois', vai: { tela: 'taticas' }, botao: 'Ver' });
  }
  if (!off && fase !== 'PRE') {
    const m = g.matches.find(x => !x.jogada && x.fase === fase && x.rodada === semana && (x.casa === g.userTeam || x.fora === g.userTeam));
    const r = m && reencontros(g, m.casa === g.userTeam ? m.fora : m.casa), x = r && (r.jogadores[0] ?? r.staff[0]);
    if (x) p({ k: 'reenc', txt: `Reencontro: ${x.nome}, ${x.magoa!.motivo} em ${x.magoa!.ano}, joga com algo a provar`, tom: 'depois', vai: r!.jogadores[0] ? { cartao: r!.jogadores[0].id } : { tela: 'calendario' }, botao: 'Ver' });
  }
  for (const c of contrapropostasAtivas(g)) p({ k: `c${c.playerId}`, txt: `Contraproposta do agente de ${c.nome}`, tom: 'depois', vai: { tela: 'negociacoes' }, botao: 'Ver' });
  const h = meus.map(x => ({ x, r: riscoHoldout(x, g.settings.inflacao, g.settings.temporada) })).filter(x => x.r).sort((a, b) => b.x.ovr - a.x.ovr)[0];
  if (h) p({ k: `h${h.x.id}`, txt: `${h.x.nome} pode fazer holdout na offseason: ganha ${Math.round(h.r!.gap * 100)}% abaixo do mercado`, tom: 'depois', vai: { tela: 'negociacoes' }, botao: 'Estender' });
  // com muito espaço no teto, vale olhar quem paga para se livrar de contrato
  const livre = g.settings.cap - capUsed(g, g.userTeam);
  if (livre >= g.settings.cap * 0.1 && (fase === 'PRE' || fase === 'REG' || ph === 4)) {
    const l = alivios(g).filter(a => a.cap <= livre);
    if (l.length) p({ k: 'alivio', txt: `Você tem ${fmtM(Math.round(livre * 10) / 10)} livres: ${l.length > 1 ? `${l.length} times pagam` : `${sigla(l[0].teamId)} paga`} escolha para você assumir um contrato`, tom: 'depois', vai: { tela: 'mercado-trocas', aba: 'teto' }, botao: 'Ver' });
  }
  const msgs = g.messages.filter(m => !m.isRead && !m.isArchived && !isInformativa(m)).sort((a, b) => (b.priority === 'urgent' ? 1 : 0) - (a.priority === 'urgent' ? 1 : 0) || b.createdAt - a.createdAt);
  // só pressiona a mensagem que pede resposta; as outras viram uma linha
  const pede = msgs.filter(m => m.season === g.settings.temporada && m.availableActions?.some(a => a.kind !== 'goto')).slice(0, 3), resto = msgs.filter(m => !pede.includes(m));
  for (const m of pede) p({ k: `m${m.id}`, txt: m.subject, tom: m.priority === 'urgent' ? 'agora' : 'depois', vai: { tela: 'inbox' }, botao: 'Responder' });
  if (resto.length) p({ k: 'msgs', txt: resto.length === 1 ? resto[0].subject : `${resto.length} mensagens importantes por ler, como "${resto[0].subject}"`, tom: 'depois', vai: { tela: 'inbox' }, botao: 'Abrir' });
  for (const x of out) x.txt = arrumar(x.txt);
  return [...out.filter(x => x.tom === 'agora'), ...out.filter(x => x.tom === 'depois')];
}
