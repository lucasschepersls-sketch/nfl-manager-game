/**
 * Despedida: veterano importante avisa na reta final que vai parar. O último jogo em casa da
 * tabela vira a homenagem (não há jogo extra); se o time for aos playoffs, a carreira segue até lá.
 */
import type { GameState, Match, Player } from './types';
import { notify, publishNews } from './messaging';
import { addEvento } from './eventos';
import { PICO_POS, playersOf, teamById } from './season';
import { computeStandings } from './tiebreakers';
import { anotarMoral } from './termometro';
import { Rng, clamp } from './rng';
import { emImpasse, encerrarImpasse } from './holdout';

export interface Despedida { ano: number; estado: 'anunciada' | 'feita' }
/** semana em que as decisões são anunciadas (depois do prazo de trocas) */
const SEMANA_ANUNCIO = 10;
/** parte da chance de aposentadoria que é avisada antes; o resto continua sendo surpresa de fim de ano */
const AVISA = 0.6;

/** Chance de parar ao fim da temporada, pela idade que vai completar (corrigida pela posição). */
export function chanceDeParar(p: Pick<Player, 'pos' | 'ovr'>, idade: number): number {
  // quem ainda joga em alto nível adia a decisão em até 3 anos; QB, K e P já têm carreira longa pela posição
  const auge = p.pos === 'QB' || p.pos === 'K' || p.pos === 'P' ? 0 : clamp((p.ovr - 78) / 4, 0, 3);
  const ef = idade - (idade > 26 ? PICO_POS[p.pos] - 29 : 0) - auge;
  return ef >= 32 ? Math.min(1, (ef - 31) * 0.12 + (p.ovr < 70 ? 0.18 : 0)) : 0;
}
const marcante = (p: Player) => (p.careerProBowls ?? 0) > 0 || p.ovr >= 78;
export const vaiParar = (s: GameState, p: Player) => p.despedida?.ano === s.settings.temporada;

/** Chance no fechamento da temporada: quem avisou para, quem aceitou ficar não para, o resto segue a conta de sempre. */
export function chanceNoFim(s: GameState, p: Player, base: number): number {
  if (vaiParar(s, p)) return 1;
  if (p.maisUmAno === s.settings.temporada) return 0;
  if (!s.despedidas || s.despedidas !== s.settings.temporada || !marcante(p)) return base;
  return (1 - AVISA) * base / (1 - AVISA * base);   // mantém a mesma taxa total de aposentadorias
}

/** O último jogo em casa da temporada regular (os jogos fora dos EUA não contam). */
export const ultimoEmCasa = (s: GameState, teamId: string): Match | undefined =>
  s.matches.filter(m => m.fase === 'REG' && m.casa === teamId && !m.sede).sort((a, b) => b.rodada - a.rodada)[0];
/** Quem se despede nesta partida (diante da própria torcida). */
export const despedidasDoJogo = (s: GameState, m: Match): Player[] =>
  m.fase !== 'REG' || ultimoEmCasa(s, m.casa)?.id !== m.id ? [] : s.players.filter(p => p.teamId === m.casa && vaiParar(s, p) && p.despedida!.estado === 'anunciada').sort((a, b) => b.ovr - a.ovr);

/** Chance (em %) de o veterano aceitar jogar mais um ano: pesa o moral dele e a campanha. */
function chanceDeFicar(s: GameState, p: Player): number {
  const r = computeStandings(s).get(p.teamId!);
  return Math.round(clamp(20 + (p.moral - 60) * 0.6 + ((r?.winPct ?? 0.5) - 0.5) * 40 + (p.careerChampionships ? 0 : 8), 5, 60));
}

/** Na semana 10, quem vai parar avisa. */
export function anunciarDespedidas(s: GameState, rng: Rng) {
  const { fase, semana, temporada } = s.settings;
  if (fase !== 'REG' || semana < SEMANA_ANUNCIO || semana > 15 || s.despedidas === temporada) return;
  s.despedidas = temporada;
  for (const p of s.players) {
    if (!p.teamId || p.status === 'PS' || !marcante(p) || p.maisUmAno === temporada || !rng.chance(chanceDeParar(p, p.idade + 1) * AVISA)) continue;
    p.despedida = { ano: temporada, estado: 'anunciada' };
    const meu = p.teamId === s.userTeam, t = teamById(s, p.teamId), impasse = emImpasse(p);
    encerrarImpasse(s, p, 'vai se aposentar');   // quem para no fim do ano não tem mais o que negociar
    if (meu || p.ovr >= 86 || (p.careerProBowls ?? 0) >= 3) publishNews(s, 'ÚLTIMA TEMPORADA', `${p.nome} (${p.pos}, ${p.idade} anos) avisou ao ${t.sigla} que para no fim da temporada.`, { teamIds: [t.id] });
    if (!meu) continue;
    const m = ultimoEmCasa(s, t.id), op = m && !m.jogada ? teamById(s, m.fora) : null, pct = chanceDeFicar(s, p);
    notify(s, { category: 'front_office', priority: 'normal', sender: p.nome, senderIcon: '👋', subject: `${p.nome} vai se aposentar no fim da temporada`,
      body: `${p.nome} (${p.pos}, ${p.idade} anos, OVR ${p.ovr}) quer parar quando a temporada acabar.${impasse ? ' Com isso, a disputa por contrato novo acabou, e ele volta ao time.' : ''}${op ? `\n\nA despedida diante da torcida é na semana ${m!.rodada}, contra ${op.cidade} ${op.nome}, o último jogo em casa da tabela. Se o time for aos playoffs, a carreira segue até a eliminação ou o título.` : ''}\n\nVocê pode pedir mais um ano uma única vez. Chance de aceitar: ${pct}%.`,
      dataPayload: { despedida: p.id }, availableActions: [{ id: 'dp_ok', label: 'Respeitar a decisão', kind: 'despedida', playerId: p.id, segurar: false }, { id: 'dp_mais', label: `Pedir mais um ano (${pct}%)`, kind: 'despedida', playerId: p.id, segurar: true }] });
  }
}

/** Sua resposta ao anúncio. */
export function responderDespedida(s: GameState, playerId: string, pedir: boolean, rng: Rng): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId), m = s.messages.find(x => x.dataPayload?.despedida === playerId && x.availableActions?.length);
  if (!p || p.teamId !== s.userTeam || !vaiParar(s, p) || !m) return { ok: false, msg: 'Esse assunto já se encerrou.' };
  const fecha = (txt: string) => { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${txt}`; return { ok: true, msg: txt }; };
  if (!pedir) return fecha(`${p.nome} agradece. A homenagem está marcada.`);
  if (!rng.chance(chanceDeFicar(s, p) / 100)) return fecha(`${p.nome} ouviu o pedido, mas a decisão está tomada.`);
  p.despedida = undefined; p.maisUmAno = s.settings.temporada;
  publishNews(s, 'MAIS UM ANO', `${p.nome} (${p.pos}) mudou de ideia e joga mais uma temporada.`, { teamIds: [p.teamId] });
  return fecha(`${p.nome} aceitou jogar mais um ano.`);
}

/** Depois da rodada: homenagem a quem jogou a última em casa. */
export function homenagear(s: GameState, m: Match) {
  const l = despedidasDoJogo(s, m); if (!l.length) return;
  const t = teamById(s, m.casa), meu = t.id === s.userTeam, venceu = (m.placarCasa ?? 0) > (m.placarFora ?? 0);
  for (const p of l) {
    p.despedida!.estado = 'feita'; addEvento(p, s.settings.temporada, `Despedida diante da torcida do ${t.sigla}`);
    const d = Math.min(10, 95 - p.moral); if (d > 0) { p.moral += d; if (meu) anotarMoral(s, p, d, 'homenagem na despedida'); }
    if (meu || p.ovr >= 86 || (p.careerProBowls ?? 0) >= 3) publishNews(s, 'DESPEDIDA', `${t.estadioNome} de pé para ${p.nome}: último jogo em casa ${venceu ? 'com vitória' : m.placarCasa === m.placarFora ? 'com empate' : 'com derrota'}, ${m.placarCasa} a ${m.placarFora}.`, { teamIds: [t.id] });
  }
  if (!meu) return;
  t.moral = clamp(t.moral + 2, 0, 100); t.quimica = clamp((t.quimica ?? 65) + 1, 0, 100);
  for (const c of playersOf(s, t.id)) if (!l.includes(c) && l.some(p => p.pos === c.pos)) c.moral = clamp(c.moral + 2, 0, 95);
}
