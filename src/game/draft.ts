/* Draft: contratação de olheiros e escolhas (IA e usuário), extraído de season.ts. */
import { PESO_VAZADO } from './blefe';
import { PESO_RUMOR } from './rumores';
import { PESO_VISITA_IA, aplicarEncaixe } from './visitas';
import { pesoFicha } from './ficha';
import { personalidade, type Personalidade } from './personalidade';
import { escolhaDoPlano } from './planoDraft';
import { boardOrdenado } from './scouting';
import type { GameState, Player } from './types';
import { Rng, newSeed } from './rng';
import { genName, rookieSalary, rookieScale } from './data';
import { draftValue, logPick, overallPick, pickOwnerAt, POS_DRAFT_BONUS, roundSize } from './livedraft';
import { addEvento } from './offseason';
import { applyDraftSurprise, scoutBudgetMaxFor } from './scouting';
import { sendDraftMessage } from './messaging';
import { addChurn, adjustReputation, teamChemistry } from './franchise';
import { makeContract } from './contracts';
import { capUsed, fmtM, playersOf, pushNews, teamById } from './season';
export const SCOUT_HIRE_COST = 3.5; // $M por temporada
export function hireScoutStaff(s: GameState): { ok: boolean; msg: string } {
  const t = teamById(s, s.userTeam);
  if (t.dinheiro < SCOUT_HIRE_COST)
    return { ok: false, msg: `Caixa insuficiente: olheiro extra custa ${fmtM(SCOUT_HIRE_COST)}/ano.` };
  const myStaff = s.staff.filter(x => x.teamId === t.id);
  const extras = myStaff.filter(x => x.funcao === 'Olheiro Extra').length;
  if (extras >= 3) return { ok: false, msg: 'Limite de 3 olheiros extras atingido.' };
  t.dinheiro = Math.round((t.dinheiro - SCOUT_HIRE_COST) * 10) / 10;
  s.staff.push({
    id: `st${Date.now()}${Math.floor(Math.random() * 999)}`, teamId: t.id,
    nome: genName(new Rng(newSeed())), funcao: 'Olheiro Extra', nivel: 3,
    experiencia: 8, salario: SCOUT_HIRE_COST, bonus: 0, contrato: 2, moral: 70,
  });
  s.scoutBudgetMax = scoutBudgetMaxFor(s.staff.filter(x => x.teamId === t.id));
  s.scoutBudget += 2;
  pushNews(s, 'SCOUTING', `${t.sigla} contrata olheiro extra por ${fmtM(SCOUT_HIRE_COST)}/ano. Budget de scouting +2.`);
  return { ok: true, msg: `Olheiro extra contratado! Budget agora é ${s.scoutBudget} ponto(s).` };
}

/* ---------- draft ---------- */
/** Adiciona um prospecto ao time, aplicando a surpresa de combine (se houver). */
function commitPick(s: GameState, p: Player, teamId: string, rng: Rng): string | null {
  s.draftClass = s.draftClass.filter(x => x.id !== p.id);
  p.teamId = teamId; p.status = 'RES'; p.contrato = 4; p.salario = rookieSalary(p.ovr);
  p.draftedBy = teamId;
  if (teamId === s.userTeam) aplicarEncaixe(s, p);
  const d = s.draftState;
  if (d) {
    const n = overallPick(d);
    // contrato de novato: 4 anos pela escala da escolha, 1ª rodada totalmente garantida
    p.salario = Math.round(rookieScale(n) * s.settings.inflacao * 10) / 10;
    p.contract = makeContract({ years: 4, base: p.salario, bonus: 0, structure: 'BALANCED' });
    p.contract.capHits = Array(4).fill(p.salario);
    if (d.round === 1) { p.contract.guaranteedSalaryByYear = Array(4).fill(p.salario); p.contract.guaranteed = Math.round(p.salario * 4 * 10) / 10; }
    p.draft = { ano: s.settings.temporada, round: d.round, pick: n, teamId };
    addEvento(p, s.settings.temporada, `Draftado por ${teamById(s, teamId).sigla} · R${d.round}, escolha #${n}`);
  }
  s.players.push(p);
  return applyDraftSurprise(p, rng);
}

/** GMs evitam explosivos e gostam de líderes: pesa menos que o talento, mas desempata. */
const GOSTO_IA: Record<Personalidade, number> = { lider: 3, explosivo: -4, mercenario: -1, reservado: 0, equilibrado: 0 };
export function aiPickFor(s: GameState, teamId: string, ruido = 6): Player | null {
  if (!s.draftClass.length) return null;
  const roster = playersOf(s, teamId);
  const need = (pos: Player['pos']) => {
    const n = roster.filter(p => p.pos === pos && (p.status !== 'PS' && p.status !== 'IR')).length;
    return n <= 1 ? 2 : n <= 3 ? 1 : 0;
  };
  const bpa = s.draftState!.round <= 2;
  const round = s.draftState!.round;
  const scored = s.draftClass.map(p => ({
    p,
    // Kickers e punters quase sempre saem no fim do draft; exceções seguem possíveis para talentos raríssimos.
    // rodadas 1–2: board de consenso (talento + peso da posição nos drafts reais); depois, necessidade pesa mais
    score: (bpa ? draftValue(p) : p.pot * 0.4 + p.ovr * 0.3 + POS_DRAFT_BONUS[p.pos] * 0.5 + need(p.pos) * 22 - pesoFicha(p))
      + GOSTO_IA[personalidade(p)]
      + (p.scout?.visitasIA?.includes(teamId) ? PESO_VISITA_IA : 0)
      + (p.scout?.vazado && teamId !== s.userTeam ? PESO_VAZADO : 0)
      + (s.rumores?.some(r => r.verdade && r.pid === p.id && r.teamId === teamId) ? PESO_RUMOR : 0)
      - ((p.pos === 'K' || p.pos === 'P') ? (round <= 3 ? 60 : round <= 5 ? 34 : 8) : 0)
      + Math.min(10, (p.scout?.aiHeat ?? 0) * 0.8) + Math.random() * ruido,
  })).sort((a, b) => b.score - a.score);
  return scored[0].p;
}

/** Quem ligou para subir pega o jogador que veio buscar. */
function alvoCombinado(s: GameState, teamId: string): Player | undefined {
  const a = s.draftState!.alvoLigacao; if (a?.teamId !== teamId) return undefined;
  s.draftState!.alvoLigacao = undefined;
  return s.draftClass.find(p => p.id === a.playerId);
}
/** Avança a escolha da IA até chegar na vez do usuário (ou fim). */
function runAiPicks(s: GameState, untilUser: boolean, rng: Rng, max = 400) {
  const d = s.draftState!;
  let guard = 0;
  while (!d.done && guard++ < max && s.draftClass.length) {
    const teamId = pickOwnerAt(s, d.round, d.pick);
    if (untilUser && teamId === s.userTeam) break;
    // nas suas escolhas, a IA segue o seu board antes do próprio critério
    const pick = (teamId === s.userTeam ? escolhaDoPlano(s)?.p ?? boardOrdenado(s)[0] : undefined) ?? alvoCombinado(s, teamId) ?? aiPickFor(s, teamId);
    if (!pick) { d.done = true; break; }
    logPick(s, teamId, pick);
    commitPick(s, pick, teamId, rng);
    d.pick++;
    if (d.pick >= roundSize(d, d.round)) {
      d.pick = 0; d.round++;
      if (d.round > 7) { d.done = true; pushNews(s, 'DRAFT', `Draft ${s.settings.temporada + 1} encerrado após 7 rodadas.`); }
    }
  }
}

function advanceDraft(s: GameState, live = false) {
  const d = s.draftState!;
  if (!s.draftClass.length) { d.done = true; return; }
  d.pick++;
  if (d.pick >= roundSize(d, d.round)) {
    d.pick = 0; d.round++;
    if (d.round > 7) { d.done = true; pushNews(s, 'DRAFT', `Draft ${s.settings.temporada + 1} encerrado após 7 rodadas.`); return; }
  }
  if (!live) runAiPicks(s, true, new Rng(newSeed()));
}

/** Draft ao vivo: uma escolha da IA por vez. */
export function draftStep(s: GameState) {
  const d = s.draftState;
  if (!d || d.done) return;
  runAiPicks(s, true, new Rng(newSeed()), 1);
}

export function userDraftPick(s: GameState, playerId: string, live = false): { ok: boolean; msg: string } {
  const d = s.draftState;
  if (!d || d.done) return { ok: false, msg: 'O draft não está em andamento.' };
  if (pickOwnerAt(s, d.round, d.pick) !== s.userTeam) return { ok: false, msg: 'Não é a sua escolha.' };
  const p = s.draftClass.find(x => x.id === playerId);
  if (!p) return { ok: false, msg: 'Prospecto indisponível.' };
  const ativos = playersOf(s, s.userTeam).filter(x => (x.status !== 'PS' && x.status !== 'IR')).length;
  if (ativos >= 53) return { ok: false, msg: 'Elenco cheio (53). Dispense alguém antes de draftar.' };
  const capBefore = s.settings.cap - capUsed(s, s.userTeam);
  const chemBefore = teamChemistry(s, s.userTeam).score;
  const rng = new Rng(newSeed());
  const round = d.round;
  logPick(s, s.userTeam, p);
  const surprise = commitPick(s, p, s.userTeam, rng);
  addChurn(s, s.userTeam, 3);   // novato entra no vestiário — leve ajuste de química
  const reputation = adjustReputation(s, s.userTeam, p.pot >= 88 ? 1 : 0);
  const capAfter = s.settings.cap - capUsed(s, s.userTeam);
  const chemAfter = teamChemistry(s, s.userTeam).score;
  pushNews(s, 'DRAFT', `Rodada ${round}: você escolhe ${p.nome} (${p.pos}, OVR ${p.ovr}, POT ${p.pot}). Cap livre: ${fmtM(capBefore)} → ${fmtM(capAfter)}; química: ${chemBefore} → ${chemAfter}; reputação ${reputation.before} → ${reputation.after}.`);
  sendDraftMessage(s, round, p.nome, p.pos, p.scout?.college ?? 'universidade');
  if (surprise) pushNews(s, 'COMBINE', surprise);
  advanceDraft(s, live);
  return { ok: true, msg: surprise ? `${p.nome} draftado! ${surprise}` : `${p.nome} draftado!` };
}

export function autoDraftUntilUser(s: GameState) {
  const d = s.draftState;
  if (!d || d.done) return;
  runAiPicks(s, true, new Rng(newSeed()));
}
export function autoDraftAll(s: GameState) {
  const d = s.draftState;
  if (!d || d.done) return;
  runAiPicks(s, false, new Rng(newSeed()));
  d.done = true;
}

