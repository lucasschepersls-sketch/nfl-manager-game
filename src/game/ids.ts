/**
 * Códigos dos jogadores. Até o fim de 2026 a contagem recomeçava quando a página recarregava, e a classe nova do draft
 * podia repetir códigos de quem já estava na liga: o cartão abria outro jogador e dispensar um levava o outro junto.
 * Aqui os saves antigos são reparados: quem chegou antes fica com o código, quem veio depois ganha um novo.
 */
import type { GameState, Player } from './types';

/** O código de nascença, sem a marca da reparação: rosto, personalidade e notas de scout não mudam com ela. */
export const raizId = (id: string): string => { const i = id.indexOf('~'); return i < 0 ? id : id.slice(0, i); };

interface Troca { novo: string; nome: string; /** 2 = prospecto da classe atual, 1 = novato já escolhido, 0 = outro */ classe: number }
const CAMPOS = ['id', 'playerId', 'pid'] as const;
/** Guardam só a classe do ano, então todo código repetido ali é do novato. */
const DO_DRAFT = ['draftState', 'destinoEscolhas', 'seniorBowl', 'visitasDraft', 'entrevistasDraft', 'boardOrdem', 'planoDraft'];

/** Separa jogadores diferentes com o mesmo código. Devolve quantos ganharam código novo. */
export function separarIds(s: GameState): number {
  const grupos = new Map<string, { p: Player; naClasse: boolean }[]>();
  const junta = (l: Player[] | undefined, naClasse: boolean) => { for (const p of l ?? []) { const g = grupos.get(p.id); if (g) g.push({ p, naClasse }); else grupos.set(p.id, [{ p, naClasse }]); } };
  junta(s.players, false); junta(s.faPool, false); junta(s.draftClass, true);
  const usados = new Set([...grupos.keys(), ...Object.keys(s.aposentados ?? {})]), trocas = new Map<string, Troca[]>();
  const antigo = (x: { p: Player; naClasse: boolean }) => (x.naClasse ? -1000 : 0) + (x.p.hist?.length ?? 0) * 100 + (x.p.jogosCarreira ?? 0) - (x.p.rookie ? 50 : 0);
  for (const [id, g] of grupos) {
    const parou = s.aposentados?.[id], fica = parou && !g.some(x => x.p.nome === parou.nome) ? null : g.reduce((a, b) => antigo(b) > antigo(a) ? b : a);
    for (const x of g) {
      if (x === fica || (fica && x.p.nome === fica.p.nome && x.p.pos === fica.p.pos)) continue;
      let n = 1; while (usados.has(`${id}~${n}`)) n++;
      const novo = `${id}~${n}`; usados.add(novo); x.p.id = novo;
      trocas.set(id, [...(trocas.get(id) ?? []), { novo, nome: x.p.nome, classe: x.naClasse ? 2 : x.p.rookie ? 1 : 0 }].sort((a, b) => b.classe - a.classe));
    }
  }
  if (!trocas.size) return 0;

  // referências: o nome ao lado do código diz de quem é; sem nome, só os dados do draft do ano passam para o novato
  const daClasse = (id: string) => trocas.get(id)?.find(x => x.classe > 0)?.novo;
  const visita = (o: unknown, draft: boolean): void => {
    if (Array.isArray(o)) { o.forEach((v, i) => { if (typeof v === 'string') { if (draft) o[i] = daClasse(v) ?? v; } else visita(v, draft); }); return; }
    if (!o || typeof o !== 'object') return;
    const r = o as Record<string, unknown>, nome = typeof r.nome === 'string' ? r.nome : undefined;
    for (const c of CAMPOS) { const v = r[c], t = typeof v === 'string' ? trocas.get(v) : undefined; if (t && nome) { const x = t.find(y => y.nome === nome); if (x) r[c] = x.novo; } }
    for (const k of Object.keys(r)) {
      const v = r[k];
      if (typeof v === 'string') { if (draft && !nome) r[k] = daClasse(v) ?? v; } else visita(v, draft);
      const nk = draft ? daClasse(k) : undefined;
      if (nk) { r[nk] = r[k]; delete r[k]; }
    }
  };
  const raiz = s as unknown as Record<string, unknown>;
  for (const k of Object.keys(raiz)) {
    if (k === 'players' || k === 'faPool' || k === 'draftClass' || k === 'teams') continue;
    if (DO_DRAFT.includes(k)) { const caixa = { v: raiz[k] }; visita(caixa, true); raiz[k] = caixa.v; } else visita(raiz[k], false);
  }
  for (const n of s.news ?? []) if (n.playerIds) n.playerIds = n.playerIds.map(id => trocas.get(id)?.find(x => n.texto.includes(x.nome))?.novo ?? id);
  return [...trocas.values()].reduce((a, l) => a + l.length, 0);
}
