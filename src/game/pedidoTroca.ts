/** Pedido de troca: um jogador bom e insatisfeito pede para sair e diz para onde aceita ir. */
import { modoDoTime } from './aitrades';
import { BLOCO_MAX } from './bloco';
import { guardarMagoa } from './magoas';
import { notify, publishNews } from './messaging';
import { personalidade } from './personalidade';
import { Rng, clamp } from './rng';
import { capHitOf, capUsed, fmtM, playersOf, teamById } from './season';
import { anotarMoral } from './termometro';
import { computeStandings } from './tiebreakers';
import { TRADE_DEADLINE_WEEK } from './trades';
import { TITULARES_POS } from './valor';
import type { GameState, Player } from './types';

export interface PedidoTroca { ano: number; semana: number; motivo: string; destinos: { teamId: string; motivo: string }[]; estado: 'aberto' | 'aceito' | 'negado' | 'retirado' }
const PRAZO = 2;
export const pedidoVivo = (p: Player) => p.pedidoTroca && p.pedidoTroca.estado !== 'retirado' ? p.pedidoTroca : undefined;
export const pedidosVivos = (s: GameState) => s.players.filter(p => p.teamId === s.userTeam && pedidoVivo(p)).sort((a, b) => b.ovr - a.ovr);
/** O destino está na lista do jogador? */
export const querIr = (p: Player, teamId: string) => !!pedidoVivo(p)?.destinos.some(d => d.teamId === teamId);
export const custoNegar = (p: Player) => personalidade(p) === 'explosivo' ? 12 : 8;

function destinosDe(s: GameState, p: Player): PedidoTroca['destinos'] {
  const tab = computeStandings(s), hist = new Set((p.hist ?? []).map(h => h[1])), grana = personalidade(p) === 'mercenario';
  return s.teams.filter(t => t.id !== s.userTeam && modoDoTime(s, t.id, tab) !== 'rebuild').map(t => {
    const tit = playersOf(s, t.id).filter(x => x.pos === p.pos && x.status !== 'PS' && x.status !== 'IR').sort((a, b) => b.ovr - a.ovr)[TITULARES_POS[p.pos] - 1]?.ovr ?? 0;
    const r = tab.get(t.id)!, livre = s.settings.cap - capUsed(s, t.id) - capHitOf(p), jogos = r.wins + r.losses + r.ties, bom = jogos >= 3 && r.winPct >= 0.6;
    return { teamId: t.id, ok: tit < p.ovr - 1 && livre > 0, nota: r.winPct * (jogos >= 3 ? 40 : 0) + (p.ovr - tit) * 0.8 + (hist.has(t.id) ? 15 : 0) + (grana ? Math.min(30, livre) : 0) + t.reputacao * 0.2,
      motivo: hist.has(t.id) ? 'já jogou lá' : grana && livre >= 15 ? `tem ${fmtM(livre)} livres no cap` : bom ? `briga pelo título (${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ''})` : 'seria titular' };
  }).filter(x => x.ok).sort((a, b) => b.nota - a.nota).slice(0, 3).map(({ teamId, motivo }) => ({ teamId, motivo }));
}
function encerrarMensagem(s: GameState, pid: string, fim: string) {
  const m = s.messages.find(x => x.dataPayload?.pedidoTroca === pid && x.availableActions?.length);
  if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${fim}`; }
}
const mexe = (s: GameState, p: Player, d: number, txt: string) => { p.moral = clamp(p.moral + d, 25, 95); anotarMoral(s, p, d, txt); };

/** Toda semana e a cada fase da offseason. Só um pedido espera resposta por vez. */
export function semanaDePedidosTroca(s: GameState, rng: Rng) {
  const { fase, semana, temporada } = s.settings;
  if (fase === 'PO' || s.coachFired) return;
  for (const p of s.players) {
    const pd = p.pedidoTroca; if (!pd) continue;
    if (p.teamId !== s.userTeam) { encerrarMensagem(s, p.id, 'O assunto se encerrou: ele mudou de time.'); p.pedidoTroca = undefined; continue; }
    if (pd.estado === 'retirado') { if (pd.ano < temporada - 1) p.pedidoTroca = undefined; continue; }
    if (p.moral >= 62 && semana > pd.semana) { pd.estado = 'retirado'; encerrarMensagem(s, p.id, `${p.nome} voltou atrás e quer ficar.`);
      notify(s, { category: 'front_office', priority: 'normal', sender: p.nome, senderIcon: '🤝', subject: `${p.nome} retirou o pedido de troca`, body: `As coisas melhoraram (moral ${p.moral}) e ${p.nome} quer ficar.` }); continue; }
    if (pd.estado === 'aberto' && (pd.ano !== temporada || fase === 'REG' && semana >= pd.semana + PRAZO)) { pd.estado = 'negado'; mexe(s, p, -5, 'você não respondeu ao pedido de troca'); encerrarMensagem(s, p.id, 'Você não respondeu a tempo: moral −5. O pedido continua de pé.'); }
    else if (fase === 'REG' && pd.ano === temporada && semana === TRADE_DEADLINE_WEEK + 1 && pd.estado === 'aceito') mexe(s, p, -5, 'o prazo passou e a troca não saiu');
  }
  if (fase === 'REG' && (semana < 3 || semana > TRADE_DEADLINE_WEEK - 1) || s.players.some(p => p.teamId === s.userTeam && p.pedidoTroca?.estado === 'aberto')) return;
  const p = playersOf(s, s.userTeam).filter(x => x.ovr >= 75 && x.status !== 'PS' && x.status !== 'IR' && !x.lesao && !x.tag && !x.holdout && !x.holdin && x.pos !== 'K' && x.pos !== 'P' && x.pedidoTroca?.ano !== temporada && !pedidoVivo(x)
    && !(s.promessas ?? []).some(y => y.pid === x.id) && x.moral < (x.status === 'RES' && x.ovr >= 78 ? 55 : personalidade(x) === 'explosivo' ? 50 : 45)).sort((a, b) => a.moral - b.moral || b.ovr - a.ovr)[0];
  if (!p || !rng.chance(0.35)) return;
  const destinos = destinosDe(s, p); if (!destinos.length) return;
  const r = computeStandings(s).get(s.userTeam)!, motivo = p.status === 'RES' ? 'quer ser titular' : r.wins + r.losses >= 4 && r.winPct < 0.4 ? 'quer brigar por algo ainda neste ano' : p.contrato <= 1 ? 'não vê futuro aqui sem um contrato novo' : 'perdeu a confiança no projeto';
  p.pedidoTroca = { ano: temporada, semana, motivo, destinos, estado: 'aberto' };
  publishNews(s, 'RUMOR', `${p.nome} (${p.pos}) pediu para ser trocado pelo ${teamById(s, s.userTeam).sigla}.`, { teamIds: [s.userTeam] });
  notify(s, { category: 'front_office', priority: 'urgent', sender: `Agente de ${p.nome}`, senderIcon: '🚪', subject: `${p.nome} pediu para ser trocado`,
    body: `${p.nome} (${p.pos}, OVR ${p.ovr}, moral ${p.moral}) ${motivo} e aceita ir para:\n${destinos.map(d => `• ${teamById(s, d.teamId).sigla}: ${d.motivo}`).join('\n')}\n\nProcurar uma troca: entra no bloco sem perder moral, e esses times ligam primeiro.\nNegar: moral −${custoNegar(p)} e química −1.\nPara outro time, ele sai magoado e vale 10% menos. Se a moral dele passar de 62, o pedido cai.`,
    dataPayload: { pedidoTroca: p.id }, availableActions: [{ id: 'pt_sim', label: 'Procurar uma troca', kind: 'pedido_troca', playerId: p.id, segurar: false }, { id: 'pt_nao', label: 'Negar', kind: 'pedido_troca', playerId: p.id, segurar: true }] });
}

export function responderPedido(s: GameState, pid: string, negar: boolean): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === pid && x.teamId === s.userTeam), pd = p && pedidoVivo(p);
  if (!p || !pd || pd.estado === 'aceito') return { ok: false, msg: 'Esse pedido não está mais na mesa.' };
  if (negar) {
    if (pd.estado === 'negado') return { ok: false, msg: 'Você já negou esse pedido.' };
    pd.estado = 'negado'; mexe(s, p, -custoNegar(p), 'você negou o pedido de troca');
    const t = teamById(s, s.userTeam); t.quimica = Math.max(0, t.quimica - 1);
    encerrarMensagem(s, pid, 'Você negou o pedido.');
    return { ok: true, msg: `${p.nome} fica, contrariado: moral −${custoNegar(p)}.` };
  }
  const l = s.blocoTrocas ?? [];
  if (!l.includes(pid)) { if (l.length >= BLOCO_MAX) return { ok: false, msg: `O bloco comporta ${BLOCO_MAX} jogadores: tire alguém antes.` }; s.blocoTrocas = [...l, pid]; }
  if (pd.estado === 'aberto') mexe(s, p, 4, 'você aceitou procurar uma troca');
  pd.estado = 'aceito'; p.anunciado = s.settings.temporada; encerrarMensagem(s, pid, 'Você aceitou procurar uma troca.');
  return { ok: true, msg: `${p.nome} está no bloco de trocas. As ofertas chegam ao avançar a semana.` };
}

/** Na saída: satisfeito se foi para onde queria; magoado se não. */
export function aoSairDoTime(s: GameState, p: Player, para: string) {
  const pd = pedidoVivo(p), foi = querIr(p, para);
  if (pd) encerrarMensagem(s, p.id, `Trocado para o ${teamById(s, para).sigla}.`);
  if (foi) p.moral = clamp(Math.max(p.moral, 74), 30, 95);
  else if (pd || p.moral < 55) guardarMagoa(s, p, pd ? 'trocado para onde não queria' : 'trocado insatisfeito');
  p.pedidoTroca = undefined;
}
