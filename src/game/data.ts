import type { AttrKey, Attrs, Conf, DefForm, OffForm, PlayerStats, Pos, Unit } from './types';
import { Rng, clamp } from './rng';

export const POS_ORDER: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];
export const UNIT_OF: Record<Pos, Unit> = {
  QB: 'OF', RB: 'OF', WR: 'OF', TE: 'OF', OL: 'OF',
  DL: 'DF', LB: 'DF', CB: 'DF', S: 'DF', K: 'ST', P: 'ST',
};
export const POS_LABEL: Record<Pos, string> = {
  QB: 'Quarterback', RB: 'Running Back', WR: 'Wide Receiver', TE: 'Tight End',
  OL: 'Linha Ofensiva', DL: 'Linha Defensiva', LB: 'Linebacker',
  CB: 'Cornerback', S: 'Safety', K: 'Kicker', P: 'Punter',
};
export const ATTR_KEYS: { k: AttrKey; s: string }[] = [
  { k: 'passe', s: 'PAS' }, { k: 'corrida', s: 'COR' }, { k: 'recepcao', s: 'REC' },
  { k: 'bloqueio', s: 'BLO' }, { k: 'tackle', s: 'TAC' }, { k: 'chute', s: 'CHU' },
  { k: 'velocidade', s: 'VEL' }, { k: 'resistencia', s: 'RES' },
];
export const ATTR_FULL: Record<AttrKey, string> = {
  passe: 'Precisão de passe', corrida: 'Corrida com a bola', recepcao: 'Recepção / cobertura',
  bloqueio: 'Bloqueio / uso de mãos', tackle: 'Tackle / pressão', chute: 'Chute (FG / punt)',
  velocidade: 'Velocidade', resistencia: 'Resistência',
};
export const OVR_WEIGHTS: Record<Pos, [AttrKey, number][]> = {
  QB: [['passe', 50], ['corrida', 12], ['velocidade', 10], ['resistencia', 18], ['recepcao', 10]],
  RB: [['corrida', 38], ['recepcao', 20], ['velocidade', 20], ['bloqueio', 12], ['resistencia', 10]],
  WR: [['recepcao', 42], ['velocidade', 30], ['corrida', 14], ['bloqueio', 14]],
  TE: [['recepcao', 34], ['bloqueio', 26], ['corrida', 14], ['velocidade', 14], ['resistencia', 12]],
  OL: [['bloqueio', 52], ['resistencia', 22], ['corrida', 14], ['velocidade', 12]],
  DL: [['tackle', 50], ['velocidade', 16], ['bloqueio', 12], ['resistencia', 22]],
  LB: [['tackle', 44], ['velocidade', 20], ['bloqueio', 12], ['resistencia', 24]],
  CB: [['tackle', 30], ['velocidade', 28], ['recepcao', 24], ['resistencia', 18]],
  S: [['tackle', 38], ['velocidade', 18], ['recepcao', 24], ['resistencia', 20]],
  K: [['chute', 62], ['resistencia', 20], ['velocidade', 18]],
  P: [['chute', 62], ['resistencia', 20], ['velocidade', 18]],
};
export function computeOvr(pos: Pos, a: Attrs): number {
  let s = 0;
  for (const [k, w] of OVR_WEIGHTS[pos]) s += a[k] * w;
  return clamp(Math.round(s / 100), 20, 99);
}

/** peso = frequência relativa. Cerca de 1 em 6 é longa: tira o jogador por meses ou pelo resto da temporada, como na NFL. */
export const INJ_TYPES: { tipo: string; min: number; max: number; peso: number }[] = [
  { tipo: 'Entorse de tornozelo', min: 1, max: 3, peso: 17 },
  { tipo: 'Distensão muscular', min: 2, max: 4, peso: 20 },
  { tipo: 'Concussão (protocolo)', min: 1, max: 2, peso: 13 },
  { tipo: 'Lesão no joelho', min: 3, max: 6, peso: 13 },
  { tipo: 'Lesão no ombro', min: 2, max: 5, peso: 11 },
  { tipo: 'Fratura na mão', min: 3, max: 5, peso: 10 },
  { tipo: 'Fratura na perna', min: 8, max: 12, peso: 5 },
  { tipo: 'Ruptura do músculo peitoral', min: 10, max: 16, peso: 4 },
  { tipo: 'Ruptura do ligamento do joelho', min: 20, max: 26, peso: 5 },
  { tipo: 'Ruptura do tendão de Aquiles', min: 22, max: 28, peso: 2 },
];
/** A partir daqui a lesão é longa. */
export const LESAO_LONGA = 8;

export const FIRST_NAMES = [
  'Marcus', 'Derrick', 'Tyrell', 'Jalen', 'DeAndre', 'Cameron', 'Malik', 'Travis',
  'Brandon', 'Justin', 'Devonte', 'Kendall', 'Lamar', 'Chris', 'Jordan', 'Andre',
  'Rashad', 'Trevor', 'Darius', 'Kirk', 'Miles', 'Curtis', 'Reggie', 'Omar',
  'Cole', 'Blake', 'Hunter', 'Austin', 'Tanner', 'Dylan', 'Wyatt', 'Grant',
  'Jake', 'Luke', 'Nate', 'Owen', 'Ethan', 'Ryan', 'Tyler', 'Scott',
  'DeShawn', 'Kareem', 'Jamal', 'Terrence', 'Willie', 'Cedric', 'Damon', 'Ellis',
];
export const LAST_NAMES = [
  'Johnson', 'Williams', 'Brown', 'Jackson', 'Davis', 'Wilson', 'Anderson', 'Thomas',
  'Harris', 'Martin', 'Thompson', 'Garcia', 'Martinez', 'Robinson', 'Clark', 'Lewis',
  'Walker', 'Hall', 'Allen', 'Young', 'King', 'Wright', 'Scott', 'Green',
  'Baker', 'Adams', 'Nelson', 'Carter', 'Mitchell', 'Perez', 'Roberts', 'Turner',
  'Phillips', 'Campbell', 'Parker', 'Evans', 'Edwards', 'Collins', 'Stewart', 'Morris',
  'Bell', 'Hayes', 'Brooks', 'Sanders', 'Price', 'Bennett', 'Wood', 'Barnes',
];
export function genName(rng: Rng): string {
  return `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
}
/** Nome que ainda não está em uso (comissões técnicas: o ranking e a ficha do técnico agrupam pelo nome). */
export function genNameUnico(rng: Rng, usados: Set<string>): string {
  let n = genName(rng);
  for (let i = 0; i < 40 && usados.has(n); i++) n = genName(rng);
  if (usados.has(n)) n = `${n} Jr.`;
  usados.add(n);
  return n;
}

export interface TeamDef {
  cidade: string; nome: string; sigla: string;
  cor: string; cor2: string; conf: Conf; div: number;
  forca: number; camp: number; estadio: string;
}
export const DIV_NAMES = ['Leste', 'Norte', 'Sul', 'Oeste'];
export const CONF_LABEL: Record<Conf, string> = {
  AFC: 'American Football Conference',
  NFC: 'National Football Conference',
};

export const TEAMS_DEF: TeamDef[] = [
  { cidade: 'Buffalo', nome: 'Bills', sigla: 'BUF', cor: '#00338D', cor2: '#C60C30', conf: 'AFC', div: 0, forca: 5, camp: 0.81, estadio: 'Highmark Stadium' },
  { cidade: 'Miami', nome: 'Dolphins', sigla: 'MIA', cor: '#008E97', cor2: '#FC4C02', conf: 'AFC', div: 0, forca: 2, camp: 0.47, estadio: 'Hard Rock Stadium' },
  { cidade: 'New England', nome: 'Patriots', sigla: 'NE', cor: '#002244', cor2: '#C60C30', conf: 'AFC', div: 0, forca: 4, camp: 0.72, estadio: 'Gillette Stadium' },
  { cidade: 'New York', nome: 'Jets', sigla: 'NYJ', cor: '#125740', cor2: '#000000', conf: 'AFC', div: 0, forca: 1, camp: 0.29, estadio: 'MetLife Stadium' },
  { cidade: 'Baltimore', nome: 'Ravens', sigla: 'BAL', cor: '#241773', cor2: '#9E7C0C', conf: 'AFC', div: 1, forca: 5, camp: 0.78, estadio: 'M&T Bank Stadium' },
  { cidade: 'Cincinnati', nome: 'Bengals', sigla: 'CIN', cor: '#FB4F14', cor2: '#000000', conf: 'AFC', div: 1, forca: 2, camp: 0.44, estadio: 'Paycor Stadium' },
  { cidade: 'Cleveland', nome: 'Browns', sigla: 'CLE', cor: '#311D00', cor2: '#FF3C00', conf: 'AFC', div: 1, forca: 1, camp: 0.25, estadio: 'Huntington Bank Field' },
  { cidade: 'Pittsburgh', nome: 'Steelers', sigla: 'PIT', cor: '#101820', cor2: '#FFB612', conf: 'AFC', div: 1, forca: 3, camp: 0.59, estadio: 'Acrisure Stadium' },
  { cidade: 'Houston', nome: 'Texans', sigla: 'HOU', cor: '#03202F', cor2: '#A71930', conf: 'AFC', div: 2, forca: 4, camp: 0.71, estadio: 'NRG Stadium' },
  { cidade: 'Indianapolis', nome: 'Colts', sigla: 'IND', cor: '#002C5F', cor2: '#A2AAAD', conf: 'AFC', div: 2, forca: 3, camp: 0.50, estadio: 'Lucas Oil Stadium' },
  { cidade: 'Jacksonville', nome: 'Jaguars', sigla: 'JAX', cor: '#006778', cor2: '#D7A22A', conf: 'AFC', div: 2, forca: 2, camp: 0.38, estadio: 'EverBank Stadium' },
  { cidade: 'Tennessee', nome: 'Titans', sigla: 'TEN', cor: '#0C2340', cor2: '#4B92DB', conf: 'AFC', div: 2, forca: 1, camp: 0.25, estadio: 'Nissan Stadium' },
  { cidade: 'Denver', nome: 'Broncos', sigla: 'DEN', cor: '#FB4F14', cor2: '#002244', conf: 'AFC', div: 3, forca: 5, camp: 0.80, estadio: 'Empower Field' },
  { cidade: 'Kansas City', nome: 'Chiefs', sigla: 'KC', cor: '#E31837', cor2: '#FFB81C', conf: 'AFC', div: 3, forca: 5, camp: 0.83, estadio: 'Arrowhead Stadium' },
  { cidade: 'Las Vegas', nome: 'Raiders', sigla: 'LV', cor: '#000000', cor2: '#A5ACAF', conf: 'AFC', div: 3, forca: 1, camp: 0.25, estadio: 'Allegiant Stadium' },
  { cidade: 'Los Angeles', nome: 'Chargers', sigla: 'LAC', cor: '#0080C6', cor2: '#FFC20E', conf: 'AFC', div: 3, forca: 4, camp: 0.68, estadio: 'SoFi Stadium' },
  { cidade: 'Dallas', nome: 'Cowboys', sigla: 'DAL', cor: '#003594', cor2: '#869397', conf: 'NFC', div: 0, forca: 2, camp: 0.44, estadio: 'AT&T Stadium' },
  { cidade: 'New York', nome: 'Giants', sigla: 'NYG', cor: '#0B2265', cor2: '#A71930', conf: 'NFC', div: 0, forca: 1, camp: 0.31, estadio: 'MetLife Stadium' },
  { cidade: 'Philadelphia', nome: 'Eagles', sigla: 'PHI', cor: '#004C54', cor2: '#A5ACAF', conf: 'NFC', div: 0, forca: 5, camp: 0.85, estadio: 'Lincoln Financial Field' },
  { cidade: 'Washington', nome: 'Commanders', sigla: 'WAS', cor: '#773141', cor2: '#FFB612', conf: 'NFC', div: 0, forca: 3, camp: 0.56, estadio: 'Northwest Stadium' },
  { cidade: 'Chicago', nome: 'Bears', sigla: 'CHI', cor: '#0B162A', cor2: '#C83803', conf: 'NFC', div: 1, forca: 3, camp: 0.56, estadio: 'Soldier Field' },
  { cidade: 'Detroit', nome: 'Lions', sigla: 'DET', cor: '#0076B6', cor2: '#B0B7BC', conf: 'NFC', div: 1, forca: 5, camp: 0.82, estadio: 'Ford Field' },
  { cidade: 'Green Bay', nome: 'Packers', sigla: 'GB', cor: '#203731', cor2: '#FFB612', conf: 'NFC', div: 1, forca: 4, camp: 0.72, estadio: 'Lambeau Field' },
  { cidade: 'Minnesota', nome: 'Vikings', sigla: 'MIN', cor: '#4F2683', cor2: '#FFC62F', conf: 'NFC', div: 1, forca: 4, camp: 0.69, estadio: 'U.S. Bank Stadium' },
  { cidade: 'Atlanta', nome: 'Falcons', sigla: 'ATL', cor: '#A71930', cor2: '#000000', conf: 'NFC', div: 2, forca: 2, camp: 0.47, estadio: 'Mercedes-Benz Stadium' },
  { cidade: 'Carolina', nome: 'Panthers', sigla: 'CAR', cor: '#0085CA', cor2: '#101820', conf: 'NFC', div: 2, forca: 1, camp: 0.31, estadio: 'Bank of America Stadium' },
  { cidade: 'New Orleans', nome: 'Saints', sigla: 'NO', cor: '#101820', cor2: '#D3BC8D', conf: 'NFC', div: 2, forca: 1, camp: 0.25, estadio: 'Caesars Superdome' },
  { cidade: 'Tampa Bay', nome: 'Buccaneers', sigla: 'TB', cor: '#D50A0A', cor2: '#34302B', conf: 'NFC', div: 2, forca: 4, camp: 0.63, estadio: 'Raymond James Stadium' },
  { cidade: 'Arizona', nome: 'Cardinals', sigla: 'ARI', cor: '#97233F', cor2: '#000000', conf: 'NFC', div: 3, forca: 2, camp: 0.44, estadio: 'State Farm Stadium' },
  { cidade: 'Los Angeles', nome: 'Rams', sigla: 'LAR', cor: '#003594', cor2: '#FFA300', conf: 'NFC', div: 3, forca: 5, camp: 0.76, estadio: 'SoFi Stadium' },
  { cidade: 'San Francisco', nome: '49ers', sigla: 'SF', cor: '#AA0000', cor2: '#B3995D', conf: 'NFC', div: 3, forca: 3, camp: 0.59, estadio: "Levi's Stadium" },
  { cidade: 'Seattle', nome: 'Seahawks', sigla: 'SEA', cor: '#002244', cor2: '#69BE28', conf: 'NFC', div: 3, forca: 3, camp: 0.63, estadio: 'Lumen Field' },
];

export const HOSTILITY: Record<string, number> = {
  GB: 95, SEA: 94, KC: 93, NE: 90, NO: 89, PIT: 88, PHI: 87, DAL: 86,
  BUF: 85, BAL: 84, DEN: 83, CHI: 82, LV: 80, NYJ: 80, CIN: 79, SF: 78,
  MIN: 77, DET: 76, HOU: 75, IND: 74, TB: 73, LAR: 72, CLE: 71, LAC: 70,
  MIA: 69, NYG: 68, JAX: 67, ATL: 66, WAS: 65, TEN: 64, ARI: 63, CAR: 60,
};

export function salaryFor(ovr: number, rng: Rng): number {
  const base = 0.62 + Math.pow(Math.max(0, ovr - 50) / 40, 4.4) * 33;
  return Math.round(base * rng.f(0.86, 1.14) * 10) / 10;
}
export const rookieSalary = (ovr: number) => Math.round((0.72 + Math.max(0, ovr - 45) * 0.055) * 10) / 10;

/** Escala de novato pela escolha geral (NFL 2024, valor anual): #1 ~$10M, #32 ~$3,3M, 2ª rodada ~$1,6–2,6M, depois ~$1M. */
export function rookieScale(pick: number): number {
  const v = pick <= 32 ? 10.1 * Math.pow(pick, -0.33) : Math.max(0.9, 3.0 * Math.pow(pick / 33, -0.75));
  return Math.round(v * 10) / 10;
}

export const CAP_BASE = 220;
export const ROSTER_MAX = 53;
export const PS_MAX = 10;

export const ROSTER_COUNTS: [Pos, number][] = [
  ['QB', 2], ['RB', 5], ['WR', 6], ['TE', 3], ['OL', 9],
  ['DL', 8], ['LB', 7], ['CB', 6], ['S', 5], ['K', 1], ['P', 1],
];
export const STARTER_SLOTS: Partial<Record<Pos, number>> = {
  QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 2, S: 2, K: 1, P: 1,
};

/** Formações base: definem quantos titulares cada posição tem no depth chart. */
export const OFF_FORMS: Record<OffForm, { label: string; desc: string; slots: Partial<Record<Pos, number>> }> = {
  '11': { label: '11 personnel', desc: '1 RB, 1 TE, 3 WR. Espaça o campo para o passe.', slots: { RB: 1, TE: 1, WR: 3 } },
  '12': { label: '12 personnel', desc: '1 RB, 2 TE, 2 WR. Mais proteção, ainda ameaça no passe.', slots: { RB: 1, TE: 2, WR: 2 } },
  '21': { label: '21 personnel', desc: '2 RB (com fullback), 1 TE, 2 WR. Feita para correr.', slots: { RB: 2, TE: 1, WR: 2 } },
};
export const DEF_FORMS: Record<DefForm, { label: string; desc: string; slots: Partial<Record<Pos, number>> }> = {
  '43': { label: '4-3', desc: '4 DL, 3 LB, 2 CB. Equilíbrio contra corrida e passe.', slots: { DL: 4, LB: 3, CB: 2 } },
  '34': { label: '3-4', desc: '3 DL, 4 LB, 2 CB. Pressão vinda dos linebackers.', slots: { DL: 3, LB: 4, CB: 2 } },
  nickel: { label: 'Nickel', desc: '4 DL, 2 LB, 3 CB. Fecha o passe, cede na corrida.', slots: { DL: 4, LB: 2, CB: 3 } },
};
export function startersFor(t?: { ataque?: OffForm; defesa?: DefForm }): Partial<Record<Pos, number>> {
  return { ...STARTER_SLOTS, ...OFF_FORMS[t?.ataque ?? '11'].slots, ...DEF_FORMS[t?.defesa ?? '43'].slots };
}

/** As três estatísticas que definem a temporada de cada posição (cartão do jogador e histórico). */
export const POS_STATS: Record<Pos, { k: keyof PlayerStats; label: string }[]> = {
  QB: [{ k: 'py', label: 'Jardas passe' }, { k: 'ptd', label: 'TD passe' }, { k: 'int', label: 'INT' }],
  RB: [{ k: 'ry', label: 'Jardas corrida' }, { k: 'rtd', label: 'TD corrida' }, { k: 'recYds', label: 'Jardas recepção' }],
  WR: [{ k: 'rec', label: 'Recepções' }, { k: 'recYds', label: 'Jardas' }, { k: 'recTD', label: 'TD' }],
  TE: [{ k: 'rec', label: 'Recepções' }, { k: 'recYds', label: 'Jardas' }, { k: 'recTD', label: 'TD' }],
  OL: [{ k: 'jogos', label: 'Jogos' }, { k: 'jogos', label: 'Jogos' }, { k: 'jogos', label: 'Jogos' }],
  DL: [{ k: 'tackles', label: 'Tackles' }, { k: 'sacks', label: 'Sacks' }, { k: 'ff', label: 'Fumbles forçados' }],
  LB: [{ k: 'tackles', label: 'Tackles' }, { k: 'sacks', label: 'Sacks' }, { k: 'intDef', label: 'INT' }],
  CB: [{ k: 'tackles', label: 'Tackles' }, { k: 'intDef', label: 'INT' }, { k: 'passesDefended', label: 'Passes defendidos' }],
  S: [{ k: 'tackles', label: 'Tackles' }, { k: 'intDef', label: 'INT' }, { k: 'passesDefended', label: 'Passes defendidos' }],
  K: [{ k: 'fgM', label: 'FG certos' }, { k: 'fgT', label: 'FG tentados' }, { k: 'extraPointsMade', label: 'Extra points' }],
  P: [{ k: 'punts', label: 'Punts' }, { k: 'puntYds', label: 'Jardas' }, { k: 'jogos', label: 'Jogos' }],
};
