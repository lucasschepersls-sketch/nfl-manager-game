/** Corrida pelos playoffs: o que já está decidido, o que decide nesta semana e para quem torcer. */
import { logistic, makeRandom, teamPowers } from './forecasts';
import { computeStandings, conferenceOrder } from './tiebreakers';
import { comPlacares } from './standings';
import type { GameState } from './types';

export const SEMANA_CORRIDA = 12;
export type SituacaoVaga = 'garantido' | 'eliminado' | 'aberto';
interface Conta { id: string; conf: string; div: number; pts: number; resta: number }

const contas = (s: GameState): Conta[] => { const tab = computeStandings(s); return s.teams.map(t => { const r = tab.get(t.id)!;
  return { id: t.id, conf: t.conf, div: t.div, pts: r.wins + r.ties / 2, resta: s.matches.filter(m => m.fase === 'REG' && !m.jogada && (m.casa === t.id || m.fora === t.id)).length }; }); };

/** Só pela matemática das vitórias, sem contar com desempates: "garantido" e "eliminado" são certeza. */
function situacaoDe(cs: Conta[], id: string): SituacaoVaga {
  const eu = cs.find(c => c.id === id)!, rivais = cs.filter(c => c.conf === eu.conf && c.id !== id);
  // times à frente que sobram para o wild card: em cada divisão, um deles leva o título
  const sobram = (l: Conta[]) => [0, 1, 2, 3].reduce((a, d) => a + Math.max(0, l.filter(c => c.div === d).length - 1), 0);
  const podem = rivais.filter(c => c.pts + c.resta >= eu.pts), acima = rivais.filter(c => c.pts > eu.pts + eu.resta);
  if (!podem.some(c => c.div === eu.div) || sobram(podem) <= 2) return 'garantido';
  if (acima.some(c => c.div === eu.div) && sobram(acima) >= 3) return 'eliminado';
  return 'aberto';
}
export const situacaoPlayoffs = (s: GameState, id = s.userTeam) => situacaoDe(contas(s), id);

/** Quanto cada time ainda tem a decidir: vaga e divisão pesam 5, a folga pesa 3. */
export function emJogo(s: GameState): Map<string, number> {
  const cs = contas(s);
  return new Map(cs.map(c => {
    const aberto = (l: Conta[]) => { const r = l.filter(x => x.id !== c.id), max = Math.max(...r.map(x => x.pts)); return c.pts + c.resta >= max && r.some(x => x.pts + x.resta >= c.pts); }, conf = cs.filter(x => x.conf === c.conf);
    return [c.id, (situacaoDe(cs, c.id) === 'aberto' ? 5 : 0) + (aberto(conf.filter(x => x.div === c.div)) ? 5 : 0) + (aberto(conf) ? 3 : 0)] as const;
  }));
}

/**
 * A posição em que o time termina a conferência, se nada mais pode mudá-la (null quando ainda pode).
 * Testa primeiro as rodadas mais extremas para o time e depois muitas sorteadas, com os critérios de desempate. Não considera empates.
 */
export function posicaoTravada(s: GameState, id = s.userTeam, voltas = 160): number | null {
  if (s.settings.fase !== 'REG' || situacaoPlayoffs(s, id) !== 'garantido') return null;
  const conf = s.teams.find(t => t.id === id)!.conf, rivais = s.teams.filter(t => t.conf === conf && t.id !== id).map(t => t.id), faltam = s.matches.filter(m => m.fase === 'REG' && !m.jogada);
  const rnd = makeRandom(s.settings.temporada * 53 + s.settings.semana), dif = [3, 7, 10, 3, 14, 6, 21, 4];
  // quem está mais alto na ordem de força vence; no empate de força, sorteio
  const posicao = (forca: (t: string) => number) => { const o = conferenceOrder(comPlacares(s, faltam.map(m => { const f = forca(m.casa) - forca(m.fora), casa = f ? f > 0 : rnd() < 0.5, d = dif[Math.floor(rnd() * dif.length)], b = Math.floor(rnd() * 20);
    return { matchId: m.id, pc: casa ? b + d : b, pf: casa ? b : b + d }; })), conf); return o.find(x => x.teamId === id)?.playoffSeed ?? null; };
  const eu = (v: number, r: (t: string) => number) => (t: string) => t === id ? v : rivais.includes(t) ? r(t) : 0;
  const provas = [eu(-9, () => 1), eu(9, () => -1), ...rivais.flatMap(x => [eu(-9, t => t === x ? 1 : -1), eu(9, t => t === x ? -1 : 1)]), ...Array.from({ length: voltas }, () => () => 0)];
  let seed: number | null = null;
  for (const f of provas) { const p = posicao(f); if (p == null || (seed != null && p !== seed)) return null; seed = p; }
  return seed;
}

interface Torcida { matchId: string; torcer: string; contra: string; /** pontos percentuais entre o melhor e o pior resultado */ peso: number }
export interface Corrida { situacao: SituacaoVaga; chance: number; seVencer: number | null; sePerder: number | null; restam: number; caminhos: string[]; torcida: Torcida[] }

export function corridaPlayoffs(s: GameState, voltas = 5000): Corrida {
  const me = s.userTeam, cs = contas(s), times = new Map(s.teams.map(t => [t.id, t])), eu = times.get(me)!, tab = computeStandings(s), forca = teamPowers(s);
  const faltam = s.matches.filter(m => m.fase === 'REG' && !m.jogada), semana = faltam.filter(m => m.rodada === s.settings.semana);
  const meu = semana.find(m => m.casa === me || m.fora === me), situacao = situacaoDe(cs, me), sigla = (id: string) => times.get(id)!.sigla;
  const rnd = makeRandom(s.settings.temporada * 97 + s.settings.semana * 13 + s.matches.reduce((a, m) => a + (m.jogada ? (m.placarCasa ?? 0) * 3 + (m.placarFora ?? 0) * 7 : 0), 0));
  const ix = new Map(cs.map((c, i) => [c.id, i])), eumesmo = ix.get(me)!, conf = cs.flatMap((c, i) => c.conf === eu.conf ? [i] : []);
  const jogos = faltam.map(m => ({ c: ix.get(m.casa)!, f: ix.get(m.fora)!, p: logistic(forca.get(m.casa)! - forca.get(m.fora)! + 2.25), x: m.rodada === s.settings.semana ? { c: 0, cVaga: 0, f: 0, fVaga: 0 } : null, casa: false }));
  const cont = new Map(faltam.flatMap((m, i) => jogos[i].x ? [[m, jogos[i].x!] as const] : [])), da = jogos.filter(j => j.x), v = new Float64Array(cs.length); let vagas = 0;
  // o desempate usa as campanhas de hoje na divisão e na conferência, com um sorteio miúdo no fim
  const base = cs.map(c => { const r = tab.get(c.id)!; return c.pts + r.confPct * 0.1 + r.divPct * 0.02; });
  for (let k = 0; k < voltas; k++) {
    for (const i of conf) v[i] = base[i] + rnd() * 0.01;
    for (const j of jogos) { j.casa = rnd() < j.p; v[j.casa ? j.c : j.f]++; }
    const melhor = [-1, -1, -1, -1]; for (const i of conf) { const d = cs[i].div; if (melhor[d] < 0 || v[i] > v[melhor[d]]) melhor[d] = i; }
    let acima = 0; for (const i of conf) if (v[i] > v[eumesmo] && !melhor.includes(i)) acima++;
    const dentro = melhor.includes(eumesmo) || acima < 3;
    if (dentro) vagas++;
    for (const { x, casa } of da) { if (casa) { x!.c++; if (dentro) x!.cVaga++; } else { x!.f++; if (dentro) x!.fVaga++; } }
  }
  const pct = (a: number, b: number) => situacao === 'garantido' ? 100 : situacao === 'eliminado' ? 0 : b ? Math.round(a / b * 100) : 0;
  const x = meu && cont.get(meu)!, emCasa = meu?.casa === me;
  const torcida = situacao !== 'aberto' ? [] : [...cont].filter(([m]) => m !== meu).map(([m, y]) => { const d = (y.c ? y.cVaga / y.c : 0) - (y.f ? y.fVaga / y.f : 0);
    return { matchId: m.id, torcer: d >= 0 ? m.casa : m.fora, contra: d >= 0 ? m.fora : m.casa, peso: Math.round(Math.abs(d) * 100) }; }).filter(t => t.peso >= 4).sort((a, b) => b.peso - a.peso).slice(0, 4);

  // o que decide já nesta semana, na ponta do lápis
  const caminhos: string[] = [];
  const com = (res: [string, boolean][]) => situacaoDe(cs.map(c => { const r = res.find(y => y[0] === c.id); return r ? { ...c, pts: c.pts + (r[1] ? 1 : 0), resta: c.resta - 1 } : c; }), me);
  const jogo = (vence: string, perde: string): [string, boolean][] => [[vence, true], [perde, false]];
  if (situacao === 'aberto') {
    const adv = meu && (emCasa ? meu.fora : meu.casa), venci = adv ? jogo(me, adv) : [], perdi = adv ? jogo(adv, me) : [];
    const outros = semana.filter(m => m !== meu).flatMap(m => [[m.casa, m.fora], [m.fora, m.casa]] as [string, string][]), rel = (id: string) => times.get(id)!.conf === eu.conf;
    const procura = (base: [string, boolean][], alvo: SituacaoVaga, texto: string, fim: string, varios: string) => {
      if (com(base) === alvo) { if (base.length) caminhos.push(`${texto} ${fim}.`); return; }
      const liga = base.length ? `${texto} e ` : '';
      const um = outros.filter(([v, p]) => rel(alvo === 'garantido' ? p : v) && com([...base, ...jogo(v, p)]) === alvo);
      for (const [v, p] of um.slice(0, 3)) caminhos.push(`${liga}${alvo === 'garantido' ? `derrota de ${sigla(p)} para ${sigla(v)}` : `vitória de ${sigla(v)} sobre ${sigla(p)}`} ${base.length ? varios : fim}.`);
      if (um.length) return;
      for (let i = 0; i < outros.length; i++) for (let j = i + 1; j < outros.length; j++) { const [a, b] = [outros[i], outros[j]], k = alvo === 'garantido' ? 1 : 0;
        if (a[0] === b[1] || !rel(a[k]) || !rel(b[k]) || com([...base, ...jogo(...a), ...jogo(...b)]) !== alvo) continue;
        caminhos.push(`${liga}${alvo === 'garantido' ? 'derrotas' : 'vitórias'} de ${sigla(a[k])} e ${sigla(b[k])} ${varios}.`); return; }
    };
    procura(venci, 'garantido', 'Vitória', 'garante a vaga', 'garantem a vaga'); procura(perdi, 'eliminado', 'Derrota', 'elimina você', 'eliminam você');
  }
  return { situacao, chance: pct(vagas, voltas), seVencer: x ? pct(emCasa ? x.cVaga : x.fVaga, emCasa ? x.c : x.f) : null, sePerder: x ? pct(emCasa ? x.fVaga : x.cVaga, emCasa ? x.f : x.c) : null,
    restam: cs.find(c => c.id === me)!.resta, caminhos: caminhos.map(c => c[0].toUpperCase() + c.slice(1)), torcida };
}

const amostras = new WeakMap<object, Record<string, unknown[]>>();
type Meta = 'vaga' | 'divisao' | 'folga';
/** Um caminho: o seu resultado e os outros jogos que precisam sair assim (vencedor, perdedor). */
interface Caminho { venco: boolean; jogos: [string, string][] }
export interface Cenario { meta: Meta; estado: 'garantido' | 'aberto' | 'fora'; caminhos: Caminho[]; /** nenhuma rodada sorteada chega lá: só com empate ou combinação muito rara */ raro?: boolean }
/**
 * Última semana: o que garante vaga, divisão e folga, já com os critérios de desempate.
 * Com `soPrimeira`, para no primeiro objetivo ainda em aberto do time `me`.
 * Sorteia rodadas inteiras, acha as menores combinações que nunca falham e confere cada uma de novo. Não considera empates.
 */
export function cenariosFinais(s: GameState, voltas = 400, me = s.userTeam, soPrimeira = false): Cenario[] | null {
  const faltam = s.matches.filter(m => m.fase === 'REG' && !m.jogada), eu = s.teams.find(t => t.id === me)!, meu = faltam.find(m => m.casa === me || m.fora === me);
  if (s.settings.fase !== 'REG' || !meu || faltam.some(m => m.rodada !== s.settings.semana) || s.matches.some(m => m.fase === 'REG' && m.rodada > s.settings.semana)) return null;
  if (soPrimeira && situacaoDe(contas(s), me) === 'eliminado') return [{ meta: 'vaga', estado: 'fora', caminhos: [] }];
  const rnd = makeRandom(s.settings.temporada * 31 + 7), im = faltam.indexOf(meu), souCasa = meu.casa === me, dif = [3, 7, 10, 3, 14, 6, 21, 4];
  const sorteiaOrdem = (fixos: Map<number, boolean>) => { const r = faltam.map((_, i) => fixos.get(i) ?? rnd() < 0.5);
    const o = conferenceOrder(comPlacares(s, faltam.map((m, i) => { const d = dif[Math.floor(rnd() * dif.length)], b = Math.floor(rnd() * 20); return { matchId: m.id, pc: r[i] ? b + d : b, pf: r[i] ? b : b + d }; })), eu.conf); return { r, o: new Map(o.map(x => [x.teamId, x])) }; };
  const paraMim = ({ r, o }: ReturnType<typeof sorteiaOrdem>) => { const t = o.get(me)!; return { r, vaga: t.playoffSeed != null, divisao: t.isDivisionChampion, folga: t.playoffSeed === 1 }; }, sorteia = (f: Map<number, boolean>) => paraMim(sorteiaOrdem(f));
  // as mesmas rodadas sorteadas servem para todos os times da conferência
  const guarda = amostras.get(s.matches) ?? {}, comuns = (guarda[eu.conf] ??= Array.from({ length: voltas }, () => sorteiaOrdem(new Map()))) as ReturnType<typeof sorteiaOrdem>[]; amostras.set(s.matches, guarda);
  const am = comuns.map(paraMim), cs = contas(s), c = cs.find(x => x.id === me)!, sit = situacaoDe(cs, me);
  const conf = (id: string) => cs.find(x => x.id === id)!.conf === eu.conf, op = faltam.flatMap((m, i) => i === im || !(conf(m.casa) || conf(m.fora)) ? [] : [[i, true], [i, false]] as [number, boolean][]);
  const out: Cenario[] = [];
  const avalia = (meta: Meta): Cenario => {
    if (am.every(a => a[meta])) return { meta, estado: 'garantido', caminhos: [] };
    // fora de alcance só quando a conta de vitórias já decidiu
    const fora = meta === 'vaga' ? sit === 'eliminado' : cs.some(x => x.id !== me && x.conf === c.conf && (meta === 'folga' || x.div === c.div) && x.pts > c.pts + c.resta);
    if (fora) return { meta, estado: 'fora', caminhos: [] };
    if (soPrimeira && !am.some(a => a[meta])) return { meta, estado: 'aberto', caminhos: [], raro: true };
    const caminhos: Caminho[] = [];
    for (const venco of [true, false]) {
      const l = am.filter(a => a.r[im] === (venco === souCasa)), base: [number, boolean][] = [[im, venco === souCasa]];
      const firme = (js: [number, boolean][]) => { const x = l.filter(a => js.every(([i, v]) => a.r[i] === v)); if (x.length < 8 || !x.every(a => a[meta])) return false; const f = new Map([...base, ...js]); for (let k = 0; k < 220; k++) if (!sorteia(f)[meta]) return false; return true; };
      const nomes = (js: [number, boolean][]): Caminho => ({ venco, jogos: js.map(([i, v]) => v ? [faltam[i].casa, faltam[i].fora] : [faltam[i].fora, faltam[i].casa]) });
      if (firme([])) { caminhos.push(nomes([])); continue; }
      const um = op.filter(o => firme([o])).slice(0, 3); let n = um.length; for (const o of um) caminhos.push(nomes([o]));
      const resto = op.filter(o => !um.some(u => u[0] === o[0]));
      for (let i = 0; i < resto.length && n < 3; i++) for (let j = i + 1; j < resto.length && n < 3; j++) if (resto[i][0] !== resto[j][0] && firme([resto[i], resto[j]])) { caminhos.push(nomes([resto[i], resto[j]])); n++; }
    }
    return { meta, estado: 'aberto', caminhos };
  };
  for (const meta of ['vaga', 'divisao', 'folga'] as Meta[]) { const c = avalia(meta); out.push(c); if (soPrimeira && (meta === 'vaga' ? c.estado !== 'garantido' : c.estado === 'aberto' && !c.raro)) break; }
  return out;
}

export interface Aviso { id: string; clock: number; /** null quando não ajuda nem atrapalha (dois rivais, ou empate) */ bom: boolean | null; texto: string }
/** Rivais diretos: os da divisão e, na reta final, quem está a até uma vitória de você na conferência. */
export function rivaisDiretos(s: GameState): Set<string> {
  const cs = contas(s), eu = cs.find(c => c.id === s.userTeam)!;
  return new Set(cs.filter(c => c.id !== eu.id && c.conf === eu.conf && (c.div === eu.div || (s.settings.semana >= SEMANA_CORRIDA && Math.abs(c.pts - eu.pts) <= 1))).map(c => c.id));
}
/** Viradas e resultados finais dos jogos dos rivais diretos, na ordem do relógio. */
export function avisosDaRodada(s: GameState, jogos: { matchId: string; casa: string; fora: string; pontos: { clock: number; pc: number; pf: number }[]; fim: number; pc: number; pf: number }[]): Aviso[] {
  if (s.settings.fase !== 'REG') return [];
  const rivais = rivaisDiretos(s), sigla = (id: string) => s.teams.find(t => t.id === id)!.sigla, out: Aviso[] = [];
  for (const j of jogos) {
    const casa = rivais.has(j.casa), fora = rivais.has(j.fora); if (!casa && !fora) continue;
    const dupla = casa && fora; let lider = 0;
    j.pontos.forEach((p, i) => { const l = Math.sign(p.pc - p.pf), vira = l && lider && l !== lider; if (l) lider = l; if (!vira) return;
      const v = l > 0 ? j.casa : j.fora, o = l > 0 ? j.fora : j.casa, a = Math.max(p.pc, p.pf), b = Math.min(p.pc, p.pf);
      out.push({ id: `${j.matchId}-${i}`, clock: p.clock, bom: dupla ? null : !rivais.has(v), texto: `${sigla(v)} virou contra ${sigla(o)}: ${a} a ${b}` }); });
    const a = Math.max(j.pc, j.pf), b = Math.min(j.pc, j.pf), v = j.pc >= j.pf ? j.casa : j.fora, o = v === j.casa ? j.fora : j.casa;
    out.push({ id: `${j.matchId}-fim`, clock: j.fim, bom: a === b || dupla ? null : !rivais.has(v), texto: a === b ? `${sigla(j.casa)} e ${sigla(j.fora)} empataram em ${a}` : rivais.has(v) ? `${sigla(v)} venceu ${sigla(o)} por ${a} a ${b}` : `${sigla(o)} perdeu para ${sigla(v)} por ${a} a ${b}` });
  }
  return out.sort((a, b) => a.clock - b.clock);
}
