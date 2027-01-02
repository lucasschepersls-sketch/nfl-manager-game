/**
 * Coletiva pós-jogo: três perguntas por entrevista, montadas a partir do que aconteceu
 * (resultado, destaques, erros, lesões, classificação, marcos, trocas, próximo rival...).
 *
 * A imprensa tem memória: cada tema e cada frase entram em espera depois de usados, para a
 * coletiva não repetir a mesma pergunta toda semana, e o que você disse fica registrado.
 * Se os fatos desmentem uma declaração (blindou o QB e ele voltou a errar, garantiu playoffs
 * e o time despencou), a cobrança vem na coletiva seguinte.
 * Cada resposta tem um tom com efeito no vestiário, na reputação e, quando cita alguém, na moral dele.
 */
import { tempoFora } from './injuries';
import { situacaoPlayoffs } from './corrida';
import { personalidade } from './personalidade';
import { sobrenome } from './nome';
import type { GameResult, GameState, MessageAction, Player, PressResponse, Team } from './types';
import { clamp, type Rng } from './rng';
import { tabelaComSeeds, type TeamStanding } from './tiebreakers';
import { corrida } from './premios';
import { anotarMoral } from './termometro';
import { reencontros } from './magoas';

interface PressAnswer { tone: PressResponse; label: string }
export interface PressQuestion { q: string; answers: PressAnswer[]; playerId?: string; rivalId?: string; tema?: string; reporter?: string; semAbertura?: string }

export const TONE_LABEL: Record<PressResponse, string> = {
  accountability: 'Assumir', credit_team: 'Elogiar o grupo', challenge: 'Cobrar',
  praise_player: 'Elogiar o jogador', call_out: 'Expor o jogador', protect_player: 'Blindar o jogador',
  confident: 'Confiante', humble: 'Humilde', deflect: 'Desconversar',
};

/** Memória da imprensa (fica no save). */
export interface MemoriaImprensa {
  /** coletivas da temporada regular: quantas e a semana da última */
  coletivas?: { ano: number; n: number; ult: number };
  n: number;                              // coletivas já feitas
  temas: Record<string, number>;          // tema → nº da coletiva em que foi usado
  frases: Record<string, number>;         // variante → nº da coletiva em que foi usada
  /** relação com cada repórter, de −5 (hostil) a +5 (próxima) */
  rel?: Record<string, number>;
  decl: { n: number; temporada: number; tema: string; tone: PressResponse; playerId?: string }[];
}

const short = (n: string) => sobrenome(n);
const REPORTERES = [
  'Ana Ribeiro, rede nacional', 'Marcos Tavares, canal de esportes', 'Júlia Campos, site especializado', 'Pedro Lima, rádio local',
  'Carla Souza, jornal da cidade', 'Rafael Nunes, podcast da torcida', 'Beatriz Alves, agência de notícias', 'Diego Martins, coluna de análise',
  'Lúcia Prado, TV local', 'Henrique Bastos, setorista do time',
];

/* ---------- relação com os repórteres ---------- */
export type Relacao = 'hostil' | 'neutra' | 'proxima';
export const relacaoDe = (s: GameState, rep?: string): number => (rep && s.imprensa?.rel?.[rep]) || 0;
export const nivelRelacao = (v: number): Relacao => (v <= -3 ? 'hostil' : v >= 3 ? 'proxima' : 'neutra');
export const reporteres = (s: GameState) => REPORTERES.map(nome => ({ nome, v: relacaoDe(s, nome) })).sort((a, b) => a.v - b.v);
const TOM_REL: Record<PressResponse, number> = {
  accountability: 2, credit_team: 1, challenge: 1, praise_player: 1, call_out: 2, protect_player: 1, confident: 2, humble: 1, deflect: -2,
};
/** Como o repórter lembra desta coletiva. */
export function lembrarReporter(s: GameState, rep: string | undefined, gesto: PressResponse | 'ignorada') {
  if (!rep || !s.imprensa) return;
  const rel = (s.imprensa.rel ??= {});
  rel[rep] = clamp((rel[rep] ?? 0) + (gesto === 'ignorada' ? -1 : TOM_REL[gesto]), -5, 5);
}
/** Virada de temporada: a memória esfria. */
export function esfriarReporteres(s: GameState) {
  const rel = s.imprensa?.rel; if (!rel) return;
  for (const k of Object.keys(rel)) rel[k] = Math.trunc(rel[k] / 2);
}
/** Manchete da sua fala, com o olhar de quem perguntou. */
export function mancheteResposta(s: GameState, q: PressQuestion, fala: string): string {
  const sigla = s.teams.find(t => t.id === s.userTeam)!.sigla, autor = (q.reporter ?? '').split(',')[0];
  const n = nivelRelacao(relacaoDe(s, q.reporter));
  if (n === 'hostil') return `${autor}: técnico do ${sigla} tenta se explicar e não convence. “${fala}”`;
  if (n === 'proxima') return `${autor}: técnico do ${sigla} fala com franqueza. “${fala}”`;
  return `Técnico do ${sigla}: “${fala}”`;
}
const ABERTURA: Record<Exclude<Relacao, 'neutra'>, string[]> = {
  hostil: ['Você tem fugido das minhas perguntas, então vou direto.', 'Vou insistir, já que da última vez não tive resposta.', 'Sem rodeios desta vez, por favor.'],
  proxima: ['Obrigado por sempre nos atender, coach.', 'Coach, você costuma ser franco com a gente.', 'Bom te ver de novo, coach.'],
};

function gameScore(d: Partial<Player['stats']>) {
  return (d.py ?? 0) / 25 + (d.ptd ?? 0) * 4 - (d.int ?? 0) * 2.5 + (d.ry ?? 0) / 10 + (d.rtd ?? 0) * 6
    + (d.recYds ?? 0) / 10 + (d.recTD ?? 0) * 6 + (d.sacks ?? 0) * 4 + (d.intDef ?? 0) * 5 + (d.tackles ?? 0) * 0.5
    + (d.ff ?? 0) * 3 + (d.fgM ?? 0) * 2.5;
}

function statLine(p: Player, d: Partial<Player['stats']>): string {
  const parts: string[] = [];
  if (d.att) parts.push(`${d.cmp ?? 0}/${d.att} para ${d.py ?? 0} jardas e ${d.ptd ?? 0} TD`);
  if ((d.ry ?? 0) >= 40 || d.rtd) parts.push(`${d.ry ?? 0} jardas corridas${d.rtd ? ` e ${d.rtd} TD` : ''}`);
  if ((d.recYds ?? 0) >= 40 || d.recTD) parts.push(`${d.rec ?? 0} recepções para ${d.recYds ?? 0} jardas${d.recTD ? ` e ${d.recTD} TD` : ''}`);
  if (d.sacks) parts.push(`${d.sacks} sack${d.sacks > 1 ? 's' : ''}`);
  if (d.intDef) parts.push(`${d.intDef} interceptação${d.intDef > 1 ? 'ões' : ''}`);
  if (!parts.length && d.tackles) parts.push(`${d.tackles} tackles`);
  if (!parts.length && d.fgM) parts.push(`${d.fgM} field goals`);
  return parts.join(', ') || `uma grande atuação como ${p.pos}`;
}

function streak(s: GameState): number {
  const jogos = s.matches.filter(m => m.jogada && m.fase !== 'PRE' && (m.casa === s.userTeam || m.fora === s.userTeam));
  let n = 0; let sinal = 0;
  for (let i = jogos.length - 1; i >= 0; i--) {
    const m = jogos[i];
    const pro = m.casa === s.userTeam ? m.placarCasa! : m.placarFora!;
    const contra = m.casa === s.userTeam ? m.placarFora! : m.placarCasa!;
    const r = Math.sign(pro - contra);
    if (!r) break;
    if (!sinal) sinal = r;
    if (r !== sinal) break;
    n++;
  }
  return n * sinal;
}

interface Ctx {
  s: GameState; r: GameResult; rng: Rng; mem: MemoriaImprensa;
  team: Team; opp: Team; won: boolean; empate: boolean; margin: number; my: number; against: number;
  rivalry: boolean; myBox: GameResult['rich']['casa']; oppBox: GameResult['rich']['casa'];
  tab: Map<string, TeamStanding>; playoffs: boolean;
  linhas: { p: Player; d: Partial<Player['stats']> }[];
}

/** Espera (em coletivas) antes de um tema voltar. */
const ESPERA: [RegExp, number][] = [[/^jog:contrato/, 8], [/^jog:insat/, 6], [/^jog:/, 5], [/^publico/, 8], [/^clima/, 4], [/^prox/, 2], [/^tabela/, 3], [/^seq/, 3], [/^cobra:/, 6], [/^main:/, 2], [/^reenc:/, 0]];
const espera = (tema: string) => ESPERA.find(([re]) => re.test(tema))?.[1] ?? 4;
const livre = (ctx: Ctx, tema: string) => { const u = ctx.mem.temas[tema]; return u === undefined || ctx.mem.n - u >= espera(tema); };

/** Escolhe uma variante de frase que não saiu nas últimas coletivas. */
function variante<T>(ctx: Ctx, chave: string, opcoes: T[]): T {
  const livres = opcoes.map((o, i) => ({ o, i })).filter(({ i }) => { const u = ctx.mem.frases[`${chave}#${i}`]; return u === undefined || ctx.mem.n - u >= 6; });
  const { o, i } = ctx.rng.pick(livres.length ? livres : opcoes.map((o, i) => ({ o, i })));
  ctx.mem.frases[`${chave}#${i}`] = ctx.mem.n;
  return o;
}

const A = (tone: PressResponse, label: string): PressAnswer => ({ tone, label });

/** Situação na tabela: líder, na zona de playoff, correndo atrás, eliminado ou classificado. */
function situacao(ctx: Ctx): { tipo: 'classificado' | 'lider' | 'dentro' | 'perto' | 'fora' | 'eliminado'; faltam: number; atras: number } | null {
  const { s, tab, team } = ctx;
  if (s.settings.fase !== 'REG') return null;
  const me = tab.get(team.id); if (!me) return null;
  const faltam = s.matches.filter(m => !m.jogada && m.fase === 'REG' && (m.casa === team.id || m.fora === team.id)).length;
  const conf = [...tab.values()].filter(x => s.teams.find(t => t.id === x.teamId)?.conf === team.conf).sort((a, b) => b.winPct - a.winPct || b.wins - a.wins);
  const setimo = conf[6];
  const vaga = situacaoPlayoffs(s, team.id);   // conta também o título da divisão
  if (vaga === 'eliminado') return { tipo: 'eliminado', faltam, atras: setimo ? setimo.wins - me.wins : 0 };
  if (vaga === 'garantido') return { tipo: 'classificado', faltam, atras: 0 };
  if (me.divRank === 1 && me.wins + me.losses >= 3) return { tipo: 'lider', faltam, atras: 0 };
  if (me.isPlayoffTeam) return { tipo: 'dentro', faltam, atras: 0 };
  const atras = Math.max(0, setimo ? setimo.wins - me.wins : 0);
  return { tipo: atras <= 2 ? 'perto' : 'fora', faltam, atras };
}

/* ======================= pergunta principal (o resultado) ======================= */
function mainQuestion(ctx: Ctx): PressQuestion {
  const { won, margin, opp, rivalry, myBox, oppBox, my, against, s } = ctx;
  const Q = (tema: string, q: string, answers: PressAnswer[]): PressQuestion => ({ tema: `main:${tema}`, q, answers });
  if (ctx.playoffs) {
    const fase = s.settings.semana >= 4 ? 'Super Bowl' : s.settings.semana === 3 ? 'final de conferência' : s.settings.semana === 2 ? 'rodada divisional' : 'wild card';
    return won
      ? Q('po_w', variante(ctx, 'po_w', [`Vitória no ${fase}. O que mudou neste time em janeiro?`, `Mais um passo nos playoffs. Esse grupo já se vê campeão?`]), [
        A('credit_team', 'Os jogadores elevaram o nível quando mais importava. É deles.'),
        A('humble', 'Ninguém comemora nada ainda. Sobrevivemos, só isso.'),
        A('confident', 'Viemos para levantar o troféu. Hoje foi mais um degrau.')])
      : Q('po_l', variante(ctx, 'po_l', [`A temporada terminou no ${fase}. O que fica deste ano?`, 'Eliminação nos playoffs. Qual a primeira conversa que você vai ter com o grupo?']), [
        A('accountability', 'A eliminação é minha. Preciso preparar melhor o time para esse nível de jogo.'),
        A('credit_team', 'Tenho orgulho do caminho. Esse grupo deixou uma base para o ano que vem.'),
        A('challenge', 'Chegar não basta. Vamos ter decisões duras a tomar na offseason.')]);
  }
  if (ctx.empate) return Q('empate', variante(ctx, 'emp', [
    `${my} a ${against} depois da prorrogação. O empate tem gosto de quê?`,
    'Setenta minutos e ninguém venceu. Faltou coragem para decidir na prorrogação?',
    `Meia vitória na tabela. ${rivalry ? 'Num clássico, isso basta?' : 'Esse resultado pode custar caro em janeiro?'}`]), [
    A('accountability', 'Tivemos a bola para vencer. As chamadas da prorrogação são minhas.'),
    A('credit_team', 'O grupo jogou um período a mais e não entregou nada. Isso tem valor.'),
    A('challenge', 'Ninguém aqui treina para empatar. Vamos trabalhar o fim de jogo.'),
    A('humble', `${opp.sigla} também mereceu. Seguimos com meia vitória a mais.`)]);
  if (rivalry) return Q(`riv_${won ? 'w' : 'l'}`, variante(ctx, `riv_${won}`, won
    ? [`Vitória no clássico contra ${opp.sigla}. Quanto isso vale no vestiário?`, `O que esse resultado contra os ${opp.nome} representa para a torcida?`, `${opp.sigla} vinha provocando a semana toda. Resposta dada?`]
    : [`Derrota para ${opp.sigla}, o rival. Como o vestiário recebe isso?`, `A torcida não perdoa derrota em clássico. O que você diz a ela?`]), won
    ? [A('credit_team', 'O elenco entendeu o tamanho do jogo e se entregou do primeiro ao último snap.'),
      A('confident', 'A divisão passa por aqui. Eles sabem disso agora.'),
      A('humble', `${opp.cidade} tem um grande time. Rivalidade se respeita, e semana que vem já é outro jogo.`)]
    : [A('accountability', 'Clássico é responsabilidade minha. Não preparei o time como deveria.'),
      A('challenge', 'Ninguém aqui aceita perder esse jogo. Vamos cobrar, e muito.'),
      A('deflect', 'Vale o mesmo que qualquer derrota na tabela. Bola para frente.')]);
  if (!won && margin <= 3) return Q('l_apertada', variante(ctx, 'l_ap', [
    `Faltou ${margin === 0 ? 'muito pouco' : `${margin} ponto${margin > 1 ? 's' : ''}`}. O que decidiu o jogo no fim?`,
    'Foi problema de execução ou de decisão nos minutos finais?',
    'Mais uma derrota por uma posse de bola. Isso vira cicatriz ou aprendizado?']), [
    A('accountability', 'A decisão final passa por mim. Vou rever como conduzi os minutos decisivos.'),
    A('challenge', 'Execução. O plano estava certo, faltou fazer em campo. Vamos treinar fim de jogo até cansar.'),
    A('credit_team', 'O grupo lutou até o último segundo. O esforço não está em discussão.'),
    A('deflect', 'A bola quica pra um lado ou pro outro. Hoje não quicou pra gente.')]);
  if (!won && margin >= 20) return Q('l_atropelo', variante(ctx, 'l_at', [
    'Como recuperar a confiança depois de uma atuação tão ruim?', `Vocês sofreram ${against} pontos. Vai haver mudança no time titular?`,
    `${opp.sigla} dominou do começo ao fim. Em que momento o jogo fugiu?`]), [
    A('accountability', 'Eu preciso preparar melhor o time. Essa derrota é minha.'),
    A('challenge', 'Ninguém tem vaga garantida. Quem treinar melhor joga domingo.'),
    A('credit_team', 'Esse grupo tem caráter. Vamos virar a página juntos.'),
    A('deflect', 'Não vou fazer análise a quente. Amanhã a gente revê o filme.')]);
  if (won && margin >= 24) return Q('w_atropelo', variante(ctx, 'w_at', [
    `Vitória por ${margin} pontos. Deu para poupar alguém no fim?`, 'Atuação dominante. Esse é o teto deste time?',
    `${my} pontos marcados. O ataque encontrou a sua identidade?`]), [
    A('credit_team', 'Todo mundo contribuiu, inclusive quem entrou no fim. Isso é elenco.'),
    A('humble', 'Placar elástico engana. Semana que vem começa do zero.'),
    A('challenge', 'Gostei do placar, não de tudo. Cedemos jogadas que um time bom não perdoa.'),
    A('confident', 'É o time que eu esperava ver. E ainda tem mais.')]);
  if (won && margin <= 3) return Q('w_apertada', variante(ctx, 'w_ap', [
    'Vitória no detalhe. O que fez a diferença nos minutos finais?', 'Coração na boca até o fim. Esse time sabe sofrer?',
    'Venceram por uma posse. Sorte ou maturidade?']), [
    A('credit_team', 'Maturidade. Os jogadores não se desesperaram quando apertou.'),
    A('accountability', 'Deixamos o jogo ficar perto demais. Preciso fechar melhor esses jogos.'),
    A('humble', 'Um pouco das duas coisas. Hoje a bola quicou para o nosso lado.')]);
  if (myBox.tos >= 3) return Q('to_meus', `${myBox.tos} turnovers seus. Dá para vencer na NFL entregando a bola assim?`, [
    A('accountability', 'Não dá, e começa por mim. Vamos treinar segurança de bola todo dia.'),
    A('challenge', 'Quem não cuidar da bola vai assistir do banco.'),
    A('deflect', 'Turnover acontece. Não vou crucificar ninguém.')]);
  if (oppBox.tos >= 3 && won) return Q('to_deles', `A defesa forçou ${oppBox.tos} turnovers. Isso foi plano de jogo ou oportunismo?`, [
    A('credit_team', 'A defesa foi atrás da bola o jogo inteiro. Isso é treino e é atitude.'),
    A('accountability', 'Foi plano. Estudamos onde eles costumam se descuidar.'),
    A('humble', 'Um pouco de sorte também. A bola caiu do nosso lado hoje.')]);
  if (my + against >= 60) return Q('tiroteio', `${my + against} pontos no jogo. ${won ? 'O ataque venceu o tiroteio' : 'A defesa não segurou'} — satisfeito com o equilíbrio?`, [
    A('accountability', 'Não. Preciso ajustar melhor durante o jogo.'),
    A('credit_team', won ? 'O ataque carregou a gente hoje. A defesa vai responder.' : 'O ataque fez a parte dele; a defesa vai se levantar.'),
    A('challenge', 'Coberturas, tackles, tudo. Vamos corrigir.')]);
  const pctTerceira = myBox.thirdAtt ? myBox.thirdConv / myBox.thirdAtt : 0.4;
  if (myBox.thirdAtt >= 9 && pctTerceira <= 0.25) return Q('terceira', `Só ${myBox.thirdConv} de ${myBox.thirdAtt} em terceiras descidas. Onde o ataque trava?`, [
    A('accountability', 'Nas minhas chamadas. Fiquei previsível em terceira descida.'),
    A('challenge', 'Execução. Rota errada, bloqueio perdido, bola fora. Vamos corrigir.'),
    A('deflect', `${opp.sigla} tem uma defesa muito boa em terceira descida. Mérito deles também.`)]);
  if (myBox.rzAtt >= 3 && myBox.rzTd <= 1) return Q('redzone', `${myBox.rzAtt} idas à red zone e ${myBox.rzTd} touchdown${myBox.rzTd === 1 ? '' : 's'}. O que acontece perto da end zone?`, [
    A('accountability', 'Faltou criatividade nas chamadas. Isso é comigo.'),
    A('challenge', 'Field goal não ganha jogo. Vamos trabalhar a red zone a semana inteira.'),
    A('credit_team', won ? 'Ganhamos assim mesmo, mas o grupo sabe que precisa converter.' : 'O grupo chegou lá várias vezes. Agora precisa terminar.')]);
  if (myBox.pens >= 10) return Q('faltas', `${myBox.pens} faltas para ${myBox.penYds} jardas. Problema de disciplina?`, [
    A('accountability', 'Time indisciplinado é reflexo do treinador. Vou cobrar a mim primeiro.'),
    A('challenge', 'Quem fizer falta boba vai sentar. Simples assim.'),
    A('deflect', 'Algumas marcações foram discutíveis. Vou mandar para a liga.')]);
  if (won) return Q('w', variante(ctx, 'w', [
    'Qual foi o principal fator para essa vitória?', 'O que mais te agradou na atuação do grupo?',
    `O que o filme de ${opp.sigla} mostrou que vocês exploraram tão bem?`, 'Vitória construída. Onde o jogo foi ganho?']), [
    A('credit_team', 'Os jogadores. Executaram o plano do começo ao fim.'),
    A('accountability', 'A preparação da semana. A comissão acertou o plano.'),
    A('confident', 'Somos um time melhor do que muita gente acha. Isso é só o começo.'),
    A('humble', `Vitória difícil. ${opp.sigla} nos deu muito trabalho.`)]);
  return Q('l', variante(ctx, 'l', [
    'Qual a prioridade para corrigir o desempenho?', 'Que mensagem você deixa para a torcida depois dessa derrota?',
    `O que ${opp.sigla} fez que vocês não conseguiram responder?`, 'O plano de jogo falhou ou foi a execução?']), [
    A('accountability', 'Começa pela minha preparação. Depois, o resto.'),
    A('challenge', 'Execução, disciplina e tackles. Vai ser uma semana pesada.'),
    A('credit_team', 'Manter o grupo unido. Com união, o resto vem.'),
    A('deflect', 'Ainda preciso rever o jogo antes de falar em correção.')]);
}

/* ======================= perguntas de contexto ======================= */
function contextQuestions(ctx: Ctx): PressQuestion[] {
  const { s, r, team, opp, won, against, my, linhas, tab, mem } = ctx;
  const out: PressQuestion[] = [];
  const add = (q: PressQuestion) => { if (q.tema && !livre(ctx, q.tema)) return; out.push(q); };
  const meus = s.players.filter(p => p.teamId === team.id);
  const temporadaN = s.settings.temporada;

  // --- cobranças: o que você disse e os fatos desmentiram ---
  for (const d of mem.decl.filter(x => x.temporada === temporadaN && mem.n - x.n <= 6)) {
    const p = d.playerId ? meus.find(x => x.id === d.playerId) : undefined;
    const linha = p ? linhas.find(x => x.p.id === p.id) : undefined;
    if (d.tema.startsWith('jog:qbint') && d.tone === 'protect_player' && p && linha && (linha.d.int ?? 0) >= 2)
      add({ tema: `cobra:qb:${p.id}`, playerId: p.id, q: `Há ${mem.n - d.n} coletiva(s) você disse que ${short(p.nome)} não corria risco. Hoje foram mais ${linha.d.int} interceptações. A confiança continua a mesma?`, answers: [
        A('protect_player', 'Continua. Eu não mudo de opinião a cada domingo.'),
        A('call_out', 'Minha paciência tem limite, e ele sabe disso.'),
        A('accountability', 'Talvez eu esteja pedindo coisas demais a ele. Vou rever o plano.')] });
    if (d.tone === 'call_out' && p && linha && gameScore(linha.d) >= 12)
      add({ tema: `cobra:resp:${p.id}`, playerId: p.id, q: `Depois das suas críticas, ${short(p.nome)} respondeu com ${statLine(p, linha.d)}. Recado entendido?`, answers: [
        A('praise_player', 'É isso que eu espero dele toda semana. Grande jogo.'),
        A('credit_team', 'Não foi sobre recado. Ele trabalhou e o time ajudou.'),
        A('challenge', 'Um jogo. Quero ver repetir.')] });
    if (d.tone === 'confident' && d.tema.startsWith('tabela') && streak(s) <= -2)
      add({ tema: 'cobra:playoffs', q: `Você garantiu que o time iria aos playoffs. Agora são ${-streak(s)} derrotas seguidas. Falou cedo demais?`, answers: [
        A('confident', 'Não retiro nada. Ainda vamos estar lá.'),
        A('accountability', 'Talvez. A responsabilidade de fazer acontecer é minha.'),
        A('humble', 'Falei com o coração. Agora é trabalhar em silêncio.')] });
  }

  // --- jogadores do jogo ---
  linhas.sort((a, b) => gameScore(b.d) - gameScore(a.d));
  const astro = linhas[0];
  if (astro && gameScore(astro.d) >= 12) {
    const p = astro.p;
    const rankPos = s.players.filter(x => x.teamId && x.pos === p.pos && x.stats.jogos >= 3).sort((a, b) => gameScore(b.stats) - gameScore(a.stats)).findIndex(x => x.id === p.id) + 1;
    const q = rankPos > 0 && rankPos <= 3 && p.stats.jogos >= 4
      ? variante(ctx, 'astro_top', [`${p.nome} terminou com ${statLine(p, astro.d)} e é o ${rankPos}º ${p.pos} da liga em produção. Ele é o melhor da posição hoje?`, `Mais um jogo enorme de ${p.nome} (${statLine(p, astro.d)}). Está na conversa de melhor ${p.pos} da NFL?`])
      : (() => {
        const media = p.stats.jogos > 1 ? (gameScore(p.stats) - gameScore(astro.d)) / (p.stats.jogos - 1) : 0;
        return p.stats.jogos >= 4 && media > 0 && gameScore(astro.d) >= media * 1.6
          ? variante(ctx, 'astro_pico', [`${p.nome} terminou com ${statLine(p, astro.d)}, bem acima do que vinha fazendo. O que destravou o jogo dele?`, `Melhor atuação de ${short(p.nome)} no ano: ${statLine(p, astro.d)}. Foi algo do plano de jogo?`])
          : variante(ctx, 'astro', [`${p.nome} terminou com ${statLine(p, astro.d)}. O que ele dá a este time além dos números?`, `${short(p.nome)} carregou o ataque de novo (${statLine(p, astro.d)}). O time depende demais dele?`]);
      })();
    add({ tema: `jog:astro:${p.id}`, playerId: p.id, q, answers: [
      A('praise_player', `${short(p.nome)} é especial, e o mundo está começando a ver.`),
      A('credit_team', 'Ele brilhou, mas ninguém faz isso sozinho. A linha e o sistema merecem crédito.'),
      A('humble', 'Ainda tem muito a provar. Gosto do caminho, mas a temporada é longa.')] });
  }

  const qb = linhas.find(x => x.p.pos === 'QB' && (x.d.int ?? 0) >= 2);
  if (qb) add({ tema: `jog:qbint:${qb.p.id}`, playerId: qb.p.id, q: variante(ctx, 'qbint', [
    `${qb.p.nome} lançou ${qb.d.int} interceptações. A posição dele está em risco?`,
    `${qb.d.int} interceptações de ${short(qb.p.nome)}. Você pensou em tirá-lo do jogo?`]), answers: [
    A('protect_player', `Zero risco. ${short(qb.p.nome)} é o nosso quarterback e ponto.`),
    A('call_out', 'Interceptação custa jogo. Ele sabe que precisa ser melhor.'),
    A('deflect', 'Não vou discutir depth chart na coletiva.')] });

  const k = linhas.find(x => x.p.pos === 'K' && (x.d.fgT ?? 0) - (x.d.fgM ?? 0) >= 2);
  if (k) add({ tema: `jog:k:${k.p.id}`, playerId: k.p.id, q: `${k.p.nome} errou ${(k.d.fgT ?? 0) - (k.d.fgM ?? 0)} field goals. Vocês vão procurar outro kicker?`, answers: [
    A('protect_player', 'Ele ganhou muitos jogos pra gente. Um dia ruim não muda isso.'),
    A('call_out', 'Vamos olhar o mercado, sim. Ponto fácil não pode ficar no campo.'),
    A('deflect', 'Vamos avaliar tudo durante a semana.')] });

  const calouro = linhas.find(x => x.p.rookie && gameScore(x.d) >= 6 && x.p.id !== astro?.p.id);
  if (calouro) add({ tema: `jog:rook:${calouro.p.id}`, playerId: calouro.p.id, q: calouro.p.status === 'TIT'
    ? `O calouro ${calouro.p.nome} fez ${statLine(calouro.p, calouro.d)} como titular. Já dá para dizer que acertaram no draft?`
    : `O calouro ${calouro.p.nome} ganhou espaço hoje. Ele está pronto para ser titular?`, answers: [
    A('praise_player', 'Trabalha como veterano. Merece cada snap que recebe.'),
    A('protect_player', 'Vamos com calma. Não quero colocar peso demais num garoto.'),
    A('humble', 'Foi um bom jogo. Agora precisa repetir toda semana.')] });

  // marco da temporada atingido neste jogo
  const MARCOS_T: [keyof Player['stats'], number, string][] = [['py', 4000, '4.000 jardas de passe'], ['ry', 1000, '1.000 jardas corridas'], ['recYds', 1000, '1.000 jardas recebidas'], ['sacks', 10, '10 sacks'], ['ptd', 30, '30 TDs de passe'], ['intDef', 5, '5 interceptações']];
  for (const { p, d } of linhas) {
    const m = MARCOS_T.find(([k2, lim]) => (p.stats[k2] as number) >= lim && (p.stats[k2] as number) - (Number(d[k2]) || 0) < lim);
    if (m) { add({ tema: `jog:marco:${p.id}:${m[0]}`, playerId: p.id, q: `${p.nome} passou das ${m[2]} na temporada hoje. O que esse número diz sobre ele?`, answers: [
      A('praise_player', `Diz que ${short(p.nome)} é um dos grandes da liga. E ele ainda quer mais.`),
      A('credit_team', 'Diz que o time inteiro trabalhou para isso. Ele vai dividir o mérito, eu conheço ele.'),
      A('humble', 'Número bonito. O que importa é a vitória no fim.')] }); break; }
  }

  // ex-jogador do adversário
  const ex = linhas.find(x => gameScore(x.d) >= 8 && (x.p.hist ?? []).some(h => h[1] === opp.id) && x.p.id !== astro?.p.id);
  if (ex) add({ tema: `jog:ex:${ex.p.id}`, playerId: ex.p.id, q: `${ex.p.nome} enfrentou o ex-time e fez ${statLine(ex.p, ex.d)}. Jogo de revanche para ele?`, answers: [
    A('praise_player', 'Ele não falou nada a semana inteira. Respondeu em campo.'),
    A('deflect', 'Pergunta para ele. Para mim foi mais um jogo.'),
    A('humble', `Ele tem carinho por ${opp.sigla}. Foi profissional, só isso.`)] });

  const lesionado = r.lesoes.filter(l => l.teamId === team.id).sort((a, b) => b.semanas - a.semanas)[0];
  if (lesionado && lesionado.semanas >= 2) add({ tema: `jog:les:${lesionado.playerId}`, playerId: lesionado.playerId,
    q: variante(ctx, 'les', [`${lesionado.nome} deve ficar fora ${tempoFora(lesionado.semanas)} (${lesionado.tipo.toLowerCase()}). Como o time se vira sem ele?`,
      `Perder ${short(lesionado.nome)} ${tempoFora(lesionado.semanas)} muda o plano para as próximas rodadas?`]), answers: [
    A('confident', 'O próximo da fila está pronto. É para isso que montamos um elenco.'),
    A('protect_player', `Primeiro a saúde dele. ${short(lesionado.nome)} volta quando estiver 100%.`),
    A('humble', 'Dói perder um jogador desse nível. Vamos precisar de todo mundo.')] });

  // corrida ao MVP
  if (s.settings.fase === 'REG' && s.settings.semana >= 6) {
    const top = corrida(s, 'mvp', 4).slice(0, 3);
    const i = top.findIndex(f => f.teamId === team.id);
    if (i >= 0) add({ tema: `jog:mvp:${top[i].playerId}`, playerId: top[i].playerId, q: i === 0
      ? `${top[i].nome} lidera a corrida ao MVP. Ele merece o prêmio se a temporada terminasse hoje?`
      : `${top[i].nome} é o ${i + 1}º na corrida ao MVP, atrás de ${top[0].nome}. O que falta para ele passar?`, answers: [
      A('praise_player', `Pra mim é o jogador mais valioso da liga. Não tenho dúvida.`),
      A('credit_team', 'Prêmio individual vem quando o time ganha. Ele sabe disso.'),
      A('deflect', 'Não penso em prêmio em novembro. Penso no próximo jogo.')] });
  }

  // troca recente
  const troca = s.tradeLog.find(t => t.temporada === temporadaN && t.semana >= s.settings.semana - 1 && (t.a === team.id || t.b === team.id) && t.aceita);
  if (troca) {
    const recebeu = troca.a === team.id ? troca.bGives : troca.aGives;
    add({ tema: `troca:${troca.id}`, q: `A troca desta semana trouxe ${recebeu}. O que muda no time?`, answers: [
      A('confident', 'Muda o teto. Fomos atrás de quem nos aproxima do título.'),
      A('credit_team', 'O vestiário recebeu muito bem. Ele já se sente em casa.'),
      A('deflect', 'Vamos dar tempo para ele se adaptar antes de qualquer conclusão.')] });
  }

  // coordenadores
  const co = s.staff.find(m => m.teamId === team.id && m.funcao === 'Coordenador Ofensivo');
  const cd = s.staff.find(m => m.teamId === team.id && m.funcao === 'Coordenador Defensivo');
  if (co && my <= 10 && !ctx.playoffs) add({ tema: 'coord:of', q: `Só ${my} pontos. As chamadas de ${co.nome} estão funcionando?`, answers: [
    A('protect_player', `${co.nome} tem a minha confiança total. O problema foi execução.`),
    A('accountability', 'As chamadas passam por mim no fim. Assumo.'),
    A('challenge', 'Todo mundo está sendo avaliado, inclusive a comissão.')] });
  if (cd && against >= 35) add({ tema: 'coord:def', q: `${against} pontos sofridos. ${cd.nome} corre risco?`, answers: [
    A('accountability', 'A defesa é responsabilidade minha também. Ninguém vai pagar sozinho.'),
    A('challenge', 'Todo mundo está sendo avaliado. Inclusive a comissão.'),
    A('deflect', 'Não vou expor ninguém da comissão em público.')] });
  if (against <= 10) add({ tema: 'def_boa', q: variante(ctx, 'def_boa', [`A defesa segurou ${opp.sigla} em ${against} pontos. Mérito de quem?`, `${against} pontos cedidos. É a melhor defesa que você já treinou?`]), answers: [
    A('credit_team', 'Dos onze em campo e da comissão defensiva. Trabalho coletivo puro.'),
    A('accountability', 'O plano defensivo foi muito bem desenhado. Eu só assinei embaixo.'),
    A('challenge', 'Bom jogo, mas ainda cedemos jogadas grandes. Dá para fechar mais.')] });

  // tabela e sequência
  const sit = situacao(ctx);
  const seq = streak(s);
  const me = tab.get(team.id);
  if (sit && s.settings.semana >= 8) {
    if (sit.tipo === 'eliminado') add({ tema: 'tabela:elim', q: 'O time está matematicamente fora dos playoffs. Como manter o vestiário motivado até o fim?', answers: [
      A('credit_team', 'Esse grupo joga por orgulho. Ninguém vai entregar os pontos.'),
      A('challenge', 'Agora é avaliação. Quem quiser estar aqui ano que vem mostra nas próximas semanas.'),
      A('accountability', 'A temporada não foi o que prometi. Vou responder por ela.')] });
    else if (sit.tipo === 'classificado' && s.poupar?.ids.length && s.poupar.ano === s.settings.temporada && s.poupar.semana === s.settings.semana) add({ tema: 'tabela:poupou', q: `Você deixou ${s.poupar.ids.length} titulares no banco hoje. O torcedor que pagou ingresso merecia ver o time completo?`, answers: [
      A('confident', 'O torcedor quer janeiro. Foi para isso que descansamos.'),
      A('praise_player', 'Os reservas mereciam essa chance e mostraram serviço.'),
      A('humble', 'Entendo a frustração. A saúde do elenco pesou mais.')] });
    else if (sit.tipo === 'classificado') add({ tema: 'tabela:class', q: 'Vaga nos playoffs garantida. Vai poupar titulares nas últimas rodadas?', answers: [
      A('confident', 'Não. Queremos a melhor posição possível e jogar em casa.'),
      A('humble', 'Vamos avaliar semana a semana. A saúde do elenco vem primeiro.'),
      A('deflect', 'Isso eu converso com o departamento médico, não aqui.')] });
    else if (sit.tipo === 'lider') add({ tema: 'tabela:lider', q: `${team.sigla} lidera a divisão com ${sit.faltam} jogos por fazer. O título da divisão é obrigação agora?`, answers: [
      A('confident', 'É. Esse grupo não vai deixar escapar.'),
      A('humble', 'Liderar em dezembro não ganha nada. Cada jogo é uma final.'),
      A('deflect', 'Não olho tabela. Olho o próximo adversário.')] });
    else if (sit.tipo === 'perto') add({ tema: 'tabela:perto', q: sit.atras === 0 ? `O time está empatado em vitórias com a zona de playoff, mas fora no desempate, com ${sit.faltam} jogos por fazer. Dá para entrar?` : `O time está a ${sit.atras} vitória(s) da zona de playoff com ${sit.faltam} jogos por fazer. Dá para chegar?`, answers: [
      A('confident', 'Dá. E quem estiver lá vai ter que passar pela gente.'),
      A('humble', 'Depende só de nós. Vamos fazer a nossa parte e ver no fim.'),
      A('challenge', 'Só se cada um jogar no limite. Não tem mais margem para erro.')] });
    else if (sit.tipo === 'dentro') add({ tema: 'tabela:dentro', q: `${me?.wins}-${me?.losses}${me?.ties ? `-${me.ties}` : ''} e dentro da zona de playoff. Esse time vai até onde?`, answers: [
      A('confident', 'Até fevereiro. Montamos o time para isso.'),
      A('humble', 'Um jogo de cada vez. A zona de playoff muda toda semana.'),
      A('credit_team', 'Até onde o grupo quiser. E esse grupo quer muito.')] });
  }
  if (seq >= 4 && (me?.winPct ?? 0) >= 0.6) add({ tema: 'seq:v', q: `São ${seq} vitórias seguidas. O time já é candidato ao título?`, answers: [
    A('confident', 'Somos. Ninguém quer enfrentar a gente agora.'),
    A('humble', 'Um jogo de cada vez. Título se ganha em fevereiro.'),
    A('credit_team', 'O grupo está jogando por um objetivo comum. Isso é o que me deixa feliz.')] });
  else if (seq >= 3) add({ tema: 'seq:v', q: `Terceira vitória seguida. O que destravou o time?`, answers: [
    A('credit_team', 'Confiança. Os jogadores começaram a acreditar no que treinam.'),
    A('accountability', 'Simplificamos o plano. Às vezes o técnico complica demais.'),
    A('humble', 'Nada destravou. É trabalho, e ainda falta muito.')] });
  if (seq <= -3) add({ tema: 'seq:d', q: variante(ctx, 'seq_d', [`São ${-seq} derrotas seguidas. Você teme pelo seu cargo?`, `${-seq} derrotas em sequência. O vestiário ainda acredita no seu trabalho?`]), answers: [
    A('accountability', 'Eu sou cobrado por resultado e aceito isso. Vou trabalhar para mudar.'),
    A('confident', 'Não. Sei o que estamos construindo e vamos sair dessa.'),
    A('deflect', 'Essa pergunta é para a diretoria.')] });

  // próximo jogo: rival, revanche, folga
  const prox = s.matches.filter(m => !m.jogada && m.fase === s.settings.fase && (m.casa === team.id || m.fora === team.id)).sort((a, b) => a.rodada - b.rodada)[0];
  if (prox && s.settings.fase === 'REG') {
    if (prox.rodada > s.settings.semana + 1) add({ tema: 'prox', q: 'Semana de folga chegando. Ela vem na hora certa?', answers: [
      A('humble', 'Vem. O corpo pede, e os lesionados ganham uma semana.'),
      A('challenge', 'Folga para o corpo, não para a cabeça. Vai ter trabalho.'),
      A('deflect', 'Eu jogaria amanhã se pudesse.')] });
    else {
      const rival = s.teams.find(t => t.id === (prox.casa === team.id ? prox.fora : prox.casa))!;
      const antes = s.matches.find(m => m.jogada && m.fase === 'REG' && ((m.casa === team.id && m.fora === rival.id) || (m.fora === team.id && m.casa === rival.id)));
      const perdeu = antes && (antes.casa === team.id ? antes.placarCasa! < antes.placarFora! : antes.placarFora! < antes.placarCasa!);
      const divisao = rival.conf === team.conf && rival.div === team.div;
      add({ tema: 'prox', rivalId: rival.id, q: perdeu
        ? `Na semana ${antes!.rodada}, ${rival.sigla} venceu vocês. É jogo de revanche?`
        : divisao ? `Próximo jogo é de divisão, contra ${rival.cidade} ${rival.nome}. Algum recado?`
        : variante(ctx, 'prox', [`O próximo adversário é ${rival.cidade} ${rival.nome}. Algum recado para eles?`, `${rival.sigla} na sequência. O que preocupa nesse time?`]), answers: [
        A('confident', `Recado dado: vamos ganhar de ${rival.sigla}. Pode escrever.`),
        A('humble', `Time muito bem treinado. Vamos estudar ${rival.sigla} a semana inteira.`),
        A('deflect', 'Ainda nem vi o filme deles. Hoje é dia de falar deste jogo.')] });
    }
  }

  // contrato e vestiário
  const contrato = meus.filter(p => p.contrato <= 1 && p.ovr >= 80 && !p.tag).sort((a, b) => b.ovr - a.ovr)[0];
  if (contrato && s.settings.fase === 'REG') add({ tema: `jog:contrato:${contrato.id}`, playerId: contrato.id, q: `${contrato.nome} está no último ano de contrato. Ele fica?`, answers: [
    A('praise_player', `Quero ${short(contrato.nome)} aqui por muitos anos. Vamos fazer de tudo para renovar.`),
    A('deflect', 'Contratos a gente trata internamente.'),
    A('call_out', 'Vai depender do que ele mostrar daqui até o fim do ano.')] });
  const insatisfeito = meus.filter(p => p.moral < 45 && p.ovr >= 74).sort((a, b) => a.moral - b.moral)[0];
  if (insatisfeito) add({ tema: `jog:insat:${insatisfeito.id}`, playerId: insatisfeito.id, q: `Dizem que ${insatisfeito.nome} está insatisfeito. Existe chance de troca?`, answers: [
    A('protect_player', 'Ele é parte importante disso aqui. Não está à venda.'),
    A('call_out', 'Quem não estiver feliz sabe onde fica a minha sala. Ninguém é maior que o time.'),
    A('deflect', 'Não comento rumor.')] });

  // noite do reencontro: um ex seu do outro lado
  const ree = reencontros(s, opp.id), rival = ree.jogadores[0] ?? ree.staff[0];
  if (rival) {
    const linhaEx = 'pos' in rival ? r.statDeltas[rival.id] : undefined, fez = linhaEx && Object.keys(linhaEx).length ? ` (${statLine(rival as Player, linhaEx)})` : '';
    add({ tema: `reenc:${rival.id}`, q: ctx.empate ? `${rival.nome}${fez} reencontrou vocês e ninguém venceu. Vocês se falaram depois do jogo?`
      : won ? `Vocês venceram ${rival.nome}${fez}, ${rival.magoa!.motivo} em ${rival.magoa!.ano}. O resultado prova que a decisão estava certa?`
      : `${rival.nome}${fez}, ${rival.magoa!.motivo} em ${rival.magoa!.ano}, venceu o ex-time. Vocês erraram ao deixar a saída acontecer?`, answers: [
      won || ctx.empate ? A('humble', 'Um jogo não julga uma decisão. Desejo sorte, menos contra a gente.') : A('accountability', 'A decisão foi minha, e hoje ela doeu. Assumo.'),
      A('credit_team', 'Prefiro falar de quem está no meu vestiário. Confio nesse grupo.'),
      won ? A('confident', 'Fizemos a escolha certa na época, e hoje deu para ver.') : A('challenge', 'Sabíamos da motivação do outro lado e não igualamos. Isso eu cobro.'),
      A('deflect', 'Isso é passado. Próxima.')] });
  }

  // ambiente
  if (r.casaId === team.id && r.publico && won && ctx.margin <= 7) add({ tema: 'publico', q: `${r.publico.toLocaleString('pt-BR')} torcedores e um jogo decidido no detalhe. A torcida empurrou?`, answers: [
    A('credit_team', 'Empurrou demais. Essa vitória é deles também.'),
    A('humble', 'Agradeço demais. Nossa obrigação é retribuir toda semana.'),
    A('confident', 'Com essa torcida, a nossa casa vai ser um inferno pra qualquer um.')] });
  if (/chuva|neve|vento/i.test(r.clima) && (my + against) <= 30) add({ tema: 'clima', q: `O clima (${r.clima.toLowerCase()}) mudou o plano de jogo?`, answers: [
    A('challenge', 'Sem desculpas. Os dois times jogaram no mesmo campo.'),
    A('accountability', 'Mudou, e eu demorei a ajustar.'),
    A('humble', ctx.empate ? 'Atrapalhou os dois lados igual. O placar mostra isso.' : `${won ? 'Nos adaptamos melhor' : `${opp.sigla} se adaptou melhor`}. Simples assim.`)] });

  return out;
}

export function buildPressQuestions(s: GameState, r: GameResult, rivalry: boolean, rng: Rng): { questions: PressQuestion[]; won: boolean; empate: boolean; my: number; against: number; opp: Team } {
  const home = r.casaId === s.userTeam;
  const my = home ? r.placarCasa : r.placarFora;
  const against = home ? r.placarFora : r.placarCasa;
  const team = s.teams.find(t => t.id === s.userTeam)!;
  const opp = s.teams.find(t => t.id === (home ? r.foraId : r.casaId))!;
  const mem = (s.imprensa ??= { n: 0, temas: {}, frases: {}, decl: [] });
  mem.n++;
  const meus = s.players.filter(p => p.teamId === team.id);
  const ctx: Ctx = {
    s, r, rng, mem, team, opp, won: my > against, empate: my === against, margin: Math.abs(my - against), my, against, rivalry,
    myBox: home ? r.rich.casa : r.rich.fora, oppBox: home ? r.rich.fora : r.rich.casa,
    tab: tabelaComSeeds(s), playoffs: s.settings.fase === 'PO',
    linhas: meus.map(p => ({ p, d: r.statDeltas[p.id] ?? {} })).filter(x => Object.keys(x.d).length),
  };
  const main = mainQuestion(ctx);
  const extra = rng.shuffle(contextQuestions(ctx));
  // prioridade: cobranças > perguntas sobre um jogador > o resto; sem dois temas do mesmo jogador
  const peso = (q: PressQuestion) => (q.tema?.startsWith('reenc:') ? 4 : q.tema?.startsWith('cobra:') ? 2 : 0) + (q.playerId ? 1 : 0);
  extra.sort((a, b) => peso(b) - peso(a));
  const escolhidas: PressQuestion[] = [];
  for (const q of [extra[0], ...rng.shuffle(extra.slice(1))]) {
    if (!q || escolhidas.length >= 3) continue;
    if (q.playerId && escolhidas.some(x => x.playerId === q.playerId)) continue;
    escolhidas.push(q);
  }
  const questions = [main, ...escolhidas];
  const reps = rng.shuffle([...REPORTERES]);
  questions.forEach((q, i) => {
    const n = nivelRelacao(relacaoDe(s, reps[i]));
    if (n !== 'neutra') { q.semAbertura = q.q; q.q = `${ABERTURA[n][(mem.n + i) % 3]} ${q.q}`; }
  });
  questions.forEach((q, i) => { q.reporter = reps[i]; if (q.tema) mem.temas[q.tema] = mem.n; });
  // memória enxuta: frases e temas muito antigos saem
  for (const k of Object.keys(mem.frases)) if (mem.n - mem.frases[k] > 20) delete mem.frases[k];
  for (const k of Object.keys(mem.temas)) if (mem.n - mem.temas[k] > 20) delete mem.temas[k];
  mem.decl = mem.decl.filter(d => mem.n - d.n <= 8);
  return { questions, won: ctx.won, empate: ctx.empate, my, against, opp };
}

/** Na escolha, cada pergunta ainda não respondida vira um botão. */
export const pressPicks = (qs: PressQuestion[], feitas: number[]): MessageAction[] =>
  qs.map((q, i) => ({ q, i })).filter(x => !feitas.includes(x.i)).map(({ q, i }) => ({ id: `press_pick_${i}`, label: q.q, kind: 'press_pick' as const, pick: i, reporter: q.reporter }));

/** Pergunta deixada sem resposta: vira manchete e, às vezes, custa alguma coisa. */
export function perguntaIgnorada(s: GameState, q: PressQuestion): string {
  const n = nivelRelacao(relacaoDe(s, q.reporter)), autor = (q.reporter ?? '').split(',')[0];
  const antes = s.teams.find(t => t.id === s.userTeam)!.reputacao;
  const txt = textoIgnorada(s, q);
  lembrarReporter(s, q.reporter, 'ignorada');
  const team = s.teams.find(t => t.id === s.userTeam)!;
  if (n === 'proxima' && team.reputacao < antes) { team.reputacao = antes; return `${txt.replace(' Reputação −1.', '')} ${autor} preferiu não fazer alarde.`; }
  if (n === 'hostil' && team.reputacao === antes) { team.reputacao = clamp(team.reputacao - 1, 0, 100); return `${txt} ${autor} bateu na coluna: “sempre foge”. Reputação −1.`; }
  return txt;
}

function textoIgnorada(s: GameState, q: PressQuestion): string {
  const pergunta = q.semAbertura ?? q.q;
  const team = s.teams.find(t => t.id === s.userTeam)!;
  const p = q.playerId ? s.players.find(x => x.id === q.playerId) : undefined;
  const nome = p ? short(p.nome) : '';
  const tema = q.tema ?? '';
  const tec = `O técnico do ${team.sigla}`;
  if (tema.startsWith('cobra:')) { team.reputacao = clamp(team.reputacao - 1, 0, 100); return `${tec} encerrou a coletiva sem responder à cobrança sobre ${nome || 'o que disse semanas atrás'}. Reputação −1.`; }
  if (tema.startsWith('jog:insat:') && p) { p.moral = clamp(p.moral - 3, 25, 95); anotarMoral(s, p, -3, 'você evitou falar da insatisfação dele'); return `${tec} desviou da pergunta sobre a insatisfação de ${nome}. O jogador não gostou: moral −3.`; }
  if (tema.startsWith('jog:contrato:') && p) return `Sem resposta sobre o contrato de ${nome}: o silêncio do ${team.sigla} alimenta especulação.`;
  if (tema.startsWith('jog:les:') && p) return `${tec} não quis falar da lesão de ${nome}. Prazo de volta segue indefinido.`;
  if (tema.startsWith('jog:') && p) return `${tec} preferiu não comentar sobre ${nome}.`;
  if (tema.startsWith('main:')) return `${tec} evitou falar do jogo em si na coletiva.`;
  if (tema.startsWith('tabela')) return `${tec} não quis falar de playoffs nem de tabela.`;
  if (tema.startsWith('coord:')) return `${tec} não respondeu sobre o trabalho dos coordenadores.`;
  if (tema.startsWith('troca:')) return `${tec} não comentou a troca recente.`;
  if (tema === 'seq:d') return `${tec} não respondeu se o vestiário ainda acredita no trabalho dele depois da sequência de derrotas.`;
  if (tema === 'seq:v') return `${tec} não quis falar da sequência de vitórias. Superstição?`;
  if (tema === 'publico') return `${tec} não respondeu sobre a relação com a torcida.`;
  if (tema === 'prox') return `${tec} não quis falar do próximo adversário.`;
  return `${tec} deixou uma pergunta sem resposta: “${pergunta.length > 90 ? pergunta.slice(0, 88) + '…' : pergunta}”`;
}

/** O jogador citado responde nas redes: depende do que você fez com a pergunta e da moral dele. */
export function postRedes(s: GameState, q: PressQuestion, gatilho: 'ignorada' | PressResponse): string | null {
  const p = q.playerId ? s.players.find(x => x.id === q.playerId && x.teamId === s.userTeam) : undefined;
  if (!p) return null;
  const team = s.teams.find(t => t.id === s.userTeam)!;
  const handle = `@${short(p.nome).toLowerCase().replace(/[^a-z]/g, '')}${p.numero ?? ''}`;
  const h = [...p.id].reduce((a, c) => a + c.charCodeAt(0), s.imprensa?.n ?? 0);
  const um = <T,>(l: T[]) => l[h % l.length];
  let post: string | null = null;
  const tipo = personalidade(p);
  if (tipo === 'reservado' && h % 3) return null;          // quase não posta
  const lim = tipo === 'explosivo' ? 70 : 55;              // o explosivo reclama antes
  if (gatilho === 'ignorada') {
    if (!q.tema?.startsWith('jog:insat') && !q.tema?.startsWith('jog:contrato') && p.moral >= lim) return null;
    post = p.moral < lim
      ? um(['Engraçado como ninguém quer falar de mim quando a pergunta é sobre mim.', 'Silêncio também é resposta. Entendido.', 'Cada um sabe onde aperta o sapato. 🤐'])
      : um(['Foco no próximo jogo. O resto é barulho.', 'Meu agente cuida disso. Eu cuido do campo.']);
    if (p.moral < 50) team.quimica = clamp(team.quimica - 1, 0, 100);
  } else if (gatilho === 'call_out') {
    post = p.moral < 50
      ? um(['Eu sei o que eu entrego. Tem gente que precisa se olhar no espelho também.', 'Crítica em público, elogio em particular. Anotado.', 'Domingo a gente vê quem fala e quem faz.'])
      : um(['Ouvi o recado. Domingo eu respondo em campo.', 'Justo. Posso mais e vou entregar mais.']);
    if (p.moral < 45) team.quimica = clamp(team.quimica - 1, 0, 100);
  } else if (gatilho === 'praise_player' && p.moral >= 60) {
    post = um(['Grato pela confiança, coach. Isso é de todo mundo. 💪', 'Ainda tem muito mais vindo. Obrigado, coach.', 'É o trabalho da semana inteira aparecendo.']);
  } else if (gatilho === 'protect_player') {
    post = um(['Obrigado por segurar a barra, coach. Não vou decepcionar.', 'Quem está dentro sabe. Seguimos.']);
  }
  return post ? `${p.nome} (${handle}) nas redes: “${post}”` : null;
}

export const pressActions = (q: PressQuestion, step: number): MessageAction[] =>
  q.answers.map((a, i) => ({ id: `press_${step}_${i}`, label: a.label, kind: 'press_response', response: a.tone }));

/** Efeito de uma resposta. Devolve o texto do efeito. */
export function applyPressTone(s: GameState, q: PressQuestion, tone: PressResponse, won: boolean): string {
  const team = s.teams.find(t => t.id === s.userTeam)!;
  const antes = { moral: team.moral, rep: team.reputacao };
  const player = q.playerId ? s.players.find(p => p.id === q.playerId) : undefined;
  const jogaram = s.players.filter(p => p.teamId === s.userTeam && (p.status !== 'PS' && p.status !== 'IR') && p.stats.jogos > 0);
  const notas: string[] = [];
  const moralJogador = (p: Player | undefined, d: number) => {
    if (!p) return;
    const b = p.moral; p.moral = clamp(p.moral + d, 25, 95);
    if (p.moral !== b) {
      notas.push(`${short(p.nome)} ${p.moral > b ? '+' : ''}${p.moral - b} de moral`);
      anotarMoral(s, p, p.moral - b, `${TONE_LABEL[tone].toLowerCase()} na coletiva`);
    }
  };
  const t = (dm: number, dr: number, dq: number) => {
    team.moral = clamp(team.moral + dm, 25, 95);
    team.reputacao = clamp(team.reputacao + dr, 0, 100);
    team.quimica = clamp(team.quimica + dq, 0, 100);
  };
  // a imprensa anota o que você disse (para cobrar depois)
  if (s.imprensa && q.tema) s.imprensa.decl.push({ n: s.imprensa.n, temporada: s.settings.temporada, tema: q.tema, tone, playerId: q.playerId });
  switch (tone) {
    case 'accountability': t(2, 1, 1); break;
    case 'credit_team': t(1, 0, 2); for (const p of jogaram) p.moral = clamp(p.moral + 1, 25, 95); notas.push(`+1 de moral em quem jogou`); break;
    case 'challenge':
      if (won) t(-2, 0, -2); else t(1, 0, -1);
      for (const p of jogaram) p.moral = clamp(p.moral - 1, 25, 95); notas.push(`−1 de moral em quem jogou`); break;
    case 'praise_player': t(1, 0, 1); moralJogador(player, 6); break;
    case 'call_out': t(won ? -1 : 2, 0, -3); moralJogador(player, -8); break;
    case 'protect_player': t(0, -1, 2); moralJogador(player, 5); break;
    case 'confident':
      t(3, 0, 0);
      if (q.rivalId) {
        s.pressPromise = { teamId: q.rivalId, season: s.settings.temporada };
        notas.push(`promessa de vitória sobre ${s.teams.find(x => x.id === q.rivalId)?.sigla}: cumprir vale reputação, falhar custa caro`);
      } else if (q.tema?.startsWith('tabela')) notas.push('a imprensa vai lembrar dessa garantia');
      else t(0, 1, 0);
      break;
    case 'humble': t(0, 1, 1); break;
    case 'deflect': if (team.reputacao > 40) t(0, -1, 0); notas.push('a imprensa não gostou da evasiva'); break;
  }
  const sg = (v: number) => (v > 0 ? `+${v}` : String(v));
  const fx = [
    team.moral !== antes.moral && `clima do grupo ${sg(team.moral - antes.moral)}`,
    team.reputacao !== antes.rep && `reputação ${sg(team.reputacao - antes.rep)}`,
    ...notas,
  ].filter(Boolean);
  return fx.length ? fx.join(' · ') : 'sem efeito';
}

/** No jogo contra o rival que você prometeu vencer, a promessa é cobrada. */
export function resolvePressPromise(s: GameState, r: GameResult): string | null {
  const pr = s.pressPromise;
  if (!pr) return null;
  if (pr.season !== s.settings.temporada) { s.pressPromise = undefined; return null; }
  const rivalId = r.casaId === s.userTeam ? r.foraId : r.casaId;
  if (rivalId !== pr.teamId) return null;
  s.pressPromise = undefined;
  const team = s.teams.find(t => t.id === s.userTeam)!;
  const my = r.casaId === s.userTeam ? r.placarCasa : r.placarFora;
  const against = r.casaId === s.userTeam ? r.placarFora : r.placarCasa;
  const sigla = s.teams.find(t => t.id === rivalId)?.sigla ?? '';
  if (my > against) {
    team.reputacao = clamp(team.reputacao + 2, 0, 100); team.moral = clamp(team.moral + 2, 25, 95);
    return `Promessa cumprida: você garantiu a vitória sobre ${sigla} e entregou. Reputação +2, moral +2.`;
  }
  if (my === against) {
    team.reputacao = clamp(team.reputacao - 1, 0, 100);
    return `Promessa pela metade: você garantiu a vitória sobre ${sigla} e empatou. Reputação −1.`;
  }
  team.reputacao = clamp(team.reputacao - 3, 0, 100); team.moral = clamp(team.moral - 3, 25, 95);
  return `Promessa quebrada: você garantiu a vitória sobre ${sigla} e perdeu. Reputação −3, moral −3.`;
}

