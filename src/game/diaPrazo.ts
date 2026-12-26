/** Dia do prazo final (semana 9): das 10h às 16h o mercado anda de hora em hora, com trocas, rumores e ligações. */
import { aiAiTrade, aiDeadlineDeals, aiDespejoContratos, ofertasParaUsuario, rodadaPorJogador } from './aitrades';
import { ofertasBlocoAtivas, semanaDoBloco } from './bloco';
import { assinaturaGM } from './donos';
import { rumoresAtivos } from './mercadoRumores';
import { publishNews } from './messaging';
import type { Rng } from './rng';
import { teamById } from './season';
import { TRADE_DEADLINE_WEEK } from './trades';
import type { GameState } from './types';

export const HORA_ABRE = 10, HORA_FECHA = 16;
export interface EventoPrazo { hora: number; tipo: 'troca' | 'rumor' | 'oferta' | 'aviso'; txt: string; times: string[] }
export interface DiaPrazo { ano: number; hora: number; fim?: boolean; eventos: EventoPrazo[] }

const noDia = (s: GameState) => s.settings.fase === 'REG' && s.settings.semana === TRADE_DEADLINE_WEEK && !s.coachFired;
/** O dia desta temporada, em andamento ou encerrado nesta semana. */
export const diaAtual = (s: GameState) => noDia(s) && s.diaPrazo?.ano === s.settings.temporada ? s.diaPrazo : undefined;
export const podeAbrirDia = (s: GameState) => noDia(s) && s.diaPrazo?.ano !== s.settings.temporada;
/** Trocas por hora: devagar pela manhã, correria no fim. */
const RITMO: Record<number, number> = { 10: 1, 11: 0, 12: 1, 13: 1, 14: 1, 15: 2, 16: 2 };

export function abrirDia(s: GameState, rng: Rng): boolean {
  if (!podeAbrirDia(s)) return false;
  s.diaPrazo = { ano: s.settings.temporada, hora: HORA_ABRE, eventos: [] };
  hora(s, rng); return true;
}
export function avancarHora(s: GameState, rng: Rng): boolean {
  const d = diaAtual(s); if (!d || d.fim) return false;
  d.hora++; hora(s, rng);
  if (d.hora >= HORA_FECHA) fecharDia(s);
  return true;
}
function hora(s: GameState, rng: Rng) {
  const d = s.diaPrazo!, por = (tipo: EventoPrazo['tipo'], txt: string, times: string[]) => d.eventos.unshift({ hora: d.hora, tipo, txt, times });
  const antes = s.tradeLog.length, ligou = new Set([...(s.ofertasTroca ?? []), ...(s.ofertasBloco ?? [])].map(o => o.id)), max = RITMO[d.hora] ?? 1;
  if (max) { const n = aiDeadlineDeals(s, rng, max).length; if (n < max && rng.chance(0.6)) aiAiTrade(s, rng); if (d.hora === 13) aiDespejoContratos(s, rng); }
  for (const t of s.tradeLog.slice(0, s.tradeLog.length - antes).reverse()) {
    const A = teamById(s, t.a).sigla, B = teamById(s, t.b).sigla, nome = (x: string) => x.replace(/\bR(\d)\b/g, 'uma $1ª rodada').replace(' + ', ' e ');
    por('troca', t.bGives === 'espaço no cap' ? `${A} manda ${nome(t.aGives)} para ${B} e se livra do salário.` : `${B} recebe ${nome(t.aGives)} de ${A} por ${nome(t.bGives)}.`, [t.a, t.b]);
  }
  // um rumor por hora se resolve: o clube confirma o preço ou nega
  const ja = new Set(d.eventos.filter(e => e.tipo === 'rumor').map(e => e.txt)), r = rng.shuffle(rumoresAtivos(s)).find(x => ![...ja].some(e => e.includes(s.players.find(p => p.id === x.playerId)!.nome)));
  if (r && d.hora < HORA_FECHA) { const p = s.players.find(x => x.id === r.playerId)!, t = teamById(s, r.teamId);
    if (r.verdade) { r.forte = true; por('rumor', `${assinaturaGM(s, t)}, atende ligações por ${p.nome} (${p.pos}, ${p.ovr}) e pede algo como uma ${rodadaPorJogador(p)}ª rodada.`, [t.id]); }
    else { por('rumor', `${assinaturaGM(s, t)}, avisa que ${p.nome} (${p.pos}, ${p.ovr}) não sai.`, [t.id]); s.rumoresTroca = s.rumoresTroca!.filter(x => x !== r); } }
  if (d.hora < HORA_FECHA) { ofertasParaUsuario(s, rng); if (rng.chance(0.5)) semanaDoBloco(s, rng, true); }
  for (const o of [...(s.ofertasTroca ?? []), ...ofertasBlocoAtivas(s)]) if (!ligou.has(o.id)) { const p = s.players.find(x => x.id === o.playerId)!, t = teamById(s, o.teamId); por('oferta', 'tipo' in o && o.tipo === 'comprar' ? `${assinaturaGM(s, t)}, liga para oferecer ${p.nome} (${p.pos}, ${p.ovr}).` : `${assinaturaGM(s, t)}, liga por ${p.nome} (${p.pos}, ${p.ovr}).`, [t.id]); }
  if (!d.eventos.some(e => e.hora === d.hora)) por('aviso', 'Telefones tocando, nada fechado nesta hora.', []);
}
/** 16h: o mercado fecha e as ligações caem. */
export function fecharDia(s: GameState) {
  const d = diaAtual(s); if (!d || d.fim) return;
  d.hora = HORA_FECHA; d.fim = true;
  const n = d.eventos.filter(e => e.tipo === 'troca').length, minhas = s.tradeLog.filter(t => t.aceita && t.temporada === d.ano && t.semana === TRADE_DEADLINE_WEEK && t.fase === 'REG' && t.a === s.userTeam).length;
  s.ofertasTroca = []; s.ofertasBloco = []; s.contraTroca = undefined;
  d.eventos.unshift({ hora: HORA_FECHA, tipo: 'aviso', txt: `Mercado fechado: ${n} troca${n === 1 ? '' : 's'} entre os outros times e ${minhas || 'nenhuma'} sua${minhas > 1 ? 's' : ''} no dia.`, times: [] });
  publishNews(s, 'TRADE DEADLINE', `O prazo fechou com ${n + minhas} troca${n + minhas === 1 ? '' : 's'} no último dia.`);
}
