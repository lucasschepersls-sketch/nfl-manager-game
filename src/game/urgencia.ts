/** Posição sem ninguém saudável: sempre há um veterano sem clube que assina pelo salário mínimo. */
import { colocarNoIr, podeIr } from './injuries';
import { dispensaveis } from './excesso';
import { notify } from './messaging';
import { escalaveis } from './poupar';
import { replacementPlayer } from './replacement';
import { capHitOf, enforceCapCompliance, releasePlayer, teamById } from './season';
import { deadCapIfCut } from './contracts';
import { addEvento } from './eventos';
import { newSeed, Rng } from './rng';
import type { GameState, Player, Pos } from './types';

/** O mínimo para entrar em campo: abaixo disso alguém é contratado sozinho antes do jogo. */
export const MINIMO: Record<Pos, number> = { QB: 1, RB: 1, WR: 2, TE: 1, OL: 5, DL: 3, LB: 2, CB: 2, S: 2, K: 1, P: 1 };
/** Posições com poucos jogadores no elenco: ninguém sai delas para abrir vaga. */
const ESSENCIAIS: Pos[] = ['QB', 'K', 'P'];
/** Mínimo saudável sem clube durante a temporada, para sempre haver com quem conversar. */
const MERCADO: Partial<Record<Pos, number>> = { QB: 3, K: 2, P: 2 };

const ativos = (s: GameState, teamId: string) => s.players.filter(p => p.teamId === teamId && p.status !== 'PS' && p.status !== 'IR');
/** Quem pode entrar em campo hoje na posição. */
export const prontos = (s: GameState, teamId: string, pos: Pos) => escalaveis(s, teamId).filter(p => p.pos === pos && p.status !== 'PS' && p.status !== 'IR' && p.lesao === 0 && !p.holdout);
/** Uma entrada por vaga que falta. */
const faltando = (s: GameState, teamId: string): Pos[] => (Object.entries(MINIMO) as [Pos, number][]).flatMap(([pos, n]) => Array<Pos>(Math.max(0, n - prontos(s, teamId, pos).length)).fill(pos));

/** Abre uma vaga nos 53: primeiro o IR, depois o reserva que menos faz falta. Devolve o que fez. */
function abrirVagaUsuario(s: GameState, pos: Pos): string | null {
  if (ativos(s, s.userTeam).length < 53) return '';
  const machucado = ativos(s, s.userTeam).filter(podeIr).sort((a, b) => Number(b.pos === pos) - Number(a.pos === pos) || b.lesao - a.lesao)[0];
  if (machucado && colocarNoIr(s, machucado.id).ok) return `${machucado.nome} foi para o IR e abriu a vaga`;
  const sai = dispensaveis(s).find(d => d.p.pos !== pos && !d.p.tag && !ESSENCIAIS.includes(d.p.pos) && (d.p.lesao > 0 || prontos(s, s.userTeam, d.p.pos).length > MINIMO[d.p.pos]));
  if (!sai) return null;
  if (sai.saida === 'ps') { sai.p.status = 'PS'; return `${sai.p.nome} foi para o practice squad e abriu a vaga`; }
  return releasePlayer(s, sai.p.id).ok ? `${sai.p.nome} foi dispensado e abriu a vaga` : null;
}
/** Times da IA: sai o reserva mais fraco de uma posição com sobra. */
function abrirVagaIA(s: GameState, teamId: string, pos: Pos): boolean {
  const l = ativos(s, teamId); if (l.length < 53) return true;
  const sai = l.filter(p => p.status === 'RES' && !p.tag && p.pos !== pos && !ESSENCIAIS.includes(p.pos) && (p.lesao > 0 || prontos(s, teamId, p.pos).length > MINIMO[p.pos])).sort((a, b) => a.ovr - b.ovr)[0];
  if (!sai) return false;
  const t = teamById(s, teamId); t.deadCap = Math.round(((t.deadCap ?? 0) + Math.min(deadCapIfCut(sai), capHitOf(sai))) * 10) / 10;
  s.players = s.players.filter(p => p !== sai); sai.teamId = null; sai.status = 'RES'; sai.origem = teamId; s.faPool.push(sai);
  return true;
}

/** Traz alguém para a posição: do practice squad ou um veterano pelo mínimo, por um ano. */
export function contratarUrgencia(s: GameState, teamId: string, pos: Pos, rng = new Rng(newSeed())): { ok: boolean; msg: string; p?: Player } {
  if (s.settings.fase === 'OFF') return { ok: false, msg: 'Só durante a temporada.' };
  const meu = teamId === s.userTeam, ps = s.players.filter(p => p.teamId === teamId && p.status === 'PS' && p.pos === pos && p.lesao === 0).sort((a, b) => b.ovr - a.ovr)[0];
  const vaga = meu ? abrirVagaUsuario(s, pos) : abrirVagaIA(s, teamId, pos) ? '' : null;
  if (vaga === null) return { ok: false, msg: 'Não há vaga no elenco: dispense alguém primeiro.' };
  const p = ps ?? replacementPlayer(pos, rng);
  if (!ps) { p.teamId = teamId; p.emergencia = true; s.players.push(p); addEvento(p, s.settings.temporada, `Assina com ${teamById(s, teamId).sigla} · salário mínimo por 1 ano`); }
  p.status = 'RES';   // o depth chart promove antes do jogo e devolve a vaga quando o titular sarar
  const como = ps ? `${p.nome} (${pos}, OVR ${p.ovr}) sobe do practice squad` : `${p.nome} (${pos}, OVR ${p.ovr}) assina por 1 ano pelo salário mínimo`;
  return { ok: true, p, msg: `${como}.${vaga ? ` ${vaga}.` : ''}` };
}

/** Antes do seu jogo: ninguém entra em campo com a escalação incompleta. Devolve se mexeu no elenco. */
export function cobrirAntesDoJogo(s: GameState): boolean {
  const feitas = faltando(s, s.userTeam).map(pos => ({ pos, r: contratarUrgencia(s, s.userTeam, pos) })).filter(x => x.r.ok);
  if (feitas.length) notify(s, {
    category: 'front_office', priority: 'normal', sender: 'Diretoria de elenco', senderIcon: '📞',
    subject: `Reforço de emergência: ${[...new Set(feitas.map(x => x.pos))].join(', ')}`,
    body: `${feitas.length === 1 ? 'Faltava um jogador saudável' : `Faltavam ${feitas.length} jogadores saudáveis`} para completar a escalação, então a comissão resolveu antes do jogo.\n\n${feitas.map(x => x.r.msg).join('\n')}`,
  });
  return feitas.length > 0;
}

/** Toda semana: os times da IA cobrem as mesmas vagas e o mercado mantém opções nas posições que não têm substituto. */
export function semanaDeUrgencia(s: GameState, rng: Rng) {
  for (const t of s.teams) if (t.id !== s.userTeam) for (let volta = 0; volta < 3; volta++) {
    const l = faltando(s, t.id); if (!l.length) break;
    for (const pos of l) contratarUrgencia(s, t.id, pos, rng);
    enforceCapCompliance(s, t.id);   // o reforço também cabe no teto; se o corte abrir outra vaga, cobre de novo
  }
  for (const [pos, n] of Object.entries(MERCADO) as [Pos, number][])
    for (let i = s.faPool.filter(p => p.pos === pos && !p.lesao && !p.waiver).length; i < n; i++) { const p = replacementPlayer(pos, rng); p.contrato = 0; s.faPool.push(p); }
}
