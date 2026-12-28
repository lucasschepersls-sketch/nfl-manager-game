/**
 * Todo aviso leva a algo que dá para fazer: joga uma carreira e, a cada semana, aperta o botão de cada pendência
 * e de cada mensagem numa cópia do jogo. Se o jogo recusa, o aviso é falso. Uso: npm run test:avisos -- --seed 1
 */
import { newGame, buildWorldFor } from '../src/game/generate';
import * as S from '../src/game/season';
import * as L from '../src/game/livedraft';
import * as O from '../src/game/offseason';
import { ofertasAtivas } from '../src/game/aitrades';
import { ofertasBlocoAtivas } from '../src/game/bloco';
import { contrapropostasAtivas } from '../src/game/agente';
import { disputaAtual } from '../src/game/disputa';
import { paresPossiveis } from '../src/game/mentores';
import { alivios } from '../src/game/tetoRivais';
import { encerrarAvisos } from '../src/game/encerrar';
import { pendencias } from '../src/game/pendencias';
import { calcExpectations, riscoHoldout } from '../src/game/contracts';
import { reducer } from '../src/state/store';
import type { GameState, Message, MessageAction, Player } from '../src/game/types';
import { arg, semear, suite } from './base';
import { conferirTextos } from './textos';
import { ehProspecto } from '../src/game/ficha';

type Acao = Parameters<typeof reducer>[1];
const seed = +arg('seed', '1'), ANOS = +arg('anos', '3'), t = suite('avisos'), vistos: Record<string, number> = {};
const conta = (k: string) => { vistos[k] = (vistos[k] ?? 0) + 1; };

/** Aperta o botão numa cópia: devolve null se o jogo aceitou, ou o motivo da recusa. */
function aperta(g: GameState, a: Acao): string | null {
  const st = { game: g, screen: 'home', toast: null, undo: null } as unknown as Parameters<typeof reducer>[0], n = reducer(st, a);
  return n.game !== g ? null : n.toast ?? 'nada aconteceu';
}
const doBotao = (a: MessageAction): Acao | null => {
  const p = a.playerId ?? '';
  switch (a.kind) {
    case 'conversar': return { type: 'CONVERSAR', playerId: p, opcao: a.opcao! };
    case 'dono': return { type: 'RESPONDER_DONO', resposta: a.resposta! };
    case 'pedido_troca': return { type: 'PEDIDO_TROCA', playerId: p, negar: !!a.segurar };
    case 'camp': return { type: 'CAMP_RESP', id: a.id };
    case 'retorno': return { type: 'RETORNO', playerId: a.playerId };
    case 'despedida': return { type: 'DESPEDIDA', playerId: p, pedir: !!a.segurar };
    case 'treinador': return { type: 'TREINADOR', playerId: p, acao: a.id === 'tr_prom' ? 'promover' : a.id === 'tr_lib' ? 'liberar' : a.segurar ? 'contratar' : 'recusar' };
    case 'conflito': return { type: 'CONFLITO', lado: a.lado! };
    case 'assedio': return { type: 'ASSEDIO', segurar: !!a.segurar };
    default: return null;
  }
};
/** Uma oferta generosa: o jogador pode recusar o valor, mas o jogo não pode proibir a conversa. */
const PROIBIDO = /só depois|abre na|inválid|já foi encerrada|já define|só é permitida|não assina|para no fim/i;
function negociavel(g: GameState, p: Player): string | null {
  const e = calcExpectations(p, g.settings.inflacao), r = S.negotiateContract(structuredClone(g), p.id, { years: Math.max(1, e.anos), base: Math.round(e.aav * 1.3 * 10) / 10, bonus: 1, structure: 'BALANCED' });
  return !r.ok && PROIBIDO.test(r.msg) ? r.msg : null;
}

function confere(g: GameState, onde: string) {
  const antes = JSON.stringify(g.settings), aqui = (q: string, m: string | null) => () => `${onde}: ${q} → ${m}`;
  const testa = (regra: string, q: string, a: Acao) => { conta(regra); const m = aperta(g, a); t.ok(m === null || /^(Sem espaço no teto|Elenco cheio)/.test(m), `${regra}: o botão funciona`, aqui(q, m)); };
  const l = pendencias(g), ks = l.map(x => x.k);
  t.ok(new Set(ks).size === ks.length, 'a lista não repete aviso', () => `${onde}: ${ks.join()}`);
  for (const x of l) t.ok(x.txt && !/undefined|NaN|null/.test(x.txt), 'texto do aviso inteiro', () => `${onde}: ${x.txt}`);
  for (const o of ofertasAtivas(g)) for (const aceitar of [true, false]) testa('oferta de troca', o.id, { type: 'RESPOND_TRADE', id: o.id, aceitar });
  for (const o of ofertasBlocoAtivas(g)) testa('oferta pelo bloco', o.id, { type: 'BLOCO_RESP', id: o.id, aceitar: true });
  for (const c of contrapropostasAtivas(g)) testa('contraproposta', c.nome, { type: 'CONTRA', playerId: c.playerId, aceitar: true });
  if (disputaAtual(g)) testa('disputa', 'cobrir', { type: 'DISPUTA', cobrir: true });
  if (ks.includes('mentor')) { const x = paresPossiveis(g)[0]; testa('mentoria', x.mentor.nome, { type: 'MENTORIA', mentor: x.mentor.id, pupilo: x.pupilo.id, criar: true }); }
  if (ks.includes('alivio')) { const livre = g.settings.cap - S.capUsed(g, g.userTeam); for (const a of alivios(g).filter(a => a.cap <= livre)) testa('assumir contrato', a.p.nome, { type: 'ASSUMIR_CONTRATO', playerId: a.p.id }); }
  if (ks.includes('dono')) testa('meta do dono', 'aceitar', { type: 'REUNIAO', orcamento: 'normal', meta: 'aceitar', pedido: 'nenhum' });
  for (const p of S.playersOf(g, g.userTeam)) {
    const r = riscoHoldout(p, g.settings.inflacao, g.settings.temporada);
    if (r || p.holdout || p.holdin) { conta('holdout'); const m = negociavel(g, p); t.ok(m === null, 'holdout: dá para negociar', aqui(p.nome, m)); }
  }
  for (const m of g.messages.filter(x => !x.isArchived)) mensagem(g, m, onde, testa);
  t.ok(JSON.stringify(g.settings) === antes, 'apertar um botão não mexe no jogo original');
}
const feitas = new Set<string>();
/** Cortar ou trocar o jogador da mensagem encerra o assunto. */
function semDono(g: GameState, onde: string) {
  for (const m of g.messages) { const a = m.availableActions?.find(a => a.playerId && ['conversar', 'pedido_troca', 'despedida'].includes(a.kind)); if (!a) continue;
    const st = { game: g, screen: 'home', toast: null, undo: null } as unknown as Parameters<typeof reducer>[0], n = reducer(st, { type: 'RELEASE', playerId: a.playerId! }).game!; if (n === g) continue;
    conta('corte com assunto aberto'); t.ok(!n.messages.find(x => x.id === m.id)?.availableActions?.length, 'cortar o jogador encerra a mensagem dele', () => `${onde}: ${m.subject}`); }
}
function mensagem(g: GameState, m: Message, onde: string, testa: (regra: string, q: string, a: Acao) => void) {
  const nova = m.season === g.settings.temporada && m.week >= g.settings.semana - 1, seu = (id?: string) => g.players.find(p => p.id === id);
  for (const a of m.availableActions ?? []) {
    const x = doBotao(a); if (x) testa(`mensagem (${a.kind})`, `[${m.season}/${m.week}] ${m.subject}, "${a.label}"${a.playerId ? ` ${seu(a.playerId)?.nome ?? '?'}` : ''}`, x);
    if (nova && a.kind === 'goto' && a.screen === 'offseason') t.ok(g.settings.fase === 'OFF', 'botão da offseason só na offseason', () => `${onde}: ${m.subject}`);
    // "Negociar" precisa de alguém para negociar: o jogador citado no assunto
    if (nova && a.kind === 'goto' && a.screen === 'negociacoes' && a.label !== 'Ver contratos' && !feitas.has(m.id)) { feitas.add(m.id); conta('mensagem de contrato');
      const p = S.playersOf(g, g.userTeam).find(p => m.subject.includes(p.nome)), e = p && negociavel(g, p); t.ok(!e, 'mensagem de contrato: dá para negociar', () => `${onde}: ${m.subject} → ${e}`); }
  }
}

semear(seed);
let g = newGame(arg('team', ['ten', 'kc', 'car', 'det'][seed % 4]), seed); S.enforceAllCompliance(g);
// com o mesmo OVR, o mais novo pede mais, em toda posição
for (const p of ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S'].map(k => S.playersOf(g, g.userTeam).filter(x => x.pos === k).sort((a, b) => b.ovr - a.ovr)[0]))
  for (const [novo, velho] of [[25, 31], [28, 33], [31, 35]]) { const pede = (idade: number) => calcExpectations({ ...p, idade, ovr: 88 }, 1).aav; t.ok(pede(novo) > pede(velho), 'mais novo pede mais com o mesmo OVR', () => `${p.pos} ${novo} anos ${pede(novo)} × ${velho} anos ${pede(velho)}`); }
/** Prospecto é só quem está na classe do draft: no mercado, todos são free agents. */
const mercado = (onde: string) => { const x = g.faPool.filter(ehProspecto), y = g.draftClass.filter(p => !ehProspecto(p));
  t.ok(!x.length && !y.length, 'free agent não aparece como prospecto', () => `${onde}: ${[...x, ...y].slice(0, 3).map(p => p.nome)}`); if (g.faPool.some(p => p.scout)) conta('free agent vindo do draft'); };
const passo = () => { const onde = `${g.settings.temporada} ${g.settings.fase}${g.offPhase ?? ''} semana ${g.settings.semana}`; mercado(onde); confere(g, onde); conferirTextos(g, t, onde); if (g.settings.semana % 3 === 0) semDono(g, onde); };
for (let ano = 0; ano < ANOS; ano++) {
  passo();
  while (g.settings.fase !== 'OFF') { g = S.advance(g).state; g.coachFired = undefined; passo(); }
  for (const p of S.pendentesDoUsuario(g)) { conta('contrato vencido'); const e = calcExpectations(p, g.settings.inflacao), a: Acao = { type: 'SIGN_OFFER', playerId: p.id, offer: { years: Math.max(1, e.anos), base: Math.round(e.aav * 1.3 * 10) / 10, bonus: 1, structure: 'BALANCED' } }, m = aperta(g, a); t.ok(m === null || /teto|cap/i.test(m), 'contrato vencido: dá para renovar', () => `${p.nome} → ${m}`); }
  O.renewAllPending(g, 68); S.advanceOffPhase(g); passo(); S.advanceOffPhase(g); passo();
  for (let i = 0; i < 400 && !g.draftState!.done; i++) { S.autoDraftUntilUser(g); if (L.onClock(g) !== g.userTeam) break; S.userDraftPick(g, [...g.draftClass].sort((a, b) => L.draftValue(b) - L.draftValue(a))[0].id, true); }
  S.advanceOffPhase(g); passo(); if (!S.validateRoster(g).ok) S.autoFixRoster(g);
  g = encerrarAvisos(S.newSeason(g, buildWorldFor));   // no jogo, o reducer fecha os assuntos a cada ação
}
if (process.env.VER) console.log(JSON.stringify(vistos));
t.fim(`npm run test:avisos -- --seed ${seed}`);
