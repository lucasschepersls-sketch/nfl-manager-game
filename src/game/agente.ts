/**
 * Contrapropostas dos agentes. Quando o jogador recusa uma renovação ou extensão, o agente devolve
 * uma proposta concreta (aceite e está fechado). Ela vale até o fim da fase/semana. Na 3ª recusa,
 * o jogador perde a paciência: na offseason vai testar o mercado; na temporada, encerra as conversas.
 */
import type { ContractOffer, GameState, Player } from './types';
import { fmtM, negotiateContract, pendenteDoUsuario, signFAWithOffer } from './season';

export const MAX_TENTATIVAS = 3;
export interface Contraproposta { playerId: string; nome: string; offer: ContractOffer; tentativas: number; chave: string; renovacao: boolean }

export const chaveMomento = (s: GameState) => `${s.settings.temporada}-${s.settings.fase}-${s.settings.fase === 'OFF' ? s.offPhase ?? 1 : s.settings.semana}`;

export function contrapropostasAtivas(s: GameState): Contraproposta[] {
  const k = chaveMomento(s);
  return (s.contrapropostas ?? []).filter(c => c.chave === k);
}

export function registrarRecusa(s: GameState, p: Player, contra: ContractOffer, felicidade: number, motivos: string[] = []): { ok: boolean; msg: string; mudou: true } {
  const k = chaveMomento(s);
  const renovacao = !p.teamId;
  const lista = (s.contrapropostas ?? []).filter(c => c.chave === k);
  const ant = lista.find(c => c.playerId === p.id);
  const tentativas = (ant?.tentativas ?? 0) + 1;
  const resto = lista.filter(c => c.playerId !== p.id);
  if (tentativas >= MAX_TENTATIVAS) {
    s.contrapropostas = resto;
    if (renovacao) { p.testaMercado = s.settings.temporada; return { ok: false, mudou: true, msg: `${p.nome} recusou pela ${tentativas}ª vez e vai testar o mercado. Agora só na free agency, disputando com os outros times.` }; }
    p.semExtensao = s.settings.temporada; p.moral = Math.max(25, p.moral - 6);
    return { ok: false, mudou: true, msg: `${p.nome} recusou pela ${tentativas}ª vez e encerrou as conversas até o fim da temporada.` };
  }
  s.contrapropostas = [...resto, { playerId: p.id, nome: p.nome, offer: contra, tentativas, chave: k, renovacao }];
  return { ok: false, mudou: true, msg: `${p.nome} recusou (${felicidade}%)${motivos.length ? `. Pesou: ${motivos.join('; ')}` : ''}. Contraproposta do agente: ${fmtM(contra.base)}/ano por ${contra.years} ano(s). Restam ${MAX_TENTATIVAS - tentativas} tentativa(s).` };
}

export function aceitarContraproposta(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const c = contrapropostasAtivas(s).find(x => x.playerId === playerId);
  if (!c) return { ok: false, msg: 'A contraproposta expirou.' };
  s.contrapropostas = (s.contrapropostas ?? []).filter(x => x !== c);
  if (c.renovacao) {
    const p = s.faPool.find(x => x.id === playerId);
    if (!p || !pendenteDoUsuario(s, p)) return { ok: false, msg: 'Fora do prazo de renovação.' };
    return signFAWithOffer(s, p, c.offer, true);
  }
  return negotiateContract(s, playerId, c.offer, true);
}

export function recusarContraproposta(s: GameState, playerId: string): { ok: boolean; msg: string } {
  s.contrapropostas = (s.contrapropostas ?? []).filter(x => x.playerId !== playerId);
  return { ok: true, msg: 'Contraproposta descartada.' };
}
