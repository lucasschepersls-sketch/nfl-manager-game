/** "Resolver por mim": a comissão toma as decisões da fase atual da offseason. Avançar de fase continua sendo seu. */
import type { GameState, Player, Pos } from './types';
import { ALVO_POS, alvosFA, carencias } from './offseason';
import { calcExpectations } from './contracts';
import { autoFixRoster, capUsed, pendentesDoUsuario, playersOf, signFAWithOffer } from './season';
import { autoDraftAll } from './draft';
import { autoStarters } from './formations';
import { startersFor } from './data';
import { FA_DIAS, FA_LEILAO_OVR, resolverLeilao } from './fabid';
import { newSeed, Rng } from './rng';

const ativosDe = (s: GameState) => playersOf(s, s.userTeam).filter(p => p.status !== 'PS' && p.status !== 'IR');
const livre = (s: GameState) => s.settings.cap - capUsed(s, s.userTeam) - (s.faLeilao?.propostas ?? []).reduce((a, x) => a + x.offer.base, 0);
/** Guarda para os novatos e para completar o elenco com salários mínimos. */
const reserva = (s: GameState, saindo = 0) => 8 + Math.max(0, 53 - ativosDe(s).length - saindo) * 0.9;
const nomes = (l: string[]) => `${l.slice(0, 3).join(', ')}${l.length > 3 ? ` e mais ${l.length - 3}` : ''}`;

/** Oferece o que o agente pede; se ele recusar, melhora uma vez. */
function contratar(s: GameState, p: Player, folga: number): boolean {
  const e = calcExpectations(p, s.settings.inflacao);
  for (const m of [1, 1.12]) {
    const base = Math.round(e.aav * m * 10) / 10;
    if (base > folga) return false;
    if (signFAWithOffer(s, p, { years: e.anos, base, bonus: 0, structure: e.structure }).ok) return true;
  }
  return false;
}

/** Vale manter: titular ou reserva útil para a posição, sem pagar caro por quem já está caindo. */
function valeRenovar(s: GameState, p: Player): boolean {
  if (p.idade >= 34 && p.ovr < 80) return false;
  const melhores = ativosDe(s).filter(x => x.pos === p.pos && x.ovr >= p.ovr).length, vagas = startersFor(s.teams.find(t => t.id === s.userTeam)!.tactics)[p.pos] ?? 1;
  return melhores < vagas || (ativosDe(s).length < 42 && melhores < ALVO_POS[p.pos] - 1 && calcExpectations(p, s.settings.inflacao).aav <= 5);
}

export function resolverFase(s: GameState): { ok: boolean; msg: string } {
  if (s.settings.fase !== 'OFF') return { ok: false, msg: 'A offseason ainda não começou.' };
  const ph = s.offPhase ?? 1;
  if (ph === 1) {
    const l = pendentesDoUsuario(s).sort((a, b) => b.ovr - a.ovr), ok: string[] = [];
    for (const p of l) if (valeRenovar(s, p) && contratar(s, p, livre(s) - reserva(s, 1))) ok.push(p.nome);
    return ok.length ? { ok: true, msg: `A comissão renovou ${ok.length} de ${l.length}: ${nomes(ok)}. Quando quiser, abra a Free Agency.` }
      : { ok: false, msg: l.length ? 'Nenhuma renovação valia a pena ou cabia no teto. Pode abrir a Free Agency.' : 'Nenhum contrato para decidir. Pode abrir a Free Agency.' };
  }
  if (ph === 2) {
    const antes = new Set(playersOf(s, s.userTeam).map(p => p.id)), slots = startersFor(s.teams.find(t => t.id === s.userTeam)!.tactics);
    const reforcos = (min: number, max: number) => {
      // titulares: onde o mercado tem alguém bem melhor que o seu pior titular
      const l = (Object.entries(slots) as [Pos, number][]).flatMap(([pos, n]) => {
        const pior = ativosDe(s).filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr)[n - 1]?.ovr ?? 50;
        return s.faPool.filter(p => p.pos === pos && !p.waiver && p.ovr >= pior + 3 && p.ovr >= min && p.ovr < max && p.idade <= 32).sort((a, b) => b.ovr - a.ovr).slice(0, n > 2 ? 2 : 1).map(p => ({ p, ganho: p.ovr - pior }));
      }).sort((a, b) => b.ganho - a.ganho);
      let postas = (s.faLeilao?.propostas ?? []).length;
      for (const { p } of l) if (ativosDe(s).length + (s.faLeilao?.propostas.length ?? 0) < 52 && (min < FA_LEILAO_OVR || postas < 4) && contratar(s, p, Math.min(livre(s) - reserva(s, 1), s.settings.cap * 0.14))) postas++;
    };
    if (!s.faLeilao || s.faLeilao.temporada !== s.settings.temporada || s.faLeilao.dia <= FA_DIAS) {
      reforcos(FA_LEILAO_OVR, 100);
      for (let d = 0; d < FA_DIAS && (s.faLeilao?.propostas.length ?? 0) > 0; d++) resolverLeilao(s, new Rng(newSeed()));
    }
    reforcos(0, FA_LEILAO_OVR);
    // profundidade: cobre as maiores carências, deixando lugar para as escolhas do Draft
    const escolhas = s.pickOwners.flat().filter(c => c.owner === s.userTeam && !c.consumed).length;
    for (let i = 0; i < 24 && carencias(s).length && ativosDe(s).length < 53 - Math.min(7, escolhas); i++) {
      const g = alvosFA(s, 6).grupos, c = g.flatMap(x => x.alvos.filter(a => a.aav <= Math.min(4, livre(s) - reserva(s, 1)) && a.p.ovr < FA_LEILAO_OVR));
      if (!c.some(a => contratar(s, a.p, livre(s) - reserva(s, 1)))) break;
    }
    const novos = playersOf(s, s.userTeam).filter(p => !antes.has(p.id)).sort((a, b) => b.ovr - a.ovr).map(p => p.nome);
    return novos.length ? { ok: true, msg: `A comissão contratou ${novos.length}: ${nomes(novos)}. Quando quiser, feche o mercado.` } : { ok: false, msg: 'Nada no mercado ajudava o elenco pelo preço. Pode fechar o mercado.' };
  }
  if (ph === 3) {
    if (s.draftState?.done) return { ok: false, msg: 'O Draft já terminou. Pode ir para o elenco final.' };
    autoDraftAll(s);
    const meus = (s.draftState?.log ?? []).filter(e => e.teamId === s.userTeam).map(e => s.players.find(p => p.id === e.playerId)?.nome).filter((x): x is string => !!x);
    return { ok: true, msg: `A comissão fez ${meus.length} escolha(s) no Draft${meus.length ? `: ${nomes(meus)}` : ''}.` };
  }
  const r = autoFixRoster(s);
  if (s.depthAuto !== false) autoStarters(s, s.userTeam);
  return { ok: true, msg: r.msg };
}
