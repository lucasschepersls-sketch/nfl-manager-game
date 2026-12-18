/* Trocas entre times da IA: durante a temporada (até o deadline) e no início do draft. */
import { addEvento } from './eventos';
import { addChurn } from './franchise';
import { publishNews } from './messaging';
import { ALVO_POS } from './offseason';
import type { Rng } from './rng';
import { capUsed, playersOf, teamById } from './season';
import { playerValue, TRADE_DEADLINE_WEEK } from './trades';
import type { GameState, Player, Pos } from './types';

const ativos = (s: GameState, teamId: string) => playersOf(s, teamId).filter(p => p.status !== 'PS');
const melhorNaPos = (s: GameState, teamId: string, pos: Pos) =>
  Math.max(0, ...ativos(s, teamId).filter(p => p.pos === pos).map(p => p.ovr));

/** Reserva bom numa posição com sobra: candidato a ser trocado. */
function excedente(s: GameState, teamId: string): Player[] {
  const out: Player[] = [];
  const lista = ativos(s, teamId);
  for (const pos of Object.keys(ALVO_POS) as Pos[]) {
    if (pos === 'K' || pos === 'P' || pos === 'QB') continue;
    const naPos = lista.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr);
    if (naPos.length <= ALVO_POS[pos]) continue;
    const reserva = naPos.find(p => p.status !== 'TIT' && p.ovr >= 66 && !p.holdout && p.lesao === 0);
    if (reserva) out.push(reserva);
  }
  return out;
}

function mover(s: GameState, p: Player, para: string) {
  const de = p.teamId!;
  addEvento(p, s.settings.temporada, `Trocado de ${teamById(s, de).sigla} para ${teamById(s, para).sigla}`);
  p.teamId = para; p.status = 'RES'; p.anosNoTime = 0;
}

/** Uma troca jogador↔jogador entre dois times da IA, quando cada um cobre a carência do outro. */
export function aiAiTrade(s: GameState, rng: Rng): string | null {
  if (s.settings.fase !== 'REG' || s.settings.semana > TRADE_DEADLINE_WEEK) return null;
  const ias = s.teams.filter(t => t.id !== s.userTeam);
  for (let tent = 0; tent < 12; tent++) {
    const a = rng.pick(ias);
    const ofertaA = excedente(s, a.id);
    if (!ofertaA.length) continue;
    const pa = rng.pick(ofertaA);
    // B precisa da posição de pa e tem sobra onde A está fraco
    const cands = ias.filter(b => b.id !== a.id && melhorNaPos(s, b.id, pa.pos) < pa.ovr - 2);
    for (const b of rng.shuffle([...cands])) {
      const pb = excedente(s, b.id).find(x => x.pos !== pa.pos && melhorNaPos(s, a.id, x.pos) < x.ovr - 2
        && Math.abs(playerValue(x) - playerValue(pa)) <= Math.max(6, playerValue(pa) * 0.2));
      if (!pb) continue;
      const deltaA = pb.salario - pa.salario;
      if (capUsed(s, a.id) + deltaA > s.settings.cap || capUsed(s, b.id) - deltaA > s.settings.cap) continue;
      mover(s, pa, b.id); mover(s, pb, a.id);
      addChurn(s, a.id, 6); addChurn(s, b.id, 6);
      const txt = `${a.sigla} envia ${pa.nome} (${pa.pos}, OVR ${pa.ovr}) para ${b.sigla} por ${pb.nome} (${pb.pos}, OVR ${pb.ovr}).`;
      s.tradeLog.unshift({ id: Date.now() + Math.floor(rng.next() * 999), temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase, a: a.id, b: b.id, aGives: `${pa.nome} (${pa.pos})`, bGives: `${pb.nome} (${pb.pos})`, aceita: true });
      publishNews(s, 'TRADE', txt, { teamIds: [a.id, b.id] });
      return txt;
    }
  }
  return null;
}

/** No início do draft, 0 a 2 times da IA sobem na 1ª rodada entregando a escolha + a de 2ª rodada. */
export function aiDraftDayTrades(s: GameState, rng: Rng): string[] {
  const d = s.draftState;
  if (!d) return [];
  const out: string[] = [];
  const slotOf = (id: string) => s.teams.findIndex(t => t.id === id);
  const n = rng.chance(0.35) ? 2 : rng.chance(0.5) ? 1 : 0;
  for (let k = 0; k < n; k++) {
    const alvoIdx = rng.int(2, 9);
    const sobeIdx = rng.int(alvoIdx + 3, Math.min(24, alvoIdx + 12));
    const cAlvo = s.pickOwners[0][slotOf(d.order[alvoIdx])];
    const cSobe = s.pickOwners[0][slotOf(d.order[sobeIdx])];
    if (!cAlvo || !cSobe || cAlvo.owner === s.userTeam || cSobe.owner === s.userTeam || cAlvo.owner === cSobe.owner || cAlvo.consumed || cSobe.consumed) continue;
    const quem = cSobe.owner, desce = cAlvo.owner;
    const r2 = s.pickOwners[1].find(c => c.owner === quem && !c.consumed);
    if (!r2) continue;
    cAlvo.from ??= cAlvo.owner; cAlvo.owner = quem;
    cSobe.from ??= cSobe.owner; cSobe.owner = desce;
    r2.from ??= r2.owner; r2.owner = desce;
    const txt = `${teamById(s, quem).sigla} sobe para a escolha #${alvoIdx + 1}; ${teamById(s, desce).sigla} fica com a #${sobeIdx + 1} e uma de 2ª rodada.`;
    publishNews(s, 'DRAFT · TROCA', txt, { teamIds: [quem, desce] });
    s.tradeLog.unshift({ id: Date.now() + k, temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase, a: quem, b: desce, aGives: `R1.${sobeIdx + 1} + R2`, bGives: `R1.${alvoIdx + 1}`, aceita: true });
    out.push(txt);
  }
  return out;
}
