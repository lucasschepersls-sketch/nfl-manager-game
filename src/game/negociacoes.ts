/** O que pesou em cada recusa e o histórico das suas propostas de contrato. */
import { calcExpectations, negotiationHappiness, STRUCT_LABEL } from './contracts';
import { playerExpectations, playerHappiness } from './negotiations';
import { bonusPalavra } from './palavra';
import type { ContractOffer, ContractStructure, GameState, Player } from './types';

export interface Negociacao {
  playerId: string; nome: string; temporada: number; fase: string; semana: number;
  base: number; years: number; bonus: number; structure: ContractStructure; nota: number;
  resposta: 'recusou' | 'aceitou' | 'disputa' | 'outro';
  /** o que pesou na recusa, ou o time escolhido */
  motivos: string[];
}
const MAX = 150;
const m = (v: number) => `$${v.toFixed(1).replace('.', ',')}M`;

/** Os dois pontos que mais tiraram a vontade de assinar, do mais pesado para o mais leve. */
export function motivosRecusa(s: GameState, p: Player, o: ContractOffer, mesa: 'mercado' | 'renovacao' | 'extensao'): string[] {
  const inf = s.settings.inflacao, emTemporada = mesa === 'mercado' && s.settings.fase !== 'OFF', rep = s.teams.find(t => t.id === s.userTeam)!.reputacao;
  const exp = calcExpectations(p, inf), quer = emTemporada ? playerExpectations(p, inf, true) : exp, l: { v: number; txt: string }[] = [];
  const salario = (nota: number) => l.push({ v: (100 - nota) * 0.4, txt: o.base < quer.aav ? `salário (pede cerca de ${m(quer.aav)} por ano)` : 'salário (espera mais do que o valor de mercado)' });
  const anos = (nota: number) => { if (o.years !== quer.anos) l.push({ v: (100 - nota) * 0.2, txt: `duração (quer ${quer.anos} ano${quer.anos > 1 ? 's' : ''})` }); };
  if (mesa === 'extensao') {
    const h = negotiationHappiness(p, o, inf); salario(h.salary); anos(h.years);
    if (h.structure < 100) l.push({ v: (100 - h.structure) * 0.2, txt: `forma de pagamento (prefere ${STRUCT_LABEL[exp.structure].toLowerCase()})` });
    if (h.situation <= 60) l.push({ v: 8, txt: 'status de estrela (não tem pressa para assinar)' });
  } else {
    const h = playerHappiness(p, o, inf, rep, emTemporada).partes; salario(h.salario); anos(h.duracao);
    if (h.moral < 70) l.push({ v: (100 - h.moral) * 0.15, txt: 'moral baixa' });
    if (h.situacao <= 60) l.push({ v: 10, txt: 'status de estrela (não tem pressa para assinar)' });
    if ((h.reputacao ?? 0) < 0) l.push({ v: 4 - 2 * h.reputacao!, txt: 'reputação do clube' });
  }
  const palavra = mesa === 'mercado' ? 0 : bonusPalavra(s, p.id), atrito = (p.atrito ?? 0) / 4;
  if (palavra < 0) l.push({ v: -palavra * 1.5, txt: 'promessas que você quebrou' });
  if (atrito >= 2) l.push({ v: atrito * 1.5, txt: 'multas do holdout' });
  return l.filter(x => x.v >= 3).sort((a, b) => b.v - a.v).slice(0, 2).map(x => x.txt);
}

export function anotarNegociacao(s: GameState, p: Pick<Player, 'id' | 'nome'>, o: ContractOffer, nota: number, resposta: Negociacao['resposta'], motivos: string[] = []) {
  s.negociacoes = [{ playerId: p.id, nome: p.nome, temporada: s.settings.temporada, fase: s.settings.fase, semana: s.settings.semana,
    base: o.base, years: o.years, bonus: o.bonus, structure: o.structure, nota: Math.round(nota), resposta, motivos }, ...(s.negociacoes ?? [])].slice(0, MAX);
}
export const negociacoesCom = (s: GameState, playerId: string) => (s.negociacoes ?? []).filter(n => n.playerId === playerId);
/** O que pesou na última recusa desta pessoa. */
export const ultimaRecusa = (s: GameState, playerId: string) => negociacoesCom(s, playerId).find(n => n.resposta === 'recusou')?.motivos ?? [];
