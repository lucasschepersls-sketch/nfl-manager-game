/** Nome do estádio: a cada cinco anos, empresas (inventadas) disputam o nome; o time troca torcida por dinheiro, ou não. */
import type { GameState, Team } from './types';
import { notify, publishNews } from './messaging';
import { teamById } from './season';
import { clamp } from './rng';
import { fmtM } from './negotiations';

export interface Naming { ate: number; /** $M por ano; 0 = manteve o nome */ valor: number; empresa?: string }
const GRANDES = ['Orvanta Bank', 'Brixlow Energy', 'Telvaro', 'Nimbrel Cloud', 'Quandrel Motors', 'Zentrava'];
const LOCAIS = ['Harvenny Foods', 'Dovelark Brewing', 'Pellwick Hardware', 'Tindermoor Farms', 'Ostrelle Coffee'];
const ANOS = 5;
const h = (x: string) => { let v = 7; for (const c of x) v = (v * 31 + c.charCodeAt(0)) >>> 0; return v; };
/** A primeira proposta chega entre a 2ª e a 4ª temporada. */
const primeiro = (t: Team) => 2027 + h(t.id) % 3;

export interface OfertaNome { id: string; empresa?: string; valor: number; torcida: number }
export function ofertasNome(s: GameState): OfertaNome[] {
  const t = teamById(s, s.userTeam), k = h(t.id) + s.settings.temporada, mult = s.settings.inflacao * (0.8 + t.reputacao / 250);
  const v = (x: number) => Math.round(x * mult * 2) / 2;
  const usa = new Set(s.teams.map(x => x.naming?.empresa)), acha = (l: string[]) => { for (let i = 0; i < l.length; i++) { const e = l[(k + i) % l.length]; if (!usa.has(e)) return e; } return l[k % l.length]; };
  return [{ id: 'ne_grande', empresa: acha(GRANDES), valor: v(10), torcida: -4 }, { id: 'ne_local', empresa: acha(LOCAIS), valor: v(5), torcida: 1 }, { id: 'ne_manter', valor: 0, torcida: 5 }];
}

/** Virada do ano: paga os contratos em vigor e, no seu time, abre a disputa quando o acordo acaba. */
export function anoDoNome(s: GameState) {
  const ano = s.settings.temporada;
  for (const t of s.teams) if (t.naming?.valor && t.naming.ate >= ano) t.dinheiro = Math.round((t.dinheiro + t.naming.valor) * 100) / 100;
  const t = teamById(s, s.userTeam); if (t.naming ? t.naming.ate >= ano : ano < primeiro(t)) return;
  const l = ofertasNome(s), sinal = (x: number) => (x > 0 ? `+${x}` : `−${-x}`);
  notify(s, { category: 'front_office', priority: 'normal', sender: 'Departamento comercial', senderIcon: '🏟️', subject: 'Quem dá nome ao estádio?',
    body: `O acordo do nome acabou, e há propostas de ${ANOS} anos. A pressão da torcida atrapalha o adversário nos jogos em casa.\n\n${l.map(o => o.empresa ? `• ${o.empresa} Stadium: ${fmtM(o.valor)} por ano, torcida ${sinal(o.torcida)}` : `• Manter ${t.estadioNome}: sem dinheiro novo, torcida ${sinal(o.torcida)}`).join('\n')}\n\nSem resposta até a temporada regular, o nome fica.`,
    dataPayload: { nome: l }, availableActions: l.map(o => ({ id: o.id, label: o.empresa ?? 'Manter o nome', kind: 'camp' as const })) });
}

const pendente = (s: GameState) => s.messages.find(x => x.dataPayload?.nome && x.season === s.settings.temporada && x.availableActions?.length);
export function escolherNome(s: GameState, id: string): { ok: boolean; msg: string } {
  const t = teamById(s, s.userTeam), ano = s.settings.temporada, m = pendente(s), o = (m?.dataPayload?.nome as OfertaNome[] | undefined)?.find(x => x.id === id);
  if (!m || !o || (t.naming && t.naming.ate >= ano)) return { ok: false, msg: 'As propostas já venceram.' };
  const antigo = t.estadioNome; t.naming = { ate: ano + ANOS - 1, valor: o.valor, empresa: o.empresa };
  t.hostilidade = clamp(t.hostilidade + o.torcida, 5, 99); t.dinheiro = Math.round((t.dinheiro + o.valor) * 100) / 100;
  // quem divide o estádio joga no mesmo endereço
  if (o.empresa) for (const x of s.teams) if (x.estadioNome === antigo) x.estadioNome = `${o.empresa} Stadium`;
  const txt = o.empresa ? `${antigo} agora é ${t.estadioNome}: ${fmtM(o.valor)} por ano até ${t.naming.ate}.` : `${antigo} continua com o mesmo nome até ${t.naming.ate}, e a torcida agradece.`;
  publishNews(s, 'ESTÁDIO', txt, { teamIds: [t.id] });
  m.availableActions = undefined; m.isRead = true; m.body += `\n\n${txt}`;
  return { ok: true, msg: txt };
}
/** Começo da temporada regular sem resposta: o nome fica. */
export const fecharNome = (s: GameState) => { if (pendente(s)) escolherNome(s, 'ne_manter'); };
