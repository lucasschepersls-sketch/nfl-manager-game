/** Teto dos outros times: quem está apertado vende mais barato e paga com escolha para alguém assumir um contrato ruim. */
import type { GameState, Player, Pos } from './types';
import { ajuste } from './valor';
import { capHitOf, capUsed, fmtM, playersOf, teamById } from './season';
import { addEvento } from './eventos';
import { addChurn } from './franchise';
import { publishNews } from './messaging';
import { itensDaTroca } from './balanco';
import { reagirTroca } from './reacoes';
import { pickLivre } from './condicional';
import { prazoPassou } from './trades';

export type NivelTeto = 'apertado' | 'aperta' | 'normal' | 'folgado';
export const NIVEL_TETO: Record<NivelTeto, { label: string; desc: string }> = {
  apertado: { label: 'Apertado', desc: 'Quase sem espaço neste ano: aceita 15% menos por quem ganha bem.' },
  aperta: { label: 'Aperta em breve', desc: 'Cabe neste ano, mas a folha do ano que vem já está quase cheia: aceita 8% menos por quem ganha bem.' },
  normal: { label: 'Em ordem', desc: 'Sem pressa para vender.' },
  folgado: { label: 'Folgado', desc: 'Tem espaço para contratar e disputar os seus alvos.' },
};
/** A partir deste salário o time apertado tem pressa de se livrar do contrato. */
export const SALARIO_CARO = 5;

/** Espaço de hoje e do ano que vem, com o teto projetado. */
export function tetoDe(s: GameState, teamId: string): { livre: number; prox: number; nivel: NivelTeto } {
  const cap = s.settings.cap, livre = cap - capUsed(s, teamId);
  const preso = playersOf(s, teamId).reduce((a, p) => a + (p.contract?.capHits[1] ?? 0), 0) + (teamById(s, teamId).deadCapProx ?? 0);
  const prox = Math.round((cap * (1 + s.settings.tvGrowth / 100) - preso) * 10) / 10;
  return { livre: Math.round(livre * 10) / 10, prox, nivel: livre < cap * 0.03 ? 'apertado' : prox < cap * 0.24 ? 'aperta' : livre >= cap * 0.12 ? 'folgado' : 'normal' };
}
/** Desconto que o GM aceita por um jogador caro quando a folha aperta. */
export function fatorTeto(s: GameState, teamId: string, p: Player): number {
  if (teamId === s.userTeam || p.teamId !== teamId || p.pos === 'QB' || capHitOf(p) < SALARIO_CARO) return 1;
  const n = tetoDe(s, teamId).nivel; return n === 'apertado' ? 0.85 : n === 'aperta' ? 0.92 : 1;
}
/** Quem um time com a folha apertada tem mais motivo para vender: caro e, de preferência, não titular ou mais velho. */
export function vendeBarato(s: GameState, teamId: string, n = 3): Player[] {
  const peso = (p: Player) => capHitOf(p) * (p.status === 'TIT' ? 1 : 1.6) * (p.idade >= 29 ? 1.3 : 1) - Math.max(0, p.ovr - 84) * 2;
  return playersOf(s, teamId).filter(p => p.status !== 'PS' && !p.tag && fatorTeto(s, teamId, p) < 1).sort((a, b) => peso(b) - peso(a)).slice(0, n);
}

/* ---------- assumir contrato ruim em troca de escolha ---------- */
export const MAX_ALIVIOS = 3;
export interface Alivio { p: Player; teamId: string; rodada: number; cap: number; anos: number; esperado: number }
export const aliviosFeitos = (s: GameState) => s.alivios?.ano === s.settings.temporada ? s.alivios.n : 0;
const janelaAberta = (s: GameState) => s.settings.fase !== 'PO' && !prazoPassou(s);
const escolhaDe = (s: GameState, teamId: string, desde: number) => {
  for (let r = desde; r <= Math.min(7, desde + 1); r++) { const cell = s.pickOwners[r - 1]?.find(c => c.owner === teamId && pickLivre(c)); if (cell) return { r, cell }; }
  return null;
};
/** Um contrato por time, dos que mais pesam: o time manda o jogador e uma escolha para quem absorver o salário. */
export function alivios(s: GameState): Alivio[] {
  if (!janelaAberta(s) || aliviosFeitos(s) >= MAX_ALIVIOS) return [];
  const porPos = new Map<Pos, ReturnType<typeof ajuste>>();
  const esperado = (p: Player) => {
    if (!porPos.has(p.pos)) { const l = s.players.filter(x => x.teamId && x.pos === p.pos && x.ovr >= 55); porPos.set(p.pos, ajuste(l.map(x => x.ovr), l.map(capHitOf))); }
    const f = porPos.get(p.pos); return f ? Math.max(0.8, f.a + f.b * p.ovr) : capHitOf(p);
  };
  const melhor = new Map<string, Alivio>();
  // jovem, craque e quarterback não saem assim: sempre há quem pague por eles
  for (const p of s.players) {
    if (!p.teamId || p.teamId === s.userTeam || p.contrato < 2 || p.ovr > 81 || p.idade <= 25 || p.pos === 'QB' || p.pos === 'K' || p.pos === 'P' || p.lesao || p.tag || p.holdout || p.status === 'PS') continue;
    const cap = capHitOf(p); if (cap < SALARIO_CARO) continue;
    const e = esperado(p), excesso = cap - e; if (excesso < 4 || excesso <= (melhor.has(p.teamId) ? melhor.get(p.teamId)!.cap - melhor.get(p.teamId)!.esperado : 0)) continue;
    const pick = escolhaDe(s, p.teamId, excesso >= 10 ? 2 : excesso >= 6 ? 3 : 4);
    if (pick) melhor.set(p.teamId, { p, teamId: p.teamId, rodada: pick.r, cap, anos: p.contrato, esperado: Math.round(e * 10) / 10 });
  }
  // só quem tem pressa: folha apertada agora ou no ano que vem
  return [...melhor.values()].filter(a => ['apertado', 'aperta'].includes(tetoDe(s, a.teamId).nivel)).sort((a, b) => a.rodada - b.rodada || b.p.ovr - a.p.ovr).slice(0, 8);
}
export function assumirContrato(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const a = alivios(s).find(x => x.p.id === playerId);
  if (!a) return { ok: false, msg: 'Essa oferta não está mais de pé.' };
  if (capUsed(s, s.userTeam) + a.cap > s.settings.cap) return { ok: false, msg: `Sem espaço no teto para ${fmtM(a.cap)}.` };
  const pick = escolhaDe(s, a.teamId, a.rodada)!, eu = teamById(s, s.userTeam), de = teamById(s, a.teamId), p = a.p;
  const itens = { deu: [{ nome: `${fmtM(a.cap)} de espaço no cap`, v: Math.min(60, a.cap * Math.max(1, p.contrato) * 0.9) }],
    recebeu: itensDaTroca(s, [{ kind: 'player', playerId: p.id }, { kind: 'pick', round: pick.r, slot: s.pickOwners[pick.r - 1].indexOf(pick.cell) }]) };
  pick.cell.from ??= pick.cell.owner; pick.cell.owner = s.userTeam;
  addEvento(p, s.settings.temporada, `Trocado de ${de.sigla} para ${eu.sigla}`);
  p.teamId = s.userTeam; p.status = 'RES'; p.anosNoTime = 0;
  addChurn(s, s.userTeam, 3); addChurn(s, a.teamId, 3);
  s.alivios = { ano: s.settings.temporada, n: aliviosFeitos(s) + 1 };
  s.tradeLog.unshift({ id: Math.max(Date.now(), (s.tradeLog[0]?.id ?? 0) + 1), temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase, a: s.userTeam, b: a.teamId, aGives: 'espaço no cap', bGives: `${p.nome} (${p.pos}) + R${pick.r}`, aceita: true, itens });
  publishNews(s, 'TRADE', `${eu.sigla} assume o contrato de ${p.nome} (${p.pos}, OVR ${p.ovr}, ${fmtM(a.cap)} por ano) e recebe de ${de.sigla} uma escolha de ${pick.r}ª rodada.`, { teamIds: [s.userTeam, a.teamId] });
  reagirTroca(s, itens);
  return { ok: true, msg: `${p.nome} chega de ${de.sigla} com uma escolha de ${pick.r}ª rodada.` };
}
