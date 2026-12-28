/* ============================================================
 * NFLMatchEngine — simulação pura, sem UI.
 * Lógica: DOWNS & YARDS, drive a drive, com eventos ao vivo.
 * ============================================================ */

import { ehPressao } from './papel';
import { emFisio, RISCO_FISIO } from './fisio';
import { magoados } from './magoas';
import type {
  AttrKey, GameResult, InjuryReport, LanceCampo, LineTipo, LiveEvent, PlayLine, Player,
  PlayerLine, PlayerStats, Pos, RichBox, Rivalry, Staff, Team, TeamBox,
} from './types';
import { Rng, clamp } from './rng';
import { INJ_TYPES, LESAO_LONGA, startersFor } from './data';
import { tempoFora } from './injuries';

/** Frequência das lesões em campo, fora do time do usuário no Fácil. */
const MAIS_LESOES = 1.35;
export interface Side { team: Team; players: Player[]; staff: Staff[]; pressao: number; focos?: import('./gameplan').FocoPlano[]; capitaes?: import('./unidades').CapitaesUnidade; /** pontos de nota a mais em todos os setores (Fácil) */ ajuda?: number }

interface ScrimRes {
  yds: number; ball: number; secs: number; turnover: boolean; td: boolean;
  fgMade: boolean; passY: number; rushY: number;
  gain: { p: Player; tipo: 'run' | 'pass'; yds: number; /** quem passou: pode sair machucado no próprio lance */ qb?: Player } | null;
  safety?: boolean; safetyPlayer?: Player;
  faltaTeam?: 'off' | 'def';
  tipo?: 'run' | 'pass';
  q?: string; qb?: string; df?: string;
  /** turnover que um replay pode anular: desfaz as estatísticas e devolve as jardas do lance */
  desfaz?: { lance: 'fumble' | 'int'; f: () => number };
  /** turnover: onde a bola foi pega ou recuperada e onde o retorno acabou (100 ou mais é a end zone atacada; 0 é touchdown da defesa) */
  pego?: number; volta?: number;
  tdDef?: TdDefesa;
}
/** "linha de 30 do TEN", com `ball` contado a partir da end zone de quem ataca */
const linhaDe = (ball: number, ataque: Team, defesa: Team) => ball === 50 ? 'linha de 50' : ball > 50 ? `linha de ${100 - ball} do ${defesa.sigla}` : `linha de ${ball} do ${ataque.sigla}`;
interface TdDefesa { p: Player; lance: 'interceptação' | 'fumble'; yds: number }
interface DriveOutcome { pts: number; secs: number; net: number; passY: number; rushY: number; tos: number; /** bola entregue na 4ª descida: a NFL não conta como turnover */ downs: number; firstDowns: number; safety?: boolean; /** a defesa marcou no retorno: os pontos são dela, e ela chuta o kickoff */ defTD?: boolean; kickoff?: boolean; nextStart?: number; }

import { CLIMA, type ClimaDef } from './weather';
import { forcaCapitao, UNIDADE_INFO, UNIDADES } from './unidades';
import { encaixeEstilo, styleOf } from './coordinators';
import { chanceVitoria, leituraIntervalo, melhorAjuste, perguntaDe, pontosEsperados, quartaDecisiva, resumirDecisoes, tendencias, type LanceRival, type Pergunta, type Tendencias, type AjusteIntervalo, type DecisaoFeita, type MeioTempo } from './decisoes';
import { DEF_PLAYS, OFF_PLAYS, confronto, defPlay, iaAtaque, iaDefesa, isDefPlay, isOffPlay, offPlay, type DefPlayId, type OffPlayId } from './playbook';
import { unitChemistry } from './unitchem';
import { efeitoVestiario, notaVestiario } from './vestiario';
import { FOCOS, type FocoPlano } from './gameplan';
const CLIMAS: { c: ClimaDef; w: number }[] = [
  { c: CLIMA.sol, w: 50 }, { c: CLIMA.nublado, w: 20 }, { c: CLIMA.chuva, w: 13 }, { c: CLIMA.vento, w: 9 }, { c: CLIMA.neve, w: 8 },
];

const INJ_POS_MULT: Record<Pos, number> = {
  QB: 0.9, RB: 1.6, WR: 1.2, TE: 1.2, OL: 1.5,
  DL: 1.4, LB: 1.3, CB: 1.0, S: 1.05, K: 0.3, P: 0.3,
};

interface Unit {
  especial?: number;   // força do capitão dos especialistas
  team: Team;
  qb: Player | null; qbBackup: boolean; qbs: Player[];
  rbs: Player[]; wrs: Player[]; te: Player | null; tes: Player[]; ol: Player[];
  k: Player | null; p: Player | null;
  dl: Player[]; lb: Player[]; cb: Player[]; s: Player[];
  /** reservas da rotação: entram em parte dos snaps e dividem tackles, sacks e interceptações */
  banco: Record<'dl' | 'lb' | 'cb' | 's', Player[]>;
  passOff: number; runOff: number; passProt: number;
  runDef: number; passRush: number; coverage: number;
  gaps: string[];
}

const avg = (ps: Player[], k: AttrKey, n?: number) => {
  const list = n ? ps.slice(0, n) : ps;
  if (!list.length) return 40;
  return list.reduce((s, p) => s + p.attrs[k], 0) / list.length;
};
const shortName = (nome: string) => {
  const parts = nome.split(' ');
  if (parts.length > 2 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(parts[parts.length - 1])) parts.pop();   // "Kenneth Walker III" é K. Walker
  return parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : nome;
};
/** Peso de cada alvo do passe, do titular ao reserva. */
/** Quanto a casa vale: calibrado para o mandante vencer perto de 55% dos jogos, como na NFL. */
const MANDO = 0.25;
/** Quem costuma aparecer em cada jogada de defesa. `mike`: o melhor LB interno, que fica em campo em todos os snaps e lidera os tackles. */
type Peso = Record<'dl' | 'lb' | 'ed' | 'cb' | 's', number> & { mike?: number };
const SACK = { dl: 1, lb: 0.28, ed: 1.05, cb: 0.05, s: 0.08 }, TACKLE_CORRIDA = { dl: 0.83, lb: 0.9, ed: 0.62, cb: 0.38, s: 0.66, mike: 1.02 }, TACKLE_PASSE = { dl: 0.17, lb: 0.9, ed: 0.34, cb: 0.82, s: 0.72, mike: 1.02 };
const INTERCEPTA = { dl: 0, lb: 0.1, ed: 0.02, cb: 0.19, s: 0.15 }, DESVIA = { dl: 0.03, lb: 0.09, ed: 0.05, cb: 0.2, s: 0.13 };
/** quanto cada reserva aparece em relação a um titular (na NFL a linha roda mais) */
const ROTACAO = { dl: 0.5, lb: 0.5, cb: 0.42, s: 0.44 };
const FATIA = { WR: [25, 18, 10, 4, 2], TE: [18, 6], RB: [15, 9] };
/** Jardas por recepção: o WR corre rotas mais fundas (12,6 na NFL), o TE fica no meio (10,3) e o RB pega passes curtos (7,4). */
const FUNDO: Partial<Record<Pos, number>> = { WR: 1.15, TE: 0.96, RB: 0.7 };
const ORD = ['1ª', '2ª', '3ª', '4ª'];

function buildUnit(side: Side): Unit {
  const pickPos = (pos: Pos): Player[] =>
    side.players
      .filter(p => p.pos === pos && p.lesao === 0 && (p.status !== 'PS' && p.status !== 'IR'))
      .sort((a, b) => (a.status === b.status ? b.ovr - a.ovr : a.status === 'TIT' ? -1 : 1));
  const SL = startersFor(side.team.tactics);
  const slots = (pos: Pos) => pickPos(pos).slice(0, SL[pos] ?? 1);
  const all = (pos: Pos) => pickPos(pos);

  const qbs = all('QB');
  const rbs = all('RB'); const wrs = all('WR'); const tes = all('TE');
  const ol = slots('OL'); const k = slots('K')[0] ?? null; const p = slots('P')[0] ?? null;
  const dl = slots('DL'); const lb = slots('LB'); const cb = slots('CB'); const s = slots('S');

  const resto = (pos: Pos, n: number) => { const i = SL[pos] ?? 1; return pickPos(pos).slice(i, i + n); };
  const banco = { dl: resto('DL', 4), lb: resto('LB', 3), cb: resto('CB', 2), s: resto('S', 2) };

  const gaps: string[] = [];
  if (!qbs.length) gaps.push('SEM QB DISPONÍVEL');
  if (ol.length < 5) gaps.push(`OL incompleta (${ol.length}/5)`);
  if (!rbs.length) gaps.push('sem RB');
  if (!wrs.length) gaps.push('sem WR');
  if (!dl.length) gaps.push('sem DL');

  const qb = qbs[0] ?? null;
  const qbBackup = !!qb && qb.status !== 'TIT';
  const te = tes[0] ?? null;
  const olBlo = avg(ol, 'bloqueio');
  const wrRec = avg(wrs, 'recepcao', SL.WR ?? 3);
  const teRec = te ? avg(tes, 'recepcao', SL.TE ?? 1) : 55;
  const rbCor = avg(rbs, 'corrida', 2);
  const rbBlo = avg(rbs, 'bloqueio', 2);
  const db = (ps: Player[]) => ps.map(x => x.attrs.tackle * 0.45 + x.attrs.velocidade * 0.3 + x.attrs.recepcao * 0.25);

  return {
    team: side.team, qb, qbBackup, qbs, rbs, wrs, te, tes, ol, k, p, dl, lb, cb, s, banco,
    passOff: qb ? qb.attrs.passe * 0.5 + wrRec * 0.22 + teRec * 0.1 + olBlo * 0.18 : 25,
    runOff: rbCor * 0.55 + olBlo * 0.35 + (qb ? qb.attrs.corrida * 0.1 : 0),
    passProt: olBlo * 0.62 + (te ? avg(tes, 'bloqueio', SL.TE ?? 1) * 0.18 : 10) + rbBlo * 0.2,
    runDef: avg(dl, 'tackle') * 0.5 + avg(lb, 'tackle') * 0.5,
    passRush: avg(dl, 'tackle') * 0.6 + avg(lb, 'tackle') * 0.4,
    coverage: (cb.length ? db(cb.slice(0, 3)).reduce((a, b) => a + b, 0) / Math.min(3, cb.length) : 45) * 0.6
      + (s.length ? db(s.slice(0, 2)).reduce((a, b) => a + b, 0) / Math.min(2, s.length) : 45) * 0.4,
    gaps,
  };
}

/* ---------- lance a lance: o técnico decide nos momentos decisivos ---------- */
export type PlayCall = 'auto' | 'run' | 'short' | 'deep' | 'go_run' | 'go_pass' | 'fg' | 'punt' | 'fake_punt' | 'onside' | 'kick' | 'receber' | 'chutar' | 'dois' | 'um' | 'timeout' | 'guardar' | 'mais_uma' | 'desafiar' | 'aceitar' | 'manter' | 'volta' | 'poupa' | FocoPlano | OffPlayId | DefPlayId;
export type ModoPartida = 'assistir' | 'criticos' | 'completo';
export interface DecisionPoint {
  k: number;
  /** 4th e two_min: momentos críticos · play: jogada de ataque · def: chamada de defesa (controle completo) */
  tipo: '4th' | 'two_min' | 'play' | 'def' | 'onside' | 'sorteio' | 'dois' | 'timeout' | 'ultimo' | 'intervalo' | 'desafio' | 'lesao';
  down: number; toGo: number; ball: number; clock: number;
  meu: number; deles: number;
  fgDist: number;
  options: PlayCall[];
  /** tempos que você ainda tem e segundos até o fim do período */
  tempos: number; resta: number;
  /** a bola está com você */
  comBola: boolean;
  /** desafio: o que está em jogo e o que o replay mostra */
  lance?: string; replay?: string;
  /** intervalo: números do 1º tempo e a sugestão do coordenador */
  meio?: { meu: MeioTempo; deles: MeioTempo; sugere: FocoPlano; rival: Tendencias };
  /** lesão em jogo: quem é, quem entra e o risco de agravar */
  machucado?: { id: string; nome: string; pos: Pos; ovr: number; tipo: string; semanas: number; risco: number; reserva?: { nome: string; ovr: number } };
}
export interface PlaybookLance { lado: 'atq' | 'def'; off: OffPlayId; def: DefPlayId; yds: number; td: boolean; to: boolean; ensaiada?: boolean }
/** Lançada quando a partida chega a um momento em que o usuário ainda não escolheu a jogada. */
export class NeedDecision extends Error {
  constructor(public point: DecisionPoint, public partial: LiveEvent[], public placar: { casa: number; fora: number }) {
    super('decisão pendente');
  }
}

export class NFLMatchEngine {
  private decIdx = 0;
  private forced: PlayCall | null = null;
  /** chamada do snap atual no controle completo (a outra metade é da IA) */
  private chamada: { off?: OffPlayId; def?: DefPlayId; m: number } | null = null;
  private recentesUser: OffPlayId[] = [];
  /** cada snap chamado no controle completo, para o relatório pós-jogo */
  private playbookLog: PlaybookLance[] = [];
  private get completo() { return this.opts?.control?.modo === 'completo'; }
  private lines: PlayLine[] = [];
  private events: LiveEvent[] = [];
  private deltas: Record<string, Partial<PlayerStats>> = {};
  private partes: Set<string> = new Set();
  private lesoes: InjuryReport[] = [];
  private clima!: ClimaDef;
  private uc!: Unit; private uf!: Unit;
  private scoreC = 0; private scoreF = 0;
  private pregameEdge = 0;
  private injFactor = 1;
  private clock = 0;
  private momentum = { casa: 50, fora: 50 };
  private lastMomentumResult = 'kickoff';
  private timeouts = { casa: 3, fora: 3 };
  /** Fim do período em jogo: a campanha para quando o relógio chega aqui (nos playoffs a prorrogação não tem limite). */
  private limite = 3600;
  private prorroga = false;
  /** segunda posse da prorrogação em diante: ficar na frente encerra o jogo */
  private morteSubita = false;
  private desafios = { casa: 0, fora: 0 };
  /** decisões suas ainda sem desfecho e as já medidas */
  private abertas: { d: DecisaoFeita; antes: number; ev: number }[] = [];
  private feitas: DecisaoFeita[] = [];
  private intervalo?: GameResult['intervalo'];
  private lances: Record<'casa' | 'fora', LanceRival[]> = { casa: [], fora: [] };
  /** lesões do lance que acabou, à espera de troca ou decisão, e quem voltou a campo machucado */
  private machucados: { p: Player; u: Unit; inj: InjuryReport }[] = [];
  private voltaram: { p: Player; inj: InjuryReport; risco: number }[] = [];
  private snaps = new Map<string, number>();
  /* ----- box score rico ----- */
  private gameLines: Record<string, PlayerLine> = {};
  private fd = { casa: 0, fora: 0 };
  private third = { casa: { att: 0, conv: 0 }, fora: { att: 0, conv: 0 } };
  private fourth = { casa: { att: 0, conv: 0 }, fora: { att: 0, conv: 0 } };
  private rz = { casa: { att: 0, td: 0 }, fora: { att: 0, td: 0 } };
  private pens = { casa: 0, fora: 0 };
  private penYds = { casa: 0, fora: 0 };
  private bestPlay: { yds: number; texto: string; teamId: string; td: boolean } | null = null;

  constructor(
    private casa: Side,
    private fora: Side,
    private rng: Rng,
    private opts?: { neutro?: boolean; /** pré-temporada: empate fica empate */ semProrrogacao?: boolean; /** público fixo (estádio fora dos EUA) */ publico?: number; /** nota perdida por viagem e pouco descanso */ desgaste?: { casa: number; fora: number }; clima?: ClimaDef; rivalry?: Rivalry; attendanceBoost?: number; opponentScouted?: boolean; postseason?: boolean;
      /** Time controlado lance a lance e as escolhas já feitas, na ordem. */
      control?: { teamId: string; decisions: PlayCall[]; /** sem escolha registrada, decide o coordenador */ fillAuto?: boolean; modo?: ModoPartida; mudos?: Pergunta[]; /** jogadas ensaiadas na semana (rendem mais) */ ensaiadas?: OffPlayId[] } },
  ) {
    if (opts?.clima) this.clima = opts.clima;
  }

  simulate(matchId: string, faseLabel: string): GameResult {
    if (!this.clima) {
      const total = CLIMAS.reduce((s, x) => s + x.w, 0);
      let r = this.rng.next() * total;
      this.clima = CLIMAS[0].c;
      for (const { c, w } of CLIMAS) { r -= w; if (r <= 0) { this.clima = c; break; } }
    }
    this.uc = buildUnit(this.casa);
    this.uf = buildUnit(this.fora);
    this.pregameEdge = this.calculatePregameEdge();
    const staffLvl = (st: Staff[], fn: string) => st.find(s => s.funcao === fn)?.nivel ?? 3;
    this.applyMods(this.uc, this.casa, true);
    this.applyMods(this.uf, this.fora, false);
    this.injFactor = clamp(1 - (staffLvl(this.casa.staff, 'Médico') + staffLvl(this.fora.staff, 'Médico') - 6) * 0.08, 0.5, 1.3);

    const t = this.casa.team; const o = this.fora.team;
    this.say(`${faseLabel} — ${t.cidade} ${t.nome} × ${o.cidade} ${o.nome}`, 'info');
    this.say(`${t.estadioNome} • Clima: ${this.clima.nome} ${this.clima.icon}`, 'info');
    const pressao = this.casa.pressao;
    const quente = pressao >= 80 ? 'CALDEIRÃO FERVENDO' : pressao >= 65 ? 'torcida barulhenta' : pressao >= 45 ? 'bom público' : 'casa vazia';
    this.say(`Pressão da torcida: ${pressao}/100 — ${quente}.`, pressao >= 80 ? 'big' : 'info');
    this.say(`Vestiário: ${t.sigla} ${this.vest(this.casa)} × ${o.sigla} ${this.vest(this.fora)}.`, 'info');
    for (const [a, b] of [[this.casa, this.fora], [this.fora, this.casa]]) {
      const m = magoados(a.players, a.staff, b.team.id), l = [...m.jogadores, ...m.staff];
      if (l.length) this.say(`Reencontro: ${l.map(x => x.nome).join(', ')} (${a.team.sigla}) ${l.length > 1 ? 'têm' : 'tem'} contas a acertar com o ${b.team.sigla}.`, 'info');
    }
    for (const sd of [this.casa, this.fora]) {
      const l = UNIDADES.map(u => ({ u, p: sd.capitaes?.[u] })).filter(x => forcaCapitao(x.p) !== 0);
      if (l.length) this.say(`Capitães do ${sd.team.sigla}: ${l.map(x => `${x.p!.nome} ${forcaCapitao(x.p) > 0 ? 'puxa' : 'desanima'} ${UNIDADE_INFO[x.u].artigo}`).join(', ')}.`, 'info');
    }
    // Fator de nervosismo do time visitante (Away Game Pressure)
    {
      const vqb = this.uf.qb;
      const nerv = this.nervousness(this.uf);
      if (vqb) {
        const vet = vqb.ovr > 85 && vqb.jogosCarreira >= 50;
        const fatores: string[] = [];
        if (vet) fatores.push('veterano imune à pressão');
        else {
          if (vqb.jogosCarreira < 10) fatores.push('inexperiente (<10 jogos)');
          if (vqb.ovr < 70) fatores.push('rating baixo');
          if (this.uf.qbBackup) fatores.push('QB reserva');
        }
        const nivel = nerv >= 0.48 ? 'EXTREMO' : nerv >= 0.35 ? 'ALTO' : nerv >= 0.24 ? 'MODERADO' : 'BAIXO';
        this.say(`Nervosismo do ${o.sigla}: ${nivel} (${Math.round(nerv * 100)}%)${fatores.length ? ' — ' + fatores.join(', ') : ''}.`, nerv >= 0.45 ? 'big' : 'info');
      }
    }
    for (const [sd, u] of [[this.casa, this.uc], [this.fora, this.uf]] as const) if (sd.focos?.length)
      this.say(`Plano de jogo do ${u.team.sigla}: ${sd.focos.map(f => FOCOS[f].label).join(' + ')}.`, 'info');
    for (const u of [this.uc, this.uf]) for (const g of u.gaps)
      this.say(`Desfalque no ${u.team.sigla}: ${g}!`, 'pen');
    if (this.uc.qbBackup) this.say(`${t.sigla}: QB reserva em campo — ataque limitado.`, 'pen');
    if (this.uf.qbBackup) this.say(`${o.sigla}: QB reserva em campo — ataque limitado.`, 'pen');
    this.say('Bola no ar! Começa a partida.', 'info');

    for (const u of [this.uc, this.uf])
      for (const arr of [u.qb ? [u.qb] : [], u.rbs, u.wrs, u.te ? [u.te] : [], u.tes.slice(0, 2), u.ol, u.dl, u.lb, u.cb, u.s, u.k ? [u.k] : [], u.p ? [u.p] : []])
        for (const p of arr) this.partes.add(p.id);

    const qC = [0, 0, 0, 0]; const qF = [0, 0, 0, 0];
    const tot = { yC: 0, yF: 0, rC: 0, rF: 0, pC: 0, pF: 0, toC: 0, toF: 0, sC: 0, sF: 0 };
    let clock = 0; let quarter = 0;
    let poss: 'casa' | 'fora' = this.rng.chance(0.5) ? 'casa' : 'fora';

    const abriu = poss;
    let nextStart = this.kickoffReturn(poss === 'casa' ? this.uc : this.uf);
    this.limite = 1800;
    while (clock < 3600) {
      const off = poss === 'casa' ? this.uc : this.uf;
      const def = poss === 'casa' ? this.uf : this.uc;
      this.clock = clock;
      const res = this.drive(off, def, nextStart);
      clock += res.secs;
      if (poss === 'casa') { tot.rC += res.rushY; tot.pC += res.passY; tot.yC += res.rushY + res.passY; tot.toC += res.tos; tot.sC += res.secs; }
      else { tot.rF += res.rushY; tot.pF += res.passY; tot.yF += res.rushY + res.passY; tot.toF += res.tos; tot.sF += res.secs; }
      if (res.pts > 0) {
        const scorer = res.safety || res.defTD ? (poss === 'casa' ? 'fora' : 'casa') : poss;
        if (scorer === 'casa') { this.scoreC += res.pts; qC[quarter] += res.pts; }
        else { this.scoreF += res.pts; qF[quarter] += res.pts; }
        this.emit({ kind: 'score', texto: '', placarCasa: this.scoreC, placarFora: this.scoreF, clock });
      }
      // intervalo: a campanha não atravessa os tempos; quem chutou no começo agora recebe
      const intervalo = this.limite === 1800 && clock >= 1800;
      const chutou = (poss === 'casa') !== !!res.defTD ? this.uc : this.uf;
      if (!res.defTD) poss = poss === 'casa' ? 'fora' : 'casa';   // quem sofreu o touchdown da defesa recebe de novo
      // onside kick: o técnico que marcou e segue atrás no fim do jogo pode tentar recuperar a bola
      const atras = chutou === this.uc ? this.scoreF - this.scoreC : this.scoreC - this.scoreF;
      const onside = res.kickoff && !res.safety && clock >= 3240 && clock < 3600 && atras > 0 && atras <= 16
        && this.ask(chutou, 'onside', 0, 0, 35) === 'onside';
      if (onside) {
        if (this.rng.chance(0.14)) {
          poss = poss === 'casa' ? 'fora' : 'casa';
          nextStart = 47;
          this.say(`ONSIDE KICK RECUPERADO! O ${chutou.team.sigla} fica com a bola na própria linha de 47!`, 'big', { recebe: chutou === this.uc ? this.uf : this.uc, ate: 47, fica: true });
        } else {
          nextStart = 53;
          this.say(`Onside kick tentado, mas o ${poss === 'casa' ? this.casa.team.sigla : this.fora.team.sigla} cobre a bola na linha de 47 do adversário.`, 'turn', { recebe: chutou === this.uc ? this.uf : this.uc, ate: 47 });
        }
      } else if (clock < 3600 && !intervalo) nextStart = res.kickoff
        ? this.kickoffReturn(poss === 'casa' ? this.uc : this.uf)
        : res.nextStart ?? 25;
      while (clock >= (quarter + 1) * 900 && quarter < 3) {
        quarter++;
        const txt = `— Fim do ${quarter}º quarto: ${t.sigla} ${this.scoreC} × ${this.scoreF} ${o.sigla} —`;
        this.log(txt, 'info');
        this.emit({ kind: 'quarter', texto: txt, quarter: quarter + 1, clock });
      }
      if (intervalo) {
        this.clock = clock; this.limite = 3600; this.timeouts = { casa: 3, fora: 3 };
        this.ajustesDoIntervalo(tot);
        poss = abriu === 'casa' ? 'fora' : 'casa';
        nextStart = this.kickoffReturn(poss === 'casa' ? this.uc : this.uf);
      }
      if (quarter === 3 && clock >= 3600) break;
    }

    if (this.scoreC === this.scoreF && this.opts?.semProrrogacao) this.say('Fim de jogo: amistoso empatado não tem prorrogação.', 'info');
    else if (this.scoreC === this.scoreF) {
      const postseason = this.opts?.postseason ?? false;
      const periodLength = postseason ? 900 : 600;
      this.say(`Tempo esgotado com empate — PRORROGAÇÃO${postseason ? ' dos playoffs' : ''}!`, 'info');
      let elapsed = 0;
      let period = 0;
      // sorteio: quem ganha escolhe; com a posse garantida, muita gente prefere chutar e saber do que precisa
      const ganhou: 'casa' | 'fora' = this.rng.chance(0.5) ? 'casa' : 'fora';
      const iaRecebe = this.rng.chance(0.45), uG = ganhou === 'casa' ? this.uc : this.uf;
      this.prorroga = true; this.timeouts = postseason ? { casa: 3, fora: 3 } : { casa: 2, fora: 2 }; this.clock = 3600;
      const esc = this.ask(uG, 'sorteio', 0, 0, 35), recebe = esc === 'receber' || (esc !== 'chutar' && iaRecebe);
      this.say(`O ${uG.team.sigla} vence o sorteio e escolhe ${recebe ? 'receber' : 'chutar'}.`, 'info');
      let nextSide: 'casa' | 'fora' = recebe === (ganhou === 'casa') ? 'casa' : 'fora';
      let possessionsInOpeningPeriod = 0;
      let suddenDeath = false;
      let periodsStarted = 0;
      nextStart = this.kickoffReturn(nextSide === 'casa' ? this.uc : this.uf);   // novo chute inicial: nada da última campanha vale

      // Cada equipe recebe uma posse inicial, mesmo que a primeira marque.
      // Depois dessas duas posses, qualquer pontuação encerra o jogo.
      // Na temporada regular os 10 minutos mandam: se o tempo acaba na segunda posse, vale o placar.
      while (postseason || elapsed < periodLength) {
        const periodNow = Math.floor(elapsed / periodLength);
        while (period < periodNow) {
          period++;
          qC.push(0); qF.push(0);
          if (period % 2 === 0) this.timeouts = { casa: 3, fora: 3 };   // três por metade, e cada metade tem dois períodos
          // As duas posses garantidas valem uma vez só: no período seguinte o jogo continua em morte súbita.
          this.say(`Início da ${period + 1}ª prorrogação.`, 'info');
        }
        if (periodsStarted === 0) { qC.push(0); qF.push(0); periodsStarted++; }
        this.clock = 3600 + elapsed;
        const offense = nextSide === 'casa' ? this.uc : this.uf;
        const defense = nextSide === 'casa' ? this.uf : this.uc;
        const beforeC = this.scoreC;
        const beforeF = this.scoreF;
        this.morteSubita = possessionsInOpeningPeriod >= 1;
        this.limite = postseason ? Infinity : 3600 + periodLength;
        const res = this.drive(offense, defense, nextStart);
        elapsed += res.secs;
        // A prorrogação também faz parte das estatísticas finais da partida.
        if (nextSide === 'casa') {
          tot.rC += res.rushY; tot.pC += res.passY; tot.yC += res.rushY + res.passY;
          tot.toC += res.tos; tot.sC += res.secs;
        } else {
          tot.rF += res.rushY; tot.pF += res.passY; tot.yF += res.rushY + res.passY;
          tot.toF += res.tos; tot.sF += res.secs;
        }
        if (res.pts > 0) {
          const scorer = res.safety || res.defTD ? defense : offense;
          if (scorer === this.uc) { this.scoreC += res.pts; qC[qC.length - 1] += res.pts; }
          else { this.scoreF += res.pts; qF[qF.length - 1] += res.pts; }
          this.emit({ kind: 'score', texto: '', placarCasa: this.scoreC, placarFora: this.scoreF, clock: 3600 + elapsed });
        }
        possessionsInOpeningPeriod++;
        if (possessionsInOpeningPeriod >= 2) suddenDeath = true;
        const scored = this.scoreC !== beforeC || this.scoreF !== beforeF;
        const openingSafety = res.safety && possessionsInOpeningPeriod === 1;
        nextSide = nextSide === 'casa' ? 'fora' : 'casa';
        if (!((possessionsInOpeningPeriod >= 2 || res.safety || res.defTD) && this.scoreC !== this.scoreF)) nextStart = res.kickoff
          ? this.kickoffReturn(nextSide === 'casa' ? this.uc : this.uf)
          : res.nextStart ?? 25;

        if (openingSafety || res.defTD || (suddenDeath && scored && this.scoreC !== this.scoreF)) break;
        // Depois das duas posses iniciais, um placar diferente encerra a partida.
        if (possessionsInOpeningPeriod >= 2 && this.scoreC !== this.scoreF) break;
        // Jogos de temporada regular podem terminar empatados ao expirar o período.
        if (!postseason && elapsed >= periodLength) break;
      }
      if (this.scoreC === this.scoreF && !postseason) this.say('Prorrogação encerrada sem desempate — partida termina EMPATADA.', 'info');
    }

    this.fechaDecisoes();
    this.contaDoSacrificio();
    const possessionBonus = (side: 'casa' | 'fora') => {
      const team = side === 'casa' ? this.casa.team : this.fora.team;
      return team.tactics.playbook === 'run_heavy' ? 120 : 0;
    };
    const bonusCasa = possessionBonus('casa');
    const bonusFora = possessionBonus('fora');
    tot.sC = Math.max(0, tot.sC + bonusCasa - bonusFora);
    tot.sF = Math.max(0, tot.sF + bonusFora - bonusCasa);

    const winner = this.scoreC > this.scoreF ? t.sigla : this.scoreF > this.scoreC ? o.sigla : null;
    const fim = `FIM DE JOGO: ${t.cidade} ${t.sigla} ${this.scoreC} × ${this.scoreF} ${o.sigla} ${o.cidade}${winner ? ` — vitória do ${winner}!` : ' — empate.'}`;
    this.log(fim, 'score');
    this.emit({ kind: 'end', texto: fim, clock: this.clock });

    const capacidade = 20000 + t.estadio * 10000;
    const publicoBase = capacidade * 0.85;
    const publico = this.opts?.publico ? Math.round(this.opts.publico * (0.97 + this.rng.next() * 0.03)) : Math.min(capacidade, Math.round((publicoBase * (1 + (this.opts?.attendanceBoost ?? (this.opts?.rivalry ? 0.15 : 0)))) / 100) * 100);
    return {
      matchId, casaId: this.casa.team.id, foraId: this.fora.team.id,
      placarCasa: this.scoreC, placarFora: this.scoreF,
      clima: this.clima.nome, climaIcon: this.clima.icon,
      publico, log: this.lines, live: this.events,
      box: this.buildBox(qC, qF, tot), rich: this.buildRichBox(tot), lesoes: this.lesoes,
      statDeltas: this.deltas, participantes: [...this.partes],
      ...(this.playbookLog.length ? { playbook: this.playbookLog } : {}),
      ...(this.feitas.length ? { decisoes: resumirDecisoes(this.feitas) } : {}), intervalo: this.intervalo,
    };
  }

  /** Devolve a escolha do usuário para este momento, ou para a partida pedindo uma. Sem controle, null. */
  private ask(off: Unit, tipo: DecisionPoint['tipo'], down: number, toGo: number, ball: number, quem: Unit = off, extra?: Partial<DecisionPoint>): PlayCall | null {
    const c = this.opts?.control;
    if (!c || quem.team.id !== c.teamId) return null;
    if (c.mudos?.length) { const g = perguntaDe(tipo); if (g && c.mudos.includes(g)) return 'auto'; }
    if (tipo === '4th' && c.modo === 'criticos' && !quartaDecisiva(toGo, ball, this.clock, quem === this.uc ? this.scoreC - this.scoreF : this.scoreF - this.scoreC)) return 'auto';
    const meu = quem === this.uc ? this.scoreC : this.scoreF;
    const deles = quem === this.uc ? this.scoreF : this.scoreC;
    const fgDist = 100 - ball + 17;
    const options: PlayCall[] = tipo === '4th'
      ? ['go_run', 'go_pass', ...(off.k && off.k.lesao === 0 && fgDist <= 62 ? ['fg' as const] : []), ...(off.p && off.p.lesao === 0 && ball < 65 ? ['punt' as const] : []), ...(off.p && off.p.lesao === 0 && ball < 65 && toGo <= 10 ? ['fake_punt' as const] : []), 'auto']
      : tipo === 'onside' ? ['onside', 'kick', 'auto']
      : tipo === 'sorteio' ? ['receber', 'chutar', 'auto']
      : tipo === 'dois' ? ['dois', 'um', 'auto']
      : tipo === 'timeout' ? ['timeout', 'guardar', 'auto']
      : tipo === 'ultimo' ? ['fg', 'mais_uma', 'auto']
      : tipo === 'lesao' ? ['volta', 'poupa', 'auto']
      : tipo === 'desafio' ? ['desafiar', 'aceitar', 'auto']
      : tipo === 'intervalo' ? [...(Object.keys(FOCOS) as FocoPlano[]), 'manter', 'auto']
      : tipo === 'play' ? [...OFF_PLAYS.map(p => p.id), 'auto']
        : tipo === 'def' ? [...DEF_PLAYS.map(p => p.id), 'auto']
          : ['run', 'short', 'deep', 'auto'];
    const call = c.decisions[this.decIdx];
    if (call === undefined) {
      if (c.fillAuto) { this.decIdx++; return 'auto'; }
      throw new NeedDecision({ k: this.decIdx, tipo, down, toGo, ball, clock: this.clock, meu, deles, fgDist, options,
        tempos: this.timeouts[quem === this.uc ? 'casa' : 'fora'], resta: Math.max(0, this.limite - this.clock), comBola: quem === off, ...extra },
        [...this.events], { casa: this.scoreC, fora: this.scoreF });
    }
    this.decIdx++;
    if (!options.includes(call)) return 'auto';
    if (call !== 'auto' && call !== 'aceitar' && tipo !== 'sorteio' && tipo !== 'timeout' && tipo !== 'intervalo' && tipo !== 'lesao') {
      const saldo = meu - deles, resta = this.restaJogo();
      const antes = tipo === 'dois' ? chanceVitoria(saldo + 6.95 - pontosEsperados(27, 1, 10), resta)
        : tipo === 'onside' ? chanceVitoria(saldo - pontosEsperados(27, 1, 10), resta)
        : chanceVitoria(saldo + (quem === off ? 1 : -1) * pontosEsperados(ball, down, toGo), resta);
      this.abertas.push({ d: { tipo, call, clock: this.clock, meu, deles, down, toGo, ball, fgDist, delta: 0 }, antes, ev: this.events.length });
    }
    return call;
  }
  private restaJogo() { return this.prorroga ? Math.min(240, Math.max(0, this.limite - this.clock)) : 3600 - this.clock; }
  /** Um novo lance (ou o fim do jogo) mostra no que deram as decisões em aberto. */
  private fechaDecisoes(off?: Unit, ball = 0, down = 1, toGo = 10) {
    if (!this.abertas.length) return;
    const casa = this.casa.team.id === this.opts?.control?.teamId, saldo = casa ? this.scoreC - this.scoreF : this.scoreF - this.scoreC;
    const depois = off ? chanceVitoria(saldo + (off === (casa ? this.uc : this.uf) ? 1 : -1) * pontosEsperados(ball, down, toGo), this.restaJogo()) : saldo > 0 ? 100 : saldo < 0 ? 0 : 50;
    for (const { d, antes, ev } of this.abertas) {
      const l = this.events.slice(ev).find(e => (e.kind === 'play' || e.kind === 'turnover') && e.texto)?.texto.split('\n');
      this.feitas.push({ ...d, delta: Math.round(depois - antes), ...(l && d.tipo !== 'desafio' ? { lance: d.tipo === 'dois' ? l[l.length - 1] : l[0] } : {}) });
    }
    this.abertas = [];
  }

  /** Intervalo: os dois técnicos leem o 1º tempo e fazem um ajuste para o 2º. */
  private ajustesDoIntervalo(tot: { rC: number; rF: number; pC: number; pF: number; toC: number; toF: number }) {
    const sacks = (teamId: string) => Object.values(this.gameLines).reduce((t, l) => t + (l.teamId === teamId ? l.sacks ?? 0 : 0), 0);
    const casa: MeioTempo = { passe: tot.pC, corrida: tot.rC, tos: tot.toC, sacksSofridos: sacks(this.fora.team.id) };
    const fora: MeioTempo = { passe: tot.pF, corrida: tot.rF, tos: tot.toF, sacksSofridos: sacks(this.casa.team.id) };
    const nada = (): AjusteIntervalo => ({ foco: null, certo: false });
    this.intervalo = { casa, fora, ajuste: { casa: nada(), fora: nada() } };
    for (const lado of ['casa', 'fora'] as const) {
      const u = lado === 'casa' ? this.uc : this.uf, sd = this[lado], meu = lado === 'casa' ? casa : fora, deles = lado === 'casa' ? fora : casa;
      const l = leituraIntervalo(meu, deles), melhor = melhorAjuste(l);
      const nivel = sd.staff.filter(x => x.funcao === 'Coordenador Ofensivo' || x.funcao === 'Coordenador Defensivo').reduce((t, x) => t + x.nivel, 0) / 2;
      const sugere = this.rng.chance(clamp(0.3 + nivel * 0.09, 0.3, 0.8)) ? melhor : this.rng.pick(Object.keys(FOCOS) as FocoPlano[]);
      const c = this.ask(u, 'intervalo', 0, 0, 25, u, { meio: { meu, deles, sugere, rival: tendencias(this.lances[lado === 'casa' ? 'fora' : 'casa']) } });
      if (c === 'manter') { this.say(`O ${u.team.sigla} volta do intervalo com o mesmo plano.`, 'info'); continue; }
      const foco = c && c !== 'auto' ? c as FocoPlano : sugere, certo = foco === melhor || l[foco] >= 1;
      this.aplicaFoco(u, foco, certo ? 1.2 : 0.4);
      this.intervalo.ajuste[lado] = { foco, certo };
      this.say(`Ajuste do ${u.team.sigla} no intervalo: ${FOCOS[foco].label.replace(/^./, c => c.toLowerCase())}.`, 'info');
    }
  }

  /** Depois do lance: o reserva entra no lugar de quem se machucou, ou o titular volta no sacrifício. */
  private tratarLesoes(off: Unit, down: number, toGo: number, ball: number) {
    while (this.machucados.length) {
      const { p, u, inj } = this.machucados[0], sd = u === this.uc ? this.casa : this.fora;
      const grupo = (['rbs', 'wrs', 'ol', 'dl', 'lb', 'cb', 's'] as const).find(k => u[k].includes(p));
      const titular = p === u.qb || p === u.te || (!!grupo && u[grupo].indexOf(p) < (grupo === 'rbs' ? 2 : grupo === 'wrs' ? 3 : 9));
      const emCampo = new Set([u.qb, u.te, ...u.rbs.slice(0, 2), ...u.wrs.slice(0, 3), ...u.ol, ...u.dl, ...u.lb, ...u.cb, ...u.s]);
      const reserva = sd.players.filter(x => x.pos === p.pos && x !== p && x.lesao === 0 && x.status !== 'PS' && x.status !== 'IR' && !emCampo.has(x)).sort((a, b) => b.ovr - a.ovr)[0];
      const queda = titular ? clamp(p.ovr - (reserva?.ovr ?? 50), 0, 30) : 0;
      const medico = sd.staff.find(x => x.funcao === 'Médico')?.nivel ?? 3, risco = clamp(0.12 + inj.semanas * 0.1 + (3 - medico) * 0.04, 0.1, 0.6);
      // concussão tem protocolo, e lesão longa não tem conversa
      const c = titular && inj.semanas <= 3 && !inj.tipo.startsWith('Concussão')
        ? this.ask(off, 'lesao', down, toGo, ball, u, { machucado: { id: p.id, nome: p.nome, pos: p.pos, ovr: p.ovr, tipo: inj.tipo, semanas: inj.semanas, risco: Math.round(risco * 100), ...(reserva ? { reserva: { nome: reserva.nome, ovr: reserva.ovr } } : {}) } }) : null;
      this.machucados.shift();
      const volta = c === 'volta', d = volta ? Math.min(queda, 8) * 0.4 : queda;
      if (volta) { p.lesao = 0; this.voltaram.push({ p, inj, risco }); this.say(`${shortName(p.nome)} volta a campo no sacrifício.`, 'inj'); }
      else {
        if (grupo && u[grupo].includes(p)) { if (reserva && !u[grupo].includes(reserva)) u[grupo].splice(u[grupo].indexOf(p), 1, reserva); else if (u[grupo].length > 1) u[grupo] = u[grupo].filter(x => x !== p); }
        if (p === u.te) u.te = reserva ?? null;
        if (p === u.qb) { u.qb = reserva ?? null; u.qbBackup = true; this.emit({ kind: 'qb', texto: `${u.team.sigla}: entra ${reserva ? shortName(reserva.nome) : '—'} no lugar de ${shortName(p.nome)}.`, clock: this.clock }); }
      }
      if (!d) continue;
      if (p.pos === 'QB') u.passOff -= d * 0.45;
      else if (p.pos === 'RB') u.runOff -= d * 0.28;
      else if (p.pos === 'WR') u.passOff -= d * 0.075;
      else if (p.pos === 'TE') { u.passOff -= d * 0.1; u.passProt -= d * 0.15; }
      else if (p.pos === 'OL') { u.passProt -= d * 0.12; u.runOff -= d * 0.07; u.passOff -= d * 0.035; }
      else if (p.pos === 'DL') { u.runDef -= d * 0.12; u.passRush -= d * 0.15; }
      else if (p.pos === 'LB') { u.runDef -= d * 0.16; u.passRush -= d * 0.13; }
      else if (p.pos === 'CB' || p.pos === 'S') u.coverage -= d * 0.2;
    }
  }
  /** Fim de jogo: a conta de quem jogou machucado. */
  private contaDoSacrificio() {
    for (const { p, inj, risco } of this.voltaram) {
      const agravou = this.rng.chance(risco);
      if (agravou) { inj.semanas += this.rng.int(2, 5); p.moral = clamp(p.moral - 4, 25, 95); }
      inj.voltou = agravou ? 'agravou' : 'bem';
      p.lesao = inj.semanas; p.lesaoTotal = inj.semanas; p.lesaoTipo = inj.tipo;
      this.say(agravou ? `${p.nome} agravou a lesão ao voltar: fora por ~${inj.semanas} semanas.` : `${p.nome} aguentou até o fim sem agravar a lesão: fora por ~${inj.semanas} semana(s).`, 'inj');
    }
  }

  /** Cada foco ganha de um lado e cede do outro; k regula a força. */
  private aplicaFoco(u: Unit, f: FocoPlano, k = 1) {
    const m = (v: number) => 1 + (v - 1) * k;
    if (f === 'parar_corrida') { u.runDef *= m(1.035); u.coverage *= m(0.995); }
    if (f === 'parar_passe') { u.coverage *= m(1.04); u.runDef *= m(0.995); }
    if (f === 'pressao') { u.passRush *= m(1.03); u.coverage *= m(0.985); }
    if (f === 'impor_corrida') { u.runOff *= m(1.035); u.passOff *= m(0.995); }
    if (f === 'atacar_alto') { u.passOff *= m(1.025); u.passProt *= m(0.995); }
    if (f === 'proteger_qb') { u.passProt *= m(1.03); u.passOff *= m(0.99); }
  }

  /**
   * Marcação duvidosa: o lado prejudicado pode gastar um timeout para contestar (2 por jogo).
   * Nos 2 minutos finais e na prorrogação, a cabine revisa sozinha. Devolve true se a marcação mudou.
   */
  private revisao(off: Unit, def: Unit, tipo: 'curta' | 'converteu' | 'linha' | 'td' | 'fumble' | 'int', down: number, toGo: number, ball: number, mostra: () => void): boolean {
    if (!this.rng.chance(0.35)) return false;
    const posse = tipo === 'fumble' || tipo === 'int';
    const quem = posse || tipo === 'curta' || tipo === 'linha' ? off : def, lado = quem === this.uc ? 'casa' : 'fora';
    const x = this.rng.next(), nivel = x < 0.2 ? 0 : x < 0.55 ? 1 : 2, errada = this.rng.chance([0.85, 0.45, 0.12][nivel]);
    const LANCE = { curta: 'a bola foi marcada a centímetros da primeira descida', converteu: 'a primeira descida saiu por centímetros', linha: 'a jogada parou em cima da linha do gol', td: 'a bola mal cruzou a linha do gol', fumble: 'o joelho pode ter tocado o chão antes do fumble', int: 'a bola pode ter tocado o gramado na interceptação' };
    const lance = LANCE[tipo], cabine = this.prorroga || this.limite - this.clock <= 120;
    if (cabine) {
      if (nivel === 2) return false;
      mostra(); this.say(`Revisão da cabine: ${lance}. ${errada ? 'A marcação é revertida!' : 'A marcação é mantida.'}`, errada ? 'big' : 'info');
      return errada;
    }
    if (this.timeouts[lado] <= 0 || this.desafios[lado] >= 2) return false;
    mostra();
    const replay = ['O replay mostra com clareza que a marcação está errada.', 'O replay não é conclusivo: dá para ver dos dois jeitos.', 'O replay parece confirmar a marcação.'][nivel];
    const c = this.ask(posse ? def : off, 'desafio', down, toGo, ball, quem, { lance, replay });
    if (c === 'aceitar' || (c !== 'desafiar' && !(nivel === 0 || (nivel === 1 && this.timeouts[lado] >= 2 && (posse || tipo === 'td' || tipo === 'linha'))))) return false;
    this.desafios[lado]++;
    if (!errada) this.timeouts[lado]--;
    this.say(`Desafio do ${quem.team.sigla}: ${lance}. ${errada ? 'Marcação revertida!' : `Marcação mantida, e o time perde um timeout (resta${this.timeouts[lado] === 1 ? '' : 'm'} ${this.timeouts[lado]}).`}`, errada ? 'big' : 'pen');
    return errada;
  }

  private vest(sd: Side) { return notaVestiario(sd.team, sd.players.filter(p => p.teamId === sd.team.id)); }

  private applyMods(u: Unit, side: Side, isCasa: boolean) {
    const staffLvl = (fn: string) => side.staff.find(s => s.funcao === fn)?.nivel ?? 3;
    // vestiário em um número só: até 1 ponto de nota para cada lado
    const vest = efeitoVestiario(this.vest(side));
    // "12º homem" balanceado: +1.0 a +2.2 de rating (≈ +3 pts reais), cresce com a pressão
    const home = isCasa && !this.opts?.neutro ? clamp(1.0 + side.pressao / 85, 1.0, 2.2) * MANDO : 0;
    const cansaco = this.opts?.desgaste?.[isCasa ? 'casa' : 'fora'] ?? 0;
    const fit = encaixeEstilo(side.players, side.staff);   // estilo que combina com o elenco rende mais
    const oc = (staffLvl('Coordenador Ofensivo') - 3) * 1.4 + fit.oc;
    const dc = (staffLvl('Coordenador Defensivo') - 3) * 1.2 + fit.dc;
    const ajuda = side.ajuda ?? 0;
    for (const k of ['passOff', 'runOff', 'passProt', 'runDef', 'passRush', 'coverage'] as const) u[k] += ajuda;
    u.passOff += home - cansaco + vest + this.clima.pass + oc;
    u.runOff += home - cansaco + vest + this.clima.run + oc * 0.7;
    u.runDef += home - cansaco + vest * 0.8 + this.clima.run * 0.4 + dc;
    u.passRush += home - cansaco + vest * 0.8 + dc;
    u.coverage += home - cansaco + vest * 0.8 + this.clima.pass * 0.3 + dc;
    const uc = unitChemistry(side.players.filter(p => p.teamId === side.team.id));
    const bonus = (k: string) => uc.find(x => x.k === k)?.bonus ?? 0;
    u.passProt += bonus('ol'); u.runOff += bonus('ol') * 0.6;
    u.passOff += bonus('passe');
    u.coverage += bonus('secundaria');
    // plano de jogo da semana: cada foco ganha de um lado e cede do outro
    for (const f of side.focos ?? []) this.aplicaFoco(u, f);
    u.runDef += bonus('frente');
    // capitães: cada um puxa a sua unidade, para cima ou para baixo
    const ca = forcaCapitao(side.capitaes?.ataque), cd = forcaCapitao(side.capitaes?.defesa);
    u.passOff += ca; u.runOff += ca; u.passProt += ca;
    u.runDef += cd; u.passRush += cd; u.coverage += cd;
    u.especial = forcaCapitao(side.capitaes?.especialistas);
    // contas a acertar com o ex-time
    const mag = magoados(side.players, side.staff, (isCasa ? this.fora : this.casa).team.id);
    for (const p of mag.jogadores) {
      if (p.pos === 'RB') u.runOff += 1.5; else if (p.pos === 'OL') u.passProt += 1.5; else if (p.pos === 'DL') u.passRush += 1.5; else if (p.pos === 'LB') u.runDef += 1.5;
      else if (p.pos === 'CB' || p.pos === 'S') u.coverage += 1.5; else u.passOff += 1.5;
    }
    for (const x of mag.staff) { if (x.funcao !== 'Coordenador Defensivo') { u.passOff += 0.8; u.runOff += 0.8; } if (x.funcao !== 'Coordenador Ofensivo') { u.runDef += 0.8; u.coverage += 0.8; } }
    const dcs = styleOf(side.staff, 'Coordenador Defensivo');
    if (dcs === 'blitz') { u.passRush += 2.5; u.coverage -= 1.8; }
    if (dcs === 'cobertura') { u.passRush -= 1.8; u.coverage += 2.2; }

    const playbook = side.team.tactics.playbook ?? 'balanced';
    if (playbook === 'pass_heavy') { u.passOff *= 1.10; u.runOff *= 0.95; }
    if (playbook === 'run_heavy') { u.runOff *= 1.10; u.passOff *= 0.95; }
    if (playbook === 'west_coast') { u.passOff *= 1.05; u.passProt *= 1.03; }
    // formações base (11 e 4-3 são o padrão neutro): trocam um ponto forte por outro
    const ataque = side.team.tactics.ataque ?? '11';
    if (ataque === '12') { u.passProt *= 1.04; u.runOff *= 1.02; u.passOff *= 0.98; }
    if (ataque === '21') { u.runOff *= 1.05; u.passProt *= 1.02; u.passOff *= 0.95; }
    const defesa = side.team.tactics.defesa ?? '43';
    if (defesa === '34') { u.passRush *= 1.03; u.runDef *= 0.98; }
    if (defesa === 'nickel') { u.coverage *= 1.04; u.runDef *= 0.95; }
    if (this.opts?.rivalry && side.players.some(p => p.idade >= 28 && p.lesao === 0)) {
      u.passOff *= 1.03; u.runOff *= 1.03; u.passProt *= 1.03;
      u.runDef *= 1.03; u.passRush *= 1.03; u.coverage *= 1.03;
    }
    if (this.opts?.opponentScouted) {
      u.runDef *= 1.015;
      u.passRush *= 1.015;
      u.coverage *= 1.015;
    }
  }

  /**
   * Nervosismo (Away Game Pressure) — versão balanceada.
   * Teto 0.55: pressão pesa, mas não decide o jogo sozinha.
   */
  private nervousness(off: Unit): number {
    if (off === this.uc) return 0;
    const qb = off.qb;
    if (!qb) return 0.4;
    const veteranoImune = qb.ovr > 85 && qb.jogosCarreira >= 50;
    let nerv = 0.10 + this.casa.pressao / 400;
    if (!veteranoImune) {
      if (qb.jogosCarreira < 10) nerv += 0.12;      // inexperiente (antes +0.30)
      if (qb.ovr < 70) nerv += 0.08;                // rating baixo (antes +0.20)
      if (off.qbBackup) nerv += 0.20;               // reserva em campo (antes +0.40)
      if (this.opts?.rivalry && qb.idade < 25) nerv += 0.05;
    }
    return clamp(nerv, 0, 0.55);
  }

  private calculatePregameEdge(): number {
    const rating = (u: Unit) => (u.passOff + u.runOff + u.passProt + u.runDef + u.passRush + u.coverage) / 6;
    const coaching = (side: Side) => side.staff.length
      ? side.staff.reduce((sum, member) => sum + member.nivel, 0) / side.staff.length
      : 3;
    const form = (side: Side) =>
      (this.vest(side) - 55) * 0.035 + ((side.team.histCampanha?.[0] ?? 0.5) - 0.5) * 5;
    const rosterEdge = (rating(this.uc) - rating(this.uf)) * 0.1;
    const coachingEdge = (coaching(this.casa) - coaching(this.fora)) * 0.7;
    const formEdge = form(this.casa) - form(this.fora);
    const homeEdge = (1.5 + this.casa.team.estadio * 0.15 + this.casa.pressao * 0.008) * MANDO;
    return rosterEdge + coachingEdge + formEdge + homeEdge;
  }

  private winProbabilities(clock: number, finished = false): { casa: number; fora: number } {
    const scoreDiff = this.scoreC - this.scoreF;
    if (finished) {
      const casa = scoreDiff > 0 ? 100 : scoreDiff < 0 ? 0 : 50;
      return { casa, fora: 100 - casa };
    }
    const progress = clamp(clock / 3600, 0, 1);
    const scoreEdge = scoreDiff * (0.035 + progress * 0.11);
    const momentumEdge = ((this.momentum.casa - 50) / 50) * 0.6;
    const logOdds = this.pregameEdge / 7.5 + scoreEdge + momentumEdge;
    const casa = Math.round(clamp(100 / (1 + Math.exp(-logOdds)), 1, 99));
    return { casa, fora: 100 - casa };
  }

  private adjustMomentum(side: 'casa' | 'fora', delta: number, result: string) {
    const other = side === 'casa' ? 'fora' : 'casa';
    this.momentum[side] = clamp(this.momentum[side] + delta, 0, 100);
    this.momentum[other] = 100 - this.momentum[side];
    this.lastMomentumResult = result;
  }
  private momentumMultiplier(off: Unit): number {
    const side = off === this.uc ? 'casa' : 'fora';
    return this.momentum[side] >= 80 ? 1.03 : this.momentum[side] <= 20 ? 0.97 : 1;
  }

  private gameScript(off: Unit): 'conservative' | 'aggressive' | 'clutch' | 'normal' {
    const scoreDiff = off === this.uc ? this.scoreC - this.scoreF : this.scoreF - this.scoreC;
    if (this.clock >= 1800 && scoreDiff >= 10) return 'conservative';
    if (this.clock >= 1800 && scoreDiff <= -10) return 'aggressive';
    if (this.clock >= 2700 && Math.abs(scoreDiff) <= 7) return 'clutch';
    return 'normal';
  }

  private clutchMultiplier(player: Player | null): number {
    if (!player || this.clock < 2700 || Math.abs(this.scoreC - this.scoreF) > 8) return 1;
    if (player.clutchRating >= 80) return 1.08;
    if (player.clutchRating <= 40) return 0.95;
    return 1;
  }

  private drive(off: Unit, def: Unit, startBall = 25): DriveOutcome {
    const t = off.team;
    if (off.qb && off.qb.lesao > 0) {
      const sub = off.qbs.filter(p => p.lesao === 0 && p !== off.qb)[0] ?? null;
      this.log(`${t.sigla}: ${shortName(off.qb.nome)} sai lesionado. ${sub ? `${shortName(sub.nome)} assume o ataque.` : 'SEM QB reserva disponível!'}`, 'inj');
      this.emit({ kind: 'qb', texto: `${t.sigla}: ${shortName(off.qb.nome)} lesionado — entra ${sub ? shortName(sub.nome) : '—'}.`, clock: this.clock });
      off.qb = sub;
    }
    const aggr = t.tactics.agressividade;
    const side: 'casa' | 'fora' = off === this.uc ? 'casa' : 'fora';
    // prorrogação: sem huddle e com tempos na mão, ninguém deixa o relógio correr
    const prorrogacao = this.clock >= 3600, ritmo = prorrogacao && !this.opts?.postseason ? 0.65 : 1;
    let ball = clamp(startBall, 1, 99);
    let down = 1; let toGo = Math.min(10, 100 - ball);
    const start = ball;
    const out: DriveOutcome = { pts: 0, secs: 0, net: 0, passY: 0, rushY: 0, tos: 0, downs: 0, firstDowns: 0 };
    let lastGain: ScrimRes['gain'] = null;
    let plays = 0;
    let drivePlays = 0;
    let driveThirdAtt = 0; let driveThirdConv = 0;
    let driveFourthAtt = 0; let driveFourthConv = 0;
    let fieldGoalAttempted = false;
    let esgotou = false;
    let rzEntered = false;

    // acumulação por segmento: narração completa, frames só em momentos relevantes
    let segTextos: string[] = [];
    let segTipo: LineTipo = 'ok';
    let segLances: LanceCampo[] = [];
    const pegaLances = () => { const l = segLances; segLances = []; return l.length ? { lances: l } : {}; };
    const desenha = (r: ScrimRes, de: number, d: number, tg: number) => segLances.push(this.ultimoLance = { ln: segTextos.length, de, d, tg, ate: r.turnover ? clamp(de + r.rushY, 0, 99) : clamp(r.ball, 0, 100),
      t: r.faltaTeam || !r.tipo ? 'pen' : r.turnover ? (r.desfaz?.lance ?? 'fumble') : r.tipo === 'run' ? 'run' : r.gain ? 'pass' : r.yds < 0 ? 'sack' : 'inc',
      ...((r.faltaTeam || r.safety) && r.gain && !r.turnover ? { jogada: { t: r.gain.tipo === 'run' ? 'run' as const : 'pass' as const, jd: r.rushY + r.passY } } : {}),
      ...(r.q ? { q: r.q } : {}), ...(r.qb ? { qb: r.qb } : {}), ...(r.df ? { df: r.df } : {}), ...(r.pego !== undefined ? { pego: r.pego, volta: r.volta } : {}) });
    let segRun = 0; let segPass = 0; let segPen = 0;
    let segStartDown = down; let segStartToGo = toGo; let segStartBall = ball;
    const flush = () => {
      if (!segTextos.length) return;
      this.emit({
        kind: 'play', texto: segTextos.join('\n'), tipo: segTipo,
        ball, down, toGo: ball >= 100 ? 0 : Math.max(1, Math.min(toGo, 100 - ball)),
        posse: off === this.uc ? 'casa' : 'fora', clock: this.clock,
        downBefore: segStartDown, toGoBefore: segStartToGo, ballBefore: segStartBall,
        offenseSide: off === this.uc ? 'casa' : 'fora',
        runYds: segRun, passYds: segPass, penalties: segPen, ...pegaLances(),
      });
      segTextos = []; segTipo = 'ok'; segRun = 0; segPass = 0; segPen = 0;
      segStartDown = down; segStartToGo = toGo; segStartBall = ball;
    };

    /** O retorno chegou à end zone: a defesa marca, com o extra point dela. */
    const marcaDefesa = (r: ScrimRes) => {
      if (!r.tdDef) return;
      const antes = this.lines.length, lado = side === 'casa' ? 'fora' : 'casa';
      out.defTD = true; out.pts = this.touchdown(def, null, r.tdDef);
      const [gol, ...resto] = this.since(antes).texto.split('  •  ');
      this.emit({ kind: 'play', texto: resto.length ? `${gol}\n${resto.join('  •  ')}` : gol, tipo: 'score', ball: 100, down: 1, toGo: 0, posse: lado, offenseSide: lado, clock: this.clock,
        ...(resto.length && this.extra ? { lances: [{ ln: 1, ...this.extra }] } : {}) });
    };

    const primeiro = this.limite === 1800;
    while (true) {
      this.fechaDecisoes(off, ball, down, toGo);
      this.tratarLesoes(off, down, toGo, ball);
      if (!rzEntered && ball >= 80) { this.rz[side].att++; rzEntered = true; }
      if (ball >= 100) {
        const beforeTd = this.lines.length;
        out.pts = this.touchdown(off, lastGain);
        if (rzEntered) this.rz[side].td++;
        const td = this.since(beforeTd);
        // o extra point (ou os 2 pontos) vira uma linha própria, com o seu lance no campo
        if (td.texto) {
          const [gol, ...resto] = td.texto.split('  •  '); segTextos.push(gol); segTipo = 'score';
          if (resto.length) { if (this.extra) segLances.push({ ln: segTextos.length, ...this.extra }); segTextos.push(resto.join('  •  ')); }
        }
        flush();
        break;
      }
      // o relógio zerou no meio da campanha
      if (this.clock >= this.limite) { esgotou = true; this.log(primeiro ? 'Fim do 1º tempo.' : 'Tempo esgotado.', 'info'); flush(); break; }
      // últimos segundos: chuta agora o field goal que empata ou vence (ou fecha o 1º tempo), sem esperar a 4ª descida
      let chutaJa = false;
      {
        const sd = side === 'casa' ? this.scoreC - this.scoreF : this.scoreF - this.scoreC, resta = this.limite - this.clock;
        if (down < 4 && (primeiro || (sd <= 0 && sd >= -3)) && resta <= (this.timeouts[side] > 0 ? 16 : 32) && off.k && off.k.lesao === 0 && 100 - ball + 17 <= 58)
          { const c = this.ask(off, 'ultimo', down, toGo, ball); chutaJa = c === 'fg' || (c !== 'mais_uma' && (100 - ball + 17 <= 50 || resta <= 15)); }
      }
      if (plays > 24) { this.log('Drive longo se esgota no relógio.', 'info'); flush(); break; }

      if (down === 4 || chutaJa) {
        const fgDist = 100 - ball + 17;
        const ocs4 = styleOf(off === this.uc ? this.casa.staff : this.fora.staff, 'Coordenador Ofensivo');
        const goLimit = (aggr >= 70 ? 4 : aggr >= 45 ? 2 : 1) + (ocs4 === 'agressivo' ? 1 : ocs4 === 'conservador' ? -1 : 0);
        const situationGo = toGo <= 2 && ball >= 50;
        const call = chutaJa ? 'fg' : this.ask(off, '4th', down, toGo, ball);
        if (chutaJa) { const s5 = Math.min(5, this.limite - this.clock); out.secs += s5; this.clock += s5; }
        if (call === 'fake_punt') {
          drivePlays++;
          if (!segTextos.length) { segStartDown = down; segStartToGo = toGo; segStartBall = ball; }
          const attemptBall = ball; const attemptToGo = toGo;
          const ok = this.rng.chance(clamp(0.62 - toGo * 0.04, 0.22, 0.58));
          const gain = ok ? Math.min(99 - ball, toGo + this.rng.int(0, 9)) : this.rng.int(-3, Math.max(0, toGo - 1));
          segLances.push({ ln: segTextos.length, t: 'run', de: ball, ate: clamp(ball + gain, 1, 99), d: 4, tg: toGo });
          ball = clamp(ball + gain, 1, 99); { const s9 = Math.min(9, Math.max(0, this.limite - this.clock)); out.secs += s9; this.clock += s9; } out.rushY += Math.max(0, gain);
          this.fourth[side].att++; driveFourthAtt++;
          if (ok) {
            this.fourth[side].conv++; driveFourthConv++;
            down = 1; toGo = Math.min(10, 100 - ball); this.fd[side]++; out.firstDowns++;
            const txt = `FAKE PUNT! O ${t.sigla} finge o chute e ganha ${gain} jardas: primeira descida!`;
            this.log(txt, 'big'); segTextos.push(txt); segTipo = 'big'; flush();
            plays++; continue;
          }
          out.downs++;
          this.log(`Fake punt descoberto! ${def.team.sigla} assume a bola na ${linhaDe(ball, off.team, def.team)}.`, 'turn');
          this.emit({ kind: 'turnover', texto: 'Fake punt falha! A bola troca de lado.', naDescida: true, tipo: 'turn', posse: off === this.uc ? 'fora' : 'casa', ball: 100 - ball, down: 1, toGo: 10, clock: this.clock,
            downBefore: 4, toGoBefore: attemptToGo, ballBefore: attemptBall, offenseSide: side, ...pegaLances() });
          break;
        }
        const userGo = call === 'go_run' || call === 'go_pass';
        // Atrás na prorrogação ou nos 2 minutos finais, devolver a bola é perder: só chuta o field goal que empata ou vira.
        const saldo = side === 'casa' ? this.scoreC - this.scoreF : this.scoreF - this.scoreC;
        const noAlcance = !!off.k && off.k.lesao === 0 && fgDist <= 58;
        const ultimaChance = saldo < 0 && this.clock >= 3480;
        // Empatado na prorrogação, qualquer ponto pode decidir: no alcance, chuta.
        const chutaParaVencer = noAlcance && ((saldo === 0 && this.clock >= 3600) || (primeiro && this.limite - this.clock <= 12));
        const autoGo = (call === null || call === 'auto') && (ultimaChance ? !(saldo >= -3 && noAlcance)
          : !chutaParaVencer && (situationGo || (prorrogacao && toGo <= 3 && ball >= 45) || (toGo <= goLimit && (aggr >= 45 || toGo <= 1))));
        if (userGo || autoGo) {
          if (userGo) this.forced = call === 'go_run' ? 'run' : 'short';
          this.fourth[side].att++;
          driveFourthAtt++;
          this.log(`4ª descida e ${toGo}: ${t.sigla} vai para a conversão!`, 'info');
          let beforePlay = this.lines.length;
          drivePlays++;
          const attemptBall = ball; const attemptToGo = toGo;
          if (!segTextos.length) { segStartDown = down; segStartToGo = toGo; segStartBall = ball; }
          const r = this.scrimmage(off, def, ball, down, toGo);
          this.anota(side, down, r); desenha(r, attemptBall, 4, attemptToGo);
          this.forced = null;
          r.secs = Math.round(r.secs * 1.1 * ritmo);
          if (this.limite - this.clock <= 120 && (off === this.uc ? this.scoreC < this.scoreF : this.scoreF < this.scoreC)) r.secs = Math.min(r.secs, 12);   // sem huddle
          r.secs = Math.min(r.secs, Math.max(0, this.limite - this.clock));
          ball = clamp(r.ball, 1, 100); out.secs += r.secs; this.clock += r.secs; out.passY += r.passY; out.rushY += r.rushY;
          if (r.safety) {
            out.pts = 2; out.safety = true;
            const playText = this.since(beforePlay).texto;
            if (playText) segTextos.push(playText);
            segTipo = 'score'; flush(); break;
          }
          if (r.turnover) {
            const onde = r.volta ?? ball; out.tos++; out.nextStart = clamp(100 - onde, 1, 99);
            this.log(r.tdDef ? 'Conversão falha!' : `Conversão falha! ${def.team.sigla} assume a bola na ${linhaDe(onde, off.team, def.team)}.`, 'turn');
            this.emit({ kind: 'turnover', texto: this.since(beforePlay).texto, tipo: 'turn', posse: off === this.uc ? 'fora' : 'casa', ball: clamp(100 - onde, 1, 99), down: 1, toGo: 10, clock: this.clock,
              downBefore: 4, toGoBefore: attemptToGo, ballBefore: attemptBall, offenseSide: side, runYds: r.rushY, passYds: r.passY, ...pegaLances() });
            marcaDefesa(r);
            break;
          }
          toGo -= r.yds; if (r.faltaTeam === 'def') toGo = Math.min(toGo, 0);
          if (!r.faltaTeam && ball < 100 && toGo <= 1 && toGo >= -1) {
            const curta = toGo === 1;
            if (this.revisao(off, def, curta ? 'curta' : 'converteu', curta ? 4 : 1, curta ? 1 : 10, ball, () => { const x = this.since(beforePlay).texto; if (x) segTextos.push(x); flush(); beforePlay = this.lines.length; })) {
              const d = curta ? 1 : toGo - 1; { const m = this.corrigeJardas(off, r, d); out.passY += m.passe; out.rushY += m.corrida; } toGo -= d; ball = clamp(ball + d, 1, 99);
            }
          }
          if (toGo <= 0) {
            this.fourth[side].conv++;
            driveFourthConv++;
            down = 1; toGo = ball < 100 ? Math.min(10, 100 - ball) : 10; lastGain = r.gain ?? lastGain;
            this.fd[side]++;
            out.firstDowns++;
            this.log(`CONVERTIDO! Primeira descida do ${t.sigla}.`, 'big');
            segTextos.push(this.since(beforePlay).texto); segTipo = 'big';
            segRun += r.rushY; segPass += r.passY;
            flush();
          } else {
            out.downs++;
            this.log(`Conversão falha! ${def.team.sigla} assume a bola na ${linhaDe(ball, off.team, def.team)}.`, 'turn');
            this.emit({ kind: 'turnover', naDescida: true, texto: this.since(beforePlay).texto, tipo: 'turn', posse: off === this.uc ? 'fora' : 'casa', ball: 100 - ball, down: 1, toGo: 10, clock: this.clock,
              downBefore: 4, toGoBefore: attemptToGo, ballBefore: attemptBall, offenseSide: side, ...pegaLances() });
            break;
          }
          plays++; continue;
        }
        if ((call === 'fg' || (call !== 'punt' && (fgDist <= 55 || ((ultimaChance || chutaParaVencer) && noAlcance)))) && off.k && off.k.lesao === 0) {
          drivePlays++;
          const beforeFg = this.lines.length;
          fieldGoalAttempted = true; const linhaFg = segTextos.length;
          if (this.fieldGoal(off, fgDist)) { out.pts = 3; out.nextStart = 25; }
          else out.nextStart = clamp(100 - ball, 1, 99);
          segLances.push({ ln: linhaFg, t: 'fg', de: ball, ate: 100, d: down, tg: toGo, ok: out.pts === 3, q: off.k.id });
          const fg = this.since(beforeFg);
          if (fg.texto) { segTextos.push(fg.texto); segTipo = 'score'; }
          flush();
          break;
        }
        if (off.p && off.p.lesao === 0) {
          drivePlays++;
          const beforeP = this.lines.length;
          out.nextStart = this.punt(off, def, ball);
          segLances.push({ ln: segTextos.length, t: 'punt', de: ball, ate: 100 - out.nextStart, d: 4, tg: toGo, q: off.p.id });
          const pu = this.since(beforeP);
          if (pu.texto) segTextos.push(pu.texto);
          flush();
          break;
        }
        out.downs++;
        this.log(`Sem kicker nem punter! ${def.team.sigla} recupera a posse.`, 'turn');
        flush();
        break;
      }

      const before = this.lines.length;
      drivePlays++;
      const wasThird = down === 3;
      const snapDown = down; const snapToGo = toGo; const snapBall = ball;
      if (!segTextos.length) { segStartDown = snapDown; segStartToGo = snapToGo; segStartBall = snapBall; }
      if (wasThird) { this.third[side].att++; driveThirdAtt++; }
      const diff = (side === 'casa' ? this.scoreC - this.scoreF : this.scoreF - this.scoreC);
      if (this.completo) {
        const user = this.opts!.control!.teamId;
        if (off.team.id === user) { const c = this.ask(off, 'play', down, toGo, ball); if (c && isOffPlay(c)) this.chamada = { off: c, m: 0 }; }
        else if (def.team.id === user) { const c = this.ask(off, 'def', down, toGo, ball, def); if (c && isDefPlay(c)) this.chamada = { def: c, m: 0 }; }
      } else if ((this.clock >= 3480 && this.clock < 3600 && Math.abs(diff) <= 8) || (primeiro && this.clock >= 1765 && ball >= 35)) {
        const call = this.ask(off, 'two_min', down, toGo, ball);
        if (call && call !== 'auto') this.forced = call;
      }
      const r = this.scrimmage(off, def, ball, down, toGo);
      if (this.chamada?.off && this.chamada.def) {
        const user = this.opts!.control!.teamId;
        this.playbookLog.push({ lado: off.team.id === user ? 'atq' : 'def', off: this.chamada.off, def: this.chamada.def, yds: r.yds, td: !!r.td, to: !!r.turnover,
          ...(off.team.id === user && this.opts!.control!.ensaiadas?.includes(this.chamada.off) ? { ensaiada: true } : {}) });
      }
      this.anota(side, down, r); desenha(r, snapBall, snapDown, snapToGo);
      this.forced = null; this.chamada = null;
      const correu = r.secs >= 25;   // passe incompleto ou saída de campo param o relógio
      r.secs = Math.round(r.secs * 1.1 * ritmo);
      // 2 minutos finais: a jogada leva uns 8 segundos e o resto é relógio correndo, que um timeout salva
      const noFim = this.limite - this.clock <= 120;
      let correndo = 0;
      if (noFim) {
        const jogada = Math.min(r.secs, 8);
        correndo = correu ? Math.round((r.secs - jogada) * (primeiro ? (ball >= 35 ? 0.55 : 1) : diff < 0 ? 0.55 : diff === 0 && ball >= 30 ? 0.75 : 1)) : 0;
        r.secs = jogada;
      }
      r.secs = Math.min(r.secs, Math.max(0, this.limite - this.clock));
      ball = clamp(r.ball, 1, 100);
      out.secs += r.secs; this.clock += r.secs; out.passY += r.passY; out.rushY += r.rushY;
      const desc = this.since(before);
      let mostrado = false;
      if (r.turnover && r.desfaz && this.revisao(off, def, r.desfaz.lance, 1, 10, clamp(100 - (r.volta ?? ball), 1, 99), () => { if (desc.texto) segTextos.push(desc.texto); segTipo = 'turn'; flush(); mostrado = true; })) {
        r.yds = r.desfaz.f(); r.turnover = false;   // as jardas da corrida já estavam contadas
        ball = clamp(snapBall + r.yds, 1, 99); r.yds = ball - snapBall;
        this.ultimoLance!.jogada = r.gain ? { t: 'run', jd: r.rushY } : { t: 'inc', jd: 0 };
        this.adjustMomentum(side, 20, 'turnover');
        const u = this.playbookLog[this.playbookLog.length - 1]; if (this.completo && u) { u.to = false; u.yds = r.yds; }
      }
      if (r.gain) lastGain = r.gain;

      if (r.safety) {
        out.pts = 2;
        out.safety = true;
        out.nextStart = 35;
        segTextos.push(desc.texto || `SAFETY! Dois pontos para o ${def.team.sigla}.`);
        segTipo = 'score';
        flush();
        break;
      }

      if (r.turnover) {
        const onde = r.volta ?? ball; out.tos++;   // a posse começa onde o retorno da interceptação acabou
        out.nextStart = clamp(100 - onde, 1, 99);
        segTextos.push(mostrado ? `Posse confirmada para o ${def.team.sigla}.` : desc.texto || 'Turnover!');
            segRun += r.rushY; segPass += r.passY;
        this.emit({ kind: 'turnover', texto: segTextos.join('\n'), tipo: 'turn', posse: off === this.uc ? 'fora' : 'casa', ball: clamp(100 - onde, 1, 99), down: 1, toGo: 10, clock: this.clock,
          downBefore: segStartDown, toGoBefore: segStartToGo, ballBefore: segStartBall, offenseSide: side, runYds: segRun, passYds: segPass, penalties: segPen, ...pegaLances() });
        segTextos = []; segRun = 0; segPass = 0; segPen = 0;
        marcaDefesa(r);
        break;
      }
      if (r.fgMade) { out.pts = 3; out.nextStart = 25; flush(); break; }

      if (desc.texto && !mostrado) segTextos.push(desc.texto);
      if (desc.tipo === 'big' || desc.tipo === 'turn' || desc.tipo === 'pen' || desc.tipo === 'inj' || desc.tipo === 'score') segTipo = desc.tipo;
      segRun += r.rushY;
      segPass += r.passY;
      if (r.faltaTeam) segPen++;

      if (!r.faltaTeam && r.yds > 0) {
        const tipo = ball >= 100 ? 'td' : ball === 99 && r.gain ? 'linha' : down === 3 && toGo - r.yds === 1 ? 'curta' : down === 3 && toGo - r.yds <= 0 && toGo - r.yds >= -1 ? 'converteu' : null;
        if (tipo && (tipo !== 'td' || snapBall >= 80) && this.revisao(off, def, tipo, tipo === 'converteu' ? 1 : down + (tipo === 'td' ? 0 : 1), tipo === 'converteu' ? 10 : Math.max(1, toGo - r.yds), ball, flush)) {
          const d = tipo === 'curta' || tipo === 'linha' ? 1 : tipo === 'td' ? -1 : toGo - r.yds - 1;
          r.yds += d; ball = clamp(ball + d, 1, 100); r.td = ball >= 100; { const m = this.corrigeJardas(off, r, d); out.passY += m.passe; out.rushY += m.corrida; }
        }
      }
      toGo -= r.yds; if (r.faltaTeam === 'def') toGo = Math.min(toGo, 0);
      let firstDown = false;
      if (toGo <= 0 && ball < 100) {
        down = 1; toGo = Math.min(10, 100 - ball); firstDown = true;
        this.fd[side]++;
        out.firstDowns++;
        if (wasThird) this.adjustMomentum(side, 5, 'third_down_conversion');
        if (this.rng.chance(0.4)) this.log(`Primeira descida: ${t.sigla} mantém o drive vivo.`, 'ok');
      } else if (ball < 100) down++;
      if (firstDown) {
        if (!wasThird) this.adjustMomentum(side, 3, 'first_down');
      } else if (r.yds >= 15) this.adjustMomentum(side, 4, 'explosive_play');
      else if (r.yds >= 5) this.adjustMomentum(side, 2, 'positive_play');
      else if (r.yds > 0) this.adjustMomentum(side, 1, 'positive_play');
      else this.adjustMomentum(side, r.yds < 0 ? -3 : -2, 'play_stopped');
      plays++;
      if (wasThird && (firstDown || r.td)) { this.third[side].conv++; driveThirdConv++; }

      const relevante =
        firstDown || r.yds >= 8 || r.yds <= -3 ||
        r.faltaTeam !== undefined ||
        (r.gain !== null && r.gain.yds >= 12) ||
        ball >= 75 || down === 3 || down === 4 ||
        desc.tipo === 'big' || desc.tipo === 'inj';
      // no controle completo cada snap vira um lance na tela
      if (relevante || this.completo || noFim) flush();
      if (correndo > 0 && ball < 100 && this.clock < this.limite) {
        if (!this.pedeTempo(off, def, down, toGo, ball, diff)) {
          const c = Math.min(correndo, this.limite - this.clock);
          out.secs += c; this.clock += c;
        }
      }
    }

    flush();
    out.net = ball - start;
    if (ball >= 100) out.net = 100 - start;
    if (out.pts && !out.safety) { out.kickoff = true; out.nextStart = 25; }
    else if (out.safety) { out.kickoff = true; out.nextStart = 35; }
    else if ((out.tos || out.downs) && out.nextStart === undefined) out.nextStart = clamp(100 - ball, 1, 99);
    else if (out.nextStart === undefined) out.nextStart = 25;
    if (out.firstDowns === 0 && out.pts === 0 && out.tos + out.downs === 0) this.adjustMomentum(side, -8, 'three_and_out');
    const driveResult: NonNullable<LiveEvent['driveData']>['result'] = out.defTD ? 'Turnover' : out.safety ? 'Safety'
      : out.pts >= 6 ? 'TD' : out.pts === 3 ? 'FG' : esgotou ? 'Fim do tempo' : fieldGoalAttempted ? 'FG perdido' : out.tos > 0 ? 'Turnover' : out.downs > 0 ? 'Parou na 4ª' : 'Punt';
    this.emit({
      kind: 'drive_end', texto: `${t.sigla}: campanha encerrada — ${driveResult}.`, posse: side,
      ball: out.nextStart, clock: this.clock,
      driveData: {
        startYard: start, endYard: ball, plays: drivePlays, firstDowns: out.firstDowns,
        runYards: out.rushY, passYards: out.passY, points: out.defTD ? 0 : out.pts, turnovers: out.tos,
        seconds: out.secs, result: driveResult,
        thirdDownAtt: driveThirdAtt, thirdDownConv: driveThirdConv,
        fourthDownAtt: driveFourthAtt, fourthDownConv: driveFourthConv,
        redZoneAtt: rzEntered ? 1 : 0, redZoneTd: rzEntered && driveResult === 'TD' ? 1 : 0,
      },
    });
    return out;
  }

  private scrimmage(off: Unit, def: Unit, ball: number, down: number, toGo: number): ScrimRes {
    const t = off.team;
    const res: ScrimRes = {
      yds: 0, ball, secs: 29 + this.rng.int(0, 4), turnover: false, td: false,
      fgMade: false, passY: 0, rushY: 0, gain: null,
    };
    const nerv = this.nervousness(off);

    if (nerv > 0.32 && this.rng.chance(nerv * 0.03)) {
      res.yds = -5;
      res.ball = clamp(ball + res.yds, 1, 105);
      const tipo = this.rng.chance(0.6) ? 'False start' : 'Delay of game';
      this.log(`🚩 ${tipo} do ${t.sigla} — a pressão da torcida pesa! −5 jardas.`, 'pen');
      this.nervesEvent(`${tipo} do ${t.sigla}: a torcida adversária desestabiliza o ataque!`);
      this.penalize(off === this.uc ? 'casa' : 'fora', 5);
      res.faltaTeam = 'off';
      return res;
    }

    let runProb = t.tactics.corrida / 100 + 0.05;
    const ocs = styleOf(off === this.uc ? this.casa.staff : this.fora.staff, 'Coordenador Ofensivo');
    if (ocs === 'agressivo') runProb -= 0.06;
    if (ocs === 'conservador') runProb += 0.07;
    const script = this.gameScript(off);
    if (script === 'conservative') runProb += 0.18;
    if (script === 'aggressive') runProb -= 0.18;
    if (script === 'clutch') runProb -= 0.04;
    if (t.tactics.playbook === 'run_heavy') runProb += 0.16;
    if (t.tactics.playbook === 'pass_heavy') runProb -= 0.16;
    if (t.tactics.playbook === 'west_coast') runProb -= 0.06;
    if (toGo <= 2) runProb += 0.18;
    if (toGo >= 9) runProb -= 0.09;
    if (ball >= 75) runProb += (ball >= 90 ? -0.02 : 0.04) - clamp(((off.qb?.attrs.passe ?? 75) - 78) * 0.007, -0.08, 0.14);   // perto do gol, QB bom lança mais
    if (!off.qb) runProb = 0.8;
    const myScore = off === this.uc ? this.scoreC : this.scoreF;
    const opScore = off === this.uc ? this.scoreF : this.scoreC;
    if (myScore > opScore && toGo <= 6) runProb += 0.1;
    const sorteioRun = this.rng.chance(clamp(runProb, 0.08, 0.92));
    let chooseRun = this.forced === 'run' ? true : this.forced === 'short' || this.forced === 'deep' ? false : sorteioRun;
    if (this.chamada) {
      const sit = { down, toGo, ball, clock: this.clock, diff: myScore - opScore };
      if (this.chamada.off) {
        const dc = styleOf(def === this.uc ? this.casa.staff : this.fora.staff, 'Coordenador Defensivo');
        this.chamada.def = iaDefesa(this.rng, sit, dc, this.recentesUser);
        this.recentesUser = [...this.recentesUser, this.chamada.off].slice(-8);
      } else this.chamada.off = iaAtaque(this.rng, sorteioRun, sit);
      const op = offPlay(this.chamada.off!)!; const dp = defPlay(this.chamada.def!)!;
      chooseRun = op.tipo === 'run';
      this.forced = op.tipo === 'run' ? 'run' : op.passe === 'short' ? 'short' : op.passe === 'deep' ? 'deep' : null;
      const ensaiada = off.team.id === this.opts?.control?.teamId && !!this.opts.control.ensaiadas?.includes(op.id);
      const m = confronto(op.id, dp.id) + (ensaiada ? 0.12 : 0);
      this.chamada.m = m;
      if (ensaiada) this.log(`⭐ Jogada ensaiada na semana: ${op.nome}.`, 'info');
      this.log(`📋 ${t.sigla}: ${op.formacao} · ${op.nome}  ×  ${def.team.sigla}: ${dp.formacao} · ${dp.nome}${m >= 0.4 ? ' — o ataque pegou a defesa no contrapé!' : m <= -0.4 ? ' — a defesa leu a jogada.' : ''}`, 'info');
    }
    const dn = `${ORD[down - 1]} descida, ${toGo > 0 && ball + toGo < 100 ? `${toGo} ${toGo === 1 ? 'jarda' : 'jardas'}` : 'goal'}`;
    const spot = linhaDe(ball, t, def.team);

    if (chooseRun) this.playRun(off, def, dn, spot, res, nerv);
    else this.playPass(off, def, dn, spot, res, nerv);

    res.ball = clamp(ball + res.yds, 1, 105);
    if (res.ball >= 100) { res.td = true; res.ball = 100; }

    if (!res.turnover && !res.td && this.rng.chance(0.025)) {
      const offSide = off === this.uc ? 'casa' : 'fora';
      const defSide = off === this.uc ? 'fora' : 'casa';
      if (this.rng.chance(0.5)) {
        res.yds = Math.max(-15, res.yds - 10);
        res.ball = clamp(ball + res.yds, 1, 105);
        this.log(`🚩 Bandeira: holding da OL do ${t.sigla}. −10 jardas.`, 'pen');
        this.penalize(offSide, 10);
        res.faltaTeam = 'off';
      } else {
        // falta não marca touchdown: no máximo a bola vai para a linha de 1
        const cheia = ball + res.yds + 15 <= 99; res.yds = Math.min(res.yds + 15, 99 - ball);
        res.ball = clamp(ball + res.yds, 1, 105);
        this.log(`🚩 Interferência de passe da defesa do ${def.team.sigla}. ${cheia ? '+15 jardas' : 'Bola na linha de 1'} e 1ª descida automática.`, 'pen');
        this.penalize(defSide, 15);
        res.faltaTeam = 'def';
      }
    }
    if (!res.turnover && !res.td && ball + res.yds <= 0) {
      res.safety = true;
      res.ball = 1;
      const defender = res.safetyPlayer ?? this.rng.pick([...def.dl, ...def.lb, ...def.s, ...def.cb]);
      res.safetyPlayer = defender ?? undefined;
      if (defender) {
        this.addStat(defender.id, 'safeties', 1);
        const line = this.line(defender);
        line.safeties = (line.safeties ?? 0) + 1;
      }
      this.log(`SAFETY! O ataque do ${t.sigla} é derrubado na própria end zone. Dois pontos para o ${def.team.sigla}.`, 'score');
    }
    return res;
  }

  /** O replay mudou o ponto da bola: as jardas do lance mudam junto, no box e nas estatísticas. */
  private corrigeJardas(off: Unit, r: ScrimRes, d: number) {
    const g = r.gain; if (!g || r.faltaTeam) return { passe: 0, corrida: 0 };
    const l = this.line(g.p); g.yds += d;
    const u = this.ultimoLance; if (u?.jogada) u.jogada.jd += d; else if (u) u.fim = u.ate + d;
    if (g.tipo === 'run') { l.ry = (l.ry ?? 0) + d; this.addStat(g.p.id, 'ry', d); r.rushY += d; return { passe: 0, corrida: d }; }
    l.recYds = (l.recYds ?? 0) + d; this.addStat(g.p.id, 'recYds', d); r.passY += d;
    if (off.qb) { const q = this.line(off.qb); q.py = (q.py ?? 0) + d; this.addStat(off.qb.id, 'py', d); }
    return { passe: d, corrida: 0 };
  }

  private ultimoLance: LanceCampo | null = null;
  private anota(lado: 'casa' | 'fora', down: number, r: ScrimRes) {
    if (!r.tipo || r.faltaTeam) return;
    this.lances[lado].push({ down, tipo: r.tipo, yds: r.turnover ? r.rushY : r.yds, ...(r.gain ? { quem: r.gain.p.nome } : {}), ...(this.chamada?.off ? { jogada: this.chamada.off } : {}) });
  }

  /** Divide as corridas: o titular leva mais quanto melhor for (e quanto melhor que o reserva); sem um titular claro, a bola é repartida. Ele descansa depois de umas 20 no jogo. */
  private escolheRB(rbs: Player[], gol: boolean, wr?: Player): Player | undefined {
    const [a, b, c] = rbs;
    if (!a) return a;
    const corridas = this.line(a).rAtt ?? 0;
    // sem reserva, depois de 20 corridas a bola passa às vezes para um recebedor, em jogada de fora
    if (!b) return wr && this.rng.chance(clamp((corridas - 19) * 0.09, 0, 0.6)) ? wr : a;
    const parte = clamp(0.515 + (a.ovr - b.ovr) * 0.008 + (a.ovr - 80) * 0.007, 0.4, 0.78) + (gol ? 0.05 : 0) - Math.max(0, corridas - 19) * 0.09;
    return this.rng.chance(Math.max(0.15, parte)) ? a : c && this.rng.chance(0.2) ? c : b;
  }

  private contaTdDef(p: Player, v: number) { this.addStat(p.id, 'defTD', v); const l = this.line(p); l.defTD = (l.defTD ?? 0) + v; }

  /** Retorno de interceptação ou fumble: marca onde a posse muda e devolve o fim da narração. Chegar à outra end zone é touchdown da defesa. */
  private retorno(res: ScrimRes, pego: number, base: number, p: Player | undefined, lance: TdDefesa['lance'], off: Unit, def: Unit): string {
    res.pego = pego;
    if (pego >= 100) { res.volta = 80; return `na end zone! Touchback: bola do ${def.team.sigla} na linha de 20.`; }
    const jd = Math.min(pego, base ? base + this.rng.int(0, 3) : 0), onde = `na ${linhaDe(pego, off.team, def.team)}`;
    if (p && jd >= pego) { res.volta = 0; res.tdDef = { p, lance, yds: pego }; this.contaTdDef(p, 1); return `${onde} e ninguém mais alcança!`; }
    res.volta = Math.max(1, pego - jd);
    return `${onde}! ${jd > 2 ? `Retorno de ${jd} jardas, bola` : 'Bola'} do ${def.team.sigla}${jd > 2 ? ` na ${linhaDe(res.volta, off.team, def.team)}` : ''}.`;
  }

  private playRun(off: Unit, def: Unit, dn: string, spot: string, res: ScrimRes, nerv: number) {
    res.tipo = 'run';
    const t = off.team;
    const fresh = off.rbs.filter(p => p.lesao === 0);
    const sneak = this.chamada?.off === 'qb_sneak' && !!off.qb;
    // perto do gol o ataque divide a bola: o QB guarda parte das corridas (mais se for rápido) e o segundo RB entra mais
    const gol = res.ball >= 90, qbCorre = !this.chamada && off.qb?.lesao === 0 && this.rng.chance(clamp((gol ? 0.13 : 0.06) + (off.qb.attrs.velocidade - 65) * 0.004, 0.02, 0.32));
    const rb0 = this.escolheRB(fresh, gol, off.wrs.find(p => p.lesao === 0)) ?? off.qb;
    const rb = sneak || qbCorre ? off.qb : rb0;
    if (!rb) { res.yds = 0; res.secs = 25; return; }
    this.snap(rb); this.snap(off.qb); res.q = rb.id;
    const qn = clamp((off.runOff - def.runDef) / 35 + (this.chamada?.m ?? 0) * 0.45, -1, 1);
    // média da NFL: 4,3 jardas por corrida, 1 em 8 perde jardas, 1 em 9 passa de 10
    const weights = [6.5 - qn * 4, 19 - qn * 4, 28, 21 + qn * 4, 12.5 + qn * 4, 7 + qn * 3, 4 + qn * 2, 1.8 + qn];
    if (this.chamada?.off === 'hb_toss') { weights[0] += 4; weights[6] += 3; weights[7] += 2; }
    if (this.chamada?.off === 'hb_dive') { weights[0] -= 4; weights[7] *= 0.5; }
    const gains = [-3, 0, 3, 5, 8, 11, 16, 25];
    let yds = this.rng.weighted(gains, weights.map(w => Math.max(0.5, w)));
    yds = Math.round((yds + this.rng.int(-1, 1)) * this.clutchMultiplier(rb) * this.momentumMultiplier(off));
    // QB sneak: o QB mergulha atrás do center; quase sempre 0 a 3 jardas
    if (sneak) yds = this.rng.weighted([0, 1, 2, 3, 5], [Math.max(4, 16 - qn * 10), 34, 28 + qn * 6, 14, 5]);
    yds = Math.min(yds, 100 - res.ball);   // o ganho acaba na linha do gol

    const tackler = this.defensor(def, TACKLE_CORRIDA, 40);
    res.safetyPlayer = tackler ?? undefined;
    const fumP = clamp(0.009 + (qn < 0 ? 0.006 : 0) + nerv * 0.004, 0.004, 0.035) * this.injFactor;
    if (this.rng.chance(fumP)) {
      const rec = this.rng.pick([...def.lb, ...def.dl, ...def.s]); res.df = rec?.id;
      // como na NFL, a corrida vale até onde a bola caiu, e a posse sai de onde o retorno acabou
      const g = clamp(yds, 1 - res.ball, 99 - res.ball), fl = this.line(rb); res.rushY = g;
      this.addStat(rb.id, 'ry', g); this.addStat(rb.id, 'car', 1); fl.rAtt = (fl.rAtt ?? 0) + 1; fl.ry = (fl.ry ?? 0) + g; fl.longRush = Math.max(fl.longRush ?? 0, g);
      const txt = this.retorno(res, res.ball + g, this.rng.weighted([0, 4, 12, 30, 110], [70, 14, 8, 3, 5]), rec, 'fumble', off, def);
      this.log(`${dn}, ${spot} — ${shortName(rb.nome)} ${g > 0 ? `ganha ${g} ${g === 1 ? 'jarda' : 'jardas'} e ` : ''}sofre FUMBLE! ${rec ? shortName(rec.nome) : def.team.sigla} recupera ${txt}`, 'turn');
      if (nerv > 0.25) this.nervesEvent(`Sob pressão da torcida, ${shortName(rb.nome)} solta a bola — FUMBLE!`);
      res.turnover = true; res.yds = 0; res.secs = 33;
      this.adjustMomentum(def === this.uc ? 'casa' : 'fora', 20, 'turnover');
      if (tackler) {
        const tl = this.line(tackler); tl.ff = (tl.ff ?? 0) + 1;
        this.addStat(tackler.id, 'ff', 1);
      }
      if (rec) {
        this.addStat(rec.id, 'fumbleRec', 1);
        const recoveryLine = this.line(rec);
        recoveryLine.fumbleRec = (recoveryLine.fumbleRec ?? 0) + 1;
      }
      if (tackler) {
        const tackleLine = this.line(tackler);
        tackleLine.tackles = (tackleLine.tackles ?? 0) + 1;
        this.addStat(tackler.id, 'tackles', 1);
      }
      res.desfaz = { lance: 'fumble', f: () => {
        if (tackler) { const l = this.line(tackler); l.ff = (l.ff ?? 1) - 1; this.addStat(tackler.id, 'ff', -1); }
        if (rec) { const l = this.line(rec); l.fumbleRec = (l.fumbleRec ?? 1) - 1; this.addStat(rec.id, 'fumbleRec', -1); }
        if (res.tdDef) this.contaTdDef(res.tdDef.p, -1);
        res.gain = { p: rb, tipo: 'run', yds: Math.max(1, g) };
        return g;
      } };
      this.maybeInjury(off, def);
      return;
    }

    const solta = yds < 100 - res.ball && this.credita(def, tackler, TACKLE_CORRIDA, 0.0034) ? ' A bola escapa, mas o ataque recupera.' : '';
    if (yds >= 12) this.log(`${dn}, ${spot} — ${shortName(rb.nome)} rompe o tackle de ${tackler ? shortName(tackler.nome) : 'um defensor'} e DISPARA ${yds} jardas!${solta}`, 'big');
    else if (yds <= 0) this.log(`${dn}, ${spot} — ${shortName(rb.nome)} é parado no backfield (${yds} jd). A defesa do ${def.team.sigla} segura.${solta}`, 'ok');
    else this.log(`${dn}, ${spot} — ${shortName(rb.nome)} corre pelo meio e ganha ${yds} ${yds === 1 ? 'jarda' : 'jardas'}.${solta}`, 'ok');
    this.addStat(rb.id, 'ry', yds);   // perda de jardas também conta, como na NFL
    this.addStat(rb.id, 'car', 1);
    const rl = this.line(rb);
    rl.rAtt = (rl.rAtt ?? 0) + 1;
    rl.ry = (rl.ry ?? 0) + yds;
    rl.longRush = Math.max(rl.longRush ?? 0, yds);
    if (yds >= 25) this.considerBest(yds, `Corrida de ${yds} jardas de ${shortName(rb.nome)}`, off.team.id, false);
    res.rushY += yds;
    res.yds = yds;
    res.gain = { p: rb, tipo: 'run', yds: Math.max(1, yds) };
    res.secs = this.rng.chance(0.2) ? 18 : 29 + this.rng.int(0, 4);
    this.maybeInjury(off, def, 0.006);
  }

  /** Sorteia o defensor da jogada: a posição pesa, e o craque aparece mais do que o companheiro mediano. */
  private defensor(def: Unit, peso: Peso, escala: number): Player | undefined {
    const l: Player[] = [], w: number[] = [];
    for (const k of ['dl', 'lb', 'cb', 's'] as const) for (const banco of [false, true]) { let internos = 0; const mike = !banco && k === 'lb' && peso.mike ? def.lb.filter(x => !ehPressao(x)).sort((a, b) => b.ovr - a.ovr)[0] : null; for (const p of banco ? def.banco[k] : def[k]) { if (banco && (p.lesao > 0 || def[k].includes(p))) continue; const terceiro = !banco && k === 'lb' && !ehPressao(p) && ++internos > 2 ? 0.5 : 1; const v = (!banco && peso === SACK && (ehPressao(p) || k === 'dl') ? 0.96 * (1 + Math.max(0, p.ovr - 92) * 0.12) : 1) * terceiro * (p === mike ? peso.mike! : peso[k === 'lb' && ehPressao(p) ? 'ed' : k]) * (banco ? ROTACAO[k] : 1); if (v) { l.push(p); w.push(v * Math.exp((p.ovr - 75) / escala)); } } }
    return l.length ? this.rng.weighted(l, w) : undefined;
  }

  /** Tackle na estatística, com ajuda de um companheiro em parte dos lances. Devolve se a bola escapou e o ataque recuperou. */
  private credita(def: Unit, t: Player | undefined, peso: Peso, soltaP: number): boolean {
    if (!t) return false;
    const um = (p: Player, k: 'tackles' | 'ff') => { this.addStat(p.id, k, 1); const l = this.line(p); l[k] = (l[k] ?? 0) + 1; };
    um(t, 'tackles');
    if (this.rng.chance(0.24)) { const a = this.defensor(def, peso, 60); if (a && a !== t) um(a, 'tackles'); }
    if (!this.rng.chance(soltaP)) return false;
    um(t, 'ff'); return true;
  }

  private playPass(off: Unit, def: Unit, dn: string, spot: string, res: ScrimRes, nerv: number) {
    const qb = off.qb;
    if (!qb) { this.playRun(off, def, dn, spot, res, nerv); return; }
    res.tipo = 'pass'; res.qb = qb.id;
    this.snap(qb);
    const cm = this.chamada?.m ?? 0;
    const qn = clamp((off.passOff - def.coverage) / 35 + cm * 0.25, -1, 1);
    const pressure = clamp((def.passRush - off.passProt) / 10, -2, 2.7);
    const script = this.gameScript(off);
    const clutch = this.clutchMultiplier(qb);
    const comebackBoost = script === 'aggressive' ? 0.06 : 0;
    // passe curto: mais certo e ganho menor; bomba: arrisca mais por jardas grandes
    const callAdj = this.forced === 'short' ? 0.09 : this.forced === 'deep' ? -0.17 : 0;
    const complP = clamp(0.663 + qn * 0.08 - pressure * 0.04 + this.clima.pass * 0.004 - nerv * 0.06 + (clutch - 1) * 0.15 + comebackBoost + callAdj + cm * 0.09 - (res.ball >= 85 ? 0.02 : 0), 0.3, 0.85);   // campo curto: menos espaço, mais field goals
    let sackP = clamp(0.082 + pressure * 0.025 - qn * 0.008 - qb.attrs.velocidade * 0.0003, 0.02, 0.15);
    if (this.chamada) {
      if (this.chamada.def === 'blitz') sackP += this.chamada.off === 'pa_boot' ? 0.08 : 0.05;
      if (this.chamada.def === 'prevent') sackP = Math.max(0.01, sackP - 0.03);
      if (this.chamada.off === 'hb_screen') sackP *= 0.3;
    }
    const intP = clamp(0.0216 + pressure * 0.002 - qn * 0.004 + nerv * 0.007
      + (script === 'aggressive' ? 0.003 : script === 'conservative' ? -0.006 : 0)
      + (this.forced === 'deep' ? 0.02 : this.forced === 'short' ? -0.005 : 0) - cm * 0.006, 0.004, 0.14);
    const rusher = this.defensor(def, SACK, 18.5);

    if (this.rng.chance(sackP)) {
      const loss = -(5 + this.rng.int(0, 5));
      const solta = !!rusher && this.rng.chance(0.085) ? ' A bola escapa, mas o ataque recupera.' : '';
      this.log(`${dn}, ${spot} — ${rusher ? shortName(rusher.nome) : 'a defesa'} derruba ${shortName(qb.nome)} atrás da linha! SACK de ${-loss} jardas.${solta}`, 'turn');
      if (rusher) {
        this.addStat(rusher.id, 'sacks', 1);
        this.addStat(rusher.id, 'tackles', 1);
        const rl = this.line(rusher);
        rl.sacks = (rl.sacks ?? 0) + 1;
        rl.tackles = (rl.tackles ?? 0) + 1;
        rl.sackYds = (rl.sackYds ?? 0) + (-loss);
        if (solta) { this.addStat(rusher.id, 'ff', 1); rl.ff = (rl.ff ?? 0) + 1; }
        res.safetyPlayer = rusher;
      }
      res.yds = loss; res.passY += loss; res.secs = 33; res.df = rusher?.id;
      this.adjustMomentum(def === this.uc ? 'casa' : 'fora', 10, 'sack');
      this.maybeInjury(off, def, 0.02, true);
      return;
    }
    // Sack não conta como tentativa de passe (como na NFL).
    this.line(qb).att = (this.line(qb).att ?? 0) + 1;
    this.addStat(qb.id, 'att', 1);
    if (this.rng.chance(intP)) {
      // como na NFL, cerca de 1 em cada 6 fica com um linebacker
      const db = this.defensor(def, INTERCEPTA, 19); res.df = db?.id;
      const fundo = this.forced === 'deep' ? this.rng.int(14, 36) : this.forced === 'short' ? this.rng.int(2, 11) : this.rng.weighted([4, 9, 15, 22, 34], [22, 28, 24, 16, 10]) + this.rng.int(-2, 3);
      const ondePegou = this.retorno(res, Math.min(108, res.ball + fundo), this.rng.weighted([0, 5, 13, 24, 40, 110], [34, 22, 24, 14, 6, 7]), db, 'interceptação', off, def);
      this.log(`${dn}, ${spot} — ${shortName(qb.nome)} força o passe e ${db ? shortName(db.nome) : 'o defensor'} INTERCEPTA ${ondePegou}`, 'turn');
      if (nerv > 0.25) {
        const inexperiente = qb.jogosCarreira < 10;
        this.nervesEvent(`QB ${inexperiente ? 'inexperiente' : 'sob pressão'} ${shortName(qb.nome)} sente a torcida e lança interceptação!`);
      }
      this.addStat(qb.id, 'int', 1);
      this.line(qb).int = (this.line(qb).int ?? 0) + 1;
      if (db) {
        this.addStat(db.id, 'tackles', 1);
        this.addStat(db.id, 'intDef', 1);
        const dl = this.line(db);
        dl.intDef = (dl.intDef ?? 0) + 1;
        dl.tackles = (dl.tackles ?? 0) + 1;
      }
      res.turnover = true; res.yds = 0; res.secs = 33;
      res.desfaz = { lance: 'int', f: () => {
        if (res.tdDef) this.contaTdDef(res.tdDef.p, -1);
        this.addStat(qb.id, 'int', -1); this.line(qb).int = (this.line(qb).int ?? 1) - 1;
        if (db) { const l = this.line(db); l.intDef = (l.intDef ?? 1) - 1; l.tackles = (l.tackles ?? 1) - 1; this.addStat(db.id, 'tackles', -1); this.addStat(db.id, 'intDef', -1); }
        return 0;
      } };
      this.adjustMomentum(def === this.uc ? 'casa' : 'fora', 20, 'interception');
      return;
    }
    if (!this.rng.chance(complP)) {
      const alvo = this.receiver(off, res.ball >= 88); res.q = alvo.id;
      const defender = this.rng.chance(0.37) ? this.defensor(def, DESVIA, 60) : null;
      if (defender) {
        this.addStat(defender.id, 'passesDefended', 1);
        const line = this.line(defender);
        line.passesDefended = (line.passesDefended ?? 0) + 1;
      }
      this.log(`${dn}, ${spot} — passe incompleto de ${shortName(qb.nome)} para ${shortName(alvo.nome)}${pressure > 1.5 ? ' sob pressão' : ''}.`, 'ok');
      res.yds = 0; res.secs = 20;
      return;
    }

    const alvo = this.receiver(off, res.ball >= 88); res.q = alvo.id;
    const tackler = this.defensor(def, TACKLE_PASSE, 40);
    const weights = [21, 28, 26, 16 + qn * 4, 8 + qn * 4, 4 + qn * 3, 1.8 + qn * 1.8, 0.9 + qn * 0.9];
    if (script === 'aggressive') {
      weights[5] += 8; weights[6] += 5; weights[7] += 3;
    }
    const ocp = styleOf(off === this.uc ? this.casa.staff : this.fora.staff, 'Coordenador Ofensivo');
    if (ocp === 'agressivo') { weights[5] += 1.5; weights[6] += 0.8; weights[7] += 0.5; }
    if (ocp === 'conservador') { weights[0] += 4; weights[1] += 3; weights[6] *= 0.6; weights[7] *= 0.6; }
    const dcp = styleOf(def === this.uc ? this.casa.staff : this.fora.staff, 'Coordenador Defensivo');
    if (dcp === 'blitz') { weights[5] += 0.8; weights[6] += 0.5; weights[7] += 0.4; }
    if (dcp === 'cobertura') { weights[6] *= 0.6; weights[7] *= 0.5; weights[1] += 3; }
    if (this.forced === 'short') { weights[0] += 14; weights[1] += 14; weights[5] = 1; weights[6] = 0.5; weights[7] = 0.5; }
    if (this.forced === 'deep' && this.chamada) { weights[0] = 2; weights[1] = 4; weights[2] = 10; weights[4] += 5; weights[5] += 6; weights[6] += 4; weights[7] += 3; }
    else if (this.forced === 'deep') { weights[0] = 0.5; weights[1] = 1; weights[2] = 3; weights[4] += 10; weights[5] += 16; weights[6] += 12; weights[7] += 9; }
    const gains = [4, 6, 8, 12, 16, 22, 30, 42];
    let yds = this.rng.weighted(gains, weights.map(w => Math.max(0.5, w)));
    const yac = clamp(Math.round((alvo.attrs.velocidade - 72) * 0.06 + this.rng.int(0, 2) - 0.25), 0, 5);
    yds = Math.max(2, Math.round((yds + yac) * (FUNDO[alvo.pos] ?? 1) * (alvo.pos === 'WR' ? clamp(1 + (alvo.ovr - 84) * 0.007 + Math.max(0, alvo.ovr - 91) * 0.02, 0.95, 1.16) : 1) * clutch * this.momentumMultiplier(off)));
    yds = Math.min(yds, 100 - res.ball);

    this.addStat(qb.id, 'py', yds);
    this.addStat(qb.id, 'cmp', 1);
    this.addStat(alvo.id, 'rec', 1);
    this.addStat(alvo.id, 'recYds', yds);
    const ql = this.line(qb);
    ql.cmp = (ql.cmp ?? 0) + 1;
    ql.py = (ql.py ?? 0) + yds;
    ql.longPass = Math.max(ql.longPass ?? 0, yds);
    const al = this.line(alvo);
    al.rec = (al.rec ?? 0) + 1;
    al.recYds = (al.recYds ?? 0) + yds;
    al.longRec = Math.max(al.longRec ?? 0, yds);
    if (yds >= 25) this.considerBest(yds, `Passe de ${yds} jardas de ${shortName(qb.nome)} para ${shortName(alvo.nome)}`, off.team.id, false);
    res.passY += yds;
    res.gain = { p: alvo, tipo: 'pass', yds, qb };
    const solta = yds < 100 - res.ball && this.credita(def, tackler, TACKLE_PASSE, 0.0034) ? ' A bola escapa, mas o ataque recupera.' : '';
    if (yds >= 20) this.log(`${dn}, ${spot} — BOMBA! ${shortName(qb.nome)} conecta passe de ${yds} jardas para ${shortName(alvo.nome)}!${solta}`, 'big');
    else this.log(`${dn}, ${spot} — ${shortName(qb.nome)} completa passe de ${yds} ${yds === 1 ? 'jarda' : 'jardas'} para ${shortName(alvo.nome)}.${solta}`, 'ok');
    res.yds = yds;
    res.secs = this.rng.chance(0.25) ? 20 : 30 + this.rng.int(0, 4);
    this.maybeInjury(off, def, 0.004);
  }

  private receiver(off: Unit, gol = false): Player {
    // fatia dos passes como na NFL: o principal recebe 1 em cada 4 e o resto se espalha pelo elenco
    const saos = (l: Player[]) => l.filter(p => p.lesao === 0), tes = [...new Set([...(off.te ? [off.te] : []), ...off.tes])];
    const fatias = new Map<Player, number>();
    for (const [l, f] of [[off.wrs, FATIA.WR], [tes, FATIA.TE], [off.rbs, FATIA.RB]] as const) saos(l).slice(0, f.length).forEach((p, i) => fatias.set(p, f[i]));
    let opts = [...fatias.keys()];
    if (!opts.length) opts = [...off.wrs, ...(off.te ? [off.te] : [])];
    if (!opts.length) return off.qb!;
    // perto do gol o TE vira alvo com mais frequência
    const w = opts.map(p => (fatias.get(p) ?? 10) * (0.6 + p.attrs.recepcao / 100) * (gol ? (p.pos === 'TE' ? 1.6 : p.pos === 'WR' ? 0.78 : 1) : 1)
      * (p.pos === 'WR' ? 1 + Math.max(0, p.ovr - 91) * 0.025 : 1));   // o fora de série recebe mais e rende mais por passe
    return this.rng.weighted(opts, w);
  }

  /** Relógio correndo nos 2 minutos finais: alguém para com um timeout? */
  private pedeTempo(off: Unit, def: Unit, down: number, toGo: number, ball: number, saldoAtaque: number): boolean {
    for (const u of [off, def]) {
      const lado = u === this.uc ? 'casa' : 'fora', saldo = u === off ? saldoAtaque : -saldoAtaque;
      const primeiro = this.limite === 1800, resta = this.limite - this.clock;
      if (this.timeouts[lado] <= 0) continue;
      // antes do intervalo: o ataque que já saiu do buraco quer pontuar; a defesa quer a bola de volta
      if (primeiro ? (u === off ? ball < 45 || resta > 75 : ball > 25 || resta < 45 || down < 3) : saldo > 0 || saldo < -16) continue;
      const c = this.ask(off, 'timeout', down, toGo, ball, u);
      const usa = c === 'timeout' || (c !== 'guardar' && (primeiro || saldo < 0 || (u === off && ball >= 40)));
      if (!usa) continue;
      this.timeouts[lado]--;
      const txt = `Timeout do ${u.team.sigla}: o relógio para com ${this.limite - this.clock} segundos. Resta${this.timeouts[lado] === 1 ? '' : 'm'} ${this.timeouts[lado]}.`;
      this.say(txt, 'info');
      return true;
    }
    return false;
  }

  private extra: Omit<LanceCampo, 'ln'> | null = null;
  private touchdown(off: Unit, gain: ScrimRes['gain'], volta?: TdDefesa): number {
    this.extra = null;
    const t = off.team;
    this.adjustMomentum(off === this.uc ? 'casa' : 'fora', 15, 'td');
    const scoreDiff = off === this.uc ? this.scoreC - this.scoreF : this.scoreF - this.scoreC;
    const depois = scoreDiff + 6;
    const qb = gain?.qb ?? off.qb;
    if (volta) {
      const jd = `${volta.yds} ${volta.yds === 1 ? 'jarda' : 'jardas'}`;
      this.log(`TOUCHDOWN do ${t.sigla}! ${shortName(volta.p.nome)} leva ${volta.lance === 'fumble' ? 'o fumble' : 'a interceptação'} de volta por ${jd}!`, 'score');
      this.considerBest(Math.max(40, volta.yds), `Retorno de ${volta.lance} de ${jd} de ${shortName(volta.p.nome)} — TOUCHDOWN`, t.id, true);
      if (this.prorroga) { this.log('O jogo acaba no touchdown!', 'score'); return 6; }
    } else if (gain && gain.tipo === 'pass' && qb) {
      this.log(`TOUCHDOWN do ${t.sigla}! ${shortName(qb.nome)} encontra ${shortName(gain.p.nome)} na end zone (${gain.yds} jd).`, 'score');
      this.addStat(qb.id, 'ptd', 1);
      this.addStat(gain.p.id, 'recTD', 1);
      this.line(qb).ptd = (this.line(qb).ptd ?? 0) + 1;
      const gl = this.line(gain.p);
      gl.recTD = (gl.recTD ?? 0) + 1;
      this.considerBest(gain.yds, `Passe de ${gain.yds} jardas de ${shortName(qb.nome)} para ${shortName(gain.p.nome)} — TOUCHDOWN`, t.id, true);
    } else {
      const rb = gain?.p ?? off.rbs[0] ?? off.qb;
      this.log(`TOUCHDOWN do ${t.sigla}! ${rb ? shortName(rb.nome) : t.sigla} invade a end zone.`, 'score');
      if (rb) {
        this.addStat(rb.id, 'rtd', 1);
        this.line(rb).rtd = (this.line(rb).rtd ?? 0) + 1;
        if (gain) this.considerBest(gain.yds, `Corrida de ${gain.yds} jardas de ${shortName(rb.nome)} — TOUCHDOWN`, t.id, true);
      }
    }
    // na frente com o jogo encerrado (morte súbita ou relógio zerado), não há conversão
    if (depois > 0 && this.limite !== 1800 && (this.morteSubita || this.clock >= this.limite)) { this.log('O jogo acaba no touchdown!', 'score'); return 6; }
    const fimDeJogo = this.morteSubita || (!this.prorroga && this.clock >= 3150);
    const cabe = depois === -2 || (fimDeJogo && [-1, 1, 5, -5].includes(depois));
    const c2 = cabe && (fimDeJogo || this.clock >= 2700) ? this.ask(off, 'dois', 0, 0, 98) : null;
    const triesTwo = c2 === 'dois' || (c2 !== 'um' && (depois === -2 || (fimDeJogo && [1, 5, -5].includes(depois)) || (this.morteSubita && depois === -1 && t.tactics.agressividade >= 65)));
    if (triesTwo) {
      const ok2 = this.rng.chance(0.48); this.extra = { t: 'dois', de: 98, ate: ok2 ? 100 : 98, d: 1, tg: 2, ok: ok2, ...(off.rbs[0] ? { q: off.rbs[0].id } : {}) };
      if (ok2) {
        this.log(`${t.sigla} converte a tentativa de 2 pontos${depois === -2 ? ' e empata!' : depois === -1 ? ' e passa à frente!' : '!'}`, 'score');
        return 8;
      }
      this.log(`${t.sigla} não converte a tentativa de 2 pontos.`, 'turn');
      return 6;
    }
    if (!off.k || off.k.lesao > 0) {
      this.log('Extra point não convertido. +6 pontos.', 'turn');
      return 6;
    }
    const k = off.k;
    const prob = clamp(0.94 + (k.attrs.chute - 70) * 0.003 + this.clima.fg * 0.006, 0.72, 0.995);
    this.addStat(k.id, 'extraPointsAttempted', 1);
    const kl = this.line(k);
    kl.extraPointsAttempted = (kl.extraPointsAttempted ?? 0) + 1;
    const okXp = this.rng.chance(prob); this.extra = { t: 'xp', de: 85, ate: 100, d: 1, tg: 15, ok: okXp, q: k.id };
    if (okXp) {
      this.addStat(k.id, 'extraPointsMade', 1);
      kl.extraPointsMade = (kl.extraPointsMade ?? 0) + 1;
      this.log(`Extra point convertido por ${shortName(k.nome)}. +7 pontos.`, 'ok');
      return 7;
    }
    this.log(`Extra point errado por ${shortName(k.nome)}. +6 pontos.`, 'turn');
    return 6;
  }

  private fieldGoal(off: Unit, dist: number): boolean {
    const k = off.k!;
    const prob = clamp(1 - (dist - 20) * 0.0085 + this.clima.fg * 0.012 + (k.attrs.chute - 70) * 0.003 + (off.especial ?? 0) * 0.025, 0.2, 0.98);
    this.addStat(k.id, 'fgT', 1);
    const kl = this.line(k);
    kl.fgT = (kl.fgT ?? 0) + 1;
    if (this.rng.chance(prob)) {
      this.log(`Field goal de ${dist} jardas convertido por ${shortName(k.nome)}! +3 para o ${off.team.sigla}.`, 'score');
      this.addStat(k.id, 'fgM', 1);
      kl.fgM = (kl.fgM ?? 0) + 1;
      return true;
    }
    this.log(`${shortName(k.nome)} ERRA o field goal de ${dist} jardas! Posse devolvida ao adversário.`, 'turn');
    return false;
  }

  private kickoffReturn(receiving: Unit): number {
    const returner = [...receiving.wrs, ...receiving.rbs].filter(player => player.lesao === 0)[0];
    if (!returner || !this.rng.chance(0.72)) {
      this.say(`${receiving.team.sigla} recebe o kickoff na linha de 35 (touchback).`, 'info', { recebe: receiving, ate: 65, ok: true });
      return 35;
    }
    const returnYds = Math.round(20 + this.rng.int(0, 15) + (receiving.especial ?? 0) * 2);
    const start = clamp(returnYds, 18, 38);
    this.addStat(returner.id, 'kickReturns', 1);
    this.addStat(returner.id, 'kickReturnYds', returnYds);
    const line = this.line(returner);
    line.kickReturns = (line.kickReturns ?? 0) + 1;
    line.kickReturnYds = (line.kickReturnYds ?? 0) + returnYds;
    this.say(`${shortName(returner.nome)} retorna o kickoff por ${returnYds} jardas. ${receiving.team.sigla} começa na linha de ${start}.`, 'info', { recebe: receiving, ate: 100 - start, q: returner.id });
    return start;
  }

  private punt(off: Unit, def: Unit, ball: number): number {
    const p = off.p!;
    const yds = 28 + Math.round(p.attrs.chute * 0.16 + (off.especial ?? 0) * 2) + this.rng.int(0, 12);
    const landingSpot = ball + yds;
    const touchback = landingSpot >= 100;
    const returner = [...def.wrs, ...def.rbs].filter(player => player.lesao === 0)[0];
    const returnYds = touchback || !returner || !this.rng.chance(0.55) ? 0 : this.rng.int(3, 16);
    const nextStart = touchback ? 20 : clamp(100 - landingSpot + returnYds, 1, 99);
    const pl = this.line(p);
    pl.punts = (pl.punts ?? 0) + 1;
    pl.puntYds = (pl.puntYds ?? 0) + yds;
    this.addStat(p.id, 'punts', 1);
    this.addStat(p.id, 'puntYds', yds);
    if (returner && returnYds > 0) {
      this.addStat(returner.id, 'puntReturns', 1);
      this.addStat(returner.id, 'puntReturnYds', returnYds);
      const rl = this.line(returner);
      rl.puntReturns = (rl.puntReturns ?? 0) + 1;
      rl.puntReturnYds = (rl.puntReturnYds ?? 0) + returnYds;
    }
    this.log(`Punt de ${yds} jardas de ${shortName(p.nome)}${touchback ? ', touchback' : returnYds ? `, retorno de ${returnYds} jardas` : ''}. ${def.team.sigla} começa na própria linha de ${nextStart}.`, 'ok');
    return nextStart;
  }

  private snap(p: Player | null) {
    if (p) {
      this.snaps.set(p.id, (this.snaps.get(p.id) ?? 0) + 1);
      // Atualiza snaps no box score rico
      const pl = this.gameLines[p.id];
      if (pl) pl.snaps = (pl.snaps ?? 0) + 1;
    }
  }
  private maybeInjury(off: Unit, def: Unit, baseP = 0.0045, sack = false) {
    // no sack quem apanha é o QB: uns 15 titulares por ano jogam 16 partidas ou mais, como na NFL (no Fácil, o seu fica fora desta conta)
    const noQB = sack && !!off.qb && !(off === this.uc ? this.casa : this.fora).ajuda && this.rng.chance(0.38);
    const offense = noQB || this.rng.chance(0.6);
    let pool: Player[];
    if (offense) {
      pool = [...(off.qb ? [off.qb] : []), ...off.rbs.slice(0, 2), ...off.wrs.slice(0, 3), ...(off.te ? [off.te] : []), ...off.ol.slice(0, 5)];
    } else {
      pool = [...def.dl, ...def.lb, ...def.cb, ...def.s];
    }
    if (!pool.length) return;
    const p = noQB ? off.qb! : this.rng.pick(pool);
    if (p.lesao > 0 || this.voltaram.some(x => x.p === p)) return;
    const u = offense ? off : def, sg = u.team.sigla;
    const fadiga = 1 + Math.min(0.9, (this.snaps.get(p.id) ?? 0) / 45);
    const leve = !!(u === this.uc ? this.casa : this.fora).ajuda;   // no Fácil, o seu time se machuca menos e metade das lesões longas vira uma comum
    const prob = clamp(baseP * (leve ? 1 : p.pos === 'QB' ? 0.8 : MAIS_LESOES) * (noQB ? 1.8 : INJ_POS_MULT[p.pos]) * fadiga * this.injFactor * (p.recaida ? 1.6 : 1) * (p.ficha === 'lesao' ? 1.35 : 1) * (emFisio(p) ? RISCO_FISIO : 1), 0.001, 0.09);
    if (!this.rng.chance(prob)) return;
    const sorteia = () => this.rng.weighted(INJ_TYPES, INJ_TYPES.map(x => x.peso));
    let inj = sorteia();
    if (leve && inj.min >= LESAO_LONGA && this.rng.chance(0.5)) for (let i = 0; i < 9 && inj.min >= LESAO_LONGA; i++) inj = sorteia();
    const semanas = this.rng.int(inj.min, inj.max);
    p.lesao = semanas; p.lesaoTotal = semanas; p.lesaoTipo = inj.tipo;
    if (semanas >= 4) p.moral = clamp(p.moral - 5, 25, 95);
    const rel: InjuryReport = { playerId: p.id, nome: p.nome, pos: p.pos, semanas, tipo: inj.tipo, teamId: u.team.id };
    this.lesoes.push(rel); this.machucados.push({ p, u, inj: rel });
    this.log(`⚕ LESÃO: ${p.nome} (${p.pos}, ${sg}) — ${inj.tipo}. Fora ${tempoFora(semanas)}.`, 'inj');
    if (p.pos === 'QB') this.emit({ kind: 'qbinj', texto: `${sg}: QB ${shortName(p.nome)} lesionado!`, clock: this.clock });
  }

  private addStat(id: string, key: keyof PlayerStats, v: number) {
    const d = this.deltas[id] ?? (this.deltas[id] = {});
    (d as Record<string, number>)[key] = ((d as Record<string, number>)[key] ?? 0) + v;
  }
  private log(t: string, tipo: PlayLine['tipo']) { this.lines.push({ t, tipo }); }
  private emit(e: LiveEvent) {
    const probabilities = this.winProbabilities(e.clock ?? this.clock, e.kind === 'end');
    this.events.push({
      ...e,
      momentumCasa: this.momentum.casa,
      momentumFora: this.momentum.fora,
      momentumResult: this.lastMomentumResult,
      winProbCasa: probabilities.casa,
      winProbFora: probabilities.fora,
    });
  }
  /** `chute`: kickoff para desenhar no campo; ate é onde a posse começa, do ponto de vista de quem chuta. */
  private say(texto: string, tipo: LineTipo, chute?: { recebe: Unit; ate: number; fica?: boolean; q?: string; ok?: boolean }) {
    this.log(texto, tipo);
    const rec = chute && (chute.recebe === this.uc ? 'casa' : 'fora'), chuta = rec === 'casa' ? 'fora' : 'casa';
    this.emit({ kind: 'info', texto, tipo, clock: this.clock, ...(chute && rec ? {
      offenseSide: chuta, posse: chute.fica ? chuta : rec, ball: chute.fica ? chute.ate : 100 - chute.ate, down: 1, toGo: 10,
      lances: [{ ln: 0, t: 'kick' as const, de: 35, ate: chute.ate, d: 1, tg: 10, ...(chute.q ? { q: chute.q } : {}), ...(chute.ok ? { ok: true } : {}) }] } : {}) });
  }
  private nervesEvent(texto: string) {
    this.log(`⚡ ${texto}`, 'pen');
    this.emit({ kind: 'nerves', texto, clock: this.clock });
  }
  private since(before: number): { texto: string; tipo: LineTipo } {
    const ls = this.lines.slice(before);
    if (!ls.length) return { texto: '', tipo: 'info' };
    return { texto: ls.map(l => l.t).join('  •  '), tipo: ls.some(l => l.tipo === 'pen') ? 'pen' : ls[0].tipo };
  }

  /* ---------- box score rico ---------- */
  private penalize(side: 'casa' | 'fora', yds: number) {
    this.pens[side]++;
    this.penYds[side] += yds;
    this.adjustMomentum(side, -5, 'penalty');
  }
  private line(p: Player): PlayerLine {
    const existing = this.gameLines[p.id];
    if (!existing) {
      this.gameLines[p.id] = { id: p.id, nome: p.nome, pos: p.pos, teamId: p.teamId ?? '', snaps: 0 };
      return this.gameLines[p.id]!;
    }
    return existing;
  }
  private considerBest(yds: number, texto: string, teamId: string, td: boolean) {
    const cur = this.bestPlay;
    if (!cur) { this.bestPlay = { yds, texto, teamId, td }; return; }
    if (td && !cur.td) { this.bestPlay = { yds, texto, teamId, td }; return; }
    if (td === cur.td && yds > cur.yds) this.bestPlay = { yds, texto, teamId, td };
  }
  /** Passer rating oficial da NFL (0–158.3). */
  private passerRating(cmp: number, att: number, yds: number, td: number, int: number): number {
    if (att <= 0) return 0;
    const c = (x: number) => clamp(x, 0, 2.375);
    const a = c((cmp / att - 0.3) * 5);
    const b = c((yds / att - 3) * 0.25);
    const d = c((td / att) * 20);
    const e = c(2.375 - (int / att) * 25);
    return Math.round(((a + b + d + e) / 6) * 100 * 10) / 10;
  }
  private buildRichBox(tot: { yC: number; yF: number; rC: number; rF: number; pC: number; pF: number; toC: number; toF: number; sC: number; sF: number }): RichBox {
    const tb = (side: 'casa' | 'fora'): TeamBox => ({
      pts: side === 'casa' ? this.scoreC : this.scoreF,
      yds: Math.round(side === 'casa' ? tot.yC : tot.yF),
      rushYds: Math.max(0, Math.round(side === 'casa' ? tot.rC : tot.rF)),
      passYds: Math.round(side === 'casa' ? tot.pC : tot.pF),
      firstDowns: this.fd[side],
      thirdAtt: this.third[side].att, thirdConv: this.third[side].conv,
      fourthAtt: this.fourth[side].att, fourthConv: this.fourth[side].conv,
      rzAtt: this.rz[side].att, rzTd: this.rz[side].td,
      tos: side === 'casa' ? tot.toC : tot.toF,
      pens: this.pens[side], penYds: this.penYds[side],
      possSecs: Math.round(side === 'casa' ? tot.sC : tot.sF),
    });

    const lines = Object.values(this.gameLines).map(l => {
      if ((l.att ?? 0) > 0) {
        l.rating = this.passerRating(l.cmp ?? 0, l.att ?? 0, l.py ?? 0, l.ptd ?? 0, l.int ?? 0);
        const team = this.teamsForPlayer(l.teamId);
        if (l.pos === 'QB' && team?.tactics.playbook === 'pass_heavy') l.rating = Math.min(158.3, l.rating + 3);
      }
      return l;
    });

    let mvp: RichBox['story']['mvp'] = null;
    let bestScore = 0;
    for (const l of lines) {
      const sc = (l.py ?? 0) + 25 * (l.ptd ?? 0) - 30 * (l.int ?? 0)
        + (l.ry ?? 0) + 20 * (l.rtd ?? 0)
        + (l.recYds ?? 0) + 20 * (l.recTD ?? 0)
        + 10 * (l.sacks ?? 0) + 3 * (l.tackles ?? 0) + 45 * (l.intDef ?? 0) + 35 * (l.safeties ?? 0)
        + 15 * (l.fgM ?? 0) + 40 * (l.defTD ?? 0);
      if (sc > bestScore) { bestScore = sc; mvp = { nome: l.nome, pos: l.pos, teamId: l.teamId, linha: this.mvpLine(l) }; }
    }

    return {
      casa: tb('casa'), fora: tb('fora'), lines,
      story: {
        mvp,
        jogada: this.bestPlay ? { texto: this.bestPlay.texto, teamId: this.bestPlay.teamId } : null,
      },
    };
  }

  private teamsForPlayer(teamId: string): Team | null {
    return [this.casa.team, this.fora.team].find(team => team.id === teamId) ?? null;
  }
  private mvpLine(l: PlayerLine): string {
    const parts: string[] = [];
    if ((l.att ?? 0) > 0) parts.push(`${l.cmp ?? 0}/${l.att} passes, ${l.py ?? 0} jd, ${l.ptd ?? 0} TD${(l.int ?? 0) ? `, ${l.int} INT` : ''}`);
    if ((l.ry ?? 0) > 0) parts.push(`${l.ry} jd corridas${(l.rtd ?? 0) ? `, ${l.rtd} TD` : ''}`);
    if ((l.recYds ?? 0) > 0) parts.push(`${l.rec} recepções, ${l.recYds} jd${(l.recTD ?? 0) ? `, ${l.recTD} TD` : ''}`);
    if ((l.sacks ?? 0) > 0) parts.push(`${l.sacks} sacks (−${l.sackYds} jd)`);
    if ((l.tackles ?? 0) > 0) parts.push(`${l.tackles} tackles`);
    if ((l.intDef ?? 0) > 0) parts.push(`${l.intDef} interceptações`);
    if (l.defTD) parts.push(`${l.defTD} TD de retorno`);
    if ((l.safeties ?? 0) > 0) parts.push(`${l.safeties} safety`);
    if ((l.fgM ?? 0) > 0) parts.push(`${l.fgM}/${l.fgT} field goals`);
    return parts.join(' · ');
  }

  private buildBox(qC: number[], qF: number[], tot: { yC: number; yF: number; rC: number; rF: number; pC: number; pF: number; toC: number; toF: number; sC: number; sF: number }) {
    const leader = (key: keyof PlayerStats, unit: Unit, label: string) => {
      let best: Player | null = null; let bv = 0;
      const seen = new Set<string>();
      for (const arr of [unit.qb ? [unit.qb] : [], unit.rbs, unit.wrs, unit.te ? [unit.te] : [], unit.tes, unit.ol, unit.dl, unit.lb, unit.cb, unit.s])
        for (const p of arr) {
          const v = (this.deltas[p.id]?.[key] ?? 0) as number;
          if (v > bv && !seen.has(p.id)) { bv = v; best = p; }
          seen.add(p.id);
        }
      return best ? `${shortName(best.nome)} — ${bv}${label}` : '—';
    };
    const c = this.uc; const f = this.uf;
    return {
      quartos: { casa: qC, fora: qF },
      yds: { casa: Math.max(0, Math.round(tot.yC)), fora: Math.max(0, Math.round(tot.yF)) },
      rush: { casa: Math.max(0, Math.round(tot.rC)), fora: Math.max(0, Math.round(tot.rF)) },
      pass: { casa: Math.max(0, Math.round(tot.pC)), fora: Math.max(0, Math.round(tot.pF)) },
      tos: { casa: tot.toC, fora: tot.toF },
      faltas: { casa: this.pens.casa, fora: this.pens.fora },
      leaders: [
        { label: 'Passe (jd)', casa: leader('py', c, ' jd'), fora: leader('py', f, ' jd') },
        { label: 'Corrida (jd)', casa: leader('ry', c, ' jd'), fora: leader('ry', f, ' jd') },
        { label: 'Recepções (jd)', casa: leader('recYds', c, ' jd'), fora: leader('recYds', f, ' jd') },
        { label: 'Sacks', casa: leader('sacks', c, ''), fora: leader('sacks', f, '') },
        { label: 'Tackles', casa: leader('tackles', c, ''), fora: leader('tackles', f, '') },
      ],
    };
  }
}
