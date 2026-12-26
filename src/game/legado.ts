/**
 * Legado da franquia: lendas (ex-jogadores marcantes), Ring of Honor, camisas aposentadas
 * e o discurso de indução ao Hall of Fame de quem passou pelo seu time.
 */
import type { GameState, HallOfFameEntry, Player, Pos } from './types';
import { galeriaDoTime, MARCOS, type MarcoId, type PatchId } from './premios';
import { notify } from './messaging';
import { pushNews, teamById } from './season';
import { clamp } from './rng';
import { POS_STATS } from './data';

export interface Lenda {
  playerId: string; nome: string; pos: Pos; teamId: string;
  de: number; ate: number; temporadas: number;
  /** pontos de legado com ESTE time (temporadas + conquistas vestindo a camisa) */
  legado: number;
  numero: number;
  destaques: string[];
  ring?: number;      // ano de entrada no Ring of Honor
  camisa?: number;    // ano em que a camisa foi aposentada
  hof?: boolean;
  /** números com a camisa deste time: [rótulo, total] e o OVR de pico */
  stats?: [string, number][];
  pico?: number;
  mentor?: number;    // voltou como técnico assistente da posição
  embaixador?: number;
}

/** Ring of Honor exige 10 pontos de legado; aposentar a camisa, 20 (ou Hall of Fame). */
export const MIN_RING = 10;
export const MIN_CAMISA = 20;

const PESO: Partial<Record<PatchId, number>> = { mvp: 6, opoy: 4, dpoy: 4, allpro1: 3, allpro2: 2, probowl: 2, campeao: 3, oroy: 2, droy: 2, cpoy: 2, moy: 3 };
const peso = (id: PatchId) => PESO[id] ?? (id.startsWith('marco_') ? 3 : 1);

/** Número de camisa estável (o jogo não guarda números): sai do id, dentro da faixa da posição na NFL. */
const FAIXA: Record<Pos, [number, number]> = { QB: [1, 19], K: [1, 19], P: [1, 19], RB: [20, 49], CB: [20, 49], S: [20, 49], WR: [10, 19], TE: [80, 89], LB: [40, 59], OL: [60, 79], DL: [90, 99] };
export function numeroCamisa(p: Pick<Player, 'id' | 'pos' | 'numero'>): number {
  if (p.numero) return p.numero;
  let h = 0; for (const c of p.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [a, b] = FAIXA[p.pos]; return a + (h % (b - a + 1));
}

/** Na aposentadoria: registra o jogador como lenda de cada time onde marcou época. */
export function registrarLenda(s: GameState, p: Player) {
  const anosPorTime = new Map<string, number[]>();
  for (const h of p.hist ?? []) anosPorTime.set(h[1], [...(anosPorTime.get(h[1]) ?? []), h[0]]);
  for (const [teamId, anos] of anosPorTime) {
    if (anos.length < 3 || !s.teams.some(t => t.id === teamId)) continue;
    const itens = galeriaDoTime(s, teamId).filter(x => x[2] === p.id);
    const legado = anos.length + itens.reduce((a, x) => a + peso(x[1]), 0);
    if (legado < 8) continue;
    const cont = new Map<string, number>();
    for (const x of itens) cont.set(x[1], (cont.get(x[1]) ?? 0) + 1);
    const nomes: Record<string, string> = { mvp: 'MVP', opoy: 'OPOY', dpoy: 'DPOY', allpro1: 'All-Pro', allpro2: 'All-Pro 2º time', probowl: 'Pro Bowl', campeao: 'Super Bowl' };
    const destaques = [...cont.entries()].filter(([k]) => nomes[k]).map(([k, n]) => `${n > 1 ? `${n}× ` : ''}${nomes[k]}`);
    for (const [k] of cont) if (k.startsWith('marco_')) destaques.push(MARCOS[k.slice(6) as MarcoId].curto);
    const hs = (p.hist ?? []).filter(h => h[1] === teamId);
    const defs = POS_STATS[p.pos].filter((d, i, a) => a.findIndex(x => x.k === d.k) === i);
    const stats = defs.map(d => [d.label, hs.reduce((a, h) => a + Number(h[4 + POS_STATS[p.pos].indexOf(d)] ?? 0), 0)] as [string, number]);
        (s.lendas ??= []).push({ playerId: p.id, nome: p.nome, pos: p.pos, teamId, de: Math.min(...anos), ate: Math.max(...anos), temporadas: anos.length, legado, numero: numeroCamisa(p), destaques,
      stats, pico: Math.max(...hs.map(h => h[2])) });
  }
}

export const lendasDoTime = (s: GameState, teamId: string) => (s.lendas ?? []).filter(l => l.teamId === teamId).sort((a, b) => b.legado - a.legado);

/** Times da IA homenageiam suas lendas sozinhos na offseason. */
export function homenagensIA(s: GameState) {
  const ano = s.settings.temporada;
  for (const l of s.lendas ?? []) {
    if (l.teamId === s.userTeam) continue;
    if (!l.ring && l.legado >= MIN_RING + 4) l.ring = ano;
    if (!l.camisa && (l.legado >= MIN_CAMISA + 6 || (l.hof && l.legado >= MIN_CAMISA))) l.camisa = ano;
  }
}

/** Ação do usuário: Ring of Honor (cerimônia no intervalo, torcida e vestiário animados). */
export function entrarRing(s: GameState, playerId: string): string | null {
  const l = (s.lendas ?? []).find(x => x.playerId === playerId && x.teamId === s.userTeam);
  if (!l || l.ring) return null;
  if (l.legado < MIN_RING) return `${l.nome} precisa de ${MIN_RING} pontos de legado (tem ${l.legado}).`;
  const t = teamById(s, s.userTeam);
  l.ring = s.settings.temporada;
  t.moral = clamp(t.moral + 2, 0, 100);
  t.reputacao = Math.min(100, t.reputacao + 1);
  pushNews(s, 'RING OF HONOR', `${t.nome} homenageiam ${l.nome} (${l.pos}, ${l.de}–${l.ate}) no Ring of Honor do ${t.estadioNome}.`);
  return null;
}

/** Ação do usuário: aposentar a camisa (cerimônia, venda de camisas e moral da torcida). */
export function aposentarCamisa(s: GameState, playerId: string): string | null {
  const l = (s.lendas ?? []).find(x => x.playerId === playerId && x.teamId === s.userTeam);
  if (!l || l.camisa) return null;
  if (l.legado < MIN_CAMISA && !l.hof) return `Para aposentar a camisa ${l.numero}, ${l.nome} precisa de ${MIN_CAMISA} pontos de legado ou do Hall of Fame.`;
  const t = teamById(s, s.userTeam);
  l.camisa = s.settings.temporada; l.ring ??= s.settings.temporada;
  t.moral = clamp(t.moral + 4, 0, 100);
  t.reputacao = Math.min(100, t.reputacao + 2);
  t.dinheiro = Math.round((t.dinheiro + 2) * 10) / 10;
  pushNews(s, 'CAMISA APOSENTADA', `Ninguém mais vestirá a ${l.numero} de ${t.nome}: a camisa de ${l.nome} foi aposentada. Torcida em festa e $2M em vendas de produtos.`);
  return null;
}

/* ---------- discurso de indução ---------- */

function hashStr(x: string) { let h = 0; for (const c of x) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h; }

/** Indução ao Hall of Fame: se o jogador passou pelo seu time, você recebe o discurso. */
export function inducaoHof(s: GameState, e: HallOfFameEntry) {
  const l = (s.lendas ?? []).filter(x => x.playerId === e.playerId);
  for (const x of l) x.hof = true;
  const meu = l.find(x => x.teamId === s.userTeam);
  if (!meu && !e.times?.includes(s.userTeam)) return;
  const t = teamById(s, s.userTeam);
  const h = hashStr(e.playerId);
  const abre = ['Eu era só um garoto com um sonho', 'Ninguém acreditava em mim no começo', 'Quero começar agradecendo a quem me ensinou a levantar depois de cada derrota', 'Treze anos de pancada e eu faria tudo de novo'][h % 4];
  const meio = meu
    ? `${meu.de === meu.ate ? `Em ${meu.de}` : `De ${meu.de} a ${meu.ate}`}, ${t.cidade} foi a minha casa. Cada domingo no ${t.estadioNome} era uma festa.`
    : `Passei por ${t.cidade} e levo essa torcida no peito.`;
  const fecha = ['Esse busto é de vocês também.', 'Obrigado, e boa noite, Canton!', 'Nunca parem de gritar.', 'Eu vou estar sempre na arquibancada com vocês.'][(h >> 3) % 4];
  notify(s, {
    category: 'media', sender: 'Hall of Fame', senderIcon: '🏛', priority: 'normal',
    subject: `${e.nome} entra no Hall of Fame e lembra de ${t.cidade} no discurso`,
    body: [
      `"${abre}. ${meio} ${fecha}"`,
      '',
      meu && !meu.camisa ? `Momento ideal para aposentar a camisa ${meu.numero} em Liga & história > Franquia.` : 'A torcida acompanhou a cerimônia em Canton.',
    ].join('\n'),
    availableActions: [{ id: 'goto-hist', label: 'Ver lendas da franquia', kind: 'goto', screen: 'history' }],
  });
  t.moral = clamp(t.moral + 2, 0, 100);
}

/* ---------- mentores, embaixador e dia da lenda ---------- */

export const MAX_MENTORES = 2;
const minhaLenda = (s: GameState, playerId: string) => (s.lendas ?? []).find(x => x.playerId === playerId && x.teamId === s.userTeam);

/** Volta como técnico assistente da posição: jovens (até 25) da mesma posição evoluem mais. */
export function chamarMentor(s: GameState, playerId: string): string | null {
  const l = minhaLenda(s, playerId); if (!l) return null;
  if (l.mentor) { l.mentor = undefined; return null; }
  if (!l.ring) return 'Primeiro, coloque a lenda no Ring of Honor.';
  if (lendasDoTime(s, s.userTeam).filter(x => x.mentor).length >= MAX_MENTORES) return `No máximo ${MAX_MENTORES} lendas na comissão.`;
  l.mentor = s.settings.temporada;
  pushNews(s, 'COMISSÃO', `${l.nome} volta a ${teamById(s, s.userTeam).cidade} como técnico assistente de ${l.pos}.`);
  return null;
}

/** Embaixador do clube: a franquia fica mais atraente para agentes livres (reputação). */
export function nomearEmbaixador(s: GameState, playerId: string): string | null {
  const l = minhaLenda(s, playerId); if (!l || l.embaixador) return null;
  if (!l.ring) return 'Primeiro, coloque a lenda no Ring of Honor.';
  const atual = lendasDoTime(s, s.userTeam).find(x => x.embaixador);
  if (atual) atual.embaixador = undefined;
  l.embaixador = s.settings.temporada;
  const t = teamById(s, s.userTeam);
  if (!atual) t.reputacao = Math.min(100, t.reputacao + 3);
  pushNews(s, 'EMBAIXADOR', `${l.nome} é o novo embaixador de ${t.nome}.`);
  return null;
}

/** Bônus de evolução para jovens da posição de um mentor do time. */
export function bonusMentor(s: GameState, p: Player): number {
  if (!p.teamId || p.idade > 25) return 0;
  return (s.lendas ?? []).some(l => l.teamId === p.teamId && l.mentor && l.pos === p.pos) ? 0.5 : 0;
}

/** Dia da lenda: o próximo jogo em casa é dedicado a ela (uma vez por temporada). */
export function marcarDiaDaLenda(s: GameState, playerId: string): string | null {
  const l = minhaLenda(s, playerId); if (!l) return null;
  if (!l.ring) return 'O dia da lenda é para quem está no Ring of Honor.';
  if (s.diaDaLenda?.temporada === s.settings.temporada) return s.diaDaLenda.feito ? 'O dia da lenda desta temporada já aconteceu.' : `Já marcado para ${(s.lendas ?? []).find(x => x.playerId === s.diaDaLenda!.playerId)?.nome}.`;
  s.diaDaLenda = { temporada: s.settings.temporada, playerId, feito: false };
  return null;
}

/** Chamado ao registrar um resultado: aplica o dia da lenda no primeiro jogo em casa. */
export function aplicarDiaDaLenda(s: GameState, casaId: string) {
  const d = s.diaDaLenda;
  if (!d || d.feito || d.temporada !== s.settings.temporada || casaId !== s.userTeam || s.settings.fase === 'PRE') return;
  const l = (s.lendas ?? []).find(x => x.playerId === d.playerId);
  const t = teamById(s, s.userTeam);
  d.feito = true;
  t.dinheiro = Math.round((t.dinheiro + 1.5) * 10) / 10;
  t.moral = clamp(t.moral + 3, 0, 100);
  pushNews(s, 'DIA DA LENDA', `${t.estadioNome} lotado no dia de ${l?.nome ?? 'uma lenda'}: camisas ${l?.numero ?? ''} nas arquibancadas e $1,5M a mais na bilheteria.`);
}

/** "O novo X?": o melhor jogador atual do time na mesma posição, comparado à lenda por temporada. */
export function herdeiro(s: GameState, l: Lenda) {
  const p = s.players.filter(x => x.teamId === s.userTeam && x.pos === l.pos).sort((a, b) => b.ovr - a.ovr)[0];
  if (!p || !l.stats) return null;
  const defs = POS_STATS[l.pos].filter((d, i, a) => a.findIndex(x => x.k === d.k) === i);
  const hs = (p.hist ?? []).filter(h => h[1] === s.userTeam);
  const somaTemporada = s.settings.fase !== 'OFF' && p.stats.jogos > 0;   // na offseason o ano já está no histórico
  const temps = hs.length + (somaTemporada ? 1 : 0);
  const linhas = defs.map((d, i) => {
    const idx = POS_STATS[l.pos].indexOf(d);
    const atual = hs.reduce((a, h) => a + Number(h[4 + idx] ?? 0), 0) + (somaTemporada ? p.stats[d.k] ?? 0 : 0);
    return { label: d.label, lenda: l.stats![i][1] / Math.max(1, l.temporadas), atual: atual / Math.max(1, temps) };
  });
  return { p, temps, linhas };
}
