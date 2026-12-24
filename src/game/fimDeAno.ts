/** Fim de temporada: a nota do ano, por área, e as três prioridades da offseason. */
import { avaliarTrocas } from './balanco';
import { calcExpectations } from './contracts';
import { startersFor } from './data';
import { ALVO_POS } from './offseason';
import { activeOwnerGoal } from './ownership';
import { capUsed, fmtM, pendentesDoUsuario, playersOf, teamStrength } from './season';
import { tabelaComSeeds } from './tiebreakers';
import type { GameState, Pos, Screen } from './types';

export type NotaAno = 'A' | 'B' | 'C' | 'D' | 'F';
export interface AreaAno { area: string; pts: number; txt: string }
export interface BalancoAno { ano: number; teamId: string; nota: NotaAno; pts: number; areas: AreaAno[] }
export interface Prioridade { titulo: string; porque: string; tela: Screen; botao: string }

const lim = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
export const letraAno = (p: number): NotaAno => p >= 80 ? 'A' : p >= 63 ? 'B' : p >= 45 ? 'C' : p >= 29 ? 'D' : 'F';
const plural = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;

/** Roda no fim da temporada, antes de o elenco envelhecer. Só pesa o que você controla no ano. */
export function fecharAno(s: GameState): BalancoAno {
  const id = s.userTeam, st = tabelaComSeeds(s), me = st.get(id)!, ano = s.settings.temporada;
  const forca = s.teams.filter(t => teamStrength(s, t.id) > teamStrength(s, id)).length + 1, pos = [...st.values()].filter(x => x.winPct > me.winPct).length + 1;
  const areas: AreaAno[] = [{ area: 'Campanha', pts: lim(me.winPct * 80 + 16 + (forca - pos) * 1.2), txt: `${me.wins}-${me.losses}${me.ties ? `-${me.ties}` : ''}: ${pos}ª campanha da liga com o ${forca}º elenco.` }];
  const po = s.matches.filter(m => m.fase === 'PO' && m.jogada && (m.casa === id || m.fora === id)), campeao = s.campeoes.some(c => c.temporada === ano && c.teamId === id), ult = Math.max(0, ...po.map(m => m.rodada));
  areas.push({ area: 'Playoffs', pts: campeao ? 100 : ult ? [0, 62, 74, 86, 94][ult] : me.playoffSeed != null ? 62 : lim(42 - Math.max(0, me.gamesBehind) * 5), txt: campeao ? 'Campeão do Super Bowl.' : ult ? `Parou ${['', 'no Wild Card', 'na rodada divisional', 'na final de conferência', 'no Super Bowl'][ult]}.` : 'Não se classificou.' });
  const meta = activeOwnerGoal(s);
  if (meta) areas.push({ area: 'Meta do dono', pts: meta.status === 'achieved' ? 92 : lim(meta.progress * 0.6), txt: `${meta.title}: ${meta.status === 'achieved' ? 'cumprida' : 'não cumprida'}.` });
  const jovens = playersOf(s, id).filter(p => p.idade <= 25 && p.status !== 'PS'), jogaram = jovens.filter(p => p.stats.jogos >= 8);
  areas.push({ area: 'Jovens', pts: lim(30 + jogaram.length * 7), txt: `${plural(jogaram.length, 'jogador', 'jogadores')} de até 25 anos em 8 ou mais jogos.` });
  const tr = avaliarTrocas(s, ano);
  if (tr.nota) areas.push({ area: 'Trocas', pts: { A: 90, B: 74, C: 58, D: 42, F: 22 }[tr.nota], txt: `${plural(tr.lista.length, 'troca', 'trocas')} no ano.` });
  const PESO: Record<string, number> = { Campanha: 4, Playoffs: 3, 'Meta do dono': 2, Jovens: 1, Trocas: 1 };
  const pts = Math.round(areas.reduce((a, x) => a + x.pts * PESO[x.area], 0) / areas.reduce((a, x) => a + PESO[x.area], 0));
  const b: BalancoAno = { ano, teamId: id, nota: letraAno(pts), pts, areas };
  s.notasAno = [...(s.notasAno ?? []).filter(x => x.ano !== ano), b].slice(-30);
  return b;
}

/** Titulares da posição contra os da liga: quantos times estão melhor. */
function lugarNaPosicao(s: GameState, pos: Pos): { lugar: number; media: number } {
  const media = (id: string) => { const n = startersFor(s.teams.find(t => t.id === id)!.tactics)[pos] ?? 1, l = playersOf(s, id).filter(p => p.pos === pos && p.status !== 'PS').map(p => p.ovr).sort((a, b) => b - a).slice(0, n); while (l.length < n) l.push(50); return l.reduce((a, v) => a + v, 0) / Math.max(1, n); };
  const eu = media(s.userTeam); return { lugar: s.teams.filter(t => media(t.id) > eu).length + 1, media: eu };
}
const PESO_POS: Record<Pos, number> = { QB: 1.6, OL: 1.3, DL: 1.3, WR: 1.15, LB: 1.1, CB: 1.1, S: 0.9, TE: 0.8, RB: 0.8, K: 0.4, P: 0.3 };
const POS_TXT: Record<Pos, string> = { QB: 'quarterback', RB: 'running back', WR: 'recebedores', TE: 'tight end', OL: 'linha ofensiva', DL: 'linha defensiva', LB: 'linebackers', CB: 'cornerbacks', S: 'safeties', K: 'kicker', P: 'punter' };

/** O que mais importa agora, na fase em que você está. Muda conforme você resolve. */
export function prioridades(s: GameState): Prioridade[] {
  const ph = s.offPhase ?? 1, out: (Prioridade & { peso: number })[] = [], livre = s.settings.cap - capUsed(s, s.userTeam);
  const mercado = ph <= 2 ? { tela: 'mercado' as Screen, botao: 'Ver o mercado' } : { tela: 'draft' as Screen, botao: 'Ver o Draft' };
  if (livre < 0) out.push({ peso: 200, titulo: `Abrir ${fmtM(-livre)} no teto`, porque: 'A folha passou do limite. Reestruture ou dispense antes de contratar.', tela: 'planejamento', botao: 'Ver a folha' });
  const pend = pendentesDoUsuario(s).filter(p => p.ovr >= 72).sort((a, b) => b.ovr * PESO_POS[b.pos] - a.ovr * PESO_POS[a.pos]);
  if (ph === 1 && pend.length) { const p = pend[0], e = calcExpectations(p, s.settings.inflacao), resto = pend.length - 1;
    out.push({ peso: 30 + p.ovr * PESO_POS[p.pos] * 1.2, titulo: `Renovar com ${p.nome}`, porque: `${p.pos}, OVR ${p.ovr}, pede ${fmtM(e.aav)} por ano. ${livre < e.aav ? 'Hoje não cabe no teto. ' : ''}${resto ? `Mais ${plural(resto, 'titular vence', 'titulares vencem')} contrato.` : 'Sem acordo, vai ao mercado.'}`, tela: 'offseason', botao: 'Ver contratos' }); }
  const sair = new Set(pendentesDoUsuario(s).map(p => p.pos));
  const fracas = (Object.keys(ALVO_POS) as Pos[]).map(pos => ({ pos, ...lugarNaPosicao(s, pos) })).filter(x => x.lugar >= 18).sort((a, b) => b.lugar * PESO_POS[b.pos] - a.lugar * PESO_POS[a.pos]);
  fracas.slice(0, 3).forEach((x, i) => out.push({ peso: x.lugar * PESO_POS[x.pos] * 3.4 - i * 4, titulo: `Reforçar ${POS_TXT[x.pos]}`, porque: `${x.lugar}º da liga na posição, média ${Math.round(x.media)}.${ph === 1 && sair.has(x.pos) ? ' Há contrato vencendo aí.' : ''}`, ...mercado }));
  const velho = playersOf(s, s.userTeam).filter(p => p.status === 'TIT' && p.ovr >= 74 && p.idade >= (p.pos === 'RB' ? 28 : p.pos === 'QB' ? 36 : p.pos === 'K' || p.pos === 'P' ? 40 : 31)).sort((a, b) => b.ovr * PESO_POS[b.pos] - a.ovr * PESO_POS[a.pos])[0];
  if (velho) out.push({ peso: 48 * PESO_POS[velho.pos], titulo: `Preparar a sucessão de ${velho.nome}`, porque: `${velho.pos}, ${velho.idade} anos. A nota costuma cair a partir daqui.`, tela: 'draft', botao: 'Ver novatos' });
  if (livre > 45) out.push({ peso: 42, titulo: `Usar ${fmtM(livre)} de espaço`, porque: 'Poucos times têm tanto para gastar. Dá para disputar uma estrela.', tela: 'mercado', botao: 'Ver o mercado' });
  if (out.length < 3) out.push({ peso: 5, titulo: 'Buscar talento no Draft', porque: 'Sem urgência: escolha o melhor jogador disponível.', tela: 'scouting', botao: 'Ver scouting' });
  if (out.length < 3) out.push({ peso: 4, titulo: 'Estender quem está no último ano', porque: 'Renovar cedo sai mais barato do que no mercado.', tela: 'negociacoes', botao: 'Ver contratos' });
  if (out.length < 3) out.push({ peso: 3, titulo: 'Cuidar da comissão técnica', porque: 'Um coordenador melhor rende o ano todo.', tela: 'staff', botao: 'Ver comissão' });
  return out.sort((a, b) => b.peso - a.peso).slice(0, 3).map(({ peso: _, ...p }) => p);
}
