/** Lances que mais mexeram na chance de vitória: usados no replay da sua partida e no resumo da rodada. */
import type { GameResult, LanceCampo, LiveEvent } from './types';

export interface Trecho { abre: number; fim: number; texto: string; gol: boolean; clock: number; delta: number; quarto: number }

/** Junta cada jogada ao touchdown e ao placar que ela causou e mede quanto a chance de vitória da casa mudou. */
export function trechosDaPartida(live: LiveEvent[]): Trecho[] {
  const out: Trecho[] = []; let quarto = 1, antes = 50, abre = -1;
  for (let i = 0; i < live.length; i++) {
    const e = live[i];
    if (e.kind === 'quarter') quarto = e.quarter ?? quarto;
    if (e.kind === 'end') break;
    if (abre < 0 && (e.lances || e.kind === 'turnover') && e.texto) abre = i;
    // o touchdown e o placar são eventos à parte: contam junto com a jogada que os causou
    const prox = live[i + 1];
    if (abre >= 0 && !(prox && (prox.kind === 'score' || prox.kind === 'drive_end' || /^TOUCHDOWN/.test(prox.texto)))) {
      const depois = e.winProbCasa ?? antes, textos = live.slice(abre, i + 1).filter(x => x.kind === 'play' || x.kind === 'turnover' || x.lances).flatMap(x => x.texto.split('\n'));
      const gol = textos.find(x => /^TOUCHDOWN/.test(x));
      out.push({ abre, fim: i, texto: (gol ?? textos[textos.length - 1] ?? '').replace(/^.*? — /, ''), gol: !!gol, clock: live[abre].clock, delta: depois - antes, quarto });
      antes = depois; abre = -1;
    } else if (abre < 0) antes = e.winProbCasa ?? antes;
  }
  return out;
}

/** Um lance de outro jogo da rodada, com o que o campo precisa para mostrá-lo de novo. */
export interface MomentoRodada {
  matchId: string; casa: string; fora: string; pc: number; pf: number;
  lance: LanceCampo & { lado: 'casa' | 'fora' }; texto: string; virou?: boolean;
  quarto: number; clock: number; delta: number; /** placar logo depois do lance */ placar: [number, number]; clima: string;
}

/** Os lances mais decisivos dos jogos dos outros: até dois por partida. */
export function momentosDaRodada(rs: GameResult[], userTeam: string, n = 6): MomentoRodada[] {
  const todos: MomentoRodada[] = [];
  for (const r of rs) {
    if (r.casaId === userTeam || r.foraId === userTeam) continue;
    for (const t of trechosDaPartida(r.live).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 2)) {
      // o extra point vem no mesmo trecho: o que interessa é a jogada antes dele
      const l = r.live.slice(t.abre, t.fim + 1).flatMap(e => (e.lances ?? []).map(x => ({ x, e }))).filter(({ x }) => !['xp', 'dois', 'pen'].includes(x.t)).pop();
      if (!l) continue;
      const ate = r.live.slice(0, t.fim + 1).filter(e => e.kind === 'score').pop(), linha = l.e.texto.split('\n')[l.x.ln] ?? '';
      todos.push({ matchId: r.matchId, casa: r.casaId, fora: r.foraId, pc: r.placarCasa, pf: r.placarFora, lance: { ...l.x, lado: l.e.offenseSide ?? l.e.posse ?? 'casa' },
        texto: t.gol ? t.texto : linha.replace(/^.*? — /, ''), ...(l.e.kind === 'turnover' ? { virou: true } : {}), quarto: t.quarto, clock: t.clock, delta: Math.round(t.delta), placar: [ate?.placarCasa ?? 0, ate?.placarFora ?? 0], clima: r.clima });
    }
  }
  return todos.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, n);
}

export interface JogadaMapa { papel: 'passe' | 'corrida' | 'recepcao'; de: number; ate: number; jd: number; res: 'ok' | 'td' | 'inc' | 'int' | 'fumble'; d: number; tg: number; quarto: number; clock: number }
/** Corridas, passes e recepções de cada jogador, com o ponto do campo de onde saíram e onde terminaram. */
export function mapaDeLances(live: LiveEvent[]): Map<string, JogadaMapa[]> {
  const out = new Map<string, JogadaMapa[]>(); let quarto = 1;
  const add = (id: string | undefined, j: JogadaMapa) => { if (!id) return; const l = out.get(id); if (l) l.push(j); else out.set(id, [j]); };
  for (const e of live) {
    if (e.kind === 'quarter') quarto = e.quarter ?? quarto;
    for (const l of e.lances ?? []) {
      const tipo = l.jogada?.t ?? l.t, ate = l.jogada ? Math.min(100, l.de + l.jogada.jd) : l.fim ?? l.ate, b = { de: l.de, ate, jd: ate - l.de, d: l.d, tg: l.tg, quarto, clock: e.clock };
      const res = ate >= 100 && !l.jogada ? 'td' : 'ok';
      if (tipo === 'run') add(l.q, { ...b, papel: 'corrida', res });
      else if (tipo === 'pass') { add(l.qb, { ...b, papel: 'passe', res }); add(l.q, { ...b, papel: 'recepcao', res }); }
      else if (tipo === 'inc' || tipo === 'int') add(l.qb, { ...b, ate: l.de, jd: 0, papel: 'passe', res: tipo });
    }
  }
  return out;
}
