/** Sala de guerra: posição e alvo de cada rodada, montados antes do draft, e aviso quando um alvo começa a cair. */
import { draftValue, onClock, overallPick, pickOwnerAt, projectedPicks } from './livedraft';
import { carenciasElenco } from './valor';
import type { GameState, Player, Pos } from './types';

export interface PlanoDraft { ano: number; rodadas: Record<number, { pos?: Pos; alvo?: string }> }
const planoDe = (s: GameState) => s.planoDraft?.ano === s.settings.temporada ? s.planoDraft : undefined;
export const rodadaDoPlano = (s: GameState, r: number) => planoDe(s)?.rodadas[r];

/** Suas escolhas: rodada e número geral (aproximado antes de a ordem sair). */
export function minhasEscolhas(s: GameState): { rodada: number; gerais: number[]; feita: boolean }[] {
  const d = s.draftState, out: { rodada: number; gerais: number[]; feita: boolean }[] = [];
  let antes = 0;
  for (let r = 1; r <= 7; r++) {
    const g: number[] = [];
    if (d) { const n = 32 + (d.comp?.[r]?.length ?? 0); for (let i = 0; i < n; i++) if (pickOwnerAt(s, r, i) === s.userTeam) g.push(antes + i + 1); antes += n; }
    else { for (const c of s.pickOwners[r - 1] ?? []) if (c.owner === s.userTeam && !c.consumed) g.push((r - 1) * 32 + 16); }
    if (g.length) out.push({ rodada: r, gerais: g, feita: !!d && (d.done || g[g.length - 1] < overallPick(d)) });
  }
  return out;
}
export function definirPlano(s: GameState, rodada: number, pos?: Pos, alvo?: string) {
  const p = (s.planoDraft = planoDe(s) ?? { ano: s.settings.temporada, rodadas: {} });
  const jog = s.draftClass.find(x => x.id === alvo);
  // um alvo por rodada, e cada prospecto em uma rodada só
  if (jog) for (const x of Object.values(p.rodadas)) if (x.alvo === jog.id) x.alvo = undefined;
  if (!pos && !jog) delete p.rodadas[rodada]; else p.rodadas[rodada] = { pos: jog?.pos ?? pos, alvo: jog?.id };
}
/** Quem deve estar disponível na rodada: projeção perto da sua escolha. */
export function candidatos(s: GameState, geral: number, pos?: Pos, proj = projectedPicks(s)): Player[] {
  const perto = (p: Player) => (proj.get(p.id) ?? 999) - geral;
  return s.draftClass.filter(p => (!pos || p.pos === pos) && p.pos !== 'K' && p.pos !== 'P' && perto(p) >= -12 && perto(p) <= 40).sort((a, b) => (proj.get(a.id) ?? 999) - (proj.get(b.id) ?? 999)).slice(0, 14);
}
/** Plano inteiro pelas carências, na ordem de urgência, com o melhor nome que costuma sobrar, sem gastar escolha alta em quem sairia bem depois. */
export function sugerirPlano(s: GameState) {
  const car = carenciasElenco(s, s.userTeam).map(c => c.pos), proj = projectedPicks(s), usados = new Set<string>();
  s.planoDraft = { ano: s.settings.temporada, rodadas: {} };
  let k = 0;
  for (const e of minhasEscolhas(s)) {
    if (e.feita) continue;
    // cada rodada pega a próxima carência que tenha alguém à altura
    for (let i = 0; i < Math.max(1, car.length); i++) {
      const pos = car.length ? car[(k + i) % car.length] : undefined;
      const geral = e.gerais.find(n => !s.draftState || n >= overallPick(s.draftState)) ?? e.gerais[0];
      const p = candidatos(s, geral, pos, proj).filter(x => !usados.has(x.id) && (proj.get(x.id) ?? 999) >= geral - 4 && proj.get(x.id)! <= geral + 6 + geral * 0.12).sort((a, b) => draftValue(b) - draftValue(a))[0];
      if (!p) continue;
      usados.add(p.id); s.planoDraft.rodadas[e.rodada] = { pos: p.pos, alvo: p.id }; k += i + 1; break;
    }
  }
}

export interface AlvoCaindo { p: Player; rodada: number; proj: number; atual: number }
/** Alvos do plano que já deviam ter saído e continuam livres. */
export function alvosCaindo(s: GameState): AlvoCaindo[] {
  const d = s.draftState, pl = planoDe(s); if (!d || d.done || !pl) return [];
  const atual = overallPick(d), proj = projectedPicks(s);
  return Object.entries(pl.rodadas).flatMap(([r, x]) => { const p = s.draftClass.find(k => k.id === x.alvo), n = p && proj.get(p.id); return p && n && atual - n >= Math.max(3, Math.round(n * 0.15)) ? [{ p, rodada: +r, proj: n, atual }] : []; }).sort((a, b) => a.proj - b.proj);
}
/** Na sua vez: o alvo desta rodada (ou de uma anterior que sobrou), ou o melhor da posição planejada. */
export function escolhaDoPlano(s: GameState): { p: Player; alvo: boolean } | null {
  const d = s.draftState, pl = planoDe(s); if (!d || d.done || !pl || onClock(s) !== s.userTeam) return null;
  const caindo = new Set(alvosCaindo(s).map(a => a.p.id));
  const l = Object.entries(pl.rodadas).filter(([r, x]) => +r <= d.round || caindo.has(x.alvo ?? '')).sort((a, b) => +a[0] - +b[0]).map(([, x]) => s.draftClass.find(p => p.id === x.alvo)).filter((p): p is Player => !!p);
  if (l[0]) return { p: l[0], alvo: true };
  const pos = pl.rodadas[d.round]?.pos; if (!pos) return null;
  const ord = [...s.draftClass].sort((a, b) => draftValue(b) - draftValue(a)), p = ord.find(x => x.pos === pos);
  // posição sem ninguém à altura não vira escolha forçada
  return p && draftValue(p) >= draftValue(ord[0]) - 8 ? { p, alvo: false } : null;
}
