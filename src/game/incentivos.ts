/** Incentivos por desempenho no contrato (como os "not likely to be earned" da NFL):
 *  não contam no cap ao assinar; se o jogador bater a meta, o time paga em dinheiro
 *  e o valor entra no cap da temporada seguinte. */
import type { GameState, IncentivoTipo, Player, Pos } from './types';
import { ehPressao } from './papel';
import { notify } from './messaging';
import { pushNews } from './season';

export const INCENTIVO_MAX_PCT = 0.3;   // até 30% do salário-base

const META: Partial<Record<Pos, { campo: 'py' | 'ry' | 'recYds' | 'sacks' | 'intDef' | 'tackles' | 'fgM'; alvo: number; txt: string }>> = {
  QB: { campo: 'py', alvo: 4000, txt: '4.000 jardas de passe' },
  RB: { campo: 'ry', alvo: 1000, txt: '1.000 jardas corridas' },
  WR: { campo: 'recYds', alvo: 1000, txt: '1.000 jardas recebidas' },
  TE: { campo: 'recYds', alvo: 700, txt: '700 jardas recebidas' },
  DL: { campo: 'sacks', alvo: 8, txt: '8 sacks' },
  LB: { campo: 'tackles', alvo: 100, txt: '100 tackles' },
  CB: { campo: 'intDef', alvo: 4, txt: '4 interceptações' },
  S: { campo: 'intDef', alvo: 4, txt: '4 interceptações' },
  K: { campo: 'fgM', alvo: 28, txt: '28 field goals' },
};

type Quem = Pick<Player, 'pos' | 'id' | 'pressao'>;
/** o LB de pressão é cobrado como a linha defensiva */
const metaDe = (p: Quem) => META[ehPressao(p) ? 'DL' : p.pos];

export function textoIncentivo(p: Quem, tipo: IncentivoTipo): string {
  if (tipo === 'probowl') return 'ser escolhido para o Pro Bowl';
  if (tipo === 'jogos') return 'jogar 15+ partidas';
  return metaDe(p)?.txt ?? 'jogar 15+ partidas';
}

export const tiposIncentivo = (pos: Pos): IncentivoTipo[] => META[pos] ? ['meta', 'probowl', 'jogos'] : ['probowl', 'jogos'];

/** Chance que o próprio jogador enxerga de bater a meta (eles são otimistas). */
export function chancePercebida(p: Player, tipo: IncentivoTipo): number {
  const o = p.ovr;
  const base = tipo === 'probowl' ? (o >= 88 ? 0.6 : o >= 82 ? 0.4 : o >= 76 ? 0.2 : 0.08)
    : tipo === 'jogos' ? (p.idade >= 32 ? 0.55 : 0.7)
    : (o >= 85 ? 0.6 : o >= 78 ? 0.4 : o >= 72 ? 0.25 : 0.1);
  return Math.min(0.85, base + 0.1);
}

/** Quanto o incentivo "vale" como salário aos olhos do jogador. */
export function valorPercebido(p: Player, inc?: { tipo: IncentivoTipo; valor: number }): number {
  return inc && inc.valor > 0 ? inc.valor * chancePercebida(p, inc.tipo) : 0;
}

export function bateu(s: GameState, p: Player, tipo: IncentivoTipo): boolean {
  if (tipo === 'jogos' || (tipo === 'meta' && !metaDe(p))) return p.stats.jogos >= 15;
  if (tipo === 'probowl') return s.probowl.votes.some(v => v.playerId === p.id && (v.isStarter || v.isReserve));
  const m = metaDe(p)!;
  return (p.stats[m.campo] ?? 0) >= m.alvo;
}

/** No fim da temporada: paga quem bateu (dinheiro agora, cap no ano que vem). */
export function resolverIncentivos(s: GameState) {
  const meus: string[] = [];
  for (const p of s.players) {
    const inc = p.incentivo;
    if (!inc || !p.teamId || inc.valor <= 0) continue;
    const t = s.teams.find(x => x.id === p.teamId); if (!t) continue;
    const ok = bateu(s, p, inc.tipo);
    if (ok) {
      t.dinheiro = Math.round((t.dinheiro - inc.valor) * 10) / 10;
      t.deadCapProx = Math.round(((t.deadCapProx ?? 0) + inc.valor) * 10) / 10;
    }
    if (p.teamId === s.userTeam) meus.push(`${p.nome}: ${textoIncentivo(p, inc.tipo)} — ${ok ? `bateu, recebe $${inc.valor.toFixed(1)}M (conta no cap do ano que vem)` : 'não bateu, nada a pagar'}`);
    else if (ok && inc.valor >= 3) pushNews(s, 'CONTRATOS', `${p.nome} bate incentivo (${textoIncentivo(p, inc.tipo)}) e embolsa $${inc.valor.toFixed(1)}M extras.`);
  }
  for (const p of [...s.players, ...s.faPool]) if (p.incentivo && --p.incentivo.anos <= 0) p.incentivo = undefined;
  if (meus.length) notify(s, { category: 'front_office', sender: 'Departamento de cap', senderIcon: '💼', priority: 'normal', subject: 'Incentivos da temporada', body: meus.join('\n'), availableActions: [{ id: 'goto_fin', label: 'Ver finanças', kind: 'goto', screen: 'financas' }] });
}

/** Andamento de um incentivo na temporada: valor atual, meta e projeção para 17 jogos. */
export function andamento(s: GameState, p: Player, tipo: IncentivoTipo): { atual: number; alvo: number; proj: number; status: 'batido' | 'no caminho' | 'longe' | 'votação' } {
  const jogosTime = s.matches.filter(m => m.jogada && m.fase === 'REG' && (m.casa === p.teamId || m.fora === p.teamId)).length;
  const ritmo = (v: number) => jogosTime > 0 ? Math.round(v / jogosTime * 17) : 0;
  if (tipo === 'probowl') {
    const ok = bateu(s, p, tipo);
    return { atual: ok ? 1 : 0, alvo: 1, proj: ok ? 1 : 0, status: ok ? 'batido' : 'votação' };
  }
  const m = tipo === 'meta' ? metaDe(p) : undefined;
  const atual = m ? (p.stats[m.campo] ?? 0) : p.stats.jogos;
  const alvo = m ? m.alvo : 15;
  const proj = ritmo(atual);
  return { atual, alvo, proj, status: atual >= alvo ? 'batido' : proj >= alvo ? 'no caminho' : 'longe' };
}
