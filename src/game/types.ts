/* ============================================================
 * Modelo de dados — The American Game Manager (espelha schema SQLAlchemy)
 * ============================================================ */

import type { TrainingCenterState } from './training';

export type Pos = 'QB' | 'RB' | 'WR' | 'TE' | 'OL' | 'DL' | 'LB' | 'CB' | 'S' | 'K' | 'P';
export type Unit = 'OF' | 'DF' | 'ST';
export type Phase = 'PRE' | 'REG' | 'PO' | 'OFF';
export type Conf = 'AFC' | 'NFC';
export type PStatus = 'TIT' | 'RES' | 'PS' | 'IR';
export type Focus = 'CORRIDA' | 'PASSE' | 'DEFESA' | 'FISICO';

export type Screen =
  | 'home' | 'elenco' | 'depth' | 'planejamento' | 'taticas' | 'calendario' | 'classificacao' | 'previsoes'
  | 'mercado' | 'draft' | 'financas' | 'dm' | 'partida' | 'scouting'
  | 'offseason' | 'staff' | 'negociacoes' | 'trades' | 'calendario-liga'
  | 'mercado-trocas' | 'drafts-carreira' | 'graficos' | 'stats-teams' | 'stats-off' | 'stats-def' | 'stats-st' | 'probowl' | 'premios' | 'hall-of-fame' | 'recordes' | 'conquistas' | 'jornal' | 'history' | 'rivalidades' | 'elencos-liga' | 'comparador' | 'power-rankings' | 'storylines' | 'inbox' | 'jobs' | 'midia' | 'retrospectiva' | 'trocas-carreira' | 'linha-tempo';

export type StatsTab = 'teams' | 'off' | 'def' | 'st';

export interface Attrs {
  passe: number; corrida: number; recepcao: number; bloqueio: number;
  tackle: number; chute: number; velocidade: number; resistencia: number;
}
export type AttrKey = keyof Attrs;

export interface PlayerStats {
  jogos: number; py: number; ptd: number; int: number;
  ry: number; rtd: number; rec: number; recYds: number; recTD: number;
  sacks: number; tackles: number; fgM: number; fgT: number;
  /* acumulados do box score rico (Fase: Estatísticas da Temporada) */
  cmp: number; att: number; car: number;
  intDef: number; ff: number; fumbleRec: number; passesDefended: number; safeties: number;
  punts: number; puntYds: number;
  puntReturns: number; puntReturnYds: number; kickReturns: number; kickReturnYds: number;
  extraPointsMade: number; extraPointsAttempted: number;
  /** touchdowns em retorno de interceptação ou fumble */
  defTD: number;
}
export const zeroStats = (): PlayerStats => ({
  jogos: 0, py: 0, ptd: 0, int: 0, ry: 0, rtd: 0, rec: 0, recYds: 0,
  recTD: 0, sacks: 0, tackles: 0, fgM: 0, fgT: 0,
  cmp: 0, att: 0, car: 0, intDef: 0, ff: 0, fumbleRec: 0, passesDefended: 0, safeties: 0, punts: 0, puntYds: 0,
  puntReturns: 0, puntReturnYds: 0, kickReturns: 0, kickReturnYds: 0,
  extraPointsMade: 0, extraPointsAttempted: 0, defTD: 0,
});

export type GradeLetter = 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'C-' | 'D' | 'F';

interface ProspectInfo {
  college: string;
  reports: number;
  maxReports: number;
  onBoard: boolean;
  aiHeat?: number;   // quantas franquias da IA investigaram este prospecto
  regional?: boolean; // relatório grátis da região de foco dos olheiros
  /** Resultado do combine: tempos e marcas medidos (revela velocidade e força). */
  combine?: { quarenta: number; supino: number; salto: number; cone: number };
  /** entrevistado no combine: você conhece a personalidade */
  entrevista?: boolean;
  /** times da IA que receberam o prospecto no CT deles */
  visitasIA?: string[];
  /** treinou no Senior Bowl */
  senior?: boolean;
  /** você vazou interesse e os rivais acreditaram */
  /** visita ao CT: encaixe medido */
  visita?: import('./visitas').Encaixe;
}

/* ---------- contratos (Fase: Sistema de Contratos) ---------- */
export type ContractStructure = 'FRONT' | 'BALANCED' | 'BACK';

/** Oferta de contrato: anos, salário-base anual, bônus de assinatura e estrutura. */
export interface ContractOffer {
  years: number;          // 1..5
  base: number;           // $/ano (média)
  bonus: number;          // bônus de assinatura (amortizado igualmente)
  structure: ContractStructure;
  /** Incentivo por desempenho: não conta no cap ao assinar; pago se bater a meta. */
  incentivo?: { tipo: IncentivoTipo; valor: number };
  /** Cláusula de corte: depois deste ano, nada é garantido e o bônus já foi todo contabilizado. */
  saidaApos?: number;
}
export type IncentivoTipo = 'meta' | 'probowl' | 'jogos';

/** Contrato estruturado vigente. */
export interface PlayerContract {
  years: number;
  total: number;
  bonus: number;
  /** Parte do bônus de assinatura amortizada em cada ano restante. */
  bonusPerYear?: number;
  /** Bônus de assinatura ainda não amortizado, usado no cálculo do dead cap. */
  bonusRemaining?: number;
  /** Salário-base garantido que ainda pode virar dead cap, alinhado a capHits por ano. */
  guaranteedSalaryByYear?: number[];
  structure: ContractStructure;
  capHits: number[];      // cap hit por ano (base_i + bônus amortizado)
  guaranteed: number;     // compromisso garantido restante (bônus + salários ainda garantidos)
  restructured?: boolean;
  /** Anos fictícios usados para diluir bônus: o restante vira dead cap quando o contrato acaba. */
  voidYears?: number;
  /** Anos (a partir de agora) até a saída livre: depois deles, cortar não gera dead cap. */
  saidaApos?: number;
  /** Extensão assinada durante a temporada: depois de `anos` temporadas, a parcela anual do bônus passa a `valor`. */
  bonusPerYearApos?: { anos: number; valor: number };
}

export interface Player {
  id: string;
  /** LB que caça o QB; quem não tem o campo segue o papel de papel.ts */
  pressao?: boolean;
  /** contratado às pressas para completar a escalação */
  emergencia?: boolean;
  /** titular só enquanto este companheiro (id) está machucado */
  cobre?: string;
  teamId: string | null;
  nome: string;
  pos: Pos;
  idade: number;
  attrs: Attrs;
  ovr: number;
  pot: number;
  salario: number;
  contrato: number;
  contract?: PlayerContract;
  status: PStatus;
  lesao: number;
  lesaoTipo: string | null;
  lesaoTotal?: number;
  moral: number;
  clutchRating: number;
  tag: boolean;
  rookie: boolean;
  jogosCarreira: number;
  careerProBowls?: number;
  careerChampionships?: number;
  holdout?: boolean;
  /** semanas fora do time no holdout atual */
  holdoutSemanas?: number;
  /** hold-in: vai ao CT e joga, mas não treina até ter contrato novo */
  holdin?: boolean;
  /** Tag de transição aplicada na temporada (para quem ela vale na offseason). */
  transicao?: boolean;
  /** Temporada em que recebeu a tag de transição: outros times podem fazer offer sheet. */
  transicaoAno?: number;
  /** Declaração do jogador/agente à imprensa durante o impasse, à espera de resposta. */
  declaracao?: { semana: number; texto: string };
  /** Pacto anti-impasse: protegido até o fim desta temporada. */
  pacto?: number;
  /** multas cobradas no impasse atual */
  multasImpasse?: number;
  /** histórico de holdouts e hold-ins */
  impasses?: { temporada: number; tipo: 'holdout' | 'holdin'; semanas: number; multas: number; fim: string }[];
  /** multas de holdout já cobradas (US$ mi) */
  multas?: number;
  /** você decidiu não multar o holdout */
  multaPerdoada?: boolean;
  /** atrito com o agente (0–40): tira felicidade da próxima negociação */
  atrito?: number;
  /** temporadas em que recebeu a franchise tag */
  tagAnos?: number[];
  /** risco de faltar ao camp por causa da tag (resolvido no início do camp) */
  tagRisco?: 'baixo' | 'medio' | 'alto';
  stats: PlayerStats;
  careerStats?: PlayerStats;
  /** patches de prêmios, All-Pro e liderança estatística (cartão do jogador) */
  patches?: { ano: number; id: import('./premios').PatchId }[];
  /** número da camisa (elencos reais) */
  numero?: number;
  scout?: ProspectInfo;
  suspenso?: import('./suspensao').Suspensao;
  /** problema de antes da NFL, descoberto no combine */
  ficha?: import('./ficha').Ficha;
  /** encaixe (0–100) no time que o draftou */
  encaixe?: number;
  /** time cujo departamento médico o tem no plano preventivo */
  fisio?: string;
  magoa?: import('./magoas').Magoa;
  /** Incentivo por desempenho vigente (vale enquanto durar o contrato). */
  incentivo?: { tipo: IncentivoTipo; valor: number; anos: number };
  waiver?: { de: string; semanas: number };
  /** último leilão de free agency em que foi disputado */
  leilao?: { temporada: number; vencedor: string; lances: { dia: number; teamId: string; base: number; anos: number }[] };
  /** temporada em que ficou sem ser draftado (UDFA) */
  udfa?: number;
  testaMercado?: number;  // temporada em que desistiu de renovar e foi testar o mercado
  semExtensao?: number;   // temporada em que encerrou as conversas de extensão // dispensado e em waivers
  /** temporada em que você anunciou este jogador no bloco de trocas */
  anunciado?: number;
  /** pediu para ser trocado */
  /** avisou que para no fim da temporada */
  despedida?: import('./despedida').Despedida;
  /** ano em que aceitou adiar a aposentadoria */
  maisUmAno?: number;
  pedidoTroca?: import('./pedidoTroca').PedidoTroca;
  /** última proposta sua que a pessoa recusou neste ano e fase */
  recusou?: { quando: string; oferta: ContractOffer; /** semana da primeira recusa na temporada */ desde?: number };
  origem?: string;
  rfa?: boolean;   // Restricted FA: time de origem tem direito de match
  /** Tender de RFA aplicado nesta offseason: 1 = 1ª rodada, 2 = 2ª rodada, 0 = básico. */
  tender?: 0 | 1 | 2;
  tenderAno?: number;
  /** Era titular quando o contrato acabou (para destacar na lista de renovação). */
  exTitular?: boolean;
  /** Dados do draft: ano, rodada e escolha geral. */
  draft?: { ano: number; round: number; pick: number; teamId: string };
  /** Opção de 5º ano exercida (só 1ª rodada). */
  opcao5?: boolean;
  /** Linha do tempo da carreira. */
  eventos?: { ano: number; txt: string }[];
  anosNoTime: number;  // temporadas na franquia atual (base da química)
  /** Uma linha por temporada encerrada: [ano, time, nota, jogos, stat1, stat2, stat3] (stats conforme a posição). */
  hist?: [number, string, number, number, number, number, number][];
  /** Joga nesta semana apesar da lesão (qualidades reduzidas até o fim da rodada). */
  /** Franquia que o draftou. */
  draftedBy?: string;
  sacrificio?: { semanas: number; tipo: string; penal: Partial<Record<AttrKey, number>>; risco: number };
  /** Semanas com risco maior de se lesionar de novo, depois de voltar de lesão. */
  recaida?: number;
  /** Na lista de lesionados (IR): só pode voltar a partir desta semana. */
  irAte?: number;
}

export type PlaybookStyle = 'pass_heavy' | 'run_heavy' | 'balanced' | 'west_coast';
export type OffForm = '11' | '12' | '21';
export type DefForm = '43' | '34' | 'nickel';
interface Tactics { corrida: number; agressividade: number; playbook: PlaybookStyle; ataque?: OffForm; defesa?: DefForm; }

export interface Team {
  /** Plano de jogo da semana (focos). */
  plano?: { temporada: number; semana: number; fase: Phase; focos: import('./gameplan').FocoPlano[] };
  id: string;
  cidade: string;
  nome: string;
  sigla: string;
  cor: string;
  cor2: string;
  conf: Conf;
  div: number;
  dinheiro: number;
  moral: number;
  estadio: number;
  estadioNome: string;
  /** acordo do nome do estádio */
  naming?: import('./nomeEstadio').Naming;
  centroTreino: number;
  hostilidade: number;
  histCampanha: number[];
  tactics: Tactics;
  /** jogadas ensaiadas na semana (controle completo): até 3, rendem mais quando chamadas */
  ensaiadas?: import('./playbook').OffPlayId[];
  quimica: number;    // entrosamento do vestiário (0-100) — cresce com estabilidade
  /** Semana em que o técnico já falou com o vestiário (temporada-fase-semana). */
  vestiario?: string;
  teamChurn: number;  // rotatividade recente de elenco (trocas/cortes) — prejudica a química
  reputacao: number; // atratividade e credibilidade da franquia no mercado (0-100)
  ownerStyle?: OwnerStyle;
  /** Dead cap acelerado por cortes nesta temporada. */
  deadCap?: number;
  /** dead cap de cortes pós-1º de junho que cai na temporada seguinte */
  deadCapProx?: number;
  /** Espaço não usado na temporada passada que rola para esta (regra da NFL desde 2021). */
  rollover?: number;
}

export type OwnerStyle = 'win_now' | 'patient' | 'development' | 'balanced';

export type StaffRole =
  | 'Técnico Principal' | 'Coordenador Ofensivo' | 'Coordenador Defensivo' | 'Médico'
  | 'Preparador Físico' | 'Olheiro' | 'Olheiro Extra' | 'Diretor de Personnel';

export interface Staff {
  id: string;
  teamId: string;
  nome: string;
  funcao: StaffRole;
  nivel: number;
  experiencia: number;
  salario: number;
  bonus: number;
  contrato: number;
  moral: number;
  isHuman?: boolean;
  magoa?: import('./magoas').Magoa;
  /** Estilo de chamada (só coordenadores). */
  estilo?: import('./coordinators').CoordStyle;
  /** Coordenadores: [ano, sigla do time, posição do ataque (OC) ou da defesa (DC) na liga, 1–32]. */
  carreira?: [number, string, number][];
  /** Fim de cada temporada: estrelas antes e depois e, para coordenadores, a posição do elenco que tinha. */
  evolucao?: { ano: number; de: number; para: number; talento?: number }[];
}

/* ---------- partida ---------- */
export type LineTipo = 'info' | 'ok' | 'big' | 'score' | 'turn' | 'pen' | 'inj';
export interface PlayLine { t: string; tipo: LineTipo; }

/** Um snap para desenhar no campo; jardas contadas do gol de quem ataca. ln = linha da narração em que ele aparece. */
export interface LanceCampo {
  ln: number; t: 'run' | 'pass' | 'inc' | 'sack' | 'pen' | 'punt' | 'fg' | 'int' | 'fumble' | 'kick' | 'xp' | 'dois';
  de: number; ate: number; d: number; tg: number; ok?: boolean;
  /** quem corre, recebe ou chuta; quem passa; o defensor do lance */
  q?: string; qb?: string; df?: string;
  /** turnover: onde a bola foi pega ou recuperada e onde o retorno acabou (0 = touchdown da defesa) */
  pego?: number; volta?: number;
  /** onde a bola ficou depois do replay, quando ele mudou a marcação */
  fim?: number;
  /** o que ficou no box quando o desenho mostra outra coisa (falta, safety ou turnover anulado) */
  jogada?: { t: 'run' | 'pass' | 'inc'; jd: number };
}
export interface LiveEvent {
  lances?: LanceCampo[];
  kind: 'info' | 'play' | 'turnover' | 'score' | 'quarter' | 'qb' | 'qbinj' | 'nerves' | 'end' | 'drive_end';
  texto: string;
  tipo?: LineTipo;
  ball?: number; down?: number; toGo?: number;
  posse?: 'casa' | 'fora';
  placarCasa?: number; placarFora?: number;
  quarter?: number; clock: number;
  /** troca de posse por falhar na 4ª descida: não é turnover na estatística */
  naDescida?: boolean;
  downBefore?: number; toGoBefore?: number; ballBefore?: number; offenseSide?: 'casa' | 'fora';
  runYds?: number; passYds?: number; penalties?: number;
  momentumCasa?: number; momentumFora?: number;
  momentumResult?: string;
  winProbCasa?: number; winProbFora?: number;
  driveData?: {
    startYard: number; endYard: number; plays: number; firstDowns: number;
    runYards: number; passYards: number; points: number; turnovers: number;
    seconds: number; result: 'TD' | 'FG' | 'FG perdido' | 'Safety' | 'Turnover' | 'Parou na 4ª' | 'Punt' | 'Fim do tempo';
    thirdDownAtt: number; thirdDownConv: number; fourthDownAtt: number; fourthDownConv: number;
    redZoneAtt: number; redZoneTd: number;
  };
}

interface BoxScore {
  quartos: { casa: number[]; fora: number[] };
  yds: { casa: number; fora: number };
  rush: { casa: number; fora: number };
  pass: { casa: number; fora: number };
  tos: { casa: number; fora: number };
  faltas: { casa: number; fora: number };
  leaders: { label: string; casa: string; fora: string }[];
}

/* ---------- box score rico (estilo NFL) ---------- */
export interface TeamBox {
  pts: number; yds: number; rushYds: number; passYds: number;
  firstDowns: number;
  thirdAtt: number; thirdConv: number;
  fourthAtt: number; fourthConv: number;
  rzAtt: number; rzTd: number;
  tos: number;
  pens: number; penYds: number;
  possSecs: number;
}

export interface PlayerLine {
  id: string; nome: string; pos: Pos; teamId: string;
  cmp?: number; att?: number; py?: number; ptd?: number; int?: number; longPass?: number; rating?: number;
  rAtt?: number; ry?: number; rtd?: number; longRush?: number;
  rec?: number; recYds?: number; recTD?: number; longRec?: number;
  sacks?: number; sackYds?: number; tackles?: number; intDef?: number; fumbleRec?: number;
  passesDefended?: number; safeties?: number; defTD?: number;
  fgM?: number; fgT?: number;
  ff?: number; punts?: number; puntYds?: number; puntReturns?: number; puntReturnYds?: number;
  kickReturns?: number; kickReturnYds?: number;
  extraPointsMade?: number; extraPointsAttempted?: number;
  snaps?: number;
}

interface GameStory {
  mvp: { nome: string; pos: Pos; teamId: string; linha: string } | null;
  jogada: { texto: string; teamId: string } | null;
}

export interface RichBox {
  casa: TeamBox; fora: TeamBox;
  lines: PlayerLine[];
  story: GameStory;
}

export interface InjuryReport {
  playerId: string; nome: string; pos: Pos; semanas: number; tipo: string; teamId: string;
  /** voltou a campo machucado por decisão sua; agravou ou não */
  voltou?: 'bem' | 'agravou';
}

/* ---------- Pro Bowl (espelha ProBowlVoting) ---------- */
export interface ProBowlVote {
  playerId: string;
  season: number;
  week: number;                 // última semana processada
  fanVotes: number;             // votos brutos dos fãs
  playerVotes: number;          // votos brutos dos jogadores
  coachVotes: number;           // votos brutos dos técnicos
  totalWeighted: number;        // consenso normalizado; cada grupo vale 1/3
  rankInPosition: number;
  momentum: boolean;            // semana excepcional (bônus aplicado)
  summary: { yards: number; tds: number; rating: number };
  isStarter?: boolean;          // titular do Pro Bowl (líder da conferência)
  isReserve?: boolean;          // reserva selecionado
}

export interface ProBowlState {
  season: number;
  lastWeek: number;             // última semana votada
  votes: ProBowlVote[];
  userFanVote: { week: number; playerId: string } | null;
  userCoachVote: { week: number; playerId: string } | null;
  announced: boolean;           // roster final divulgado (fim da temporada regular)
}

/* ---------- estatísticas acumuladas da temporada (espelha TeamSeasonStats) ---------- */
export interface TeamSeasonStats {
  teamId: string;
  season: number;
  /* ofensiva */
  pointsScored: number;
  totalYards: number;
  passingYards: number;
  rushingYards: number;
  turnovers: number;
  thirdAtt: number;
  thirdConv: number;
  /* defensiva */
  pointsAllowed: number;
  sacks: number;
  interceptions: number;
}

export interface PowerRankingEntry {
  teamId: string;
  rank: number;
  score: number;
}
interface PowerRankingSnapshot {
  season: number;
  week: number;
  entries: PowerRankingEntry[];
}
export const zeroTeamStats = (teamId: string, season: number): TeamSeasonStats => ({
  teamId, season,
  pointsScored: 0, totalYards: 0, passingYards: 0, rushingYards: 0,
  turnovers: 0, thirdAtt: 0, thirdConv: 0,
  pointsAllowed: 0, sacks: 0, interceptions: 0,
});

export interface GameResult {
  matchId: string;
  casaId: string; foraId: string;
  placarCasa: number; placarFora: number;
  clima: string; climaIcon: string;
  publico: number;
  log: PlayLine[];
  live: LiveEvent[];
  box: BoxScore;
  rich: RichBox;
  lesoes: InjuryReport[];
  statDeltas: Record<string, Partial<PlayerStats>>;
  participantes: string[];
  /** snaps chamados no controle completo (relatório do playbook) */
  playbook?: import('./engine').PlaybookLance[];
  /** suas decisões que mais mexeram na chance de vitória */
  decisoes?: import('./decisoes').ResumoDecisoes;
  /** números do 1º tempo e o ajuste de cada lado no intervalo */
  intervalo?: { casa: import('./decisoes').MeioTempo; fora: import('./decisoes').MeioTempo; ajuste: Record<'casa' | 'fora', import('./decisoes').AjusteIntervalo> };
}

export interface Match {
  id: string;
  fase: Phase;
  rodada: number;
  casa: string;
  fora: string;
  placarCasa: number | null;
  placarFora: number | null;
  jogada: boolean;
  publico?: number;
  receitaCasa?: number;
  receitaBilheteria?: number;
  receitaTV?: number;
  /** jogo fora dos EUA, em campo neutro */
  sede?: import('./sedes').SedeId;
  /** semana de Ação de Graças */
  feriado?: import('./sedes').Feriado;
  /** horário nobre: abertura, quinta, domingo ou segunda à noite */
  nobre?: import('./nobre').Nobre;
  /** o horário deste jogo foi trocado durante a temporada */
  flex?: boolean;
}

/* ---------- liga ---------- */
interface LeagueSettings {
  temporada: number;
  cap: number;
  fase: Phase;
  semana: number;
  tvGrowth: number;   // % projetado de crescimento da receita de TV
  inflacao: number;   // índice acumulado (1.0 = base)
  tvDeal: number;     // receita de TV em bilhões
}

export interface NewsItem {
  id: number;
  rotulo: string;
  texto: string;
  season?: number;
  week?: number;
  createdAt?: number;
  priority?: 'high' | 'normal' | 'low';
  teamIds?: string[];
  playerIds?: string[];
  matchId?: number;
}

/* ================= Sistema de Mensagens / Inbox ================= */
export type MessageCategory =
  | 'training' | 'front_office' | 'pro_bowl' | 'super_bowl' | 'trade'
  | 'injury' | 'media' | 'scouting' | 'agent' | 'contract' | 'job';
export type MessagePriority = 'urgent' | 'normal' | 'low';

/** Ação disponível dentro de uma mensagem. */
export interface MessageAction {
  id: string;
  label: string;
  kind: 'goto' | 'apply_job' | 'dismiss' | 'press_response' | 'press_pick' | 'job_interview' | 'conversar' | 'assedio' | 'conflito' | 'treinador' | 'pedido_troca' | 'dono' | 'despedida' | 'retorno' | 'camp';
  resposta?: import('./dono').RespostaDono;
  /** conflito: de que lado você fica */
  lado?: import('./conflitos').LadoConflito;
  /** conversar: jogador e opção */
  playerId?: string;
  opcao?: import('./termometro').OpcaoConversa;
  /** assedio: pagar para segurar o coordenador ou liberar */
  segurar?: boolean;
  /** goto: filtro de função já aplicado no mercado de técnicos */
  filtroStaff?: string;
  /** press_pick: índice da pergunta escolhida */
  pick?: number;
  reporter?: string;
  screen?: Screen;
  jobId?: number;
  response?: PressResponse | JobInterviewResponse;
}

export interface Message {
  id: number;
  season: number;
  week: number;
  category: MessageCategory;
  priority: MessagePriority;
  isRead: boolean;
  isArchived: boolean;
  isStarred: boolean;
  sender: string;
  senderIcon: string;
  subject: string;
  body: string;
  dataPayload?: Record<string, unknown>;
  availableActions?: MessageAction[];
  createdAt: number;   // timestamp (ordenação)
  readAt?: number;
}

export interface CoachPerformance {
  season: number;
  week: number;
  winPctScore: number;        // 0-100
  playoffProgressScore: number;
  playerDevelopmentScore: number;
  capManagementScore: number;
  mediaRelationsScore: number;
  overallRating: number;      // média ponderada
  ownerGoalScore?: number;
  isFired: boolean;
  fireReason?: string;
}

export interface JobOpening {
  id: number;
  season: number;
  week: number;
  teamId: string;
  reason: string;             // 'fired_coach' | 'contract_ended' | 'promotion'
  teamQuality: 'contender' | 'playoff_team' | 'rebuilding' | 'disaster';
  rosterQuality: 'elite' | 'good' | 'average' | 'poor';
  capSpace: number;
  draftPicks: number[];       // rodadas disponíveis
  expectations: 'win_now' | 'develop_young_players' | 'rebuild';
  pressureLevel: number;      // 1-10
  isFilled: boolean;
  filledByUser: boolean;
  weeksOpen?: number;
}

export type OwnerGoalKind = 'win_super_bowl' | 'reach_super_bowl' | 'make_playoffs' | 'win_division' | 'win_games' | 'develop_young_players';
export interface OwnerGoal {
  teamId: string;
  season: number;
  kind: OwnerGoalKind;
  title: string;
  description: string;
  target: number;
  progress: number;
  status: 'active' | 'achieved' | 'missed';
}

export type PressResponse = 'accountability' | 'credit_team' | 'challenge' | 'praise_player' | 'call_out' | 'protect_player' | 'confident' | 'humble' | 'deflect';
export type JobInterviewResponse = 'win_now' | 'develop_youth' | 'culture';
export interface EntrevistaOpcao { id: string; label: string; fit: number; reacao: string; }
export interface EntrevistaPergunta { tema: string; texto: string; opcoes: EntrevistaOpcao[]; }
export interface EntrevistaRival { nome: string; funcao: string; sigla: string; nivel: number; }
export interface Entrevista {
  jobId: number;
  teamId: string;
  etapa: number;                 // índice da pergunta atual (== perguntas.length: concluída)
  perguntas: EntrevistaPergunta[];
  respostas: { opcaoId: string; fit: number; reacao: string }[];
  base: number;                  // chance antes das respostas
  rivais: EntrevistaRival[];
  resultado?: 'oferta' | 'recusado';
  chanceFinal?: number;
}
interface ContratoTecnico { anos: number; ate: number; paciencia: number; rotulo: string; }

export interface HallOfFameEntry {
  playerId: string;
  nome: string;
  pos: Pos;
  yearsRetired: number;
  proBowls: number;
  championships: number;
  careerStats: PlayerStats;
  /** prêmios da carreira (MVP, All-Pro, líderes...), também exibidos como patches */
  patches?: { ano: number; id: import('./premios').PatchId }[];
  eventos?: { ano: number; txt: string }[];
  /** times por onde passou (discurso de indução) */
  times?: string[];
  fanVotes: number;
  mediaVotes: number;
  playerVotes: number;
  totalVotes: number;
  inducted: boolean;
  jerseyRetired: boolean;
}

export interface SeasonRecord {
  temporada: number;
  vitorias: number;
  derrotas: number;
  empates: number;
  pf: number;
  pc: number;
  playoffs: boolean;
  divisionTitle: boolean;
  superBowl: boolean;
  seed?: number | null;
  playoffFinish?: string;
  coach?: string;
}

export interface HistoryLeader { nome: string; valor: number; }
export interface FranchiseHistory {
  superBowls: number;
  superBowlAppearances: number;
  playoffAppearances: number;
  divisionTitles: number;
  winningSeasons: number;
  losingSeasons: number;
  bestRecord: string;
  worstRecord: string;
  longestWinStreak: number;
  longestLoseStreak: number;
  allTimeLeaders: {
    passingYds: HistoryLeader | null;
    passingTds: HistoryLeader | null;
    rushYds: HistoryLeader | null;
    rushTds: HistoryLeader | null;
    receivingYds: HistoryLeader | null;
    sacks: HistoryLeader | null;
    tackles: HistoryLeader | null;
  };
  seasons: SeasonRecord[];
}

type SeasonStorylineType = 'strong_division' | 'rookie_record' | 'historic_defense' | 'seed_race';
interface SeasonStoryline {
  type: SeasonStorylineType;
  description: string;
  affectedTeams: string[];
  weeksActive: number;
}
export interface OpponentScoutingReport {
  teamId: string;
  season: number;
  reports: number;
  strengths: string[];
  weaknesses: string[];
  keyPlayers: string[];
  passRate: number;
  runOnFirstDown: number;
}

export interface Rivalry {
  team1Id: string;
  team2Id: string;
  intensity: number;
  history: 'Divisional' | 'Historical' | 'Recent';
  gamesPlayed: number;
  team1Wins: number;
  team2Wins: number;
  draws: number;
}

type MediaNarrativeType = 'contract_year' | 'sophomore_slump' | 'championship_or_bust' | 'rookie_qb';
interface MediaNarrative {
  type: MediaNarrativeType;
  affectedPlayerId?: string;
  teamId: string;
  weeksActive: number;
  pressureLevel: number;
  headline: string;
}

interface BracketJogo { casa: string; fora: string; pc: number | null; pf: number | null; jogada: boolean; }
interface BracketRound { nome: string; jogos: BracketJogo[]; }

interface DraftState {
  round: number;
  pick: number;
  order: string[];
  done: boolean;
  /** Escolhas feitas, para o ticker do draft ao vivo. */
  log?: import('./livedraft').DraftLogEntry[];
  /** Big board de consenso (valores da classe no início do draft). */
  consenso?: number[];
  /** Escolha geral projetada de cada prospecto, congelada no início do draft. */
  projecao?: Record<string, number>;
  /** Escolhas compensatórias no fim das rodadas 3–7: rodada → times, em ordem. */
  comp?: Record<number, string[]>;
  /** Negociações da escolha atual na sala de guerra (chave = rodada.escolha). */
  /** quem subiu na ordem já sabe quem vai pegar */
  alvoLigacao?: { teamId: string; playerId: string };
  negoc?: { key: string; m: Record<string, 'mais' | 'desligou'> };
}

/* ---------- trades ---------- */
/** Posse de uma escolha de draft (permite trocas; `from` indica a franquia original). */
export interface OfferSheet { playerId: string; teamId: string; base: number; anos: number; comp: 1 | 2 | null }

export interface PickOwner {
  owner: string;          // quem detém a escolha agora
  from: string | null;    // franquia original (quando veio de troca)
  consumed?: boolean;     // já foi usada no draft (não pode ser re-trocada)
  prometida?: boolean;    // reservada por uma cláusula condicional até o fim da temporada
  conditional?: ConditionalPick;
}

type TradeAssetKind = 'player' | 'pick';
export type ConditionalPickCondition = 'player_plays_games' | 'player_makes_pro_bowl' | 'team_makes_playoffs';
export interface ConditionalPick {
  baseRound: number;
  condition: ConditionalPickCondition;
  upgradedRound: number;
  conditionPlayerId?: string;
  resolvedRound?: number;
  /** quem entregou a escolha, onde está a melhor, e a meta de partidas */
  pagador?: string; upSlot?: number; meta?: number; jogosBase?: number;
}
export interface TradeAsset {
  kind: TradeAssetKind;
  playerId?: string;      // quando kind === 'player'
  round?: number;         // quando kind === 'pick' (1..7)
  slot?: number;          // quando kind === 'pick' (0..31 dentro da rodada)
  conditional?: ConditionalPick;
  futuro?: boolean;       // pick do draft do ano seguinte
}

export interface TradeProposal {
  from: string;           // time do usuário
  to: string;             // time parceiro
  give: TradeAsset[];     // o que o usuário entrega
  get: TradeAsset[];      // o que o usuário recebe
}

export interface TradeLogItem {
  id: number;
  temporada: number;
  semana: number;
  fase: Phase;
  a: string; b: string;
  /** terceiro time, nas trocas de três */
  c?: string; cGives?: string;
  aGives: string;         // descrição legível
  bGives: string;
  aceita: boolean;
  /** só nas suas trocas fechadas: o que mudou de mãos, para o balanço do ano */
  itens?: { deu: import('./balanco').ItemTroca[]; recebeu: import('./balanco').ItemTroca[] };
  /** produção em campo somada a cada fim de temporada */
  prod?: { deu: number; recebeu: number; anos: number };
  /** placar final, depois de quatro temporadas */
  fim?: { vd: number; vr: number };
}

type OffPhase = 1 | 2 | 3 | 4;

export interface GameState {
  /** uma troca deixou o elenco ativo acima do limite: é preciso tirar gente antes de seguir */
  excessoTroca?: boolean;
  /** jogadas da temporada por jogador e somas por time */
  mapaAno?: import('./mapaAno').MapaAno;
  /** base de free agents reais ampliada já aplicada */
  faReal2?: boolean;
  /** o técnico garantiu vitória sobre este time na coletiva */
  pressPromise?: { teamId: string; season: number };
  /** memória da imprensa: temas e frases recentes e o que você declarou */
  imprensa?: import('./press').MemoriaImprensa;
  /** moral semanal dos seus jogadores (últimas 8 semanas) */
  moralHist?: Record<string, number[]>;
  /** o que mexeu na moral dos seus jogadores */
  moralEventos?: import('./termometro').EventoMoral[];
  /** status da semana anterior (para notar quem perdeu ou ganhou a vaga) */
  statusSemana?: Record<string, PStatus>;
  /** promessas feitas em conversas individuais */
  promessas?: import('./termometro').Promessa[];
  capitaes?: { teamId: string; ids: string[]; un?: Partial<Record<import('./unidades').Unidade, string>> };
  /** jogador insatisfeito que pediu uma conversa */
  pedidoConversa?: { pid: string; ano: number; prazo: number };
  /** time que quer levar seu coordenador como técnico principal */
  assedio?: { staffId: string; jobId: number; teamId: string; bonus: number; salario: number };
  resumoSemana?: import('./resumoSemana').ResumoSemana;
  /** resumos das semanas desta temporada, do mais antigo ao mais novo */
  resumos?: import('./resumoSemana').ResumoSemana[];
  /** capitães dos times da IA (3 ids por time, escolhidos no começo da temporada regular) */
  capitaesLiga?: Record<string, string[]>;
  /** promessas já encerradas: cumpridas e quebradas */
  palavra?: import('./palavra').PromessaFechada[];
  mentorias?: import('./mentores').Mentoria[];
  /** você já mexeu nas mentorias: a comissão deixa essa escolha com você */
  mentoriasMinhas?: boolean;
  /** ano em que as despedidas já foram anunciadas */
  despedidas?: number;
  /** quarterbacks que pararam há pouco e podem voltar */
  recemAposentados?: import('./retorno').RecemAposentado[];
  /** lesão que já gerou o aviso de volta da aposentadoria, e o ano em que um rival trouxe alguém */
  retornoAviso?: string;
  retornoIA?: number;
  /** treino conjunto da pré-temporada e o time do documentário Hard Knocks (o do ano e os anteriores) */
  conjunto?: import('./conjunto').Conjunto;
  hardKnocks?: import('./hardknocks').HardKnocks;
  hardKnocksAnos?: [number, string][];
  /** titulares que descansam na semana: os seus e os dos rivais */
  poupar?: import('./poupar').Poupados;
  /** posição final já definida, conferida no começo da semana */
  vagaTravada?: { ano: number; semana: number; teamId: string; seed: number };
  poupadosIA?: import('./poupar').Poupados;
  seniorBowl?: { ano: number; mvp: string; grupo?: import('./seniorBowl').GrupoSenior };
  homemDoAno?: import('./homemDoAno').HomemDoAno;
  /** contratos ruins de outros times que você assumiu no ano em troca de escolha */
  alivios?: { ano: number; n: number };
  /** quem já foi mentor no seu time: pode virar treinador ao se aposentar */
  jaMentor?: string[];
  treinadores?: import('./treinadores').TreinadorPosicao[];
  visitasDraft?: number;
  /** suas decisões em campo por temporada (as últimas 6) */
  decisoesAnos?: import('./decisoes').DecisoesAno[];
  /** interesses que os rivais deixaram vazar neste ciclo */
  rumores?: import('./rumores').Rumor[];
  conviteTreinador?: { playerId: string; teamId: string };
  arvore?: import('./treinadores').RamoArvore[];
  propostasTreinador?: import('./treinadores').TreinadorPosicao[];
  /** conflitos encerrados nesta temporada */
  conflitosFim?: { a: string; b: string; fim: string }[];
  /** retrospectivas das últimas temporadas */
  retros?: import('./retrospectiva').Retrospectiva[];
  /** conflito aberto no vestiário, à espera da sua decisão */
  conflito?: import('./conflitos').Conflito;
  /** pares que já brigaram nesta temporada */
  conflitosAno?: string[][];
  reuniaoElenco?: { ano: number; semana: number; deu: boolean };
  /** entrevistas com prospectos já feitas neste ciclo */
  entrevistasDraft?: number;
  /** última conversa individual com cada jogador */
  conversas?: Record<string, { ano: number; semana: number }>;
  settings: LeagueSettings;
  teams: Team[];
  staff: Staff[];
  players: Player[];
  faPool: Player[];
  draftClass: Player[];
  /** ordem do seu board de draft (ids); quem não está aqui vai para o fim */
  boardOrdem?: string[];
  draftState: DraftState | null;
  matches: Match[];
  bracket: BracketRound[] | null;
  news: NewsItem[];
  hallOfFame: HallOfFameEntry[];
  /** saves antigos já passaram pela limpeza de lesões que vinham do ano anterior */
  lesoesEmDia?: boolean;
  seasonStorylines: SeasonStoryline[];
  opponentScouting: OpponentScoutingReport[];
  rivalries: Rivalry[];
  narrativas: MediaNarrative[];
  userTeam: string;
  campeoes: { temporada: number; teamId: string }[];
  historico?: Record<string, FranchiseHistory>;
  focus: Focus;
  lastResult: GameResult | null;
  weekResults: Match[];
  offPhase?: OffPhase;
  /** temporada em que a franchise tag de offseason já foi usada */
  tagTemporada?: number;
  /** temporada em que o minicamp já foi feito */
  minicampTemporada?: number;
  /** cortes pós-1º de junho usados na offseason */
  cortesJunho?: { temporada: number; n: number };
  /** cortes pós-1º de junho feitos pela IA nesta offseason (para o resumo) */
  /** extensões feitas pela IA na temporada (para a prévia da próxima free agency) */
  /** estrelas taggeadas pela IA antes do mercado abrir */
  /** contratações da free agency (todas as franquias) para o ranking */
  /** Saldo da free agency por time em cada temporada (para o gráfico). */
  faHistorico?: { temporada: number; saldos: Record<string, number> }[];
  faAssinaturas?: { temporada: number; lista: { id: string; teamId: string; de?: string; anos: number; aav: number; mv: number; ovr: number }[] };
  tagsIA?: { temporada: number; lista: { id: string; teamId: string; valor: number }[] };
  extensoesIA?: { temporada: number; lista: { id: string; teamId: string; base: number; anos: number; semana: number }[] };
  cortesJunhoIA?: { temporada: number; lista: { id: string; de: string; motivo: 'rebuild' | 'espaço' }[] };
  /** técnicos disponíveis na offseason */
  staffMercado?: Staff[];
  /** ids dos free agents no início da temporada (quem segue sem time ao fim, se aposenta) */
  faInicioTemporada?: string[];
  /** registro da offseason para o boletim */
  /** Offer sheets de outros times pelos seus RFAs com tender. */
  offerSheets?: OfferSheet[];
  /** Ofertas de troca da IA para o usuário no deadline. */
  ofertasTroca?: import('./aitrades').OfertaTroca[];
  diaPrazo?: import('./diaPrazo').DiaPrazo;
  /** em quem viraram as escolhas que você negociou: ano-rodada-slot */
  destinoEscolhas?: Record<string, import('./balanco').DestinoEscolha>;
  /** Depth chart cobre lesões e vagas sozinho antes de cada jogo (padrão: ligado). */
  depthAuto?: boolean;
  dificuldade?: import('./dificuldade').Dificuldade;
  /** Tarefas da semana que a comissão faz por você. */
  assistente?: import('./assistente').Assistente;
  /** Retornos do IR usados na temporada (a NFL permite 8). */
  irRetornos?: number;
  /** Saídas e chegadas de free agents nesta offseason (base das compensatórias). */
  faMov?: { de: string; para: string; ovr: number; nome: string }[];
  offLog?: import('./offseason').OffLog;
  scoutBudget: number;
  scoutBudgetMax: number;
  pickOwners: PickOwner[][];   // [round-1][slot] → posse atual das escolhas
  pickOwnersFuturo?: PickOwner[][]; // escolhas do draft do ano seguinte
  tradeLog: TradeLogItem[];
  /** GMs que assumiram durante a carreira; sem registro, vale o real */
  gms?: Record<string, import('./donos').GM & { desde: number; /** entrevista de chegada */ procura?: Pos[]; vende?: string }>;
  /** quem comprou um time durante a carreira */
  donos?: Record<string, import('./donos').Dono & { persona: import('./donos').PersonaDono; desde: number }>;
  /** franquia à venda nesta temporada */
  aVenda?: { teamId: string; ano: number };
  disputa?: import('./disputa').Disputa;
  disputasFeitas?: string[];
  planoDraft?: import('./planoDraft').PlanoDraft;
  marcos?: import('./linhaTempo').Marco[];
  gmsLivres?: import('./donos').GM[];
  promessaDono?: import('./promessaDono').PromessaDono;
  /** GMs irritados com você por jogadores perdidos em leilão */
  rivaisGM?: Record<string, import('./rivalidade').RivalidadeGM>;
  /** elenco no fim da temporada, para o resumo da offseason */
  fotoElenco?: import('./resumoOff').FotoElenco;
  memoriaGM?: Record<string, import('./gms').MemoriaGM>;
  dono?: import('./dono').HumorDono;
  teamSeasonStats: TeamSeasonStats[];  // acumuladas a cada partida (Fase: Estatísticas)
  powerRankings: PowerRankingSnapshot[];
  probowl: ProBowlState;
  /** NFL Honors de cada temporada (prêmios, All-Pro e líderes) */
  premios?: import('./premios').PremiosTemporada[];
  /** conquistas individuais com o time da época (galeria da franquia) */
  galeria?: import('./premios').ItemGaleria[];
  /** temporadas em que você foi Técnico do Ano */
  tecnicoDoAno?: number[];
  /** ex-jogadores marcantes de cada franquia (Ring of Honor e camisas aposentadas) */
  lendas?: import('./legado').Lenda[];
  /** líderes de carreira por time (aposentados): teamId → estatística → linhas */
  lideresFranquia?: Record<string, Record<string, import('./lideresFranquia').LinhaLider[]>>;
  /** resumo dos aposentados de carreira relevante (cartão de aposentado) */
  aposentados?: Record<string, import('./lideresFranquia').Aposentado>;
  /** jogo em casa dedicado a uma lenda (um por temporada) */
  diaDaLenda?: { temporada: number; playerId: string; feito: boolean };               // votação semanal do Pro Bowl
  trainingState: TrainingCenterState;  // estado do centro de treinamento
  messages: Message[];                 // caixa de entrada centralizada
  coachHistory: CoachPerformance[];    // avaliações semanais do técnico
  jobOpenings: JobOpening[];           // vagas de técnico abertas
  ownerGoals?: OwnerGoal[];
  coachFired: boolean;                 // usuário foi demitido (aguardando recolocação)
  psProtecao?: { chave: string; ids: string[] }; // protegidos do practice squad nesta semana
  psAssedio?: { playerId: string; teamId: string }[]; // times querendo jogadores do seu PS
  reuniao?: import('./donoreuniao').Reuniao; // reunião anual com o dono
  contrapropostas?: import('./agente').Contraproposta[]; // contrapropostas dos agentes
  camp?: import('./camp').Camp;        // disputas de posição do training camp
  waiverPedidos?: string[];             // seus pedidos nos waivers
  /** resposta do outro time a uma troca recusada; vale só na semana */
  /** propostas de contrato que você fez, da mais nova para a mais antiga */
  negociacoes?: import('./negociacoes').Negociacao[];
  /** jogadores seus anunciados para troca e as ofertas que chegaram */
  blocoTrocas?: string[];
  ofertasBloco?: import('./bloco').OfertaBloco[];
  /** quem o jornal diz estar disponível para troca */
  rumoresTroca?: import('./mercadoRumores').RumorTroca[];
  /** notas das suas trocas na última temporada encerrada */
  /** suas classes de draft, com a nota do dia e a revista */
  classesDraft?: import('./notaDraft').ClasseDraft[];
  notasAno?: import('./fimDeAno').BalancoAno[];
  /** o que a comissão fez antes do último jogo */
  relatorioComissao?: import('./assistente').RelatorioComissao;
  balancoTrocas?: import('./balanco').BalancoTrocas & { ano: number };
  /** semente das respostas firmes nas negociações de contrato */
  sorteContrato?: number;
  contraTroca?: { quando: string; to: string; give: TradeAsset[]; get: TradeAsset[]; pede: TradeAsset[] };
  recusasTroca?: { quando: string; to: string; quer: string; chance: number }[];
  faLeilao?: import('./fabid').LeilaoFA; // propostas concorrentes por estrelas da free agency
  curvas?: import('./curvas').CurvaTemporada[]; // pontos por jogo das temporadas passadas do seu time
  scoutRegiao?: string;               // região de foco dos olheiros (uma por ciclo de draft)
  compStaff?: { teamId: string; nome: string; para: string }[]; // coordenadores levados para HC → pick R3
  entrevista?: Entrevista;             // entrevista de emprego em andamento
  contratoTecnico?: ContratoTecnico;   // contrato do técnico humano
  /** Recordes da liga em temporada e em jogo. */
  recordes?: import('./records').LeagueRecords;
  /** Jornal da última rodada. */
  digest?: import('./weekly').WeeklyDigest;
  /** Conquistas desbloqueadas na carreira. */
  conquistas?: { id: string; ano: number }[];
}
