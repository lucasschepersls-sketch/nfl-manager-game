/**
 * Jogos especiais da tabela: partidas fora dos EUA e a semana do Dia de Ação de Graças.
 * 2026 segue as sedes, as semanas e os mandantes reais; dali em diante valem as regras da liga
 * (Berlim em 2027 e 2029, Munique em 2028, Cidade do México até 2028, Jaguars em Wembley e até 10 jogos por ano).
 */
import type { Conf } from './types';

export type SedeId = 'melbourne' | 'rio' | 'saopaulo' | 'tottenham' | 'wembley' | 'paris' | 'madri' | 'munique' | 'berlim' | 'dublin' | 'mexico';
export type Feriado = 'vespera' | 'detroit' | 'dallas' | 'noite' | 'sexta';
export interface Sede { cidade: string; em: string; estadio: string; publico: number; /** desgaste de quem volta sem folga */ viagem: number; clima: [string, number][] }

/** Público: o maior já registrado em jogos da NFL no estádio, ou o de 2026. */
export const SEDES: Record<SedeId, Sede> = {
  melbourne: { cidade: 'Melbourne', em: 'em Melbourne', estadio: 'Melbourne Cricket Ground', publico: 100021, viagem: 1, clima: [['sol', 40], ['nublado', 40], ['chuva', 20]] },
  rio: { cidade: 'Rio de Janeiro', em: 'no Rio de Janeiro', estadio: 'Maracanã', publico: 72792, viagem: 0.5, clima: [['sol', 50], ['calor', 20], ['nublado', 20], ['chuva', 10]] },
  saopaulo: { cidade: 'São Paulo', em: 'em São Paulo', estadio: 'Arena Corinthians', publico: 47236, viagem: 0.5, clima: [['sol', 45], ['nublado', 40], ['chuva', 15]] },
  tottenham: { cidade: 'Londres', em: 'em Londres', estadio: 'Tottenham Hotspur Stadium', publico: 61273, viagem: 0.6, clima: [['sol', 25], ['nublado', 45], ['chuva', 30]] },
  wembley: { cidade: 'Londres', em: 'em Londres', estadio: 'Wembley', publico: 86000, viagem: 0.6, clima: [['sol', 25], ['nublado', 45], ['chuva', 30]] },
  paris: { cidade: 'Paris', em: 'em Paris', estadio: 'Stade de France', publico: 78488, viagem: 0.6, clima: [['sol', 30], ['nublado', 45], ['chuva', 25]] },
  madri: { cidade: 'Madri', em: 'em Madri', estadio: 'Santiago Bernabéu', publico: 78610, viagem: 0.6, clima: [['coberto', 60], ['sol', 40]] },
  munique: { cidade: 'Munique', em: 'em Munique', estadio: 'Allianz Arena', publico: 70225, viagem: 0.6, clima: [['nublado', 50], ['sol', 20], ['chuva', 20], ['frio', 10]] },
  berlim: { cidade: 'Berlim', em: 'em Berlim', estadio: 'Olympiastadion', publico: 72207, viagem: 0.6, clima: [['nublado', 50], ['sol', 20], ['chuva', 20], ['frio', 10]] },
  dublin: { cidade: 'Dublin', em: 'em Dublin', estadio: 'Croke Park', publico: 74512, viagem: 0.6, clima: [['sol', 25], ['nublado', 40], ['chuva', 35]] },
  mexico: { cidade: 'Cidade do México', em: 'na Cidade do México', estadio: 'Estádio Azteca', publico: 87523, viagem: 0, clima: [['altitude', 100]] },
};

/** Semana (1–18) do Dia de Ação de Graças: quarta quinta-feira de novembro; a semana 1 abre depois do Labor Day. */
export function semanaAcaoDeGracas(ano: number): number {
  const labor = 1 + (8 - new Date(Date.UTC(ano, 8, 1)).getUTCDay()) % 7, nov = new Date(Date.UTC(ano, 10, 1)).getUTCDay();
  const quinta = 1 + (4 - nov + 7) % 7 + 21;
  return Math.round((Date.UTC(ano, 10, quinta) - Date.UTC(ano, 8, labor + 3)) / 6048e5) + 1;
}

interface Slot { sede: SedeId; semana: number; casa?: string; fora?: string }
const REAL_2026: Slot[] = [
  { sede: 'melbourne', semana: 1, casa: 'lar', fora: 'sf' }, { sede: 'rio', semana: 3, casa: 'dal', fora: 'bal' },
  { sede: 'tottenham', semana: 4, casa: 'was', fora: 'ind' }, { sede: 'tottenham', semana: 5, casa: 'jax', fora: 'phi' }, { sede: 'wembley', semana: 6, casa: 'jax', fora: 'hou' },
  { sede: 'paris', semana: 7, casa: 'no', fora: 'pit' }, { sede: 'madri', semana: 9, casa: 'atl', fora: 'cin' },
  { sede: 'munique', semana: 10, casa: 'det', fora: 'ne' }, { sede: 'mexico', semana: 11, casa: 'sf', fora: 'min' },
];
const FERIADO_2026: Partial<Record<Feriado, [string, string]>> = { vespera: ['lar', 'gb'], detroit: ['det', 'chi'], dallas: ['dal', 'phi'], noite: ['buf', 'kc'], sexta: ['pit', 'den'] };

function slotsDoAno(ano: number): Slot[] {
  if (ano === 2026) return REAL_2026;
  const giro: Slot[] = [{ sede: 'melbourne', semana: 1 }, { sede: 'saopaulo', semana: 2 }, { sede: 'rio', semana: 3 }, { sede: 'paris', semana: 7 }, { sede: 'dublin', semana: 8 }];
  if (ano > 2028) giro.push({ sede: 'mexico', semana: 11 });
  const vez = giro.filter((_, i) => i !== ano % giro.length && !(ano > 2028 && i === (ano + 3) % giro.length));
  return [{ sede: 'wembley', semana: 6, casa: 'jax' }, { sede: 'tottenham', semana: 4 }, { sede: 'tottenham', semana: 5 }, { sede: 'madri', semana: 9 },
    { sede: ano % 2 ? 'berlim' : 'munique', semana: 10 }, ...(ano <= 2028 ? [{ sede: 'mexico', semana: 11 } as Slot] : []), ...vez];
}

interface Jogo { casa: string; fora: string; isDiv: boolean }
export interface Fixo { semana: number; sede?: SedeId; feriado?: Feriado; abertura?: boolean }

/** Escolhe quais confrontos da tabela viram jogos especiais e em que semana ficam. */
export function planejarEspeciais<J extends Jogo>(times: { id: string; conf: Conf }[], jogos: J[], ano: number, rank: (id: string) => number, sorte: () => number, campeao?: string): Map<J, Fixo> {
  const out = new Map<J, Fixo>(), viajou = new Set<string>(), pares = new Set<string>(), par = (g: J) => [g.casa, g.fora].sort().join('|');
  const por = (g: J, f: Fixo) => { out.set(g, f); pares.add(par(g)); };
  const melhor = (l: J[], nota: (g: J) => number) => l.map(g => ({ g, n: nota(g) + sorte() })).sort((a, b) => b.n - a.n)[0]?.g;
  // o campeão abre a temporada em casa; 2026 repete o adversário real quando o confronto existe
  const presosNa1 = slotsDoAno(ano).filter(s => s.semana === 1).flatMap(s => [s.casa, s.fora]);
  const abre = campeao && melhor(jogos.filter(g => g.casa === campeao && ![g.casa, g.fora].some(t => presosNa1.includes(t))), x => (ano === 2026 && x.fora === 'ne' ? 20 : 0) - rank(x.fora) - (x.isDiv ? 0.5 : 0));
  if (abre) por(abre, { semana: 1, abertura: true });
  // manda lá fora quem tem nove jogos em casa no ano: NFC nos anos pares, AFC nos ímpares; em dois mandatos todos passam
  const conf: Conf = ano % 2 ? 'AFC' : 'NFC', ordem = times.filter(t => t.conf === conf && t.id !== 'jax').map(t => t.id).sort((a, b) => a.charCodeAt(1) * 31 + a.charCodeAt(0) - b.charCodeAt(1) * 31 - b.charCodeAt(0) || (a < b ? -1 : 1));
  let k = Math.floor(ano / 2) * 9;
  for (const s of slotsDoAno(ano)) {
    const fixado = s.casa;
    for (let t = 0; t < (fixado ? 1 : ordem.length); t++) {
      const casa = fixado ?? ordem[k++ % ordem.length];
      if (!fixado && viajou.has(casa)) continue;
      const l = jogos.filter(g => g.casa === casa && !out.has(g) && !pares.has(par(g)) && (!viajou.has(g.fora) || g.fora === s.fora) && g.fora !== 'jax' && ![...out].some(([x, f]) => f.semana === s.semana && [x.casa, x.fora].some(q => q === casa || q === g.fora)));
      const g = melhor(l, x => x.fora === s.fora ? 9 : x.isDiv ? 0 : 1);
      if (!g) continue;
      por(g, { semana: s.semana, sede: s.sede }); viajou.add(g.casa); viajou.add(g.fora); break;
    }
  }
  // Ação de Graças: Lions e Cowboys sempre em casa; a noite, a véspera e a sexta ficam com os melhores confrontos
  const semana = semanaAcaoDeGracas(ano), ocupados = new Set<string>();
  for (const f of ['detroit', 'dallas', 'noite', 'vespera', 'sexta'] as Feriado[]) {
    const dono = f === 'detroit' ? 'det' : f === 'dallas' ? 'dal' : null, real = ano === 2026 ? FERIADO_2026[f] : undefined;
    const l = jogos.filter(g => !out.has(g) && !pares.has(par(g)) && !ocupados.has(g.casa) && !ocupados.has(g.fora) && (dono ? g.casa === dono && g.fora !== 'det' && g.fora !== 'dal' : ![g.casa, g.fora].some(x => x === 'det' || x === 'dal')));
    const g = melhor(l, x => (real && x.casa === real[0] ? (x.fora === real[1] ? 20 : 9) : 0) + (dono ? 0 : 8 - rank(x.casa) - rank(x.fora)) + (x.isDiv ? 1 : 0));
    if (g) { por(g, { semana, feriado: f }); ocupados.add(g.casa); ocupados.add(g.fora); }
  }
  return out;
}
