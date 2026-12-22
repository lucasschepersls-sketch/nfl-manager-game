/**
 * Termômetro do vestiário: histórico semanal de moral dos seus jogadores e o que mexeu nela
 * (coletivas, redes, contrato, tempo de jogo).
 */
import type { GameState, Player } from './types';

export interface EventoMoral { pid: string; ano: number; semana: number; txt: string; d: number }

/** Guarda a moral da semana de cada jogador do seu elenco (últimas 8 semanas). */
export function registrarMoralSemana(s: GameState) {
  const h = (s.moralHist ??= {});
  const ids = new Set<string>();
  for (const p of s.players) {
    if (p.teamId !== s.userTeam) continue;
    ids.add(p.id);
    const l = (h[p.id] ??= []);
    l.push(p.moral);
    if (l.length > 8) l.splice(0, l.length - 8);
  }
  for (const id of Object.keys(h)) if (!ids.has(id)) delete h[id];
}

/** Pré-temporada: a moral recomeça, então a série semanal também. */
export function novaTemporadaMoral(s: GameState) { s.moralHist = {}; }

/** Anota um acontecimento que mexeu na moral de um jogador seu. */
export function anotarMoral(s: GameState, p: Player | undefined, d: number, txt: string) {
  if (!p || p.teamId !== s.userTeam) return;
  const l = (s.moralEventos ??= []);
  l.push({ pid: p.id, ano: s.settings.temporada, semana: s.settings.semana, txt, d });
  if (l.length > 150) l.splice(0, l.length - 150);
}

/** Fatores do momento que pesam na moral (derivados do estado, sem histórico). */
export function fatoresMoral(s: GameState, p: Player): string[] {
  const out: string[] = [];
  if (p.holdout) out.push('em holdout');
  if (p.contrato <= 1 && p.ovr >= 75) out.push('último ano de contrato');
  if (p.status === 'RES' && p.ovr >= 75) out.push('reserva com nota de titular');
  if (p.lesao > 0) out.push(`lesionado (${p.lesao} sem.)`);
  if (p.status === 'TIT' && p.stats.jogos >= 4 && p.moral >= 75) out.push('titular e jogando bem');
  return out;
}

export interface LinhaTermometro { p: Player; hist: number[]; tendencia: number; eventos: EventoMoral[]; post?: string; fatores: string[] }

/** Jogadores do seu elenco ordenados pelo risco: moral baixa ou caindo primeiro. */
export function termometro(s: GameState): LinhaTermometro[] {
  const ev = s.moralEventos ?? [];
  const redes = s.news.filter(n => n.rotulo === 'REDES');
  return s.players.filter(p => p.teamId === s.userTeam && p.status !== 'PS').map(p => {
    const hist = s.moralHist?.[p.id] ?? [];
    const tendencia = hist.length >= 1 ? p.moral - hist[Math.max(0, hist.length - 3)] : 0;
    const post = redes.find(n => n.texto.startsWith(p.nome + ' ('))?.texto.replace(/^.*nas redes: /, '');
    const recentes = ev.filter(e => e.pid === p.id && e.ano >= s.settings.temporada - 1).reverse();
    const eventos = recentes.filter((e, i) => recentes.findIndex(x => x.txt === e.txt) === i).slice(0, 3);
    return { p, hist: [...hist, p.moral].slice(-8), tendencia, eventos, post, fatores: fatoresMoral(s, p) };
  }).sort((a, b) => (a.p.moral + Math.min(0, a.tendencia) * 2) - (b.p.moral + Math.min(0, b.tendencia) * 2));
}
