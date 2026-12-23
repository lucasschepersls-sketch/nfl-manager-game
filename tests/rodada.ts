/**
 * Rodada ao vivo e mapa do ano: o que a tela mostra durante a sua partida é o que fica registrado,
 * e as jogadas guardadas fecham com as estatísticas da temporada. Uso: npm run test:rodada -- --seed 1
 */
import * as S from '../src/game/season';
import { jogadasDoAno, relatorioRival } from '../src/game/mapaAno';
import { alvosFA, quadroPosicoes } from '../src/game/offseason';
import type { GameState } from '../src/game/types';
import { arg, mundos, suite } from './base';

const seed = +arg('seed', '1'), t = suite('rodada');
function rodada(g: GameState, n: number): GameState {
  const m = S.userMatchThisWeek(g), onde = `${g.settings.fase} semana ${g.settings.semana}`;
  if (!m) return S.advance(g).state;
  const plan: S.LivePlan = { matchId: m.id, seed: seed * 7919 + n * 131, decisions: [], modo: 'assistir' };
  const antes = JSON.stringify(g), previa = S.previewUserMatch(g, plan), vivo = [...S.rodadaAoVivo(g, plan)];
  t.ok(JSON.stringify(g) === antes, 'a prévia não mexe no jogo', () => onde);
  const d = S.advance(g, plan).state, r = d.lastResult!;
  t.ok(previa.status === 'done' && JSON.stringify(previa.result) === JSON.stringify(r), 'a partida assistida é a registrada', () => `${onde}: ${previa.status === 'done' ? `${previa.result.placarCasa}-${previa.result.placarFora}` : 'parou'} e ${r.placarCasa}-${r.placarFora}`);
  t.ok(vivo.length === (d.weekResults ?? []).length, 'todos os outros jogos aparecem', () => onde);
  for (const v of vivo) {
    const x = d.weekResults!.find(w => w.id === v.matchId), u = v.pontos[v.pontos.length - 1];
    t.ok(x?.placarCasa === v.pc && x?.placarFora === v.pf, 'placar ao vivo dos outros jogos é o registrado', () => `${onde} ${v.casa}×${v.fora}: ${v.pc}-${v.pf} e ${x?.placarCasa}-${x?.placarFora}`);
    t.ok(!u ? v.pc + v.pf === 0 : u.pc === v.pc && u.pf === v.pf && u.clock <= v.fim, 'o relógio chega ao placar final', () => `${onde} ${v.casa}×${v.fora}`);
  }
  if (g.settings.fase === 'REG') {
    const placares = [{ matchId: m.id, pc: r.placarCasa, pf: r.placarFora }, ...vivo], eu = g.teams.find(x => x.id === g.userTeam)!, l = (x: { teamId: string; v: number; d: number; e: number }[]) => x.map(y => `${y.teamId} ${y.v}-${y.d}-${y.e}`).join();
    const v = S.divisaoAoVivo(g, placares, eu.conf, eu.div), real = S.divisionTable(d, eu.conf, eu.div);
    t.ok(l(v) === l(real), 'a divisão ao vivo termina igual à classificação', () => `${onde}: ${l(v)} e ${l(real)}`);
  }
  return d;
}
let g!: GameState; for (const [f, x] of mundos(seed)) if (f === 'pre') { g = x; break; }
for (let n = 0; g.settings.fase !== 'OFF' && n < 40; n++) {
  g = rodada(g, n);
  if (g.settings.fase === 'REG' && g.settings.semana === 5) for (const x of g.teams) { const r = relatorioRival(g, x.id); t.ok(r && r.linhas.every(l => Number.isFinite(l.atq) && Number.isFinite(l.def) && l.posAtq >= 1 && l.posAtq <= 32 && l.posDef >= 1 && l.posDef <= 32), 'relatório do rival completo', () => x.sigla); }
}
t.ok(g.settings.fase === 'OFF', 'a temporada chega ao fim', () => g.settings.fase);
let tam = 0; for (const x of Object.values(g.mapaAno?.jog ?? {})) tam += x.length;
t.faixa(tam / 1024, 60, 260, 'tamanho do mapa do ano no save (KB)');
for (const p of [...g.players, ...g.faPool]) {
  const js = jogadasDoAno(g, p.id), h = p.hist?.find(x => x[0] === g.mapaAno!.ano); if (!js.length) continue;
  t.ok(js.every(j => j.de >= 0 && j.ate <= 100 && j.papel && j.res && j.d >= 1), 'jogada do mapa dentro do campo', () => p.nome);
  const st = p.stats, soma = (k: string) => js.filter(j => j.papel === k).reduce((a, j) => a + j.jd, 0);
  if (st.jogos) t.ok(soma('passe') === st.py && soma('corrida') === st.ry && soma('recepcao') === st.recYds, 'mapa do ano bate com as estatísticas', () => `${p.nome}: ${soma('passe')}/${soma('corrida')}/${soma('recepcao')} e ${st.py}/${st.ry}/${st.recYds} (${h})`);
}
for (const [f, x] of mundos(seed)) if (['off2', 'regular'].includes(f)) {
  const { livre, grupos } = alvosFA(x);
  t.ok(grupos.length && grupos.every(y => y.faltam > 0 && y.alvos.length <= 3 && y.alvos.every((a, i) => a.p.pos === y.pos && !a.p.teamId && a.aav <= livre && (!i || a.p.ovr <= y.alvos[i - 1].p.ovr))) || !quadroPosicoes(x).some(y => y.tem < y.alvo), 'alvos são free agents da posição que cabem no cap', () => `${f}: ${livre}`);
}
const q = quadroPosicoes(g);
t.ok(q.length === 11 && q.every(x => x.tem === S.playersOf(g, g.userTeam).filter(p => p.pos === x.pos && p.status !== 'PS' && p.status !== 'IR').length && x.alvo > 0), 'quadro de posições conta o elenco');
t.fim(`npm run test:rodada -- --seed ${seed}`);
