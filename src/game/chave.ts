/**
 * Chave dos playoffs pronta para desenhar. A NFL reordena depois do Wild Card (o nº 1 pega o pior classificado que sobrou),
 * então, quando a Divisional sai, os jogos do Wild Card são postos ao lado do confronto que alimentam.
 */
import type { Conf, GameState, Match } from './types';
import { conferenceSeeds } from './season';

export interface VagaChave { teamId?: string; seed?: number; pontos?: number; venceu?: boolean }
export interface JogoChave { id: string; times: [VagaChave, VagaChave]; jogado: boolean; folga?: boolean }
/** wc tem sempre 4 posições (a primeira é a folga do nº 1), div 2 e final 1: cada par alimenta o jogo seguinte. */
export interface LadoChave { conf: Conf; wc: JogoChave[]; div: JogoChave[]; final: JogoChave[] }
export interface Chave { lados: [LadoChave, LadoChave]; sb: JogoChave; campeao?: string; rodada: number }

const venc = (m: Match) => !m.jogada ? undefined : (m.placarCasa ?? 0) >= (m.placarFora ?? 0) ? m.casa : m.fora;

export function montarChave(g: GameState): Chave {
  const po = g.matches.filter(m => m.fase === 'PO'), seed = new Map<string, number>();
  const seeds = { AFC: conferenceSeeds(g, 'AFC'), NFC: conferenceSeeds(g, 'NFC') };
  for (const c of ['AFC', 'NFC'] as const) for (const x of seeds[c]) seed.set(x.teamId, x.seed);
  const daConf = (r: number, c: Conf) => po.filter(m => m.rodada === r && g.teams.find(t => t.id === m.casa)?.conf === c);
  const melhor = (m: Match) => Math.min(seed.get(m.casa) ?? 99, seed.get(m.fora) ?? 99);
  const jogo = (m: Match | undefined, id: string, vagas: [VagaChave, VagaChave] = [{}, {}]): JogoChave => {
    if (!m) return { id, times: vagas, jogado: false };
    const v = venc(m), vaga = (t: string, p: number | null): VagaChave => ({ teamId: t, seed: seed.get(t), ...(m.jogada ? { pontos: p ?? 0, venceu: v === t } : {}) });
    return { id: m.id, times: [vaga(m.casa, m.placarCasa), vaga(m.fora, m.placarFora)], jogado: m.jogada };
  };
  const classificado = (m?: Match): VagaChave => { const v = m && venc(m); return v ? { teamId: v, seed: seed.get(v) } : {}; };
  const lado = (conf: Conf): LadoChave => {
    const um = seeds[conf][0]?.teamId, wc = daConf(1, conf), div = daConf(2, conf).sort((a, b) => melhor(a) - melhor(b)), fim = daConf(3, conf)[0];
    // antes da Divisional, a ordem clássica: 4x5, 3x6 e 2x7
    const rival = div[0] && (div[0].casa === um ? div[0].fora : div[0].casa);
    wc.sort((a, b) => rival ? Number([b.casa, b.fora].includes(rival)) - Number([a.casa, a.fora].includes(rival)) || melhor(a) - melhor(b) : melhor(b) - melhor(a));
    const topo: VagaChave = { teamId: um, seed: 1 };
    return { conf,
      wc: [{ id: `${conf}-folga`, times: [topo, {}], jogado: false, folga: true }, ...[0, 1, 2].map(i => jogo(wc[i], `${conf}-wc${i}`))],
      div: [jogo(div[0], `${conf}-div0`, [topo, {}]), jogo(div[1], `${conf}-div1`)],
      final: [jogo(fim, `${conf}-fim`, [classificado(div[0]), classificado(div[1])])] };
  };
  const lados: [LadoChave, LadoChave] = [lado('AFC'), lado('NFC')], sb = po.find(m => m.rodada === 4), sbJ = jogo(sb, 'sb', [classificado(daConf(3, 'AFC')[0]), classificado(daConf(3, 'NFC')[0])]);
  if (sb && g.teams.find(t => t.id === sbJ.times[0].teamId)?.conf === 'NFC') sbJ.times.reverse();   // a AFC fica do lado dela
  return { lados, sb: sbJ, campeao: sb && venc(sb), rodada: [1, 2, 3, 4].find(r => { const l = po.filter(m => m.rodada === r); return !l.length || l.some(m => !m.jogada); }) ?? 5 };
}
