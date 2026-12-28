/** Quem manda em cada franquia (dezembro de 2026): o dono controlador, e o jeito de negociar de cada GM. */
import type { GameState, OwnerStyle, Player, Team } from './types';

export interface Dono { nome: string; cargo: string }
const D = (nome: string, cargo = 'dono'): Dono => ({ nome, cargo });
export const DONOS: Record<string, Dono> = {
  buf: D('Terry Pegula'), mia: D('Stephen Ross'), ne: D('Robert Kraft'), nyj: D('Woody Johnson'),
  bal: D('Steve Bisciotti'), cin: D('Mike Brown'), cle: D('Jimmy Haslam'), pit: D('Art Rooney II'),
  hou: D('Cal McNair'), ind: D('Carlie Irsay-Gordon', 'dona'), jax: D('Shad Khan'), ten: D('Amy Adams Strunk', 'dona'),
  den: D('Greg Penner'), kc: D('Clark Hunt'), lv: D('Mark Davis'), lac: D('Dean Spanos'),
  dal: D('Jerry Jones'), nyg: D('John Mara'), phi: D('Jeffrey Lurie'), was: D('Josh Harris'),
  chi: D('George McCaskey'), det: D('Sheila Ford Hamp', 'dona'), min: D('Zygi Wilf'),
  // o Packers pertence aos torcedores acionistas: quem responde pelo clube é a presidência
  gb: D('Ed Policy', 'presidente'),
  atl: D('Arthur Blank'), car: D('David Tepper'), no: D('Gayle Benson', 'dona'), tb: D('Joel Glazer'),
  ari: D('Michael Bidwill'), lar: D('Stan Kroenke'), sf: D('Jed York'), sea: D('Neeru Khosla', 'dona'),
};
/** Quem manda hoje: o dono real, ou quem comprou o time ao longo da carreira. */
export const donoDe = (s: Pick<GameState, 'donos'>, t: Pick<Team, 'id'>): Dono => s.donos?.[t.id] ?? DONOS[t.id] ?? D('Diretoria', 'diretoria');

/** Jeito de cada dono no jogo: é uma escolha de design, não um retrato da pessoa. */
export type PersonaDono = 'exigente' | 'torcedor' | 'presente' | 'contas' | 'paciente' | 'formador';
export const PERSONA: Record<PersonaDono, { nome: string; txt: string; folga: number; estilo: OwnerStyle }> = {
  exigente: { nome: 'exigente', txt: 'cada derrota pesa em dobro; quer resultado já', folga: -2, estilo: 'win_now' },
  torcedor: { nome: 'torcedor', txt: 'vive jogo a jogo: goleada empolga, surra irrita', folga: 0, estilo: 'win_now' },
  presente: { nome: 'presente', txt: 'opina em tudo, e jogo de divisão e troca grande valem o dobro', folga: 0, estilo: 'balanced' },
  contas: { nome: 'de olho nas contas', txt: 'confere o teto salarial todo mês', folga: 0, estilo: 'balanced' },
  paciente: { nome: 'paciente', txt: 'só se incomoda com sequência longa de derrotas', folga: 3, estilo: 'patient' },
  formador: { nome: 'formador', txt: 'quer ver os jovens em campo', folga: 1, estilo: 'development' },
};
export const PERSONAS: Record<string, PersonaDono> = {
  buf: 'torcedor', mia: 'presente', ne: 'exigente', nyj: 'presente', bal: 'paciente', cin: 'contas', cle: 'presente', pit: 'paciente',
  hou: 'formador', ind: 'presente', jax: 'torcedor', ten: 'exigente', den: 'exigente', kc: 'paciente', lv: 'torcedor', lac: 'contas',
  dal: 'presente', nyg: 'paciente', phi: 'exigente', was: 'formador', chi: 'contas', det: 'torcedor', min: 'formador', gb: 'formador',
  atl: 'torcedor', car: 'exigente', no: 'paciente', tb: 'contas', ari: 'contas', lar: 'exigente', sf: 'exigente', sea: 'formador',
};
export const personaDe = (s: Pick<GameState, 'donos'>, teamId: string): PersonaDono => s.donos?.[teamId]?.persona ?? PERSONAS[teamId] ?? 'presente';

export type PerfilGM = 'agressivo' | 'paciente' | 'escolhas' | 'jovens' | 'veteranos' | 'equilibrado';
/** Nome curto e o que muda na conta das trocas. */
export const PERFIL_GM: Record<PerfilGM, [string, string]> = {
  agressivo: ['agressivo', 'paga 8% a mais por jogadores'],
  paciente: ['paciente', 'cobra 7% a mais por tudo que entrega'],
  escolhas: ['adora escolhas', 'dá 15% a mais de valor às escolhas'],
  jovens: ['aposta em jovens', 'valoriza quem tem até 25 anos (+12%) e desconta quem tem 29 ou mais (−12%)'],
  veteranos: ['prefere veteranos', 'valoriza quem tem 28 anos ou mais (+12%) e desconta escolhas (−10%)'],
  equilibrado: ['equilibrado', 'segue a tabela, sem preferência'],
};
export interface GM { nome: string; perfil: PerfilGM }
const G = (nome: string, perfil: PerfilGM): GM => ({ nome, perfil });
export const GMS: Record<string, GM> = {
  buf: G('Brandon Beane', 'veteranos'), mia: G('Jon-Eric Sullivan', 'jovens'), ne: G('Eliot Wolf', 'paciente'), nyj: G('Darren Mougey', 'escolhas'),
  bal: G('Eric DeCosta', 'escolhas'), cin: G('Duke Tobin', 'paciente'), cle: G('Andrew Berry', 'escolhas'), pit: G('Omar Khan', 'veteranos'),
  hou: G('Nick Caserio', 'agressivo'), ind: G('Ed Dodds', 'equilibrado'), jax: G('James Gladstone', 'agressivo'), ten: G('Mike Borgonzi', 'escolhas'),
  den: G('George Paton', 'paciente'), kc: G('Brett Veach', 'agressivo'), lv: G('John Spytek', 'jovens'), lac: G('Joe Hortiz', 'paciente'),
  dal: G('Jerry Jones', 'veteranos'), nyg: G('Joe Schoen', 'equilibrado'), phi: G('Howie Roseman', 'agressivo'), was: G('Adam Peters', 'veteranos'),
  chi: G('Ryan Poles', 'agressivo'), det: G('Brad Holmes', 'jovens'), gb: G('Brian Gutekunst', 'jovens'), min: G('Nolan Teasley', 'equilibrado'),
  atl: G('Ian Cunningham', 'jovens'), car: G('Dan Morgan', 'equilibrado'), no: G('Mickey Loomis', 'veteranos'), tb: G('Jason Licht', 'paciente'),
  ari: G('Monti Ossenfort', 'escolhas'), lar: G('Les Snead', 'agressivo'), sf: G('John Lynch', 'veteranos'), sea: G('John Schneider', 'equilibrado'),
};
/** O GM de hoje: o real, ou quem assumiu o cargo ao longo da carreira. */
export const gmDe = (s: Pick<GameState, 'gms'>, teamId: string): GM => s.gms?.[teamId] ?? GMS[teamId] ?? G('GM', 'equilibrado');
/** "Howie Roseman, GM do PHI" */
export const assinaturaGM = (s: Pick<GameState, 'gms'>, t: Pick<Team, 'id' | 'sigla'>) => `${gmDe(s, t.id).nome}, GM do ${t.sigla}`;
/** O que ele guarda das trocas com você: acima de 1 cobra mais pelo que entrega. */
export const COBRA_RIVALIDADE = 0.03;
export const cobraDoGM = (s: Pick<GameState, 'memoriaGM' | 'rivaisGM'>, teamId: string) => Math.round(((s.memoriaGM?.[teamId]?.v ?? 0) + (s.rivaisGM?.[teamId]?.v ?? 0) * COBRA_RIVALIDADE) * 100) / 100;
export const fatorMemoria = (s: Pick<GameState, 'memoriaGM' | 'rivaisGM'>, teamId: string) => 1 + cobraDoGM(s, teamId);

/** O que o GM novo disse que procura, enquanto a entrevista vale. */
export const procuraDoGM = (s: Pick<GameState, 'gms' | 'settings'>, teamId: string) => { const g = s.gms?.[teamId]; return g && s.settings.temporada <= g.desde && (g.procura?.length || g.vende) ? g : undefined; };
/** Paga mais pela posição que pediu e solta mais fácil quem pôs à venda. */
export const fatorEntrevista = (s: Pick<GameState, 'gms' | 'settings'>, teamId: string, sai: boolean, p: Pick<Player, 'id' | 'pos'>) => { const g = procuraDoGM(s, teamId); return !g ? 1 : sai ? (g.vende === p.id ? 0.9 : 1) : g.procura?.includes(p.pos) ? 1.1 : 1; };

/** Quanto o gosto do GM mexe no valor. `sai`: o item é do time dele. Sem jogador, é uma escolha. */
export function fatorGM(s: Pick<GameState, 'gms'>, teamId: string, sai: boolean, p?: Pick<Player, 'idade'>): number {
  switch (gmDe(s, teamId).perfil) {
    case 'agressivo': return p && !sai ? 1.08 : 1;
    case 'paciente': return sai ? 1.07 : 1;
    case 'escolhas': return p ? 1 : 1.15;
    case 'jovens': return !p ? 1 : p.idade <= 25 ? 1.12 : p.idade >= 29 ? 0.88 : 1;
    case 'veteranos': return !p ? 0.9 : p.idade >= 28 ? 1.12 : 1;
    default: return 1;
  }
}
