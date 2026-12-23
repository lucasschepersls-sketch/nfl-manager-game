/** Vestiário antes do jogo e decisões sobre jogadores lesionados. */
import type { AttrKey, GameState, Player } from './types';
import { OVR_WEIGHTS, computeOvr } from './data';
import { clamp, type Rng } from './rng';

export type LockerTalk = 'motivar' | 'cobrar' | 'calma';

export const LOCKER_INFO: Record<LockerTalk, { label: string; desc: string }> = {
  motivar: { label: 'Discurso motivador', desc: 'Sobe a moral; rende mais quando o time está para baixo.' },
  cobrar: { label: 'Cobrar o elenco', desc: 'Depois de derrota acorda o time; depois de vitória irrita; depois de empate pouco muda.' },
  calma: { label: 'Manter a calma', desc: 'Pouca moral, mais entrosamento: bom antes de jogo grande.' },
};

export const weekKey = (s: GameState) => `${s.settings.temporada}-${s.settings.fase}-${s.settings.semana}`;

function lastUserGame(s: GameState) {
  // as partidas ficam em ordem: pré-temporada, temporada regular, playoffs
  const jogos = s.matches.filter(m => m.jogada && (m.casa === s.userTeam || m.fora === s.userTeam));
  return jogos[jogos.length - 1] ?? null;
}

/** Conversa da semana. Vale uma vez por semana e já entra na partida seguinte. */
export function lockerTalk(s: GameState, talk: LockerTalk): { ok: boolean; msg: string } {
  const t = s.teams.find(x => x.id === s.userTeam)!;
  if (t.vestiario === weekKey(s)) return { ok: false, msg: 'Você já falou com o vestiário nesta semana.' };
  const last = lastUserGame(s);
  const saldo = last ? (last.placarCasa! - last.placarFora!) * (last.casa === s.userTeam ? 1 : -1) : null;
  const antes = { moral: t.moral, quimica: t.quimica };
  if (talk === 'motivar') t.moral = clamp(t.moral + (t.moral < 55 ? 5 : t.moral < 70 ? 3 : 1), 25, 95);
  if (talk === 'cobrar') {
    if (saldo !== null && saldo < 0) { t.moral = clamp(t.moral + 5, 25, 95); t.quimica = clamp(t.quimica - 1, 0, 100); }
    else if (saldo === 0) t.moral = clamp(t.moral + 1, 25, 95);   // empate não é derrota nem vitória
    else { t.moral = clamp(t.moral - 3, 25, 95); t.quimica = clamp(t.quimica - 2, 0, 100); }
  }
  if (talk === 'calma') { t.moral = clamp(t.moral + 1, 25, 95); t.quimica = clamp(t.quimica + 2, 0, 100); }
  t.vestiario = weekKey(s);
  const d = (v: number) => (v > 0 ? `+${v}` : String(v));
  return { ok: true, msg: `${LOCKER_INFO[talk].label}: moral ${d(t.moral - antes.moral)}, química ${d(t.quimica - antes.quimica)}.` };
}

/* ---------- jogar no sacrifício ---------- */
const PENALTY = 6;

/** Quem pode jogar no sacrifício: lesão leve, de até 3 semanas. */
export const canPlayThrough = (p: Player) => p.lesao > 0 && p.lesao <= 3 && !p.sacrificio;

/** O jogador entra em campo nesta semana, com as qualidades físicas reduzidas e risco de agravar. */
export function playThroughPain(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId);
  if (!p || p.teamId !== s.userTeam || !canPlayThrough(p)) return { ok: false, msg: 'Este jogador não pode jogar no sacrifício.' };
  const keys = Array.from(new Set<AttrKey>(['velocidade', 'resistencia', ...OVR_WEIGHTS[p.pos].slice(0, 2).map(([k]) => k)]));
  const penal: Partial<Record<AttrKey, number>> = {};
  for (const k of keys) { const v = Math.min(PENALTY, p.attrs[k] - 20); p.attrs[k] -= v; penal[k] = v; }
  p.sacrificio = { semanas: p.lesao, tipo: p.lesaoTipo ?? 'lesão', penal, risco: riskOf(p.lesao) };
  p.lesao = 0;
  p.ovr = computeOvr(p.pos, p.attrs);
  p.moral = clamp(p.moral + 2, 25, 95);
  return { ok: true, msg: `${p.nome} joga no sacrifício: −${PENALTY} no físico e ${Math.round(p.sacrificio.risco * 100)}% de risco de agravar.` };
}

export const riskOf = (semanas: number) => (semanas >= 3 ? 0.45 : semanas === 2 ? 0.32 : 0.2);

function restore(p: Player) {
  const sc = p.sacrificio!;
  for (const [k, v] of Object.entries(sc.penal) as [AttrKey, number][]) p.attrs[k] += v;
  p.ovr = computeOvr(p.pos, p.attrs);
}

/** Volta atrás antes do jogo. */
export function cancelPlayThrough(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId);
  if (!p?.sacrificio) return { ok: false, msg: 'Nada a desfazer.' };
  restore(p);
  p.lesao = p.sacrificio.semanas; p.lesaoTipo = p.sacrificio.tipo;
  p.sacrificio = undefined;
  return { ok: true, msg: `${p.nome} volta ao departamento médico.` };
}

/** Depois da rodada: devolve as qualidades e sorteia se a lesão piorou. */
export function resolvePlayThrough(s: GameState, rng: Rng): string[] {
  const notas: string[] = [];
  for (const p of s.players) {
    const sc = p.sacrificio;
    if (!sc) continue;
    restore(p);
    p.sacrificio = undefined;
    if (rng.chance(sc.risco)) {
      const extra = rng.int(2, 5);
      p.lesao = sc.semanas + extra; p.lesaoTotal = p.lesao; p.lesaoTipo = `${sc.tipo} (agravada)`;
      p.moral = clamp(p.moral - 4, 25, 95);
      notas.push(`${p.nome} agravou a lesão jogando no sacrifício: fora por ${p.lesao} semanas.`);
    } else {
      p.lesao = Math.max(0, sc.semanas - 1);
      p.lesaoTipo = p.lesao > 0 ? sc.tipo : null;
      notas.push(`${p.nome} aguentou o jogo no sacrifício${p.lesao ? ` e segue em tratamento (${p.lesao} sem.)` : ' e está recuperado'}.`);
    }
  }
  return notas;
}
