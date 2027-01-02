/**
 * Assistente: a comissão técnica cuida das tarefas da semana que você não quiser fazer.
 * Só preenche o que está em aberto; quando você mexe numa tarefa, ela volta a ser sua.
 */
import { podeVoltarIr, voltarDoIr } from './injuries';
import { releasePlayer } from './season';
import type { GameState } from './types';
import { segurarVestiario } from './dificuldade';
import { fillStarterHoles, melhorarTitulares } from './formations';
import { planoIA } from './training';
import { ajustarEstilosDoTime } from './coordinators';
import { capitaesPorUnidade, definirCapitao, derrotasSeguidas, sugestaoCapitaes } from './capitaes';
import { UNIDADE_INFO, UNIDADES } from './unidades';
import { alternarFoco, FOCOS, focosAtivos, focoDefensivo, motivoFoco } from './gameplan';
import { definirMentoria, MAX_MENTORIAS, mentorias, paresPossiveis } from './mentores';
import { lockerTalk, weekKey } from './locker';
import { vestiario } from './holdout';
import { conversarJogador } from './termometro';
import { resolverConflito } from './conflitos';
import { candidatosSociais, responderIndicacao } from './homemDoAno';
import type { Rng } from './rng';

const MORAL_EM_DIA = 62;

export type Tarefa = 'titulares' | 'treino' | 'plano' | 'vestiario';
export const TAREFAS: Record<Tarefa, { label: string; desc: string; assumiu: string }> = {
  titulares: { label: 'Titulares', desc: 'Escala os melhores saudáveis de cada posição antes do jogo.', assumiu: 'a escalação' },
  treino: { label: 'Treino', desc: 'Escolhe foco, jovens do plano individual, mentores e o estilo dos coordenadores.', assumiu: 'o treino e os coordenadores' },
  plano: { label: 'Plano de jogo', desc: 'Escolhe um foco de defesa contra o adversário. O segundo foco fica para você.', assumiu: 'o plano de jogo' },
  vestiario: { label: 'Vestiário', desc: 'Fala com o grupo quando o clima cai, ouve quem pede conversa, media brigas e indica o Homem do Ano. Promessas ficam com você.', assumiu: 'as conversas do vestiário' },
};
export const LISTA_TAREFAS = Object.keys(TAREFAS) as Tarefa[];
export type Assistente = Partial<Record<Tarefa, boolean>>;
export const assistenteCompleto = (): Assistente => Object.fromEntries(LISTA_TAREFAS.map(t => [t, true]));
export const assistenteFaz = (s: GameState, t: Tarefa) => !!s.assistente?.[t];

export interface RelatorioComissao { ano: number; fase: string; semana: number; itens: { tarefa: Tarefa | 'elenco'; txt: string; porque: string }[] }
const FOCO_TREINO: Record<string, string> = { FISICO: 'físico', PASSE: 'ataque aéreo', DEFESA: 'defesa', CORRIDA: 'jogo corrido' };
const nomesDe = (l: string[]) => l.length > 3 ? `${l.slice(0, 3).join(', ')} e mais ${l.length - 3}` : l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : l[0] ?? '';

/** Depois da rodada: resolve o que é rotina do vestiário para não virar mensagem à espera de resposta. Nunca promete nada em seu nome. */
export function resolverRotina(s: GameState, rng: Rng): void {
  if (!assistenteFaz(s, 'vestiario') || s.coachFired) return;
  const itens: RelatorioComissao['itens'] = [], nome = (id: string) => s.players.find(p => p.id === id)?.nome ?? '';
  const pd = s.pedidoConversa, c = s.conflito, h = s.homemDoAno;
  if (pd && conversarJogador(s, pd.pid, 'ouvir').ok) itens.push({ tarefa: 'vestiario', txt: `Ouviu ${nome(pd.pid)}`, porque: 'ele pediu uma conversa' });
  if (c) { const r = resolverConflito(s, 'mediar', rng); if (r.ok) itens.push({ tarefa: 'vestiario', txt: r.msg.replace(/\.$/, ''), porque: 'os dois se desentenderam e a comissão mediou' }); }
  if (h && h.ano === s.settings.temporada && !h.indicados[s.userTeam]) {
    const p = candidatosSociais(s, s.userTeam)[0];
    if (p && responderIndicacao(s, p.id).ok) itens.push({ tarefa: 'vestiario', txt: `Indicou ${p.nome} ao Homem do Ano`, porque: 'é quem mais faz pela comunidade' });
  }
  if (!itens.length) return;
  const r = s.relatorioComissao;
  if (r && r.ano === s.settings.temporada) r.itens.push(...itens);
  else s.relatorioComissao = { ano: s.settings.temporada, fase: s.settings.fase, semana: s.settings.semana, itens };
}

/** Roda antes de cada jogo do usuário, sobre uma cópia do jogo. */
export function prepararSemana(s: GameState): boolean {
  const { fase } = s.settings; let mexeu = false;
  if (fase === 'OFF') return false;
  const jogo = s.matches.find(m => !m.jogada && m.fase === fase && m.rodada === s.settings.semana && (m.casa === s.userTeam || m.fora === s.userTeam));
  if (segurarVestiario(s)) mexeu = true;
  const itens: RelatorioComissao['itens'] = [], anota = (tarefa: RelatorioComissao['itens'][number]['tarefa'], txt: string, porque: string) => { itens.push({ tarefa, txt, porque }); };
  const tit = () => new Map(s.players.filter(p => p.teamId === s.userTeam && p.status === 'TIT').map(p => [p.id, p]));
  // recuperado e liberado do IR: volta assim que houver vaga, no lugar de quem veio só para cobrir
  if (assistenteFaz(s, 'titulares')) for (const p of s.players.filter(x => x.teamId === s.userTeam && podeVoltarIr(s, x)).sort((a, b) => b.ovr - a.ovr)) {
    let r = voltarDoIr(s, p.id);
    if (!r.ok) { const sai = s.players.find(x => x.teamId === s.userTeam && x.pos === p.pos && x.emergencia && x.status !== 'PS' && x.status !== 'IR' && x.ovr < p.ovr); if (sai && releasePlayer(s, sai.id).ok) r = voltarDoIr(s, p.id); }
    if (r.ok) { mexeu = true; anota('titulares', `${p.nome} (${p.pos}) volta do IR`, 'está recuperado'); }
  }
  let antes = tit();
  if (s.depthAuto !== false && fillStarterHoles(s, s.userTeam)) {
    mexeu = true; const agora = tit(), entram = [...agora.values()].filter(p => !antes.has(p.id)), saem = [...antes.values()].filter(p => !agora.has(p.id));
    const cobre = entram.filter(p => p.cobre), volta = entram.filter(p => !p.cobre && saem.some(x => x.pos === p.pos && !x.lesao));
    if (volta.length) anota('elenco', `${nomesDe(volta.map(p => p.nome))} ${volta.length > 1 ? 'voltam' : 'volta'} a ser titular`, `${volta.length > 1 ? 'estão recuperados' : 'está recuperado'} da lesão`);
    const novos = entram.filter(p => !volta.includes(p)), fora = saem.filter(p => p.lesao || p.holdout);
    if (novos.length) anota('elenco', `${nomesDe(novos.map(p => `${p.nome} (${p.pos})`))} ${novos.length > 1 ? 'entram' : 'entra'} no time`, fora.length ? `${nomesDe(fora.map(p => p.nome))} ${fora.length > 1 ? 'estão' : 'está'} fora` : cobre.length ? 'o titular está machucado' : 'havia vaga aberta na posição');
    antes = agora;
  }
  if (assistenteFaz(s, 'titulares') && melhorarTitulares(s, s.userTeam)) {
    mexeu = true; const agora = tit(), entram = [...agora.values()].filter(p => !antes.has(p.id));
    for (const p of entram.slice(0, 4)) { const sai = [...antes.values()].find(x => x.pos === p.pos && !agora.has(x.id)); anota('titulares', `${p.nome} (${p.pos}) vira titular${sai ? ` no lugar de ${sai.nome}` : ''}`, sai ? `tem nota ${p.ovr} contra ${sai.ovr}` : `tem nota ${p.ovr}`); }
  }
  if (assistenteFaz(s, 'treino') && fase !== 'PO') {
    const p = planoIA(s, s.userTeam);
    Object.assign(s.trainingState, { focus: p.focus, intensity: p.intensity, playersTraining: p.playersTraining, planos: { ...s.trainingState.planos, ...p.planos } });
    s.focus = p.focus; mexeu = true;
    const alvo = p.playersTraining.map(id => s.players.find(x => x.id === id)?.nome).filter((x): x is string => !!x);
    anota('treino', `Treino de ${FOCO_TREINO[p.focus] ?? p.focus.toLowerCase()}${alvo.length ? `, com atenção a ${nomesDe(alvo)}` : ''}`, `${p.focus === 'DEFESA' ? 'a defesa está abaixo do ataque' : p.focus === 'PASSE' ? 'o ataque está abaixo da defesa' : 'ataque e defesa estão no mesmo nível'}${alvo.length ? `; ${alvo.length > 1 ? 'são os jovens' : 'é o jovem'} com mais a crescer` : ''}`);
    // forma as duplas de mentores só enquanto você não escolher as suas
    for (let k = mentorias(s).length; k < MAX_MENTORIAS && !s.mentoriasMinhas; k++) {
      const x = paresPossiveis(s)[0]; if (!x || !definirMentoria(s, x.mentor.id, x.pupilo.id, true).ok) break;
      anota('treino', `${x.mentor.nome} vira mentor de ${x.pupilo.nome} (${x.pupilo.pos})`, `o jovem tem nota ${x.pupilo.ovr} e pode chegar a ${x.pupilo.pot}`);
    }
    if (s.settings.semana === 1 || s.settings.semana === 10) {
      const est = () => s.staff.filter(x => x.teamId === s.userTeam && x.estilo).map(x => `${x.id}${x.estilo}`).join(), e0 = est();
      ajustarEstilosDoTime(s, s.userTeam); if (est() !== e0) anota('treino', 'Mudou o estilo dos coordenadores', 'o novo combina mais com o elenco');
    }
  }
  // coordenador sem estilo escolhido começa pelo que combina com o elenco, como nos outros times
  if (s.staff.some(x => x.teamId === s.userTeam && !x.estilo && (x.funcao === 'Coordenador Ofensivo' || x.funcao === 'Coordenador Defensivo'))) { ajustarEstilosDoTime(s, s.userTeam, false, true); mexeu = true; }
  // braçadeira nunca fica vaga: se você não escolheu, o grupo escolhe
  if (fase !== 'PRE') {
    const atual = capitaesPorUnidade(s);
    for (const u of UNIDADES) { const p = !atual[u] && sugestaoCapitaes(s, u)[0]; if (p && definirCapitao(s, p.id, true, u).ok) { mexeu = true; anota('elenco', `${p.nome} é capitão`, `faltava alguém na unidade (${UNIDADE_INFO[u].label.toLowerCase()})`); } }
  }
  const fecha = () => { if (itens.length || jogo) s.relatorioComissao = { ano: s.settings.temporada, fase, semana: s.settings.semana, itens }; return mexeu || !!jogo; };
  if (!jogo) return fecha();
  if (assistenteFaz(s, 'plano') && !focosAtivos(s, s.userTeam).length) {
    // só a defesa: o segundo foco é vantagem de quem prepara o jogo pessoalmente
    const rival = jogo.casa === s.userTeam ? jogo.fora : jogo.casa, f = focoDefensivo(s, rival);
    alternarFoco(s, f); mexeu = true; anota('plano', `Foco: ${FOCOS[f].label.toLowerCase()}`, motivoFoco(s, rival, f));
  }
  if (assistenteFaz(s, 'vestiario')) {
    const t = s.teams.find(x => x.id === s.userTeam)!;
    // só fala quando faz falta: um vestiário em dia não precisa de discurso toda semana
    if (t.vestiario !== weekKey(s) && vestiario(s, s.userTeam) < MORAL_EM_DIA) {
      const m = vestiario(s, s.userTeam), seq = fase === 'REG' ? derrotasSeguidas(s) : 0; lockerTalk(s, seq > 0 ? 'cobrar' : 'motivar'); mexeu = true;
      anota('vestiario', seq > 0 ? 'Cobrou o grupo' : 'Motivou o grupo', `o vestiário estava em ${m}${seq > 1 ? `, com ${seq} derrotas seguidas` : seq ? ', depois de uma derrota' : ''}`);
    }
  }
  return fecha();
}
