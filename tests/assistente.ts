/**
 * Quem deixa tudo com a comissão: um ano inteiro no Fácil, da pré-temporada à temporada seguinte, sem travar,
 * e as regras que a primeira revisão do jogo achou quebradas. Uso: npm run test:assistente -- --seed 1
 */
import { sendInjuryMessage, interessa, isInformativa, MAX_COLETIVAS, motivoColetiva, resolveCoachVacancies } from '../src/game/messaging';
import { entrevistasDoCombine, focarRegiao, investigate, MAX_ENTREVISTAS } from '../src/game/scouting';
import { runCombine } from '../src/game/combine';
import { espalharRumores } from '../src/game/rumores';
import { vestiario } from '../src/game/holdout';
import { efeitoVestiario } from '../src/game/vestiario';
import { lockerTalk } from '../src/game/locker';
import { reunirElenco } from '../src/game/reuniaoElenco';
import type { ContractOffer, GameResult } from '../src/game/types';
import { bonusPadrao, makeContract, METAS_PRONTAS, negotiationHappiness, propostasProntas } from '../src/game/contracts';
import { playerHappiness } from '../src/game/negotiations';
import { bonusPalavra } from '../src/game/palavra';
import { newGame, buildDraftClass, buildWorldFor } from '../src/game/generate';
import * as S from '../src/game/season';
import { assistenteCompleto, prepararSemana, resolverRotina } from '../src/game/assistente';
import { boaVontade, pacienciaDificuldade } from '../src/game/dificuldade';
import { autoStarters, fillStarterHoles, melhorarTitulares } from '../src/game/formations';
import { focosAtivos } from '../src/game/gameplan';
import { GLOSSARIO } from '../src/game/glossario';
import { evaluateCoach } from '../src/game/messaging';
import { refazerMeta } from '../src/game/ownership';
import { resolverFase } from '../src/game/resolver';
import { tabelaComSeeds, computeStandings } from '../src/game/tiebreakers';
import { guardarClasse, reverClasse, revisarClasses } from '../src/game/notaDraft';
import { prioridades } from '../src/game/fimDeAno';
import { disputa, leilaoAtual, situacao, FA_LEILAO_OVR } from '../src/game/fabid';
import { focosDoRival } from '../src/game/gameplan';
import { calcExpectations } from '../src/game/contracts';
import { definirMaximo, resolverLeilao } from '../src/game/fabid';
import { fecharVenda } from '../src/game/venda';
import { folgaDaPromessa, julgarPromessa, podePrometer, premioDaPromessa, promessaAtiva, prometer } from '../src/game/promessaDono';
import { irritarGM, nivelRival, virarAnoRivais } from '../src/game/rivalidade';
import { assetValueFor } from '../src/game/trades';
import { textoMemoria, trocarGM } from '../src/game/gms';
import { numerosPorClube } from '../src/game/clubes';
import { resumoDaOffseason } from '../src/game/resumoOff';
import { alivios, assumirContrato, tetoDe } from '../src/game/tetoRivais';
import { definirMentoria, fecharMentorias, mentorias, paresPossiveis } from '../src/game/mentores';
import { personalidade } from '../src/game/personalidade';
import { pendencias } from '../src/game/pendencias';
import { semanaAcaoDeGracas } from '../src/game/sedes';
import { anunciarDespedidas, chanceDeParar, chanceNoFim, despedidasDoJogo, homenagear, responderDespedida, ultimoEmCasa, vaiParar } from '../src/game/despedida';
import { generateAiCoachFirings } from '../src/game/messaging';
import { colocarNoIr, podeVoltarIr, curarLesoesVelhas, prazoLesao, soNoAnoQueVem, tickInjuries } from '../src/game/injuries';
import { humorDe, semanaDoDono } from '../src/game/dono';
import { MINIMO } from '../src/game/urgencia';
import { raizId, separarIds } from '../src/game/ids';
import { estimateAspect, ordenarProspectos } from '../src/game/scouting';
import { abrirVaga } from '../src/game/aitrades';
import { revisarNobre } from '../src/game/nobre';
import { abrirCamp } from '../src/game/camp';
import { responderConjunto, semanaDeConjunto } from '../src/game/conjunto';
import { cumprirSuspensoes, responderSuspensao, semanaDeSuspensoes, suspender, suspenso } from '../src/game/suspensao';
import { anoDoNome, escolherNome, fecharNome } from '../src/game/nomeEstadio';
import { campeao, desfile, publicoDesfile, visitaCasaBranca } from '../src/game/desfile';
import { atrasDeBonus, avisarPoupar, derrotaSemPeso, fecharDescanso, poupar, pouparUm, titularesAptos, travada, candidatos, escalaveis, podePoupar, rivaisPoupam, rivalPoupa } from '../src/game/poupar';
import { emJogo, posicaoTravada, situacaoPlayoffs } from '../src/game/corrida';
import { abrirIndicacao, candidatosSociais, responderIndicacao } from '../src/game/homemDoAno';
import { registrarPremios, anunciarPremios, calcularPremios } from '../src/game/premios';
import { abrirSeniorBowl, acompanharSenior, fecharSenior, GRUPOS } from '../src/game/seniorBowl';
import { elegiveis, episodioHardKnocks, pressaoHardKnocks, responderHardKnocks } from '../src/game/hardknocks';
import { cenariosFinais } from '../src/game/corrida';
import { comPlacares } from '../src/game/standings';
import { conferenceOrder } from '../src/game/tiebreakers';
import { disponiveis, guardarAposentado, responderRetorno, semanaDeRetorno } from '../src/game/retorno';
import { setPlayerOvr } from '../src/game/realRosters';
import { Rng } from '../src/game/rng';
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
  // promessa ao dono: só na chegada; prêmio cresce com a dificuldade; cumprir paga, falhar custa
  { const y = copia(g); t.ok(podePrometer(y) && premioDaPromessa(y, 'win_super_bowl', 1) > premioDaPromessa(y, 'make_playoffs', 1) && premioDaPromessa(y, 'make_playoffs', 1) > premioDaPromessa(y, 'make_playoffs', 3), 'promessa difícil ou curta vale mais');
    prometer(y, 'win_super_bowl', 2); t.ok(!podePrometer(y) && promessaAtiva(y)?.ate === 2027 && folgaDaPromessa(y) > 0, 'a promessa é feita uma vez');
    const p = y.promessaDono!, caixa = S.teamById(y, 'kc').dinheiro, fim = (ano: number, campeao: boolean) => { const z = copia(y); z.settings.temporada = ano; if (campeao) z.campeoes.push({ temporada: ano, teamId: 'kc' }); julgarPromessa(z); return z; };
    t.ok(fim(2026, false).promessaDono!.status === 'ativa' && fim(2027, false).promessaDono!.status === 'quebrada' && folgaDaPromessa(fim(2027, false)) < 0, 'a promessa só quebra no fim do prazo');
    const ok = fim(2026, true); t.ok(ok.promessaDono!.status === 'cumprida' && Math.abs(S.teamById(ok, 'kc').dinheiro - caixa - p.premio) < 0.11, 'cumprir antes do prazo já paga');
    const v = copia(y); v.aVenda = { teamId: 'kc', ano: 2026 }; fecharVenda(v, new Rng(3)); t.ok(v.promessaDono!.status === 'encerrada', 'a venda do time encerra a promessa'); v.settings.temporada = 2027; v.settings.fase = 'PRE'; t.ok(podePrometer(v), 'com dono novo dá para prometer de novo'); }
  // rivalidade: encarece a troca, some com o tempo ou com GM novo
  { const y = copia(g), a = { kind: 'player' as const, playerId: S.playersOf(y, 'buf')[5].id }, antes = assetValueFor(y, 'buf', a); irritarGM(y, 'buf', 'perdeu Fulano para você em 2026'); irritarGM(y, 'buf', 'perdeu Fulano para você em 2026');
    t.ok(nivelRival(y, 'buf') === 2 && assetValueFor(y, 'buf', a) > antes && /cobra 6% a mais/.test(textoMemoria(y, 'buf')), 'rival cobra mais nas trocas', () => textoMemoria(y, 'buf'));
    virarAnoRivais(y); t.ok(nivelRival(y, 'buf') === 2, 'no mesmo ano a rivalidade fica'); y.settings.temporada += 2; virarAnoRivais(y); virarAnoRivais(y); t.ok(!nivelRival(y, 'buf') && !textoMemoria(y, 'buf'), 'sem atrito, a rivalidade esfria');
    irritarGM(y, 'buf', 'x'); trocarGM(y, 'buf', new Rng(1), new Set()); t.ok(!nivelRival(y, 'buf'), 'GM novo não herda a rivalidade'); }
  { // rotina do vestiário: com a comissão ligada nada fica à espera; desligada, tudo segue com você; e ela nunca promete
    const monta = (liga: boolean) => { const x = copia(g); x.settings.fase = 'REG'; x.settings.semana = 5; x.coachFired = false; x.assistente = { vestiario: liga }; x.conversas = {}; x.promessas = []; x.homemDoAno = { ano: x.settings.temporada, indicados: {} };
      const l = S.playersOf(x, x.userTeam).filter(p => p.status === 'TIT' && !p.lesao); x.pedidoConversa = { pid: l[0].id, ano: x.settings.temporada, prazo: 7 }; x.conflito = { a: l[1].id, b: l[2].id, tipo: 'briga', ano: x.settings.temporada, prazo: 7 }; resolverRotina(x, new Rng(4)); return x; };
    const com = monta(true), sem = monta(false);
    t.ok(!com.pedidoConversa && !com.conflito && !!com.homemDoAno!.indicados[com.userTeam] && !com.promessas!.length && com.relatorioComissao!.itens.filter(i => i.tarefa === 'vestiario').length >= 3, 'a comissão resolve a rotina do vestiário e conta o que fez');
    t.ok(!!sem.pedidoConversa && !!sem.conflito && !sem.homemDoAno!.indicados[sem.userTeam], 'sem a comissão, a rotina fica com você'); }
  { const lado = (nivel: 'facil' | 'normal' | 'dificil', id: string) => { const x = copia(g); x.dificuldade = nivel; return S.sideOf(x, id).ajuda ?? 0; }, eu = g.userTeam, outro = g.teams.find(x => x.id !== eu)!.id;
    t.ok(lado('facil', eu) > 0 && lado('facil', outro) === 0 && lado('normal', eu) === 0 && lado('dificil', eu) === 0, 'só o Fácil ajuda em campo, e só o seu time'); }
  const n = copia(g); n.dificuldade = undefined; t.ok(boaVontade(n) === 0 && pacienciaDificuldade(n) === 0, 'save antigo continua no Normal');
  // força: o quarterback pesa mais que o kicker
  const cai = (pos: string) => { const y = copia(g); for (const p of y.players) if (p.teamId === 'kc' && p.pos === pos) p.ovr -= 20; return S.teamStrength(g, 'kc') - S.teamStrength(y, 'kc'); };
  t.ok(cai('QB') > cai('K') && cai('OL') > cai('S'), 'a força do time pesa por posição', () => `QB ${cai('QB')} K ${cai('K')} OL ${cai('OL')} S ${cai('S')}`);
  // metas: time fraco não recebe cobrança de título
  t.ok(new Set(g.teams.map(x => S.colocacaoForca(g, x.id))).size === 32 && g.teams.every(a => g.teams.every(b => S.teamStrength(g, a.id) <= S.teamStrength(g, b.id) || S.colocacaoForca(g, a.id) < S.colocacaoForca(g, b.id))), 'a força da liga vai de 1º a 32º sem empate e respeita a nota');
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
{
  // teto dos rivais e contrato por escolha
  const g = novo('car'); g.settings.fase = 'OFF'; g.offPhase = 2;
  const alvo = g.teams.find(x => x.id !== 'car' && S.playersOf(g, x.id).some(p => p.pos === 'LB' && p.ovr < 82 && p.ovr >= 70 && !p.lesao))!, p = S.playersOf(g, alvo.id).find(x => x.pos === 'LB' && x.ovr < 82 && x.ovr >= 70 && !x.lesao)!;
  p.contract = makeContract({ years: 3, base: 22, bonus: 4, structure: 'BALANCED' }); p.contrato = 3; p.salario = p.contract.capHits[0]; p.tag = false; p.holdout = undefined; p.idade = 29; p.ovr = Math.min(p.ovr, 80);
  const pedido = { kind: 'player' as const, playerId: p.id }; alvo.deadCap = 0; alvo.rollover = 200; const calmo = assetValueFor(g, alvo.id, pedido);
  alvo.rollover = 0; alvo.deadCap = Math.max(0, g.settings.cap - S.capUsed(g, alvo.id) - 1);
  t.ok(tetoDe(g, alvo.id).nivel === 'apertado' && Math.abs(assetValueFor(g, alvo.id, pedido) / calmo - 0.85) < 0.01, 'time apertado vende 15% mais barato', () => `${alvo.sigla} ${assetValueFor(g, alvo.id, pedido)} ${calmo}`);
  S.teamById(g, 'car').rollover = 90; const of = alivios(g).find(x => x.p.id === p.id); t.ok(!!of && of.rodada <= 3, 'time apertado paga escolha para se livrar do contrato');
  const minhas = () => g.pickOwners.flat().filter(c => c.owner === 'car').length, antes = minhas(), uso = S.capUsed(g, 'car'), r = assumirContrato(g, p.id);
  t.ok(r.ok && p.teamId === 'car' && minhas() === antes + 1 && Math.abs(S.capUsed(g, 'car') - uso - S.capHitOf(p)) < 0.11 && g.tradeLog[0].a === 'car', 'assumir o contrato traz o jogador, a escolha e o salário', () => r.msg);
  t.ok(!assumirContrato(g, p.id).ok, 'a mesma oferta não vale duas vezes'); g.alivios!.n = 3; t.ok(!alivios(g).length, 'há limite de contratos por ano');
  // mentoria: rende, conta o que rendeu e respeita a sua escolha
  const m = novo('car'), jovem = S.playersOf(m, 'car').find(x => x.pos === 'WR')!, vet = S.playersOf(m, 'car').filter(x => x.pos === 'WR' && x !== jovem)[0];
  Object.assign(jovem, { idade: 22, ovr: 66, pot: 84, status: 'RES' }); let k = 0; while (['explosivo', 'mercenario'].includes(personalidade(vet))) vet.id = `v${k++}`; Object.assign(vet, { idade: 31, ovr: 82, status: 'TIT', moral: 80, holdout: undefined });
  t.ok(definirMentoria(m, vet.id, jovem.id, true).ok && m.mentorias![0].ovr0 === 66, 'a mentoria guarda a nota inicial'); jovem.ovr = 70; const emp = fecharMentorias(m);
  t.ok((emp.get(jovem.id) ?? 0) >= 0.5 && jovem.pot === 85 && m.messages.some(x => /mentorias renderam/.test(x.subject)), 'o jovem que evolui ganha potencial e o relatório conta'); fecharMentorias(m); t.ok(jovem.pot === 85, 'a marca do mentor vale uma vez');
  const c = novo('car'); prepararSemana(c); const n = mentorias(c).length; t.ok(n === 2 || !paresPossiveis(c).length, 'a comissão forma as mentorias', () => String(n)); const y = novo('car'); y.mentoriasMinhas = true; prepararSemana(y); t.ok(!mentorias(y).length, 'a comissão respeita as suas mentorias');
  // pendências: o que trava vem primeiro
  const z = novo('car'); for (const x of S.playersOf(z, 'car').filter(x => x.pos === 'QB')) { x.teamId = null; z.players = z.players.filter(q => q !== x); }
  const l = pendencias(z); t.ok(l[0]?.tom === 'agora' && l.findIndex(x => x.tom === 'depois') > l.map(x => x.tom).lastIndexOf('agora') && new Set(l.map(x => x.k)).size === l.length, 'pendências: o urgente vem primeiro, sem repetição', () => l.map(x => x.k).join());
}
{
  // calendário: ninguém joga duas vezes, folga só entre as semanas 5 e 14, jogos especiais no lugar
  const g = novo('det'), ts = g.teams.map(x => ({ id: x.id, conf: x.conf, div: x.div })), info = console.info; console.info = () => {};
  const mandou = new Set<string>(); let ruim = '', nob = '';
  for (let ano = 2026; ano < 2042; ano++) {
    const r = new Rng(ano * 13 + seed), ms = S.generateNFLSchedule(ts, ano, S.initialRanks(g.teams.map(x => ({ id: x.id, conf: x.conf, div: x.div, s: 50 })), r), r, ano === 2026 ? 'sea' : ts[ano % 32].id), T = semanaAcaoDeGracas(ano), nove = ano % 2 ? 'AFC' : 'NFC';
    for (const x of ts) {
      const meus = ms.filter(m => m.casa === x.id || m.fora === x.id), sem = new Set(meus.map(m => m.rodada)), folga = [...Array(18)].map((_, i) => i + 1).filter(w => !sem.has(w));
      if (meus.length !== 17 || sem.size !== 17 || folga[0] < 5 || folga[0] > 14 || folga[0] === T) ruim ||= `${ano} ${x.id} ${sem.size} folga ${folga}`;
      if (ms.filter(m => m.casa === x.id).length !== (x.conf === nove ? 9 : 8)) ruim ||= `${ano} ${x.id} jogos em casa`;
    }
    const f = ms.filter(m => m.feriado), s = ms.filter(m => m.sede); s.forEach(m => mandou.add(m.casa));
    if (f.length !== 5 || f.some(m => m.rodada !== T) || !f.some(m => m.casa === 'det') || !f.some(m => m.casa === 'dal') || s.length < 9 || s.length > 11 || !s.some(m => m.sede === 'wembley' && m.casa === 'jax')) ruim ||= `${ano} especiais ${f.length} ${s.length}`;
    {
      const camp = ano === 2026 ? 'sea' : ts[ano % 32].id, ab = ms.filter(m => m.nobre === 'abertura');
      if (ab.length !== 1 || ab[0].casa !== camp || ab[0].rodada !== 1) nob ||= `${ano} abertura ${camp} ${ab.map(m => m.id)}`;
      if (ms.some(m => m.nobre && (m.sede || m.feriado))) nob ||= `${ano} nobre em jogo especial`;
      for (let w = 1; w <= 18; w++) { const k = ms.filter(m => m.rodada === w && m.nobre).map(m => m.nobre).sort().join(); if (k !== (w === 18 ? '' : w === 1 ? 'abertura,dom,seg' : w === T ? 'dom,seg' : 'dom,qui,seg')) nob ||= `${ano} sem ${w}: ${k}`; }
      const quin = (m: any) => m.nobre === 'qui' || m.nobre === 'abertura' || (m.feriado && m.feriado !== 'sexta');
      for (const x of ts) { const n = ms.filter(m => (m.nobre || m.feriado) && (m.casa === x.id || m.fora === x.id)); if (n.length > 6) nob ||= `${ano} ${x.id} ${n.length} noites`; for (const m of n) if (m.nobre === 'seg' && n.some(y => y.rodada === m.rodada + 1 && quin(y))) nob ||= `${ano} ${x.id} segunda e quinta`; }
    }
    if (ano === 2026 && s.map(m => `${m.rodada}${m.sede}${m.casa}`).sort().join() !== ['1melbournelar', '3riodal', '4tottenhamwas', '5tottenhamjax', '6wembleyjax', '7parisno', '9madriatl', '10muniquedet', '11mexicosf'].sort().join()) ruim ||= '2026 difere da tabela real';
  }
  console.info = info; t.ok(!nob, 'horário nobre respeita as regras da grade', () => nob); t.ok(!ruim, 'calendário fecha com folgas e jogos especiais certos', () => ruim); t.ok(mandou.size >= 30, 'todos os times passam pelos jogos no exterior', () => String(mandou.size));
  t.ok([2023, 2024, 2025, 2026].map(semanaAcaoDeGracas).join() === '12,13,13,12', 'a semana de Ação de Graças bate com a real');
}
{
  // vaga aberta depois de uma troca: a dispensa não pode levar o time acima do teto
  const g = novo('buf'); g.settings.fase = 'REG'; const l = S.playersOf(g, 'cle').filter(x => x.status !== 'PS'), r = l.filter(x => x.status === 'RES' && x.pos !== 'K' && x.pos !== 'P').sort((a, b) => a.ovr - b.ovr)[0];
  r.ovr = 40; r.contract = makeContract({ years: 4, base: 1, bonus: 40, structure: 'BALANCED' }); r.contrato = 4;
  const novos = S.playersOf(g, 'nyj').filter(x => x.status === 'RES').slice(0, 54 - l.length); for (const x of novos) x.teamId = 'cle';
  g.settings.cap = S.capUsed(g, 'cle') + 2; abrirVaga(g, 'cle', novos[0]);
  t.ok(novos.length > 0 && S.playersOf(g, 'cle').filter(x => x.status !== 'PS').length === 53 && r.teamId === 'cle' && S.capUsed(g, 'cle') <= g.settings.cap, 'dispensa para abrir vaga respeita o teto', () => `${novos.length} ${r.teamId} ${S.capUsed(g, 'cle')} ${g.settings.cap}`);
}
{
  // contratar para cobrir lesão: a multa de quem sai também conta no teto
  let pior = -99, fez = 0;
  for (let i = 0; i < 12; i++) {
    const g = novo('buf'); g.settings.fase = 'REG'; const l = () => S.playersOf(g, 'cle').filter(x => x.status !== 'PS' && x.status !== 'IR');
    const f = l().find(x => x.status === 'TIT' && x.pos === 'OL')!; f.lesao = 8; f.lesaoTipo = 'joelho';
    for (const x of S.playersOf(g, 'nyj').filter(y => y.status === 'RES').slice(0, Math.max(0, 53 - l().length))) x.teamId = 'cle';
    for (const x of l()) if (x.status === 'RES') { x.contract = makeContract({ years: 4, base: 1, bonus: x.pos === 'QB' ? 40 : 4, structure: 'BALANCED' }); x.contrato = 4; if (x.pos === 'QB') x.ovr = 40; }
    const fa = g.faPool.find(x => x.pos === 'OL') ?? g.faPool[0]; Object.assign(fa, { pos: 'OL', ovr: 90, idade: 28, salario: 2 });
    g.settings.cap = Math.round((S.capUsed(g, 'cle') + 3) * 10) / 10; S.aiInSeasonSignings(g, new Rng(i * 7 + seed)); pior = Math.max(pior, S.capUsed(g, 'cle') - g.settings.cap); if (fa.teamId === 'cle') fez++;
  }
  t.ok(pior <= 0.05, 'contratação de emergência respeita o teto', () => `${pior} ${fez}`);
}
{
  // troca de horário: um jogo bem melhor entra no domingo à noite, com uma semana de aviso
  const g = novo('buf'); g.settings.fase = 'REG'; g.settings.semana = 12;
  const alvo = g.matches.filter(m => m.fase === 'REG' && m.rodada === 13), dom = alvo.find(m => m.nobre === 'dom')!, bom = alvo.find(m => !m.nobre && !m.sede && !m.feriado)!;
  for (const m of g.matches) if (m.fase === 'REG' && m.rodada < 12) { const v = (id: string) => id === bom.casa || id === bom.fora ? 2 : id === dom.casa || id === dom.fora ? 0 : 1; const c = v(m.casa), f = v(m.fora); Object.assign(m, { jogada: true, placarCasa: 10 + c * 10, placarFora: 11 + f * 10 }); }
  g.userTeam = bom.casa; revisarNobre(g);
  t.ok(!dom.nobre && alvo.filter(m => m.nobre === 'dom').length === 1 && alvo.find(m => m.nobre === 'dom')!.flex, 'jogo melhor toma o domingo à noite');
  const antes = JSON.stringify(g.matches); revisarNobre(g); t.ok(JSON.stringify(g.matches) === antes, 'o horário só muda uma vez por semana');
  g.settings.semana = 18; revisarNobre(g); t.ok(g.matches.filter(m => m.rodada === 18 && m.fase === 'REG' && m.nobre === 'dom').length === 1, 'a semana 18 fecha no domingo à noite');
  for (const m of g.matches) { delete m.nobre; delete m.flex; } g.settings.semana = 12; revisarNobre(g); t.ok(!g.matches.some(m => m.nobre && m.rodada < 12) && g.matches.some(m => m.nobre === 'seg'), 'save antigo ganha a grade das semanas que faltam');
}
{
  // treino conjunto: um convite por ano, um treino só, jovens sobem e o potencial é o limite
  const g = novo('buf'); abrirCamp(g); const msg = () => g.messages.filter(m => m.dataPayload?.conjunto);
  abrirCamp(g); t.ok(msg().length === 1 && msg()[0].availableActions!.length === 3, 'o camp abre com um convite de treino conjunto', () => String(msg().length));
  t.ok(g.matches.filter(m => m.fase === 'PRE' && m.rodada === 1).every(m => !g.matches.some(x => x.fase === 'PRE' && x.rodada === 2 && [x.casa, x.fora].includes(m.casa) && [x.casa, x.fora].includes(m.fora))), 'adversários diferentes nas duas semanas de pré-temporada');
  let subiu = 0, lesao = 0, briga = 0, n = 60;
  for (let i = 0; i < n; i++) {
    const h = copia(g); t.ok(responderConjunto(h, 'cj_1').ok && !responderConjunto(h, 'cj_2').ok, 'só um treino conjunto por ano');
    const de = new Map(h.players.map(p => [p.id, p.ovr])), les = h.players.filter(p => p.teamId === 'buf' && p.lesao).length, caixa = S.teamById(h, 'buf').dinheiro; semanaDeConjunto(h, new Rng(i * 31 + seed));
    const meus = h.players.filter(p => p.teamId === 'buf'), k = meus.filter(p => p.ovr > de.get(p.id)!); subiu += k.length;
    t.ok(k.length <= 3 && k.every(p => p.idade <= 25 && p.ovr - de.get(p.id)! === 1) && h.players.every(p => p.ovr <= Math.max(p.pot, de.get(p.id)!)), 'evolução no limite', () => k.map(p => p.nome).join());
    lesao += meus.filter(p => p.lesao).length - les; briga += S.teamById(h, 'buf').dinheiro < caixa ? 1 : 0;
    const antes = JSON.stringify(h.players.filter(p => p.teamId === 'buf')); semanaDeConjunto(h, new Rng(i)); t.ok(JSON.stringify(h.players.filter(p => p.teamId === 'buf')) === antes, 'o treino conjunto não se repete');
  }
  t.ok(subiu > 20 && lesao > 0 && lesao < n * 0.35 && briga > 0 && briga < n * 0.45, 'treino conjunto rende e tem risco', () => `${subiu} ${lesao} ${briga}`);
}
{
  // Hard Knocks: 2026 é o Seattle; depois a liga escolhe entre quem pode
  const g = novo('sea'); abrirCamp(g); const c = g.messages.find(m => m.dataPayload?.hardknocks);
  t.ok(g.hardKnocks?.teamId === 'sea' && !!c, 'Seattle é o time de 2026 e recebe as câmeras');
  const a = copia(g), b = copia(g), rep = S.teamById(g, 'sea').reputacao; responderHardKnocks(a, 'hk_abrir'); t.ok(S.teamById(a, 'sea').reputacao === Math.min(100, rep + 2) && !responderHardKnocks(a, 'hk_minimo').ok, 'abrir as portas rende reputação uma vez só');
  b.settings.semana = 2; episodioHardKnocks(b, new Rng(seed)); t.ok(b.hardKnocks!.aberto === false && b.news.some(x => x.rotulo === 'HARD KNOCKS'), 'sem resposta vale o obrigatório');
  const perdeu = { casaId: 'sea', foraId: 'ne', placarCasa: 3, placarFora: 30 } as any; for (const [h, d] of [[a, -2], [b, 0]] as const) { h.settings.fase = 'REG'; h.settings.semana = 1; const x = S.teamById(h, 'sea'), m = x.moral; pressaoHardKnocks(h, perdeu); t.ok(x.moral - m === d, 'a cobrança só pesa para quem abriu as portas', () => `${x.moral - m}`); }
  const h = copia(g); let rep8 = ''; const foi: [number, string][] = [[2026, 'sea']];
  for (let ano = 2027; ano < 2050; ano++) { h.settings.temporada = ano; h.settings.fase = 'PRE'; const pode = elegiveis(h); abrirCamp(h); const id = h.hardKnocks!.teamId; if (!pode.includes(id) || foi.some(([x, y]) => y === id && ano - x <= 8)) rep8 ||= `${ano} ${id}`; foi.push([ano, id]); }
  t.ok(!rep8 && new Set(foi.map(x => x[1])).size >= 9, 'ninguém repete o Hard Knocks em oito anos', () => rep8);
}
{
  // semana 18: sábado com dois jogos e cenários que se confirmam em outras rodadas sorteadas
  const g = novo('buf'), r = new Rng(seed * 17 + 5); g.settings.fase = 'REG'; g.settings.semana = 18;
  for (const m of g.matches) if (m.fase === 'REG' && m.rodada < 18) { const a = r.int(3, 40); Object.assign(m, { jogada: true, placarCasa: a, placarFora: a + (r.chance(0.5) ? r.int(1, 9) : -r.int(1, Math.min(a, 9))) }); }
  revisarNobre(g); const ult = g.matches.filter(m => m.fase === 'REG' && m.rodada === 18);
  t.ok(ult.filter(m => m.nobre).map(m => m.nobre).sort().join() === 'dom,sab,sab2', 'a semana 18 tem dois jogos no sábado e um no domingo à noite', () => ult.map(m => m.nobre).join());
  const antes = JSON.stringify(g.matches); revisarNobre(g); t.ok(JSON.stringify(g.matches) === antes, 'a semana 18 é definida uma vez só');
  let erro = '', vistos = 0; const rodadas = Array.from({ length: 120 }, () => ult.map(m => { const c = r.chance(0.5), b = r.int(0, 24), d = r.int(1, 24); return { matchId: m.id, pc: c ? b + d : b, pf: c ? b : b + d, vence: c ? m.casa : m.fora, perde: c ? m.fora : m.casa }; }));
  const ordens = rodadas.map(x => { const y = comPlacares(g, x); return [...conferenceOrder(y, 'AFC'), ...conferenceOrder(y, 'NFC')]; });
  for (const x of g.teams) {
    const l = cenariosFinais(g, undefined, x.id, true)!, c = l[l.length - 1], tem = (i: number, meta: string) => { const y = ordens[i].find(z => z.teamId === x.id)!; return meta === 'vaga' ? y.playoffSeed != null : meta === 'divisao' ? y.isDivisionChampion : y.playoffSeed === 1; };
    for (const k of l) rodadas.forEach((rd, i) => {
      if (k.estado === 'garantido' && !tem(i, k.meta)) erro ||= `${x.id} ${k.meta} não era garantido`;
      if (k.estado === 'fora' && tem(i, k.meta)) erro ||= `${x.id} ${k.meta} não estava fora`;
      for (const cam of k.caminhos) if (rd.some(j => j.vence === x.id) === cam.venco && cam.jogos.every(([v, p]) => rd.some(j => j.vence === v && j.perde === p))) { vistos++; if (!tem(i, k.meta)) erro ||= `${x.id} ${k.meta} ${JSON.stringify(cam)}`; }
    });
    if (!c) erro ||= `${x.id} sem cenário`;
  }
  t.ok(!erro && vistos > 100, 'o que cada time precisa se confirma', () => `${erro} ${vistos}`);
}
{
  // poupar titulares: só com a vaga garantida, sem mexer no elenco, e os rivais também poupam
  const g = novo('buf'), r = new Rng(seed * 13 + 1); g.settings.fase = 'REG'; g.settings.semana = 18;
  for (const m of g.matches) if (m.fase === 'REG' && m.rodada < 18) { const a = r.int(3, 40); Object.assign(m, { jogada: true, placarCasa: a, placarFora: a + (r.chance(0.5) ? r.int(1, 9) : -r.int(1, Math.min(a, 9))) }); }
  const sit = (id: string) => situacaoPlayoffs(g, id), eu = g.teams.find(x => sit(x.id) === 'garantido')!, sem = g.teams.find(x => sit(x.id) !== 'garantido')!;
  const y = copia(g); y.userTeam = sem.id; t.ok(!podePoupar(y) && !poupar(y, 'todos').ok, 'sem vaga garantida não dá para poupar');
  g.userTeam = eu.id; const w = copia(g); w.settings.semana = 16; t.ok(!podePoupar(w), 'antes da semana 17 não dá para poupar');
  t.ok(podePoupar(g) && poupar(g, 'principais').ok, 'com a vaga garantida dá para poupar');
  const ids = g.poupar!.ids, qb = S.playersOf(g, eu.id).find(p => p.pos === 'QB' && p.status === 'TIT'), antes = new Map(ids.map(id => { const p = g.players.find(x => x.id === id)!; return [id, [p.stats.jogos, p.status, p.lesao].join()]; }));
  t.ok(ids.length >= 5 && ids.length <= 8 && (!qb || ids.includes(qb.id) || !candidatos(g, eu.id).some(p => p.pos === 'QB')), 'o quarterback descansa junto com os principais', () => `${ids.length}`);
  t.ok(escalaveis(g, eu.id).filter(p => ids.includes(p.id)).every(p => p.status === 'PS') && escalaveis(g, eu.id).length === S.playersOf(g, eu.id).length, 'os poupados saem da súmula');
  rivaisPoupam(g); const peso = emJogo(g); for (const x of g.teams) if (x.id !== eu.id) t.ok(!rivalPoupa(g, x.id) || (!peso.get(x.id) && sit(x.id) === 'garantido'), 'rival só poupa se não tem nada a decidir', () => x.id);
  const z = S.advance(g).state; for (const id of ids) { const p = z.players.find(x => x.id === id); t.ok(!!p && [p.stats.jogos, p.status, p.lesao].join() === antes.get(id), 'poupado não joga, não se machuca e volta ao mesmo lugar', () => `${p?.nome} de ${antes.get(id)} para ${p && [p.stats.jogos, p.status, p.lesao].join()} ${p?.lesaoTipo ?? ''} ${p?.teamId}`); }
  t.ok(z.settings.fase === 'PO' && !escalaveis(z, eu.id).some(p => ids.includes(p.id) && p.status === 'PS'), 'nos playoffs todos voltam');
  const pr = z.premios!.find(p => p.temporada === z.settings.temporada)!.premios.find(p => p.id === 'moy')!; t.ok(!!pr.vencedor && pr.finalistas.length === 5 && Object.keys(z.homemDoAno!.indicados).length === 32, 'os 32 times indicam mesmo sem resposta');
  t.ok(poupar(g, 'nenhum').ok && !g.poupar, 'dá para desistir');
}
{
  // posição travada: a conta nunca erra, a comissão pergunta e a derrota não pesa
  let achou = 0, mal = '', livres = 0;
  for (let k = 0; k < 3; k++) {
    const g = novo('buf'), r = new Rng(seed * 31 + k), f = new Map(g.teams.map(x => [x.id, r.int(-12, 12)])), de = k ? 18 : 17; g.settings.fase = 'REG'; g.settings.semana = de;
    const joga = (w: GameState, m: GameState['matches'][number], q: Rng) => { const d = f.get(m.casa)! - f.get(m.fora)! + q.int(-9, 9) || 3, b = q.int(3, 24); Object.assign(m, { jogada: true, placarCasa: d > 0 ? b + d : b, placarFora: d > 0 ? b : b - d }); };
    for (const m of g.matches) if (m.fase === 'REG' && m.rodada < de) joga(g, m, r);
    const trav = g.teams.flatMap(x => { const p = posicaoTravada(g, x.id); return p ? [[x, p] as const] : []; }); achou += trav.length; livres += 32 - trav.length;
    for (let v = 0; v < 12; v++) { const w = copia(g), q = new Rng(seed * 7 + v); for (const m of w.matches) if (m.fase === 'REG' && !m.jogada) { if (v % 2) joga(w, m, q); else { const c = q.chance(0.5), b = q.int(0, 20), d = q.int(1, 17); Object.assign(m, { jogada: true, placarCasa: c ? b + d : b, placarFora: c ? b : b + d }); } }
      for (const [x, p] of trav) { const fim = S.conferenceOrder(w, x.conf).find(y => y.teamId === x.id)!.playoffSeed; if (fim !== p) mal = `${x.id} ${p} virou ${fim}`; } }
    const um = trav.find(([x]) => candidatos(g, x.id, 99).length > 10); if (!um) continue;
    g.userTeam = um[0].id; g.assistente = assistenteCompleto(); g.coachFired = false; const joguei = S.playersOf(g, g.userTeam).filter(p => p.status === 'TIT' && !p.lesao && p.pos === 'RB')[0]; joguei.incentivo = { tipo: 'jogos', valor: 1, anos: 1 }; joguei.stats.jogos = 14;
    avisarPoupar(g); const msg = g.messages.find(m => m.dataPayload?.poupar)!; t.ok(travada(g) === um[1] && msg.availableActions?.length === 3 && msg.body.includes(joguei.nome) && !/undefined|NaN|null/.test(msg.body), 'com a posição travada a comissão pergunta', () => msg?.body);
    if (process.env.VER) console.log(msg.subject + '\n' + msg.body + '\n' + msg.availableActions!.map(x => x.label).join(' | '));
    t.ok(atrasDeBonus(g).some(x => x.p === joguei) && poupar(g, 'todos').ok && !g.poupar!.ids.includes(joguei.id) && g.poupar!.ids.length > 8 && !msg.availableActions, 'descansar todos deixa em campo quem está atrás de bônus', () => `${g.poupar?.ids.length}`);
    const n = g.poupar!.ids.length, x0 = g.poupar!.ids[0]; t.ok(pouparUm(g, x0).ok && g.poupar!.ids.length === n - 1 && pouparUm(g, x0).ok && g.poupar!.ids.length === n, 'dá para escolher um a um');
    const lotado = titularesAptos(g).find(p => !g.poupar!.ids.includes(p.id) && p !== joguei); if (lotado) t.ok(!pouparUm(g, lotado.id).ok, 'sem reserva saudável ninguém sai', () => lotado.nome);
    for (const [pos, min] of Object.entries(MINIMO)) t.ok(escalaveis(g, g.userTeam).filter(p => p.pos === pos && p.status !== 'PS' && p.status !== 'IR' && !p.lesao).length >= Math.min(min, S.playersOf(g, g.userTeam).filter(p => p.pos === pos && p.status === 'TIT' && !p.lesao).length), 'com todos descansando a escalação fecha', () => pos);
    const q = g.players.find(p => p.id === x0)!; q.recaida = 3; const z = copia(g); fecharDescanso(z, de); t.ok(!z.players.find(p => p.id === x0)!.recaida, 'quem descansa chega inteiro');
    const h = humorDe(z).v; semanaDoDono(z, z.teams.find(x => x.id !== z.userTeam)!.id, -30, de); t.ok(humorDe(z).v === h && derrotaSemPeso(z, z.userTeam, de), 'perder poupando não irrita o dono');
    const fim = S.advance(g).state; t.ok(!fim.messages.some(m => m.dataPayload?.poupar && m.week === de && m.availableActions?.length), 'a pergunta fecha com o jogo');
  }
  t.ok(!mal && achou > 0 && livres > 40, 'posição travada não muda mais', () => `${mal} ${achou} travados`);
}
{
  // suspensões: fica fora da súmula, cumpre só quando o time joga, e o recurso adia a pena
  const g = novo('kc'); g.settings.fase = 'REG'; g.settings.semana = 4; const p = S.playersOf(g, 'kc').find(x => x.pos === 'LB' && x.status === 'TIT')!;
  suspender(g, p, 'violento', 1); const na = (y: GameState) => escalaveis(y, 'kc').find(x => x.id === p.id)!.status !== 'PS'; t.ok(!na(g) && p.status === 'TIT', 'suspenso sai da súmula e mantém a vaga');
  const a = copia(g); cumprirSuspensoes(a, new Set(['ne'])); t.ok(!na(a), 'folga não conta'); cumprirSuspensoes(a, new Set(['kc'])); t.ok(na(a) && !responderSuspensao(a, `su_sim_${p.id}`).ok, 'cumpriu, voltou');
  let caiu = 0; for (let i = 0; i < 300; i++) { const b = i ? { ...g, players: g.players.map(x => x.id === p.id ? { ...x, suspenso: { jogos: 1, motivo: 'violento' as const } } : x), messages: copia({ messages: g.messages } as GameState).messages, teams: copia({ teams: g.teams } as GameState).teams, news: [] } as GameState : copia(g); const q = b.players.find(x => x.id === p.id)!; if (!responderSuspensao(b, `su_sim_${p.id}`).ok) t.ok(false, 'recurso é aceito uma vez'); if (!na(b)) t.ok(false, 'quem recorre joga'); b.settings = { ...b.settings, fase: 'PO' }; semanaDeSuspensoes(b, new Rng(seed * 1000 + i)); if (!suspenso(q)) caiu++; }
  t.faixa(caiu / 300, 0.25, 0.45, 'o recurso é aceito em cerca de um terço dos casos');
  let tot = 0, real = ''; const h = copia(g); h.players.forEach(x => { x.suspenso = undefined; }); for (let i = 0; i < 180; i++) { semanaDeSuspensoes(h, new Rng(seed * 77 + i)); for (const x of h.players) if (x.suspenso) { tot++; if (!x.id.startsWith('d') && x.suspenso.motivo !== 'violento') real = x.nome; x.suspenso = undefined; } }
  t.ok(!real, 'jogador real só é suspenso por lance de jogo', () => real); t.faixa(tot / 10, 5, 17, 'suspensões por temporada na liga');
}
{
  // nome do estádio: propostas a cada cinco anos, dinheiro contra torcida
  const g = novo('gb'); for (g.settings.temporada = 2027; g.settings.temporada < 2031 && !g.messages.some(m => m.dataPayload?.nome); g.settings.temporada++) { anoDoNome(g); if (g.messages.some(m => m.dataPayload?.nome)) break; }
  const m = g.messages.find(x => x.dataPayload?.nome); t.ok(!!m && m.availableActions!.length === 3, 'a proposta chega até a quarta temporada');
  const a = copia(g), b = copia(g), T = (y: GameState) => S.teamById(y, 'gb'), d = T(g).dinheiro; t.ok(escolherNome(a, 'ne_grande').ok && T(a).dinheiro > d + 5 && T(a).hostilidade < T(g).hostilidade && T(a).estadioNome !== T(g).estadioNome && !escolherNome(a, 'ne_local').ok, 'vender o nome rende e esfria a torcida');
  fecharNome(b); t.ok(T(b).estadioNome === T(g).estadioNome && T(b).dinheiro === d && T(b).hostilidade > T(g).hostilidade, 'sem resposta o nome fica');
  const x = T(a).dinheiro; a.settings.temporada++; anoDoNome(a); t.ok(T(a).dinheiro > x + 5 && a.messages.filter(y => y.dataPayload?.nome).length === 1, 'o patrocínio paga todo ano, sem perguntar de novo'); a.settings.temporada += 4; anoDoNome(a); t.ok(a.messages.filter(y => y.dataPayload?.nome).length === 2, 'depois de cinco anos há nova disputa');
}
{
  // título: desfile e Casa Branca
  const g = novo('buf'), ano = g.settings.temporada; g.campeoes.push({ temporada: ano, teamId: 'buf' }); const r = S.teamById(g, 'buf').reputacao, n = g.news.length; desfile(g); t.ok(S.teamById(g, 'buf').reputacao === Math.min(100, r + 2) && publicoDesfile(g, ano) > 3e5 && g.news.length === n + 1, 'o campeão desfila');
  g.settings.temporada++; visitaCasaBranca(g); t.ok(g.news.some(x => x.rotulo === 'CASA BRANCA'), 'e visita a Casa Branca'); const k = g.news.length; g.settings.temporada++; visitaCasaBranca(g); t.ok(g.news.length === k, 'uma vez só');
}
{
  // Homem do Ano: 31 indicações, a sua por mensagem, e só se vence uma vez
  const g = novo('kc'); g.settings.fase = 'REG'; g.settings.semana = 13; abrirIndicacao(g); abrirIndicacao(g);
  const l = g.messages.filter(m => m.dataPayload?.homem); t.ok(l.length === 1 && l[0].availableActions!.length === 3 && Object.keys(g.homemDoAno!.indicados).length === 31, 'os rivais indicam e a sua escolha chega uma vez');
  const [outro, id] = l[0].availableActions!.map(a => a.id.slice(3)), p = g.players.find(x => x.id === id)!, m = p.moral; t.ok(responderIndicacao(g, id).ok && p.moral === Math.min(99, m + 3) && !responderIndicacao(g, outro).ok, 'indicar vale uma vez e anima o jogador');
  registrarPremios(g); const pr = g.premios!.find(x => x.temporada === g.settings.temporada)!, v = pr.premios.find(x => x.id === 'moy')!.vencedor!, rep = S.teamById(g, v.teamId).reputacao; anunciarPremios(g);
  const q = g.players.find(x => x.id === v.playerId)!; t.ok(q.patches?.some(x => x.id === 'moy') && S.teamById(g, v.teamId).reputacao >= Math.min(100, rep + 2) && !candidatosSociais(g, v.teamId).includes(q), 'quem vence ganha o patch, e não concorre de novo');
}
{
  // dez anos de técnicos trocados: quem repõe o coordenador promovido não derruba o nível da liga
  const g = novo('kc'), rng = new Rng(seed), co = () => g.staff.filter(x => x.teamId && x.funcao.startsWith('Coordenador')), media = () => co().reduce((a, x) => a + x.nivel, 0) / co().length, antes = media();
  for (let ano = 0; ano < 10; ano++) { for (let i = 0; i < 8; i++) { const x = g.teams[(ano * 8 + i * 3) % 32]; if (x.id !== 'kc') g.jobOpenings.push({ ...({} as (typeof g.jobOpenings)[number]), id: 9e5 + ano * 10 + i, teamId: x.id, reason: 'fired_coach', isFilled: false }); } resolveCoachVacancies(g, rng, true); }
  t.ok(co().length === 64 && Math.abs(media() - antes) < 0.5, 'os coordenadores da liga mantêm o nível', () => `${antes} -> ${media()} (${co().length})`);
}
{
  // Técnico do Ano: o maior salto só vale com campanha positiva
  const g = novo('kc'); for (const m of g.matches) if (m.fase === 'REG') { m.jogada = true; m.placarCasa = 20; m.placarFora = 10; }
  const tab = computeStandings(g), a = g.teams.find(x => tab.get(x.id)!.winPct < 0.5)!; for (const x of g.teams) x.histCampanha = [x === a ? 0 : 1];
  const v = calcularPremios(g).premios.find(x => x.id === 'coy')!.tecnico!; t.ok(tab.get(v.teamId)!.winPct > 0.5, 'o Técnico do Ano tem campanha positiva', () => v.linha);
}
{
  // Ofensivo do Ano e Retorno: vale quem se destaca na própria posição, não quem joga na posição que soma mais
  const g = novo('kc'), pos = (k: string) => g.players.filter(p => p.teamId && p.pos === k && p.ovr >= 76), base = { QB: { py: 4300, ptd: 30, int: 9 }, RB: { ry: 1200, rtd: 10, rec: 40, recYds: 300 }, WR: { rec: 85, recYds: 1150, recTD: 8 }, CB: { tackles: 50, intDef: 4, passesDefended: 12 } };
  for (const [k, st] of Object.entries(base)) for (const p of pos(k)) Object.assign(p.stats, { jogos: 17, ...st });
  const wr = pos('WR')[0], cb = pos('CB')[0]; Object.assign(wr.stats, { rec: 140, recYds: 1900, recTD: 16 }); Object.assign(cb.stats, { intDef: 10, passesDefended: 25 });
  for (const p of [cb, pos('QB')[0]]) { p.rookie = false; p.hist = [[g.settings.temporada - 1, 'kc', p.ovr, 5] as never]; }
  {
    // o MVP nunca leva também o Ofensivo do Ano, nem num save com os prêmios já calculados pela regra antiga
    const h = copia(g), qb = h.players.find(p => p.teamId === 'kc' && p.pos === 'QB' && p.ovr >= 76)!; Object.assign(qb.stats, { jogos: 17, py: 5600, ptd: 55, int: 4 });
    const c = calcularPremios(h), de = (id: string) => c.premios.find(x => x.id === id)!; t.ok(de('mvp').vencedor?.playerId === qb.id && !de('opoy').finalistas.some(f => f.playerId === qb.id) && !!de('opoy').vencedor, 'MVP e Ofensivo do Ano são jogadores diferentes');
    const novoOpoy = de('opoy').vencedor!.playerId; de('opoy').finalistas.unshift(de('mvp').vencedor!); de('opoy').vencedor = de('mvp').vencedor; h.premios = [c]; anunciarPremios(h);
    t.ok(de('opoy').vencedor?.playerId === novoOpoy && !h.players.find(p => p.id === qb.id)!.patches?.some(x => x.id === 'opoy'), 'save antigo: o OPOY passa ao finalista seguinte');
    h.campeoes = [{ temporada: h.settings.temporada - 1, teamId: 'buf' }]; t.ok(!campeao(h, h.settings.temporada), 'o campeão do ano passado não aparece na chave deste ano');
  }
  const pr = calcularPremios(g).premios, quem = (id: string) => pr.find(x => x.id === id)!.vencedor?.playerId; t.ok(quem('opoy') === wr.id, 'a temporada histórica de um WR vence o Ofensivo do Ano'); t.ok(quem('cpoy') === cb.id, 'um CB pode ser o Retorno do Ano', () => String(quem('cpoy')));
}
{
  // Senior Bowl: os olheiros vão sozinhos ao grupo que mais falta, uma vez por ano, com relatório até o segundo
  const g = novo('kc'); g.settings.fase = 'OFF'; g.offPhase = 1; for (const p of g.draftClass) p.scout!.reports = p.id.length % 2 ? 2 : 0;
  const antes = new Map(g.draftClass.map(p => [p.id, p.scout!.reports])); abrirSeniorBowl(g, new Rng(seed)); abrirSeniorBowl(g, new Rng(seed + 1));
  const l = g.draftClass.filter(p => p.scout?.senior), pos = GRUPOS[g.seniorBowl!.grupo!].pos, m = g.messages.filter(x => x.dataPayload?.senior); t.ok(l.length === 100 && l.some(p => p.id === g.seniorBowl!.mvp), '100 prospectos vão ao Senior Bowl');
  t.ok(m.length === 1 && isInformativa(m[0]) && g.draftClass.every(p => p.scout!.reports === (p.scout!.senior && pos.includes(p.pos) && antes.get(p.id)! < 2 ? antes.get(p.id)! + 1 : antes.get(p.id))) && !acompanharSenior(g, 'defesa').ok, 'só um grupo ganha relatório, uma vez, sem pedir decisão');
  const f = copia(g); f.seniorBowl!.grupo = undefined; fecharSenior(f); t.ok(!!f.seniorBowl!.grupo, 'save antigo com a escolha em aberto: a comissão decide'); f.seniorBowl = undefined; fecharSenior(f); t.ok(!f.seniorBowl, 'save antigo passa sem Senior Bowl');
}
{
  // scouting enxuto: região e entrevistas acontecem sozinhas, o board vem primeiro, e investigar depois do combine traz a conversa
  const g = novo('chi'), alvo = [...g.draftClass].sort((a, b) => a.pot - b.pot)[0]; alvo.scout!.onBoard = true; focarRegiao(g); const reg = g.scoutRegiao; focarRegiao(g);
  t.ok(!!reg && g.scoutRegiao === reg && g.draftClass.filter(p => p.scout!.regional).every(p => p.scout!.reports >= 1) && g.draftClass.some(p => p.scout!.regional), 'os olheiros escolhem a região sozinhos');
  runCombine(g, new Rng(seed)); entrevistasDoCombine(g); entrevistasDoCombine(g);
  t.ok(g.draftClass.filter(p => p.scout!.entrevista).length === MAX_ENTREVISTAS && !!alvo.scout!.entrevista, 'o combine entrevista 12, com o board primeiro');
  const p = g.draftClass.find(x => !x.scout!.entrevista && x.scout!.reports < 2)!; g.scoutBudget = 1; t.ok(investigate(g, p.id).ok && !!p.scout!.entrevista, 'investigar depois do combine revela a personalidade');
  espalharRumores(g, new Rng(seed)); t.ok(!!g.rumores?.length && g.rumores.every(r => !!r.parecer), 'os rumores já chegam com a opinião dos olheiros');
}
{
  // notícias: rotina só do seu time e da divisão; a situação no elenco explica por que não dá
  let g = novo('kc'); const div = g.teams.filter(x => x.conf === S.teamById(g, 'kc').conf && x.div === S.teamById(g, 'kc').div).map(x => x.id);
  t.ok(interessa(g, ['kc']) && div.every(d => interessa(g, [d])) && !interessa(g, [g.teams.find(x => !div.includes(x.id))!.id, null]), 'interessa: seu time e a divisão');
  const vistas = new Set<string>(); for (let i = 0; i < 12; i++) { g = S.advance(g).state; for (const n of g.news) vistas.add(`${n.id}|${n.rotulo}|${n.texto}`); }
  const riv = [...vistas].filter(x => x.includes('|RIVALIDADE|')); t.ok(riv.every(x => /\bKC\b/.test(x)), 'clássico dos outros não vira notícia', () => riv.find(x => !/\bKC\b/.test(x)) ?? ''); t.ok(vistas.size > 30 && vistas.size < 150, 'volume de notícias', () => `${vistas.size} em 12 semanas`);
  const res = S.playersOf(g, 'kc').find(p => p.status === 'RES' && p.pos === 'QB'), tit = S.playersOf(g, 'kc').find(p => p.status === 'TIT' && p.pos === 'QB'); if (res && tit && S.playersOf(g, 'kc').filter(p => p.status === 'TIT' && ['QB', 'RB', 'WR', 'TE', 'OL'].includes(p.pos)).length === 11) { t.ok(!!S.motivoStatus(g, res, 'TIT'), 'com 11 titulares, a reserva espera'); S.setStatus(g, res.id, 'TIT'); t.ok(res.status === 'RES', 'e não entra à força'); S.setStatus(g, tit.id, 'RES'); S.setStatus(g, res.id, 'TIT'); t.ok(res.status === 'TIT', 'abriu a vaga, entra'); }
}
{
  // propostas prontas: da mais segura à mais arriscada, com a chance prometida, e a segura fecha mesmo
  const g = novo('phi'), infl = g.settings.inflacao, rep = S.teamById(g, 'phi').reputacao; let vistos = 0;
  for (const p of [...S.playersOf(g, 'phi'), ...g.faPool.slice(0, 40)]) {
    const e = calcExpectations(p, infl), nota = (o: ContractOffer) => p.teamId ? negotiationHappiness(p, o, infl, { lealdade: true }).total : playerHappiness(p, o, infl, rep).value;
    const l = propostasProntas(e, nota, Math.max(5, e.aav * 2)); vistos += l.length;
    t.ok(l.length >= 1 && l.length <= 3 && l.every((o, i) => o.years === e.anos && o.bonus === bonusPadrao(o) && (!i || o.base < l[i - 1].base && nota(o) <= nota(l[i - 1]))), 'propostas prontas vão da segura à arriscada', () => `${p.nome}: ${l.map(o => `${o.base}=${nota(o)}`).join(' ')}`);
    t.ok(l.every((o, i) => l.length < 3 || nota(o) >= METAS_PRONTAS[i] || i === 0), 'cada proposta entrega a chance da faixa', () => `${p.nome}: ${l.map(nota).join(' ')}`);
  }
  for (const p of S.playersOf(g, 'phi').filter(x => calcExpectations(x, infl).aav > 3)) { const e = calcExpectations(p, infl), o = { years: e.anos, base: e.aav * 0.5, structure: e.structure, bonus: 0 }; t.ok(negotiationHappiness(p, o, infl, { lealdade: true }).total <= 10 && playerHappiness(p, o, infl, rep).value <= 10, 'metade do pedido é recusada', () => p.nome); }
  { const p = S.playersOf(g, 'phi').sort((a, b) => b.ovr - a.ovr)[0], e = calcExpectations(p, infl), nota = (o: ContractOffer) => negotiationHappiness(p, o, infl, { lealdade: true }).total, l = propostasProntas(e, nota, e.aav * 0.7); t.ok(l.length === 1 && l[0].base <= e.aav * 0.7 + 0.06 && nota(l[0]) < 65, 'com pouco teto sobra só a maior oferta que cabe', () => l.map(o => `${o.base}=${nota(o)}`).join(' ')); }
  t.ok(vistos > 150, 'quase todo jogador tem escolha', () => `${vistos}`);
  g.settings.fase = 'REG'; g.dificuldade = 'normal'; const p = S.playersOf(g, 'phi').filter(x => x.contrato === 1 && !x.tag && x.status !== 'PS').sort((a, b) => a.ovr - b.ovr)[0], q = propostasProntas(calcExpectations(p, infl), o => negotiationHappiness(p, o, infl, { lealdade: true, palavra: bonusPalavra(g, p.id) + boaVontade(g) }).total, 40)[0];
  const r = S.negotiateContract(g, p.id, q); t.ok(r.ok, 'a proposta segura fecha na hora', () => `${p.nome}: ${r.msg}`);
}
{
  // vestiário: um número, uma ação por semana, efeito pequeno em campo
  const g = novo('det'); g.settings.fase = 'REG'; const v = vestiario(g, 'det'); t.ok(v > 0 && v <= 99 && Math.abs(efeitoVestiario(v)) <= 1 && efeitoVestiario(99) === 1 && efeitoVestiario(0) === -1, 'o vestiário vale no máximo 1 ponto');
  t.ok(lockerTalk(g, 'motivar').ok && vestiario(g, 'det') > v && !lockerTalk(g, 'cobrar').ok && !reunirElenco(g, new Rng(seed)).ok, 'uma ação de vestiário por semana'); g.settings.semana++; t.ok(lockerTalk(g, 'motivar').ok, 'na semana seguinte dá para falar de novo');
}
{
  // lesão coberta pela comissão só informa; longa ou de QB pede atenção
  const g = novo('buf'); g.settings.fase = 'REG'; const el = S.playersOf(g, 'buf'), avisa = (p: (typeof el)[number], sem: number) => { g.messages = []; p.lesao = sem; sendInjuryMessage(g, p, sem, 'Lesão no joelho'); p.lesao = 0; return isInformativa(g.messages[0]); };
  for (const p of el.filter(x => x.pos === 'WR')) { p.lesao = 0; p.status = 'RES'; p.ovr = 72; } const wr = el.find(x => x.pos === 'WR')!, qb = el.filter(x => x.pos === 'QB').sort((a, b) => b.ovr - a.ovr)[0]; wr.status = 'TIT'; wr.ovr = 80;
  t.ok(avisa(wr, 5) && !avisa(wr, 10) && !avisa(qb, 5), 'lesão com reserva à altura não pede nada');
  // códigos: classes de anos diferentes nunca se repetem, mesmo com a página recarregada; saves antigos são separados
  { const h = novo('kc'), y27 = buildDraftClass(new Rng(1), 2027); novo('kc'); const y28 = buildDraftClass(new Rng(2), 2028);
    t.ok(new Set([...h.players, ...h.faPool, ...h.draftClass, ...y27, ...y28].map(p => p.id)).size === h.players.length + h.faPool.length + h.draftClass.length + y27.length + y28.length, 'cada jogador tem um código só dele');
    const a = h.players[0], b = h.faPool[0], c = h.draftClass[0], d = h.draftClass[1]; a.hist = [[2025, 'kc', 80, 17, 0, 0, 0]]; c.id = a.id; d.id = b.id; c.nome = 'Novato Um'; d.nome = 'Novato Dois';
    const nota = JSON.stringify(estimateAspect(c, 'pot')), ida = a.id, idb = b.id; h.boardOrdem = [c.id]; h.seniorBowl = { ano: 2026, mvp: d.id };
    h.draftState = { round: 1, pick: 1, order: [], done: false, projecao: { [c.id]: 1, [d.id]: 2 }, log: [{ playerId: c.id, nome: c.nome }] } as unknown as typeof h.draftState; h.news.unshift({ id: 1, rotulo: 'X', texto: `${a.nome} treinou`, playerIds: [a.id] } as (typeof h.news)[number]);
    t.ok(separarIds(h) === 2 && a.id === ida && b.id === idb && c.id !== ida && d.id !== idb && raizId(c.id) === ida, 'quem chegou antes fica com o código');
    t.ok(h.boardOrdem[0] === c.id && h.seniorBowl.mvp === d.id && h.draftState!.projecao![c.id] === 1 && h.draftState!.projecao![ida] === undefined && h.draftState!.log![0].playerId === c.id && h.news[0].playerIds![0] === ida, 'as referências seguem o dono certo');
    t.ok(JSON.stringify(estimateAspect(c, 'pot')) === nota && separarIds(h) === 0, 'a nota do scout não muda, e abrir de novo não mexe em nada'); }
  // a estimativa do potencial nunca fica abaixo da do OVR, e o valor real continua dentro da faixa
  for (const p of novo('kc').draftClass) for (const r of [0, 1, 2, 3]) { p.scout!.reports = r; const o = estimateAspect(p, 'ovr'), q = estimateAspect(p, 'pot');
    t.ok(q.lo >= o.lo && q.hi >= o.hi && q.center >= o.center && p.pot >= q.lo && p.pot <= q.hi, 'potencial estimado nunca é pior que o OVR', () => `${p.nome} ${o.label} ${q.label} (${p.ovr}/${p.pot})`); }
  // sem investigar ninguém, o topo da lista ainda é de quem é bom: metade dos 20 primeiros está entre os 40 melhores de verdade
  { const c = novo('kc').draftClass; for (const p of c) p.scout!.reports = 0; for (const k of ['pot', 'ovr'] as const) { const bons = new Set(c.filter(p => p.pos !== 'K' && p.pos !== 'P').sort((a, b) => b[k] - a[k]).slice(0, 40).map(p => p.id)), n = ordenarProspectos(c, k, new Map()).slice(0, 20).filter(p => bons.has(p.id)).length; t.ok(n >= 10, 'o topo da lista do draft faz sentido', () => `${k}: ${n} de 20`); } }
  // ordenar por potencial ou OVR segue o número da tela, e não entrega a nota real
  { const c = novo('kc').draftClass.map((p, i) => ({ ...p, scout: { ...p.scout!, reports: i % 4 } })), proj = new Map(c.map((p, i) => [p.id, i]));
    for (const k of ['pot', 'ovr'] as const) { const l = ordenarProspectos(c, k, proj).filter(p => p.pos !== 'K' && p.pos !== 'P').map(p => parseInt(estimateAspect(p, k).label)); t.ok(l.length > 200 && l.every((v, i) => !i || v <= l[i - 1]), 'a lista do draft segue o número que aparece', () => `${k}: ${l.slice(0, 12)}`); } }
  // lesão longa: sem clube também se recupera, ninguém leva para o ano seguinte, e a IA não assina machucado
  { const h = novo('kc'); h.settings.fase = 'REG'; h.settings.semana = 6; const a = S.playersOf(h, 'kc').filter(p => p.pos === 'WR'), f = h.faPool[0];
    for (const p of [...a, f]) { p.lesao = p.lesaoTotal = 24; p.lesaoTipo = 'joelho'; p.stats.jogos = 3; } a[0].status = 'IR'; a[0].irAte = 10;
    t.ok(prazoLesao(h, f) === 'volta na próxima temporada' && prazoLesao(h, { lesao: 5 }) === '5 sem.' && soNoAnoQueVem(h, 17) && !soNoAnoQueVem(h, 16), 'o prazo diz quando a volta é só no ano que vem');
    curarLesoesVelhas({ ...h, lesoesEmDia: undefined }); t.ok(f.lesao === 24, 'lesão deste ano não é apagada ao abrir o save'); f.stats.jogos = 0; const velho = { ...h, lesoesEmDia: undefined }; curarLesoesVelhas(velho); t.ok(f.lesao === 0 && a[1].lesao === 24, 'lesão esquecida do ano anterior some do save antigo');
    f.lesao = 24; tickInjuries(h); t.ok(f.lesao === 23, 'agente livre também se recupera'); f.lesao = 24; f.ovr = 95; const antes = h.faPool.length; S.enforceAllCompliance(h); t.ok(h.faPool.includes(f) && antes > 0, 'nenhum time assina quem está machucado');
    h.settings.fase = 'PO'; h.settings.semana = 4; let x = h; while (x.settings.fase !== 'OFF') x = S.advance(x).state;
    t.ok([...x.players, ...x.faPool].every(p => !p.lesao && !p.lesaoTipo && p.status !== 'IR' && p.irAte === undefined), 'a offseason começa sem lesionados'); }
  // coordenadores começam com o estilo que combina, sem mexer no que você escolheu
  const oc = g.staff.find(x => x.teamId === 'buf' && x.funcao === 'Coordenador Ofensivo')!, dc = g.staff.find(x => x.teamId === 'buf' && x.funcao === 'Coordenador Defensivo')!; oc.estilo = 'conservador'; dc.estilo = undefined; g.assistente = undefined; prepararSemana(g);
  t.ok(oc.estilo === 'conservador' && !!dc.estilo, 'só o coordenador sem estilo recebe um');
}
{
  // calouros: a 1ª rodada real chega pronta para jogar e os craques gerados não chegam no auge
  const g = novo('kc'), real = g.players.filter(p => p.rookie), dl = Math.max(...real.filter(p => p.pos === 'DL').map(p => p.ovr));
  t.ok(real.filter(p => p.ovr >= 70 && p.pos !== 'K' && p.pos !== 'P').length >= 28 && dl >= 70, 'a 1ª rodada real chega pronta', () => `${dl}`);
  for (let i = 0; i < 6; i++) { const c = buildDraftClass(new Rng(seed * 10 + i)).filter(p => p.pos !== 'K' && p.pos !== 'P'), topo = c.filter(p => p.ovr >= 84); t.ok(topo.length >= 3 && topo.length <= 14 && c.every(p => p.ovr <= 94) && c.filter(p => p.pot >= 92).length >= 3, 'classe gerada tem craques sem exagero', () => `${topo.length} ${Math.max(...c.map(p => p.ovr))}`); }
}
{
  // coletiva só em jogo grande ou crise
  const g = novo('buf'); g.settings.fase = 'REG'; g.settings.semana = 5; const r = (casaId: string, foraId: string, placarCasa: number, placarFora: number) => ({ casaId, foraId, placarCasa, placarFora } as GameResult);
  t.ok(!motivoColetiva(g, r('buf', 'chi', 24, 20), false), 'jogo comum não tem coletiva'); t.ok(!!motivoColetiva(g, r('buf', 'chi', 3, 34), false), 'derrota pesada tem'); t.ok(!motivoColetiva(g, r('mia', 'buf', 20, 23), true), 'clássico no começo do ano não tem');
  g.settings.semana = 12; t.ok(!!motivoColetiva(g, r('mia', 'buf', 20, 23), true) && !motivoColetiva(g, r('mia', 'buf', 10, 27), true), 'clássico na reta final só tem se foi decidido no fim'); g.settings.semana = 5;
  g.imprensa = { n: 1, temas: {}, frases: {}, decl: [], coletivas: { ano: g.settings.temporada, n: 1, ult: 4 } }; t.ok(!motivoColetiva(g, r('buf', 'chi', 3, 34), false), 'há folga entre coletivas');
  g.imprensa.coletivas = { ano: g.settings.temporada, n: MAX_COLETIVAS, ult: 1 }; g.settings.semana = 15; t.ok(!motivoColetiva(g, r('buf', 'chi', 3, 34), false), 'há um limite por ano'); g.settings.fase = 'PO'; g.settings.semana = 1; t.ok(!!motivoColetiva(g, r('buf', 'chi', 24, 20), false), 'nos playoffs sempre tem');
}
{
  // volta da aposentadoria
  const cen = () => { const g = novo('kc'); g.settings.fase = 'REG'; g.settings.semana = 5; const q = S.playersOf(g, 'kc').filter(x => x.pos === 'QB').sort((a, b) => b.ovr - a.ovr); q[0].lesao = 9; for (const x of q.slice(1)) setPlayerOvr(x, 55); return g; };
  const g = cen(); semanaDeRetorno(g, new Rng(seed)); const msg = g.messages.find(m => m.dataPayload?.retorno);
  t.ok(!!msg && msg.availableActions!.length === 3 && /Russell Wilson/.test(msg.body), 'QB fora por semanas abre a ligação para veteranos', () => msg?.body ?? 'sem mensagem');
  semanaDeRetorno(g, new Rng(seed + 1)); t.ok(g.messages.filter(m => m.dataPayload?.retorno).length === 1, 'um aviso por lesão');
  let sim = false, nao = false;
  for (let i = 0; i < 40 && !(sim && nao); i++) {
    const h = copia(g), id = h.messages.find(m => m.dataPayload?.retorno)!.availableActions![0].playerId!; h.settings.cap = 400;
    const cheio = responderRetorno(h, id, new Rng(i + 1)); if (!cheio.ok) { const r = S.playersOf(h, 'kc').filter(x => x.status === 'RES' && x.pos === 'WR')[0]; h.players = h.players.filter(x => x !== r); } else continue;
    responderRetorno(h, id, new Rng(i + 1)); const p = h.players.find(x => x.id === id);
    if (p) { sim = true; t.ok(p.teamId === 'kc' && p.contrato === 1 && chanceNoFim(h, p, 0) === 1 && !h.recemAposentados!.some(x => x.p.id === id) && Number.isFinite(S.capUsed(h, 'kc')), 'quem volta assina só até o fim da temporada'); }
    else { nao = true; t.ok(!responderRetorno(h, id, new Rng(1)).ok, 'cada veterano atende uma vez por temporada'); }
  }
  t.ok(sim && nao, 'a ligação às vezes dá certo');
  const k = cen(); const ap = { ...S.playersOf(k, 'buf').find(x => x.pos === 'QB')!, idade: 38, ovr: 80 }; k.recemAposentados = []; guardarAposentado(k, ap); k.settings.temporada += 1; t.ok(disponiveis(k).length === 1, 'quem para no jogo entra na lista'); k.settings.temporada += 2; t.ok(disponiveis(k).length === 0, 'depois de duas temporadas não volta');
}
{
  // despedida: avisa na semana 10, homenagem no último jogo em casa e aposentadoria no fim
  const g = novo('car'); g.settings.fase = 'REG'; g.settings.semana = 10;
  const p = S.playersOf(g, 'car').find(x => x.pos === 'OL' && x.status === 'TIT')!; Object.assign(p, { idade: 41, ovr: 84, moral: 70 });
  { const c = (pos: 'RB' | 'QB' | 'WR', ovr: number, idade: number) => chanceDeParar({ pos, ovr }, idade);
    t.ok(c('RB', 92, 29) === 0 && c('RB', 92, 31) < c('RB', 76, 31), 'craque no auge adia a aposentadoria');
    t.ok(c('WR', 90, 45) === 1 && c('QB', 95, 39) === c('QB', 80, 39), 'ninguém joga para sempre, e o QB não ganha prazo extra'); }
  let tent = 0; while (!p.despedida && tent++ < 40) { g.despedidas = undefined; anunciarDespedidas(g, new Rng(seed * 100 + tent)); }
  t.ok(vaiParar(g, p) && g.messages.some(m => m.dataPayload?.despedida === p.id), 'o veterano avisa que vai parar');
  t.ok(!S.negotiateContract(g, p.id, { years: 1, base: 20, bonus: 5, structure: 'BALANCED' }).ok, 'quem vai parar não renova');
  const m = ultimoEmCasa(g, 'car')!; t.ok(!m.sede && despedidasDoJogo(g, m).includes(p), 'a despedida é no último jogo em casa da tabela, sem jogo extra');
  Object.assign(m, { jogada: true, placarCasa: 20, placarFora: 10 }); homenagear(g, m); t.ok(p.despedida!.estado === 'feita' && chanceNoFim(g, p, 0.1) === 1, 'homenagem feita e aposentadoria certa no fim');
  const h = novo('car'); h.settings.fase = 'REG'; h.settings.semana = 11; const q = S.playersOf(h, 'car')[0]; let ficou = false, falou = false;
  for (let i = 0; i < 60 && !(ficou && falou); i++) { q.despedida = { ano: h.settings.temporada, estado: 'anunciada' }; q.maisUmAno = undefined; h.messages.unshift({ ...h.messages[0], dataPayload: { despedida: q.id }, availableActions: [{ id: 'x', label: 'x', kind: 'despedida' }] }); responderDespedida(h, q.id, true, new Rng(i + 1)); if (q.maisUmAno) { ficou = true; t.ok(chanceNoFim(h, q, 0.9) === 0, 'quem aceita ficar não se aposenta'); } else falou = true; }
  t.ok(ficou && falou, 'pedir mais um ano às vezes funciona'); t.ok(Math.abs(1 - (1 - 0.6 * 0.4) * (1 - 0.4 * 0.4 / (1 - 0.6 * 0.4)) - 0.4) < 1e-9, 'o aviso não muda a taxa de aposentadorias');
}
{
  // folha estourada: a IA resolve com um contrato caro, sem esvaziar o elenco nem cortar quem acabou de assinar
  const g = novo('kc'), r = new Rng(seed);
  for (const [i, tm] of g.teams.filter(x => x.id !== 'kc').entries()) {
    const extra = [5, 20, 40, 60][i % 4]; tm.deadCap = (tm.deadCap ?? 0) + extra;
    S.enforceCapCompliance(g, tm.id); S.fillRoster(g, tm.id, r, { setStarters: true }); const depois = S.enforceCapCompliance(g, tm.id).length, n = S.playersOf(g, tm.id).filter(p => p.status !== 'PS').length;
    t.ok(n >= 45 && n <= 53, 'time com a folha estourada continua com elenco', () => `${tm.sigla} +${extra}: ${n} ativos`);
    t.ok(S.capUsed(g, tm.id) <= g.settings.cap + 0.5, 'time com a folha estourada volta ao teto', () => `${tm.sigla} +${extra}: ${(S.capUsed(g, tm.id) - g.settings.cap).toFixed(1)}`);
    t.ok(!depois, 'a IA não contrata e corta em seguida', () => `${tm.sigla} +${extra}: ${depois}`);
  }
}
for (const vez of [0, 1, 2, 3]) {
  // estrelas caras e já reestruturadas: cortar quase não libera teto, então a IA troca alguém com quem tem espaço
  const g = novo('kc'), r = new Rng(seed);
  for (const [i, tm] of g.teams.entries()) {
    if (tm.id === 'kc' || i % 8 !== vez) continue;
    const est = S.playersOf(g, tm.id).sort((a, b) => b.ovr - a.ovr).slice(0, 9);
    for (let f = 0.5; S.capUsed(g, tm.id) < g.settings.cap * 1.12 && f < 3; f += 0.1) for (const p of est) {
      const base = Math.max(6, S.marketValue(p)) * f, c = makeContract({ years: 4, base, bonus: base * 1.6, structure: 'BACK' });
      c.capHits.shift(); c.bonusRemaining = base * 1.2; c.guaranteedSalaryByYear?.shift(); c.restructured = true;
      p.contract = c; p.contrato = 3; p.salario = c.capHits[0];
    }
    const uso = S.capUsed(g, tm.id) / g.settings.cap; if (uso > 1.35) continue;
    S.enforceCapCompliance(g, tm.id); S.fillRoster(g, tm.id, r, { setStarters: true });
    const n = S.playersOf(g, tm.id).filter(p => p.status !== 'PS').length, acima = S.capUsed(g, tm.id) - g.settings.cap;
    t.ok(n >= 45 && n <= 53 && acima <= 0.5, 'estrelas caras demais não quebram o time', () => `${tm.sigla} ${uso.toFixed(2)}: ${n} ativos, ${acima.toFixed(1)} acima`);
  }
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
      // limite automático: nunca passa do valor dado e ganha mais do que ficar parado
      const roda = (max: boolean, k: number) => { const z = copia(y), alvo = new Map<string, number>(); if (max) for (const q of z.faLeilao!.propostas) { const m = Math.round(q.offer.base * 1.4 * 10) / 10; alvo.set(q.playerId, m); definirMaximo(z, q.playerId, m); }
        const r = new Rng(k); for (let d = 0; d < 3; d++) { resolverLeilao(z, r); for (const q of z.faLeilao!.propostas) if (alvo.has(q.playerId)) t.ok(q.offer.base <= alvo.get(q.playerId)! + 1e-9, 'a comissão respeita o limite'); }
        const meus = y.faLeilao!.propostas.filter(q => z.players.some(p => p.id === q.playerId && p.teamId === id)); if (max) for (const q of meus) t.ok(z.players.find(p => p.id === q.playerId)!.salario <= alvo.get(q.playerId)! + 0.11, 'o contrato assinado cabe no limite'); if (meus.length) t.ok(Object.keys(z.rivaisGM ?? {}).length > 0, 'ganhar leilão cria atrito'); return meus.length; };
      const com = [1, 2, 3].reduce((a, k) => a + roda(true, k), 0), sem = [1, 2, 3].reduce((a, k) => a + roda(false, k), 0); t.ok(com > sem, 'o limite automático ajuda a vencer', () => `${com} contra ${sem}`);
      t.ok(!definirMaximo(y, y.faLeilao!.propostas[0].playerId, 0.1).ok, 'limite abaixo da oferta é recusado');
      if (process.env.VER) console.log(id, 'limite', com, 'sem', sem);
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
  const ro = resumoDaOffseason(g)!; t.ok(!!ro && ro.chegaram.length > 3 && ro.sairam.length > 3 && ro.posicoes.length === 11 && ro.posicoes.every(p => p.de && p.para && p.para.lugar >= 1 && p.para.lugar <= 32) && ro.chegaram.some(p => /draft/.test(p.onde)), 'o resumo da offseason mostra quem veio e quem foi', () => JSON.stringify(ro?.agora));
  t.ok(g.fotoElenco!.elenco.length - ro.sairam.length + ro.chegaram.length === S.playersOf(g, id).filter(p => p.status !== 'PS').length + g.fotoElenco!.elenco.filter(p => g.players.some(x => x.id === p.id && x.teamId === id && x.status === 'PS')).length, 'a conta do elenco fecha');
  const nc = numerosPorClube(g); t.ok(nc.length === 1 && nc[0].teamId === id && nc[0].anos.length === 1 && nc[0].v + nc[0].d + nc[0].e === 17 && nc[0].drafts.length === 1, 'os números por clube somam a carreira', () => JSON.stringify(nc));
  if (process.env.VER) console.log(id, 'força', ro.antes, ro.agora, ro.chegaram.length, ro.sairam.length, JSON.stringify(nc));
  const v = S.validateRoster(g); t.ok(v.ok, 'o elenco fica pronto para a temporada', () => `${id}: ${v.erros.join('; ')}`);
  if (v.ok) { const n = S.newSeason(g, buildWorldFor); t.ok(n.settings.fase === 'PRE', 'a temporada seguinte começa'); const donoNovo = n.donos?.[id]?.desde === n.settings.temporada; t.ok(!!resumoDaOffseason(n), 'o resumo segue na pré-temporada'); t.ok(podePrometer(n) === donoNovo, 'no segundo ano só dá para prometer a dono novo', () => `${id} dono novo ${donoNovo}`); if (process.env.VER && donoNovo) console.log(id, 'DONO NOVO'); t.ok(numerosPorClube(n)[0].anos.length === 1, 'a temporada que ainda não começou não conta'); }
}
// lesão conta jogos perdidos, holdout não joga e a mesma franquia não demite dois técnicos no mesmo ano
{
  semear(seed + 77); let x: GameState = newGame('kc', seed + 77); S.enforceAllCompliance(x);
  while (x.settings.fase === 'PRE') x = S.advance(x).state;
  for (const time of x.teams) { const l = S.playersOf(x, time.id).filter(p => p.status === 'TIT' && !p.lesao && p.pos === 'OL'); l[0].lesao = l[0].lesaoTotal = 1; l[0].lesaoTipo = 'tornozelo'; l[1].holdout = true; l[1].holdoutSemanas = 1; }
  const uma = x.players.filter(p => p.lesao === 1).map(p => p.id), hold = x.players.filter(p => p.holdout).map(p => p.id);
  const y = S.advance(x).state, jogos = (id: string) => y.players.find(p => p.id === id)?.stats.jogos ?? 0;
  t.ok(uma.every(id => jogos(id) === 0) && uma.every(id => !y.players.find(p => p.id === id)?.lesao), 'lesão de 1 semana tira exatamente 1 jogo', () => `${uma.filter(id => jogos(id)).length} jogaram`);
  t.ok(hold.every(id => jogos(id) === 0), 'quem está em holdout não joga, em nenhum time', () => `${hold.filter(id => jogos(id)).length} jogaram`);
  const ferido = y.players.find(p => p.lesao > 0 && !uma.includes(p.id) && p.lesao === p.lesaoTotal && p.stats.jogos > 0); t.ok(!!ferido, 'quem se machuca no jogo começa com a contagem inteira');
  // ninguém entra em campo com a linha incompleta
  const cinco: GameState = structuredClone(y), jogoOl = cinco.matches.find(m => m.fase === 'REG' && m.rodada === cinco.settings.semana && m.casa !== 'kc' && m.fora !== 'kc')!;
  for (const p of S.playersOf(cinco, jogoOl.casa).filter(q => q.pos === 'OL').slice(2)) { p.lesao = p.lesaoTotal = 6; p.lesaoTipo = 'joelho'; }
  const antesOl = new Map(cinco.players.map(p => [p.id, p.stats.jogos])), depoisOl = S.advance(cinco).state.players.filter(p => p.teamId === jogoOl.casa && p.pos === 'OL' && p.stats.jogos > (antesOl.get(p.id) ?? 0)).length;
  t.ok(depoisOl >= 5, 'time com a linha machucada completa a escalação', () => `${jogoOl.casa}: ${depoisOl} OL`);
  // técnicos: dez semanas com todo mundo perdendo não repete demissão
  const z: GameState = structuredClone(y); z.jobOpenings = []; for (const m of z.matches) if (m.fase === 'REG' && m.casa !== 'kc' && m.fora !== 'kc') { m.jogada = true; m.placarCasa = 0; m.placarFora = 30; }
  const vezes = new Map<string, number>();
  for (let w = 5; w < 18; w++) { z.settings.semana = w; generateAiCoachFirings(z, new Rng(seed + w)); for (const j of z.jobOpenings) if (!j.isFilled) { vezes.set(j.teamId, (vezes.get(j.teamId) ?? 0) + 1); j.isFilled = true; } }
  t.ok([...vezes.values()].every(v => v === 1), 'um técnico demitido por time na temporada', () => JSON.stringify([...vezes]));
  const d: GameState = structuredClone(y); d.jobOpenings = []; generateAiCoachFirings(d, new Rng(seed), 3); const st = S.computeStandings(d);
  t.ok(d.jobOpenings.length >= 3 && d.jobOpenings.every(j => (st.get(j.teamId)?.winPct ?? 1) < 0.5), 'vagas para quem foi demitido saem das piores campanhas', () => d.jobOpenings.map(j => j.teamId).join());
  // IR: a contagem continua nos playoffs, e a comissão traz de volta
  const ir: GameState = structuredClone(y), p = S.playersOf(ir, 'kc').find(q => q.status === 'TIT' && q.pos === 'QB')!; ir.settings.semana = 16; p.lesao = p.lesaoTotal = 4; p.lesaoTipo = 'joelho'; colocarNoIr(ir, p.id); p.lesao = 0;
  ir.settings.fase = 'PO'; ir.settings.semana = 1; t.ok(!podeVoltarIr(ir, p), 'IR segura 4 semanas'); ir.settings.semana = 2; t.ok(podeVoltarIr(ir, p), 'IR permite voltar nos playoffs');
  ir.assistente = assistenteCompleto(); prepararSemana(ir); t.ok(p.status === 'TIT', 'a comissão traz o titular de volta do IR', () => p.status);
}
t.fim(`npm run test:assistente -- --seed ${seed}`);
