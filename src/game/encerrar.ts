/** Mensagem que ainda pede resposta quando o assunto já passou: fecha sozinha, para nenhum botão levar a nada. */
import { vaiParar } from './despedida';
import { humorDe } from './dono';
import { opcoesConversa } from './termometro';
import { disponiveis } from './retorno';
import type { GameState, Message, MessageAction } from './types';

function vale(s: GameState, m: Message, a: MessageAction): boolean {
  const meu = (id?: string) => s.players.find(p => p.id === id && p.teamId === s.userTeam);
  if (a.kind === 'despedida') { const p = meu(a.playerId); return !!p && vaiParar(s, p); }
  if (a.kind === 'conversar') { const p = meu(a.playerId); return !!p && opcoesConversa(s, p).some(o => o.id === a.opcao && o.ok); }
  if (a.kind === 'pedido_troca') return !!meu(a.playerId);
  if (a.kind === 'dono') return humorDe(s).aberta != null;
  if (a.kind === 'retorno') return s.settings.fase === 'REG' && (!a.playerId || disponiveis(s).some(r => r.p.id === a.playerId));
  if (a.kind === 'conflito') return String(m.dataPayload?.conflito ?? '').split('|').every(id => !!meu(id));
  // treino conjunto: a semana daquele adversário já foi
  const w = a.kind === 'camp' && /^cj_(\d+)$/.exec(a.id); if (w) return s.settings.fase === 'PRE' && m.season === s.settings.temporada && Number(w[1]) >= s.settings.semana;
  if (a.kind === 'camp' && a.id === 'cj_nao') return !!m.availableActions?.some(x => x !== a && vale(s, m, x));
  return true;
}
/** Devolve o mesmo jogo se não havia nada para fechar. */
export function encerrarAvisos(s: GameState): GameState {
  let mudou = false;
  const messages = s.messages.map(m => {
    const l = m.availableActions?.filter(a => vale(s, m, a)); if (!l || l.length === m.availableActions!.length) return m;
    mudou = true;
    return l.length ? { ...m, availableActions: l } : { ...m, availableActions: undefined, isRead: true, body: `${m.body}\n\nO assunto se encerrou.` };
  });
  return mudou ? { ...s, messages } : s;
}
