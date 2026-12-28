/** Números da carreira separados por clube. */
import { trocasDaCarreira } from './balanco';
import { linhaDoTempo } from './linhaTempo';
import type { GameState } from './types';

export interface NumerosClube { teamId: string; anos: number[]; v: number; d: number; e: number; playoffs: number; titulos: number; /** melhor campanha */ melhor: { ano: number; campanha: string } | null; trocas: number; ganhas: number; drafts: { ano: number; nota: string }[]; notaMedia: number | null }

export function numerosPorClube(s: GameState): NumerosClube[] {
  const por = new Map<string, NumerosClube>();
  const de = (id: string) => { let c = por.get(id); if (!c) por.set(id, c = { teamId: id, anos: [], v: 0, d: 0, e: 0, playoffs: 0, titulos: 0, melhor: null, trocas: 0, ganhas: 0, drafts: [], notaMedia: null }); return c; };
  const top = new Map<string, number>();
  for (const a of [...linhaDoTempo(s)].reverse()) {
    const c = de(a.teamId); if (a.campanha) c.anos.push(a.ano);   // a temporada que ainda não começou não conta
    const fim = a.marcos.find(m => m.ordem === 250);
    if (a.campanha) {
      const [v, d, e = 0] = a.campanha.split('-').map(Number), pct = v + d + e ? (v + e / 2) / (v + d + e) : -1; c.v += v; c.d += d; c.e += e;
      if (fim && pct > (top.get(a.teamId) ?? -1)) { top.set(a.teamId, pct); c.melhor = { ano: a.ano, campanha: a.campanha }; }
    }
    if (fim && !/Fora dos playoffs/.test(fim.txt)) c.playoffs++;
    if (fim?.tipo === 'titulo') c.titulos++;
  }
  for (const t of trocasDaCarreira(s)) { const c = por.get(t.t.a); if (c) { c.trocas++; if (t.venceu === 'voce') c.ganhas++; } }
  for (const d of s.classesDraft ?? []) por.get(d.teamId)?.drafts.push({ ano: d.ano, nota: d.notaFinal ?? d.notaDia });
  for (const c of por.values()) { const n = (s.notasAno ?? []).filter(x => x.teamId === c.teamId); if (n.length) c.notaMedia = Math.round(n.reduce((a, x) => a + x.pts, 0) / n.length); }
  for (const c of por.values()) if (!c.anos.length) c.anos.push(s.settings.temporada);
  return [...por.values()].sort((a, b) => b.anos[b.anos.length - 1] - a.anos[a.anos.length - 1]);
}
