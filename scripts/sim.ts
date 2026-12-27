import { writeFileSync } from 'fs';
/**
 * Suíte de simulação: joga N temporadas completas (temporada + offseason + draft)
 * e checa invariantes do mundo. Uso:
 *   npm run sim                       # seeds 1-3, KC, 6 temporadas
 *   npm run sim -- --seeds 4,5 --team buf --seasons 10 --verbose
 * Sai com código 1 se encontrar qualquer problema.
 */
import { newGame, buildWorldFor } from '../src/game/generate';
import * as S from '../src/game/season';
import * as O from '../src/game/offseason';
import * as L from '../src/game/livedraft';
import { normalizeSave } from '../src/state/store';
import type { GameState, Player } from '../src/game/types';
import { semear } from '../tests/base';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const seeds = arg('seeds', '1,2,3').split(',').map(Number);
const team = arg('team', 'kc');
const N = +arg('seasons', '6');
const verbose = process.argv.includes('--verbose');
let totalIssues = 0;

function rodar(seed: number) {
  semear(seed);   // toda falha se repete com a mesma semente
  let relogio = 1.8e12; Date.now = () => ++relogio;   // os ids usam o relógio
  const issues: string[] = [];
  const bad = (m: string) => { if (!issues.includes(m)) issues.push(m); };

  function check(g: GameState, tag: string) {
    const ids = new Map<string, number>();
    for (const p of [...g.players, ...g.faPool, ...g.draftClass]) ids.set(p.id, (ids.get(p.id) ?? 0) + 1);
    const dup = [...ids].filter(([, n]) => n > 1);
    if (dup.length) bad(`${tag}: ${dup.length} ids duplicados (ex ${dup[0][0]})`);
    const nums = (p: Player) => [p.ovr, p.pot, p.salario, p.contrato, p.idade, p.moral];
    const nan = [...g.players, ...g.faPool].filter(p => nums(p).some(v => !Number.isFinite(v)));
    if (nan.length) bad(`${tag}: ${nan.length} jogadores com NaN (ex ${nan[0].nome})`);
    const orf = g.players.filter(p => !p.teamId || !g.teams.some(t => t.id === p.teamId));
    if (orf.length) bad(`${tag}: ${orf.length} jogadores em players sem time válido`);
    const inFaWithTeam = g.faPool.filter(p => p.teamId);
    if (inFaWithTeam.length) bad(`${tag}: ${inFaWithTeam.length} FAs com teamId`);
    for (const t of g.teams) {
      const ros = g.players.filter(p => p.teamId === t.id);
      const ativos = ros.filter(p => p.status !== 'PS').length;
      if (g.settings.fase !== 'OFF' && (ativos > 53 || ativos < 45)) bad(`${tag}: ${t.sigla} com ${ativos} ativos`);
      const capU = S.capUsed(g, t.id);
      if (g.settings.fase !== 'OFF' && capU > g.settings.cap + 0.5) bad(`${tag}: ${t.sigla} acima do cap (${capU.toFixed(1)} / ${g.settings.cap.toFixed(1)})`);
      for (const f of ['Técnico Principal', 'Coordenador Ofensivo', 'Coordenador Defensivo'] as const) {
        const n = g.staff.filter(x => x.teamId === t.id && x.funcao === f).length;
        if (n !== 1) bad(`${tag}: ${t.sigla} com ${n} ${f}`);
      }
      if (g.settings.fase !== 'OFF') for (const pos of ['QB', 'K', 'P', 'OL'] as const)
        if (!ros.some(p => p.pos === pos)) bad(`${tag}: ${t.sigla} sem ${pos}`);
      if (t.deadCap != null && !Number.isFinite(t.deadCap)) bad(`${tag}: ${t.sigla} deadCap NaN`);
      if (!Number.isFinite(t.dinheiro)) bad(`${tag}: ${t.sigla} dinheiro NaN`);
    }
    const neg = g.players.filter(p => p.contrato <= 0);
    if (neg.length && g.settings.fase !== 'OFF') bad(`${tag}: ${neg.length} jogadores com contrato <= 0 em elenco`);
    const sal0 = g.players.filter(p => p.salario <= 0);
    if (sal0.length) bad(`${tag}: ${sal0.length} com salário <= 0`);
    const old = g.players.filter(p => p.idade >= (p.pos === 'K' || p.pos === 'P' ? 47 : 43));
    if (old.length) bad(`${tag}: ${old.length} jogadores com 43+ anos (ex ${old[0].nome} ${old[0].idade})`);
    const evLong = g.players.filter(p => (p.eventos?.length ?? 0) > 40);
    if (evLong.length) bad(`${tag}: eventos acima do limite`);
    for (const t of g.teams) if (t.rollover != null && (!Number.isFinite(t.rollover) || t.rollover < 0 || t.rollover > g.settings.cap * 0.121)) bad(`${tag}: ${t.sigla} rollover inválido (${t.rollover})`);
    if (g.settings.fase === 'REG') {
      const jx = [...g.players, ...g.faPool].filter(p => p.stats.jogos > g.settings.semana);
      if (jx.length) bad(`${tag}: ${jx.length} com mais jogos que semanas (ex ${jx[0].nome} ${jx[0].stats.jogos})`);
    }
    const vy = g.players.filter(p => (p.contract?.voidYears ?? 0) > 3);
    if (vy.length) bad(`${tag}: ${vy.length} contratos com mais de 3 void years`);
  }

  const stats: string[] = [];
  function snapshot(g: GameState, tag: string) {
    const ovr = g.players.map(p => p.ovr);
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const tit = g.players.filter(p => p.status === 'TIT').map(p => p.ovr);
    const elite = g.players.filter(p => p.ovr >= 90).length;
    const kb = Math.round(JSON.stringify(g).length / 1024);
    const u = S.teamById(g, g.userTeam);
    const capLivre = g.teams.map(t => g.settings.cap - S.capUsed(g, t.id));
    stats.push(`${tag} | OVR méd ${avg(ovr).toFixed(1)} tit ${avg(tit).toFixed(1)} 90+ ${elite} | idade ${avg(g.players.map(p => p.idade)).toFixed(1)} | FA ${g.faPool.length} | msgs ${g.messages.length} news ${g.news.length} trades ${g.tradeLog.length} | cap livre min ${Math.min(...capLivre).toFixed(1)} méd ${avg(capLivre).toFixed(1)} | user ${u.sigla} $${u.dinheiro?.toFixed?.(0)} | save ${kb}KB`);
  }

  let g = newGame(team, seed); S.enforceAllCompliance(g);
  check(g, 'início');
  snapshot(g, 'início');
  const recs: string[] = [];
  const capSem1: string[] = [];
  const holdoutsSem1: number[] = [];
  const holdinsSem1: number[] = [];
  const tagsIA: number[] = [];
  const notasFA: Record<string, number> = {};
  for (let season = 0; season < N; season++) {
    const ano = g.settings.temporada;
    let guard = 0;
    while (g.settings.fase !== 'OFF' && guard++ < 60) {
      try { g = S.advance(g).state; } catch (e) { bad(`advance ${ano} ${g.settings.fase} s${g.settings.semana}: ${(e as Error).message}`); break; }
      // lesões longas existem sem lotar o departamento médico
      if (g.settings.fase === 'REG' && g.settings.semana === 17) {
        const fora = g.players.filter(p => p.teamId && p.lesao > 0), longas = fora.filter(p => (p.lesaoTotal ?? 0) >= 8).length;
        if (longas < 8 || longas > 90 || fora.length > 190) bad(`${ano} sem17: ${fora.length} lesionados, ${longas} longos`);
      }
      if (g.settings.fase === 'REG' && g.settings.semana === 9) {
        check(g, `${ano} sem9`);
        const ainda = g.players.filter(p => p.teamId && (p.holdout || p.holdin));
        if (ainda.length) bad(`${ano}: ${ainda.length} holdout(s) ainda ativos depois da semana 8: ${ainda.map(p => p.nome).join(', ')}`);
      }
      if (g.settings.fase === 'REG' && g.settings.semana === 1) { const h = g.players.filter(p => p.teamId && p.holdout); holdoutsSem1.push(h.length); holdinsSem1.push(g.players.filter(p => p.teamId && p.holdin).length); if (verbose) recs.push(`  holdouts sem1: ${h.map(p => `${p.nome}${p.teamId === g.userTeam ? '*' : ''}${(p.tagAnos ?? []).includes(g.settings.temporada - 1) ? '(tag)' : ''} ${S.fmtM(g.settings.cap - S.capUsed(g, p.teamId!))}`).join(', ')}`); }
      if (g.settings.fase === 'REG' && g.settings.semana === 1) {
        const livres = g.teams.filter(t => t.id !== g.userTeam).map(t => g.settings.cap - S.capUsed(g, t.id)).sort((a, b) => a - b);
        capSem1.push(`${ano}: cap ${g.settings.cap.toFixed(0)} livre mediana ${livres[15].toFixed(1)} méd ${(livres.reduce((a, b) => a + b, 0) / livres.length).toFixed(1)} máx ${livres[livres.length - 1].toFixed(1)}`);
      }
    }
    // passe: na NFL, de 6 a 13 QBs passam de 4.000 jardas por ano e uns 15 jogam 16 partidas ou mais
    const qb4k = g.players.filter(p => p.stats.py >= 4000).length, qb16 = g.players.filter(p => p.pos === 'QB' && p.stats.att >= 250 && p.stats.jogos >= 16).length;
    const rb1k = g.players.filter(p => p.stats.ry >= 1000).length;   // na NFL, de 7 a 17
    const lb2 = g.players.filter(p => p.pos === 'LB' && p.stats.sacks >= 10 && p.stats.tackles >= 110);   // na NFL, nenhum de 2021 a 2025
    if (lb2.length > 2) bad(`${ano}: ${lb2.length} LBs com 10+ sacks e 110+ tackles (${lb2.map(p => p.nome).join(', ')})`);
    const cem = g.players.filter(p => p.stats.tackles >= 100).length;   // NFL 2021 a 2025: 31 a 50
    if (cem > 85) bad(`${ano}: ${cem} jogadores com 100+ tackles`);
    if (rb1k > 24) bad(`${ano}: ${rb1k} jogadores com 1.000+ jardas corridas`);
    if (qb4k > 16) bad(`${ano}: ${qb4k} QBs com 4.000+ jardas`);
    const negocios = g.tradeLog.filter(x => x.aceita && x.temporada === g.settings.temporada && x.fase === 'REG').length;
    if (negocios < 3 || negocios > 35) bad(`${ano}: ${negocios} trocas entre times na temporada`);
    if (qb16 < 5 || qb16 > 25) bad(`${ano}: ${qb16} QBs com 16+ jogos`);
    // nenhum RB carrega o ataque sozinho: recordes reais são 416 corridas e 2.105 jardas
    for (const p of g.players) if (p.pos === 'RB' && (p.stats.car > 500 || p.stats.ry > 2500)) bad(`${ano}: ${p.nome} com ${p.stats.car} corridas e ${p.stats.ry} jardas`);
    if (g.coachFired) { recs.push(`${ano}: usuário demitido`); }
    const me = S.standings(g).find(r => r.teamId === g.userTeam)!;
    recs.push(`${ano}: ${me.v}-${me.d} | trades IA ${g.tradeLog.filter(t => t.temporada === ano && t.a !== g.userTeam && t.b !== g.userTeam).length} | msgs não-arquivadas ${g.messages.filter(m => !m.isArchived).length}`);
    check(g, `${ano} fim`);
    tagsIA.push(g.tagsIA?.temporada === ano ? g.tagsIA.lista.length : 0);
    // offseason como um usuário diligente
    try {
      const pend = S.pendentesDoUsuario(g);
      const rfa = pend.filter(p => p.rfa).sort((a, b) => b.ovr - a.ovr)[0];
      if (rfa) { const r = O.tenderRfa(g, rfa.id, rfa.ovr >= 72 ? 2 : 0); recs.push(`  tender ${rfa.nome} ${rfa.ovr}: ${r.msg}`); }
      O.renewAllPending(g, 68);
      for (const p of O.opcao5Elegiveis(g)) recs.push(`  opção 5º ano ${p.nome} ${p.ovr}: ${O.exerceOpcao5(g, p.id).msg}`);
      recs.push(`  ${S.advanceOffPhase(g).msg}`);
      for (const sh of [...(g.offerSheets ?? [])]) recs.push(`  offer sheet: ${O.resolveOfferSheet(g, sh.playerId, false).msg}`);
      const top = [...g.faPool].sort((a, b) => b.ovr - a.ovr).slice(0, 3);
      for (const p of top) S.signFAWithOffer(g, p, { years: 2, base: Math.max(1, S.marketValue(p, g.settings.inflacao) * 1.1), bonus: 0, structure: 'BALANCED' });
      recs.push(`  ${S.advanceOffPhase(g).msg}`);
      if (verbose) recs.push(`  holdouts pós-FA: ${g.players.filter(p => p.teamId && p.holdout).length}`);
      for (const x of g.faAssinaturas?.temporada === ano ? g.faAssinaturas.lista : []) { const n = S.notaContratoFA(x); notasFA[n] = (notasFA[n] ?? 0) + 1; }
      const comp = g.draftState?.comp ?? {};
      const nComp = Object.values(comp).reduce((a, l) => a + l.length, 0);
      recs.push(`  compensatórias ${nComp} (user ${Object.values(comp).flat().filter(t => t === g.userTeam).length}) | classe ${g.draftClass.length}`);
      let guardD = 0;
      while (!g.draftState!.done && guardD++ < 400) {
        S.autoDraftUntilUser(g);
        if (L.onClock(g) === g.userTeam) { const best = [...g.draftClass].sort((a, b) => L.draftValue(b) - L.draftValue(a))[0]; if (best) S.userDraftPick(g, best.id, true); else break; }
      }
      const log = g.draftState!.log ?? [];
      const r1 = log.filter(l => l.round === 1);
      const pos: Record<string, number> = {}; for (const l of r1) pos[l.pos] = (pos[l.pos] ?? 0) + 1;
      recs.push(`  draft ${log.length} picks; R1: ${Object.entries(pos).sort((a, b) => b[1] - a[1]).map(x => x.join(' ')).join(', ')}; 1º K/P #${log.findIndex(l => l.pos === 'K' || l.pos === 'P') + 1}`);
      recs.push(`  ${S.advanceOffPhase(g).msg}`);
      check(g, `${ano} pós-draft`);
      if (!S.validateRoster(g).ok) S.autoFixRoster(g);
      const rules = S.validateRosterDetailed(g).filter(r => !r.ok);
      if (rules.length) bad(`${ano}: roster inválido após autoFix: ${rules.map(r => r.detalhe).join('; ')}`);
      g = S.newSeason(g, buildWorldFor);
      // save/load roundtrip
      g = normalizeSave(JSON.parse(JSON.stringify(g)))!;
    } catch (e) { bad(`offseason ${ano}: ${(e as Error).stack?.split('\n').slice(0, 3).join(' | ')}`); break; }
    if (verbose) recs.push(`  holdouts nova temporada: ${g.players.filter(p => p.teamId && p.holdout).length}`);
    check(g, `${g.settings.temporada} nova`);
    snapshot(g, `${g.settings.temporada}`);
  }
  // timeline sample
  const vet = g.players.filter(p => (p.eventos?.length ?? 0) >= 3).sort((a, b) => (b.eventos!.length) - (a.eventos!.length))[0];
  console.log(`\n== seed ${seed} · ${team} · ${N} temporadas ==`);
  if (verbose) console.log(recs.join('\n'));
  if (verbose) console.log(stats.join('\n'));
  if (verbose && vet) console.log('timeline', vet.nome, JSON.stringify(vet.eventos!.slice(0, 8)));
  console.log('ISSUES', issues.length ? '\n- ' + issues.join('\n- ') : 'nenhum');
  const e90 = g.players.filter(p => p.ovr >= 90);
  console.log('90+:', e90.length, 'draftados no jogo', e90.filter(p => p.draft).length, 'idade méd', (e90.reduce((a, p) => a + p.idade, 0) / e90.length).toFixed(1),
    'pos', Object.entries(e90.reduce((m: any, p) => (m[p.pos] = (m[p.pos] ?? 0) + 1, m), {})).map(x => x.join(':')).join(' '),
    'pot>=90 na classe nova', g.draftClass.filter(p => p.pot >= 90).length, 'ovr>=80 na classe', g.draftClass.filter(p => p.ovr >= 80).length);
  // assinou e foi dispensado pelo mesmo time no mesmo ano (fora o usuário)
  let churn = 0; const ex: string[] = [];
  for (const p of [...g.players, ...g.faPool]) {
    const ev = p.eventos ?? [];
    for (let i = 0; i < ev.length; i++) {
      const m = ev[i].txt.match(/^Assina com (\w+)/); if (!m || m[1] === S.teamById(g, g.userTeam).sigla) continue;
      if (ev.slice(i + 1).some(e => e.ano === ev[i].ano && e.txt.startsWith(`Dispensado por ${m[1]}`))) { churn++; if (ex.length < 3) ex.push(`${p.nome} ${m[1]} ${ev[i].ano} [${ev.filter(e => e.ano === ev[i].ano).map(e => e.txt).join(" | ")}]`); }
    }
  }
  console.log('IA assina e corta no mesmo ano:', churn, ex.join('; '));
  console.log('Contratos com cláusula de corte (IA):', g.players.filter(p => p.teamId !== g.userTeam && p.contract?.saidaApos != null).length, '| multas do usuário:', g.players.filter(p => p.teamId === g.userTeam).reduce((a, p) => a + (p.multas ?? 0), 0).toFixed(1));
  for (const pr of g.premios ?? []) console.log(`Prêmios ${pr.temporada}${pr.anunciado ? '' : ' (não anunciados)'}:`, pr.premios.map(x => `${x.id.toUpperCase()} ${x.vencedor ? `${x.vencedor.nome} ${x.vencedor.pos} [${x.vencedor.linha}]` : x.tecnico ? `${x.tecnico.nome} ${x.tecnico.teamId} ${x.tecnico.linha}` : '—'}`).join(' | '), '| líderes', pr.lideres.map(l => `${l.id} ${l.valor}`).join(' '), '| all-pro', pr.allPro.length);
  if (arg('dump', '')) writeFileSync(arg('dump', ''), JSON.stringify({ format: 'tagm-save', version: 1, game: g }));
  console.log('Patches:', g.players.reduce((a, p) => a + (p.patches?.length ?? 0), 0), '| marcos:', g.players.reduce((a, p) => a + (p.patches?.filter(x => x.id.startsWith('marco_')).length ?? 0), 0), '| galeria:', g.galeria?.length ?? 0, '| técnico do ano (você):', g.tecnicoDoAno?.join(',') || '—');
  console.log('Despejos de contrato (IA):', g.tradeLog.filter(t => t.bGives === 'espaço no cap').length, '|', g.tradeLog.filter(t => t.bGives === 'espaço no cap').slice(0, 2).map(t => t.aGives).join(' · '));
  console.log('Holdouts na semana 1:', holdoutsSem1.join(' / '), '| hold-ins:', holdinsSem1.join(' / '), '| impasses encerrados:', g.players.reduce((a, p) => a + (p.impasses?.length ?? 0), 0), '| tags da IA:', tagsIA.join(' / '), '| notas FA:', ['A', 'B', 'C', 'D', 'F'].map(k => `${k} ${notasFA[k] ?? 0}`).join(' '));
  if (churn) { console.log('✗ IA cortou jogadores que tinha acabado de contratar'); totalIssues += 1; }
  { const cs = g.staff.filter(x => x.teamId && x.funcao.startsWith('Coordenador')); const d = [1, 2, 3, 4, 5].map(n => cs.filter(x => x.nivel === n).length); console.log('Coordenadores por nível ★1-5:', d.join(' / ')); }
  if (verbose) console.log(capSem1.join('\n'));
  totalIssues += issues.length;
  }

  for (const s of seeds) rodar(s);
  console.log(totalIssues ? `\n✗ ${totalIssues} problema(s)` : '\n✓ sem problemas');
  process.exit(totalIssues ? 1 : 0);
