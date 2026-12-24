/** A cadeira de GM também roda, e quem fica nela lembra das trocas que fez com você. */
import { placarDaTroca } from './balanco';
import { genNameUnico } from './data';
import { donoDe, gmDe, PERFIL_GM, type GM, type PerfilGM } from './donos';
import { notify, publishNews } from './messaging';
import { clamp, Rng } from './rng';
import { nomesStaff } from './offseason';
import { computeStandings } from './tiebreakers';
import type { GameState } from './types';

/** v: quanto ele cobra a mais (ou desconta) pelo que entrega; lembra: a troca que mais pesou. */
export interface MemoriaGM { v: number; lembra: string }

/** Refaz a conta com o que cada lado rendeu até agora, nas trocas das últimas três temporadas com o GM atual. */
export function atualizarMemoria(s: GameState) {
  const ano = s.settings.temporada, por = new Map<string, { saldo: number; base: number; pior: { x: number; txt: string } }>();
  for (const t of s.tradeLog) {
    if (!t.aceita || !t.itens || t.temporada < ano - 2) continue;
    const { vd, vr } = placarDaTroca(s, t), times = [t.b, ...(t.c ? [t.c] : [])];
    for (const id of times) {
      if (id === s.userTeam || t.temporada + (t.fase === 'OFF' ? 1 : 0) < (s.gms?.[id]?.desde ?? 0)) continue;
      const m = por.get(id) ?? { saldo: 0, base: 0, pior: { x: 0, txt: '' } }, x = (vr - vd) / times.length;
      m.saldo += x; m.base += Math.max(vd, vr) / times.length;
      if (Math.abs(x) > Math.abs(m.pior.x) || !m.pior.txt) { const i = [...t.itens.recebeu, ...t.itens.deu].find(k => k.playerId) ?? t.itens.recebeu[0]; m.pior = { x, txt: i ? `${i.nome.replace(/ \([^)]*\)$/, '')}, em ${t.temporada}` : `${t.temporada}` }; }
      por.set(id, m);
    }
  }
  s.memoriaGM = {};
  for (const [id, m] of por) { const v = Math.round(clamp(m.saldo / Math.max(20, m.base) * 0.2, -0.04, 0.1) * 100) / 100; if (Math.abs(v) >= 0.02) s.memoriaGM[id] = { v, lembra: m.pior.txt }; }
}
export function textoMemoria(s: GameState, teamId: string, curto = false): string {
  const m = s.memoriaGM?.[teamId]; if (!m) return '';
  const p = Math.round(Math.abs(m.v) * 100);
  return curto ? (m.v > 0 ? `cobra ${p}% a mais de você` : `dá ${p}% de desconto a você`) : m.v > 0 ? `Saiu perdendo com você (${m.lembra}) e cobra ${p}% a mais.` : `Saiu ganhando com você (${m.lembra}) e dá ${p}% de desconto.`;
}

const PERFIS = Object.keys(PERFIL_GM) as PerfilGM[];
/** Depois da temporada regular: campanha ruim derruba GMs. O novo sempre negocia de outro jeito. */
export function dancaDosGMs(s: GameState, rng: Rng): { teamId: string; sai: GM; entra: GM }[] {
  const st = computeStandings(s), out: { teamId: string; sai: GM; entra: GM }[] = [], usados = nomesStaff(s);
  for (const x of Object.values(s.gms ?? {})) usados.add(x.nome);
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    const sai = gmDe(s, t.id), w = st.get(t.id)?.winPct ?? 0.5, desde = s.gms?.[t.id]?.desde ?? 0;
    // quem é dono do time não se demite, e quem acabou de chegar ganha um segundo ano
    if (sai.nome === donoDe(t).nome || desde >= s.settings.temporada) continue;
    if (!rng.chance(w < 0.25 ? 0.4 : w < 0.36 ? 0.2 : 0)) continue;
    const livres = (s.gmsLivres ?? []).filter(x => x.perfil !== sai.perfil);
    const volta = livres.length && rng.chance(0.35) ? rng.pick(livres) : null;
    const entra: GM = volta ?? { nome: genNameUnico(rng, usados), perfil: rng.pick(PERFIS.filter(p => p !== sai.perfil)) };
    usados.add(entra.nome);
    s.gmsLivres = (s.gmsLivres ?? []).filter(x => x.nome !== entra.nome);
    (s.gms ??= {})[t.id] = { nome: entra.nome, perfil: entra.perfil, desde: s.settings.temporada + 1 };
    if (s.memoriaGM) delete s.memoriaGM[t.id];
    out.push({ teamId: t.id, sai: { nome: sai.nome, perfil: sai.perfil }, entra });
  }
  // os demitidos só entram no mercado para o ano que vem
  s.gmsLivres = [...(s.gmsLivres ?? []), ...out.map(x => x.sai)].slice(-12);
  if (out.length) {
    const sg = (id: string) => s.teams.find(t => t.id === id)!.sigla;
    publishNews(s, 'GMs', `Troca de GM em ${out.map(x => sg(x.teamId)).join(', ')} depois da temporada.`, { teamIds: out.map(x => x.teamId) });
    notify(s, { category: 'trade', priority: 'normal', sender: 'Escritório da Liga', senderIcon: '📜', subject: out.length > 1 ? `${out.length} times trocaram de GM` : `${sg(out[0].teamId)} trocou de GM`,
      body: out.map(x => `${sg(x.teamId)}: sai ${x.sai.nome} (${PERFIL_GM[x.sai.perfil][0]}), entra ${x.entra.nome} (${PERFIL_GM[x.entra.perfil][0]}). O novo GM ${PERFIL_GM[x.entra.perfil][1]}.`).join('\n') + '\n\nQuem chega não guarda mágoa das trocas antigas.', dataPayload: { trocaGM: true },
      availableActions: [{ id: 'goto-mt', label: 'Ver o mercado de trocas', kind: 'goto', screen: 'mercado-trocas' }] });
  }
  return out;
}
