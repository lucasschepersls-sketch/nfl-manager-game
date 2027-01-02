/**
 * Volta da aposentadoria: com o quarterback machucado por semanas, o time pode ligar para um
 * veterano que parou há pouco. Cada um atende uma única vez por temporada e joga só até o fim dela.
 */
import type { GameState, Player } from './types';
import { notify, publishNews } from './messaging';
import { addEvento } from './eventos';
import { abrirVaga } from './aitrades';
import { soNoAnoQueVem } from './injuries';
import { capUsed, playersOf, teamById } from './season';
import { computeStandings } from './tiebreakers';
import { buildRetiredQBs, setPlayerOvr } from './realRosters';
import { makeContract } from './contracts';
import { fmtM } from './negotiations';
import { zeroStats } from './types';
import { Rng, clamp } from './rng';

export interface RecemAposentado { p: Player; /** última temporada jogada */ ano: number; /** temporada em que já respondeu a uma ligação */ ligou?: number }
/** quem parou há mais tempo não volta */
const PRAZO = 2;
/** semanas fora que justificam a ligação */
const FORA = 4;

export function guardarAposentado(s: GameState, p: Player) {
  if (p.pos !== 'QB' || p.idade > 42 || p.ovr < 66) return;
  const l = (s.recemAposentados ??= []);
  l.push({ p: { ...structuredClone(p), teamId: null, contract: undefined, despedida: undefined, tag: false, holdout: undefined }, ano: s.settings.temporada });
  s.recemAposentados = l.filter(x => s.settings.temporada - x.ano < PRAZO).sort((a, b) => b.p.ovr - a.p.ovr).slice(0, 8);
}

/** A nota de hoje: perde ritmo a cada ano parado. */
const notaDeVolta = (s: GameState, r: RecemAposentado) => r.p.ovr - Math.max(0, s.settings.temporada - r.ano - 1) * 3;
/** Quem ainda atende o telefone, do melhor para o pior. */
/** Acima disso ninguém volta a jogar. */
const IDADE_MAX = 42;
export function disponiveis(s: GameState): RecemAposentado[] {
  if (!s.recemAposentados) s.recemAposentados = s.settings.temporada === 2026 && s.faReal2 ? buildRetiredQBs().map(p => ({ p, ano: 2025 })) : [];
  const ocupado = (id: string) => (s.treinadores ?? []).some(t => t.playerId === id) || (s.lendas ?? []).some(l => l.playerId === id && (l.ring || l.camisa || l.mentor || l.embaixador)) || s.hallOfFame.some(h => h.playerId === id && h.inducted);
  const idade = (r: RecemAposentado) => r.p.idade + Math.max(0, s.settings.temporada - r.ano - 1);
  return s.recemAposentados.filter(r => idade(r) <= IDADE_MAX && s.settings.temporada - r.ano <= PRAZO && r.ligou !== s.settings.temporada && !ocupado(r.p.id)).sort((a, b) => notaDeVolta(s, b) - notaDeVolta(s, a));
}
const salarioDeVolta = (s: GameState, r: RecemAposentado) => Math.round(Math.max(1.3, (1.3 + (notaDeVolta(s, r) - 62) * 0.3) * s.settings.inflacao) * 10) / 10;

/** Chance (em %) de aceitar: idade, campanha, reputação do clube e se já jogou lá. */
function chanceDeVoltar(s: GameState, r: RecemAposentado, teamId: string): number {
  const wp = computeStandings(s).get(teamId)?.winPct ?? 0.5, casa = r.p.hist?.some(h => h[1] === teamId);
  return Math.round(clamp(45 + (wp - 0.5) * 60 + (teamById(s, teamId).reputacao - 60) * 0.3 + (casa ? 20 : 0) - Math.max(0, r.p.idade - 37) * 3, 10, 85));
}

/** O titular está fora por semanas: devolve ele e a nota do melhor QB saudável. */
function carencia(s: GameState, teamId: string): { fora: Player; reserva: number } | null {
  const qbs = playersOf(s, teamId).filter(p => p.pos === 'QB' && p.status !== 'PS').sort((a, b) => b.ovr - a.ovr), fora = qbs[0];
  if (!fora || fora.lesao < FORA) return null;
  return { fora, reserva: Math.max(0, ...qbs.filter(p => p.lesao === 0).map(p => p.ovr)) };
}

function trazer(s: GameState, r: RecemAposentado, teamId: string): Player {
  const p = structuredClone(r.p), sal = salarioDeVolta(s, r), ano = s.settings.temporada;
  s.recemAposentados = s.recemAposentados!.filter(x => x !== r);
  p.idade += Math.max(0, ano - r.ano - 1);
  setPlayerOvr(p, notaDeVolta(s, r)); p.pot = p.ovr;
  Object.assign(p, { teamId, status: 'RES', contrato: 1, salario: sal, contract: makeContract({ years: 1, base: sal, bonus: 0, structure: 'BALANCED' }), moral: 80, anosNoTime: 0, lesao: 0, lesaoTipo: null, lesaoTotal: 0, stats: zeroStats(), origem: undefined, maisUmAno: undefined });
  p.despedida = { ano, estado: 'feita' };   // volta só para esta temporada
  s.players.push(p);
  // deixa de constar como aposentado até parar de novo
  s.hallOfFame = s.hallOfFame.filter(h => h.playerId !== p.id);
  s.lendas = s.lendas?.filter(l => l.playerId !== p.id);
  if (s.aposentados) delete s.aposentados[p.id];
  addEvento(p, ano, `Volta da aposentadoria pelo ${teamById(s, teamId).sigla}`);
  return p;
}

/** Depois da rodada: avisa você e, de vez em quando, um rival faz a ligação. */
export function semanaDeRetorno(s: GameState, rng: Rng) {
  if (s.settings.fase !== 'REG' || s.settings.semana > 16) return;
  const meu = carencia(s, s.userTeam), ano = s.settings.temporada;
  const aberta = s.messages.find(m => m.dataPayload?.retorno && m.availableActions?.length);
  if (aberta && !meu) { aberta.availableActions = undefined; aberta.body += '\n\nO titular está perto de voltar. O assunto se encerrou.'; }
  if (meu && !aberta && s.retornoAviso !== meu.fora.id + ano) {
    const l = disponiveis(s).filter(r => notaDeVolta(s, r) > meu.reserva).slice(0, 2);
    if (l.length) {
      s.retornoAviso = meu.fora.id + ano;
      notify(s, { category: 'front_office', priority: 'normal', sender: 'Diretoria de elenco', senderIcon: '📞', subject: `Sem ${meu.fora.nome}: ligar para um veterano aposentado?`,
        body: `${meu.fora.nome} fica fora ${soNoAnoQueVem(s, meu.fora.lesao) ? 'pelo resto da temporada' : `por ${meu.fora.lesao} semanas`} e ${meu.reserva ? `o melhor QB saudável do elenco tem OVR ${meu.reserva}` : 'não há outro QB saudável no elenco'}. Estes pararam há pouco e podem ouvir uma proposta, só até o fim da temporada:\n\n`
          + l.map(r => `• ${r.p.nome}, ${r.p.idade + Math.max(0, ano - r.ano - 1)} anos, OVR ${notaDeVolta(s, r)}: ${fmtM(salarioDeVolta(s, r))}, ${chanceDeVoltar(s, r, s.userTeam)}% de chance`).join('\n') + '\n\nCada um só atende uma vez, e é preciso ter uma vaga entre os 53.',
        dataPayload: { retorno: 1 },
        availableActions: [...l.map((r, i) => ({ id: `rt_${i}`, label: `Ligar para ${r.p.nome} (${chanceDeVoltar(s, r, s.userTeam)}%)`, kind: 'retorno' as const, playerId: r.p.id, segurar: true })), { id: 'rt_nao', label: 'Seguir com o elenco', kind: 'retorno' as const, segurar: false }] });
    }
  }
  if (s.retornoIA === ano) return;
  for (const t of rng.shuffle(s.teams.filter(x => x.id !== s.userTeam))) {
    const c = carencia(s, t.id); if (!c || !rng.chance(0.12)) continue;
    // a opção que está na sua mesa fica para você
    const r = disponiveis(s).find(x => notaDeVolta(s, x) > c.reserva + 1 && !(s.messages.some(m => m.dataPayload?.retorno && m.availableActions?.some(a => a.playerId === x.p.id))));
    if (!r || capUsed(s, t.id) + salarioDeVolta(s, r) + 1 > s.settings.cap) continue;
    s.retornoIA = ano;
    const p = trazer(s, r, t.id); abrirVaga(s, t.id, p);
    publishNews(s, 'DE VOLTA', `${p.nome} (QB, ${p.idade} anos) sai da aposentadoria e assina com o ${t.sigla} para cobrir a lesão de ${c.fora.nome}.`, { teamIds: [t.id] });
    return;
  }
}

/** Sua ligação (ou a decisão de seguir com quem tem). */
export function responderRetorno(s: GameState, playerId: string | undefined, rng: Rng): { ok: boolean; msg: string } {
  const m = s.messages.find(x => x.dataPayload?.retorno && x.availableActions?.length);
  if (!m || s.settings.fase !== 'REG') return { ok: false, msg: 'Esse assunto já se encerrou.' };
  const fecha = (txt: string) => { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${txt}`; return { ok: true, msg: txt }; };
  if (!playerId) return fecha('Você segue com os quarterbacks do elenco.');
  const r = disponiveis(s).find(x => x.p.id === playerId); if (!r) return { ok: false, msg: 'Esse veterano não está mais disponível.' };
  if (playersOf(s, s.userTeam).filter(p => p.status !== 'PS' && p.status !== 'IR').length >= 53) return { ok: false, msg: 'Elenco cheio (53): abra uma vaga antes de ligar.' };
  const sal = salarioDeVolta(s, r);
  if (capUsed(s, s.userTeam) + sal > s.settings.cap) return { ok: false, msg: `Sem espaço no teto para ${fmtM(sal)}.` };
  if (!rng.chance(chanceDeVoltar(s, r, s.userTeam) / 100)) {
    r.ligou = s.settings.temporada; m.availableActions = m.availableActions!.filter(a => a.playerId !== playerId);
    const txt = `${r.p.nome} agradeceu, mas prefere ficar em casa.`;
    if (!m.availableActions.some(a => a.playerId)) return fecha(txt);
    m.body += `\n\n${txt}`; return { ok: true, msg: txt };
  }
  const p = trazer(s, r, s.userTeam), t = teamById(s, s.userTeam);
  publishNews(s, 'DE VOLTA', `${p.nome} (QB, ${p.idade} anos) sai da aposentadoria e assina com o ${t.sigla} até o fim da temporada.`, { teamIds: [t.id] });
  return fecha(`${p.nome} aceitou e já treina com o time. Confira os titulares antes do próximo jogo.`);
}
