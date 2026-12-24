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
import { guardarClasse, reverClasse, revisarClasses } from '../src/game/notaDraft';
import { prioridades } from '../src/game/fimDeAno';
import { disputa, leilaoAtual, situacao, FA_LEILAO_OVR } from '../src/game/fabid';
import { focosDoRival } from '../src/game/gameplan';
import { calcExpectations } from '../src/game/contracts';
import type { GameState } from '../src/game/types';
import { arg, semear, suite } from './base';

const seed = +arg('seed', '1'), t = suite('assistente'), copia = (g: GameState): GameState => JSON.parse(JSON.stringify(g));
semear(seed);
const novo = (id: string) => { const g = newGame(id, seed); S.enforceAllCompliance(g); g.dificuldade = 'facil'; g.assistente = assistenteCompleto(); refazerMeta(g); return g; };

t.ok(new Set(GLOSSARIO.map(x => x.k)).size === GLOSSARIO.length && GLOSSARIO.every(x => x.txt.endsWith('.')), 'glossário sem termo repetido');
{
  const g = novo('kc');
  t.ok(boaVontade(g) > 0 && pacienciaDificuldade(g) > 0, 'o Fácil ajuda nas negociações e na paciência do dono');
  const d = copia(g); d.dificuldade = 'dificil'; const j1 = d.matches.find(m => m.fase === 'PRE' && m.rodada === 1 && (m.casa === 'kc' || m.fora === 'kc'))!, riv = j1.casa === 'kc' ? j1.fora : j1.casa;
  t.ok(focosDoRival(d, riv).length === 2 && !focosDoRival(d, 'kc').length && !focosDoRival(g, riv).length && !focosDoRival(d, d.teams.find(x => x.id !== riv && x.id !== 'kc')!.id).length, 'só no Difícil o adversário da semana prepara plano');
  for (const p of d.players) if (p.teamId === 'kc') p.moral = 95; prepararSemana(d); t.ok(d.players.every(p => p.teamId !== 'kc' || p.moral <= 80), 'no Difícil o vestiário não passa do limite');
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
    const rc = g.relatorioComissao; if (j) t.ok(rc?.semana === g.settings.semana && rc.fase === g.settings.fase && rc.itens.some(i => i.tarefa === 'plano') && rc.itens.every(i => i.txt && i.porque && !/undefined|NaN|null/.test(i.txt + i.porque)), 'a comissão explica o que fez', () => JSON.stringify(rc));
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
  const na = g.notasAno?.at(-1); t.ok(na?.ano === g.settings.temporada && na.areas.length >= 4 && na.areas.every(a => a.pts >= 0 && a.pts <= 100 && !/undefined|NaN/.test(a.txt)), 'o ano recebe nota por área', () => JSON.stringify(na));
  for (let ph = 1; ph <= 4; ph++) {
    const pr = prioridades(g); t.ok(pr.length === 3 && new Set(pr.map(x => x.titulo)).size === 3 && !/undefined|NaN/.test(JSON.stringify(pr)), 'há sempre 3 prioridades na offseason', () => `fase ${ph}: ${JSON.stringify(pr)}`);
    if (ph === 2) {
      // leilão: a oferta sugerida para cobrir passa mesmo à frente, e a folga do líder é real
      const y = copia(g); y.settings.cap += 300; let cobriu = 0;
      for (const p of y.faPool.filter(x => x.ovr >= FA_LEILAO_OVR && !x.rfa).sort((a, b) => b.ovr - a.ovr).slice(0, 12)) { const e = calcExpectations(p, y.settings.inflacao); S.signFAWithOffer(y, p, { years: Math.max(1, e.anos - 1), base: Math.round(e.aav * 9.8) / 10, bonus: 0, structure: e.structure }); }
      for (const q of leilaoAtual(y)?.propostas ?? []) { const x = disputa(y, q); t.ok(x.lados.length === q.rivais.length + 1 && x.lidera === (x.lados[0].eu || x.lados[0].nota === x.lados.find(l => l.eu)!.nota), 'a disputa lista todos em ordem');
        if (x.cobrir) { cobriu++; t.ok(situacao(y, { ...q, offer: { ...q.offer, ...x.cobrir } }).lidera && x.cobrir.base >= q.offer.base, 'cobrir pelo valor sugerido dá a liderança', () => JSON.stringify(x.cobrir)); }
        if (x.segundoPrecisa) { const r = q.rivais.find(z => z.teamId === x.segundoPrecisa!.teamId)!; t.ok(x.segundoPrecisa.base >= r.base, 'a folga é maior que a oferta do segundo'); r.base = x.segundoPrecisa.base; t.ok(!situacao(y, q).lidera, 'pagando a folga, o segundo passa à frente'); } }
      t.ok((leilaoAtual(y)?.propostas.length ?? 0) > 0, 'há leilões para testar');
      if (process.env.VER) console.log(id, 'leilões', leilaoAtual(y)?.propostas.length, 'cobrir', cobriu);
    }
    const r = resolverFase(g); t.ok(r.ok && g.offPhase === ph, '"Resolver por mim" funciona e não avança a fase sozinho', () => `fase ${ph}: ${r.msg}`);
    t.ok(S.capUsed(g, id) <= g.settings.cap + 0.05 || ph < 4, 'a comissão respeita o teto', () => `${id} ${S.capUsed(g, id)}`);
    if (ph < 4) t.ok(S.advanceOffPhase(g).ok, 'a fase avança depois de resolvida', () => `fase ${ph}`);
  }
  const cl = g.classesDraft?.at(-1); t.ok(cl?.ano === g.settings.temporada && cl.escolhas.length >= 4, 'o draft fica guardado com nota');
  if (cl) {
    // três anos depois: quem acertou tem nota melhor do que quem errou, e a nota fecha uma vez só
    const ano = (ovr: number) => { const y = copia(g); y.settings.temporada += 3; for (const e of cl.escolhas) { const p = [...y.players, ...y.faPool].find(x => x.id === e.id); if (p) p.ovr = ovr; } revisarClasses(y); return y; };
    const bom = ano(88), ruim = ano(50), cb = bom.classesDraft!.at(-1)!, cr = ruim.classesDraft!.at(-1)!;
    t.ok(cb.notaFinal === 'A' && cr.notaFinal === 'F' && bom.messages.some(m => /três anos depois/.test(m.subject)), 'a revisão do draft segue o que os jogadores viraram', () => `${cb.notaFinal} ${cr.notaFinal}`);
    const antes = JSON.stringify(cb); for (const p of bom.players) p.ovr = 60; t.ok(JSON.stringify(reverClasse(bom, cb)) === antes, 'a nota final não muda depois');
    // na liga toda, as notas do dia se espalham em volta da média
    const l = g.teams.map(x => { const y: GameState = { ...g, userTeam: x.id, classesDraft: [] }; return guardarClasse(y)?.notaDia; }).filter(Boolean); t.ok(new Set(l).size >= 3 && l.filter(x => x === 'A').length <= 12 && l.filter(x => x === 'F').length <= 8, 'as notas do draft se espalham pela liga', () => l.join(''));
    if (process.env.VER) console.log(id, 'liga', l.sort().join(''), 'minha', cl.notaDia, 'ano', na?.nota, na?.pts);
  }
  const v = S.validateRoster(g); t.ok(v.ok, 'o elenco fica pronto para a temporada', () => `${id}: ${v.erros.join('; ')}`);
  if (v.ok) { const n = S.newSeason(g, buildWorldFor); t.ok(n.settings.fase === 'PRE', 'a temporada seguinte começa'); }
}
t.fim(`npm run test:assistente -- --seed ${seed}`);
