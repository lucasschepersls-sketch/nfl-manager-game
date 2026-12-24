/**
 * Treino conjunto: na pré-temporada, dois dias de treino com um dos adversários da semana.
 * Os jovens evoluem mais, e mais ainda contra um time forte, mas alguém pode se machucar ou brigar.
 */
import type { GameState, Player } from './types';
import { notify, publishNews } from './messaging';
import { playersOf, teamById, teamStrength } from './season';
import { setPlayerOvr } from './realRosters';
import { clamp, type Rng } from './rng';

export interface Conjunto { ano: number; /** adversário escolhido e a semana em que ele visita */ com?: string; semana?: number; feito?: boolean }
const LESAO = 0.15, BRIGA = 0.22, MULTA = 0.2, MAX_EVOLUI = 3;

const jogoPre = (s: GameState, semana: number) => s.matches.find(m => m.fase === 'PRE' && m.rodada === semana && !m.jogada && (m.casa === s.userTeam || m.fora === s.userTeam));
/** Chance de cada jovem subir um ponto: treinar com um time melhor rende mais. */
export const chanceDeEvoluir = (s: GameState, meu: string, dele: string) => clamp(0.12 + (teamStrength(s, dele) - teamStrength(s, meu)) * 0.01, 0.07, 0.2);
const jovens = (s: GameState, id: string) => playersOf(s, id).filter(p => p.idade <= 25 && p.pot > p.ovr && !p.lesao && p.status !== 'IR' && !p.holdout);

function evoluir(s: GameState, meu: string, dele: string, rng: Rng, max: number): Player[] {
  const c = chanceDeEvoluir(s, meu, dele), l = rng.shuffle(jovens(s, meu)).filter(() => rng.chance(c)).slice(0, max);
  for (const p of l) setPlayerOvr(p, p.ovr + 1);
  return l;
}

/** Abertura do camp: convida um dos dois adversários da pré-temporada. */
export function convidarConjunto(s: GameState) {
  const ano = s.settings.temporada; if (s.conjunto?.ano === ano) return;
  s.conjunto = { ano };
  const ops = [1, 2].flatMap(w => { const m = jogoPre(s, w); return m ? [{ w, t: teamById(s, m.casa === s.userTeam ? m.fora : m.casa) }] : []; });
  if (ops[1]?.t === ops[0]?.t) ops.length = Math.min(ops.length, 1);
  if (!ops.length) return;
  const rende = (id: string) => { const c = chanceDeEvoluir(s, s.userTeam, id); return c >= 0.15 ? 'rende muito' : c >= 0.11 ? 'rende bem' : 'rende pouco'; };
  notify(s, { category: 'training', priority: 'normal', sender: 'Comissão técnica', senderIcon: '🏈', subject: 'Treino conjunto: convidar um adversário?',
    body: `Dois dias de treino com outro time ajudam os jovens (até 25 anos) a evoluir. Quanto melhor o adversário, mais rende.\n\n${ops.map(o => `• ${o.t.cidade} ${o.t.nome}, semana ${o.w}: ${rende(o.t.id)}`).join('\n')}\n\nRiscos: 15% de alguém se machucar por 1 a 3 semanas e 22% de sair briga, com multa e −1 de moral. Sem resposta, o time treina sozinho.`,
    dataPayload: { conjunto: 1 }, availableActions: [...ops.map(o => ({ id: `cj_${o.w}`, label: `Treinar com o ${o.t.sigla}`, kind: 'camp' as const })), { id: 'cj_nao', label: 'Treinar sozinho', kind: 'camp' as const }] });
}

const fechar = (s: GameState, txt: string) => { const m = s.messages.find(x => x.dataPayload?.conjunto && x.availableActions?.length); if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${txt}`; } };
export function responderConjunto(s: GameState, id: string): { ok: boolean; msg: string } {
  const c = s.conjunto, w = Number(id.slice(3));
  if (!c || c.ano !== s.settings.temporada || s.settings.fase !== 'PRE' || c.com) return { ok: false, msg: 'Esse assunto já se encerrou.' };
  if (id === 'cj_nao') { const txt = 'O time treina sozinho nesta pré-temporada.'; fechar(s, txt); return { ok: true, msg: txt }; }
  const m = w >= s.settings.semana ? jogoPre(s, w) : undefined; if (!m) return { ok: false, msg: 'Essa semana já passou.' };
  const t = teamById(s, m.casa === s.userTeam ? m.fora : m.casa); c.com = t.id; c.semana = w;
  const txt = `Treino conjunto com o ${t.cidade} ${t.nome} marcado para a semana ${w}.`; fechar(s, txt); return { ok: true, msg: txt };
}

/** Semana de pré-temporada: roda o seu treino conjunto e os dos outros times. */
export function semanaDeConjunto(s: GameState, rng: Rng) {
  const { temporada: ano, semana } = s.settings, c = s.conjunto;
  // os rivais também treinam juntos, para a liga evoluir no mesmo ritmo
  for (const m of s.matches.filter(x => x.fase === 'PRE' && x.rodada === semana)) for (const [a, b] of [[m.casa, m.fora], [m.fora, m.casa]]) if (a !== s.userTeam && rng.chance(0.45)) evoluir(s, a, b, rng, 2);
  if (semana >= 2 && !c?.com) fechar(s, 'A pré-temporada acabou sem treino conjunto.');
  if (!c?.com || c.ano !== ano || c.feito || c.semana !== semana) return;
  c.feito = true;
  const eu = teamById(s, s.userTeam), op = teamById(s, c.com), subiu = evoluir(s, eu.id, op.id, rng, MAX_EVOLUI), linhas: string[] = [];
  linhas.push(subiu.length ? `Quem mais cresceu: ${subiu.map(p => `${p.nome} (${p.pos}, OVR ${p.ovr - 1} → ${p.ovr})`).join(', ')}.` : 'Ninguém subiu de nota desta vez.');
  const d = s.camp && !s.camp.encerrado ? s.camp.disputas[0] : undefined;
  if (d) {
    const desafiante = rng.chance(0.5), p = s.players.find(x => x.id === (desafiante ? d.desafianteId : d.titularId) && x.teamId === eu.id);
    if (p) { d.placar = clamp(d.placar + (desafiante ? 12 : -12), -100, 100); linhas.push(`${p.nome} ganhou terreno na disputa de ${d.pos}.`); }
  }
  if (rng.chance(LESAO)) {
    const p = rng.pick(playersOf(s, eu.id).filter(x => !x.lesao && x.status !== 'IR' && x.status !== 'PS' && !x.holdout));
    if (p) { p.lesao = p.lesaoTotal = rng.int(1, 3); p.lesaoTipo = 'Contusão no treino conjunto'; linhas.push(`${p.nome} (${p.pos}) se machucou e fica fora por ${p.lesao} semana${p.lesao > 1 ? 's' : ''}.`); }
  }
  if (rng.chance(BRIGA)) {
    eu.dinheiro = Math.round((eu.dinheiro - MULTA) * 100) / 100; eu.moral = clamp(eu.moral - 1, 0, 100);
    linhas.push('O treino terminou em briga: multa de $0,2M e −1 de moral.');
    publishNews(s, 'BRIGA NO TREINO', `${eu.sigla} e ${op.sigla} trocam empurrões no treino conjunto, e a liga multa os dois times.`, { teamIds: [eu.id, op.id] });
  }
  notify(s, { category: 'training', priority: 'normal', sender: 'Comissão técnica', senderIcon: '🏈', subject: `Treino conjunto com o ${op.sigla}: ${subiu.length ? `${subiu.length} ${subiu.length > 1 ? 'jovens evoluíram' : 'jovem evoluiu'}` : 'como foi'}`, body: linhas.join('\n') });
}
