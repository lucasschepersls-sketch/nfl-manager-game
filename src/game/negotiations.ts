/* ============================================================
 * Negociações de contrato — jogadores e comissão técnica.
 * Fórmula de felicidade: salário (40) + duração (20) +
 * situação/momento (25) + moral/lealdade (15). Aceitação segue
 * o % com ±10 de personalidade.
 * ============================================================ */

import { ajusteSalario } from './personalidade';
import { valorPercebido } from './incentivos';
import type { ContractOffer, Player, Pos, Staff } from './types';
import { custoSaida, limiteSalario, mercadoDe, salaryCurve, type Mercado } from './contracts';
import { Rng, clamp } from './rng';

/* ---------- valor de mercado ---------- */
export function marketValue(ovr: number, idade: number, inflacao = 1, pos?: Mercado): number {
  return Math.max(0.6, Math.round(salaryCurve(ovr, pos, idade) * inflacao * 10) / 10);
}

/** Valor anual pedido pelo staff (nível 1..5 + experiência). */
export function staffMarketValue(nivel: number, experiencia: number): number {
  return Math.round((0.6 + nivel * nivel * 0.55 + experiencia * 0.03) * 10) / 10;
}

/* ---------- expectativas ---------- */
export interface Expectations { anos: number; aav: number; }

export function playerExpectations(p: Player, inflacao = 1, emTemporada = false): Expectations {
  const estrela = p.ovr >= 85 ? 1.15 : p.ovr >= 78 ? 1.05 : 1;
  const valor = marketValue(p.ovr, p.idade, inflacao, mercadoDe(p)) * estrela;
  // com a temporada rolando, quem ficou sem time aceita contrato curto e mais barato
  if (emTemporada) return { anos: p.idade <= 27 && p.ovr >= 75 ? 2 : 1, aav: Math.max(0.9, Math.round(valor * 0.6 * 10) / 10) };
  const anos = p.idade < 25 ? 4 : p.idade <= 30 ? 3 : p.idade <= 33 ? 2 : 1;
  return { anos, aav: Math.round(valor * 10) / 10 };
}

export function staffExpectations(st: Staff): Expectations {
  const anos = st.nivel >= 4 ? 3 : 2;
  return { anos, aav: staffMarketValue(st.nivel, st.experiencia) };
}

/* ---------- felicidade (0..100) ---------- */
export interface Happiness {
  value: number;
  partes: { salario: number; duracao: number; situacao: number; moral: number; reputacao?: number };
}

function salaryScore(oferta: number, pedido: number): number {
  const r = oferta / Math.max(0.1, pedido);
  if (r >= 1.10) return 100;
  if (r >= 1.00) return 70 + (r - 1.0) * 300;
  if (r >= 0.90) return 40 + (r - 0.9) * 300;
  return clamp(40 - (0.9 - r) * 250, 0, 40);
}

function yearsScore(oferta: number, pedido: number): number {
  const d = Math.abs(oferta - pedido);
  return d === 0 ? 100 : d === 1 ? 70 : d === 2 ? 40 : 15;
}

/** Negociação com JOGADOR. */
export function playerHappiness(p: Player, o: ContractOffer, inflacao = 1, franchiseRep = 50, emTemporada = false): Happiness {
  const exp = playerExpectations(p, inflacao, emTemporada);
  const oferecido = o.base + valorPercebido(p, o.incentivo) - custoSaida(o), salario = salaryScore(oferecido, exp.aav);
  const duracao = yearsScore(o.years, exp.anos);
  // situação: último ano de contrato aceita mais fácil; estrela é exigente; sem time na temporada, quer jogar
  const situacao = emTemporada ? 92 : p.contrato <= 1 ? 90 : p.ovr >= 85 ? 60 : 75;
  // moral + bônus de assinatura ajuda
  const moral = clamp(p.moral + (o.bonus > 0 ? 8 : 0), 0, 100);
  const reputacao = clamp(Math.round((franchiseRep - 50) / 10), -3, 5);
  const atrito = Math.round((p.atrito ?? 0) / 4);
  const value = Math.round(clamp(salario * 0.40 + duracao * 0.20 + situacao * 0.25 + moral * 0.15 + reputacao + ajusteSalario(p, salario) - atrito, 0, limiteSalario(oferecido / Math.max(0.1, exp.aav))));
  return { value, partes: { salario: Math.round(salario), duracao: Math.round(duracao), situacao: Math.round(situacao), moral: Math.round(moral), reputacao } };
}

/** Negociação com TÉCNICO. */
export function staffHappiness(st: Staff, o: ContractOffer): Happiness {
  const exp = staffExpectations(st);
  const salario = salaryScore(o.base, exp.aav);
  const duracao = yearsScore(o.years, exp.anos);
  const situacao = st.contrato <= 1 ? 90 : st.nivel >= 4 ? 60 : 75;
  const moral = clamp(st.moral + (o.bonus > 0 ? 8 : 0), 0, 100);
  const value = Math.round(clamp(salario * 0.40 + duracao * 0.20 + situacao * 0.25 + moral * 0.15, 0, limiteSalario(o.base / Math.max(0.1, exp.aav))));
  return { value, partes: { salario: Math.round(salario), duracao: Math.round(duracao), situacao: Math.round(situacao), moral: Math.round(moral) } };
}

export const happinessVerdict = (v: number) =>
  v >= 75 ? 'Muito inclinado a aceitar' :
    v >= 55 ? 'Proposta competitiva' :
      v >= 40 ? 'Hesitante — quer mais' : 'Provável recusa';

export const fmtM = (v: number) => `${v <= -0.05 ? '−' : ''}$${Math.abs(v).toFixed(1).replace('.', ',')}M`;
