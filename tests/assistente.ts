/**
 * Quem deixa tudo com a comissão: um ano inteiro no Fácil, da pré-temporada à temporada seguinte, sem travar,
 * e as regras que a primeira revisão do jogo achou quebradas. Uso: npm run test:assistente -- --seed 1
 */
import { newGame, buildWorldFor } from '../src/game/generate';
import * as S from '../src/game/season';
import { assistenteCompleto, prepararSemana } from '../src/game/assistente';
import { boaVontade, pacienciaDificuldade } from '../src/game/dificuldade';
import { autoStarters, fillStarterHoles, melhorarTitulares } from '../src/game/formations';
import { focosAtivos } from '../src/game/gameplan';
import { GLOSSARIO } from '../src/game/glossario';
import { evaluateCoach } from '../src/game/messaging';
import { refazerMeta } from '../src/game/ownership';
import { resolverFase } from '../src/game/resolver';
import { tabelaComSeeds } from '../src/game/tiebreakers';
import type { GameState } from '../src/game/types';
import { arg, semear, suite } from './base';

const seed = +arg('seed', '1'), t = suite('assistente'), copia = (g: GameState): GameState => JSON.parse(JSON.stringify(g));
semear(seed);
const novo = (id: string) => { const g = newGame(id, seed); S.enforceAllCompliance(g); g.dificuldade = 'facil'; g.assistente = assistenteCompleto(); refazerMeta(g); return g; };

t.ok(new Set(GLOSSARIO.map(x => x.k)).size === GLOSSARIO.length && GLOSSARIO.every(x => x.txt.endsWith('.')), 'glossário sem termo repetido');
{
  const g = novo('kc');
  t.ok(boaVontade(g) > 0 && pacienciaDificuldade(g) > 0, 'o Fácil ajuda nas negociações e na paciência do dono');
  const n = copia(g); n.dificuldade = undefined; t.ok(boaVontade(n) === 0 && pacienciaDificuldade(n) === 0, 'save antigo continua no Normal');
  // força: o quarterback pesa mais que o kicker
  const cai = (pos: string) => { const y = copia(g); for (const p of y.players) if (p.teamId === 'kc' && p.pos === pos) p.ovr -= 20; return S.teamStrength(g, 'kc') - S.teamStrength(y, 'kc'); };
  t.ok(cai('QB') > cai('K') && cai('OL') > cai('S'), 'a força do time pesa por posição', () => `QB ${cai('QB')} K ${cai('K')} OL ${cai('OL')} S ${cai('S')}`);
  // metas: time fraco não recebe cobrança de título
  const ordem = [...g.teams].sort((a, b) => S.teamStrength(g, b.id) - S.teamStrength(g, a.id));
  for (const tm of ordem.slice(-8)) { const y = novo(tm.id), m = y.ownerGoals!.find(x => x.teamId === tm.id)!; t.ok(!/super_bowl|division/.test(m.kind), 'time fraco não recebe meta de título', () => `${tm.sigla}: ${m.kind}`); }
  // titular machucado volta à vaga quando sara
  const y = copia(g); autoStarters(y, 'kc');
  for (const pos of ['QB', 'WR', 'CB', 'LB']) {
    const dono = S.playersOf(y, 'kc').filter(p => p.pos === pos && p.status === 'TIT').sort((a, b) => b.ovr - a.ovr)[0];
    dono.lesao = 2; fillStarterHoles(y, 'kc'); t.ok(dono.status !== 'TIT', 'machucado sai do time', () => pos);
    dono.lesao = 0; fillStarterHoles(y, 'kc'); t.ok(dono.status === 'TIT', 'titular recuperado volta à vaga', () => `${pos} ${dono.nome}`);
  }
  const wr = S.playersOf(y, 'kc').filter(p => p.pos === 'WR' && p.status === 'TIT')[0], res = S.playersOf(y, 'kc').find(p => p.pos === 'WR' && p.status === 'RES')!; res.ovr = wr.ovr + 10; wr.ovr -= 5; melhorarTitulares(y, 'kc');
  t.ok(res.status === 'TIT', 'a comissão escala o reserva bem melhor');
}
for (const id of ['kc', 'car']) {
  let g = novo(id);
  while (g.settings.fase !== 'OFF') {
    prepararSemana(g);
    const j = g.matches.find(m => !m.jogada && m.fase === g.settings.fase && m.semana === g.settings.semana && (m.casa === id || m.fora === id));
    if (j) t.ok(focosAtivos(g, id).length >= 1, 'a comissão define um foco para o jogo', () => `${id} ${g.settings.fase} ${g.settings.semana}`);
    const ruim = S.playersOf(g, id).filter(p => p.status === 'TIT' && p.lesao > 0 && S.playersOf(g, id).some(r => r.pos === p.pos && r.status === 'RES' && r.lesao === 0 && !r.holdout));
    t.ok(!ruim.length, 'ninguém machucado começa jogando com reserva disponível', () => `${id} semana ${g.settings.semana}: ${ruim.map(p => p.nome)}`);
    const antes = [g.settings.fase, g.settings.semana].join(); g = S.advance(g).state;
    t.ok([g.settings.fase, g.settings.semana].join() !== antes, 'a semana anda', () => antes);
    t.ok(!g.coachFired, 'no Fácil ninguém é demitido no primeiro ano', () => `${id} ${g.settings.fase} ${g.settings.semana}`);
    if (g.coachFired) break;
    if (g.settings.fase === 'REG' && g.settings.semana === 12) {
      const st = tabelaComSeeds(g); t.ok([...st.values()].filter(x => x.playoffSeed != null).length === 14, 'a tabela tem 14 classificados');
      for (const x of st.values()) { const y: GameState = { ...g, userTeam: x.teamId }, n = evaluateCoach(y).playoffProgressScore; t.ok(x.playoffSeed != null ? n >= 55 : n <= 48, 'a nota da diretoria usa a posição nos playoffs', () => `${x.teamId} seed ${x.playoffSeed} nota ${n}`); }
    }
  }
  const camp = new Set(g.bracket!.flatMap(r => r.jogos.flatMap(j => [j.casa, j.fora])));
  for (const m of g.ownerGoals!.filter(x => x.season === g.settings.temporada && x.kind === 'make_playoffs')) {
    const foi = camp.has(m.teamId) || !!g.historico?.[m.teamId]?.seasons.at(-1)?.playoffs;
    t.ok((m.status === 'achieved') === foi, 'a meta de playoffs é cumprida por quem se classifica', () => `${m.teamId} ${m.status} classificou ${foi}`);
  }
  for (let ph = 1; ph <= 4; ph++) {
    const r = resolverFase(g); t.ok(r.ok && g.offPhase === ph, '"Resolver por mim" funciona e não avança a fase sozinho', () => `fase ${ph}: ${r.msg}`);
    t.ok(S.capUsed(g, id) <= g.settings.cap + 0.05 || ph < 4, 'a comissão respeita o teto', () => `${id} ${S.capUsed(g, id)}`);
    if (ph < 4) t.ok(S.advanceOffPhase(g).ok, 'a fase avança depois de resolvida', () => `fase ${ph}`);
  }
  const v = S.validateRoster(g); t.ok(v.ok, 'o elenco fica pronto para a temporada', () => `${id}: ${v.erros.join('; ')}`);
  if (v.ok) { const n = S.newSeason(g, buildWorldFor); t.ok(n.settings.fase === 'PRE', 'a temporada seguinte começa'); }
}
t.fim(`npm run test:assistente -- --seed ${seed}`);
