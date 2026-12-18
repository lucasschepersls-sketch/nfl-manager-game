/* Ferramentas da offseason: renovação em lote, minicamp, mercado de técnicos,
   corte pós-1º de junho e boletim da offseason. */
import { Rng, clamp, newSeed } from './rng';
import { computeOvr, genName } from './data';
import { calcExpectations, deadCapIfCut } from './contracts';
import { staffMarketValue, playerHappiness } from './negotiations';
import { OC_STYLES, DC_STYLES } from './coordinators';
import {
  capUsed, fmtM, playersOf, pushNews, teamById, pendentesDoUsuario, signFAWithOffer,
} from './season';
import type { ContractOffer, GameState, Player, Pos, Staff, StaffRole } from './types';

/** Quantos jogadores um elenco de 53 costuma ter por posição: base para apontar carências. */
export const ALVO_POS: Record<Pos, number> = { QB: 3, RB: 4, WR: 6, TE: 3, OL: 9, DL: 9, LB: 7, CB: 6, S: 4, K: 1, P: 1 };
export function carencias(s: GameState, teamId = s.userTeam) {
  const ativos = playersOf(s, teamId).filter(p => p.status !== 'PS');
  return (Object.keys(ALVO_POS) as Pos[])
    .map(pos => ({ pos, tem: ativos.filter(p => p.pos === pos).length, alvo: ALVO_POS[pos] }))
    .filter(x => x.tem < x.alvo)
    .sort((a, b) => (b.alvo - b.tem) - (a.alvo - a.tem));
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
  const fa = melhores.length ? clamp(melhores.reduce((sum, x) => sum + (x.ovr - 55) * 3.2, 0) / 1.6, 0, 100) : 30;
  const nf = letra(fa);
  out.push({ area: 'Free Agency', nota: nf, tom: tomDe(nf), detalhe: melhores.length ? `${l.contratados.length} contratado(s). Destaque: ${melhores[0].nome} (${melhores[0].pos}, ${melhores[0].ovr}).` : 'Nenhuma contratação.' });
  // draft: potencial das três primeiras escolhas
  const topo = [...l.draftados].sort((a, b) => (a.round ?? 9) - (b.round ?? 9)).slice(0, 3);
  const dr = topo.length ? clamp((topo.reduce((sum, x) => sum + (x.pot ?? x.ovr), 0) / topo.length - 58) * 3.2, 0, 100) : 30;
  const nd = letra(dr);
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
  for (const funcao of ROLES_MERCADO) {
    const n = funcao.startsWith('Coordenador') ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const nivel = rng.weighted([2, 3, 4, 5], [2, 4, 3, 1]);
      const experiencia = rng.int(3, 22);
      const estilo = funcao === 'Coordenador Ofensivo' ? rng.pick(Object.keys(OC_STYLES)) : funcao === 'Coordenador Defensivo' ? rng.pick(Object.keys(DC_STYLES)) : undefined;
      out.push({
        id: `sm${s.settings.temporada}-${out.length}`, teamId: '', nome: genName(rng), funcao, nivel, experiencia,
        salario: staffMarketValue(nivel, experiencia), bonus: 0, contrato: nivel >= 4 ? 3 : 2, moral: 75,
        ...(estilo ? { estilo: estilo as Staff['estilo'] } : {}),
      });
    }
  }
  s.staffMercado = out;
}

export function staffBuyout(st: Staff | undefined) {
  return st ? Math.round(st.salario * Math.max(0, st.contrato) * 0.5 * 10) / 10 : 0;
}

export function hireStaff(s: GameState, id: string): { ok: boolean; msg: string } {
  if (s.settings.fase !== 'OFF') return { ok: false, msg: 'Técnicos são contratados na offseason.' };
  const c = s.staffMercado?.find(x => x.id === id);
  if (!c) return { ok: false, msg: 'Profissional indisponível.' };
  const t = teamById(s, s.userTeam);
  const atual = s.staff.find(x => x.teamId === s.userTeam && x.funcao === c.funcao);
  const multa = staffBuyout(atual);
  if (t.dinheiro < multa) return { ok: false, msg: `Caixa insuficiente para a rescisão de ${atual!.nome} (${fmtM(multa)}).` };
  t.dinheiro = Math.round((t.dinheiro - multa) * 10) / 10;
  if (atual) s.staff = s.staff.filter(x => x.id !== atual.id);
  s.staffMercado = s.staffMercado!.filter(x => x.id !== id);
  if (atual) s.staffMercado.push({ ...atual, teamId: '', contrato: 2, moral: 60 });
  s.staff.push({ ...c, teamId: s.userTeam });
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
  p.teamId = null; p.status = 'RES'; p.origem = s.userTeam;
  s.faPool.push(p);
  const c = s.cortesJunho && s.cortesJunho.temporada === s.settings.temporada ? s.cortesJunho : { temporada: s.settings.temporada, n: 0 };
  c.n++; s.cortesJunho = c;
  const depois = s.settings.cap - capUsed(s, s.userTeam);
  const msg = `${p.nome} dispensado (pós-1º de junho): dead cap ${fmtM(agora)} agora e ${fmtM(prox)} no ano seguinte. Cap livre ${fmtM(antes)} → ${fmtM(depois)}.`;
  pushNews(s, 'DISPENSA', msg);
  return { ok: true, msg };
}
