/** Quem manda em cada franquia (dezembro de 2026): o dono controlador, e o jeito de negociar de cada GM. */
import type { Player, Team } from './types';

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
export const donoDe = (t: Pick<Team, 'id'>): Dono => DONOS[t.id] ?? D('Diretoria', 'diretoria');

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
export const gmDe = (teamId: string): GM => GMS[teamId] ?? G('GM', 'equilibrado');
/** "Howie Roseman, GM do PHI" */
export const assinaturaGM = (t: Pick<Team, 'id' | 'sigla'>) => `${gmDe(t.id).nome}, GM do ${t.sigla}`;

/** Quanto o gosto do GM mexe no valor. `sai`: o item é do time dele. Sem jogador, é uma escolha. */
export function fatorGM(teamId: string, sai: boolean, p?: Pick<Player, 'idade'>): number {
  switch (gmDe(teamId).perfil) {
    case 'agressivo': return p && !sai ? 1.08 : 1;
    case 'paciente': return sai ? 1.07 : 1;
    case 'escolhas': return p ? 1 : 1.15;
    case 'jovens': return !p ? 1 : p.idade <= 25 ? 1.12 : p.idade >= 29 ? 0.88 : 1;
    case 'veteranos': return !p ? 0.9 : p.idade >= 28 ? 1.12 : 1;
    default: return 1;
  }
}
