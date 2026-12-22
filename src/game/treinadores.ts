/** Mentor que se aposenta pode virar treinador da posição na sua comissão. */
import type { GameState, Player } from './types';
import { notify, publishNews } from './messaging';
import { personalidade } from './personalidade';

export const MAX_TREINADORES = 2;
export const CUSTO_TREINADOR = 1;
export interface TreinadorPosicao { playerId: string; nome: string; pos: Player['pos']; teamId: string; desde: number; bonus: number }

export const treinadores = (s: GameState) => (s.treinadores ?? []).filter(t => t.teamId === s.userTeam);
/** Multiplicador do treino para jovens (até 24 anos) da posição. */
export function bonusTreinador(s: GameState, p: Player): number {
  if (p.idade > 24 || p.teamId !== s.userTeam) return 1;
  return 1 + (treinadores(s).find(t => t.pos === p.pos)?.bonus ?? 0);
}

/** Na aposentadoria de quem já foi mentor no seu time: ele se oferece para a comissão. */
export function oferecerTreinador(s: GameState, p: Player) {
  if (p.teamId !== s.userTeam || s.coachFired) return;
  if (!s.jaMentor?.includes(p.id) && !s.mentorias?.some(m => m.mentor === p.id)) return;
  const bonus = personalidade(p) === 'lider' ? 0.3 : 0.2;
  (s.propostasTreinador ??= []).push({ playerId: p.id, nome: p.nome, pos: p.pos, teamId: s.userTeam, desde: s.settings.temporada + 1, bonus });
  notify(s, {
    category: 'front_office', sender: p.nome, senderIcon: '🎓', priority: 'normal',
    subject: `${p.nome} se aposenta e quer ser treinador`,
    body: `${p.nome} pendurou as chuteiras depois de orientar os jovens do elenco e quer continuar no clube como treinador de ${p.pos}.\n\n`
      + `• Contratar: $${CUSTO_TREINADOR.toFixed(1)}M agora e a cada temporada. Os ${p.pos} de até 24 anos evoluem ${Math.round(bonus * 100)}% mais nos treinos.\n• Agradecer: ele segue a vida longe do futebol.\n\nO limite é de ${MAX_TREINADORES} treinadores, um por posição. A resposta vale até a pré-temporada.`,
    dataPayload: { treinador: p.id },
    availableActions: [
      { id: 'tr_sim', label: `Contratar ($${CUSTO_TREINADOR.toFixed(1)}M)`, kind: 'treinador', playerId: p.id, segurar: true },
      { id: 'tr_nao', label: 'Agradecer', kind: 'treinador', playerId: p.id, segurar: false },
    ],
  });
}

function encerrar(s: GameState, pid: string, fim: string) {
  s.propostasTreinador = (s.propostasTreinador ?? []).filter(x => x.playerId !== pid);
  const m = s.messages.find(x => x.dataPayload?.treinador === pid && x.availableActions?.length);
  if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${fim}`; }
}

export function responderTreinador(s: GameState, pid: string, contratar: boolean): { ok: boolean; msg: string } {
  const p = (s.propostasTreinador ?? []).find(x => x.playerId === pid && x.teamId === s.userTeam);
  if (!p) return { ok: false, msg: 'Essa proposta já se encerrou.' };
  if (!contratar) { encerrar(s, pid, 'Você agradeceu, e ele seguiu a vida.'); return { ok: true, msg: `${p.nome} se despede do clube.` }; }
  const atuais = treinadores(s), t = s.teams.find(x => x.id === s.userTeam)!;
  if (atuais.some(x => x.pos === p.pos)) return { ok: false, msg: `Você já tem um treinador de ${p.pos}. Dispense-o em Comissão antes.` };
  if (atuais.length >= MAX_TREINADORES) return { ok: false, msg: `O limite é de ${MAX_TREINADORES} treinadores. Dispense um em Comissão antes.` };
  if (t.dinheiro < CUSTO_TREINADOR) return { ok: false, msg: 'Caixa insuficiente.' };
  t.dinheiro = Math.round((t.dinheiro - CUSTO_TREINADOR) * 100) / 100;
  (s.treinadores ??= []).push(p);
  const msg = `${p.nome} é o novo treinador de ${p.pos}: jovens da posição evoluem +${Math.round(p.bonus * 100)}%.`;
  encerrar(s, pid, msg);
  publishNews(s, 'COMISSÃO', `${p.nome} troca a camisa pela prancheta e vira treinador de ${p.pos} do ${t.sigla}.`, { teamIds: [t.id] });
  return { ok: true, msg };
}
export function dispensarTreinador(s: GameState, pid: string): { ok: boolean; msg: string } {
  const t = treinadores(s).find(x => x.playerId === pid);
  if (!t) return { ok: false, msg: 'Esse treinador já saiu.' };
  s.treinadores = s.treinadores!.filter(x => x !== t);
  return { ok: true, msg: `${t.nome} deixou a comissão.` };
}

/** Pré-temporada: propostas vencem e os treinadores contratados em anos anteriores recebem. */
export function virarAnoTreinadores(s: GameState) {
  for (const x of [...(s.propostasTreinador ?? [])]) encerrar(s, x.playerId, 'Sem resposta até a pré-temporada, ele aceitou outra vida.');
  const t = s.teams.find(x => x.id === s.userTeam)!;
  s.treinadores = treinadores(s);   // quem ficou em um clube anterior não acompanha você
  const n = s.treinadores.filter(x => x.desde < s.settings.temporada).length;
  t.dinheiro = Math.round((t.dinheiro - n * CUSTO_TREINADOR) * 100) / 100;
}
