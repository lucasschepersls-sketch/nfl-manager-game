/**
 * Rodada ao vivo e mapa do ano: o que a tela mostra durante a sua partida é o que fica registrado,
 * e as jogadas guardadas fecham com as estatísticas da temporada. Uso: npm run test:rodada -- --seed 1
 */
import { novatoHoje, riscoHoldout, shouldHoldout } from '../src/game/contracts';
import { podePacto } from '../src/game/holdout';
import { opcoesConversa } from '../src/game/termometro';
import { montarChave } from '../src/game/chave';
import { sobraDaTroca } from '../src/game/excesso';
import { folgaDoDono, humorDe, REACAO_RESPOSTA, responderDono, semanaDoDono } from '../src/game/dono';
import { atenderGM, atualizarMemoria, dancaDosGMs, entrevistasAtivas, textoMemoria, trocarGM } from '../src/game/gms';
import { acceptTradeDown, acceptTradeUp, chancePedirMais, onClock, overallPick, pickOwnerAt, projectedPicks, tradeDownOffers, tradeUpOffers } from '../src/game/livedraft';
import { ANOS_PLACAR, fecharBalanco, trocasDaCarreira } from '../src/game/balanco';
import { APORTE, fecharVenda, porAVenda } from '../src/game/venda';
import { disputaAtual, proporComDisputa, responderDisputa, vencerDisputa } from '../src/game/disputa';
import { alvosCaindo, definirPlano, escolhaDoPlano, minhasEscolhas, sugerirPlano } from '../src/game/planoDraft';
import { anotarMarco, guardarTemporada, linhaDoTempo } from '../src/game/linhaTempo';
import { donoDe, gmDe, personaDe, PERSONAS, type PersonaDono } from '../src/game/donos';
import { cenariosFinais, avisosDaRodada, corridaPlayoffs, rivaisDiretos, situacaoPlayoffs } from '../src/game/corrida';
import { alvosDraft, alvosTroca, interessados, simularCap } from '../src/game/alvos';
import { pedidoParaFechar, COBRA_RIVAL, rivalDeDivisao, assetValueFor, chanceFirme, pickCell, contraAtual, escolhasDe, escolhasFechadas, prazoPassou, executeProposal, pickValue, playerValue, responderContra, validateProposal } from '../src/game/trades';
import { ofertasAtivas, responderOferta, rodadaPorJogador, vendaveis } from '../src/game/aitrades';
import { Rng } from '../src/game/rng';
import { aceitaFirme, FECHA_COM } from '../src/game/aceite';
import { calcExpectations } from '../src/game/contracts';
import { playerExpectations } from '../src/game/negotiations';
import { avaliarTrocas, destinoDaEscolha } from '../src/game/balanco';
import { DONOS, GMS, PERFIL_GM } from '../src/game/donos';
import { abrirDia, avancarHora, podeAbrirDia } from '../src/game/diaPrazo';
import { resolverCondicionais } from '../src/game/condicional';
import { rumoresAtivos, semanaDeRumores } from '../src/game/mercadoRumores';
import { responderPedido, semanaDePedidosTroca } from '../src/game/pedidoTroca';
import { alternarBloco, ofertasBlocoAtivas, responderBloco, semanaDoBloco } from '../src/game/bloco';
import { alvosTriplos, proporTripla, validarTripla } from '../src/game/tripla';
import { negociacoesCom } from '../src/game/negociacoes';
import { aceitarContraproposta, contrapropostasAtivas } from '../src/game/agente';
import { makeContract } from '../src/game/contracts';
import * as S from '../src/game/season';
import { jogadasDoAno, relatorioRival } from '../src/game/mapaAno';
import { alvosFA, quadroPosicoes } from '../src/game/offseason';
import type { ContractOffer, GameState } from '../src/game/types';
import { cobrirAntesDoJogo, contratarUrgencia, prontos, semanaDeUrgencia } from '../src/game/urgencia';
import { preWeekIssues } from '../src/game/checks';
import { anotarRecusa, pressaDeAssinar } from '../src/game/aceite';
import { prepararSemana } from '../src/game/assistente';
import { arg, mundos, suite } from './base';

const seed = +arg('seed', '1'), t = suite('rodada'); let presos = 0;
let triplas = 0;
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
    const rivais = rivaisDiretos(g), avisos = avisosDaRodada(g, vivo), jogosRivais = vivo.filter(v => rivais.has(v.casa) || rivais.has(v.fora));
    t.ok(avisos.filter(a => a.id.endsWith('-fim')).length === jogosRivais.length && avisos.every((a, i) => !i || a.clock >= avisos[i - 1].clock), 'todo jogo de rival direto avisa o fim, na ordem do relógio', () => onde);
    for (const v of jogosRivais) { let l = 0, n = 0; for (const p of v.pontos) { const x = Math.sign(p.pc - p.pf); if (x && l && x !== l) n++; if (x) l = x; } t.ok(avisos.filter(a => a.id.startsWith(`${v.matchId}-`)).length === n + 1, 'cada virada de rival vira um aviso', () => `${onde} ${v.casa}×${v.fora}`); }
    if (g.settings.semana >= 10) for (const x of g.teams) {
      const s = { ...g, userTeam: x.id }, c = corridaPlayoffs(s, 800), dep = situacaoPlayoffs(d, x.id), j = d.matches.find(y => y.fase === 'REG' && y.rodada === g.settings.semana && (y.casa === x.id || y.fora === x.id)), saldo = j ? (j.placarCasa! - j.placarFora!) * (j.casa === x.id ? 1 : -1) : 0, quem = () => `${onde} ${x.sigla}: ${c.situacao}, ${c.chance}%, ${c.caminhos.join(' ')} depois ${dep}`;
      if (c.situacao !== 'aberto') { certezas.push([x.id, c.situacao, onde]); t.ok(dep === c.situacao, 'vaga decidida não volta atrás', quem); }
      t.ok(c.chance >= 0 && c.chance <= 100 && (c.seVencer == null || c.seVencer + 4 >= c.sePerder!), 'vencer nunca atrapalha a chance', quem);
      if (c.caminhos.includes('Vitória garante a vaga.') && saldo > 0) t.ok(dep === 'garantido', 'o caminho anunciado garante a vaga', quem);
      if (c.caminhos.includes('Derrota elimina você.') && saldo < 0) t.ok(dep === 'eliminado', 'a derrota anunciada elimina', quem);
      caminhos += c.caminhos.length;
    }
    // cenários da última semana: o que foi anunciado como garantido acontece
    if (g.settings.semana < 18 && g.settings.semana > 15) t.ok(cenariosFinais(g) === null, 'cenários só na última semana', () => onde);
    if (g.settings.semana === 18) { let testados = 0, abertos = 0; const venceu = new Set(d.matches.filter(y => y.fase === 'REG' && y.rodada === 18).flatMap(y => y.placarCasa! > y.placarFora! ? [`${y.casa}>${y.fora}`] : y.placarCasa! < y.placarFora! ? [`${y.fora}>${y.casa}`] : [])), quem = [...venceu].map(v => v.split('>')[0]);
      for (const x of g.teams) { const t0 = performance.now(), c = cenariosFinais({ ...g, userTeam: x.id })!, ms = performance.now() - t0, fim = S.conferenceOrder(d, x.conf).find(q => q.teamId === x.id)!, bateu = { vaga: fim.playoffSeed != null, divisao: fim.isDivisionChampion, folga: fim.playoffSeed === 1 };
        t.ok(c?.length === 3 && ms < 1500, 'cenários da última semana, sem demora', () => `${x.sigla} ${ms.toFixed(0)} ms`);
        for (const m of c) { if (m.estado === 'garantido') t.ok(bateu[m.meta], 'objetivo garantido se confirma', () => `${x.sigla} ${m.meta}`); if (m.estado === 'fora') t.ok(!bateu[m.meta], 'objetivo fora de alcance não acontece', () => `${x.sigla} ${m.meta}`); abertos += m.caminhos.length;
          for (const k of m.caminhos) if (k.venco === quem.includes(x.id) && k.jogos.every(([a, b]) => venceu.has(`${a}>${b}`))) { testados++; t.ok(bateu[m.meta], 'o cenário anunciado se cumpre', () => `${x.sigla} ${m.meta}: ${JSON.stringify(k)}`); } } }
      t.ok(abertos > 5 && testados > 1, 'há cenários para conferir', () => `${abertos} abertos, ${testados} aconteceram`); }
    const virtual = S.comPlacares(g, [{ matchId: m.id, pc: r.placarCasa, pf: r.placarFora }, ...vivo]);
    for (const x of g.teams) { const a = S.confrontoHoje(virtual, x.id), seed = S.conferenceSeeds(virtual, x.conf).find(y => y.teamId === x.id)?.seed ?? null, b = a?.adv ? S.confrontoHoje(virtual, a.adv) : null;
      t.ok((a?.seed ?? null) === seed && (!a?.adv || (b?.adv === x.id && a.seed + a.advSeed! === 9 && a.emCasa !== b.emCasa)), 'o confronto de hoje segue a chave', () => `${onde} ${x.sigla}: ${JSON.stringify(a)}`); }
    // desempate: quem está empatado com o de cima tem critério e números diferentes; sem empate, nenhum
    for (const conf of ['AFC', 'NFC'] as const) for (const l of [S.conferenceOrder(virtual, conf), ...[0, 1, 2, 3].map(d => S.rankDivision(virtual, conf, d))]) l.forEach((q, i) => { const d = q.desempate;
      t.ok(!!d === q.tiedAbove && (!d || (d.acima === l[i - 1].teamId && Math.abs(l[i - 1].winPct - q.winPct) < 1e-9 && (d.key === 'coin' || !!d.meu && !!d.dele && (d.meu !== d.dele || ['h2h', 'common'].includes(d.key))))), 'todo empate mostra o critério que decidiu', () => `${onde} ${q.teamId}: ${JSON.stringify(d)}`);
      if (d?.key === 'h2h') { const [a, b] = [d.meu, d.dele].map(v => v.split('-').map(Number)).map(([w, k, e = 0]) => (w + e / 2) / (w + k + e)); t.ok(a <= b, 'quem perde o confronto direto fica atrás', () => `${onde} ${q.teamId}: ${d.meu} contra ${d.dele}`); } });
    for (const conf of ['AFC', 'NFC'] as const) { const e = S.explicaChave(virtual, conf); t.ok(e.length === 7 && e.every(q => q.texto.length > 10 && !/undefined|NaN/.test(q.texto)), 'a chave se explica', () => JSON.stringify(e)); }
    const placares = [{ matchId: m.id, pc: r.placarCasa, pf: r.placarFora }, ...vivo], eu = g.teams.find(x => x.id === g.userTeam)!, l = (x: { teamId: string; v: number; d: number; e: number }[]) => x.map(y => `${y.teamId} ${y.v}-${y.d}-${y.e}`).join();
    const v = S.divisaoAoVivo(g, placares, eu.conf, eu.div), real = S.divisionTable(d, eu.conf, eu.div);
    t.ok(l(v) === l(real), 'a divisão ao vivo termina igual à classificação', () => `${onde}: ${l(v)} e ${l(real)}`);
  }
  return d;
}
const certezas: [string, string, string][] = []; let caminhos = 0;
// ---- chave dos playoffs da Visão Geral: cada par de jogos alimenta o seguinte, em todas as rodadas
{ let x!: GameState; for (const [f, y] of mundos(seed)) if (f === 'playoffs') { x = y; break; }
  for (let r = 1; x && r <= 5; r++) {
    const c = montarChave(x), nome = (v: { teamId?: string }) => v.teamId, po = x.matches.filter(m => m.fase === 'PO').length;
    const cartoes = [...c.lados.flatMap(l => [...l.wc.filter(j => !j.folga), ...l.div, ...l.final]), c.sb], v = (j: (typeof cartoes)[number]) => j.times.find(z => z.venceu)?.teamId;
    t.ok(c.lados.every(l => l.wc.length === 4 && l.wc[0].folga && l.wc[0].times[0].seed === 1 && l.div.length === 2 && l.final.length === 1) && cartoes.filter(j => !/-(wc|div|fim)|^sb$/.test(j.id)).length === po, 'a chave mostra todos os jogos', () => `rodada ${r}`);
    for (const l of c.lados) {
      if (r > 1) t.ok(l.div[0].times.some(z => z.teamId === l.wc[0].times[0].teamId) && l.div[0].times.some(z => z.teamId === v(l.wc[1])) && [2, 3].every(i => l.div[1].times.some(z => z.teamId === v(l.wc[i]))), 'o vencedor do Wild Card segue a linha até a Divisional', () => `${l.conf} rodada ${r}`);
      if (r > 2) t.ok(l.div.every(j => l.final[0].times.some(z => z.teamId === v(j))), 'o vencedor da Divisional segue a linha até a final', () => `${l.conf} rodada ${r}`);
      if (r > 3) t.ok(v(l.final[0]) === nome(c.sb.times[l.conf === 'AFC' ? 0 : 1]), 'o campeão da conferência chega ao Super Bowl do lado dela', () => l.conf);
    }
    t.ok(c.rodada === r && (r < 5 ? !c.campeao : c.campeao === v(c.sb) && !!c.campeao && x.campeoes[x.campeoes.length - 1].teamId === c.campeao), 'rodada atual e campeão da chave', () => `${r} ${c.rodada} ${c.campeao}`);
    if (r < 5) x = S.advance(x).state;
  } }
let g!: GameState; for (const [f, x] of mundos(seed)) if (f === 'pre') { g = x; break; }
for (let n = 0; g.settings.fase !== 'OFF' && n < 40; n++) {
  const era = g.settings.fase; g = rodada(g, n);
  if (era === 'REG' && g.settings.fase === 'PO') {
    for (const x of g.teams) { const c = S.confrontoHoje(g, x.id); if (c?.adv) t.ok(g.matches.some(y => y.fase === 'PO' && y.casa === (c.emCasa ? x.id : c.adv) && y.fora === (c.emCasa ? c.adv : x.id)), 'a chave prevista é a wild card que acontece', () => `${x.sigla} e ${c.adv}`); }
    const vagas = new Set((['AFC', 'NFC'] as const).flatMap(c => S.conferenceSeeds(g, c).map(x => x.teamId)));
    for (const [id, sit, onde] of certezas) t.ok(vagas.has(id) === (sit === 'garantido'), 'garantido joga os playoffs e eliminado não', () => `${id} ${sit} desde ${onde}`);
    t.ok(certezas.length > 25 && caminhos > 10, 'a corrida decide vagas antes do fim', () => `${certezas.length} certezas e ${caminhos} caminhos`);
  }
  if (g.settings.fase === 'REG' && g.settings.semana === 5) for (const x of g.teams) { const r = relatorioRival(g, x.id); t.ok(r && r.linhas.every(l => Number.isFinite(l.atq) && Number.isFinite(l.def) && l.posAtq >= 1 && l.posAtq <= 32 && l.posDef >= 1 && l.posDef <= 32), 'relatório do rival completo', () => x.sigla); }
}
{ const n = g.tradeLog.filter(x => x.aceita && x.a !== g.userTeam && x.b !== g.userTeam).length; t.ok(n >= 3, 'os outros times trocam até o prazo', () => `${n} trocas`); t.ok(!g.rumoresTroca?.length && g.balancoTrocas?.ano === g.settings.temporada, 'rumores somem e o balanço do ano fecha'); }
t.ok(g.settings.fase === 'OFF', 'a temporada chega ao fim', () => g.settings.fase);
{ // fim do ano: rival rico faz obra (nunca no seu clube) e a fama de decisivo esfria
  let x!: GameState; for (const [f, y] of mundos(seed)) if (f === 'playoffs') { x = y; break; } while (x.bracket && x.settings.fase === 'PO' && x.settings.semana < 4) x = S.advance(x).state;
  for (const q of x.teams) { q.dinheiro = 400; q.estadio = q.centroTreino = 2; } const nivel = (q: { estadio: number; centroTreino: number }) => q.estadio + q.centroTreino, fora = x.players.filter(p => p.teamId && x.bracket![0].jogos.every(j => j.casa !== p.teamId && j.fora !== p.teamId)).slice(0, 300); for (const p of fora) p.clutchRating = 100;
  const ids = new Set(fora.map(p => p.id)); while (x.settings.fase !== 'OFF') x = S.advance(x).state;
  t.ok(x.teams.some(q => nivel(q) === 5) && x.teams.every(q => nivel(q) <= 5) && nivel(x.teams.find(q => q.id === x.userTeam)!) === 4, 'rival com caixa faz uma obra por ano; no seu clube, só você decide');
  t.ok([...x.players, ...x.faPool].filter(p => ids.has(p.id)).every(p => p.clutchRating < 90), 'a fama de decisivo esfria sem playoffs'); }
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
for (const [f, x] of mundos(seed)) {
  if (['regular', 'off2'].includes(f)) {
    const { grupos } = alvosTroca(x), t0 = performance.now(); alvosTroca(x); const ms = performance.now() - t0;
    t.ok(grupos.length > 0 && ms < 400, 'há alvos de troca, sem demora', () => `${f}: ${grupos.length} em ${ms.toFixed(0)} ms`);
    for (const y of grupos) for (const a of y.alvos) t.ok(a.p.pos === y.pos && a.p.teamId === a.teamId && a.teamId !== x.userTeam && a.chance >= 60 && validateProposal(x, { from: x.userTeam, to: a.teamId, give: a.dar, get: [{ kind: 'player', playerId: a.p.id }] }).ok, 'a troca sugerida é válida e tende a ser aceita', () => `${f} ${a.p.nome}: ${a.preco}, ${a.chance}%`);
  }
  if (f === 'reta' || f === 'playoffs') t.ok(!alvosTroca(x, 'escolhas').grupos.length && !!alvosTroca(x, 'escolhas').motivo, 'depois do prazo não sugere trocas por escolhas', () => f);
  if (['regular', 'off1', 'off4'].includes(f)) {
    // contrato recusado: repetir a mesma oferta nunca muda a resposta, e quem recusou fecha quando a oferta chega ao pedido
    const y: GameState = structuredClone(x); y.settings.cap = 2000; for (const q of S.playersOf(y, y.userTeam).filter(q => q.status === 'RES' && q.pos !== 'QB').sort((a, b) => a.ovr - b.ovr).slice(0, 4)) q.status = 'PS'; let nao = 0, sim = 0;
    const fas = y.faPool.filter(p => !p.waiver && (f === 'off1' ? S.pendenteDoUsuario(y, p) : p.ovr < 78 && p.origem !== y.userTeam)).slice(0, 60);
    const casa = f === 'off4' ? [] : S.playersOf(y, y.userTeam).filter(p => p.contrato <= 2 && !p.tag && !(p.draft && y.settings.temporada - p.draft.ano < 3)).slice(0, 25);
    for (const [k, p] of [...fas, ...casa].entries()) {
      const dentro = !!p.teamId, z: GameState = structuredClone(y), e = f === 'regular' && !dentro ? playerExpectations(p, z.settings.inflacao, true) : calcExpectations(p, z.settings.inflacao);
      const falar = (o: ContractOffer) => { const q = [...z.players, ...z.faPool].find(q => q.id === p.id)!; return dentro ? S.negotiateContract(z, p.id, o) : S.signFAWithOffer(z, q, o); };
      const o: ContractOffer = { years: Math.min(f === 'regular' && !dentro ? 2 : 5, Math.max(1, e.anos)), base: Math.round(e.aav * [0.7, 0.85, 1][k % 3] * 10) / 10 || 0.8, bonus: 0, structure: 'BALANCED' };
      if (!S.canSign(z, p).ok && !dentro) continue;
      const r = falar(o) as { ok: boolean; msg: string; mudou?: boolean }; if (r.ok) { sim++; continue; } if (!r.mudou) continue; nao++;
      const moral = [...z.players, ...z.faPool].find(q => q.id === p.id)!.moral, tent = contrapropostasAtivas(z)[0]?.tentativas;
      let abriu = false; for (let i = 0; i < 12; i++) abriu ||= falar(o).ok; abriu ||= falar({ ...o, base: Math.round(o.base * 0.97 * 10) / 10 || 0.7 }).ok;
      t.ok(!abriu, 'repetir o mesmo contrato não muda a resposta', () => `${f} ${p.nome}`);
      t.ok([...z.players, ...z.faPool].find(q => q.id === p.id)!.moral === moral && contrapropostasAtivas(z)[0]?.tentativas === tent, 'repetir a oferta não gasta tentativa nem moral', () => `${f} ${p.nome}`);
      t.ok(aceitaFirme(z, p.id, FECHA_COM), 'o pedido do agente sempre fecha', () => p.nome);
      const h = negociacoesCom(z, p.id); t.ok(h.length === 1 && h[0].resposta === 'recusou' && h[0].motivos.length > 0 && h[0].motivos.every(q => !/undefined|NaN/.test(q)), 'a recusa fica no histórico, uma vez e com motivo', () => `${f} ${p.nome}: ${JSON.stringify(h)}`);
      const c = contrapropostasAtivas(z)[0]; if (c) { const a = aceitarContraproposta(z, p.id); t.ok(a.ok && negociacoesCom(z, p.id)[0].resposta === 'aceitou', 'aceitar a contraproposta do agente fecha o contrato', () => `${f} ${p.nome}: ${a.msg}`); }
      else { const sug = /Sugestão: \$([\d,]+)M\/ano por (\d)/.exec(r.msg); if (sug) { const a = falar({ ...o, base: +sug[1].replace(',', '.'), years: +sug[2] }); t.ok(a.ok, 'a sugestão do agente fecha', () => `${f} ${p.nome}: ${r.msg} → ${a.msg}`); } }
    }
    t.ok(nao > 3 && sim > 3, 'há contratos aceitos e recusados', () => `${f}: ${sim} sim, ${nao} não`);
  }
  if (f === 'playoffs') t.ok(!alvosTroca(x).grupos.length && !interessados(x, S.playersOf(x, x.userTeam)[0].id).lista.length, 'nos playoffs ninguém troca', () => f);
  if (['pre', 'regular', 'reta', 'off2', 'off4'].includes(f)) {
    const razoes = x.teams.flatMap(y => vendaveis(x, y.id)).map(p => playerValue(p) / pickValue(rodadaPorJogador(p))).sort((a, b) => a - b);
    t.faixa(razoes[razoes.length >> 1], 0.9, 1.6, `preço cobrado de você contra o que os times pagam entre si (${f})`);
    const jj = alvosTroca(x, 'jogadores'); t.ok(jj.grupos.length > 0 || !!jj.motivo, 'troca por jogadores sempre explica', () => f);
    for (const a of jj.grupos.flatMap(y => y.alvos)) t.ok(a.dar.every(d => d.kind === 'player') && a.chance >= 60 && validateProposal(x, { from: x.userTeam, to: a.teamId, give: a.dar, get: [{ kind: 'player', playerId: a.p.id }] }).ok, 'troca por jogadores é válida, mesmo depois do prazo', () => `${f} ${a.p.nome}: ${a.preco}`);
    let achou = 0, contras = 0; const meus = S.playersOf(x, x.userTeam).filter(p => p.status !== 'PS' && p.status !== 'IR').sort((a, b) => b.ovr - a.ovr), t0 = performance.now(); interessados(x, meus[0].id);
    const ms = performance.now() - t0; t.ok(ms < 400, 'interessados sem demora', () => `${ms.toFixed(0)} ms`);
    for (const p of meus.slice(0, 20)) { const r = interessados(x, p.id); achou += r.lista.length; t.ok(r.lista.length > 0 || !!r.motivo, 'oferecer jogador sempre responde', () => p.nome);
      for (const i of r.lista) t.ok(i.chance >= 60 && validateProposal(x, { from: x.userTeam, to: i.teamId, give: [{ kind: 'player', playerId: p.id }], get: i.receber }).ok, 'o interessado pode mesmo pagar', () => `${f} ${p.nome}: ${i.teamId} ${i.paga}`); }
    t.ok(achou > 10, 'há interessados nos seus melhores jogadores', () => `${f}: ${achou}`);
    // recusa com contraproposta: vale na semana, fecha exatamente o combinado e a mesma oferta não se repete
    for (const [k, alvo] of x.players.filter(p => p.teamId && p.teamId !== x.userTeam && p.ovr >= 78 && p.ovr < 86 && p.status !== 'PS' && p.status !== 'IR').slice(0, 25).entries()) {
      const y: GameState = structuredClone(x), meio = assetValueFor(y, alvo.teamId!, { kind: 'player', playerId: alvo.id }) / 2, baixas = escolhasDe(y, y.userTeam).sort((a, b) => Math.abs(pickValue(a.round!) - meio) - Math.abs(pickValue(b.round!) - meio)), give = escolhasFechadas(y) ? [{ kind: 'player' as const, playerId: meus[30].id }] : [baixas[0]], prop = { from: y.userTeam, to: alvo.teamId!, give, get: [{ kind: 'player' as const, playerId: alvo.id }] };
      const r = executeProposal(y, prop, new Rng(k + 1)); if (!r.ok || r.aceita) continue;
      t.ok(!executeProposal(y, prop, new Rng(k + 99)).ok, 'a mesma oferta não é julgada duas vezes na semana', () => alvo.nome);
      const c = contraAtual(y); if (!c) continue; contras++;
      const outra = structuredClone(y); outra.settings.semana++; t.ok(!contraAtual(outra), 'a contraproposta expira na semana seguinte', () => alvo.nome);
      const fim = responderContra(y, true, new Rng(1)); t.ok(fim.aceita && y.players.find(p => p.id === alvo.id)!.teamId === y.userTeam && !y.contraTroca && S.capUsed(y, y.userTeam) <= y.settings.cap, 'aceitar a contraproposta fecha a troca', () => `${f} ${alvo.nome}: ${fim.msg}`);
    }
    // três times: sempre válida, sem dar para fechar direto, e todo mundo recebe o combinado
    const t1 = performance.now(), tri = alvosTriplos(x), ms3 = performance.now() - t1; t.ok(ms3 < 900, 'troca de três times sem demora', () => `${ms3.toFixed(0)} ms`); t.ok(tri.grupos.length > 0 || !!tri.motivo, 'troca de três sempre responde', () => f); triplas += tri.grupos.length;
    for (const [k, a] of tri.grupos.flatMap(q => q.alvos).slice(0, 5).entries()) {
      const tr = { meu: a.meu, terceiro: a.terceiro, paga: a.paga, dono: a.dono, alvo: a.alvo }, antes = x.teams.map(q => S.playersOf(x, q.id).length), y: GameState = structuredClone(x), de = (id: string) => y.players.find(p => p.id === id)!.teamId;
      t.ok(a.chance >= 40 && !validarTripla(x, tr) && chanceFirme(x, { from: x.userTeam, to: a.dono, give: [{ kind: 'player', playerId: a.meu }], get: [{ kind: 'player', playerId: a.alvo }] }) < 62, 'a troca de três faz sentido', () => `${f} ${a.p.nome}`);
      let r = proporTripla(y, tr, new Rng(k + 1)); const caiu = r.ok && !r.aceita; if (caiu) { t.ok(!proporTripla(y, tr, new Rng(k + 50)).ok, 'a troca de três recusada não se repete na semana', () => a.p.nome); y.recusasTroca = []; for (let i = 0; i < 60 && !r.aceita; i++) { y.recusasTroca = []; r = proporTripla(y, tr, new Rng(i + 77)); } }
      const pagos = a.paga.every(q => q.kind === 'player' ? de(q.playerId!) === a.dono : pickCell(y, q)!.owner === a.dono), gente = a.paga.filter(q => q.kind === 'player').length;
      t.ok(r.aceita && de(a.meu) === a.terceiro && de(a.alvo) === x.userTeam && pagos, 'cada time recebe o combinado', () => `${f}: ${r.msg}`);
      t.ok(x.teams.every((q, i) => S.playersOf(y, q.id).length - antes[i] === (q.id === a.dono ? gente - 1 : q.id === a.terceiro ? 1 - gente : 0)) && [x.userTeam, a.terceiro, a.dono].every(id => S.capUsed(y, id) <= Math.max(y.settings.cap, S.capUsed(x, id)) + 0.11), 'ninguém some e o cap fecha', () => `${f} ${a.p.nome}`);
    }
    // bloco: ofertas chegam, valem, expiram e somem quando o jogador sai
    { const y: GameState = structuredClone(x), alvo = meus.filter(p => !p.tag).slice(0, 5), moral = alvo[0].moral; for (const p of alvo) t.ok(alternarBloco(y, p.id).ok, 'dá para anunciar no bloco', () => p.nome);
      t.ok(!alternarBloco(y, meus.filter(p => !p.tag)[6].id).ok, 'o bloco tem limite');
      alternarBloco(y, alvo[0].id); alternarBloco(y, alvo[0].id); t.ok(y.players.find(p => p.id === alvo[0].id)!.moral >= moral - 3, 'anunciar de novo não derruba a moral outra vez');
      const rg = new Rng(5); semanaDoBloco(y, rg); const l = ofertasBlocoAtivas(y); t.ok(l.length > 0 && l.length === y.ofertasBloco!.length, 'o bloco recebe ofertas válidas', () => `${f}: ${l.length} de ${y.ofertasBloco!.length}`);
      const o = l[0]; if (o) { const z: GameState = structuredClone(y), r = responderBloco(z, o.id, true, rg); t.ok(r.ok && z.players.find(p => p.id === o.playerId)!.teamId === o.teamId && !z.blocoTrocas!.includes(o.playerId) && !z.ofertasBloco!.some(q => q.playerId === o.playerId), 'aceitar a oferta do bloco fecha a troca', () => r.msg);
        const w: GameState = structuredClone(y), nunca = Object.assign(new Rng(1), { chance: () => false }); for (const q of w.players) q.pedidoTroca = undefined; semanaDoBloco(w, nunca); semanaDoBloco(w, nunca); t.ok(!w.ofertasBloco!.length, 'a oferta expira em duas semanas', () => f);
        alternarBloco(y, o.playerId); t.ok(!y.ofertasBloco!.some(q => q.playerId === o.playerId), 'tirar do bloco apaga as ofertas', () => f); } }
    if (f !== 'reta') t.ok(contras > 0, 'recusas trazem contraproposta', () => f);
  }
    // o teto previsto na proposta é o teto de verdade depois da troca, bônus incluído
    if (f === 'off1' || f === 'off2') t.ok(x.faPool.every(p => !p.rfa || p.idade <= 27), 'veterano nunca vira agente restrito', () => x.faPool.filter(p => p.rfa && p.idade > 27).map(p => `${p.nome} ${p.idade}`).slice(0, 4).join(', '));
    if (f === 'regular' || f === 'off4') { const pesa = (p: Player) => Math.abs(S.capHitOf(p) - p.salario), meus = S.playersOf(x, x.userTeam).sort((a, b) => pesa(b) - pesa(a)); let fez = 0, bonus = 0;
      for (const q of x.teams.filter(z => z.id !== x.userTeam)) { const p = S.playersOf(x, q.id).sort((a, b) => pesa(b) - pesa(a))[0], d = meus[fez % 20], pr = { from: x.userTeam, to: q.id, give: [{ kind: 'player' as const, playerId: d.id }], get: [{ kind: 'player' as const, playerId: p.id }] }, v = validateProposal(x, pr); if (!v.ok) continue;
        const y: GameState = structuredClone(x); if (!executeProposal(y, pr, new Rng(1), true).aceita) continue; fez++; if (S.capHitOf(p) !== p.salario || S.capHitOf(d) !== d.salario) bonus++;
        t.ok(Math.abs(S.capUsed(y, y.userTeam) - v.capDepois) < 0.11 && S.capUsed(y, q.id) <= Math.max(y.settings.cap, S.capUsed(x, q.id)) + 0.11, 'o teto previsto na troca é o real', () => `${d.nome} por ${p.nome}: ${v.capDepois} e ${S.capUsed(y, y.userTeam)}`); }
      t.ok(fez > 3 && (f !== 'off4' || bonus > 0), 'a conta do teto foi testada com bônus', () => `${f} ${fez}/${bonus}`); }
  if (f === 'regular') {
    // rival de divisão cobra mais; rumor verdadeiro barateia e o falso não
    for (const x2 of x.teams.filter(q => q.id !== x.userTeam)) { const p = S.playersOf(x, x2.id)[0], it = { kind: 'player' as const, playerId: p.id }, neutro: GameState = { ...x, userTeam: x.teams.find(q => q.conf !== x2.conf)!.id };
      t.ok(Math.abs(assetValueFor(x, x2.id, it) / assetValueFor(neutro, x2.id, it) - (rivalDeDivisao(x, x2.id) ? COBRA_RIVAL : 1)) < 1e-9, 'só o rival de divisão cobra mais', () => x2.sigla); }
    t.ok(x.teams.filter(q => rivalDeDivisao(x, q.id)).length === 3, 'são três rivais de divisão');
    let reais = 0, falsos = 0; for (let k = 0; k < 12; k++) { const y: GameState = structuredClone(x); y.settings.semana = 7; semanaDeRumores(y, new Rng(k + seed * 50));
      for (const r of rumoresAtivos(y)) { r.verdade ? reais++ : falsos++; const it = { kind: 'player' as const, playerId: r.playerId }, com = assetValueFor(y, r.teamId, it), sem = assetValueFor({ ...y, rumoresTroca: [] }, r.teamId, it); t.ok(r.teamId !== y.userTeam && (r.verdade ? com < sem : com === sem), 'rumor verdadeiro barateia, falso não', () => `${r.playerId}: ${com} e ${sem}`); }
      y.settings.semana = 10; semanaDeRumores(y, new Rng(1)); t.ok(!rumoresAtivos(y).length, 'rumores acabam com o prazo'); }
    t.ok(reais > 4 && falsos > 2, 'há rumores verdadeiros e falsos', () => `${reais} e ${falsos}`);
    // pedido de troca: destinos possíveis, resposta única e saída feliz para onde quis
    let pediu = 0; for (let k = 0; k < 40 && pediu < 6; k++) { const y: GameState = structuredClone(x); y.settings.semana = 6; y.promessas = []; for (const q of y.players) q.pedidoTroca = undefined; const alvo = S.playersOf(y, y.userTeam).filter(p => p.ovr >= 75 && !p.tag && !p.lesao && p.status !== 'IR' && p.pos !== 'K' && p.pos !== 'P')[k % 8]; for (const q of S.playersOf(y, y.userTeam)) q.moral = Math.max(q.moral, 60); alvo.moral = 30; semanaDePedidosTroca(y, new Rng(k + seed * 90)); // só o alvo está insatisfeito
      const pd = alvo.pedidoTroca; if (!pd) continue; pediu++; const de = (g2: GameState) => g2.players.find(p => p.id === alvo.id)!;
      t.ok(pd.destinos.length > 0 && pd.destinos.every(q => q.teamId !== y.userTeam && q.motivo) && y.messages.some(m => m.dataPayload?.pedidoTroca === alvo.id && m.availableActions?.length === 2), 'o pedido chega com destinos e resposta', () => JSON.stringify(pd));
      const nao: GameState = structuredClone(y); t.ok(responderPedido(nao, alvo.id, true).ok && de(nao).moral < 30 && !responderPedido(nao, alvo.id, true).ok, 'negar custa moral, uma vez', () => alvo.nome);
      const sim: GameState = structuredClone(y); t.ok(responderPedido(sim, alvo.id, false).ok && sim.blocoTrocas!.includes(alvo.id) && de(sim).moral === 34, 'aceitar põe no bloco sem perder moral', () => alvo.nome);
      semanaDoBloco(sim, new Rng(k)); const o = ofertasBlocoAtivas(sim).find(q => q.playerId === alvo.id); if (o) { const quis = pd.destinos.some(q => q.teamId === o.teamId), r = responderBloco(sim, o.id, true, new Rng(2)), p = de(sim); t.ok(r.ok && !p.pedidoTroca && (quis ? !p.magoa && p.moral >= 70 : p.magoa?.teamId === sim.userTeam), 'sai feliz para onde quis e magoado para onde não quis', () => `${p.nome} ${quis} ${p.moral}`); }
      const bem: GameState = structuredClone(y); de(bem).moral = 80; bem.settings.semana++; semanaDePedidosTroca(bem, new Rng(1)); t.ok(de(bem).pedidoTroca?.estado === 'retirado', 'com a moral alta o pedido cai', () => alvo.nome); }
    t.ok(pediu > 1, 'insatisfeito pede troca', () => String(pediu));
    // balanço: quem piora derruba a nota e quem melhora levanta
    { const y: GameState = structuredClone(x), alvo = S.playersOf(y, y.userTeam).find(p => interessados(y, p.id).lista.length)!, i = interessados(y, alvo.id).lista[0]; executeProposal(y, { from: y.userTeam, to: i.teamId, give: [{ kind: 'player', playerId: alvo.id }], get: i.receber }, new Rng(1), true);
      const b = avaliarTrocas(y), p = y.players.find(q => q.id === alvo.id)!, ordem = 'ABCDF'; t.ok(b.lista.length === 1 && !!b.nota && !/undefined|NaN/.test(JSON.stringify(b)), 'a troca entra no balanço', () => JSON.stringify(b)); const antes = b.lista[0].saldo; p.ovr += 8; const c = avaliarTrocas(y).lista[0]; p.ovr -= 25; const e = avaliarTrocas(y).lista[0];
      t.ok(c.saldo < antes && e.saldo > antes && ordem.indexOf(c.nota) >= ordem.indexOf(e.nota), 'a nota segue o que aconteceu depois', () => `${c.nota} ${b.nota} ${e.nota}`); }
  }
  if (f === 'pre') {
    // desempates montados à mão: [vencedor, perdedor]; os adversários de fora só acertam as campanhas
    const liga = (jogos: [string, string][]): GameState => ({ ...structuredClone(x), matches: jogos.map(([a, b], i) => ({ id: `d${i}`, semana: i + 1, fase: 'REG', tipo: 'REG', casa: a, fora: b, jogada: true, placarCasa: 20, placarFora: 10 })) as unknown as GameState['matches'] });
    const sig = (l: { teamId: string }[]) => l.map(q => q.teamId);
    // três da mesma divisão com 2-2: PIT perdeu para CIN e BAL, que não se enfrentaram
    const tres = liga([['cin', 'pit'], ['bal', 'pit'], ['pit', 'nyg'], ['pit', 'dal'], ['cin', 'phi'], ['nyg', 'cin'], ['dal', 'cin'], ['bal', 'was'], ['phi', 'bal'], ['was', 'bal']]), norte = S.rankDivision(tres, 'AFC', x.teams.find(q => q.id === 'pit')!.div), pit = norte.find(q => q.teamId === 'pit')!;
    t.ok(sig(norte).filter(q => q !== 'cle')[2] === 'pit' && /^0-[12]$/.test(pit.desempate?.meu ?? ''), 'empate triplo: quem perdeu para os outros fica atrás', () => JSON.stringify(norte.map(q => [q.teamId, q.desempate])));
    const frases = norte.filter(q => q.desempate).map(q => S.fraseDesempate(q.desempate!)); t.ok(frases.every(q => !/\((\d)-(\d) contra (\d)-(\d)\)/.test(q) || !/confronto direto/.test(q) || (([, a, b, c, d]) => a === d && b === c)(q.match(/\((\d)-(\d) contra (\d)-(\d)\)/)!)), 'confronto direto entre dois times tem números espelhados', () => frases.join(' | '));
    // wild card: três divisões, 2-1 cada. NYJ venceu só o HOU (não varreu), então decide a conferência
    const wc = liga([['mia', 'nyg'], ['mia', 'dal'], ['mia', 'phi'], ['ind', 'nyg'], ['ind', 'dal'], ['ind', 'phi'], ['kc', 'nyg'], ['kc', 'dal'], ['kc', 'phi'], ['cin', 'nyg'], ['cin', 'dal'], ['cin', 'phi'],
      ['nyj', 'hou'], ['nyj', 'was'], ['ten', 'nyj'], ['cle', 'nyj'], ['hou', 'ten'], ['hou', 'jax'], ['chi', 'hou'], ['den', 'lv'], ['den', 'lac'], ['chi', 'den'], ['gb', 'den']]);
    const fila = sig(S.conferenceOrder(wc, 'AFC')).slice(4, 7); t.ok(fila.indexOf('hou') < fila.indexOf('nyj') || !fila.includes('nyj'), 'wild card com três empatados: vencer só um deles não decide', () => fila.join(' '));
    // dois da mesma divisão na fila: o pior deles nunca passa na frente do melhor
    for (let k = 0; k < 40; k++) { const rg = new Rng(k + seed * 77), y = { ...structuredClone(x), matches: x.matches.filter(m => m.fase === 'REG').slice(0, 60 + k * 5).map(m => { const a = rg.int(0, 1); return { ...m, jogada: true, placarCasa: a ? 24 : 17, placarFora: a ? 17 : 24 }; }) } as GameState;
      for (const conf of ['AFC', 'NFC'] as const) { const o = sig(S.conferenceOrder(y, conf)); t.ok(new Set(o).size === 16, 'a conferência tem os 16 times', () => o.join(' ')); for (let d = 0; d < 4; d++) { const l = sig(S.rankDivision(y, conf, d)); t.ok(l.every((q, i) => !i || o.indexOf(l[i - 1]) < o.indexOf(q)), 'a ordem da divisão vale na conferência', () => `${l} em ${o}`); } } }
  }
  // risco de holdout só para quem dá para renovar: o novato preso ao contrato não ameaça, não aceita pacto nem promessa
  for (const p of S.playersOf(x, x.userTeam)) { const abre = novatoHoje(x, p), i = x.settings.inflacao, ano = x.settings.temporada; if (!abre) continue;
    presos++; t.ok(!riscoHoldout(p, i, ano) && !shouldHoldout(p, i, ano) && !podePacto(x, p) && !opcoesConversa(x, p).find(o => o.id === 'contrato')!.ok, 'novato que não pode renovar não ameaça holdout', () => `${f} ${p.nome}`);
    if (p.contrato <= 2 && !p.tag) { const y = structuredClone(x), r = S.negotiateContract(y, p.id, { years: 3, base: 60, bonus: 9, structure: 'BALANCED' }); t.ok(!r.ok && (r.msg.includes(String(abre)) || r.msg.includes('para no fim')), 'a recusa diz quando a extensão abre', () => r.msg); } }
  if (f === 'pre') for (const q of x.teams) t.ok(DONOS[q.id] && GMS[q.id] && PERFIL_GM[GMS[q.id].perfil], 'todo time tem dono e GM', () => q.id);
  if (f === 'regular') {
    // oferta na mesa vale: quem ofereceu e gastou o teto depois abre espaço; sem teto seu, ela continua esperando
    { const y: GameState = structuredClone(x), sem = y.settings.semana = 7; y.diaPrazo = undefined; let fechou = 0;
      for (const c of y.teams.filter(q => q.id !== y.userTeam)) { const z: GameState = structuredClone(y), p = S.playersOf(z, z.userTeam).filter(q => q.status === 'RES' && !q.tag && !q.lesao && q.pos !== 'K' && q.pos !== 'P').sort((a, b) => S.capHitOf(b) - S.capHitOf(a))[0], r = [1, 2, 3, 4, 5, 6, 7].find(k => escolhasDe(z, c.id).some(e => e.round === k && !e.futuro)); if (!r) continue;
        z.teams.find(q => q.id === c.id)!.deadCap = (z.teams.find(q => q.id === c.id)!.deadCap ?? 0) + z.settings.cap - S.capUsed(z, c.id) - Math.max(0, S.capHitOf(p) - 1); z.ofertasTroca = [{ id: 'q', teamId: c.id, playerId: p.id, round: r, tipo: 'vender', semana: sem }];
        t.ok(ofertasAtivas(z).length === 1, 'a oferta aparece'); const res = responderOferta(z, 'q', true); if (res.ok) fechou++;
        t.ok(res.ok && z.players.find(q => q.id === p.id)?.teamId === c.id && S.capUsed(z, c.id) <= z.settings.cap + 0.05 && z.settings.cap === y.settings.cap, 'quem ofereceu abre espaço e honra a oferta', () => `${c.id}: ${res.msg} ${S.capUsed(z, c.id)} de ${z.settings.cap}`); }
      t.ok(fechou >= 25, 'a oferta fecha com qualquer time', () => String(fechou));
      const p = y.players.find(q => q.teamId && q.teamId !== y.userTeam && !q.tag && q.status === 'RES')!; y.ofertasTroca = [{ id: 'q', teamId: p.teamId!, playerId: p.id, round: 7, tipo: 'comprar', semana: sem }]; p.teamId = null; t.ok(!ofertasAtivas(y).length, 'a oferta por quem já saiu do time some'); }
    // dia do prazo: sete horas, trocas de verdade, e o mercado de escolhas fecha no fim
    let fechou = 0, ligou = 0; for (let k = 0; k < 6; k++) { const y: GameState = structuredClone(x), rg = new Rng(k + seed * 31); y.settings.semana = 9; y.coachFired = false; semanaDeRumores(y, rg); const antes = y.tradeLog.length, gente = y.players.length + y.faPool.length;
      t.ok(podeAbrirDia(y) && abrirDia(y, rg) && !abrirDia(y, rg), 'o dia abre uma vez'); let h = 1; while (avancarHora(y, rg)) { h++; for (const o of ofertasBlocoAtivas(y)) t.ok(y.players.some(p => p.id === o.playerId && p.teamId === y.userTeam), 'oferta do dia é por jogador seu'); }
      const d = y.diaPrazo!; ligou += d.eventos.filter(e => e.tipo === 'oferta').length; const n = y.tradeLog.length - antes; fechou += n;
      t.ok(h === 7 && d.fim && prazoPassou(y) && escolhasFechadas(y), 'o dia tem 7 horas e fecha o mercado', () => `${h}`);
      t.ok(d.eventos.filter(e => e.tipo === 'troca').length === n && [10, 11, 12, 13, 14, 15, 16].every(q => d.eventos.some(e => e.hora === q)) && d.eventos.every(e => !/undefined|NaN|null/.test(e.txt)), 'toda troca do dia aparece', () => JSON.stringify(d.eventos.map(e => e.txt)));
      t.ok(y.players.length + y.faPool.length === gente && y.teams.every(q => q.id === y.userTeam || S.playersOf(y, q.id).filter(p => p.status !== 'PS' && p.status !== 'IR').length <= Math.max(53, S.playersOf(x, q.id).filter(p => p.status !== 'PS' && p.status !== 'IR').length)), 'ninguém some e ninguém passa de 53 no dia do prazo');
      if (!k) { const z = S.advance(y).state; t.ok(z.tradeLog.length === y.tradeLog.length && !z.ofertasTroca?.length, 'depois das 16h ninguém mais troca', () => `${z.tradeLog.length - y.tradeLog.length}`); } }
    t.ok(fechou >= 12, 'o dia do prazo tem movimento', () => `${fechou} trocas e ${ligou} ligações em 6 dias`);
    // escolha condicional: reserva a melhor, conta no valor e troca as duas se a meta sair
    { const y: GameState = structuredClone(x); y.settings.semana = 8; const p = S.playersOf(y, y.teams.find(q => q.id !== y.userTeam)!.id).filter(q => q.ovr >= 76 && !q.lesao && q.pos !== 'QB').sort((a, b) => a.salario - b.salario)[0], para = p.teamId!, minha = (r: number) => escolhasDe(y, y.userTeam).find(a => a.round === r && !a.futuro)!, base = minha(5), melhor = minha(4);
      for (const [quem, meta] of [['jogos', 'player_plays_games'], ['playoffs', 'team_makes_playoffs']] as const) for (const bate of [true, false]) { const z: GameState = structuredClone(y), a = { ...base, conditional: { baseRound: 5, upgradedRound: 4, condition: meta, conditionPlayerId: meta === 'player_plays_games' ? p.id : undefined } }, troca = { from: z.userTeam, to: para, give: [a, minha(6)], get: [{ kind: 'player' as const, playerId: p.id }] };
        t.ok(assetValueFor(z, para, a) > assetValueFor(z, para, base), 'a cláusula vale mais do que a escolha seca'); const r = executeProposal(z, troca, new Rng(1), true); t.ok(r.aceita, 'a troca condicional fecha', () => r.msg); if (!r.aceita) continue;
        t.ok(pickCell(z, melhor)!.prometida && !escolhasDe(z, z.userTeam).some(q => q.round === 4 && q.slot === melhor.slot && !q.futuro), 'a escolha melhor fica reservada');
        const pl = z.players.find(q => q.id === p.id)!; if (quem === 'jogos') { pl.stats.jogos += bate ? 17 : 0; } const vaga = S.conferenceSeeds(z, z.teams.find(q => q.id === z.userTeam)!.conf).some(q => q.teamId === z.userTeam); if (quem === 'playoffs' && vaga !== bate) continue;
        resolverCondicionais(z); const dm = pickCell(z, melhor)!, db = pickCell(z, base)!; t.ok(bate ? dm.owner === para && db.owner === z.userTeam : dm.owner === z.userTeam && db.owner === para, 'a meta decide qual escolha vai', () => `${quem} ${bate}: ${dm.owner} ${db.owner}`); t.ok(!dm.prometida && !db.conditional && z.messages[0].subject.startsWith('Escolha condicional'), 'a cláusula se encerra com aviso'); }
      const ruim = { ...base, conditional: { baseRound: 5, upgradedRound: 6, condition: 'team_makes_playoffs' as const } }; t.ok(!validateProposal(y, { from: y.userTeam, to: para, give: [ruim], get: [{ kind: 'player', playerId: p.id }] }).ok, 'a cláusula só melhora a escolha'); }
    // reação: troca pequena passa em silêncio, saída de estrela não
    { const y: GameState = structuredClone(x), ord = S.playersOf(y, y.userTeam).filter(p => !p.tag && p.pos !== 'K' && p.pos !== 'P').sort((a, b) => b.ovr - a.ovr), conta = (g2: GameState) => g2.messages.filter(m => m.dataPayload?.reacaoTroca).length, vai = (g2: GameState, id: string) => { g2.settings.semana = 7; const q = g2.teams.find(k => k.id !== g2.userTeam)!, sete = escolhasDe(g2, q.id).find(a => a.round === 7)!; return executeProposal(g2, { from: g2.userTeam, to: q.id, give: [{ kind: 'player', playerId: id }], get: [sete] }, new Rng(1), true); };
      const a: GameState = structuredClone(y), b: GameState = structuredClone(y), rep = (g2: GameState) => g2.teams.find(k => k.id === g2.userTeam)!.reputacao; if (vai(a, ord[1].id).aceita) t.ok(conta(a) === 1 && rep(a) < rep(y), 'a saída de uma estrela por pouco revolta a torcida', () => `${rep(y)} para ${rep(a)}`); if (vai(b, ord[ord.length - 1].id).aceita) t.ok(conta(b) === 0 && rep(b) === rep(y), 'troca pequena não gera reação'); }
  }
  if (f === 'regular') {
    // dono: cada jeito cobra e elogia, responde às respostas e muda a nota de demissão
    for (const [persona, id] of Object.entries(Object.fromEntries(Object.entries(PERSONAS).map(([a, b]) => [b, a]))) as [PersonaDono, string][]) {
      const y: GameState = structuredClone(x); y.userTeam = id; y.coachFired = false; y.dono = undefined; y.messages = []; const outro = y.teams.find(q => q.conf !== y.teams.find(k => k.id === id)!.conf)!.id, cobra = () => y.messages.find(m => m.dataPayload?.dono === 'cobra' && m.availableActions?.length), f0 = folgaDoDono(y);
      let sem = 1; for (; sem < 17 && !cobra(); sem++) { y.settings.semana = sem; semanaDoDono(y, outro, -17, sem); } t.ok(!!cobra() && humorDe(y).v < 0 && folgaDoDono(y) < f0, 'derrotas seguidas fazem o dono ligar e cobrar mais', () => persona);
      for (const r of ['culpa', 'tempo', 'promessa'] as const) { const z: GameState = structuredClone(y), v = humorDe(z).v, esp = REACAO_RESPOSTA[persona][r]; t.ok(responderDono(z, r).ok && !responderDono(z, r).ok && !z.messages.some(m => m.dataPayload?.dono && m.availableActions?.length), 'responde ao dono uma vez', () => persona);
        if (r !== 'promessa') t.ok(humorDe(z).v === Math.max(-10, Math.min(10, v + esp)), 'a resposta mexe no humor', () => `${persona} ${r}`); else { const w: GameState = structuredClone(z); semanaDoDono(z, outro, 3, sem); semanaDoDono(w, outro, -3, sem); t.ok(humorDe(z).v > v && humorDe(w).v <= Math.max(-10, v - 3), 'promessa ao dono vale nos dois sentidos', () => `${persona} ${v}: ${humorDe(z).v} e ${humorDe(w).v}`); } }
      // fase ruim seguida de vitórias: ele não liga para reclamar de quem está ganhando
      for (const perdeu of [3, 5, 8]) { const v: GameState = structuredClone(x); v.userTeam = id; v.coachFired = false; v.dono = undefined; v.messages = []; for (let k = 1; k <= perdeu; k++) { v.settings.semana = k; semanaDoDono(v, outro, -17, k); } const n = v.messages.filter(m => m.dataPayload?.dono === 'cobra').length; for (let k = perdeu + 1; k <= perdeu + 7; k++) { v.settings.semana = k; semanaDoDono(v, outro, 3, k); }
        t.ok(v.messages.filter(m => m.dataPayload?.dono === 'cobra').length === n && humorDe(v).v >= 0 && humorDe(v).aberta == null, 'dono não reclama durante sequência de vitórias', () => `${persona} após ${perdeu} derrotas: humor ${humorDe(v).v}`); }
      const z: GameState = structuredClone(y); semanaDoDono(z, outro, 3, sem); semanaDoDono(z, outro, -3, sem + 1); t.ok(humorDe(z).aberta == null && humorDe(z).falas.some(q => /sem resposta/.test(q.txt)), 'ligação sem resposta vence', () => persona);
      const b: GameState = structuredClone(x); b.userTeam = id; b.coachFired = false; b.dono = undefined; b.messages = []; for (let k = 1; k <= 14; k++) semanaDoDono(b, outro, 17, k); t.ok(b.messages.some(m => m.dataPayload?.dono === 'elogia') && humorDe(b).v <= 10, 'vitórias rendem elogio', () => `${persona} ${humorDe(b).v}`); }
    // memória: quem perdeu cobra mais só do que entrega, quem ganhou desconta, e o GM novo esquece
    { const y: GameState = structuredClone(x), alvo = S.playersOf(y, y.userTeam).find(p => interessados(y, p.id).lista.some(i => i.receber.some(a => a.kind === 'player')))!;
      if (alvo) { const i = interessados(y, alvo.id).lista.find(q => q.receber.some(a => a.kind === 'player'))!, vem = i.receber.find(a => a.kind === 'player')!.playerId!; executeProposal(y, { from: y.userTeam, to: i.teamId, give: [{ kind: 'player', playerId: alvo.id }], get: i.receber }, new Rng(1), true);
        const deles = { kind: 'player' as const, playerId: S.playersOf(y, i.teamId).find(p => p.id !== alvo.id)!.id }, meu = { kind: 'player' as const, playerId: S.playersOf(y, y.userTeam).find(p => p.id !== vem)!.id }, base = assetValueFor({ ...y, memoriaGM: {} }, i.teamId, deles), bm = assetValueFor({ ...y, memoriaGM: {} }, i.teamId, meu);
        const ruim: GameState = structuredClone(y); ruim.players.find(p => p.id === vem)!.ovr = 92; ruim.players.find(p => p.id === alvo.id)!.ovr = 50; atualizarMemoria(ruim); const m = ruim.memoriaGM![i.teamId]; t.ok(m?.v > 0 && m.v <= 0.1 && Math.abs(assetValueFor({ ...y, memoriaGM: ruim.memoriaGM }, i.teamId, deles) / base - 1 - m.v) < 1e-9 && assetValueFor({ ...y, memoriaGM: ruim.memoriaGM }, i.teamId, meu) === bm && /cobra \d+% a mais/.test(textoMemoria(ruim, i.teamId)), 'o GM que perdeu cobra mais', () => JSON.stringify(m));
        t.ok(trocasDaCarreira(ruim)[0].venceu === 'voce', 'a página de trocas dá a vitória a quem ganhou');
        const boa: GameState = structuredClone(y); boa.players.find(p => p.id === vem)!.ovr = 45; boa.players.find(p => p.id === alvo.id)!.ovr = 92; atualizarMemoria(boa); t.ok(boa.memoriaGM![i.teamId]?.v < 0 && trocasDaCarreira(boa)[0].venceu === 'eles', 'o GM que ganhou dá desconto', () => JSON.stringify(boa.memoriaGM));
        ruim.matches = ruim.matches.map(q => q.fase === 'REG' && q.jogada && (q.casa === i.teamId || q.fora === i.teamId) ? { ...q, placarCasa: q.casa === i.teamId ? 0 : 30, placarFora: q.casa === i.teamId ? 30 : 0 } : q);
        const sempre = Object.assign(new Rng(3), { chance: (p: number) => p > 0 }), antes = gmDe(ruim, i.teamId), dança = dancaDosGMs(ruim, sempre), novo = gmDe(ruim, i.teamId);
        if (i.teamId !== 'dal') t.ok(dança.some(q => q.teamId === i.teamId) && novo.nome !== antes.nome && novo.perfil !== antes.perfil && !ruim.memoriaGM![i.teamId], 'o GM novo negocia diferente e não guarda mágoa', () => `${antes.nome} ${novo.nome}`);
        t.ok(dança.every(q => q.teamId !== ruim.userTeam && q.teamId !== 'dal') && !dancaDosGMs(ruim, sempre).some(q => dança.some(k => k.teamId === q.teamId)) && !/undefined|NaN/.test(JSON.stringify(ruim.gms)), 'GM recém-chegado não cai no mesmo ano'); atualizarMemoria(ruim); t.ok(i.teamId === 'dal' || !ruim.memoriaGM![i.teamId], 'a mágoa antiga não volta com o GM novo');
        // placar da carreira: soma a cada ano e fecha no quarto
        const c: GameState = structuredClone(y); let ant = -1; for (let k = 0; k < ANOS_PLACAR; k++) { fecharBalanco(c); const pr = c.tradeLog.find(q => q.itens)!.prod!; t.ok(pr.anos === k + 1 && pr.deu + pr.recebeu >= ant, 'a produção acumula'); ant = pr.deu + pr.recebeu; c.settings.temporada++; for (const p of c.players) p.stats.jogos = 17; }
        const fim = trocasDaCarreira(c)[0]; for (const p of c.players) p.ovr = 60; t.ok(fim.final && trocasDaCarreira(c)[0].vd === fim.vd && trocasDaCarreira(c)[0].vr === fim.vr, 'o placar fecha depois de quatro anos'); } }
  }
  if (f === 'regular') {
    // venda do time: anúncio na semana 12, conclusão no fim do ano, outro perfil e humor do zero
    { const sim = Object.assign(new Rng(seed), { chance: (p: number) => p > 0 }), y: GameState = structuredClone(x); y.coachFired = false; if (y.userTeam === 'gb') y.userTeam = 'kc'; const id = y.userTeam, t0 = y.teams.find(q => q.id === id)!, sai = donoDe(y, t0).nome, per = personaDe(y, id), cx = t0.dinheiro; y.dono = { ...humorDe(y), v: -6 };
      porAVenda(y, sim); t.ok(y.aVenda?.teamId === id && donoDe(y, t0).nome === sai && y.messages.some(m => m.dataPayload?.venda === 'anuncio'), 'a venda é anunciada antes de acontecer');
      const z: GameState = structuredClone(y); fecharVenda(z, sim); const tz = z.teams.find(q => q.id === id)!; t.ok(donoDe(z, tz).nome !== sai && personaDe(z, id) !== per && humorDe(z).v === 0 && Math.abs(tz.dinheiro - cx - APORTE) < 0.2 && !z.aVenda && z.marcos!.some(m => m.tipo === 'dono'), 'o novo dono chega com outro perfil e humor do zero', () => `${sai} ${donoDe(z, tz).nome}`);
      z.settings.temporada++; porAVenda(z, sim); t.ok(z.aVenda?.teamId !== id && z.aVenda?.teamId !== 'gb', 'time recém-comprado e time sem dono não são vendidos');
      const w: GameState = structuredClone(x); w.aVenda = { teamId: 'dal', ano: w.settings.temporada }; if (w.userTeam !== 'dal') { const gm = gmDe(w, 'dal').nome; fecharVenda(w, new Rng(1)); t.ok(gmDe(w, 'dal').nome !== gm && donoDe(w, w.teams.find(q => q.id === 'dal')!).nome !== gm, 'quem vende e é GM deixa os dois cargos', () => gm); } }
    // entrevista do GM: paga mais pela posição pedida, solta quem pôs à venda, e o pedido some quando é atendido
    { const y: GameState = structuredClone(x), id = y.teams.find(q => q.id !== y.userTeam && q.id !== 'dal')!.id; trocarGM(y, id, new Rng(seed), new Set()); const e = entrevistasAtivas(y).find(q => q.teamId === id)!, sem: GameState = { ...y, gms: { ...y.gms, [id]: { ...y.gms![id], procura: undefined, vende: undefined } } }, pos = e.procura[0], meu = S.playersOf(y, y.userTeam).find(p => p.pos === pos && !p.tag && !p.holdout && p.status !== 'PS' && p.status !== 'IR')!, a = { kind: 'player' as const, playerId: meu.id };
      const rz = assetValueFor(y, id, a) / assetValueFor(sem, id, a); t.ok(Math.abs(rz - 1.1) < 0.02, 'o GM novo paga 10% a mais pelo que pediu', () => `${rz}`);
      if (e.vende) { const v = { kind: 'player' as const, playerId: e.vende.id }, k = assetValueFor(y, id, v) / assetValueFor(sem, id, v); t.ok(e.vende.teamId === id && Math.abs(k - 0.9) < 0.02, 'e dá desconto em quem quer vender', () => `${k}`); }
      const z: GameState = structuredClone(y); atenderGM(z, id, [pos]); t.ok(!z.gms![id].procura!.includes(pos) && !!y.gms![id].procura!.includes(pos), 'posição atendida sai da lista'); z.settings.temporada += 2; t.ok(!entrevistasAtivas(z).length, 'a entrevista vence no fim da temporada seguinte'); }
    // rival de mercado: entra uma vez por jogador; cobrir fecha, largar entrega o jogador ao rival
    { let disp = 0; const sempre = () => Object.assign(new Rng(seed), { chance: (p: number) => p > 0 }), conta = (g2: GameState) => g2.players.length + g2.faPool.length;
      for (const q of x.teams) { if (disp >= 4 || q.id === x.userTeam) continue; for (const al of S.playersOf(x, q.id).filter(p => p.ovr >= 80 && !p.tag && !p.lesao && !p.holdout).sort((a, b) => a.ovr - b.ovr).slice(0, 3)) {
        const y: GameState = structuredClone(x); y.settings.semana = 5; y.tradeLog = []; const p0 = { from: y.userTeam, to: q.id, give: [] as import('../src/game/types').TradeAsset[], get: [{ kind: 'player' as const, playerId: al.id }] }, paga = pedidoParaFechar(y, p0); if (!paga) continue; const p = { ...p0, give: paga };
        const { g: z, r } = proporComDisputa(y, p, sempre(), 1); if (!z.disputa) { t.ok(!y.disputa, 'a proposta não altera o estado recebido'); continue; } disp++;
        t.ok(r.ok && !r.aceita && disputaAtual(z)?.alvo === al.id && z.players.find(k => k.id === al.id)!.teamId === q.id && !z.tradeLog.length && z.disputa.rival !== z.userTeam && z.disputa.rival !== q.id, 'na disputa ninguém troca ainda', () => r.msg);
        t.ok(!proporComDisputa(z, p, sempre(), 1).r.ok, 'não dá para repetir a proposta durante a disputa');
        const c: GameState = structuredClone(z), rc = responderDisputa(c, true, new Rng(1)); t.ok(rc.aceita && c.players.find(k => k.id === al.id)!.teamId === c.userTeam && !c.disputa && conta(c) >= conta(z), 'cobrir a oferta fecha a troca', () => rc.msg);
        const d: GameState = structuredClone(z), rd = responderDisputa(d, false, new Rng(1)), onde = d.players.find(k => k.id === al.id)!.teamId; t.ok(!rd.aceita && (onde === z.disputa.rival || onde === q.id) && !d.disputa && conta(d) === conta(z) && S.capUsed(d, z.disputa.rival) <= d.settings.cap + 0.1, 'largar entrega o jogador ao rival', () => `${rd.msg} ${onde}`);
        const v: GameState = structuredClone(z); vencerDisputa(v); t.ok(!v.disputa && v.players.find(k => k.id === al.id)!.teamId !== v.userTeam, 'sem resposta, a disputa vence'); const nova: GameState = structuredClone(z); nova.disputa = undefined; nova.settings.semana++; t.ok(!proporComDisputa(nova, p, sempre(), 1).g.disputa, 'só uma disputa por jogador no ano'); break; } }
      t.ok(disp >= 2, 'rivais entram na disputa', () => `${disp}`); }
    // linha do tempo: junta tudo em ordem e sobrevive ao corte das retrospectivas
    { const y: GameState = structuredClone(x), ano = y.settings.temporada; for (let k = 1; k <= 14; k++) { const r = { ano: ano - 15 + k, teamId: y.userTeam, v: 10, d: 7, e: 0, fim: k === 3 ? 'Campeão' : 'Não classificou', semanas: [], momentos: [], promessas: [], conflitos: [] }; y.retros = [...(y.retros ?? []).filter(q => q.ano !== r.ano), r].slice(-10); guardarTemporada(y, r); guardarTemporada(y, r); }
      anotarMarco(y, 'contratado', y.userTeam, 'Contratado'); const l = linhaDoTempo(y); t.ok(l.length >= 15 && l.every((a, k) => !k || a.ano < l[k - 1].ano) && l.flatMap(a => a.marcos).filter(m => m.tipo === 'titulo').length === 1 && l.every(a => a.marcos.filter(m => m.ordem === 250).length <= 1) && l.at(-1)!.campanha === '10-7' && !/undefined|NaN/.test(JSON.stringify(l)), 'a linha do tempo guarda a carreira inteira', () => JSON.stringify(l.slice(-3))); }
  }
  if (f === 'draft') {
    // sala de guerra: plano válido, alvo caindo avisa, e o relógio zerado segue o plano
    { const y: GameState = structuredClone(x); sugerirPlano(y); const pl = y.planoDraft!.rodadas, es = minhasEscolhas(y), ids = Object.values(pl).map(q => q.alvo); t.ok(Object.keys(pl).length >= Math.min(4, es.length) && ids.every(q => y.draftClass.some(p => p.id === q)) && new Set(ids).size === ids.length && Object.keys(pl).every(r => es.some(e => e.rodada === +r)), 'o plano sugerido cobre as suas rodadas', () => JSON.stringify(pl));
      t.ok(!alvosCaindo(y).length, 'antes da projeção ninguém está caindo'); const r1 = es[0].rodada, outro = y.draftClass.find(p => !ids.includes(p.id))!; definirPlano(y, r1, undefined, pl[es[1].rodada].alvo); t.ok(!pl[es[1].rodada].alvo, 'um prospecto fica em uma rodada só');
      for (let k = 0; k < 260 && !y.draftState!.done && onClock(y) !== y.userTeam; k++) S.draftStep(y);
      if (!y.draftState!.done && onClock(y) === y.userTeam) { definirPlano(y, y.draftState!.round, undefined, outro.id && y.draftClass.find(p => p.pos !== 'K' && p.pos !== 'P')!.id); const q = escolhaDoPlano(y); t.ok(q?.alvo && q.p.id === y.planoDraft!.rodadas[y.draftState!.round].alvo, 'na sua vez, o alvo da rodada é a escolha do plano'); }
      let caiu = 0; const z: GameState = structuredClone(x), pr = projectedPicks(z); for (let k = 0; k < 220 && !z.draftState!.done; k++) { const at = overallPick(z.draftState!), c = z.draftClass.find(p => at - (pr.get(p.id) ?? 999) >= Math.max(3, Math.round((pr.get(p.id) ?? 0) * 0.15))); if (c) { definirPlano(z, 3, undefined, c.id); const a = alvosCaindo(z); t.ok(a.some(q => q.p.id === c.id && q.atual > q.proj), 'alvo que passou da projeção gera aviso', () => c.nome); caiu++; if (caiu > 3) break; } if (onClock(z) === z.userTeam) S.userDraftPick(z, z.draftClass[0].id, true); else S.draftStep(z); } t.ok(caiu > 0, 'alguém cai no draft'); }
  }
  if (f === 'draft') {
    // ligações do draft: preço pelo GM, quem sobe pega quem queria, e a troca vai para o histórico
    { let desceu = 0, subiu = 0; const y: GameState = structuredClone(x); for (let k = 0; k < 300 && !y.draftState!.done && (desceu < 4 || subiu < 4); k++) { const d = y.draftState!;
        if (onClock(y) === y.userTeam) { const l = tradeDownOffers(y); t.ok(l.every(o => o.extraRound >= 1 && o.extraRound <= 7 && (d.round > 1 || o.futuro || o.extraRound > 1) && chancePedirMais(y, o.teamId) >= 0.1 && chancePedirMais(y, o.teamId) <= 0.8), 'oferta para descer é válida', () => JSON.stringify(l));
          if (l[0] && desceu < 4) { const o = l[0], n = y.tradeLog.length, log = d.log?.length ?? 0; t.ok(acceptTradeDown(y, o.teamId).ok && y.tradeLog.length === n + 1 && y.tradeLog[0].itens!.recebeu.length === 2 && onClock(y) === o.teamId, 'descer muda a vez e entra no histórico'); S.draftStep(y); t.ok(d.log![log].teamId === o.teamId && d.log![log].playerId === o.alvo!.id, 'quem ligou pega quem queria', () => `${o.alvo?.pos} ${d.log![log].pos}`); desceu++; }
          else S.userDraftPick(y, y.draftClass[0].id, true); }
        else { const l = tradeUpOffers(y); if (l.length && subiu < 4) { const o = l[l.length - 1], z: GameState = { ...y, memoriaGM: { [o.teamId]: { v: 0.1, lembra: '' } } }; t.ok(tradeUpOffers(z).find(q => q.idx === o.idx)!.mudo && !acceptTradeUp(z, o.idx).ok, 'GM magoado não atende'); const r = acceptTradeUp(y, o.idx); t.ok(r.ok && pickOwnerAt(y, d.round, o.idx) === y.userTeam && pickOwnerAt(y, d.round, o.myIdx) === o.teamId && y.pickOwners[o.extraRound - 1][o.extraSlot].owner === o.teamId, 'ligar para subir traz a escolha certa', () => r.msg); subiu++; } S.draftStep(y); } }
      t.ok(desceu > 0 && subiu > 0, 'há ligações para subir e descer', () => `${desceu} e ${subiu}`); const l = trocasDaCarreira(y); t.ok(l.length === desceu + subiu && !/undefined|NaN/.test(JSON.stringify(l)) && new Set(l.map(q => q.t.id)).size === l.length, 'as trocas do draft vão para a página da carreira', () => `${l.length}`); }
    // escolha recebida em troca: depois do draft, o balanço diz em quem ela virou
    const y: GameState = structuredClone(x), alvo = S.playersOf(y, y.userTeam).find(p => interessados(y, p.id).lista.some(i => i.receber.some(a => a.kind === 'pick' && !a.futuro)));
    if (alvo) { const i = interessados(y, alvo.id).lista.find(q => q.receber.some(a => a.kind === 'pick' && !a.futuro))!; executeProposal(y, { from: y.userTeam, to: i.teamId, give: [{ kind: 'player', playerId: alvo.id }], get: i.receber }, new Rng(1), true); const n = i.receber.filter(a => a.kind === 'pick' && !a.futuro).length;
      for (let k = 0; k < 400 && !y.draftState!.done; k++) { S.autoDraftUntilUser(y); if (y.draftState!.done) break; S.userDraftPick(y, y.draftClass[0].id, true); }
      const ids = Object.keys(y.destinoEscolhas ?? {}), b = avaliarTrocas(y, y.settings.temporada + 1), pk = b.lista[0]?.picks ?? []; t.ok(ids.length === n && pk.filter(k => destinoDaEscolha(y, k.id)?.teamId === y.userTeam).length === n && ids.every(k => y.draftState!.log!.some(l => l.playerId === y.destinoEscolhas![k].playerId && l.round === +k.split('-')[1])), 'a escolha negociada aponta para o jogador draftado', () => JSON.stringify([ids, pk, y.destinoEscolhas])); }
  }
  if (f === 'off2') {
    const lista = alvosFA(x).grupos.flatMap(y => y.alvos).slice(0, 4).map(a => ({ id: a.p.id, offer: { years: a.anos, base: a.aav, bonus: 2, structure: 'BALANCED' as const } })), c = simularCap(x, lista), y: GameState = JSON.parse(JSON.stringify(x));
    for (const i of lista) { const p = y.faPool.find(z => z.id === i.id)!; p.teamId = y.userTeam; p.contract = makeContract(i.offer); p.salario = p.contract.capHits[0]; y.players.push(p); }
    t.ok(Math.abs(c.sobra - (y.settings.cap - S.capUsed(y, y.userTeam))) < 0.3, 'a sobra simulada é a que ficaria no elenco', () => `${c.sobra} e ${y.settings.cap - S.capUsed(y, y.userTeam)}`);
  }
  if (f === 'draft') {
    // elenco cheio não trava o draft nem segura o jogo; o corte vem na fase 4
    const y: GameState = structuredClone(x), at = () => S.playersOf(y, y.userTeam).filter(p => p.status !== 'PS' && p.status !== 'IR').length;
    while (at() < 53) { const p = y.faPool.shift()!; p.teamId = y.userTeam; p.status = 'RES'; y.players.push(p); }
    let feitas = 0; for (let k = 0; k < 300 && !y.draftState!.done; k++) { S.autoDraftUntilUser(y); if (y.draftState!.done) break; const r = S.userDraftPick(y, y.draftClass[0].id, true); t.ok(r.ok, 'dá para draftar com o elenco cheio', () => r.msg); if (!r.ok) break; feitas++; }
    t.ok(feitas > 0 && at() === 53 + feitas, 'os novatos entram acima de 53', () => `${at()} com ${feitas} escolhas`);
    t.ok(sobraDaTroca({ ...x, excessoTroca: true, players: y.players }) === 0 && sobraDaTroca({ ...y, excessoTroca: true }) === feitas, 'troca não segura o jogo durante o draft');
    S.advanceOffPhase(y); t.ok(y.offPhase === 4 && !S.validateRoster(y).ok, 'a fase 4 cobra os 53'); S.autoFixRoster(y); t.ok(at() === 53, 'a comissão volta a 53 depois do draft', () => String(at()));
    const a = alvosDraft(x)!; t.ok(a && a.grupos.length > 0 && a.grupos.every(y => y.alvos.length && y.alvos.every(z => z.p.pos === y.pos && x.draftClass.includes(z.p))), 'há alvos no draft por carência', () => f);
  }
}
const userJoga = (s: GameState) => s.matches.some(m => m.fase === s.settings.fase && m.rodada === s.settings.semana && (m.casa === s.userTeam || m.fora === s.userTeam));
const q = quadroPosicoes(g);
t.ok(q.length === 11 && q.every(x => x.tem === S.playersOf(g, g.userTeam).filter(p => p.pos === x.pos && p.status !== 'PS' && p.status !== 'IR').length && x.alvo > 0), 'quadro de posições conta o elenco');
t.ok(triplas > 3, 'há trocas de três times', () => String(triplas));
for (const [f, x] of mundos(seed)) if (f === 'playoffs') {
  // a notícia de eliminação sai uma vez para quem jogou e perdeu, e nunca para quem ficou fora ou folgou
  const jogam = x.bracket![0].jogos.flatMap(j => [j.casa, j.fora]), fora = x.teams.find(y => !jogam.includes(y.id) && !S.conferenceSeeds(x, y.conf).some(z => z.teamId === y.id))!.id;
  for (const [time, max] of [[fora, 0], [jogam[0], 1]] as const) {
    let y: GameState = JSON.parse(JSON.stringify(x)); y.userTeam = time; let caiu = 0;
    for (let i = 0; i < 6 && y.settings.fase === 'PO'; i++) { const r = S.advance(y); y = r.state; if (r.out.eliminado) caiu++; }
    t.ok(caiu <= max, 'a eliminação só é anunciada para quem jogou, uma vez', () => `${time}: ${caiu}`);
  }
}
// sem QB saudável e com o mercado vazio, o time ainda joga a semana com um QB de verdade
for (const [f, x] of mundos(seed)) {
  if (f !== 'pre' && f !== 'regular' && f !== 'playoffs') { if (f === 'off1') break; continue; }
  let y: GameState = JSON.parse(JSON.stringify(x)); const eu = y.userTeam, rival = y.teams.find(z => z.id !== eu)!.id;
  y.faPool = y.faPool.filter(p => p.pos !== 'QB');
  for (const p of y.players) if (p.pos === 'QB' && (p.teamId === eu || p.teamId === rival)) { p.lesao = 9; p.lesaoTotal = 9; p.lesaoTipo = 'Joelho'; }
  const ativos = () => S.playersOf(y, eu).filter(p => p.status !== 'PS' && p.status !== 'IR').length;
  t.ok(preWeekIssues(y).some(i => i.urgencia === 'QB'), 'sem QB: o aviso oferece um reserva', () => f);
  const z: GameState = JSON.parse(JSON.stringify(y)), r = contratarUrgencia(z, eu, 'QB');
  t.ok(r.ok && prontos(z, eu, 'QB').length === 1, 'sem QB: o botão traz alguém', () => `${f}: ${r.msg}`);
  if (r.ok && !S.playersOf(x, eu).some(p => p.status === 'IR')) t.ok(!S.validateRosterDetailed(z).some(k => k.id === 'ps' && !k.ok), 'IR não conta no practice squad', () => f);
  t.ok(cobrirAntesDoJogo(y) && prontos(y, eu, 'QB').length === 1 && ativos() <= 53, 'sem QB: a comissão cobre antes do jogo sem passar de 53', () => `${f}: ${prontos(y, eu, 'QB').length} QB, ${ativos()} ativos`);
  prepararSemana(y); const novo = prontos(y, eu, 'QB')[0];
  t.ok(novo?.status === 'TIT', 'sem QB: quem chega é o titular', () => `${f}: ${novo?.status}`);
  t.ok(!cobrirAntesDoJogo(y), 'sem QB: só contrata uma vez', () => f);
  semanaDeUrgencia(y, new Rng(seed));
  t.ok(prontos(y, rival, 'QB').length === 1 && y.faPool.filter(p => p.pos === 'QB' && !p.lesao).length >= 3, 'sem QB: rival coberto e mercado com opções', () => f);
  if (f === 'regular') {
    const jogou = novo.stats.att ?? 0, fa = y.faPool.find(p => p.pos === 'QB')!, id = fa.id;
    anotarRecusa(y, fa, { years: 1, base: 0.9, bonus: 0, structure: 'BALANCED' }); const antes = pressaDeAssinar(y, fa);
    y = S.advance(y).state; const q = y.players.find(p => p.id === novo.id), depois = y.faPool.find(p => p.id === id);
    t.ok(!userJoga(x) || (q?.stats.att ?? 0) > jogou, 'sem QB: o contratado lança passes', () => `${q?.stats.att}`);
    t.ok(antes === 0 && (!depois || pressaDeAssinar(y, depois) === 5), 'quem recusou cede com as semanas', () => `${antes} e ${depois && pressaDeAssinar(y, depois)}`);
  }
}
t.ok(presos > 0, "houve novato preso ao contrato para conferir");
t.fim(`npm run test:rodada -- --seed ${seed}`);
