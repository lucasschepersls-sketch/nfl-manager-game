/** O dono acompanha a temporada: o humor sobe e desce do jeito dele, e quando passa do ponto ele liga para você. */
import { donoDe, PERSONA, personaDe, type PersonaDono } from './donos';
import { notify } from './messaging';
import { derrotaSemPeso } from './poupar';
import { clamp } from './rng';
import { capUsed, playersOf, teamById } from './season';
import { rivalDeDivisao } from './trades';
import type { GameState } from './types';

export type RespostaDono = 'culpa' | 'tempo' | 'promessa';
interface FalaDono { semana: number; txt: string; d: number }
export interface HumorDono {
  teamId: string; ano: number; /** −10 a 10 */ v: number; derrotas: number; /** vitórias seguidas */ vitorias?: number; falas: FalaDono[];
  /** semana da última ligação */ ligou?: number; /** cobrança esperando resposta */ aberta?: number; /** prometeu vencer o próximo jogo */ promessa?: boolean;
}
/** Humor em que ele cobra e em que elogia. */
const LIMITE: Record<PersonaDono, [number, number]> = { exigente: [-4, 8], torcedor: [-5, 6], presente: [-4, 5], contas: [-5, 6], paciente: [-7, 6], formador: [-6, 6] };
export const REACAO_RESPOSTA: Record<PersonaDono, { culpa: number; tempo: number; promessa: number }> = {
  exigente: { culpa: 1, tempo: -1, promessa: 5 }, torcedor: { culpa: 2, tempo: -1, promessa: 4 }, presente: { culpa: 2, tempo: 0, promessa: 4 },
  contas: { culpa: 1, tempo: 2, promessa: 3 }, paciente: { culpa: 2, tempo: 3, promessa: 3 }, formador: { culpa: 1, tempo: 3, promessa: 3 },
};

export function humorDe(s: GameState): HumorDono {
  const d = s.dono, ano = s.settings.temporada;
  if (d?.teamId === s.userTeam && d.ano === ano) return d;
  // ano novo começa com metade do humor do anterior; clube novo, do zero
  return { teamId: s.userTeam, ano, v: d?.teamId === s.userTeam ? Math.trunc(d.v / 2) : 0, derrotas: 0, falas: [] };
}
export const nomeHumor = (v: number) => v >= 6 ? 'empolgado' : v >= 2 ? 'satisfeito' : v > -2 ? 'neutro' : v > -6 ? 'incomodado' : 'sem paciência';
/** Quantos pontos o dono dá (ou tira) na nota mínima para demissão. */
export const folgaDoDono = (s: GameState) => PERSONA[personaDe(s, s.userTeam)].folga + Math.round(humorDe(s).v / 3);

/** Mexe no humor e devolve quanto mudou de verdade. */
export function mexerHumor(s: GameState, d: number, txt: string): number {
  const h = (s.dono = humorDe(s)), antes = h.v;
  h.v = clamp(h.v + d, -10, 10);
  const mudou = h.v - antes;
  if (mudou) { h.falas.unshift({ semana: s.settings.semana, txt, d: mudou }); h.falas.length = Math.min(h.falas.length, 8); }
  return mudou;
}
const fecharCobranca = (s: GameState, nota?: string) => {
  const m = s.messages.find(x => x.dataPayload?.dono === 'cobra' && x.availableActions?.length); if (!m) return;
  m.availableActions = undefined; if (nota) m.body += `\n\n${nota}`;
};

/** Depois de cada jogo da temporada regular. */
export function semanaDoDono(s: GameState, rival: string, dif: number, semana: number) {
  if (s.coachFired || (dif < 0 && derrotaSemPeso(s, s.userTeam, semana))) return;
  const h = (s.dono = humorDe(s)), quem = personaDe(s, s.userTeam), t = teamById(s, s.userTeam), dono = donoDe(s, t), adv = teamById(s, rival).sigla, venceu = dif > 0;
  h.derrotas = dif < 0 ? h.derrotas + 1 : 0; h.vitorias = venceu ? (h.vitorias ?? 0) + 1 : 0;
  if (h.promessa) { h.promessa = undefined; const p = REACAO_RESPOSTA[quem].promessa; if (dif) mexerHumor(s, venceu ? p : -p, venceu ? 'promessa de vitória cumprida' : 'promessa de vitória quebrada'); }
  const surra = Math.abs(dif) >= 14, clas = rivalDeDivisao(s, rival);
  const d = !dif ? 0 : quem === 'exigente' ? (venceu ? 1 : -2) : quem === 'torcedor' ? (venceu ? 1 : -1) * (surra ? 3 : 1) : quem === 'presente' ? (venceu ? 1 : -1) * (clas ? 2 : 1)
    : quem === 'paciente' ? (venceu ? 1 : h.derrotas >= 4 ? -2 : 0) : venceu ? 1 : -1;
  if (d) mexerHumor(s, d, venceu ? `${surra ? 'vitória larga' : 'vitória'} sobre o ${adv}` : quem === 'paciente' ? `${h.derrotas} derrotas seguidas` : `${surra ? 'surra' : 'derrota'} para o ${adv}`);
  // vencer em sequência apaga a irritação de antes: a 2ª vitória vale mais e a 3ª zera a conta
  if (h.v < 0 && h.vitorias >= 2) mexerHumor(s, h.vitorias >= 3 ? -h.v : Math.min(2, -h.v), `${h.vitorias} vitórias seguidas`);
  if (semana % 4 === 0) {
    if (quem === 'contas') { const livre = s.settings.cap - capUsed(s, s.userTeam); if (livre < 2) mexerHumor(s, -2, 'teto salarial no limite'); else if (livre > 5) mexerHumor(s, 1, 'contas em ordem'); }
    if (quem === 'formador') { const n = playersOf(s, s.userTeam).filter(p => p.idade <= 24 && p.status === 'TIT').length; if (n >= 5) mexerHumor(s, 2, `${n} titulares de até 24 anos`); else if (n <= 2) mexerHumor(s, -2, 'poucos jovens entre os titulares'); }
  }
  // a boa fase responde por você: a cobrança aberta se encerra sem custo
  if (h.aberta != null && h.vitorias >= 2) { h.aberta = undefined; fecharCobranca(s, 'O time venceu dois jogos seguidos, e o assunto se encerrou.'); }
  if (h.aberta != null && semana - h.aberta >= 2) { h.aberta = undefined; const m = mexerHumor(s, -1, 'ligação sem resposta'); fecharCobranca(s, `Você não respondeu${m ? ', e o humor piorou' : ''}.`); }
  if (h.aberta != null || semana - (h.ligou ?? -9) < 4 || semana >= 18) return;
  const [ruim, bom] = LIMITE[quem], porque = h.falas.filter(f => f.d < 0 && semana - f.semana <= 5).slice(0, 2).map(f => f.txt).join(' e ');
  // ele só cobra depois de um tropeço e só elogia depois de uma vitória
  if (h.v <= ruim && dif < 0) {
    h.ligou = h.aberta = semana;
    const abre = { exigente: 'cobra uma reação imediata', torcedor: 'liga ainda de cabeça quente', presente: 'quer entender cada decisão', contas: 'quer saber no que o dinheiro está rendendo', paciente: 'raramente liga, e hoje ligou', formador: 'pergunta para onde o time está indo' }[quem];
    notify(s, { category: 'front_office', priority: 'urgent', sender: dono.nome, senderIcon: '👔', subject: `${dono.nome} ${abre}`,
      body: `O que pesou: ${porque || 'o começo de temporada'}.\n\nPerfil: ${PERSONA[quem].nome}, ${PERSONA[quem].txt}. Prometer a vitória no próximo jogo vale muito se você ganhar e custa o mesmo se perder.`, dataPayload: { dono: 'cobra' },
      availableActions: [{ id: 'dono_culpa', label: 'Assumir a culpa', kind: 'dono', resposta: 'culpa' }, { id: 'dono_tempo', label: 'Pedir tempo', kind: 'dono', resposta: 'tempo' }, { id: 'dono_prom', label: 'Prometer a próxima vitória', kind: 'dono', resposta: 'promessa' }] });
  } else if (h.v >= bom && venceu) {
    h.ligou = semana; t.reputacao = clamp(t.reputacao + 1, 0, 100);
    notify(s, { category: 'front_office', priority: 'normal', sender: dono.nome, senderIcon: '👔', subject: `${dono.nome} elogia o trabalho`,
      body: `${{ exigente: 'O elogio é curto, e raro', torcedor: 'A visita ao vestiário foi para comemorar', presente: 'A conversa passou por cada jogada', contas: 'Resultado bom e contas em dia', paciente: 'Uma mensagem tranquila: siga o plano', formador: 'O dono gosta de ver o time crescendo' }[quem]}. Reputação +1.`, dataPayload: { dono: 'elogia' } });
  }
}

export function responderDono(s: GameState, r: RespostaDono): { ok: boolean; msg: string } {
  const h = humorDe(s); if (h.aberta == null) return { ok: false, msg: 'Essa conversa já terminou.' };
  s.dono = h; h.aberta = undefined;
  const nome = donoDe(s, teamById(s, s.userTeam)).nome;
  if (r === 'promessa') { h.promessa = true; fecharCobranca(s, 'Você prometeu vencer o próximo jogo.'); return { ok: true, msg: `Promessa feita: ${nome} vai cobrar no próximo jogo.` }; }
  const m = mexerHumor(s, REACAO_RESPOSTA[personaDe(s, s.userTeam)][r], r === 'culpa' ? 'você assumiu a culpa' : 'você pediu tempo');
  const fim = m > 0 ? `${nome} aceitou a resposta (humor +${m}).` : m < 0 ? `${nome} não gostou da resposta (humor −${-m}).` : `${nome} ouviu, mas nada mudou.`;
  fecharCobranca(s, `${r === 'culpa' ? 'Você assumiu a culpa.' : 'Você pediu tempo.'} ${fim}`);
  return { ok: true, msg: fim };
}
