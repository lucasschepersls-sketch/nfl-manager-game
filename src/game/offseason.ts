/* Ferramentas da offseason: renovação em lote, minicamp, mercado de técnicos,
   corte pós-1º de junho e boletim da offseason. */
import { sorteFirme } from './aceite';
import { guardarMagoa } from './magoas';
import { Rng, clamp, newSeed } from './rng';
import { computeOvr, genNameUnico } from './data';
import { calcExpectations, deadCapIfCut, makeContract, riscoHoldout } from './contracts';
import { notify } from './messaging';
import { encerrarImpasse } from './holdout';
import { addEvento } from './eventos';
export { addEvento };
import { staffMarketValue, playerExpectations, playerHappiness } from './negotiations';
import { OC_STYLES, DC_STYLES, rankTalento } from './coordinators';
import {
  faInSeason, capUsed, capHitOf, fmtM, marketValue, playersOf, pushNews, teamById, pendentesDoUsuario, pendenteDoUsuario, signFAWithOffer, notaContratoFA, ofertaIA,
} from './season';
import { modoDoTime } from './aitrades';
import type { ContractOffer, GameState, OfferSheet, Player, Pos, Staff, StaffRole } from './types';

/** Quantos jogadores um elenco de 53 costuma ter por posição: base para apontar carências. */
export const ALVO_POS: Record<Pos, number> = { QB: 3, RB: 4, WR: 6, TE: 3, OL: 9, DL: 9, LB: 7, CB: 6, S: 4, K: 1, P: 1 };
export function carencias(s: GameState, teamId = s.userTeam) {
  const ativos = playersOf(s, teamId).filter(p => (p.status !== 'PS' && p.status !== 'IR'));
  return (Object.keys(ALVO_POS) as Pos[])
    .map(pos => ({ pos, tem: ativos.filter(p => p.pos === pos).length, alvo: ALVO_POS[pos] }))
    .filter(x => x.tem < x.alvo)
    .sort((a, b) => (b.alvo - b.tem) - (a.alvo - a.tem));
}

/** Todas as posições, com quantos você tem, o ideal, a melhor nota e as propostas suas em aberto. */
export function quadroPosicoes(s: GameState) {
  const ativos = playersOf(s, s.userTeam).filter(p => p.status !== 'PS' && p.status !== 'IR'), abertas = new Set((s.faLeilao?.propostas ?? []).map(x => x.playerId));
  const alvo = s.faPool.filter(p => abertas.has(p.id));
  return (Object.keys(ALVO_POS) as Pos[]).map(pos => { const l = ativos.filter(p => p.pos === pos);
    return { pos, tem: l.length, alvo: ALVO_POS[pos], melhor: l.reduce((a, p) => Math.max(a, p.ovr), 0), propostas: alvo.filter(p => p.pos === pos).length }; });
}

export interface Alvo { p: Player; anos: number; aav: number }
/** Os melhores free agents para cada carência que cabem no cap, já descontadas as propostas em aberto. */
export function alvosFA(s: GameState, n = 3): { livre: number; grupos: { pos: Pos; faltam: number; alvos: Alvo[] }[] } {
  const propostas = s.faLeilao?.propostas ?? [], emTemporada = faInSeason(s), jaTem = new Set(propostas.map(x => x.playerId));
  const livre = Math.round((s.settings.cap - capUsed(s, s.userTeam) - propostas.reduce((a, x) => a + x.offer.base, 0)) * 10) / 10;
  const vindo = (pos: Pos) => s.faPool.filter(p => p.pos === pos && jaTem.has(p.id)).length;
  return { livre, grupos: carencias(s).map(c => ({ pos: c.pos, faltam: c.alvo - c.tem - vindo(c.pos),
    alvos: s.faPool.filter(p => p.pos === c.pos && !p.waiver && !jaTem.has(p.id)).map(p => ({ p, ...playerExpectations(p, s.settings.inflacao, emTemporada) }))
      .filter(a => a.aav <= livre).sort((a, b) => b.p.ovr - a.p.ovr || a.aav - b.aav).slice(0, n) })).filter(x => x.faltam > 0) };
}

/* ---------- boletim: registro do que aconteceu ---------- */
export interface OffLogItem { nome: string; pos: Pos; ovr: number; pot?: number; round?: number }
export interface OffLog {
  temporada: number;
  renovados: OffLogItem[];
  saidas: OffLogItem[];
  contratados: OffLogItem[];
  draftados: OffLogItem[];
}
const item = (p: Player, round?: number): OffLogItem => ({ nome: p.nome, pos: p.pos, ovr: p.ovr, pot: p.pot, round });

export function offLog(s: GameState): OffLog {
  if (!s.offLog || s.offLog.temporada !== s.settings.temporada)
    s.offLog = { temporada: s.settings.temporada, renovados: [], saidas: [], contratados: [], draftados: [] };
  return s.offLog;
}
export function logOff(s: GameState, k: Exclude<keyof OffLog, 'temporada'>, p: Player, round?: number) {
  if (s.settings.fase !== 'OFF') return;
  const l = offLog(s);
  if (!l[k].some(x => x.nome === p.nome)) l[k].push(item(p, round));
}

export interface Nota { area: string; nota: string; tom: 'grass' | 'gold' | 'blood'; detalhe: string }
const letra = (v: number) => v >= 85 ? 'A' : v >= 70 ? 'B' : v >= 55 ? 'C' : v >= 40 ? 'D' : 'F';
const tomDe = (l: string): Nota['tom'] => l === 'A' || l === 'B' ? 'grass' : l === 'C' ? 'gold' : 'blood';

/** Notas A–F de cada fase da offseason do usuário. */
export function offseasonGrades(s: GameState): Nota[] {
  const l = offLog(s);
  const out: Nota[] = [];
  // renovações: quanto do talento relevante (OVR 70+) você manteve
  const relevantes = [...l.renovados, ...l.saidas].filter(x => x.ovr >= 70);
  const mantidos = l.renovados.filter(x => x.ovr >= 70);
  const pct = relevantes.length ? (mantidos.length / relevantes.length) * 100 : 80;
  const nr = letra(pct);
  out.push({ area: 'Renovações', nota: nr, tom: tomDe(nr), detalhe: relevantes.length ? `Manteve ${mantidos.length} de ${relevantes.length} jogadores com OVR 70+.` : 'Nenhum titular importante com contrato encerrado.' });
  // free agency: qualidade das contratações
  const melhores = [...l.contratados].sort((a, b) => b.ovr - a.ovr).slice(0, 3);
  const qualidade = melhores.length ? clamp(melhores.reduce((sum, x) => sum + (x.ovr - 55) * 3.2, 0) / 1.6, 0, 100) : 30;
  // custo-benefício pelo ranking da liga: valor de mercado ÷ salário dos seus contratos contra a média dos outros
  const ass = s.faAssinaturas?.temporada === s.settings.temporada ? s.faAssinaturas.lista : [];
  const razao = (xs: typeof ass) => xs.length ? xs.reduce((sum, x) => sum + x.mv / Math.max(0.1, x.aav), 0) / xs.length : 0;
  const meus = ass.filter(x => x.teamId === s.userTeam);
  const outros = ass.filter(x => x.teamId !== s.userTeam);
  const rMeu = razao(meus), rLiga = razao(outros) || 1;
  const valor = meus.length ? clamp(60 + (rMeu - rLiga) * 250, 0, 100) : qualidade;
  const fa = meus.length ? qualidade * 0.6 + valor * 0.4 : qualidade;
  const nf = letra(fa);
  const notaDe = (r: number) => notaContratoFA({ aav: 1, mv: r, anos: 1 });
  const top25 = [...ass].sort((a, b) => b.aav * b.anos - a.aav * a.anos).slice(0, 25).filter(x => x.teamId === s.userTeam).length;
  out.push({ area: 'Free Agency', nota: nf, tom: tomDe(nf), detalhe: melhores.length
    ? `${l.contratados.length} contratado(s). Destaque: ${melhores[0].nome} (${melhores[0].pos}, ${melhores[0].ovr}).` + (meus.length ? ` Custo-benefício ${notaDe(rMeu)} (liga ${notaDe(rLiga)})${top25 ? `, ${top25} no top 25 da liga` : ''}.` : '')
    : 'Nenhuma contratação.' });
  // draft: a mesma nota do dia da tela de drafts; sem classe guardada, o potencial das três primeiras escolhas
  const topo = [...l.draftados].sort((a, b) => (a.round ?? 9) - (b.round ?? 9)).slice(0, 3);
  const dr = topo.length ? clamp((topo.reduce((sum, x) => sum + (x.pot ?? x.ovr), 0) / topo.length - 58) * 3.2, 0, 100) : 30;
  const nd = s.classesDraft?.find(c => c.ano === s.settings.temporada && c.teamId === s.userTeam)?.notaDia ?? letra(dr);
  out.push({ area: 'Draft', nota: nd, tom: tomDe(nd), detalhe: topo.length ? `${l.draftados.length} novato(s). Melhor potencial: ${[...l.draftados].sort((a, b) => (b.pot ?? 0) - (a.pot ?? 0))[0].nome}.` : 'Nenhum novato escolhido.' });
  return out;
}

/* ---------- renovação em lote ---------- */
export function renewCandidates(s: GameState, minOvr: number) {
  const lista = pendentesDoUsuario(s).filter(p => p.ovr >= minOvr).sort((a, b) => b.ovr - a.ovr);
  const custo = Math.round(lista.reduce((sum, p) => sum + calcExpectations(p, s.settings.inflacao).aav, 0) * 10) / 10;
  return { lista, custo };
}

export function renewAllPending(s: GameState, minOvr: number): { ok: boolean; msg: string } {
  const { lista } = renewCandidates(s, minOvr);
  if (!lista.length) return { ok: false, msg: `Nenhum contrato encerrado com OVR ${minOvr}+.` };
  const ok: string[] = []; const nao: string[] = [];
  for (const p of lista) {
    const e = calcExpectations(p, s.settings.inflacao);
    const r = signFAWithOffer(s, p, { years: e.anos, base: e.aav, bonus: 0, structure: e.structure });
    (r.ok ? ok : nao).push(p.nome);
  }
  return { ok: ok.length > 0, msg: `${ok.length} renovado(s)${nao.length ? `; ${nao.length} sem acordo (${nao.slice(0, 3).join(', ')}${nao.length > 3 ? '…' : ''})` : ''}.` };
}

/** Base salarial mínima que leva a felicidade ao alvo, mantendo o resto da oferta. */
export function suggestBase(p: Player, o: ContractOffer, inflacao: number, rep: number, emTemporada: boolean, extra = 0, alvo = 75): number | null {
  const exp = calcExpectations(p, inflacao);
  const anos = emTemporada ? o.years : exp.anos;
  for (let b = Math.max(0.5, o.base); b <= o.base * 3 + 5; b = Math.round((b * 1.04 + 0.1) * 10) / 10) {
    if (playerHappiness(p, { ...o, years: anos, base: b }, inflacao, rep, emTemporada).value + extra >= alvo) return b;
  }
  return null;
}

/* ---------- minicamp ---------- */
export type Intensidade = 'leve' | 'intenso';
export function runMinicamp(s: GameState, intensidade: Intensidade): { ok: boolean; msg: string } {
  if (s.settings.fase !== 'OFF' || (s.offPhase ?? 1) > 3) return { ok: false, msg: 'O minicamp acontece entre as renovações e o Draft.' };
  if (s.minicampTemporada === s.settings.temporada) return { ok: false, msg: 'O minicamp desta offseason já foi feito.' };
  const rng = new Rng(newSeed());
  const jovens = playersOf(s, s.userTeam).filter(p => p.idade <= 25);
  let ganho = 0; let evoluiram = 0; const lesionados: string[] = [];
  for (const p of jovens) {
    const antes = p.ovr;
    const keys = rng.shuffle(Object.keys(p.attrs) as (keyof Player['attrs'])[]).slice(0, intensidade === 'intenso' ? 3 : 2);
    for (const k of keys) p.attrs[k] = clamp(p.attrs[k] + rng.int(intensidade === 'intenso' ? 1 : 0, 2), 25, 95);
    p.ovr = computeOvr(p.pos, p.attrs);
    if (p.ovr > antes) { evoluiram++; ganho += p.ovr - antes; }
    if (intensidade === 'intenso' && rng.chance(0.05)) {
      p.lesao = rng.int(1, 3); p.lesaoTipo = 'Estiramento'; p.lesaoTotal = p.lesao;
      lesionados.push(p.nome);
    }
  }
  s.minicampTemporada = s.settings.temporada;
  const msg = `Minicamp ${intensidade}: ${evoluiram} de ${jovens.length} jovens evoluíram (+${ganho} de OVR somado)${lesionados.length ? `. Lesionados: ${lesionados.join(', ')}` : ''}.`;
  pushNews(s, 'MINICAMP', msg);
  return { ok: true, msg };
}

/* ---------- mercado de técnicos ---------- */
const ROLES_MERCADO: StaffRole[] = ['Coordenador Ofensivo', 'Coordenador Defensivo', 'Preparador Físico', 'Médico', 'Olheiro', 'Diretor de Personnel'];

export function ensureStaffMarket(s: GameState) {
  if (s.settings.fase !== 'OFF' || s.staffMercado?.length) return;
  const rng = new Rng(s.settings.temporada * 7919 + s.userTeam.length * 31 + 17);
  const out: Staff[] = [];
  const usados = nomesStaff(s);
  for (const funcao of ROLES_MERCADO) {
    const n = funcao.startsWith('Coordenador') ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const nivel = rng.weighted([2, 3, 4, 5], [2, 4, 3, 1]);
      const experiencia = rng.int(3, 22);
      const estilo = funcao === 'Coordenador Ofensivo' ? rng.pick(Object.keys(OC_STYLES)) : funcao === 'Coordenador Defensivo' ? rng.pick(Object.keys(DC_STYLES)) : undefined;
      out.push({
        id: `sm${s.settings.temporada}-${out.length}`, teamId: '', nome: genNameUnico(rng, usados), funcao, nivel, experiencia,
        salario: staffMarketValue(nivel, experiencia), bonus: 0, contrato: nivel >= 4 ? 3 : 2, moral: 75,
        ...(estilo ? { estilo: estilo as Staff['estilo'] } : {}),
        ...(funcao.startsWith('Coordenador') ? { carreira: carreiraPregressa(s, rng, nivel, experiencia) } : {}),
      });
    }
  }
  s.staffMercado = out;
}

/** Passado de um coordenador que chega ao mercado: até 5 temporadas, coerentes com o nível. */
function carreiraPregressa(s: GameState, rng: Rng, nivel: number, experiencia: number): [number, string, number][] {
  const anos = Math.min(5, Math.max(1, Math.floor(experiencia / 3)));
  const out: [number, string, number][] = [];
  let time = rng.pick(s.teams).sigla;
  for (let i = anos; i >= 1; i--) {
    if (rng.chance(0.25)) time = rng.pick(s.teams).sigla;
    out.push([s.settings.temporada - i, time, clamp(35 - nivel * 6 + rng.int(-6, 6), 1, 32)]);
  }
  return out;
}

/** Fim da temporada: cada coordenador ganha uma linha na carreira com a posição da sua unidade na liga. */
export function registrarCarreiraCoordenadores(s: GameState) {
  const ano = s.settings.temporada;
  const linhas = s.teams.map(t => ({ t, r: s.historico?.[t.id]?.seasons.find(x => x.temporada === ano) })).filter(x => x.r);
  if (!linhas.length) return;
  const ataque = [...linhas].sort((a, b) => b.r!.pf - a.r!.pf).map(x => x.t.id);
  const defesa = [...linhas].sort((a, b) => a.r!.pc - b.r!.pc).map(x => x.t.id);
  for (const m of s.staff) {
    if (m.funcao !== 'Coordenador Ofensivo' && m.funcao !== 'Coordenador Defensivo') continue;
    const t = s.teams.find(x => x.id === m.teamId); if (!t) continue;
    const rank = (m.funcao === 'Coordenador Ofensivo' ? ataque : defesa).indexOf(t.id) + 1;
    if (!rank) continue;
    const c = (m.carreira ??= []);
    if (c.some(x => x[0] === ano)) continue;
    c.push([ano, t.sigla, rank]);
    if (c.length > 8) c.splice(0, c.length - 8);
  }
}

/** Fim da temporada: avaliação dos seus coordenadores, com o rendimento da unidade contra o talento do elenco. */
export function avaliacaoCoordenadores(s: GameState) {
  const ano = s.settings.temporada;
  const talOf = rankTalento(s, 'of'), talDf = rankTalento(s, 'df');
  const linhas: string[] = [];
  const trocar: string[] = [];
  let pior = 0;
  for (const funcao of ['Coordenador Ofensivo', 'Coordenador Defensivo'] as const) {
    const c = s.staff.find(m => m.teamId === s.userTeam && m.funcao === funcao);
    const atual = c?.carreira?.find(x => x[0] === ano);
    if (!c || !atual) continue;
    const r = atual[2];
    const un = funcao === 'Coordenador Ofensivo' ? 'ataque' : 'defesa';
    const tal = (funcao === 'Coordenador Ofensivo' ? talOf : talDf).get(s.userTeam) ?? 16;
    const ult = c.carreira!.slice(-3), media = ult.reduce((a, x) => a + x[2], 0) / ult.length;
    const saldo = tal - r; // positivo: rendeu acima do talento
    let rec: string;
    if (r <= 8 || saldo >= 6) { rec = 'manter'; }
    else if (r <= 16 || saldo >= 0) { rec = 'manter, mas cobrar evolução'; pior = Math.max(pior, 1); }
    else if (media > 20 && saldo <= -6) { rec = `trocar no mercado de técnicos (rescisão de ${fmtM(staffBuyout(c))} do caixa)`; pior = 2; trocar.push(funcao); }
    else { rec = 'atenção: abaixo do elenco que tem'; pior = Math.max(pior, 1); }
    linhas.push(`${c.nome} (${funcao}, ${'★'.repeat(c.nivel)}): ${un} ${r}º da liga em pontos${funcao === 'Coordenador Defensivo' ? ' sofridos' : ''}, com o ${tal}º elenco ${funcao === 'Coordenador Ofensivo' ? 'ofensivo' : 'defensivo'} pelo OVR dos titulares. ${saldo >= 4 ? 'Tirou mais do que o elenco prometia.' : saldo <= -4 ? 'Rendeu menos do que o elenco permitia.' : 'Rendeu o esperado para o elenco.'}${ult.length > 1 ? ` Média nas últimas ${ult.length} temporadas: ${media.toFixed(0)}º.` : ''}\nRecomendação: ${rec}.`);
  }
  if (!linhas.length) return;
  notify(s, {
    category: 'front_office', sender: 'Departamento de análise', senderIcon: '📋',
    subject: pior === 2 ? 'Avaliação dos coordenadores: mudança recomendada' : `Avaliação dos coordenadores de ${ano}`,
    body: `Balanço da temporada das duas coordenações:\n\n${linhas.join('\n\n')}\n\nO mercado de técnicos abre na offseason; trocar alguém paga metade do contrato restante.`,
    priority: pior === 2 ? 'normal' : 'low',
    availableActions: [
      ...trocar.map(f => ({ id: `troca_${f}`, label: `Trocar ${f === 'Coordenador Ofensivo' ? 'coordenador ofensivo' : 'coordenador defensivo'}`, kind: 'goto' as const, screen: 'offseason' as const, filtroStaff: f })),
      { id: 'goto_staff', label: 'Ver comissão', kind: 'goto' as const, screen: 'staff' as const },
    ],
  });
}

export function staffBuyout(st: Staff | undefined) {
  return st ? Math.round(st.salario * Math.max(0, st.contrato) * 0.5 * 10) / 10 : 0;
}

/** Interesse (0–95%) do profissional em vir para o seu time: reputação e vestiário atraem; os melhores escolhem mais. */
export function interesseStaff(s: GameState, c: Staff, premium = false): number {
  const t = teamById(s, s.userTeam);
  const v = 72 + (t.reputacao - 50) * 0.6 + (t.moral - 60) * 0.25 - (c.nivel - 3) * 13 + (premium ? 22 : 0);
  return clamp(Math.round(v), 10, 95);
}

export function hireStaff(s: GameState, id: string, premium = false): { ok: boolean; msg: string } {
  if (s.settings.fase !== 'OFF') return { ok: false, msg: 'Técnicos são contratados na offseason.' };
  const c = s.staffMercado?.find(x => x.id === id);
  if (!c) return { ok: false, msg: 'Profissional indisponível.' };
  const t = teamById(s, s.userTeam);
  const interesse = interesseStaff(s, c, premium);
  const rng = new Rng(newSeed());
  if (interesse < sorteFirme(s, c.id)) {
    s.staffMercado = s.staffMercado!.filter(x => x.id !== id);
    pushNews(s, 'COMISSÃO', `${c.nome} recusa proposta do ${t.sigla} e acerta com outra franquia.`);
    return { ok: true, msg: `${c.nome} recusou (${interesse}% de interesse) e fechou com outro time.` };
  }
  if (premium) c.salario = Math.round(c.salario * 1.25 * 10) / 10;
  const atual = s.staff.find(x => x.teamId === s.userTeam && x.funcao === c.funcao);
  const multa = staffBuyout(atual);
  if (t.dinheiro < multa) return { ok: false, msg: `Caixa insuficiente para a rescisão de ${atual!.nome} (${fmtM(multa)}).` };
  t.dinheiro = Math.round((t.dinheiro - multa) * 10) / 10;
  if (atual) s.staff = s.staff.filter(x => x.id !== atual.id);
  s.staffMercado = s.staffMercado!.filter(x => x.id !== id);
  if (atual) {
    guardarMagoa(s, atual, 'demitido');
    // um rival com alguém pior na função costuma contratar o demitido; senão ele fica no mercado
    const vaga = atual.funcao.startsWith('Coordenador') ? s.staff.filter(x => x.teamId && x.teamId !== s.userTeam && x.funcao === atual.funcao && x.nivel < atual.nivel).sort((a, b) => a.nivel - b.nivel)[0] : undefined;
    if (vaga && rng.chance(0.5)) {
      s.staff = s.staff.filter(x => x.id !== vaga.id);
      s.staff.push({ ...atual, teamId: vaga.teamId, contrato: 3, moral: 75 });
      pushNews(s, 'COMISSÃO', `${teamById(s, vaga.teamId).sigla} contrata ${atual.nome}, recém-demitido do ${t.sigla}. Ele promete lembrar.`);
    } else s.staffMercado.push({ ...atual, teamId: '', contrato: 2, moral: 60 });
  }
  s.staff.push({ ...c, teamId: s.userTeam, magoa: undefined });
  pushNews(s, 'COMISSÃO', `${t.sigla} contrata ${c.nome} como ${c.funcao.toLowerCase()} (${'★'.repeat(c.nivel)}), ${fmtM(c.salario)}/ano${atual ? `, no lugar de ${atual.nome}` : ''}.`);
  return { ok: true, msg: `${c.nome} contratado${multa ? `. Rescisão paga: ${fmtM(multa)}` : ''}.` };
}

/* ---------- corte pós-1º de junho ---------- */
export const CORTES_JUNHO_MAX = 2;
export function cortesJunhoRestantes(s: GameState) {
  const c = s.cortesJunho;
  return CORTES_JUNHO_MAX - (c && c.temporada === s.settings.temporada ? c.n : 0);
}
/** Dead cap de um corte comum e de um pós-1º de junho (este ano / próximo). */
export function junhoSplit(p: Player) {
  const total = deadCapIfCut(p, 0);
  const prox = deadCapIfCut(p, 1);
  return { total, agora: Math.round((total - prox) * 10) / 10, prox };
}

export function releaseJune(s: GameState, playerId: string): { ok: boolean; msg: string } {
  if (s.settings.fase !== 'OFF') return { ok: false, msg: 'Cortes pós-1º de junho só na offseason.' };
  if (cortesJunhoRestantes(s) <= 0) return { ok: false, msg: `Limite de ${CORTES_JUNHO_MAX} cortes pós-1º de junho por offseason.` };
  const p = s.players.find(x => x.id === playerId && x.teamId === s.userTeam);
  if (!p) return { ok: false, msg: 'Jogador inválido.' };
  if (p.tag) return { ok: false, msg: 'Jogador com franchise tag não pode ser dispensado.' };
  const { agora, prox } = junhoSplit(p);
  const team = teamById(s, s.userTeam);
  const antes = s.settings.cap - capUsed(s, s.userTeam);
  team.deadCap = Math.round(((team.deadCap ?? 0) + agora) * 10) / 10;
  team.deadCapProx = Math.round(((team.deadCapProx ?? 0) + prox) * 10) / 10;
  s.players = s.players.filter(x => x.id !== p.id);
  addEvento(p, s.settings.temporada, `Dispensado por ${teamById(s, s.userTeam).sigla} (pós-1º de junho)`);
  p.teamId = null; p.status = 'RES'; p.origem = s.userTeam;
  s.faPool.push(p);
  const c = s.cortesJunho && s.cortesJunho.temporada === s.settings.temporada ? s.cortesJunho : { temporada: s.settings.temporada, n: 0 };
  c.n++; s.cortesJunho = c;
  const depois = s.settings.cap - capUsed(s, s.userTeam);
  const msg = `${p.nome} dispensado (pós-1º de junho): dead cap ${fmtM(agora)} agora e ${fmtM(prox)} no ano seguinte. Cap livre ${fmtM(antes)} → ${fmtM(depois)}.`;
  pushNews(s, 'DISPENSA', msg);
  return { ok: true, msg };
}

export function registrarCorteIA(s: GameState, id: string, de: string, motivo: 'rebuild' | 'espaço') {
  if (!s.cortesJunhoIA || s.cortesJunhoIA.temporada !== s.settings.temporada) s.cortesJunhoIA = { temporada: s.settings.temporada, lista: [] };
  s.cortesJunhoIA.lista.push({ id, de, motivo });
}

/** Contratado, renovado ou estendido nesta temporada: o time não corta logo em seguida. */
/** Cláusula de corte já valendo: cortar não deixa dead cap. */
export const saidaLivre = (p: Player) => p.contract?.saidaApos === 0;

export const assinouAgora = (s: GameState, p: Player) => (p.eventos ?? []).some(e => e.ano === s.settings.temporada && /^(Assina|Renova|Estende)/.test(e.txt));

/** Times da IA em reconstrução usam o corte pós-1º de junho para limpar veteranos caros
 *  (como fazem os times da NFL depois do draft): o dead cap se divide entre este ano e o próximo. */
export function aiCortesJunho(s: GameState): number {
  const minSal = 8 * s.settings.inflacao;
  let n = 0;
  const nomes: string[] = [];
  for (const t of s.teams) {
    if (t.id === s.userTeam || modoDoTime(s, t.id) !== 'rebuild') continue;
    const ros = playersOf(s, t.id);
    const cands = ros
      .filter(p => !p.tag && !assinouAgora(s, p) && !['QB', 'K', 'P'].includes(p.pos) && p.salario >= minSal && (p.contract?.capHits.length ?? p.contrato) >= 2
        && ((p.idade >= 29 && (p.ovr < 80 || (p.idade >= 32 && p.ovr < 86))) || (saidaLivre(p) && p.idade >= 27 && p.ovr < 84)))
      .map(p => ({ p, economia: capHitOf(p) - junhoSplit(p).agora }))
      .filter(x => x.economia >= 3 && ros.some(o => o.id !== x.p.id && o.pos === x.p.pos && o.ovr >= x.p.ovr - 8))
      .sort((a, b) => b.economia - a.economia)
      .slice(0, 2);
    for (const { p } of cands) {
      const { agora, prox } = junhoSplit(p);
      t.deadCap = Math.round(((t.deadCap ?? 0) + agora) * 10) / 10;
      t.deadCapProx = Math.round(((t.deadCapProx ?? 0) + prox) * 10) / 10;
      s.players = s.players.filter(x => x.id !== p.id);
      addEvento(p, s.settings.temporada, `Dispensado por ${t.sigla} (pós-1º de junho)`);
      p.teamId = null; p.status = 'RES'; p.origem = t.id; p.incentivo = undefined;
      s.faPool.push(p);
      n++; if (nomes.length < 4) nomes.push(`${p.nome} (${t.sigla})`);
      registrarCorteIA(s, p.id, t.id, 'rebuild');
    }
  }
  if (n) pushNews(s, 'DISPENSAS', `Times em reconstrução cortaram ${n} veterano(s) caro(s) depois de 1º de junho: ${nomes.join(', ')}${n > nomes.length ? '…' : ''}. Eles estão no mercado.`);
  return n;
}

/** Times da IA que não estão em rebuild usam um corte pós-1º de junho para abrir espaço
 *  quando um free agent bom, numa posição carente, não cabe no cap. */
export function aiCorteParaEspaco(s: GameState): number {
  const minSal = 8 * s.settings.inflacao;
  const alvos = s.faPool.filter(f => f.ovr >= 80 && !f.waiver).sort((a, b) => b.ovr - a.ovr).slice(0, 12);
  const usados = new Set<string>();
  const nomes: string[] = [];
  for (const f of alvos) {
    const mv = marketValue(f, s.settings.inflacao);
    for (const t of s.teams) {
      if (t.id === s.userTeam || usados.has(t.id) || modoDoTime(s, t.id) === 'rebuild') continue;
      const espaco = s.settings.cap - capUsed(s, t.id);
      if (espaco >= mv) continue;
      const ros = playersOf(s, t.id);
      const melhor = Math.max(0, ...ros.filter(p => p.pos === f.pos).map(p => p.ovr));
      if (f.ovr - melhor < 3) continue;
      const corte = ros
        .filter(p => !p.tag && !assinouAgora(s, p) && p.pos !== f.pos && !['QB', 'K', 'P'].includes(p.pos) && (p.idade >= 29 || saidaLivre(p)) && p.salario >= minSal && p.ovr < 86 && (p.contract?.capHits.length ?? p.contrato) >= 2)
        .map(p => ({ p, economia: capHitOf(p) - junhoSplit(p).agora }))
        .filter(x => espaco + x.economia >= mv && ros.some(o => o.id !== x.p.id && o.pos === x.p.pos && o.ovr >= x.p.ovr - 8))
        .sort((a, b) => a.p.ovr - b.p.ovr)[0];
      if (!corte) continue;
      const { p } = corte;
      const { agora, prox } = junhoSplit(p);
      t.deadCap = Math.round(((t.deadCap ?? 0) + agora) * 10) / 10;
      t.deadCapProx = Math.round(((t.deadCapProx ?? 0) + prox) * 10) / 10;
      s.players = s.players.filter(x => x.id !== p.id);
      addEvento(p, s.settings.temporada, `Dispensado por ${t.sigla} (pós-1º de junho, para abrir espaço)`);
      p.teamId = null; p.status = 'RES'; p.origem = t.id; p.incentivo = undefined;
      s.faPool.push(p);
      registrarCorteIA(s, p.id, t.id, 'espaço');
      usados.add(t.id);
      nomes.push(`${t.sigla} corta ${p.nome} de olho em ${f.nome}`);
      break;
    }
  }
  if (nomes.length) pushNews(s, 'DISPENSAS', `Cortes pós-1º de junho para abrir espaço no cap: ${nomes.slice(0, 3).join('; ')}${nomes.length > 3 ? '…' : ''}.`);
  return nomes.length;
}

/** Durante a temporada, os times da IA estendem os contratos de jogadores importantes no último ano
 *  antes que eles cheguem ao mercado (a classe de free agents fica mais magra, como na NFL). */
export function aiExtensoes(s: GameState, rng: Rng): number {
  const feitos: string[] = [];
  const cands = s.players
    .filter(p => p.teamId && p.teamId !== s.userTeam && p.contrato === 1 && !p.tag && p.ovr >= 78 && p.idade <= 30)
    .sort((a, b) => b.ovr - a.ovr);
  const porTime = new Map<string, number>();
  for (const p of cands) {
    if (feitos.length >= 10) break;
    const t = teamById(s, p.teamId!);
    if ((porTime.get(t.id) ?? 0) >= 2 || !rng.chance(0.55)) continue;
    const exp = calcExpectations(p, s.settings.inflacao);
    const anos = clamp(exp.anos + (p.idade <= 26 ? 1 : 0), 2, 5);
    const base = Math.round(marketValue(p, s.settings.inflacao) * rng.f(1.0, 1.15) * 10) / 10;
    const bonus = Math.round(base * anos * 0.12 * 10) / 10;
    const antes = capHitOf(p);
    // time apertado estende com cláusula de corte (saída livre nos últimos anos)
    const oferta = ofertaIA(s, { years: anos, base, bonus, structure: p.idade >= 29 ? 'FRONT' : 'BACK' }, s.settings.cap - capUsed(s, t.id) + antes);
    const novo = makeContract(oferta);
    if (capUsed(s, t.id) - antes + novo.capHits[0] > s.settings.cap) continue;
    p.contract = novo; p.contrato = anos; p.salario = novo.capHits[0]; p.incentivo = undefined;
    encerrarImpasse(s, p, `extensão com ${t.sigla}`);
    addEvento(p, s.settings.temporada, `Estende com ${t.sigla} · ${fmtM(base)}/ano por ${anos} anos`);
    porTime.set(t.id, (porTime.get(t.id) ?? 0) + 1);
    feitos.push(`${p.nome} (${p.pos}, ${t.sigla}) · ${anos}a por ${fmtM(base)}/ano`);
    if (!s.extensoesIA || s.extensoesIA.temporada !== s.settings.temporada) s.extensoesIA = { temporada: s.settings.temporada, lista: [] };
    s.extensoesIA.lista.push({ id: p.id, teamId: t.id, base: oferta.base, anos, semana: s.settings.semana });
  }
  if (feitos.length) pushNews(s, 'EXTENSÕES', `Antes de chegarem ao mercado, ${feitos.length} jogador(es) estenderam contrato: ${feitos.slice(0, 4).join('; ')}${feitos.length > 4 ? '…' : ''}.`);
  return feitos.length;
}

/** Semana 10: avisa o usuário de quem pode fazer holdout quando entrar no último ano de contrato. */
export function avisoHoldout(s: GameState) {
  const r = playersOf(s, s.userTeam).map(p => ({ p, r: riscoHoldout(p, s.settings.inflacao, s.settings.temporada) })).filter(x => x.r).sort((a, b) => b.p.ovr - a.p.ovr);
  if (!r.length) return;
  const top = r[0];
  notify(s, {
    category: 'front_office', sender: 'Agente de ' + top.p.nome, senderIcon: '🧾', priority: 'urgent',
    subject: `${top.p.nome} quer ser pago como titular`,
    body: `${top.p.nome} (${top.p.pos}, OVR ${top.p.ovr}) ganha ${fmtM(top.p.salario)}/ano, cerca de ${Math.round(top.r!.gap * 100)}% abaixo do mercado (${fmtM(top.r!.mercado)}). Sem extensão, ele pode se recusar a jogar quando entrar no último ano de contrato.` +
      (r.length > 1 ? ` Também em risco: ${r.slice(1, 3).map(x => x.p.nome).join(', ')}.` : ''),
    availableActions: [{ id: 'goto_neg', label: 'Negociar extensão', kind: 'goto', screen: 'negociacoes' }],
  });
}

/** Resumo do impacto de cortar um jogador: dead cap, cap liberado e efeito em vestiário/reputação. */
export function cutImpact(s: GameState, p: Player, junho = false): { estrela: boolean; texto: string } {
  const hit = p.contract?.capHits[0] ?? p.salario;
  const dead = junho ? junhoSplit(p).agora : deadCapIfCut(p);
  const libera = Math.round((hit - dead) * 10) / 10;
  const estrela = p.ovr >= 85 || (p.status === 'TIT' && p.ovr >= 80);
  const partes = [`dead cap ${fmtM(dead)}`, `libera ${fmtM(libera)} no cap`];
  if (estrela) partes.push('o vestiário sente', p.status === 'TIT' && p.ovr >= 80 ? 'reputação −2' : '');
  return { estrela, texto: `${p.nome} (${p.pos}, OVR ${p.ovr}${p.status === 'TIT' ? ', titular' : ''}): ${partes.filter(Boolean).join(', ')}.` };
}


/* ---------- tenders de RFA e offer sheets ---------- */
export const TENDER_BASE: Record<0 | 1 | 2, number> = { 1: 7.5, 2: 5.3, 0: 3.3 };
export const TENDER_NOME: Record<0 | 1 | 2, string> = { 1: '1ª rodada', 2: '2ª rodada', 0: 'básico' };
export const tenderValor = (s: GameState, nivel: 0 | 1 | 2) => Math.round(TENDER_BASE[nivel] * s.settings.inflacao * 10) / 10;

/** Aplica um tender a um RFA seu com contrato encerrado: fica 1 ano, e quem quiser levá-lo paga uma escolha. */
export function tenderRfa(s: GameState, playerId: string, nivel: 0 | 1 | 2): { ok: boolean; msg: string } {
  const p = s.faPool.find(x => x.id === playerId);
  if (!p || !pendenteDoUsuario(s, p)) return { ok: false, msg: 'Só dá para aplicar tender na fase de renovações.' };
  if (!p.rfa) return { ok: false, msg: `${p.nome} é UFA: tender só vale para RFAs.` };
  const valor = tenderValor(s, nivel);
  if (s.settings.cap - capUsed(s, s.userTeam) < valor) return { ok: false, msg: `Sem espaço no cap para o tender de ${fmtM(valor)}.` };
  s.faPool = s.faPool.filter(x => x.id !== p.id);
  p.teamId = s.userTeam; p.status = 'RES'; p.origem = undefined; p.rfa = false;
  p.contrato = 1; p.salario = valor;
  p.contract = makeContract({ years: 1, base: valor, bonus: 0, structure: 'BALANCED' });
  p.tender = nivel; p.tenderAno = s.settings.temporada;
  s.players.push(p);
  logOff(s, 'renovados', p);
  addEvento(p, s.settings.temporada, `Tender de RFA (${TENDER_NOME[nivel]}) · ${fmtM(valor)}`);
  return { ok: true, msg: `Tender de ${TENDER_NOME[nivel]} em ${p.nome}: ${fmtM(valor)} por 1 ano.` };
}

/** Ao abrir a Free Agency, outros times podem fazer offer sheets pelos seus RFAs com tender. */
export function rollOfferSheets(s: GameState, rng: Rng): number {
  s.offerSheets = [];
  const ano = s.settings.temporada;
  // tag de transição: quem gosta do jogador oferece mais e o clube decide se iguala (sem compensação)
  for (const p of playersOf(s, s.userTeam)) {
    if (p.transicaoAno !== ano) continue;
    p.transicaoAno = undefined;
    if (!rng.chance(p.ovr >= 86 ? 0.5 : p.ovr >= 80 ? 0.35 : 0.18)) continue;
    const base = Math.round(Math.max(p.salario * 1.08, marketValue(p, s.settings.inflacao) * rng.f(1.08, 1.3)) * 10) / 10;
    const candidatos = s.teams.filter(t => t.id !== s.userTeam && s.settings.cap - capUsed(s, t.id) >= base + 2);
    if (!candidatos.length) continue;
    const t = rng.pick(candidatos);
    const sheet: OfferSheet = { playerId: p.id, teamId: t.id, base, anos: rng.int(4, 5), comp: null };
    s.offerSheets.push(sheet);
    notify(s, {
      category: 'contract', priority: 'urgent', sender: 'Diretoria', senderIcon: '📝',
      subject: `Offer sheet por ${p.nome} (tag de transição)`,
      body: `${t.cidade} ${t.nome} ofereceu a ${p.nome} (${p.pos}, OVR ${p.ovr}) ${fmtM(base)}/ano por ${sheet.anos} anos. A tag de transição dá a você o direito de igualar; se não igualar, ele sai sem compensação. Decida no painel da offseason antes de fechar a Free Agency.`,
      availableActions: [{ id: 'goto-off', label: 'Abrir offseason', kind: 'goto', screen: 'offseason' }],
      alsoNews: 'OFFER SHEET',
    });
  }
  for (const p of playersOf(s, s.userTeam)) {
    if (p.tenderAno !== ano || p.tender == null) continue;
    const nivel = p.tender;
    const chance = nivel === 1 ? (p.ovr >= 80 ? 0.12 : 0)
      : nivel === 2 ? (p.ovr >= 72 ? 0.28 : p.ovr >= 67 ? 0.1 : 0)
        : (p.ovr >= 64 ? 0.42 : p.ovr >= 58 ? 0.15 : 0);
    if (!rng.chance(chance)) continue;
    const base = Math.round(marketValue(p, s.settings.inflacao) * rng.f(1.05, 1.25) * 10) / 10;
    const candidatos = s.teams.filter((t, slot) => t.id !== s.userTeam
      && s.settings.cap - capUsed(s, t.id) >= base
      && (nivel === 0 || (s.pickOwners[nivel - 1]?.[slot]?.owner === t.id && !s.pickOwners[nivel - 1][slot].consumed)));
    if (!candidatos.length) continue;
    const t = rng.pick(candidatos);
    const sheet: OfferSheet = { playerId: p.id, teamId: t.id, base, anos: rng.int(3, 4), comp: nivel === 0 ? null : nivel };
    s.offerSheets.push(sheet);
    notify(s, {
      category: 'contract', priority: 'urgent', sender: 'Diretoria', senderIcon: '📝',
      subject: `Offer sheet por ${p.nome}`,
      body: `${t.cidade} ${t.nome} ofereceu a ${p.nome} (${p.pos}, OVR ${p.ovr}) ${fmtM(base)}/ano por ${sheet.anos} anos. Você pode igualar e mantê-lo, ou liberar${sheet.comp ? ` e receber a escolha de ${sheet.comp}ª rodada deles` : ' sem compensação (tender básico)'}. Decida no painel da offseason antes de fechar a Free Agency.`,
      availableActions: [{ id: 'goto-off', label: 'Abrir offseason', kind: 'goto', screen: 'offseason' }],
      alsoNews: 'OFFER SHEET',
    });
  }
  return s.offerSheets.length;
}

/** Iguala (fica com o jogador pelo novo contrato) ou libera (leva a escolha de compensação). */
export function resolveOfferSheet(s: GameState, playerId: string, igualar: boolean): { ok: boolean; msg: string } {
  const sheet = s.offerSheets?.find(x => x.playerId === playerId);
  const p = s.players.find(x => x.id === playerId);
  if (!sheet || !p) return { ok: false, msg: 'Offer sheet não encontrada.' };
  const t = teamById(s, sheet.teamId);
  if (igualar) {
    const extra = sheet.base - p.salario;
    if (s.settings.cap - capUsed(s, s.userTeam) < extra) return { ok: false, msg: `Igualar custa mais ${fmtM(extra)} no cap e você não tem esse espaço.` };
    p.contrato = sheet.anos; p.salario = sheet.base;
    p.contract = makeContract({ years: sheet.anos, base: sheet.base, bonus: 0, structure: 'BALANCED' });
    p.tender = undefined;
    addEvento(p, s.settings.temporada, `Offer sheet de ${t.sigla} igualada · ${fmtM(sheet.base)}/ano por ${sheet.anos} anos`);
    pushNews(s, 'OFFER SHEET', `${teamById(s, s.userTeam).sigla} iguala a oferta de ${t.sigla} e mantém ${p.nome} (${fmtM(sheet.base)}/ano).`);
  } else {
    p.teamId = t.id; p.status = 'RES'; p.tender = undefined; p.anosNoTime = 0;
    p.contrato = sheet.anos; p.salario = sheet.base;
    p.contract = makeContract({ years: sheet.anos, base: sheet.base, bonus: 0, structure: 'BALANCED' });
    logOff(s, 'saidas', p);
    addEvento(p, s.settings.temporada, `Assina offer sheet com ${t.sigla} · ${fmtM(sheet.base)}/ano`);
    let ganho = '';
    if (sheet.comp) {
      const slot = s.teams.findIndex(x => x.id === t.id);
      const cell = s.pickOwners[sheet.comp - 1]?.[slot];
      if (cell && cell.owner === t.id && !cell.consumed) { cell.owner = s.userTeam; cell.from = t.id; ganho = ` e recebe a escolha de ${sheet.comp}ª rodada de ${t.sigla}`; }
    }
    pushNews(s, 'OFFER SHEET', `${p.nome} vai para ${t.cidade} ${t.nome}; ${teamById(s, s.userTeam).sigla} não iguala${ganho}.`);
    ganho = ganho || ' (sem compensação)';
    s.offerSheets = s.offerSheets!.filter(x => x !== sheet);
    return { ok: true, msg: `${p.nome} liberado${ganho}.` };
  }
  s.offerSheets = s.offerSheets!.filter(x => x !== sheet);
  return { ok: true, msg: `Oferta igualada: ${p.nome} fica.` };
}

/** Offer sheets sem resposta ao fechar a Free Agency: iguala se couber no cap. */
export function autoResolveOfferSheets(s: GameState): void {
  for (const sh of [...(s.offerSheets ?? [])]) {
    const r = resolveOfferSheet(s, sh.playerId, true);
    if (!r.ok) resolveOfferSheet(s, sh.playerId, false);
  }
}


/* ---------- opção de 5º ano (escolhas de 1ª rodada) ---------- */
/** Jogadores de 1ª rodada no último ano do contrato de novato (após 3 temporadas). */
export function opcao5Elegiveis(s: GameState, teamId = s.userTeam): Player[] {
  return playersOf(s, teamId).filter(p => p.draft?.round === 1 && !p.opcao5 && !p.tag
    && s.settings.temporada - p.draft.ano === 3 && p.contrato === 1);
}
/** Valor da opção: média dos 10 maiores salários da posição, com desconto para quem não virou estrela. */
export function opcao5Valor(s: GameState, p: Player): number {
  const top = s.players.filter(x => x.pos === p.pos && x.teamId).map(x => x.salario).sort((a, b) => b - a).slice(3, 25);
  const media = top.length ? top.reduce((a, b) => a + b, 0) / top.length : 5;
  return Math.round(media * (p.ovr >= 82 ? 1 : 0.75) * 10) / 10;
}
export function exerceOpcao5(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId);
  if (!p || !opcao5Elegiveis(s, p.teamId ?? '').includes(p)) return { ok: false, msg: 'Jogador não elegível à opção de 5º ano.' };
  const v = opcao5Valor(s, p);
  p.opcao5 = true;
  p.contrato = 2;
  p.contract = makeContract({ years: 2, base: p.salario, bonus: 0, structure: 'BALANCED' });
  p.contract.capHits[0] = p.salario;
  p.contract.capHits[1] = v;
  if (p.contract.guaranteedSalaryByYear) p.contract.guaranteedSalaryByYear[1] = v;
  addEvento(p, s.settings.temporada, `Opção de 5º ano exercida · ${fmtM(v)} em ${s.settings.temporada + 2}`);
  if (p.teamId === s.userTeam) logOff(s, 'renovados', p);
  return { ok: true, msg: `Opção de 5º ano de ${p.nome} exercida: ${fmtM(v)} no 5º ano, totalmente garantido.` };
}
/** GMs exercem a opção dos seus jogadores de 1ª rodada que vingaram. */
export function aiOpcao5(s: GameState): number {
  let n = 0;
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    for (const p of opcao5Elegiveis(s, t.id)) if (p.ovr >= 74 && exerceOpcao5(s, p.id).ok) n++;
  }
  return n;
}

/** Nomes já usados por membros de comissão técnica, atuais ou que já treinaram algum time. */
export function nomesStaff(s: GameState): Set<string> {
  const u = new Set(s.staff.map(m => m.nome));
  for (const h of Object.values(s.historico ?? {})) for (const r of h.seasons) if (r.coach) u.add(r.coach);
  return u;
}
