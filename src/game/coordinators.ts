/** Estilo dos coordenadores: muda as chamadas automáticas e o perfil do time em campo. */
import type { GameState, Staff } from './types';

export type OcStyle = 'agressivo' | 'equilibrado' | 'conservador';
export type DcStyle = 'blitz' | 'equilibrado' | 'cobertura';
export type CoordStyle = OcStyle | DcStyle;

export const OC_STYLES: Record<OcStyle, { label: string; desc: string }> = {
  agressivo: { label: 'Agressivo', desc: 'Mais passes longos e mais 4ªs descidas tentadas. Mais pontos e mais turnovers.' },
  equilibrado: { label: 'Equilibrado', desc: 'Segue o plano de jogo sem exageros.' },
  conservador: { label: 'Conservador', desc: 'Corre mais, passe curto e chuta mais. Controla o relógio, rende menos pontos.' },
};
export const DC_STYLES: Record<DcStyle, { label: string; desc: string }> = {
  blitz: { label: 'Blitz', desc: 'Manda mais gente no QB: mais sacks, mas cede jogadas grandes.' },
  equilibrado: { label: 'Equilibrado', desc: 'Mistura pressão e cobertura.' },
  cobertura: { label: 'Cobertura', desc: 'Protege o fundo do campo: menos passes longos cedidos, menos sacks.' },
};

const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h ^ (h >>> 13)) >>> 0; };

export function styleOf(st: Staff[], role: 'Coordenador Ofensivo' | 'Coordenador Defensivo'): CoordStyle {
  const c = st.find(s => s.funcao === role);
  if (!c) return 'equilibrado';
  if (c.estilo) return c.estilo;
  const pool: CoordStyle[] = role === 'Coordenador Ofensivo' ? ['agressivo', 'equilibrado', 'conservador'] : ['blitz', 'equilibrado', 'cobertura'];
  return pool[hash(c.id + role) % 3];
}

export function setCoordStyle(s: GameState, role: 'Coordenador Ofensivo' | 'Coordenador Defensivo', estilo: CoordStyle) {
  const c = s.staff.find(x => x.teamId === s.userTeam && x.funcao === role);
  if (!c) return { ok: false, msg: 'Você não tem esse coordenador contratado.' };
  c.estilo = estilo;
  const label = role === 'Coordenador Ofensivo' ? OC_STYLES[estilo as OcStyle].label : DC_STYLES[estilo as DcStyle].label;
  return { ok: true, msg: `${c.nome} passa a chamar jogadas no estilo ${label.toLowerCase()}.` };
}

/* ---------- encaixe do estilo com o elenco ---------- */
import type { Player } from './types';

const media = (ps: Player[], pos: string[], n: number) => {
  const l = ps.filter(p => pos.includes(p.pos) && p.status !== 'PS' && p.status !== 'IR').sort((a, b) => b.ovr - a.ovr).slice(0, n);
  return l.length ? l.reduce((t, p) => t + p.ovr, 0) / l.length : 60;
};

/** −1 (o elenco briga com o estilo) a +1 (encaixe perfeito), para cada coordenador. */
export function encaixeEstilo(players: Player[], staff: Staff[], forca?: { oc?: CoordStyle; dc?: CoordStyle }): { oc: number; dc: number } {
  const ocs = forca?.oc ?? styleOf(staff, 'Coordenador Ofensivo'), dcs = forca?.dc ?? styleOf(staff, 'Coordenador Defensivo');
  const passe = (media(players, ['QB'], 1) * 2 + media(players, ['WR', 'TE'], 3) * 3) / 5;
  const chao = (media(players, ['RB'], 1) * 2 + media(players, ['OL'], 5) * 3) / 5;
  const pressao = media(players, ['DL', 'LB'], 5);
  const cobertura = media(players, ['CB', 'S'], 4);
  const f = (d: number) => Math.max(-1, Math.min(1, d / 6));
  return {
    oc: ocs === 'agressivo' ? f(passe - chao) : ocs === 'conservador' ? f(chao - passe) : 0,
    dc: dcs === 'blitz' ? f(pressao - cobertura) : dcs === 'cobertura' ? f(cobertura - pressao) : 0,
  };
}

export function rotuloEncaixe(v: number): { txt: string; cor: string } {
  if (v >= 0.4) return { txt: 'encaixa bem no elenco', cor: 'var(--color-grass)' };
  if (v <= -0.4) return { txt: 'briga com o elenco', cor: 'var(--color-blood)' };
  return { txt: 'encaixe neutro', cor: 'var(--color-dim)' };
}

/** Posição (1–32) do elenco de cada time pelo OVR médio dos titulares do ataque ou da defesa. */
export function rankTalento(s: GameState, unidade: 'of' | 'df'): Map<string, number> {
  const pos = unidade === 'of' ? ['QB', 'RB', 'WR', 'TE', 'OL'] : ['DL', 'LB', 'CB', 'S'];
  const l = s.teams.map(t => {
    const tit = s.players.filter(p => p.teamId === t.id && p.status === 'TIT' && pos.includes(p.pos));
    return { id: t.id, v: tit.length ? tit.reduce((a, p) => a + p.ovr, 0) / tit.length : 0 };
  }).sort((a, b) => b.v - a.v);
  return new Map(l.map((x, i) => [x.id, i + 1]));
}

/* ---------- evolução da comissão no fim da temporada ---------- */
export function evoluirComissao(s: GameState, campanha: Map<string, { winPct: number; playoffs: boolean }>, rng: { chance: (p: number) => boolean }): string[] {
  const meus: string[] = [];
  const tal = { of: rankTalento(s, 'of'), df: rankTalento(s, 'df') };
  for (const m of s.staff) {
    if (!m.teamId || m.isHuman) continue;
    m.experiencia += 1;
    const c = campanha.get(m.teamId);
    let sobe = 0.05 + (c?.playoffs ? 0.1 : 0) + ((c?.winPct ?? 0.5) - 0.5) * 0.3 + (m.experiencia < 8 ? 0.05 : 0) - (m.nivel >= 4 ? 0.04 : 0);
    let cai = (m.experiencia > 24 ? 0.14 : 0.03) + ((c?.winPct ?? 0.5) < 0.3 ? 0.05 : 0);
    // coordenadores: o que pesa é a unidade render acima ou abaixo do elenco que tem
    let motivo = '';
    const coord = m.funcao === 'Coordenador Ofensivo' ? 'of' : m.funcao === 'Coordenador Defensivo' ? 'df' : null;
    const ano = m.carreira?.find(x => x[0] === s.settings.temporada);
    if (coord && ano) {
      const saldo = (tal[coord].get(m.teamId) ?? 16) - ano[2];
      sobe = 0.04 + (saldo >= 8 ? 0.4 : saldo >= 4 ? 0.18 : 0) - (m.nivel >= 4 ? 0.05 : 0);
      cai = (m.experiencia > 24 ? 0.1 : 0.02) + (saldo <= -8 ? 0.4 : saldo <= -4 ? 0.18 : 0);
      motivo = saldo >= 4 ? `: a ${coord === 'of' ? 'ofensiva' : 'defesa'} foi a ${ano[2]}ª com o ${tal[coord].get(m.teamId)}º elenco` : saldo <= -4 ? `: a ${coord === 'of' ? 'ofensiva' : 'defesa'} foi só a ${ano[2]}ª com o ${tal[coord].get(m.teamId)}º elenco` : '';
    }
    // nas pontas a tendência é voltar ao meio: quem está em ★ aprende, ★★★★★ é difícil de manter
    if (m.nivel === 1) sobe += 0.15;
    if (m.nivel === 5) cai += 0.08;
    const antes = m.nivel;
    if (m.nivel < 5 && rng.chance(Math.max(0, sobe))) m.nivel++;
    else if (m.nivel > 1 && rng.chance(cai)) m.nivel--;
    m.evolucao = [...(m.evolucao ?? []).filter(e => e.ano !== s.settings.temporada), { ano: s.settings.temporada, de: antes, para: m.nivel, ...(coord ? { talento: tal[coord].get(m.teamId) } : {}) }].slice(-8);
    if (m.teamId === s.userTeam && m.nivel !== antes) meus.push(`${m.nome} (${m.funcao.toLowerCase()}) ${m.nivel > antes ? 'evoluiu' : 'caiu'} para ${'★'.repeat(m.nivel)}${motivo}`);
  }
  return meus;
}

/** Times da IA ajustam o estilo dos coordenadores ao elenco (alguns são teimosos e mantêm o seu). */
export function aiAjustarEstilos(s: GameState) {
  for (const t of s.teams) if (t.id !== s.userTeam) ajustarEstilosDoTime(s, t.id, true);
}
/** O estilo de cada coordenador que mais combina com o elenco. */
export function ajustarEstilosDoTime(s: GameState, teamId: string, teimosia = false, soVagos = false) {
  {
    const t = { id: teamId }, staff = s.staff.filter(x => x.teamId === t.id);
    const ps = s.players.filter(p => p.teamId === t.id);
    for (const [role, k, ops] of [['Coordenador Ofensivo', 'oc', Object.keys(OC_STYLES)], ['Coordenador Defensivo', 'dc', Object.keys(DC_STYLES)]] as const) {
      const c = staff.find(x => x.funcao === role);
      if (!c || (soVagos && c.estilo) || (teimosia && hash(c.id + 'teimoso') % 4 === 0)) continue;
      const best = (ops as CoordStyle[]).map(e => ({ e, v: encaixeEstilo(ps, staff, { [k]: e })[k] })).sort((a, b) => b.v - a.v)[0];
      c.estilo = best.v >= 0.25 ? best.e : 'equilibrado';
    }
  }
}
