/**
 * Pente fino no motor da partida: regras do futebol, números que fecham, replay igual,
 * perguntas por modo e médias da liga. Uso: npm run test:partida -- --seed 1 --jogos 1200
 */
import { NeedDecision, NFLMatchEngine, type ModoPartida, type PlayCall } from '../src/game/engine';
import { MUDOS_PADRAO, type Pergunta } from '../src/game/decisoes';
import { sideOf } from '../src/game/season';
import { destaquesDoBox, mapaDeLances, momentosDaRodada, trechosDaPartida } from '../src/game/momentos';
import { Rng } from '../src/game/rng';
import type { GameResult, GameState } from '../src/game/types';
import { arg, mundos, suite } from './base';

const seed = +arg('seed', '1'), JOGOS = +arg('jogos', '1200'), t = suite('partida');
let s!: GameState; for (const [f, g] of mundos(seed)) if (f === 'regular') { s = g; break; }
// o motor mexe nos jogadores: cada partida começa do mesmo ponto
const base = JSON.stringify([s.players, s.teams]);
const limpa = () => { const [p, tm] = JSON.parse(base); s.players = p; s.teams = tm; };
const soma = (l: number[]) => l.reduce((a, b) => a + b, 0);

function confere(r: GameResult, semente: number, po: boolean) {
  const onde = (x = '') => `semente ${semente} ${r.casaId}×${r.foraId} ${x}`;
  t.ok(soma(r.box.quartos.casa) === r.placarCasa && soma(r.box.quartos.fora) === r.placarFora, 'soma dos quartos é o placar', () => onde(JSON.stringify(r.box.quartos)));
  t.ok(!po || r.placarCasa !== r.placarFora, 'playoffs não terminam empatados', () => onde());
  t.ok(r.placarCasa !== 1 && r.placarFora !== 1, 'placar de 1 ponto não existe', () => onde());
  const ult = [...r.live].reverse().find(e => e.kind === 'score');
  t.ok(!ult || ult.placarCasa === r.placarCasa && ult.placarFora === r.placarFora, 'placar ao vivo bate com o final', () => onde());
  const texto = r.live.map(e => e.texto).join('\n') + JSON.stringify(r.rich);
  t.ok(!/undefined|NaN|\[object|Infinity/.test(texto), 'narração e box sem undefined ou NaN', () => onde(/.{0,60}(undefined|NaN|\[object|Infinity).{0,30}/.exec(texto)?.[0]));
  let relogio = 0, anterior: { ate: number; de: number } | null = null;
  for (const e of r.live) {
    t.ok(e.clock >= relogio, 'o relógio não volta', () => onde(`${relogio} → ${e.clock}: ${e.texto}`)); relogio = Math.max(relogio, e.clock);
    if (e.kind === 'play' && e.ball != null && e.ball < 100) t.ok(e.ball >= 1 && e.ball + (e.toGo ?? 0) <= 100, 'a 1ª descida nunca passa da linha do gol', () => onde(`bola ${e.ball}, faltam ${e.toGo}: ${e.texto}`));
    if (/revertida/.test(e.texto)) anterior = null;   // o replay mudou o ponto depois do lance
    const td = /^TOUCHDOWN.*\((\d+) jd\)/m.exec(e.texto);
    if (td && anterior) t.ok(+td[1] === anterior.ate - anterior.de && anterior.ate === 100, 'jardas do touchdown batem com a jogada', () => onde(e.texto));
    for (const l of e.lances ?? []) {
      t.ok(l.de >= 0 && l.de <= 100 && l.ate >= 0 && l.ate <= 100 && l.d >= 1 && l.d <= 4, 'lance dentro do campo e descida de 1 a 4', () => onde(JSON.stringify(l)));
      if (l.t === 'pen') t.ok(l.ate < 100, 'falta não marca touchdown', () => onde(e.texto));
      if (!['kick', 'xp', 'dois'].includes(l.t)) anterior = l;
    }
  }
  for (const d of Object.values(r.statDeltas)) for (const k of ['att', 'cmp', 'int', 'car', 'rec', 'tackles', 'sacks', 'ff', 'intDef', 'fgT', 'fgM'] as const)
    t.ok(((d as Record<string, number>)[k] ?? 0) >= 0, 'estatística nunca negativa', () => onde(k));
  const mapa = mapaDeLances(r.live), jd = (id: string, papel: string) => soma((mapa.get(id) ?? []).filter(j => j.papel === papel).map(j => j.jd));
  for (const l of r.rich.lines) for (const [papel, v] of [['passe', l.py], ['corrida', l.ry], ['recepcao', l.recYds]] as const)
    t.ok(jd(l.id, papel) === (v ?? 0), `mapa de lances bate com o box (${papel})`, () => onde(`${l.nome} ${l.pos}: mapa ${jd(l.id, papel)}, box ${v ?? 0}`));
  for (const x of momentosDaRodada([r], '')) t.ok(x.texto && (/^TOUCHDOWN/.test(x.texto) || (x.lance.fim ?? x.lance.ate) < 100 || x.lance.t === 'fg'), 'momento da rodada que chega à end zone é narrado como touchdown', () => onde(x.texto));
  const box = destaquesDoBox(r.live), fd = box[box.length - 1], n = (f: (d: typeof box[0]) => boolean) => box.filter(f).length;
  t.ok(!box.length ? r.placarCasa + r.placarFora === 0 : fd.placar[0] === r.placarCasa && fd.placar[1] === r.placarFora, 'pontos do box fecham com o placar', () => onde(JSON.stringify(fd)));
  for (const l of r.rich.lines) t.ok(n(d => d.tipo === 'Touchdown' && d.qb === l.id) === (l.ptd ?? 0) && n(d => d.tipo === 'Touchdown' && d.q === l.id && !d.qb) === (l.rtd ?? 0) + (l.defTD ?? 0), 'touchdowns para rever batem com o box', () => onde(`${l.nome} ${l.ptd ?? 0} passe, ${l.rtd ?? 0} corrida`));
  t.ok(trechosDaPartida(r.live).every(x => x.texto && Number.isFinite(x.delta)), 'todo momento tem texto e chance de vitória', () => onde());
  // interceptação: o outro time começa onde o retorno acabou, ou na linha de 20 se a bola foi pega na end zone
  r.live.forEach((e, i) => { const l = e.lances?.[e.lances.length - 1]; if (e.kind !== 'turnover' || l?.volta === undefined) return;
    const gol = l.volta === 0, seg = r.live.slice(i + 1);
    t.ok((l.t === 'fumble' ? l.pego === l.ate : l.pego! > l.de) && (l.pego! >= 100 ? l.volta === 80 : l.volta! >= 0 && l.volta! <= l.pego!) && e.ball === Math.min(99, 100 - l.volta!), 'a posse começa onde o retorno acabou', () => onde(JSON.stringify([l, e.ball])));
    const j = r.live.findIndex((x, k) => k > i && (x.ballBefore != null || x.kind === 'quarter' || x.kind === 'end' || /PRORROGAÇÃO/.test(x.texto))), x = r.live[j];
    if (gol) { const fim = seg.findIndex(x => x.kind === 'score'), k = seg.slice(fim + 1).find(x => x.ballBefore != null || x.kind === 'quarter' || x.kind === 'end'), ant = r.live.slice(0, i).filter(x => x.kind === 'score').pop(), dono = e.offenseSide === 'casa' ? 'placarFora' : 'placarCasa';
      t.ok(/^TOUCHDOWN/.test(seg[0].texto) && [6, 7, 8].includes(seg[fim][dono]! - (ant?.[dono] ?? 0)), 'touchdown da defesa vale para a defesa', () => onde(seg.slice(0, 4).map(x => x.texto).join(' / ')));
      t.ok(!k || k.ballBefore == null || k.offenseSide === e.offenseSide || /ONSIDE/.test(seg.map(x => x.texto).join()), 'quem sofreu o touchdown da defesa recebe o kickoff', () => onde(k?.texto));
      if (l.t === 'int') liga.pick6++; else liga.fum6++; }
    if (l.t === 'fumble') { liga.fum++; return; }
    liga.ints++; liga.vira += l.volta! - l.de; if (l.pego! >= 100) liga.tb++;
    if (x?.ballBefore != null && x.offenseSide !== e.offenseSide) { liga.segue++; t.ok(x.ballBefore === e.ball, 'a campanha seguinte sai do ponto da interceptação', () => onde(`${e.ball} → ${x.ballBefore}: ${x.texto}`)); } });
  // turnover é interceptação ou fumble perdido; falhar na 4ª descida só troca a posse
  for (const [id, rival, tb, lado] of [[r.casaId, r.foraId, r.rich.casa, 'casa'], [r.foraId, r.casaId, r.rich.fora, 'fora']] as const) {
    const de = (x: string, k: 'int' | 'fumbleRec') => soma(r.rich.lines.filter(l => l.teamId === x).map(l => l[k] ?? 0)), vivo = r.live.filter(e => e.kind === 'turnover' && !e.naDescida && e.posse !== lado).length;
    t.ok(tb.tos === de(id, 'int') + de(rival, 'fumbleRec') && vivo === tb.tos, 'turnovers são interceptações e fumbles perdidos', () => onde(`${id}: ${tb.tos}, INT ${de(id, 'int')}, fumbles ${de(rival, 'fumbleRec')}, ao vivo ${vivo}`)); }
  for (const l of r.lesoes) t.ok(s.players.find(p => p.id === l.playerId)?.teamId === l.teamId, 'lesão no time certo', () => onde(l.nome));
}

// ---- 1) liga inteira no automático
const liga = { tdc: 0, tdqb: 0, tdp: 0, int: 0, pts: 0, tos: 0, ot: 0, emp: 0, les: 0, passe: 0, alvos: 0, corrida: 0, casa: 0, n: 0, ints: 0, vira: 0, tb: 0, segue: 0, pick6: 0, fum6: 0, fum: 0 };
const alvos: Record<string, [number, number]> = { WR: [0, 0], TE: [0, 0], RB: [0, 0] };   // recepções e jardas por posição
for (let i = 0; i < JOGOS; i++) {
  const a = s.teams[i % 32].id, b = s.teams[(i * 7 + 3) % 32].id; if (a === b) continue;
  limpa(); const po = i % 8 === 0, sm = seed * 100003 + i * 31;
  const r = new NFLMatchEngine(sideOf(s, a), sideOf(s, b), new Rng(sm), { postseason: po }).simulate('x', 'Teste');
  confere(r, sm, po); liga.n++; liga.pts += r.placarCasa + r.placarFora; liga.tos += r.rich.casa.tos + r.rich.fora.tos; liga.les += r.lesoes.length;
  for (const l of r.rich.lines) { const x = alvos[l.pos]; if (x) { x[0] += l.rec ?? 0; x[1] += l.recYds ?? 0; } }
  for (const l of r.rich.lines) { liga.tdc += l.rtd ?? 0; liga.tdp += l.ptd ?? 0; if (s.players.find(p => p.id === l.id)?.pos === 'QB') liga.tdqb += l.rtd ?? 0; }
  liga.int += soma(r.rich.lines.map(l => l.int ?? 0)); liga.alvos += r.rich.lines.filter(l => l.rec).length; liga.passe += r.rich.casa.passYds + r.rich.fora.passYds; liga.corrida += r.rich.casa.rushYds + r.rich.fora.rushYds;
  if (r.box.quartos.casa.length > 4) { liga.ot++; const seg = r.rich.casa.possSecs + r.rich.fora.possSecs;
    t.ok(po ? r.placarCasa !== r.placarFora : seg <= 4202, po ? 'playoff sempre tem vencedor' : 'a prorrogação da temporada regular acaba em 10 minutos', () => `semente ${sm}: ${seg} s`);
    limpa(); const am = new NFLMatchEngine(sideOf(s, a), sideOf(s, b), new Rng(sm), { semProrrogacao: true }).simulate('x', 'Teste'); if (!po) t.ok(am.placarCasa === am.placarFora && am.box.quartos.casa.length === 4, 'amistoso empatado não tem prorrogação', () => `semente ${sm}`); } if (r.placarCasa === r.placarFora) liga.emp++; if (r.placarCasa > r.placarFora) liga.casa++;
}
const m = (x: number) => x / liga.n;
t.faixa(m(liga.pts), 37, 48, 'pontos por jogo');
t.faixa(m(liga.tos), 2, 4, 'turnovers por jogo');
t.faixa(m(liga.int) / 2, 0.62, 0.9, 'interceptações por time');
t.faixa(m(liga.tdc) / 2, 0.8, 1.25, 'touchdowns corridos por time');
t.faixa(m(liga.tdp) / 2, 1.25, 1.75, 'touchdowns de passe por time');
const fundo = (p: string) => alvos[p][1] / alvos[p][0];
t.faixa(fundo('WR'), 11, 13.5, 'jardas por recepção dos WRs (NFL: 12,6)'); t.faixa(fundo('TE'), 9, 11.5, 'jardas por recepção dos TEs (NFL: 10,3)'); t.faixa(fundo('RB'), 6, 8.5, 'jardas por recepção dos RBs (NFL: 7,4)');
t.faixa(liga.tdqb / liga.tdc * 100, 12, 34, '% dos touchdowns corridos que são do QB');
t.faixa(m(liga.ot) * 100, 2.5, 11, '% de jogos na prorrogação');
t.faixa(m(liga.emp) * 100, 0, 1.6, '% de empates');
t.faixa(m(liga.les), 0.4, 1.5, 'lesões por jogo');
t.faixa(m(liga.passe) / 2, 185, 245, 'jardas aéreas por time');
t.faixa(m(liga.alvos) / 2, 5.5, 9, 'jogadores com recepção por time');
t.faixa(m(liga.corrida) / 2, 105, 135, 'jardas terrestres por time');
t.faixa(m(liga.casa) * 100, 48, 62, '% de vitórias do mandante');
console.log('médias:', JSON.stringify(Object.fromEntries(Object.entries(liga).map(([k, v]) => [k, k === 'n' ? v : +m(v).toFixed(2)]))));

// ---- 2) você no comando, em cada modo: decisões válidas ao acaso e replay idêntico
const rng = new Rng(seed), eu = s.userTeam, rivais = s.teams.filter(x => x.id !== eu).map(x => x.id);
for (const [modo, mudos, n, max] of [['assistir', [], 25, 0], ['criticos', MUDOS_PADRAO.criticos, 80, 5], ['criticos', [], 40, 14], ['completo', [], 5, 400]] as [ModoPartida, Pergunta[], number, number][]) {
  let paradas = 0;
  for (let i = 0; i < n; i++) {
    const dec: PlayCall[] = [], sm = seed * 7919 + i * 37, opp = rivais[i % 31];
    const joga = () => { limpa(); return new NFLMatchEngine(sideOf(s, i % 2 ? eu : opp), sideOf(s, i % 2 ? opp : eu), new Rng(sm), { control: { teamId: eu, decisions: dec, modo, mudos, fillAuto: modo === 'assistir' } }).simulate('x', 'Teste'); };
    let r: GameResult | null = null;
    for (let k = 0; k < 500 && !r; k++) {
      try { r = joga(); } catch (e) {
        if (!(e instanceof NeedDecision)) throw e;
        t.ok(e.point.options.length > 1, 'toda pergunta tem opções', () => e.point.tipo);
        dec.push(rng.pick(e.point.options)); paradas++;
      }
    }
    t.ok(r, `partida no modo ${modo} chega ao fim`, () => `semente ${sm}`); if (!r) continue;
    confere(r, sm, false);
    t.ok(JSON.stringify(joga()) === JSON.stringify(r), 'mesma semente e decisões, mesma partida', () => `modo ${modo}, semente ${sm}`);
  }
  t.faixa(paradas / n, 0, max, `paradas por jogo no modo ${modo}${mudos.length ? ' padrão' : ''}`);
}
t.fim(`npm run test:partida -- --seed ${seed}`);
