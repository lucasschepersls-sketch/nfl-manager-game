/** Posição sem ninguém saudável: sempre há um veterano sem clube que assina pelo salário mínimo. */
import { colocarNoIr, podeIr } from './injuries';
import { dispensaveis } from './excesso';
import { notify } from './messaging';
import { escalaveis } from './poupar';
import { replacementPlayer } from './replacement';
import { capHitOf, releasePlayer, teamById } from './season';
import { deadCapIfCut } from './contracts';
import { addEvento } from './eventos';
import { qtd } from './texto';
import { newSeed, Rng } from './rng';
import type { GameState, Player, Pos } from './types';

/** Sem uma destas não dá para jogar de verdade: a comissão cobre sozinha antes do jogo. */
const ESSENCIAIS: Pos[] = ['QB', 'K', 'P'];
/** Mínimo saudável sem clube durante a temporada, para sempre haver com quem conversar. */
const MERCADO: Partial<Record<Pos, number>> = { QB: 3, K: 2, P: 2 };

const ativos = (s: GameState, teamId: string) => s.players.filter(p => p.teamId === teamId && p.status !== 'PS' && p.status !== 'IR');
/** Quem pode entrar em campo hoje na posição. */
export const prontos = (s: GameState, teamId: string, pos: Pos) => escalaveis(s, teamId).filter(p => p.pos === pos && p.status !== 'PS' && p.status !== 'IR' && p.lesao === 0 && !p.holdout);
export const semNinguem = (s: GameState, teamId: string): Pos[] => ESSENCIAIS.filter(pos => !prontos(s, teamId, pos).length);

/** Abre uma vaga nos 53: primeiro o IR, depois o reserva que menos faz falta. Devolve o que fez. */
function abrirVagaUsuario(s: GameState, pos: Pos): string | null {
  if (ativos(s, s.userTeam).length < 53) return '';
  const machucado = ativos(s, s.userTeam).filter(podeIr).sort((a, b) => Number(b.pos === pos) - Number(a.pos === pos) || b.lesao - a.lesao)[0];
  if (machucado && colocarNoIr(s, machucado.id).ok) return `${machucado.nome} foi para o IR e abriu a vaga`;
  const sai = dispensaveis(s).find(d => d.p.pos !== pos && !d.p.tag && !ESSENCIAIS.includes(d.p.pos));
  if (!sai) return null;
  if (sai.saida === 'ps') { sai.p.status = 'PS'; return `${sai.p.nome} foi para o practice squad e abriu a vaga`; }
  return releasePlayer(s, sai.p.id).ok ? `${sai.p.nome} foi dispensado e abriu a vaga` : null;
}
/** Times da IA: sai o reserva mais fraco de uma posição com sobra. */
function abrirVagaIA(s: GameState, teamId: string, pos: Pos): boolean {
  const l = ativos(s, teamId); if (l.length < 53) return true;
  const sai = l.filter(p => p.status === 'RES' && !p.tag && p.pos !== pos && !ESSENCIAIS.includes(p.pos)).sort((a, b) => a.ovr - b.ovr)[0];
  if (!sai) return false;
  const t = teamById(s, teamId); t.deadCap = Math.round(((t.deadCap ?? 0) + Math.min(deadCapIfCut(sai), capHitOf(sai))) * 10) / 10;
  s.players = s.players.filter(p => p !== sai); sai.teamId = null; sai.status = 'RES'; sai.origem = teamId; s.faPool.push(sai);
  return true;
}

/** Traz alguém para a posição: do practice squad ou um veterano pelo mínimo, por um ano. */
export function contratarUrgencia(s: GameState, teamId: string, pos: Pos): { ok: boolean; msg: string; p?: Player } {
  if (s.settings.fase === 'OFF') return { ok: false, msg: 'Só durante a temporada.' };
  const meu = teamId === s.userTeam, ps = s.players.filter(p => p.teamId === teamId && p.status === 'PS' && p.pos === pos && p.lesao === 0).sort((a, b) => b.ovr - a.ovr)[0];
  const vaga = meu ? abrirVagaUsuario(s, pos) : abrirVagaIA(s, teamId, pos) ? '' : null;
  if (vaga === null) return { ok: false, msg: 'Não há vaga no elenco: dispense alguém primeiro.' };
  const p = ps ?? replacementPlayer(pos, new Rng(newSeed()));
  if (!ps) { p.teamId = teamId; s.players.push(p); addEvento(p, s.settings.temporada, `Assina com ${teamById(s, teamId).sigla} · salário mínimo por 1 ano`); }
  p.status = 'RES';   // o depth chart promove antes do jogo e devolve a vaga quando o titular sarar
  const como = ps ? `${p.nome} (${pos}, OVR ${p.ovr}) sobe do practice squad` : `${p.nome} (${pos}, OVR ${p.ovr}) assina por 1 ano pelo salário mínimo`;
  return { ok: true, p, msg: `${como}.${vaga ? ` ${vaga}.` : ''}` };
}

/** Antes do seu jogo: ninguém entra em campo sem QB, K ou P. Devolve se mexeu no elenco. */
export function cobrirAntesDoJogo(s: GameState): boolean {
  const feitas = semNinguem(s, s.userTeam).map(pos => ({ pos, r: contratarUrgencia(s, s.userTeam, pos) })).filter(x => x.r.ok);
  if (feitas.length) notify(s, {
    category: 'front_office', priority: 'normal', sender: 'Diretoria de elenco', senderIcon: '📞',
    subject: `Reforço de emergência: ${feitas.map(x => x.pos).join(', ')}`,
    body: `Não havia ninguém saudável em ${qtd(feitas.length, 'posição', 'posições')}, então a comissão resolveu antes do jogo.\n\n${feitas.map(x => x.r.msg).join('\n')}`,
  });
  return feitas.length > 0;
}

/** Toda semana: os times da IA cobrem as mesmas vagas e o mercado mantém opções nas posições que não têm substituto. */
export function semanaDeUrgencia(s: GameState, rng: Rng) {
  for (const t of s.teams) if (t.id !== s.userTeam) for (const pos of semNinguem(s, t.id)) contratarUrgencia(s, t.id, pos);
  for (const [pos, n] of Object.entries(MERCADO) as [Pos, number][])
    for (let i = s.faPool.filter(p => p.pos === pos && !p.lesao && !p.waiver).length; i < n; i++) { const p = replacementPlayer(pos, rng); p.contrato = 0; s.faPool.push(p); }
}
