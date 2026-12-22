/** Resumo da semana: um cartão só com moral, lesões, treino, diretoria e prazos, no lugar de várias mensagens. */
import type { GameState } from './types';
import type { ResultadoTreino } from './training';

export interface ResumoSemana {
  ano: number; fase: string; semana: number;
  jogo?: { opp: string; meu: number; deles: number; casa: boolean };
  moral: { de: number; para: number; subiu?: { pid: string; nome: string; d: number }; caiu?: { pid: string; nome: string; d: number } };
  lesoes: { pid: string; nome: string; pos: string; semanas: number; tipo?: string }[];
  voltaram: string[];
  treino: { nome: string; de: number; para: number }[];
  treinoExtra: string[];
  sacrificio: string[];
  capitaes?: string;
  diretoria?: { nota: number; d: number };
}
export interface FotoSemana { moral: Map<string, number>; lesao: Set<string> }

const meus = (s: GameState) => s.players.filter(p => p.teamId === s.userTeam);
export const fotoSemana = (s: GameState): FotoSemana => ({
  moral: new Map(meus(s).map(p => [p.id, p.moral])), lesao: new Set(meus(s).filter(p => p.lesao > 0).map(p => p.id)),
});

export function montarResumoSemana(s: GameState, foto: FotoSemana, x: {
  fase: string; semana: number; jogo?: ResumoSemana['jogo']; treino?: { meus: ResultadoTreino[]; recuperados: string[]; cansados: number };
  sacrificio: string[]; capitaes: string | null; diretoria?: { nota: number; d: number };
}): ResumoSemana {
  const ps = meus(s).filter(p => foto.moral.has(p.id));
  const media = (f: (id: string, m: number) => number) => ps.length ? Math.round(ps.reduce((a, p) => a + f(p.id, p.moral), 0) / ps.length) : 0;
  const difs = ps.filter(p => p.status !== 'PS').map(p => ({ pid: p.id, nome: p.nome, d: p.moral - foto.moral.get(p.id)! })).sort((a, b) => b.d - a.d);
  const topo = difs[0], fundo = difs[difs.length - 1];
  const t = x.treino;
  return {
    ano: s.settings.temporada, fase: x.fase, semana: x.semana, jogo: x.jogo,
    moral: { de: media(id => foto.moral.get(id)!), para: media((_, m) => m), subiu: topo && topo.d >= 4 ? topo : undefined, caiu: fundo && fundo.d <= -4 ? fundo : undefined },
    lesoes: ps.filter(p => p.lesao > 0 && !foto.lesao.has(p.id)).sort((a, b) => b.ovr - a.ovr).map(p => ({ pid: p.id, nome: p.nome, pos: p.pos, semanas: p.lesao, tipo: p.lesaoTipo ?? undefined })),
    voltaram: ps.filter(p => p.lesao === 0 && foto.lesao.has(p.id)).map(p => p.nome),
    treino: (t?.meus ?? []).filter(r => r.ovrPara > r.ovrDe).sort((a, b) => b.ovrPara - a.ovrPara).map(r => ({ nome: r.nome, de: r.ovrDe, para: r.ovrPara })),
    treinoExtra: [
      s.reuniaoElenco?.ano === s.settings.temporada && x.fase === 'REG' && s.reuniaoElenco.semana === x.semana ? 'A reunião de elenco ocupou o treino.' : '',
      t?.recuperados.length ? `O treino leve adiantou a volta de ${t.recuperados.join(', ')}.` : '',
      (t?.cansados ?? 0) >= 3 ? `${t!.cansados} veteranos sentiram o ritmo intenso (moral −1).` : '',
    ].filter(Boolean),
    sacrificio: x.sacrificio, capitaes: x.capitaes ?? undefined, diretoria: x.diretoria,
  };
}

/** Prazos com jogadores que vencem nas próximas duas semanas (calculado na hora: reflete o que você já resolveu). */
export function prazosPerto(s: GameState): { pid: string; txt: string }[] {
  if (s.settings.fase !== 'REG') return [];
  const nome = (id: string) => s.players.find(p => p.id === id && p.teamId === s.userTeam)?.nome;
  const quando = (n: number) => n <= s.settings.semana ? 'nesta semana' : `até a semana ${n}`;
  const out: { pid: string; txt: string }[] = [];
  const pd = s.pedidoConversa;
  if (pd && pd.ano === s.settings.temporada && nome(pd.pid)) out.push({ pid: pd.pid, txt: `${nome(pd.pid)} espera uma conversa ${quando(pd.prazo)}` });
  const c = s.conflito;
  if (c && c.ano === s.settings.temporada && nome(c.a) && nome(c.b)) out.push({ pid: c.a, txt: `${nome(c.a)} e ${nome(c.b)} esperam sua decisão ${quando(c.prazo)}` });
  for (const pr of s.promessas ?? []) {
    const n = nome(pr.pid); if (!n) continue;
    if (pr.tipo === 'snaps' && pr.prazo - s.settings.semana <= 1) out.push({ pid: pr.pid, txt: `Titularidade prometida a ${n}: vence ${quando(pr.prazo)}` });
    if (pr.tipo === 'contrato' && s.settings.semana >= 14) out.push({ pid: pr.pid, txt: `Renovação prometida a ${n}: vence no fim da temporada` });
  }
  return out;
}
