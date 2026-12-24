/** O que os jogos fora dos EUA e os de Ação de Graças mudam na partida e no noticiário. */
import type { GameResult, GameState, Match, Player } from './types';
import { SEDES, type Feriado } from './sedes';
import { CLIMA, climaDaPartida, type ClimaDef } from './weather';
import { notify, publishNews } from './messaging';
import { registrarGaleria } from './premios';
import { addEvento } from './eventos';
import { teamById } from './season';
import { clamp } from './rng';
import { NOBRE, quandoNobre } from './nobre';

export const FERIADO: Record<Feriado, { nome: string; quando: string }> = {
  vespera: { nome: 'Véspera de Ação de Graças', quando: 'quarta à noite' },
  detroit: { nome: 'Ação de Graças', quando: 'quinta, começo da tarde' },
  dallas: { nome: 'Ação de Graças', quando: 'quinta, fim da tarde' },
  noite: { nome: 'Ação de Graças', quando: 'quinta à noite' },
  sexta: { nome: 'Black Friday', quando: 'sexta à tarde' },
};
/** Só os três jogos de quinta entregam o troféu. */
export const daQuinta = (m: Match) => m.feriado === 'detroit' || m.feriado === 'dallas' || m.feriado === 'noite';

/** Etiqueta curta e explicação do jogo especial. */
export function seloDoJogo(m: Match): { txt: string; dica: string } | null {
  if (m.sede) { const s = SEDES[m.sede]; return { txt: s.cidade, dica: `Campo neutro: ${s.estadio}, ${s.cidade}` }; }
  if (m.feriado) { const f = FERIADO[m.feriado]; return { txt: f.nome, dica: `${f.nome}, ${f.quando}` }; }
  if (m.nobre) return { txt: NOBRE[m.nobre].nome, dica: `Horário nobre: ${quandoNobre(m)}${m.flex ? ' (horário trocado pela liga)' : ''}` };
  return null;
}

const sorteio = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return ((h >>> 0) % 100000) / 100000; };

/** Clima da partida: o da sede quando ela é fora dos EUA. */
export function climaDoJogo(m: Pick<Match, 'id' | 'sede'>, siglaCasa: string, mes: number, neutro = false): ClimaDef {
  if (!m.sede) return climaDaPartida(siglaCasa, mes, m.id, neutro);
  let r = sorteio(`${m.id}:${m.sede}`) * 100;
  for (const [k, n] of SEDES[m.sede].clima) { r -= n; if (r <= 0) return CLIMA[k]; }
  return CLIMA.nublado;
}

/** Pontos de nota perdidos: quem voltou de longe sem folga e quem viaja na semana curta de quinta. */
export function desgaste(s: GameState, m: Match, teamId: string): number {
  if (m.fase !== 'REG') return 0;
  const antes = s.matches.find(x => x.fase === 'REG' && x.rodada === m.rodada - 1 && (x.casa === teamId || x.fora === teamId));
  return (antes?.sede ? SEDES[antes.sede].viagem : 0) + ((daQuinta(m) || m.nobre === 'qui') && m.fora === teamId ? 0.3 : 0);
}
export function motivoDesgaste(s: GameState, m: Match, teamId: string): string | null {
  if (!desgaste(s, m, teamId)) return null;
  const antes = s.matches.find(x => x.fase === 'REG' && x.rodada === m.rodada - 1 && (x.casa === teamId || x.fora === teamId));
  return antes?.sede && SEDES[antes.sede].viagem ? `voltou de ${SEDES[antes.sede].cidade} sem folga` : 'viaja com poucos dias de descanso';
}

const milhoes = (n: number) => `${n.toFixed(1).replace('.', ',')} milhões`;
/** Audiência estimada na TV americana (em 2025, a quinta teve média de 44,7 milhões). */
export function audiencia(m: Match, margem: number): number {
  const base = m.feriado === 'dallas' ? 48 : m.feriado === 'detroit' ? 42 : m.feriado === 'noite' ? 28 : m.feriado === 'vespera' ? 20 : 16;
  return Math.round((base * (1 + (margem <= 8 ? 0.12 : margem >= 21 ? -0.12 : 0)) * (0.94 + sorteio(m.id) * 0.12)) * 10) / 10;
}

/** Depois da rodada: troféu de melhor em campo, noticiário e reputação para quem ganha com o mundo vendo. */
export function fecharEspeciais(s: GameState, jogos: GameResult[]) {
  const { fase, temporada } = s.settings;
  if (fase !== 'REG') return;
  const mvps: string[] = [];
  for (const r of jogos) {
    const m = s.matches.find(x => x.id === r.matchId); if (!m || (!m.sede && !m.feriado && !m.nobre)) continue;
    const casa = teamById(s, m.casa), fora = teamById(s, m.fora), meu = m.casa === s.userTeam || m.fora === s.userTeam;
    const placar = `${fora.sigla} ${r.placarFora} × ${r.placarCasa} ${casa.sigla}`, venceu = r.placarCasa === r.placarFora ? null : r.placarCasa > r.placarFora ? casa : fora;
    if (m.sede) publishNews(s, 'NFL NO MUNDO', `${r.publico.toLocaleString('pt-BR')} torcedores ${SEDES[m.sede].em}: ${placar}.`, { teamIds: [casa.id, fora.id] });
    if (m.nobre === 'abertura') { publishNews(s, 'ABERTURA', `${casa.cidade} ergueu a faixa de campeão e abriu a temporada: ${placar}.`, { teamIds: [casa.id, fora.id] }); casa.moral = clamp(casa.moral + 1, 0, 100); }
    const mvp = r.rich.story.mvp;
    if (daQuinta(m) && mvp) {
      const p = s.players.find((x: Player) => x.nome === mvp.nome && x.teamId === mvp.teamId && x.pos === mvp.pos);
      if (p) { (p.patches ??= []).push({ ano: temporada, id: 'gracas' }); registrarGaleria(s, p, 'gracas'); addEvento(p, temporada, 'MVP do jogo de Ação de Graças'); }
      mvps.push(`${mvp.nome} (${teamById(s, mvp.teamId).sigla})`);
      publishNews(s, 'AÇÃO DE GRAÇAS', `${placar}, diante de ${milhoes(audiencia(m, Math.abs(r.placarCasa - r.placarFora)))} de telespectadores. MVP: ${mvp.nome}, ${mvp.linha}.`, { teamIds: [casa.id, fora.id] });
    }
    if (meu && venceu?.id === s.userTeam) { if (m.sede || m.feriado || m.nobre === 'abertura') venceu.reputacao = Math.min(100, venceu.reputacao + 1); venceu.moral = clamp(venceu.moral + 1, 0, 100); }
  }
  if (mvps.length > 1) publishNews(s, 'AÇÃO DE GRAÇAS', `Troféu Madden de melhor em campo: ${mvps.join(', ')}.`);
}

/** Na abertura da temporada, avisa onde e quando o seu time joga em dia especial. */
export function avisarEspeciais(s: GameState) {
  const meus = s.matches.filter(m => m.fase === 'REG' && (m.casa === s.userTeam || m.fora === s.userTeam)), noites = meus.filter(m => m.nobre && m.nobre !== 'abertura').map(m => m.rodada).sort((a, b) => a - b);
  const l = meus.filter(m => m.sede || m.feriado || m.nobre === 'abertura').sort((a, b) => a.rodada - b.rodada);
  if (!l.length) return;
  notify(s, { category: 'front_office', priority: 'normal', sender: 'NFL', senderIcon: '🌍', subject: l.length === 1 ? 'Seu time tem um jogo especial na tabela' : `Seu time tem ${l.length} jogos especiais na tabela`,
    body: l.map(m => { const op = teamById(s, m.casa === s.userTeam ? m.fora : m.casa); return `• Semana ${m.rodada}, contra ${op.cidade} ${op.nome}: ${m.sede ? `${SEDES[m.sede].estadio}, ${SEDES[m.sede].cidade}, em campo neutro` : m.feriado ? `${FERIADO[m.feriado].nome}, ${FERIADO[m.feriado].quando}` : `jogo de abertura, ${quandoNobre(m)}${m.casa === s.userTeam ? ', com a faixa de campeão no estádio' : ''}`}`; }).join('\n')
      + (noites.length ? `\n\nHorário nobre: ${noites.length === 1 ? 'semana' : 'semanas'} ${noites.join(', ').replace(/, (\d+)$/, ' e $1')}. Vencer nessas noites rende +1 de moral.` : '')
      + '\n\nVencer um jogo especial rende +1 de reputação e de moral. Quem volta de longe sem folga joga um pouco pior na semana seguinte.' });
}
