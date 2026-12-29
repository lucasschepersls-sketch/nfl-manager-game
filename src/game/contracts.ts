import { bonusPremio } from './premios';
import { ehPressao } from './papel';
/* ============================================================
 * 💼 SISTEMA DE CONTRATOS — lógica pura (sem dependência de UI)
 *  - Estruturas: Frontloaded / Balanced / Backloaded
 *  - Expectativas do jogador por idade
 *  - Fórmula de Happiness (chance de aceitação)
 *  - Holdout / Franchise Tag / bônus de lealdade
 * ============================================================ */

import { valorPercebido } from './incentivos';
import { ajusteSalario, lealdadeDe } from './personalidade';
import type { ContractOffer, ContractStructure, GameState, Player, PlayerContract, Pos } from './types';
import { clamp } from './rng';

/* ---------- estruturas de pagamento ---------- */
export const STRUCT_LABEL: Record<ContractStructure, string> = {
  FRONT: 'Mais no começo',
  BALANCED: 'Igual todo ano',
  BACK: 'Mais no fim',
};
export const STRUCT_DESC: Record<ContractStructure, string> = {
  FRONT: 'Pesa mais no teto agora e menos depois. Veteranos de 30 anos ou mais preferem assim.',
  BALANCED: 'O mesmo peso no teto em todos os anos. Quem tem de 27 a 29 anos prefere assim.',
  BACK: 'Alivia o teto agora e pesa depois. Jovens de até 26 anos preferem assim.',
};

/** pesos (%) por ano, indexados por duração (1..5) */
const FRONT_W: number[][] = [
  [100],
  [60, 40],
  [45, 32, 23],
  [35, 30, 22.5, 12.5],
  [30, 26, 21, 14, 9],
];
const BACK_W: number[][] = FRONT_W.map(ws => [...ws].reverse());

function weightsFor(structure: ContractStructure, years: number): number[] {
  const n = clamp(years, 1, 5);
  if (structure === 'FRONT') return FRONT_W[n - 1];
  if (structure === 'BACK') return BACK_W[n - 1];
  return Array(n).fill(Math.round((100 / n) * 10) / 10);
}

const preferredStructure = (idade: number): ContractStructure =>
  idade >= 30 ? 'FRONT' : idade <= 26 ? 'BACK' : 'BALANCED';

/* ---------- valor de mercado (curva compartilhada) ---------- */
/** Mercado do jogador: o LB que caça o QB ganha como a linha defensiva; o interno, bem menos. */
export type Mercado = Pos | 'ED';
export const mercadoDe = (p: Pick<Player, 'pos' | 'id' | 'pressao'>): Mercado => ehPressao(p) ? 'ED' : p.pos;
const POS_MULT: Partial<Record<Mercado, number>> = {
  QB: 1.35, OL: 1.06, TE: 0.6, CB: 1.08, DL: 1.15, S: 0.8, LB: 0.74, ED: 1.12, RB: 0.75,
  // especialistas ganham uma fração: o melhor K da NFL recebe ~$6M
  K: 0.16, P: 0.13,
};
/** Teto de salário por posição (antes da inflação, cap base $220M), pelo topo dos contratos reais:
 *  QB ~24% do cap, DL ~17%, WR ~14%, OL e CB ~11%, LB interno e S ~9%, RB e TE ~7%, K/P ~3%. */
const TETO_POS: Record<Mercado, number> = { QB: 60, DL: 40, WR: 32, OL: 24, CB: 21, LB: 19, ED: 40, S: 20, RB: 17, TE: 16, K: 6, P: 5 };
/** Idade em que cada posição ainda pede perto do valor cheio: o RB desvaloriza primeiro, o QB e os chutadores por último. */
const AUGE_PEDIDO: Record<Mercado, number> = { QB: 32, RB: 26, WR: 28, TE: 29, OL: 30, DL: 28, ED: 28, LB: 28, CB: 28, S: 28, K: 35, P: 35 };
const CURVA_IDADE = [[-4, 1.1], [-2, 1.05], [0, 0.98], [2, 0.89], [4, 0.78], [6, 0.66]];
/** Com o mesmo OVR, o mais novo pede mais: o pedido cai um pouco a cada ano, e mais rápido depois do auge da posição. */
function fatorIdade(pos: Mercado | undefined, idade: number): number {
  const d = idade - (pos ? AUGE_PEDIDO[pos] : 28), c = CURVA_IDADE, i = c.findIndex(([x]) => d <= x);
  const f = i === 0 ? c[0][1] : i < 0 ? c[c.length - 1][1] : c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (d - c[i - 1][0]) / (c[i][0] - c[i - 1][0]);
  // no topo do mercado o QB novo já ganha o máximo: a idade tira, mas quase não soma
  return pos === 'QB' && f > 1 ? 1 + (f - 1) * 0.4 : f;
}
/** Maior contrato por ano (com luvas) que um time aceita pagar, em fração do teto: o topo real de cada posição. */
const TOPO_CONTRATO: Record<Mercado, number> = { QB: 0.245, WR: 0.147, DL: 0.17, ED: 0.17, OL: 0.115, CB: 0.114, S: 0.092, LB: 0.09, RB: 0.08, TE: 0.07, K: 0.03, P: 0.025 };
/** Contrato entre os maiores da posição (80% do topo ou mais). */
export const pertoDoTopo = (o: ContractOffer, p: Player, cap: number): boolean =>
  o.base + o.bonus / Math.max(1, o.years) >= TOPO_CONTRATO[mercadoDe(p)] * cap * 0.8;
/** Segura a oferta da IA no topo da posição. */
export function noTopo(o: ContractOffer, p: Player, cap: number): ContractOffer {
  const max = TOPO_CONTRATO[mercadoDe(p)] * cap, v = o.base + o.bonus / Math.max(1, o.years); if (v <= max) return o;
  const f = max / v; return { ...o, base: Math.round(o.base * f * 10) / 10, bonus: Math.round(o.bonus * f * 10) / 10 };
}
/** Curva de salário compartilhada: cresce rápido acima de 75 e satura perto do teto da posição. */
export function salaryCurve(ovr: number, pos: Mercado | undefined, idade: number): number {
  const bruto = (0.62 + Math.pow(Math.max(0, ovr - 50) / 40, 4.4) * 38) * (pos ? POS_MULT[pos] ?? 1 : 1);
  const teto = pos ? TETO_POS[pos] : 34;
  const suave = teto * (1 - Math.exp(-bruto / teto));   // ~igual ao bruto lá embaixo, encosta no teto lá em cima
  // QB titular: na NFL os dez primeiros ganham quase o mesmo (21% a 24% do teto) e, abaixo deles, o salário despenca; a idade pesa só no fim
  if (pos === 'QB') return Math.max(Math.min(suave * 0.55, 45), 45 / (1 + Math.exp((84 - ovr) / 0.9))) * fatorIdade(pos, idade);
  return suave * fatorIdade(pos, idade);
}
export function baseMarketValue(ovr: number, pos: Mercado, idade: number, inflacao = 1): number {
  return Math.max(0.6, Math.round(salaryCurve(ovr, pos, idade) * inflacao * 10) / 10);
}

/* ---------- contrato ---------- */
/** Fração do base do ano 1 que fica garantida, por estrutura (frontloaded protege mais). */
const GUARANTEED_FACTOR: Record<ContractStructure, number> = { FRONT: 0.6, BALANCED: 0.4, BACK: 0.2 };

export function makeContract(o: ContractOffer): PlayerContract {
  const years = clamp(o.years, 1, 5);
  const total = Math.round(o.base * years * 10) / 10;
  const ws = weightsFor(o.structure, years);
  const saida = o.saidaApos && o.saidaApos < years ? clamp(o.saidaApos, 1, years - 1) : 0;
  // com cláusula de corte, o bônus é diluído só até a saída: depois dela, cortar não deixa dead cap
  const amort = o.bonus / (saida || years);
  const capHits = ws.map((w, i) => Math.round((total * w / 100 + (!saida || i < saida ? amort : 0)) * 10) / 10);
  const baseAno1 = total * ws[0] / 100;
  const guaranteedSalaryByYear = [Math.round(baseAno1 * GUARANTEED_FACTOR[o.structure] * 10) / 10, ...Array(years - 1).fill(0)];
  const guaranteed = Math.round((o.bonus + guaranteedSalaryByYear.reduce((sum, value) => sum + value, 0)) * 10) / 10;
  return { years, total, bonus: o.bonus, bonusPerYear: Math.round(amort * 10) / 10, bonusRemaining: o.bonus, guaranteedSalaryByYear, structure: o.structure, capHits, guaranteed, ...(saida ? { saidaApos: saida } : {}) };
}
/** Luvas automáticas: 10% do valor do contrato. O jogador não decide por elas, então não viram um controle. */
export const bonusPadrao = (o: Pick<ContractOffer, 'base' | 'years'>): number => Math.round(o.base * o.years) / 10;
/** Metas das propostas prontas: 88 é a nota em que ninguém recusa. */
export const METAS_PRONTAS = [88, 70, 50];
/** Da mais segura à mais arriscada: o menor salário que chega a cada chance, nos termos que o jogador pede. */
export function propostasProntas(pedido: { anos: number; aav: number; structure: ContractStructure }, chance: (o: ContractOffer) => number, teto: number, comBonus = true): ContractOffer[] {
  const com = (base: number): ContractOffer => { const o = { years: pedido.anos, base, structure: pedido.structure, bonus: 0 }; return { ...o, bonus: comBonus ? bonusPadrao(o) : 0 }; };
  const out: ContractOffer[] = [], ultimo = Math.max(8, Math.round(teto * 10));
  for (const meta of METAS_PRONTAS) {
    let d = 8; while (d < ultimo && chance(com(d / 10)) < meta) d++;
    if (!out.some(o => o.base === d / 10)) out.push(com(d / 10));
  }
  return out;
}
/** Quanto o jogador desconta da oferta por aceitar anos sem garantia (cláusula de corte): 5% do salário por ano livre. */
export const custoSaida = (o: ContractOffer): number =>
  o.saidaApos && o.saidaApos < o.years ? Math.round(o.base * 0.05 * (o.years - o.saidaApos) * 10) / 10 : 0;
export const offerCapHit = (o: ContractOffer): number => makeContract(o).capHits[0];

function legacyContractTiming(p: Player): { bonusPerYear: number; elapsedYears: number } {
  const contract = p.contract!;
  const remaining = Math.max(1, contract.capHits.length);
  const candidates: { years: number; weights: number[] }[] = [];
  for (let years = remaining; years <= 5; years++) {
    candidates.push({ years, weights: weightsFor(contract.structure, years) });
    const raw = Array.from({ length: years }, (_, i) => {
      const frac = years <= 1 ? 0 : i / (years - 1);
      return contract.structure === 'FRONT' ? 1.5 - frac : contract.structure === 'BACK' ? 0.5 + frac : 1;
    });
    const sum = raw.reduce((a, b) => a + b, 0);
    candidates.push({ years, weights: raw.map(value => value / sum * 100) });
  }
  let best = { error: Infinity, years: remaining };
  for (const candidate of candidates) {
    const elapsed = candidate.years - remaining;
    const amort = contract.bonus / candidate.years;
    const error = contract.capHits.reduce((total, hit, i) => {
      const salary = (contract.total * (candidate.weights[elapsed + i] ?? 0) / 100) + amort;
      return total + Math.pow(hit - salary, 2);
    }, 0);
    if (error < best.error) best = { error, years: candidate.years };
  }
  return { bonusPerYear: contract.bonus / Math.max(1, best.years), elapsedYears: best.years - remaining };
}

/** Migra contratos de saves antigos para uma projeção anual de garantias e bônus. */
export function migrateLegacyContract(p: Player): void {
  const contract = p.contract;
  if (!contract) return;
  const timing = legacyContractTiming(p);
  contract.bonusPerYear ??= Math.round(timing.bonusPerYear * 10) / 10;
  contract.guaranteedSalaryByYear ??= Array.from({ length: contract.capHits.length }, (_, i) =>
    timing.elapsedYears === 0 && i === 0 ? Math.max(0, contract.guaranteed - contract.bonus) : 0);
  contract.bonusRemaining ??= contract.restructured
    ? Math.round(contract.bonusPerYear * contract.capHits.length * 10) / 10
    : Math.max(0, Math.round((contract.bonus - contract.bonusPerYear * timing.elapsedYears) * 10) / 10);
}

/** Dead cap ao dispensar no ano indicado: bônus restante acelerado + salários garantidos restantes. */
export function deadCapIfCut(p: Player, yearIndex = 0): number {
  const contract = p.contract;
  if (!contract || yearIndex >= contract.capHits.length) return 0;
  const legacyTiming = contract.bonusPerYear == null || contract.guaranteedSalaryByYear == null ? legacyContractTiming(p) : null;
  const bonusPerYear = contract.bonusPerYear ?? legacyTiming!.bonusPerYear;
  const legacyRemaining = legacyTiming
    ? contract.restructured ? bonusPerYear * contract.capHits.length : contract.bonus - bonusPerYear * legacyTiming.elapsedYears
    : contract.bonus;
  const remainingBonus = Math.max(0, (contract.bonusRemaining ?? legacyRemaining) - bonusPerYear * yearIndex);
  const legacyGuarantee = Math.max(0, contract.guaranteed - contract.bonus);
  const guaranteedSalary = contract.guaranteedSalaryByYear
    ? contract.guaranteedSalaryByYear.slice(yearIndex).reduce((sum, value) => sum + value, 0)
    : legacyTiming?.elapsedYears === 0 && yearIndex === 0 ? legacyGuarantee : 0;
  return Math.round((remainingBonus + guaranteedSalary) * 10) / 10;
}

/** Quanto a reestruturação libera agora (com void years, o bônus é diluído por mais anos). */
export function restructureSaving(p: Player, voidYears = 0): number {
  if (!p.contract) return 0;
  const n = p.contract.capHits.length;
  const prorata = Math.min(5, n + voidYears);
  return Math.max(0, Math.round((p.contract.capHits[0] - (p.salario * 0.4 + p.salario * 0.6 / prorata)) * 10) / 10);
}

/**
 * Converte 60% do salário do ano em bônus diluído pelos anos restantes. Com void years (anos fictícios,
 * até 5 de diluição no total), o alívio agora é maior, mas o que sobrar vira dead cap quando o contrato acabar.
 */
export function restructureContract(p: Player, voidYears = 0): { ok: boolean; msg: string; saved?: number } {
  if (!p.contract || p.contract.capHits.length + voidYears < 2) return { ok: false, msg: 'O contrato precisa ter pelo menos 2 anos restantes (ou usar void years).' };
  if (p.contract.restructured) return { ok: false, msg: 'Este contrato já foi reestruturado.' };
  migrateLegacyContract(p);
  const signingBonus = p.salario * 0.6;
  const yearsRemaining = p.contract.capHits.length;
  const vy = Math.max(0, Math.min(voidYears, 5 - yearsRemaining));
  const bonusPerYear = signingBonus / (yearsRemaining + vy);
  const oldHit = p.contract.capHits[0];
  p.contract.capHits[0] = Math.round((p.salario * 0.4 + bonusPerYear) * 10) / 10;
  for (let i = 1; i < yearsRemaining; i++) {
    p.contract.capHits[i] = Math.round((p.contract.capHits[i] + bonusPerYear) * 10) / 10;
  }
  p.contract.bonus = Math.round((p.contract.bonus + signingBonus) * 10) / 10;
  p.contract.bonusRemaining = Math.round(((p.contract.bonusRemaining ?? 0) + signingBonus) * 10) / 10;
  p.contract.bonusPerYear = Math.round(((p.contract.bonusPerYear ?? (p.contract.bonus - signingBonus) / yearsRemaining) + bonusPerYear) * 10) / 10;
  p.contract.guaranteedSalaryByYear ??= Array(yearsRemaining).fill(0);
  p.contract.guaranteed = Math.round((p.contract.guaranteed + signingBonus) * 10) / 10;
  p.contract.restructured = true; p.contract.saidaApos = undefined;   // o bônus novo se espalha por todos os anos
  if (vy) p.contract.voidYears = vy;
  return { ok: true, msg: `${vy ? `${vy} void year${vy > 1 ? 's' : ''} · ` : ''}${p.nome}: cap do ano atual caiu ${Math.max(0, Math.round((oldHit - p.contract.capHits[0]) * 10) / 10)}M.`, saved: oldHit - p.contract.capHits[0] };
}

/* ---------- expectativas do jogador ---------- */
export interface Expectations {
  anos: number;
  aav: number;
  structure: ContractStructure;
  total: number;
}
export function calcExpectations(p: Player, inflacao = 1): Expectations {
  // idade <25: espera 4-5 anos · 25-30: 3-5 · 30+: 1-3
  const anos = p.idade < 25 ? 4 : p.idade <= 27 ? 4 : p.idade <= 30 ? 3 : p.idade <= 32 ? 2 : 1;
  // prêmio recente (MVP, All-Pro...) sobe o pedido do agente
  const aav = Math.round(baseMarketValue(p.ovr, mercadoDe(p), p.idade, inflacao) * (bonusPremio(p)?.mult ?? 1) * 10) / 10;
  const structure = preferredStructure(p.idade);
  return { anos, aav, structure, total: Math.round(aav * anos * 10) / 10 };
}

/** Oferta irrisória não se salva com prazo nem moral: abaixo de 85% do pedido a chance máxima cai, e some em 55%. */
export const limiteSalario = (razao: number): number => clamp(Math.round((razao - 0.55) / 0.3 * 100), 0, 100);

/* ---------- fórmula de happiness ---------- */
export interface Happiness {
  salary: number;      // 0..100
  years: number;
  structure: number;
  situation: number;
  lealdade: number;    // +10 em renovações
  total: number;       // 0..100
}
export function negotiationHappiness(
  p: Player, o: ContractOffer, inflacao: number, opts?: { lealdade?: boolean; palavra?: number },
): Happiness {
  const exp = calcExpectations(p, inflacao);
  const mv = exp.aav;

  // salário: +10% = 100 · no valor = 70 · -10% = 40 (linear, clamp)
  const ratio = mv > 0 ? (o.base + valorPercebido(p, o.incentivo) - custoSaida(o)) / mv : 2;
  const salary = clamp(Math.round(70 + (ratio - 1) * 300), 0, 100);

  // duração: exato = 100 · ±1 = 70 · ±2 = 40 · além = 10
  const diff = Math.abs(o.years - exp.anos);
  const years = diff === 0 ? 100 : diff === 1 ? 70 : diff === 2 ? 40 : 10;

  // estrutura: match = 100 · balanced intermediário = 70 · mismatch = 40
  const structure = o.structure === exp.structure
    ? 100
    : (o.structure === 'BALANCED' || exp.structure === 'BALANCED') ? 70 : 40;

  // situação: último ano = 90 (alavancagem) · estrela = 60 · normal = 75
  const situation = p.contrato <= 1 ? 90 : p.ovr >= 85 ? 60 : 75;

  const lealdade = opts?.lealdade ? lealdadeDe(p) : 0;
  const atrito = Math.round((p.atrito ?? 0) / 4);   // multas de holdout azedam a relação com o agente
  const total = Math.min(limiteSalario(ratio), clamp(Math.round(
    salary * 0.40 + years * 0.20 + structure * 0.20 + situation * 0.20 + lealdade + ajusteSalario(p, salary) + (opts?.palavra ?? 0) - atrito,
  ), 0, 100));

  return { salary, years, structure, situation, lealdade, total };
}

export function happinessVerdict(total: number): { label: string; tone: 'good' | 'mid' | 'bad' } {
  if (total >= 70) return { label: 'Provável aceite', tone: 'good' };
  if (total >= 40) return { label: 'Na corda bamba', tone: 'mid' };
  return { label: 'Agente vai recusar', tone: 'bad' };
}

/* ---------- regras especiais ---------- */
/** Holdout: último ano de contrato + happiness-baseline < 40% → recusa jogar. */
/** Contrato de novato: só pode ser estendido depois de 3 temporadas completas, então não faz holdout antes. Devolve a temporada que falta terminar para a extensão abrir, ou null se já pode. */
const novatoAte = (p: Player, temporada?: number): number | null => temporada && p.draft && !p.opcao5 && temporada - p.draft.ano < 3 ? p.draft.ano + 2 : null;
/** O mesmo, hoje: na offseason a temporada que acabou já conta, como na NFL. */
export const novatoHoje = (s: Pick<GameState, 'settings'>, p: Player) => novatoAte(p, s.settings.temporada + (s.settings.fase === 'OFF' ? 1 : 0));
const novato = (p: Player, temporada?: number) => novatoAte(p, temporada) !== null;
const comPacto = (p: Player, temporada?: number) => p.pacto != null && (temporada == null || p.pacto >= temporada);

export function shouldHoldout(p: Player, inflacao: number, temporada?: number): boolean {
  if (comPacto(p, temporada) || p.contrato !== 1 || p.tag || p.holdout || p.holdin || novato(p, temporada)) return false;
  if (p.ovr < 78) return false; // só jogadores relevantes pressionam
  const mv = baseMarketValue(p.ovr, mercadoDe(p), p.idade, inflacao);
  const ratio = mv > 0 ? p.salario / mv : 1;
  // salário bem abaixo do mercado (20%+) → happiness-baseline < 40%
  return ratio < 0.8;
}

/** Extensão assinada com a temporada em andamento: o contrato atual segue até acabar e
 *  os anos novos entram depois dele (como na NFL), sem pesar no cap deste ano. */
export function extensaoAdiada(fase: string, atual?: PlayerContract): boolean {
  return fase !== 'OFF' && !!atual && atual.capHits.length >= 1;
}

export function comporExtensao(atual: PlayerContract, novo: PlayerContract): PlayerContract {
  const restam = atual.capHits.length;
  const gAtual = atual.guaranteedSalaryByYear ?? atual.capHits.map(() => 0);
  const gNovo = novo.guaranteedSalaryByYear ?? novo.capHits.map(() => 0);
  const bonusAtual = atual.bonusRemaining ?? 0;
  const guaranteedSalaryByYear = [...gAtual, ...gNovo];
  const bonusRemaining = Math.round((bonusAtual + novo.bonus) * 10) / 10;
  return {
    ...novo,
    years: restam + novo.capHits.length,
    total: Math.round((atual.capHits.reduce((a, b) => a + b, 0) + novo.total) * 10) / 10,
    capHits: [...atual.capHits, ...novo.capHits],
    guaranteedSalaryByYear,
    bonusRemaining,
    bonusPerYear: restam === 1 ? bonusAtual : atual.bonusPerYear ?? 0,
    bonusPerYearApos: { anos: restam, valor: novo.bonusPerYear ?? novo.bonus / Math.max(1, novo.capHits.length) },
    guaranteed: Math.round((bonusRemaining + guaranteedSalaryByYear.reduce((a, b) => a + b, 0)) * 10) / 10,
    saidaApos: novo.saidaApos != null ? novo.saidaApos + restam : undefined,
    restructured: false,
  };
}

/** Hold-in: gatilho mais brando (titular mal pago, sem ser estrela) — aparece, mas não treina. */
export function shouldHoldin(p: Player, inflacao: number, temporada?: number): boolean {
  if (comPacto(p, temporada) || p.contrato !== 1 || p.tag || p.holdout || p.holdin || novato(p, temporada)) return false;
  if (p.ovr < 74) return false;
  const mv = baseMarketValue(p.ovr, mercadoDe(p), p.idade, inflacao);
  return mv > 0 && p.salario / mv < 0.88;
}

/** Risco de holdout na próxima offseason: entra no último ano mal pago (mesma regra de shouldHoldout).
 *  O impasse nasce no fim desta temporada, então quem ainda está preso ao contrato de novato não entra.
 *  Devolve o quanto o salário está abaixo do mercado (0..1), ou null se não há risco. */
export function riscoHoldout(p: Player, inflacao: number, temporada?: number): { gap: number; mercado: number } | null {
  if (comPacto(p, temporada == null ? undefined : temporada + 1) || p.contrato !== 2 || p.tag || p.holdout || p.ovr < 77 || novato(p, temporada)) return null;
  const mv = baseMarketValue(p.ovr, mercadoDe(p), p.idade, inflacao * 1.04);
  const ratio = mv > 0 ? p.salario / mv : 1;
  return ratio < 0.8 ? { gap: 1 - ratio, mercado: mv } : null;
}

/** Franchise Tag: 1 ano, salário médio dos top 5 da posição na liga. */
export function franchiseTagValue(pos: Pos, allPlayers: Player[]): number {
  const top = allPlayers
    .filter(p => p.pos === pos && p.teamId !== null)
    .sort((a, b) => b.salario - a.salario)
    .slice(0, 5);
  if (!top.length) return 8;
  const avg = top.reduce((s, p) => s + p.salario, 0) / top.length;
  return Math.max(8, Math.round(avg * 10) / 10);
}
export function makeTagContract(value: number): PlayerContract {
  return makeContract({ years: 1, base: value, bonus: 0, structure: 'BALANCED' });
}

/** Corte pós-1º de junho: parte do custo agora, parte no ano seguinte. */
export function junhoSplit(p: Player) {
  const total = deadCapIfCut(p, 0);
  const prox = deadCapIfCut(p, 1);
  return { total, agora: Math.round((total - prox) * 10) / 10, prox };
}
