/**
 * Leilão da free agency: na abertura do mercado (fase 2 da offseason), os melhores free agents
 * recebem propostas de vários times e decidem em até 3 dias. Quem está atrás pode melhorar a oferta.
 */
import { anotarNegociacao } from './negociacoes';
import { pesosEscolha, procuraIA } from './personalidade';
import { valorPercebido } from './incentivos';
import type { ContractOffer, GameState, IncentivoTipo, Player } from './types';
import { Rng, clamp } from './rng';
import { chanceDeSubir, irritarGM, nivelRival } from './rivalidade';
import { rivalPrepara } from './dificuldade';
import { makeContract, calcExpectations, custoSaida } from './contracts';
import { assina, capUsed, efetivarFA, fmtM, marketValue, playersOf, pushNews, teamById, teamStrength } from './season';

export const FA_LEILAO_OVR = 74;
export const FA_DIAS = 3;

export interface PropostaRival { teamId: string; base: number; years: number; inc?: { tipo: IncentivoTipo; valor: number } }
export interface PropostaLeilao { playerId: string; offer: ContractOffer; hap: number; rivais: PropostaRival[]; decideDia: number; /** até quanto por ano a comissão cobre sozinha */ max?: number; hist?: { dia: number; teamId: string; base: number; anos: number }[] }
export interface LeilaoFA { temporada: number; dia: number; propostas: PropostaLeilao[] }

/** Ruído fixo por jogador e time (a decisão não muda a cada clique). */
function ruido(id: string, teamId: string): number {
  let h = 2166136261;
  for (const c of id + teamId) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000 * 0.05;
}

/** Quanto o jogador gosta de uma proposta: dinheiro pesa 60%, anos 20%, time competitivo e reputação 20%. */
export function notaProposta(s: GameState, f: Player, teamId: string, aav: number, years: number): number {
  const mv = Math.max(0.1, marketValue(f, s.settings.inflacao));
  const expAnos = Math.max(1, calcExpectations(f, s.settings.inflacao).anos);
  const sal = clamp(aav / mv, 0.4, 1.4);
  const dur = clamp(years / expAnos, 0.4, 1.3);
  const comp = 0.5 + teamStrength(s, teamId) / 200 + (teamById(s, teamId).reputacao - 50) / 200;
  const w = pesosEscolha(f);
  return sal * w.sal + dur * w.dur + comp * w.comp + ruido(f.id, teamId);
}

const aavDe = (o: ContractOffer) => o.base + o.bonus / Math.max(1, o.years);

export function leilaoAtual(s: GameState): LeilaoFA | null {
  return s.faLeilao && s.faLeilao.temporada === s.settings.temporada && s.settings.fase === 'OFF' && s.offPhase === 2 ? s.faLeilao : null;
}

function gerarRivais(s: GameState, f: Player, rng: Rng): PropostaRival[] {
  const mv = marketValue(f, s.settings.inflacao);
  const anos = calcExpectations(f, s.settings.inflacao).anos;
  const quer = procuraIA(f);
  const n = Math.max(1, (f.ovr >= 85 ? 3 : f.ovr >= 80 ? 2 : 1) + Math.sign(quer));   // líderes atraem mais um time, explosivos afastam um
  return s.teams
    .filter(t => t.id !== s.userTeam && s.settings.cap - capUsed(s, t.id) > mv * 1.1)
    .map(t => {
      const qtd = playersOf(s, t.id).filter(p => p.pos === f.pos && p.status !== 'PS' && p.status !== 'IR').length;
      return { t, k: (qtd <= 1 ? 3 : qtd <= 2 ? 2 : 0) + nivelRival(s, t.id) * 0.8 + rng.f(0, 2) };
    })
    .sort((a, b) => b.k - a.k)
    .slice(0, n + (rng.chance(0.4) ? 1 : 0) + (rivalPrepara(s) ? 1 : 0))
    .map(({ t }) => {
      const base = Math.round(mv * rng.f(0.9, 1.12) * (1 + quer / 100) * 10) / 10;
      // ~40% dos rivais colocam um incentivo por desempenho na mesa
      const inc = rng.chance(0.4) ? { tipo: (f.ovr >= 85 ? 'probowl' : f.pos === 'P' || f.pos === 'OL' ? 'jogos' : 'meta') as IncentivoTipo, valor: Math.round(base * rng.f(0.1, 0.25) * 2) / 2 } : undefined;
      return { teamId: t.id, base, years: clamp(anos + (rng.chance(0.3) ? 1 : 0), 1, 5), inc };
    });
}

/** Registra (ou melhora) a sua proposta por uma estrela do mercado. */
export function registrarProposta(s: GameState, p: Player, offer: ContractOffer, hap: number): { ok: boolean; msg: string } {
  if (!s.faLeilao || s.faLeilao.temporada !== s.settings.temporada) s.faLeilao = { temporada: s.settings.temporada, dia: 1, propostas: [] };
  const L = s.faLeilao;
  const atual = L.propostas.find(x => x.playerId === p.id);
  const rng = new Rng(s.settings.temporada * 977 + p.id.length * 13 + L.dia);
  if (atual) { atual.offer = offer; atual.hap = hap; if (atual.max != null && offer.base > atual.max) atual.max = undefined; }
  else {
    const rivais = gerarRivais(s, p, rng);
    L.propostas.push({ playerId: p.id, offer, hap, rivais, decideDia: Math.min(FA_DIAS, L.dia + (p.ovr >= 82 ? 2 : 1)), hist: rivais.map(r => ({ dia: L.dia, teamId: r.teamId, base: r.base, anos: r.years })) });
  }
  const prop = L.propostas.find(x => x.playerId === p.id)!;
  (prop.hist ??= []).push({ dia: L.dia, teamId: s.userTeam, base: offer.base, anos: offer.years });
  const st = situacao(s, prop);
  return { ok: true, msg: `Proposta enviada a ${p.nome}. ${prop.rivais.length} outro(s) time(s) na disputa · ${st.lidera ? 'você lidera' : `você está atrás do ${teamById(s, st.melhorRival!.teamId).sigla}`}. Decide no dia ${prop.decideDia}.` };
}

export function situacao(s: GameState, prop: PropostaLeilao) {
  const f = s.faPool.find(x => x.id === prop.playerId);
  const minha = f ? notaProposta(s, f, s.userTeam, aavDe(prop.offer) + valorPercebido(f, prop.offer.incentivo) - custoSaida(prop.offer), prop.offer.years) : 0;
  let melhorRival: PropostaRival | null = null; let notaRival = -1;
  for (const r of prop.rivais) {
    const n = f ? notaProposta(s, f, r.teamId, r.base + valorPercebido(f, r.inc), r.years) : 0;
    if (n > notaRival) { notaRival = n; melhorRival = r; }
  }
  return { minha, notaRival, melhorRival, lidera: minha >= notaRival };
}

export interface LadoDisputa { teamId: string; eu: boolean; base: number; years: number; inc?: { tipo: IncentivoTipo; valor: number }; nota: number }
const arred = (v: number) => Math.ceil(v * 10 - 1e-6) / 10;
/** Menor salário por ano que passa da nota pedida, ou null se dinheiro sozinho não resolve. */
function salarioPara(nota: (base: number) => number, de: number, alvo: number): number | null {
  const passo = Math.max(0.1, de * 0.01);
  for (let b = de; b <= de * 2 + 1; b += passo) if (nota(arred(b)) >= alvo) return arred(b);
  return null;
}
/** Tudo que a tela do leilão mostra: quem está na disputa, em ordem, e o que falta (ou sobra) para vencer. */
export function disputa(s: GameState, prop: PropostaLeilao): { lados: LadoDisputa[]; lidera: boolean; /** sua próxima oferta para assumir a ponta */ cobrir: { base: number; years: number } | null; /** quanto o segundo teria que pagar para passar você */ segundoPrecisa: { teamId: string; base: number } | null } {
  const f = s.faPool.find(x => x.id === prop.playerId), st = situacao(s, prop);
  if (!f) return { lados: [], lidera: false, cobrir: null, segundoPrecisa: null };
  const minha = (base: number, years: number) => situacao(s, { ...prop, offer: { ...prop.offer, base, years } }).minha;
  const deles = (r: PropostaRival, base: number) => notaProposta(s, f, r.teamId, base + valorPercebido(f, r.inc), r.years);
  const lados: LadoDisputa[] = [{ teamId: s.userTeam, eu: true, base: prop.offer.base, years: prop.offer.years, inc: prop.offer.incentivo, nota: st.minha }, ...prop.rivais.map(r => ({ teamId: r.teamId, eu: false, base: r.base, years: r.years, inc: r.inc, nota: deles(r, r.base) }))].sort((a, b) => b.nota - a.nota);
  let cobrir: { base: number; years: number } | null = null, segundoPrecisa: { teamId: string; base: number } | null = null;
  if (!st.lidera) for (const years of [prop.offer.years, prop.offer.years + 1, prop.offer.years + 2]) {
    if (years > 5) break;
    const base = salarioPara(b => minha(b, years), prop.offer.base, st.notaRival + 0.002);
    if (base != null) { cobrir = { base, years }; break; }
  } else if (st.melhorRival) { const base = salarioPara(b => deles(st.melhorRival!, b), st.melhorRival.base, st.minha + 0.002); if (base != null) segundoPrecisa = { teamId: st.melhorRival.teamId, base }; }
  return { lados, lidera: st.lidera, cobrir, segundoPrecisa };
}

export function retirarProposta(s: GameState, playerId: string): { ok: boolean; msg: string } {
  if (!s.faLeilao) return { ok: false, msg: 'Nenhuma proposta.' };
  s.faLeilao.propostas = s.faLeilao.propostas.filter(x => x.playerId !== playerId);
  return { ok: true, msg: 'Proposta retirada.' };
}

/** Define até quanto a comissão cobre sozinha e já cobre, se você estiver atrás. */
export function definirMaximo(s: GameState, playerId: string, max: number | null): { ok: boolean; msg: string } {
  const prop = s.faLeilao?.propostas.find(x => x.playerId === playerId), f = s.faPool.find(x => x.id === playerId);
  if (!prop || !f) return { ok: false, msg: 'Essa disputa já acabou.' };
  if (max == null) { prop.max = undefined; return { ok: true, msg: `Você volta a decidir cada oferta por ${f.nome}.` }; }
  if (max < prop.offer.base) return { ok: false, msg: `O limite precisa ser de pelo menos ${fmtM(prop.offer.base)}, a sua oferta atual.` };
  prop.max = Math.round(max * 10) / 10;
  const c = cobrirSozinho(s, prop);
  return { ok: true, msg: `A comissão cobre por ${f.nome} até ${fmtM(prop.max)} por ano.${c ? ` Já subiu para ${fmtM(c)}.` : situacao(s, prop).lidera ? '' : ' Com esse limite ainda não dá para liderar.'}` };
}
/** Sobe a oferta só o necessário, dentro do limite e do teto. Devolve o novo salário, se mudou. */
function cobrirSozinho(s: GameState, prop: PropostaLeilao): number | null {
  if (prop.max == null) return null;
  const c = disputa(s, prop).cobrir; if (!c || c.base > prop.max) return null;
  const offer = { ...prop.offer, ...c };
  if (capUsed(s, s.userTeam) + makeContract(offer).capHits[0] > s.settings.cap) return null;
  prop.offer = offer; (prop.hist ??= []).push({ dia: s.faLeilao!.dia, teamId: s.userTeam, base: c.base, anos: c.years });
  return c.base;
}

/** Passa um dia da free agency: rivais atrás sobem a oferta e quem chegou ao dia de decidir assina. */
export function resolverLeilao(s: GameState, rng: Rng, tudo = false): { ok: boolean; msg: string } {
  const L = s.faLeilao;
  if (!L || L.temporada !== s.settings.temporada) return { ok: false, msg: 'Nenhum leilão em andamento.' };
  if (!tudo && L.dia > FA_DIAS) return { ok: false, msg: 'Os dias de leilão acabaram: avance a offseason.' };
  const fechados: string[] = [];
  for (const prop of [...L.propostas]) {
    const f = s.faPool.find(x => x.id === prop.playerId);
    if (!f) { L.propostas = L.propostas.filter(x => x !== prop); continue; }
    let st = situacao(s, prop);
    // quem está perdendo tenta cobrir uma vez por dia
    for (const r of prop.rivais) {
      if (r === st.melhorRival && st.notaRival >= st.minha) continue;
      const espaco = s.settings.cap - capUsed(s, r.teamId);
      if (rng.chance(chanceDeSubir(s, r.teamId)) && r.base * 1.07 <= espaco) { r.base = Math.round(r.base * 1.07 * 10) / 10; (prop.hist ??= []).push({ dia: L.dia, teamId: r.teamId, base: r.base, anos: r.years }); }
    }
    // a comissão responde ao fim do dia, dentro do limite que você deu
    const subiu = cobrirSozinho(s, prop); if (subiu) fechados.push(`a comissão subiu para ${fmtM(subiu)} por ${f.nome}`);
    st = situacao(s, prop);
    if (!tudo && L.dia < prop.decideDia) continue;
    L.propostas = L.propostas.filter(x => x !== prop);
    const hit = makeContract(prop.offer).capHits[0];
    const cabe = capUsed(s, s.userTeam) + hit <= s.settings.cap && playersOf(s, s.userTeam).filter(p => p.status !== 'PS' && p.status !== 'IR').length < 53;
    const registra = (vencedor: string) => { f.leilao = { temporada: s.settings.temporada, vencedor, lances: (prop.hist ?? []).slice(-14) }; };
    if ((st.lidera || !st.melhorRival) && cabe) {
      registra(s.userTeam);
      if (st.melhorRival) irritarGM(s, st.melhorRival.teamId, `perdeu ${f.nome} para você em ${s.settings.temporada}`);
      efetivarFA(s, f, prop.offer, prop.hap);
      fechados.push(`✍️ ${f.nome} escolheu você`);
    } else if (st.melhorRival) {
      const r = st.melhorRival;
      registra(r.teamId);
      anotarNegociacao(s, f, prop.offer, prop.hap, 'outro', [teamById(s, r.teamId).sigla]);
      assina(s, f, r.teamId, r.base, r.years);
      if (r.inc?.valor) f.incentivo = { ...r.inc, anos: r.years };
      pushNews(s, 'FREE AGENCY', `${f.nome} (${f.pos}, OVR ${f.ovr}) escolhe ${teamById(s, r.teamId).sigla}: ${fmtM(r.base)}/ano por ${r.years} anos${r.inc?.valor ? ` + ${fmtM(r.inc.valor)} em incentivos` : ''}, à frente de ${prop.rivais.length} proposta(s).`);
      fechados.push(`${f.nome} foi para o ${teamById(s, r.teamId).sigla}${!cabe ? ' (sua oferta não cabia no cap/elenco)' : ''}`);
    }
  }
  if (!tudo) L.dia++;
  return { ok: true, msg: fechados.length ? fechados.map(x => x[0].toUpperCase() + x.slice(1)).join(' · ') : `Dia ${L.dia - 1} encerrado: ninguém decidiu ainda.` };
}
