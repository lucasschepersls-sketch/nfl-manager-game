/**
 * Assistente: a comissão técnica cuida das tarefas da semana que você não quiser fazer.
 * Só preenche o que está em aberto; quando você mexe numa tarefa, ela volta a ser sua.
 */
import type { GameState } from './types';
import { segurarVestiario } from './dificuldade';
import { fillStarterHoles, melhorarTitulares } from './formations';
import { planoIA } from './training';
import { ajustarEstilosDoTime } from './coordinators';
import { capitaesPorUnidade, definirCapitao, derrotasSeguidas, sugestaoCapitaes } from './capitaes';
import { UNIDADES } from './unidades';
import { alternarFoco, focosAtivos, focoDefensivo } from './gameplan';
import { lockerTalk, weekKey } from './locker';
import { discursar, opcoesDiscurso } from './discurso';
import { newSeed, Rng } from './rng';

const MORAL_EM_DIA = 62;

export type Tarefa = 'titulares' | 'treino' | 'plano' | 'vestiario' | 'capitaes';
export const TAREFAS: Record<Tarefa, { label: string; desc: string; assumiu: string }> = {
  titulares: { label: 'Titulares', desc: 'Escala os melhores saudáveis de cada posição antes do jogo.', assumiu: 'a escalação' },
  treino: { label: 'Treino', desc: 'Escolhe foco, jovens do plano individual e o estilo dos coordenadores.', assumiu: 'o treino e os coordenadores' },
  plano: { label: 'Plano de jogo', desc: 'Escolhe um foco de defesa contra o adversário. O segundo foco fica para você.', assumiu: 'o plano de jogo' },
  vestiario: { label: 'Vestiário', desc: 'Conversa com o grupo quando a moral cai e chama um capitão para falar nos jogos grandes.', assumiu: 'as conversas do vestiário' },
  capitaes: { label: 'Capitães', desc: 'Nomeia quem falta em cada unidade.', assumiu: 'a escolha dos capitães' },
};
export const LISTA_TAREFAS = Object.keys(TAREFAS) as Tarefa[];
export type Assistente = Partial<Record<Tarefa, boolean>>;
export const assistenteCompleto = (): Assistente => Object.fromEntries(LISTA_TAREFAS.map(t => [t, true]));
export const assistenteFaz = (s: GameState, t: Tarefa) => !!s.assistente?.[t];

/** Roda antes de cada jogo do usuário, sobre uma cópia do jogo. */
export function prepararSemana(s: GameState): boolean {
  const { fase } = s.settings; let mexeu = false;
  if (fase === 'OFF') return false;
  const jogo = s.matches.find(m => !m.jogada && m.fase === fase && m.rodada === s.settings.semana && (m.casa === s.userTeam || m.fora === s.userTeam));
  if (segurarVestiario(s)) mexeu = true;
  if (s.depthAuto !== false && fillStarterHoles(s, s.userTeam)) mexeu = true;
  if (assistenteFaz(s, 'titulares') && melhorarTitulares(s, s.userTeam)) mexeu = true;
  if (assistenteFaz(s, 'treino') && fase !== 'PO') {
    const p = planoIA(s, s.userTeam);
    Object.assign(s.trainingState, { focus: p.focus, intensity: p.intensity, playersTraining: p.playersTraining, planos: { ...s.trainingState.planos, ...p.planos } });
    s.focus = p.focus; mexeu = true;
    if (s.settings.semana === 1 || s.settings.semana === 10) ajustarEstilosDoTime(s, s.userTeam);
  }
  if (assistenteFaz(s, 'capitaes') && fase !== 'PRE') {
    const atual = capitaesPorUnidade(s);
    for (const u of UNIDADES) { const p = !atual[u] && sugestaoCapitaes(s, u)[0]; if (p && definirCapitao(s, p.id, true, u).ok) mexeu = true; }
  }
  if (!jogo) return mexeu;
  if (assistenteFaz(s, 'plano') && !focosAtivos(s, s.userTeam).length) {
    // só a defesa: o segundo foco é vantagem de quem prepara o jogo pessoalmente
    alternarFoco(s, focoDefensivo(s, jogo.casa === s.userTeam ? jogo.fora : jogo.casa)); mexeu = true;
  }
  if (assistenteFaz(s, 'vestiario')) {
    const t = s.teams.find(x => x.id === s.userTeam)!;
    // só fala quando faz falta: um vestiário em dia não precisa de discurso toda semana
    if (t.vestiario !== weekKey(s) && t.moral < MORAL_EM_DIA) { lockerTalk(s, fase === 'REG' && derrotasSeguidas(s) > 0 ? 'cobrar' : 'motivar'); mexeu = true; }
    const melhor = [...opcoesDiscurso(s)].sort((a, b) => b.chance - a.chance)[0];
    if (melhor && melhor.chance >= 60 && discursar(s, melhor.unidade, new Rng(newSeed())).ok) mexeu = true;
  }
  return mexeu;
}
