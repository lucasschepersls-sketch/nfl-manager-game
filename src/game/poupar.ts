/**
 * Poupar titulares: com a vaga garantida, quem você escolher descansa nas últimas semanas.
 * Quem fica fora não se machuca, mas o time joga pior. Com a posição travada, a comissão pergunta o que fazer e perder não custa nada.
 * Na semana 18, os rivais com tudo decidido também poupam.
 */
import type { GameState, Player } from './types';
import { emJogo, posicaoTravada, situacaoPlayoffs } from './corrida';
import { andamento, textoIncentivo } from './incentivos';
import { notify } from './messaging';
import { playersOf, teamById } from './season';
import { suspenso } from './suspensao';
import { qtd } from './texto';

export interface Poupados { ano: number; semana: number; ids: string[]; /** a posição já estava travada: perder não pesa */ semRisco?: boolean }
export type ModoPoupar = 'todos' | 'principais' | 'nenhum';
const PRINCIPAIS = 8, TODOS = 99;
const vale = (s: GameState, x: { ano: number; semana: number } | undefined) => !!x && s.settings.fase === 'REG' && x.ano === s.settings.temporada && x.semana === s.settings.semana;
const apto = (p: Player) => p.status !== 'PS' && p.status !== 'IR' && !p.lesao && !p.holdout && !suspenso(p) && p.pos !== 'K' && p.pos !== 'P';

/** Os melhores titulares que têm reserva saudável, um para cada reserva; o quarterback vem primeiro. */
export function candidatos(s: GameState, teamId: string, max = PRINCIPAIS, fica: ReadonlySet<string> = new Set()): Player[] {
  const l = playersOf(s, teamId).filter(apto);
  const vagas = new Map<string, number>(); for (const p of l) if (p.status !== 'TIT') vagas.set(p.pos, (vagas.get(p.pos) ?? 0) + 1);
  const out: Player[] = [];
  for (const p of l.filter(x => x.status === 'TIT' && !fica.has(x.id)).sort((a, b) => (b.pos === 'QB' ? 1 : 0) - (a.pos === 'QB' ? 1 : 0) || b.ovr - a.ovr)) {
    const n = vagas.get(p.pos) ?? 0; if (!n || out.length >= max) continue;
    vagas.set(p.pos, n - 1); out.push(p);
  }
  return out;
}
/** Titulares saudáveis que podem entrar na conta do descanso. */
export const titularesAptos = (s: GameState) => playersOf(s, s.userTeam).filter(p => p.status === 'TIT' && apto(p)).sort((a, b) => b.ovr - a.ovr);

/** Titulares a um jogo bom de bater o bônus do contrato: por padrão seguem em campo. */
export function atrasDeBonus(s: GameState): { p: Player; txt: string }[] {
  return titularesAptos(s).flatMap(p => {
    const inc = p.incentivo; if (!inc || inc.valor <= 0 || inc.tipo === 'probowl') return [];
    const a = andamento(s, p, inc.tipo), falta = a.alvo - a.atual, resta = s.matches.filter(m => m.fase === 'REG' && !m.jogada && (m.casa === p.teamId || m.fora === p.teamId)).length;
    const porJogo = a.alvo === 15 ? 1 : a.atual / Math.max(1, p.stats.jogos) * 1.5;
    return falta > 0 && falta <= porJogo * resta ? [{ p, txt: `${p.nome} (${textoIncentivo(p, inc.tipo)})` }] : [];
  });
}

/** Posição final já definida nesta semana. */
export const travada = (s: GameState): number | null => vale(s, s.vagaTravada) && s.vagaTravada!.teamId === s.userTeam ? s.vagaTravada!.seed : null;
export function podePoupar(s: GameState): boolean {
  const { fase, semana } = s.settings, me = s.userTeam;
  return fase === 'REG' && s.matches.some(m => m.fase === 'REG' && m.rodada === semana && !m.jogada && (m.casa === me || m.fora === me)) && (travada(s) != null || (semana >= 17 && situacaoPlayoffs(s) === 'garantido'));
}
/** Ainda dá para ganhar ou perder a divisão ou a folga. */
export const aindaDisputa = (s: GameState, id = s.userTeam) => travada(s) == null && (emJogo(s).get(id) ?? 0) > 0;
export const estaPoupando = (s: GameState) => vale(s, s.poupar) && !!s.poupar!.ids.length;
const SEM_VAGA = 'Só dá para poupar com a vaga garantida, nas últimas semanas.';
const guardar = (s: GameState, ids: string[]) => { s.poupar = ids.length ? { ano: s.settings.temporada, semana: s.settings.semana, ids, ...(travada(s) != null ? { semRisco: true } : {}) } : undefined; };

export function poupar(s: GameState, modo: ModoPoupar): { ok: boolean; msg: string } {
  if (modo !== 'nenhum' && !podePoupar(s)) return { ok: false, msg: SEM_VAGA };
  const l = modo === 'nenhum' ? [] : candidatos(s, s.userTeam, modo === 'todos' ? TODOS : PRINCIPAIS, new Set(atrasDeBonus(s).map(x => x.p.id)));
  if (modo !== 'nenhum' && !l.length) return { ok: false, msg: 'Nenhum titular tem reserva saudável.' };
  guardar(s, l.map(p => p.id));
  const msg = l.length ? `${qtd(l.length, 'titular descansa', 'titulares descansam')} nesta semana.` : 'Força máxima nesta semana.';
  fecharPergunta(s, msg);
  return { ok: true, msg };
}
/** Um a um: põe ou tira um titular do descanso. Cada um que sai precisa de um reserva saudável da posição. */
export function pouparUm(s: GameState, id: string): { ok: boolean; msg: string } {
  const ids = estaPoupando(s) ? s.poupar!.ids : [], p = titularesAptos(s).find(x => x.id === id);
  if (ids.includes(id)) { guardar(s, ids.filter(x => x !== id)); return { ok: true, msg: `${p?.nome ?? 'O titular'} volta a jogar nesta semana.` }; }
  if (!p || !podePoupar(s)) return { ok: false, msg: p ? SEM_VAGA : 'Esse jogador não é titular nesta semana.' };
  const time = playersOf(s, s.userTeam).filter(x => x.pos === p.pos), reservas = time.filter(x => x.status !== 'TIT' && apto(x)).length;
  if (time.filter(x => ids.includes(x.id)).length >= reservas) return { ok: false, msg: `Não há mais reserva saudável de ${p.pos} para cobrir ${p.nome}.` };
  guardar(s, [...ids, id]); fecharPergunta(s, 'Você escolheu quem descansa um a um.');
  return { ok: true, msg: `${p.nome} descansa nesta semana.` };
}

function fecharPergunta(s: GameState, txt: string) {
  for (const m of s.messages) if (m.dataPayload?.poupar && m.availableActions?.length) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${txt}`; }
}
const ESTREIA = (seed: number) => seed === 1 ? 'Com a folga na primeira rodada, o próximo jogo que vale é só na rodada divisional.' : seed <= 4 ? 'O próximo jogo que vale é o wild card, em casa.' : 'O próximo jogo que vale é o wild card, fora de casa.';
const nomes = (l: string[]) => l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : l[0];

/** Começo de cada semana da reta final: se a posição travou, a comissão mostra as opções. Sem resposta, o time vai completo. */
export function avisarPoupar(s: GameState) {
  for (const m of s.messages) if (m.dataPayload?.poupar && m.availableActions?.length) { m.availableActions = undefined; m.isRead = true; }
  s.vagaTravada = undefined;
  const { fase, semana, temporada: ano } = s.settings; if (fase !== 'REG' || semana < 15 || s.coachFired) return;
  const seed = posicaoTravada(s); if (seed == null) return;
  s.vagaTravada = { ano, semana, teamId: s.userTeam, seed };
  if (!podePoupar(s)) return;
  const t = teamById(s, s.userTeam), bonus = atrasDeBonus(s), fica = new Set(bonus.map(x => x.p.id)), todos = candidatos(s, t.id, TODOS, fica), pr = candidatos(s, t.id, PRINCIPAIS, fica); if (!todos.length) return;
  const sem = titularesAptos(s).filter(p => !fica.has(p.id) && !todos.includes(p)), voltando = todos.filter(p => p.recaida), jogos = s.matches.filter(m => m.fase === 'REG' && !m.jogada && (m.casa === t.id || m.fora === t.id)).length;
  notify(s, { category: 'front_office', priority: 'urgent', sender: 'Comissão técnica', senderIcon: '🛌', subject: `Posição travada: ${seed}º na ${t.conf}. Descansar os titulares?`,
    body: [`O ${t.sigla} termina em ${seed}º na ${t.conf}, aconteça o que acontecer ${jogos > 1 ? `nos ${jogos} jogos que faltam` : 'no último jogo'}. ${ESTREIA(seed)}`,
      `Quem descansa não corre risco de lesão. A chance de vencer cai bastante, mas uma derrota não pesa no vestiário nem no humor do dono.`,
      [`• Descansar todos: ${qtd(todos.length, 'titular fica', 'titulares ficam')} fora.`,
        ...(todos.length > pr.length ? [`• Só os principais: ${nomes(pr.map(p => `${p.nome} (${p.pos})`))}.`] : []),
        ...(voltando.length ? [`• ${nomes(voltando.map(p => p.nome))} ${voltando.length > 1 ? 'voltaram' : 'voltou'} de lesão há pouco: com o descanso, o risco de recaída acaba.`] : []),
        ...(bonus.length ? [`• Seguem em campo, atrás de bônus no contrato: ${nomes(bonus.map(x => x.txt))}.`] : []),
        ...(sem.length ? [`• Seguem em campo, sem reserva saudável: ${nomes(sem.map(p => `${p.nome} (${p.pos})`))}.`] : [])].join('\n'),
      'Dá para escolher um a um na Visão geral. Sem resposta, o time joga completo.'].join('\n\n'),
    dataPayload: { poupar: 1 }, availableActions: [{ id: 'po_todos', label: `Descansar todos (${todos.length})`, kind: 'camp' }, ...(todos.length > pr.length ? [{ id: 'po_principais', label: `Só os ${pr.length} principais`, kind: 'camp' as const }] : []), { id: 'po_nenhum', label: 'Força máxima', kind: 'camp' }] });
}

/** A derrota desta rodada não conta contra ninguém: o time poupou com a posição travada. */
export const derrotaSemPeso = (s: GameState, teamId: string, semana = s.settings.semana) => teamId === s.userTeam && !!s.poupar?.semRisco && s.poupar.ano === s.settings.temporada && s.poupar.semana === semana;
/** Depois do jogo: quem descansou e vinha de lesão chega inteiro aos playoffs. */
export function fecharDescanso(s: GameState, semana: number) {
  const x = s.poupar; if (!x || x.ano !== s.settings.temporada || x.semana !== semana) return;
  for (const p of s.players) if (p.recaida && x.ids.includes(p.id)) p.recaida = undefined;
}

/** Começo da semana 18: os rivais que não têm mais nada a decidir descansam os titulares. */
export function rivaisPoupam(s: GameState) {
  const { fase, semana, temporada: ano } = s.settings; if (fase !== 'REG' || semana !== 18) return;
  const peso = emJogo(s), times = s.teams.filter(t => t.id !== s.userTeam && !peso.get(t.id) && situacaoPlayoffs(s, t.id) === 'garantido');
  s.poupadosIA = { ano, semana, ids: times.flatMap(t => candidatos(s, t.id).map(p => p.id)) };
}
export const rivalPoupa = (s: GameState, teamId: string) => vale(s, s.poupadosIA) && playersOf(s, teamId).some(p => s.poupadosIA!.ids.includes(p.id));

/** Quem entra na súmula: suspensos e poupados aparecem como inativos, em cópia, para o elenco não mudar. */
export function escalaveis(s: GameState, teamId: string): Player[] {
  const x = teamId === s.userTeam ? s.poupar : s.poupadosIA, l = playersOf(s, teamId);
  const fora = new Set(vale(s, x) ? x!.ids : []), oficial = s.settings.fase !== 'PRE';
  return l.map(p => fora.has(p.id) || p.holdout || (oficial && suspenso(p)) ? { ...p, status: 'PS' as const } : p);
}
