/** A cadeira de GM também roda, e quem fica nela lembra das trocas que fez com você. */
import { placarDaTroca } from './balanco';
import { genNameUnico } from './data';
import { NIVEL_RIVAL } from './rivalidade';
import { cobraDoGM, donoDe, gmDe, PERFIL_GM, procuraDoGM, type GM, type PerfilGM } from './donos';
import { notify, publishNews } from './messaging';
import { clamp, Rng } from './rng';
import { nomesStaff } from './offseason';
import { playersOf } from './season';
import { carenciasElenco } from './valor';
import { computeStandings } from './tiebreakers';
import type { GameState, Player, Pos } from './types';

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
  const m = s.memoriaGM?.[teamId], r = s.rivaisGM?.[teamId], v = cobraDoGM(s, teamId), p = Math.round(Math.abs(v) * 100);
  const conta = v > 0 ? `cobra ${p}% a mais` : v < 0 ? `dá ${p}% de desconto` : 'as duas coisas se anulam no preço';
  if (r) return curto ? `${NIVEL_RIVAL[r.v]}: ${conta}` : `${r.v === 1 ? 'Há um atrito entre vocês' : r.v === 2 ? 'Virou seu rival' : 'É seu inimigo'} (${r.motivo})${m ? `, e ${m.v > 0 ? 'saiu perdendo' : 'saiu ganhando'} em troca com você (${m.lembra})` : ''}: ${conta}.`;
  if (!m) return '';
  return curto ? (v > 0 ? `${conta} de você` : `${conta} a você`) : `${v > 0 ? 'Saiu perdendo' : 'Saiu ganhando'} com você (${m.lembra}) e ${conta}.`;
}

/** Primeira entrevista: o que ele procura e quem ele aceita vender. Vale até o fim da temporada seguinte. */
export function entrevistaDoGM(s: GameState, teamId: string, perfil: PerfilGM): { procura: Pos[]; vende?: string } {
  const l = playersOf(s, teamId).filter(p => p.status !== 'PS' && p.status !== 'IR' && !p.tag && p.pos !== 'K' && p.pos !== 'P');
  const alvo = perfil === 'jovens' || perfil === 'escolhas' ? l.filter(p => p.idade >= 28) : perfil === 'veteranos' || perfil === 'agressivo' ? l.filter(p => p.idade <= 25) : l.filter(p => p.contrato <= 1);
  return { procura: carenciasElenco(s, teamId).slice(0, 2).map(c => c.pos), vende: alvo.filter(p => p.ovr >= 74 && p.ovr <= 88).sort((a, b) => b.ovr - a.ovr)[0]?.id };
}
export interface EntrevistaGM { teamId: string; gm: GM; procura: Pos[]; vende?: Player; /** jogadores seus nas posições que ele procura */ seus: Player[] }
/** Entrevistas que ainda valem, para a tela de trocas. */
export function entrevistasAtivas(s: GameState): EntrevistaGM[] {
  return Object.keys(s.gms ?? {}).filter(id => id !== s.userTeam && procuraDoGM(s, id)).map(id => {
    const g = s.gms![id], procura = g.procura ?? [];
    return { teamId: id, gm: g, procura, vende: s.players.find(p => p.id === g.vende && p.teamId === id),
      seus: playersOf(s, s.userTeam).filter(p => procura.includes(p.pos) && !p.tag && p.status !== 'PS' && p.status !== 'IR').sort((a, b) => b.ovr - a.ovr).slice(0, 3) };
  }).filter(x => x.procura.length || x.vende);
}
/** Ele conseguiu quem queria: a posição sai da lista. */
export function atenderGM(s: GameState, teamId: string, chegaram: Pos[]) {
  const g = s.gms?.[teamId]; if (g?.procura) g.procura = g.procura.filter(p => !chegaram.includes(p));
}
const fala = (s: GameState, x: { teamId: string }) => {
  const g = s.gms![x.teamId], v = s.players.find(p => p.id === g.vende);
  return `${g.procura?.length ? ` Procura ${g.procura.join(' e ')} e paga 10% a mais por isso.` : ''}${v ? ` Aceita conversar por ${v.nome} (${v.pos}, ${v.ovr}).` : ''}`;
};

const PERFIS = Object.keys(PERFIL_GM) as PerfilGM[];
/** Depois da temporada regular: campanha ruim derruba GMs. O novo sempre negocia de outro jeito. */
export function dancaDosGMs(s: GameState, rng: Rng): { teamId: string; sai: GM; entra: GM }[] {
  const st = computeStandings(s), out: { teamId: string; sai: GM; entra: GM }[] = [], usados = nomesStaff(s);
  for (const x of Object.values(s.gms ?? {})) usados.add(x.nome);
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    const sai = gmDe(s, t.id), w = st.get(t.id)?.winPct ?? 0.5, desde = s.gms?.[t.id]?.desde ?? 0;
    // quem é dono do time não se demite, e quem acabou de chegar ganha um segundo ano
    if (sai.nome === donoDe(s, t).nome || desde >= s.settings.temporada) continue;
    if (!rng.chance(w < 0.25 ? 0.4 : w < 0.36 ? 0.2 : 0)) continue;
    out.push(trocarGM(s, t.id, rng, usados));
  }
  // os demitidos só entram no mercado para o ano que vem
  s.gmsLivres = [...(s.gmsLivres ?? []), ...out.map(x => x.sai)].slice(-12);
  avisarTroca(s, out);
  return out;
}
/** Tira o GM atual e contrata outro, com perfil diferente. */
export function trocarGM(s: GameState, teamId: string, rng: Rng, usados: Set<string>): { teamId: string; sai: GM; entra: GM } {
    const sai = gmDe(s, teamId);
    const livres = (s.gmsLivres ?? []).filter(x => x.perfil !== sai.perfil);
    const volta = livres.length && rng.chance(0.35) ? rng.pick(livres) : null;
    const entra: GM = volta ?? { nome: genNameUnico(rng, usados), perfil: rng.pick(PERFIS.filter(p => p !== sai.perfil)) };
    usados.add(entra.nome);
    s.gmsLivres = (s.gmsLivres ?? []).filter(x => x.nome !== entra.nome);
    (s.gms ??= {})[teamId] = { nome: entra.nome, perfil: entra.perfil, desde: s.settings.temporada + 1, ...entrevistaDoGM(s, teamId, entra.perfil) };
    if (s.memoriaGM) delete s.memoriaGM[teamId];
    if (s.rivaisGM) delete s.rivaisGM[teamId];
    return { teamId, sai: { nome: sai.nome, perfil: sai.perfil }, entra };
}
export function avisarTroca(s: GameState, out: { teamId: string; sai: GM; entra: GM }[]) {
  if (out.length) {
    const sg = (id: string) => s.teams.find(t => t.id === id)!.sigla;
    publishNews(s, 'GMs', `Troca de GM em ${out.map(x => sg(x.teamId)).join(', ')} depois da temporada.`, { teamIds: out.map(x => x.teamId) });
    notify(s, { category: 'trade', priority: 'normal', sender: 'Escritório da Liga', senderIcon: '📜', subject: out.length > 1 ? `${out.length} times trocaram de GM` : `${sg(out[0].teamId)} trocou de GM`,
      body: out.map(x => `${sg(x.teamId)}: sai ${x.sai.nome} (${PERFIL_GM[x.sai.perfil][0]}), entra ${x.entra.nome} (${PERFIL_GM[x.entra.perfil][0]}). O novo GM ${PERFIL_GM[x.entra.perfil][1]}.${fala(s, x)}`).join('\n') + '\n\nQuem chega não guarda mágoa das trocas antigas.', dataPayload: { trocaGM: true },
      availableActions: [{ id: 'goto-mt', label: 'Ver o mercado de trocas', kind: 'goto', screen: 'mercado-trocas' }] });
  }
}
