/** Conflitos no vestiário: dois explosivos ou uma disputa de vaga. O técnico decide de que lado fica. */
import { vestiario } from './holdout';
import type { GameState, Player } from './types';
import { clamp, type Rng } from './rng';
import { notify, publishNews } from './messaging';
import { anotarMoral } from './termometro';
import { capitaes } from './capitaes';
import { personalidade, reacao } from './personalidade';

export type LadoConflito = 'a' | 'b' | 'mediar' | 'punir';
export interface Conflito { a: string; b: string; tipo: 'briga' | 'vaga'; ano: number; prazo: number }
const MAX_POR_ANO = 2;

const achar = (s: GameState, id: string) => s.players.find(p => p.id === id && p.teamId === s.userTeam);
const time = (s: GameState) => s.teams.find(t => t.id === s.userTeam)!;
const mexer = (s: GameState, p: Player, d: number, txt: string) => {
  const antes = p.moral; p.moral = clamp(p.moral + d, 25, 95);
  if (p.moral !== antes) anotarMoral(s, p, p.moral - antes, txt);
  return p.moral - antes;
};
const sinal = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);

/** Chance de a mediação dar certo: clima e capitães de moral boa ajudam. */
export function chanceMediar(s: GameState, c: Conflito): number {
  const caps = capitaes(s).filter(p => p.moral >= 60 && p.id !== c.a && p.id !== c.b);
  return Math.round(clamp(45 + (vestiario(s, s.userTeam) - 60) * 0.6 + caps.reduce((t, p) => t + (personalidade(p) === 'lider' ? 12 : 7), 0), 25, 85));
}

export function opcoesConflito(s: GameState, c: Conflito): { id: LadoConflito; label: string; desc: string }[] {
  const a = achar(s, c.a), b = achar(s, c.b);
  if (!a || !b) return [];
  const perde = (p: Player) => sinal(reacao(p, -6));
  const vaga = c.tipo === 'vaga';
  return [
    { id: 'a', label: `Ficar com ${a.nome}`, desc: `${vaga ? 'O titular segue na vaga. ' : ''}${a.nome} +4, ${b.nome} ${perde(b)}.` },
    { id: 'b', label: `Ficar com ${b.nome}`, desc: `${b.nome} +4, ${a.nome} ${perde(a)}.${vaga && prometeVaga(s, b) ? ' Vira promessa de titularidade: 3 semanas para cumprir.' : ''}` },
    { id: 'mediar', label: 'Mediar', desc: `${chanceMediar(s, c)}% de dar certo: os dois +2 de moral. Se falhar: −3, e o grupo sente.` },
    { id: 'punir', label: 'Punir os dois', desc: 'Os dois −4 de moral, mas o grupo gosta de regra igual para todos.' },
  ];
}
const prometeVaga = (s: GameState, p: Player) => p.status !== 'TIT' && !(s.promessas ?? []).some(x => x.pid === p.id) && s.settings.semana <= 14;

function encerrar(s: GameState, fim: string) {
  const c = s.conflito; if (!c) return;
  const m = s.messages.find(x => x.dataPayload?.conflito === `${c.a}|${c.b}` && x.availableActions?.length);
  if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${fim}`; }
  const nome = (id: string) => s.players.find(p => p.id === id)?.nome;
  const na = nome(c.a), nb = nome(c.b);
  if (na && nb && c.ano === s.settings.temporada) (s.conflitosFim ??= []).push({ a: na, b: nb, fim });
  s.conflito = undefined;
}

export function resolverConflito(s: GameState, lado: LadoConflito, rng: Rng): { ok: boolean; msg: string } {
  const c = s.conflito, a = c && achar(s, c.a), b = c && achar(s, c.b);
  if (!c || !a || !b) { encerrar(s, 'O assunto se encerrou.'); return { ok: false, msg: 'Esse conflito já se encerrou.' }; }
  const t = time(s);
  let msg: string;
  if (lado === 'a' || lado === 'b') {
    const [g, p] = lado === 'a' ? [a, b] : [b, a];
    const dg = mexer(s, g, 4, 'você ficou do lado dele'), dp = mexer(s, p, reacao(p, -6), 'você ficou do lado do outro');
    msg = `Você ficou com ${g.nome} (${sinal(dg)}). ${p.nome} não gostou (${sinal(dp)}).`;
    if (lado === 'b' && c.tipo === 'vaga' && prometeVaga(s, b)) {
      (s.promessas ??= []).push({ pid: b.id, tipo: 'snaps', ano: s.settings.temporada, prazo: s.settings.semana + 3, contrato: b.contrato });
      msg += ` ${b.nome} espera ser titular até a semana ${s.settings.semana + 3}.`;
    }
  } else if (lado === 'mediar') {
    const deu = rng.chance(chanceMediar(s, c) / 100);
    for (const p of [a, b]) mexer(s, p, deu ? 2 : -3, deu ? 'o conflito foi resolvido na conversa' : 'a mediação do conflito falhou');
    t.quimica = clamp(t.quimica + (deu ? 1 : -2), 0, 100);
    msg = deu ? `${a.nome} e ${b.nome} se acertaram: +2 de moral.` : `A conversa não resolveu: ${a.nome} e ${b.nome} −3 de moral, e o grupo sentiu.`;
  } else {
    for (const p of [a, b]) mexer(s, p, -4, 'punido por conflito no vestiário');
    t.quimica = clamp(t.quimica + 1, 0, 100);
    msg = `${a.nome} e ${b.nome} foram punidos: −4 de moral.`;
  }
  encerrar(s, msg);
  return { ok: true, msg };
}

/** Toda semana da temporada regular: cobra o conflito ignorado e, às vezes, abre outro. */
export function semanaDeConflitos(s: GameState, rng: Rng) {
  const semana = s.settings.semana, ano = s.settings.temporada, c = s.conflito;
  if (c) {
    const a = achar(s, c.a), b = achar(s, c.b);
    if (!a || !b || c.ano !== ano) encerrar(s, 'O assunto se encerrou: um dos dois não está mais no elenco.');
    else if (semana >= c.prazo) {
      for (const p of [a, b]) mexer(s, p, -4, 'conflito que você deixou correr');
      time(s).quimica = clamp(time(s).quimica - 2, 0, 100);
      encerrar(s, 'Você deixou correr: os dois −4 de moral, e o grupo sentiu.');
      publishNews(s, 'IMPRENSA', `O clima entre ${a.nome} e ${b.nome} azedou de vez, e o técnico do ${time(s).sigla} não se manifestou.`, { teamIds: [s.userTeam] });
    }
    return;
  }
  // um assunto de cada vez: não empilha com um pedido de conversa
  if (semana < 2 || semana > 15 || s.pedidoConversa || s.coachFired) return;
  const h = (s.conflitosAno ??= []);
  if (h.length >= MAX_POR_ANO) return;
  const ja = new Set(h.flat());
  const aptos = s.players.filter(p => p.teamId === s.userTeam && (p.status === 'TIT' || p.status === 'RES') && p.lesao === 0 && !p.holdout && !p.holdin && p.ovr >= 70 && !ja.has(p.id));
  const brigas: [Player, Player][] = [], vagas: [Player, Player][] = [];
  for (let i = 0; i < aptos.length; i++) for (let j = i + 1; j < aptos.length; j++) {
    const [x, y] = [aptos[i], aptos[j]];
    if (personalidade(x) === 'explosivo' && personalidade(y) === 'explosivo' && Math.min(x.moral, y.moral) < 70) brigas.push([x, y]);
    if (x.pos === y.pos && x.status !== y.status) {
      const [tit, res] = x.status === 'TIT' ? [x, y] : [y, x];
      if (res.ovr >= tit.ovr - 1 && personalidade(res) !== 'reservado') vagas.push([tit, res]);
    }
  }
  const tipo = brigas.length && rng.chance(0.1) ? 'briga' : vagas.length && rng.chance(0.08) ? 'vaga' : null;
  if (!tipo) return;
  const [a, b] = rng.pick(tipo === 'briga' ? brigas : vagas);
  const novo: Conflito = { a: a.id, b: b.id, tipo, ano, prazo: semana + 2 };
  s.conflito = novo; h.push([a.id, b.id]);
  notify(s, {
    category: 'front_office', sender: 'Comissão técnica', senderIcon: '⚡', priority: 'normal',
    subject: tipo === 'briga' ? `${a.nome} e ${b.nome} se desentenderam` : `${b.nome} quer a vaga de ${a.nome}`,
    body: `${tipo === 'briga'
      ? `${a.nome} (${a.pos}, moral ${a.moral}) e ${b.nome} (${b.pos}, moral ${b.moral}) discutiram feio no treino e precisaram ser separados.`
      : `${b.nome} (${b.pos}, OVR ${b.ovr}) disse na frente do grupo que joga mais do que ${a.nome} (OVR ${a.ovr}), o titular. ${a.nome} respondeu, e o vestiário está esperando a sua posição.`}\n\n`
      + `${opcoesConflito(s, novo).map(o => `• ${o.label}: ${o.desc}`).join('\n')}\n\nDecida até a semana ${novo.prazo}. Deixar correr custa 4 de moral de cada um e pesa no grupo.`,
    dataPayload: { conflito: `${a.id}|${b.id}` },
    availableActions: opcoesConflito(s, novo).map(o => ({ id: `conf_${o.id}`, label: o.label, kind: 'conflito' as const, lado: o.id })),
  });
}
