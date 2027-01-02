/**
 * Termômetro do vestiário: histórico semanal de moral dos seus jogadores e o que mexeu nela
 * (coletivas, redes, contrato, tempo de jogo).
 */
import { equilibrioMoral, contextoMoral } from './equilibrio';
import { novatoHoje } from './contracts';
import type { GameState, Player } from './types';
import type { Rng } from './rng';
import { notify } from './messaging';
import { personalidade } from './personalidade';
import { bonusPalavra, registrarPalavra } from './palavra';

export interface EventoMoral { pid: string; ano: number; semana: number; txt: string; d: number }
type TipoPromessa = 'snaps' | 'contrato';
export interface Promessa { pid: string; tipo: TipoPromessa; ano: number; prazo: number; contrato: number }
export type OpcaoConversa = 'ouvir' | TipoPromessa;

const clampM = (v: number) => Math.max(25, Math.min(95, v));

/** Guarda a moral da semana de cada jogador do seu elenco (últimas 8 semanas) e anota o que mudou no papel dele. */
export function registrarMoralSemana(s: GameState) {
  verificarPromessas(s);
  const h = (s.moralHist ??= {});
  const st = (s.statusSemana ??= {});
  const ids = new Set<string>();
  const anotadosAgora = new Set((s.moralEventos ?? []).filter(e => e.ano === s.settings.temporada && e.semana === s.settings.semana).map(e => e.pid));
  // vitória e derrota mexem com todos: só vira evento quem destoou do grupo
  const deltas = s.players.filter(p => p.teamId === s.userTeam && h[p.id]?.length).map(p => p.moral - h[p.id][h[p.id].length - 1]).sort((a, b) => a - b);
  const grupo = deltas.length ? deltas[Math.floor(deltas.length / 2)] : 0;
  const mexe = (p: Player, d: number, txt: string) => { p.moral = clampM(p.moral + d); anotarMoral(s, p, d, txt); };
  for (const p of s.players) {
    if (p.teamId !== s.userTeam) continue;
    ids.add(p.id);
    const l = (h[p.id] ??= []);
    const antes = l[l.length - 1];
    const d = antes == null ? 0 : p.moral - antes - grupo;
    const era = st[p.id];
    if (era === 'TIT' && p.status === 'RES' && p.lesao === 0) mexe(p, -3, 'perdeu a vaga de titular');
    else if (era === 'RES' && p.status === 'TIT') mexe(p, 3, 'ganhou a vaga de titular');
    else if (era && era !== 'PS' && p.status === 'PS') mexe(p, -4, 'mandado ao practice squad');
    else if (Math.abs(d) >= 5 && !anotadosAgora.has(p.id)) anotarMoral(s, p, d, d > 0 ? 'semana melhor que a do grupo' : 'semana pior que a do grupo');
    st[p.id] = p.status;
    l.push(p.moral);
    if (l.length > 8) l.splice(0, l.length - 8);
  }
  for (const id of Object.keys(h)) if (!ids.has(id)) delete h[id];
  for (const id of Object.keys(st)) if (!ids.has(id)) delete st[id];
}

/* ---------- conversa individual e promessas ---------- */
const ESPERA_CONVERSA = 4;

/** Em quantas semanas o jogador aceita conversar de novo (0 = já pode). */
export function esperaConversa(s: GameState, pid: string): number {
  const c = s.conversas?.[pid];
  if (!c || c.ano !== s.settings.temporada) return 0;
  return Math.max(0, c.semana + ESPERA_CONVERSA - s.settings.semana);
}

/** Quanto a conversa rende: depende da personalidade e de quanto vale a sua palavra. */
function ganhoConversa(s: GameState, p: Player, op: OpcaoConversa): number {
  const t = personalidade(p);
  if (op === 'ouvir') return (p.moral < 60 ? 5 : 3) + (t === 'reservado' ? 3 : t === 'mercenario' ? -1 : 0);
  const base = op === 'snaps' ? 8 : t === 'mercenario' ? 10 : 7;
  return bonusPalavra(s, p.id) <= -5 ? Math.ceil(base / 2) : base;
}
const custoQuebra = (p: Player, tipo: TipoPromessa) => Math.round((tipo === 'snaps' ? 12 : 10) * (personalidade(p) === 'explosivo' ? 1.5 : 1));
const custoIgnorar = (p: Player) => personalidade(p) === 'explosivo' ? 9 : 6;

/** O que cada opção oferece para este jogador (e se está disponível). */
export function opcoesConversa(s: GameState, p: Player): { id: OpcaoConversa; label: string; desc: string; ok: boolean }[] {
  const temPromessa = (s.promessas ?? []).some(x => x.pid === p.id);
  return [
    { id: 'ouvir', label: 'Ouvir e apoiar', desc: `Moral +${ganhoConversa(s, p, 'ouvir')}, sem compromisso.`, ok: true },
    { id: 'snaps', label: 'Prometer titularidade', desc: `Moral +${ganhoConversa(s, p, 'snaps')}. Se não for titular em 3 semanas: −${custoQuebra(p, 'snaps')} e o grupo perde a confiança.`, ok: p.status !== 'TIT' && !temPromessa && s.settings.fase === 'REG' && s.settings.semana <= 14 },
    { id: 'contrato', label: 'Prometer renovação', desc: `Moral +${ganhoConversa(s, p, 'contrato')}. Se não estender até o fim da temporada: −${custoQuebra(p, 'contrato')} e o grupo perde a confiança.`, ok: p.contrato <= 2 && !novatoHoje(s, p) && !temPromessa && s.settings.fase !== 'OFF' },
  ];
}

export function conversarJogador(s: GameState, pid: string, opcao: OpcaoConversa): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === pid && x.teamId === s.userTeam);
  if (!p) return { ok: false, msg: 'Jogador não está no elenco.' };
  const espera = esperaConversa(s, pid);
  if (espera) return { ok: false, msg: `${p.nome} prefere esperar mais ${espera} semana(s) antes de outra conversa.` };
  const op = opcoesConversa(s, p).find(o => o.id === opcao);
  if (!op?.ok) return { ok: false, msg: 'Essa promessa não cabe agora.' };
  (s.conversas ??= {})[pid] = { ano: s.settings.temporada, semana: s.settings.semana };
  const antes = p.moral;
  p.moral = clampM(p.moral + ganhoConversa(s, p, opcao));
  if (opcao !== 'ouvir') {
    (s.promessas ??= []).push({ pid, tipo: opcao, ano: s.settings.temporada, prazo: opcao === 'snaps' ? s.settings.semana + 3 : 99, contrato: p.contrato });
  }
  const d = p.moral - antes;
  anotarMoral(s, p, d, opcao === 'ouvir' ? 'conversa com o técnico' : opcao === 'snaps' ? 'você prometeu titularidade' : 'você prometeu renovação');
  if (s.pedidoConversa?.pid === pid) fecharPedido(s, `Vocês conversaram. ${p.nome}: moral +${d}.`);
  return { ok: true, msg: `Conversa com ${p.nome}: moral ${d >= 0 ? '+' : ''}${d}.${opcao !== 'ouvir' ? ' A promessa fica registrada no termômetro.' : ''}` };
}

/* ---------- jogador que pede para conversar ---------- */
function fecharPedido(s: GameState, fim: string) {
  const pd = s.pedidoConversa; if (!pd) return;
  const m = s.messages.find(x => x.dataPayload?.pedidoConversa === pd.pid && x.availableActions?.length);
  if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${fim}`; }
  s.pedidoConversa = undefined;
}

/** Toda semana: cobra o pedido ignorado e, às vezes, um insatisfeito procura você. */
export function pedidosDeConversa(s: GameState, rng: Rng) {
  const pd = s.pedidoConversa, semana = s.settings.semana;
  if (pd) {
    const p = s.players.find(x => x.id === pd.pid && x.teamId === s.userTeam);
    if (!p || pd.ano !== s.settings.temporada) fecharPedido(s, 'O assunto se encerrou: ele não está mais no elenco.');
    else if (semana >= pd.prazo) {
      const custo = custoIgnorar(p);
      p.moral = clampM(p.moral - custo);
      const t = s.teams.find(x => x.id === s.userTeam); if (t) t.quimica = Math.max(0, t.quimica - 1);
      anotarMoral(s, p, -custo, 'você ignorou o pedido de conversa');
      fecharPedido(s, `Você não respondeu a tempo. ${p.nome}: moral −${custo}, e o grupo reparou.`);
    }
    return;
  }
  if (s.settings.fase !== 'REG' || semana > 15 || s.coachFired) return;
  const jaIgnorado = new Set((s.moralEventos ?? []).filter(e => e.ano === s.settings.temporada && e.txt === 'você ignorou o pedido de conversa').map(e => e.pid));
  const livres = s.players.filter(p => p.teamId === s.userTeam && p.status !== 'PS' && p.lesao === 0 && !p.holdout && p.ovr >= 70
    && !esperaConversa(s, p.id) && !jaIgnorado.has(p.id) && !(s.promessas ?? []).some(x => x.pid === p.id));
  // acabou de sarar e ainda não retomou a vaga: não é reserva de verdade
  const voltando = (p: Player) => !!p.recaida || s.players.some(x => x.cobre === p.id);
  // o reservado só procura você quando está muito mal
  const triste = livres.filter(p => p.moral < (personalidade(p) === 'reservado' ? 38 : 50)).sort((a, b) => a.moral - b.moral || b.ovr - a.ovr)[0];
  // mesmo com moral boa, há queixa concreta: reserva com nota de titular ou contrato acabando (uma vez por ano cada)
  const queixa = livres.filter(p => s.conversas?.[p.id]?.ano !== s.settings.temporada && personalidade(p) !== 'reservado'
    && ((semana >= 3 && p.status === 'RES' && p.ovr >= 75 && !voltando(p)) || (semana >= (personalidade(p) === 'mercenario' ? 3 : 6) && p.contrato <= 1 && p.ovr >= 78))).sort((a, b) => b.ovr - a.ovr)[0];
  const c = triste && rng.chance(0.25) ? triste : queixa && rng.chance(0.15) ? queixa : undefined;
  if (!c) return;
  const prazo = semana + 2;
  s.pedidoConversa = { pid: c.id, ano: s.settings.temporada, prazo };
  const motivo = c.status === 'RES' && !voltando(c) ? 'Acho que estou jogando menos do que mereço e quero entender o plano para mim.'
    : c.contrato <= 1 ? (personalidade(c) === 'mercenario' ? 'Meu contrato está acabando e eu sei quanto o mercado paga. Quero ouvir um número.' : 'Meu contrato está acabando e ninguém falou comigo sobre o futuro.')
    : personalidade(c) === 'explosivo' ? 'Não aguento mais isso. Ou alguém me explica o plano, ou eu falo com a imprensa.'
    : personalidade(c) === 'lider' ? 'O grupo está sofrendo, e eu preciso levar uma resposta sua para o vestiário.'
    : 'O clima está pesado e eu preciso saber para onde estamos indo.';
  const ops = opcoesConversa(s, c).filter(o => o.ok);
  notify(s, {
    category: 'front_office', sender: c.nome, senderIcon: '🗣️', priority: 'normal',
    subject: `${c.nome} quer conversar com você`,
    body: `${c.nome} (${c.pos}, OVR ${c.ovr}, moral ${c.moral}) bateu na sua porta:\n\n“Coach, tem um minuto? ${motivo}”\n\n${ops.map(o => `• ${o.label}: ${o.desc}`).join('\n')}\n\nResponda até a semana ${prazo}. Ignorar custa ${custoIgnorar(c)} de moral dele e 1 de química.`,
    dataPayload: { pedidoConversa: c.id },
    availableActions: ops.map(o => ({ id: `conv_${o.id}`, label: o.label, kind: 'conversar' as const, playerId: c.id, opcao: o.id })),
  });
}

function quebrar(s: GameState, p: Player, pr: Promessa) {
  const custo = custoQuebra(p, pr.tipo);
  registrarPalavra(s, p, pr.tipo, false);
  p.moral = clampM(p.moral - custo);
  const t = s.teams.find(x => x.id === s.userTeam);
  if (t) t.quimica = Math.max(0, t.quimica - 2);
  anotarMoral(s, p, -custo, pr.tipo === 'snaps' ? 'promessa de titularidade quebrada' : 'promessa de renovação quebrada');
}

/** Toda semana: promessas cumpridas rendem moral; vencidas cobram. */
function verificarPromessas(s: GameState) {
  const resta: Promessa[] = [];
  for (const pr of s.promessas ?? []) {
    const p = s.players.find(x => x.id === pr.pid && x.teamId === s.userTeam);
    if (!p) continue;
    if (pr.tipo === 'snaps') {
      if (p.status === 'TIT') { registrarPalavra(s, p, 'snaps', true); p.moral = clampM(p.moral + 3); anotarMoral(s, p, 3, 'promessa de titularidade cumprida'); continue; }
      if (pr.ano !== s.settings.temporada || s.settings.semana >= pr.prazo) { quebrar(s, p, pr); continue; }
    } else if (p.contrato > pr.contrato) { registrarPalavra(s, p, 'contrato', true); p.moral = clampM(p.moral + 3); anotarMoral(s, p, 3, 'promessa de renovação cumprida'); continue; }
    resta.push(pr);
  }
  s.promessas = resta;
}

/** Fim da temporada: promessa de renovação não cumprida é cobrada. */
export function fecharPromessas(s: GameState) {
  for (const pr of s.promessas ?? []) {
    const p = s.players.find(x => x.id === pr.pid && x.teamId === s.userTeam);
    if (!p) continue;
    if (pr.tipo === 'contrato' && p.contrato <= pr.contrato) quebrar(s, p, pr);
    else if (pr.tipo === 'contrato') { registrarPalavra(s, p, 'contrato', true); p.moral = clampM(p.moral + 3); anotarMoral(s, p, 3, 'promessa de renovação cumprida'); }
  }
  s.promessas = [];
}

/** Pré-temporada: a moral recomeça, então a série semanal também. */
export function novaTemporadaMoral(s: GameState) { s.moralHist = {}; s.statusSemana = {}; s.conversas = {}; s.pedidoConversa = undefined; s.resumos = []; }

/** Anota um acontecimento que mexeu na moral de um jogador seu. */
export function anotarMoral(s: GameState, p: Player | undefined, d: number, txt: string) {
  if (!p || p.teamId !== s.userTeam) return;
  const l = (s.moralEventos ??= []);
  l.push({ pid: p.id, ano: s.settings.temporada, semana: s.settings.semana, txt, d });
  if (l.length > 150) l.splice(0, l.length - 150);
}

/** Fatores do momento que pesam na moral (derivados do estado, sem histórico). */
function fatoresMoral(p: Player): string[] {
  const out: string[] = [];
  if (p.holdout) out.push('em holdout');
  if (p.contrato <= 1 && p.ovr >= 75) out.push('último ano de contrato');
  if (p.status === 'RES' && p.ovr >= 75) out.push('reserva com nota de titular');
  if (p.lesao > 0) out.push(`lesionado (${p.lesao} sem.)`);
  if (p.status === 'TIT' && p.stats.jogos >= 4 && p.moral >= 75) out.push('titular e jogando bem');
  return out;
}

export interface LinhaTermometro { p: Player; hist: number[]; tendencia: number; eventos: EventoMoral[]; post?: string; fatores: string[]; promessa?: Promessa; tende: number }

/** Jogadores do seu elenco ordenados pelo risco: moral baixa ou caindo primeiro. */
export function termometro(s: GameState): LinhaTermometro[] {
  const ev = s.moralEventos ?? [];
  const redes = s.news.filter(n => n.rotulo === 'REDES');
  const ctx = contextoMoral(s, s.userTeam);
  return s.players.filter(p => p.teamId === s.userTeam && p.status !== 'PS').map(p => {
    const hist = s.moralHist?.[p.id] ?? [];
    const tendencia = hist.length >= 1 ? p.moral - hist[Math.max(0, hist.length - 3)] : 0;
    const post = redes.find(n => n.texto.startsWith(p.nome + ' ('))?.texto.replace(/^.*nas redes: /, '');
    const recentes = ev.filter(e => e.pid === p.id && e.ano >= s.settings.temporada - 1).reverse();
    const eventos = recentes.filter((e, i) => recentes.findIndex(x => x.txt === e.txt) === i).slice(0, 3);
    return { p, hist: [...hist, p.moral].slice(-8), tendencia, eventos, post, fatores: fatoresMoral(p), promessa: s.promessas?.find(x => x.pid === p.id), tende: equilibrioMoral(s, p, ctx) };
  }).sort((a, b) => (a.p.moral + Math.min(0, a.tendencia) * 2) - (b.p.moral + Math.min(0, b.tendencia) * 2));
}
