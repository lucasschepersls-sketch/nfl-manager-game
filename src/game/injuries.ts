/* Lesões: contagem semanal, recaída e lista de lesionados (IR). */
import type { GameState, Player } from './types';

export const IR_MIN_SEMANAS = 4;
export const IR_RETORNOS = 8;
export const RECAIDA_SEMANAS = 3;
export const RECAIDA_MULT = 1.6;

/** "por ~5 semanas", ou "pelo resto da temporada" quando não dá tempo de voltar. */
export const tempoFora = (semanas: number): string => semanas >= 20 ? 'pelo resto da temporada' : semanas === 1 ? 'por 1 semana' : `por ~${semanas} semanas`;

const SEM_PRE = 2, SEM_REG = 18, SEM_ANO = 22;   // 18 da temporada regular e 4 de playoffs
/** Não dá tempo de voltar nesta temporada: o jogador se recupera na offseason e começa a próxima saudável. */
export function soNoAnoQueVem(s: GameState, semanas: number): boolean {
  const { fase, semana } = s.settings, hoje = fase === 'PRE' ? semana - SEM_PRE : fase === 'PO' ? SEM_REG + semana : semana;
  return fase === 'OFF' || semanas >= 20 || hoje + semanas > SEM_ANO;
}
/** Prazo curto para listas e etiquetas. */
export const prazoLesao = (s: GameState, p: Pick<Player, 'lesao'>): string => soNoAnoQueVem(s, p.lesao) ? 'volta na próxima temporada' : `${p.lesao} sem.`;
/** Fim da temporada: ninguém leva lesão nem vaga na lista de lesionados para o ano seguinte, com ou sem clube. */
export function curarTodos(s: GameState) {
  for (const p of [...s.players, ...s.faPool]) {
    p.lesao = 0; p.lesaoTipo = null; p.lesaoTotal = 0; p.irAte = undefined; p.recaida = undefined;
    if (p.status === 'IR') p.status = 'RES';
  }
}
/** Saves antigos: agentes livres guardavam a lesão do ano anterior. Quem está há 6+ semanas fora sem ter jogado neste ano vem de lá. */
export function curarLesoesVelhas(s: GameState) {
  if (s.lesoesEmDia) return;
  if (s.settings.fase === 'OFF') curarTodos(s);
  else for (const p of [...s.players, ...s.faPool]) if (p.lesao >= 6 && !p.stats?.jogos) { p.lesao = 0; p.lesaoTipo = null; p.lesaoTotal = 0; }
  s.lesoesEmDia = true;
}

/** Uma semana a menos em cada lesão; quem volta de lesão longa fica 3 semanas com risco maior. */
export function tickInjuries(s: GameState) {
  for (const p of [...s.players, ...s.faPool]) {   // quem está sem clube também se recupera
    if (p.lesao > 0) {
      p.lesao--;
      if (p.lesao === 0) {
        if ((p.lesaoTotal ?? 0) >= 2) p.recaida = RECAIDA_SEMANAS;
        p.lesaoTipo = null; p.lesaoTotal = 0;
      }
    } else if (p.recaida) p.recaida = p.recaida > 1 ? p.recaida - 1 : undefined;
  }
}

export const podeIr = (p: Player) => p.status !== 'IR' && p.status !== 'PS' && p.lesao >= IR_MIN_SEMANAS;
export const podeVoltarIr = (s: GameState, p: Player) => p.status === 'IR' && p.lesao === 0 && s.settings.semana >= (p.irAte ?? 0);

export function colocarNoIr(s: GameState, id: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === id && x.teamId === s.userTeam);
  if (!p || !podeIr(p)) return { ok: false, msg: `Só vai para o IR quem fica fora por ${IR_MIN_SEMANAS}+ semanas.` };
  p.status = 'IR'; p.irAte = s.settings.semana + IR_MIN_SEMANAS;
  return { ok: true, msg: `${p.nome} vai para o IR e libera uma vaga no elenco ativo. Volta a partir da semana ${p.irAte}.` };
}

export function voltarDoIr(s: GameState, id: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === id && x.teamId === s.userTeam);
  if (!p || !podeVoltarIr(s, p)) return { ok: false, msg: 'Ainda não pode voltar do IR.' };
  const ativos = s.players.filter(x => x.teamId === s.userTeam && x.status !== 'PS' && x.status !== 'IR').length;
  if (ativos >= 53) return { ok: false, msg: 'Elenco ativo cheio (53): dispense ou mande alguém para o practice squad antes.' };
  if ((s.irRetornos ?? 0) >= IR_RETORNOS) return { ok: false, msg: `Você já usou os ${IR_RETORNOS} retornos do IR da temporada.` };
  p.status = 'RES'; p.irAte = undefined; s.irRetornos = (s.irRetornos ?? 0) + 1;
  return { ok: true, msg: `${p.nome} volta do IR (${s.irRetornos}/${IR_RETORNOS} retornos usados).` };
}
