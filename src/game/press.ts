import { sobrenome } from './nome';
/**
 * Coletiva pós-jogo: três perguntas por entrevista, montadas a partir do que
 * aconteceu na partida (destaques, erros, lesões, sequência, próximo rival...).
 * Cada resposta tem um tom com efeito próprio no vestiário, na reputação e,
 * quando cita alguém, na moral daquele jogador.
 */
import type { GameResult, GameState, Message, MessageAction, Player, PressResponse, Team } from './types';
import { clamp, type Rng } from './rng';

export interface PressAnswer { tone: PressResponse; label: string }
export interface PressQuestion { q: string; answers: PressAnswer[]; playerId?: string; rivalId?: string }

export const TONE_LABEL: Record<PressResponse, string> = {
  accountability: 'Assumir', credit_team: 'Elogiar o grupo', challenge: 'Cobrar',
  praise_player: 'Elogiar o jogador', call_out: 'Expor o jogador', protect_player: 'Blindar o jogador',
  confident: 'Confiante', humble: 'Humilde', deflect: 'Desconversar',
};

const short = (n: string) => sobrenome(n);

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

/** Pergunta principal, sobre o resultado em si. */
function mainQuestion(ctx: Ctx, rng: Rng): PressQuestion {
  const { won, margin, opp, rivalry, myBox, oppBox, my, against } = ctx;
  const A = (tone: PressResponse, label: string): PressAnswer => ({ tone, label });
  if (rivalry) return rng.pick([
    { q: `O que esse resultado contra ${opp.sigla} representa para o vestiário?`, answers: [
      A('accountability', 'Clássico é responsabilidade minha. O resultado, seja qual for, passa por mim.'),
      A('credit_team', 'O elenco entendeu o tamanho do jogo e se entregou do primeiro ao último snap.'),
      A(won ? 'confident' : 'challenge', won ? 'A divisão passa por aqui. Eles sabem disso agora.' : 'Ninguém aqui aceita perder esse jogo. Vamos cobrar.'),
      A('humble', `${opp.cidade} tem um grande time. Rivalidade se respeita.`)] },
    { q: `A rivalidade com ${opp.cidade} ${opp.nome} voltou a pesar. Como avalia a resposta do time?`, answers: [
      A('credit_team', 'O grupo jogou com o coração. Tenho orgulho deles.'),
      A('challenge', 'Emoção demais atrapalhou. Faltou cabeça fria em momentos-chave.'),
      A('deflect', 'É mais um jogo na tabela. Próxima semana tem outro.')] },
  ]);
  if (!won && margin <= 7) return rng.pick([
    { q: `Faltaram ${margin} ponto${margin > 1 ? 's' : ''}. O que faltou no fim?`, answers: [
      A('accountability', 'A decisão final passa por mim. Vou rever como conduzi os minutos decisivos.'),
      A('credit_team', 'O grupo lutou até o último segundo. Não tenho do que reclamar do esforço.'),
      A('challenge', 'Execução. Vamos treinar terceiras descidas e fim de jogo até cansar.'),
      A('deflect', 'A bola quica pra um lado ou pro outro. Hoje não quicou pra gente.')] },
    { q: 'Foi problema de execução ou de decisão nesta derrota?', answers: [
      A('accountability', 'Decisão. E as decisões são minhas.'),
      A('challenge', 'Execução. O plano estava certo, faltou fazer em campo.'),
      A('humble', `Os dois, e ${opp.sigla} mereceu. Jogaram melhor nos detalhes.`)] },
  ]);
  if (!won && margin >= 20) return rng.pick([
    { q: 'Como recuperar a confiança depois de uma atuação tão difícil?', answers: [
      A('accountability', 'Eu preciso preparar melhor o time. Essa derrota é minha.'),
      A('credit_team', 'Esse grupo tem caráter. Vamos virar a página juntos.'),
      A('challenge', 'Com trabalho. Vai ser uma semana dura de treino, e todo mundo sabe disso.'),
      A('deflect', 'Não vou fazer análise a quente. Amanhã a gente revê o filme.')] },
    { q: `Vocês sofreram ${against} pontos. Existe risco de mudanças no time titular?`, answers: [
      A('challenge', 'Ninguém tem vaga garantida. Quem treinar melhor joga.'),
      A('accountability', 'A primeira mudança tem que ser em mim, na preparação.'),
      A('deflect', 'Decisões de elenco eu discuto com o elenco, não aqui.')] },
  ]);
  if (won && myBox.tos === 0) return { q: 'Nenhum turnover hoje. Isso foi prioridade no plano de jogo?', answers: [
    A('accountability', 'Foi a primeira coisa que coloquei no quadro esta semana.'),
    A('credit_team', 'Os jogadores protegeram a bola como se fosse ouro. Mérito deles.'),
    A('challenge', 'Bom, mas ainda deixamos pontos em campo. Dá pra jogar melhor.')] };
  if (myBox.tos >= 3 || oppBox.tos >= 3) return { q: `${myBox.tos} turnovers seus, ${oppBox.tos} deles. Como avalia a segurança da bola?`, answers: [
    A(myBox.tos >= 3 ? 'accountability' : 'credit_team', myBox.tos >= 3 ? 'Inaceitável, e começa por mim. Vamos treinar isso todo dia.' : 'A defesa foi atrás da bola o jogo inteiro. Isso é treino.'),
    A('challenge', 'Quem não cuidar da bola vai assistir do banco.'),
    A('deflect', 'Turnover é parte do jogo. Faz parte.')] };
  if (my + against >= 58) return { q: `${my + against} pontos no jogo. Satisfeito com a defesa?`, answers: [
    A('accountability', 'Não. Preciso ajustar melhor durante o jogo.'),
    A('credit_team', won ? 'O ataque carregou a gente hoje. A defesa vai responder.' : 'O ataque fez a parte dele; a defesa vai se levantar.'),
    A('challenge', 'Coberturas, tackles, tudo. Vamos corrigir.')] };
  if (won) return rng.pick([
    { q: 'Qual foi o principal fator para essa vitória?', answers: [
      A('credit_team', 'Os jogadores. Executaram o plano do começo ao fim.'),
      A('accountability', 'A preparação da semana. A comissão técnica acertou o plano.'),
      A('confident', 'Somos um time melhor do que muita gente acha. Isso é só o começo.'),
      A('humble', `Vitória difícil. ${opp.sigla} nos deu muito trabalho.`)] },
    { q: 'O que mais te agradou na atuação do grupo?', answers: [
      A('credit_team', 'A entrega. Ninguém tirou o pé.'),
      A('challenge', 'Gostei do resultado, não de tudo. Tem muito a corrigir.'),
      A('humble', 'A vitória. O resto a gente vê no filme.')] },
  ]);
  return rng.pick([
    { q: 'Qual a prioridade para corrigir o desempenho?', answers: [
      A('accountability', 'Começa pela minha preparação. Depois, o resto.'),
      A('challenge', 'Execução, disciplina e tackles. Vai ser uma semana pesada.'),
      A('credit_team', 'Manter o grupo unido. Com união, o resto vem.'),
      A('deflect', 'Ainda preciso rever o jogo antes de falar em correção.')] },
    { q: 'Que mensagem você deixa para a torcida depois dessa derrota?', answers: [
      A('accountability', 'Peço desculpas. Eles merecem mais e vão ter.'),
      A('confident', 'Confiem. Esse time vai brigar até o fim.'),
      A('humble', 'Respeito total. Vamos trabalhar para dar outra alegria.')] },
  ]);
}

interface Ctx {
  s: GameState; r: GameResult; team: Team; opp: Team; won: boolean; margin: number; my: number; against: number;
  rivalry: boolean; myBox: { tos: number }; oppBox: { tos: number };
}

/** Perguntas que só fazem sentido em certas situações. */
function contextQuestions(ctx: Ctx): PressQuestion[] {
  const { s, r, team, opp, won, against } = ctx;
  const A = (tone: PressResponse, label: string): PressAnswer => ({ tone, label });
  const out: PressQuestion[] = [];
  const meus = s.players.filter(p => p.teamId === team.id);
  const linhas = meus.map(p => ({ p, d: r.statDeltas[p.id] ?? {} })).filter(x => Object.keys(x.d).length);
  linhas.sort((a, b) => gameScore(b.d) - gameScore(a.d));

  const astro = linhas[0];
  if (astro && gameScore(astro.d) >= 12) out.push({ playerId: astro.p.id,
    q: `${astro.p.nome} terminou com ${statLine(astro.p, astro.d)}. Ele é o melhor ${astro.p.pos} da liga hoje?`,
    answers: [
      A('praise_player', `Pra mim, sem discussão. ${short(astro.p.nome)} é especial e o mundo está vendo.`),
      A('credit_team', `Ele brilhou, mas ninguém faz isso sozinho. A linha e o sistema merecem crédito.`),
      A('humble', 'Ainda tem muito a provar. Gosto do caminho, mas é uma temporada longa.')] });

  const qb = linhas.find(x => x.p.pos === 'QB' && (x.d.int ?? 0) >= 2);
  if (qb) out.push({ playerId: qb.p.id,
    q: `${qb.p.nome} lançou ${qb.d.int} interceptações. A posição dele está em risco?`,
    answers: [
      A('protect_player', `Zero risco. ${short(qb.p.nome)} é o nosso quarterback e ponto.`),
      A('call_out', 'Interceptação custa jogo. Ele sabe que precisa ser melhor, e eu também sei.'),
      A('deflect', 'Não vou discutir depth chart na coletiva.')] });

  const k = linhas.find(x => x.p.pos === 'K' && (x.d.fgT ?? 0) - (x.d.fgM ?? 0) >= 2);
  if (k) out.push({ playerId: k.p.id,
    q: `${k.p.nome} errou ${(k.d.fgT ?? 0) - (k.d.fgM ?? 0)} field goals. Vocês vão procurar outro kicker?`,
    answers: [
      A('protect_player', 'Ele ganhou muitos jogos pra gente. Um dia ruim não muda isso.'),
      A('call_out', 'Vamos olhar o mercado, sim. Ponto fácil não pode ficar no campo.'),
      A('deflect', 'Vamos avaliar tudo durante a semana.')] });

  const calouro = linhas.find(x => x.p.rookie && gameScore(x.d) >= 6 && x.p.id !== astro?.p.id);
  if (calouro) out.push({ playerId: calouro.p.id,
    q: `O calouro ${calouro.p.nome} ganhou espaço hoje. Ele está pronto para ser titular?`,
    answers: [
      A('praise_player', 'Está pronto. Trabalha como veterano e merece mais snaps.'),
      A('protect_player', 'Vamos com calma. Não quero colocar peso demais num garoto.'),
      A('humble', 'Foi um bom jogo. Agora precisa repetir toda semana.')] });

  const lesionado = r.lesoes.filter(l => l.teamId === team.id).sort((a, b) => b.semanas - a.semanas)[0];
  if (lesionado && lesionado.semanas >= 2) out.push({ playerId: lesionado.playerId,
    q: `${lesionado.nome} deve ficar fora por ${lesionado.semanas} semanas (${lesionado.tipo.toLowerCase()}). Como o time se vira sem ele?`,
    answers: [
      A('confident', 'O próximo da fila está pronto. É para isso que montamos um elenco.'),
      A('protect_player', `Primeiro a saúde dele. ${short(lesionado.nome)} volta quando estiver 100%.`),
      A('humble', 'Dói perder um jogador desse nível. Vamos precisar de todo mundo.')] });

  const prox = s.matches.find(m => !m.jogada && m.fase !== 'PRE' && (m.casa === team.id || m.fora === team.id));
  if (prox) {
    const rival = s.teams.find(t => t.id === (prox.casa === team.id ? prox.fora : prox.casa))!;
    out.push({ rivalId: rival.id,
      q: `O próximo adversário é ${rival.cidade} ${rival.nome}. Algum recado para eles?`,
      answers: [
        A('confident', `Recado dado: vamos ganhar de ${rival.sigla}. Pode escrever.`),
        A('humble', `Time muito bem treinado. Vamos estudar ${rival.sigla} a semana inteira.`),
        A('deflect', 'Ainda nem vi o filme deles. Hoje é dia de falar deste jogo.')] });
  }

  const seq = streak(s);
  if (seq >= 3) out.push({ q: `São ${seq} vitórias seguidas. O time já é candidato ao título?`, answers: [
    A('confident', 'Somos. Ninguém quer enfrentar a gente agora.'),
    A('humble', 'Um jogo de cada vez. Título se ganha em fevereiro.'),
    A('credit_team', 'O grupo está jogando por um objetivo comum. Isso é o que me deixa feliz.')] });
  if (seq <= -3) out.push({ q: `São ${-seq} derrotas seguidas. Você teme pelo seu cargo?`, answers: [
    A('accountability', 'Eu sou cobrado por resultado e aceito isso. Vou trabalhar para mudar.'),
    A('confident', 'Não. Sei o que estamos construindo e vamos sair dessa.'),
    A('deflect', 'Essa pergunta é para a diretoria.')] });

  if (s.settings.fase === 'REG' && s.settings.semana >= 12) {
    const faltam = s.matches.filter(m => !m.jogada && m.fase === 'REG' && (m.casa === team.id || m.fora === team.id)).length;
    if (faltam > 0) out.push({ q: `Faltam ${faltam} jogo${faltam > 1 ? 's' : ''} na temporada regular. Esse time vai aos playoffs?`, answers: [
      A('confident', 'Vai. E quem estiver lá vai ter que passar pela gente.'),
      A('humble', 'Depende só de nós. Vamos fazer a nossa parte.'),
      A('deflect', 'Não olho tabela. Olho o próximo jogo.')] });
  }

  if (against <= 13) out.push({ q: `A defesa segurou ${opp.sigla} em ${against} pontos. Mérito de quem?`, answers: [
    A('credit_team', 'Dos onze em campo e da comissão defensiva. Trabalho coletivo puro.'),
    A('accountability', 'O plano defensivo foi muito bem desenhado pela comissão. Eu só assinei embaixo.'),
    A('challenge', 'Bom jogo, mas ainda cedemos jogadas grandes. Dá para fechar mais.')] });
  if (against >= 35) out.push({ q: `${against} pontos sofridos. A comissão defensiva corre risco?`, answers: [
    A('accountability', 'A defesa é responsabilidade minha também. Ninguém vai pagar sozinho.'),
    A('challenge', 'Todo mundo está sendo avaliado. Inclusive a comissão.'),
    A('deflect', 'Não vou expor ninguém da comissão em público.')] });

  const contrato = meus.filter(p => p.contrato <= 1 && p.ovr >= 80 && !p.tag).sort((a, b) => b.ovr - a.ovr)[0];
  if (contrato) out.push({ playerId: contrato.id,
    q: `${contrato.nome} está no último ano de contrato. Ele fica?`,
    answers: [
      A('praise_player', `Quero ${short(contrato.nome)} aqui por muitos anos. Vamos fazer de tudo para renovar.`),
      A('deflect', 'Contratos a gente trata internamente.'),
      A('call_out', 'Vai depender do que ele mostrar daqui até o fim do ano.')] });

  const insatisfeito = meus.filter(p => p.moral < 45 && p.ovr >= 74).sort((a, b) => a.moral - b.moral)[0];
  if (insatisfeito) out.push({ playerId: insatisfeito.id,
    q: `Dizem que ${insatisfeito.nome} está insatisfeito. Existe chance de troca?`,
    answers: [
      A('protect_player', `Ele é parte importante disso aqui. Não está à venda.`),
      A('call_out', 'Quem não estiver feliz sabe onde fica a minha sala. Ninguém é maior que o time.'),
      A('deflect', 'Não comento rumor.')] });

  if (r.casaId === team.id && r.publico) out.push({ q: `${r.publico.toLocaleString('pt-BR')} torcedores no estádio hoje. Qual foi o peso deles?`, answers: [
    A('credit_team', won ? 'Enorme. Essa vitória é deles também.' : 'Eles empurraram até o fim. Merecem um time à altura.'),
    A('humble', 'Agradeço demais. Nossa obrigação é retribuir.'),
    A('confident', 'Com essa torcida, a nossa casa vai ser um inferno pra qualquer um.')] });

  if (/chuva|neve|vento|frio/i.test(r.clima)) out.push({ q: `O clima (${r.clima.toLowerCase()}) atrapalhou o plano de jogo?`, answers: [
    A('challenge', 'Sem desculpas. Os dois times jogaram no mesmo campo.'),
    A('deflect', 'Um pouco, mas não vou culpar o tempo.'),
    A('humble', `${opp.sigla} se adaptou melhor${won ? ' no começo, depois a gente ajustou' : ''}.`)] });

  return out;
}

export function buildPressQuestions(s: GameState, r: GameResult, rivalry: boolean, rng: Rng): { questions: PressQuestion[]; won: boolean; my: number; against: number; opp: Team } {
  const home = r.casaId === s.userTeam;
  const my = home ? r.placarCasa : r.placarFora;
  const against = home ? r.placarFora : r.placarCasa;
  const team = s.teams.find(t => t.id === s.userTeam)!;
  const opp = s.teams.find(t => t.id === (home ? r.foraId : r.casaId))!;
  const ctx: Ctx = {
    s, r, team, opp, won: my > against, margin: Math.abs(my - against), my, against, rivalry,
    myBox: home ? r.rich.casa : r.rich.fora, oppBox: home ? r.rich.fora : r.rich.casa,
  };
  const extra = rng.shuffle(contextQuestions(ctx));
  // perguntas sobre um jogador específico têm prioridade: é o que a imprensa quer saber
  extra.sort((a, b) => Number(!!b.playerId) - Number(!!a.playerId));
  const escolhidas = [extra[0], ...rng.shuffle(extra.slice(1)).slice(0, 1)].filter(Boolean);
  return { questions: [mainQuestion(ctx, rng), ...escolhidas], won: ctx.won, my, against, opp };
}

export const pressActions = (q: PressQuestion, step: number): MessageAction[] =>
  q.answers.map((a, i) => ({ id: `press_${step}_${i}`, label: a.label, kind: 'press_response', response: a.tone }));

/** Efeito de uma resposta. Devolve o texto do efeito. */
export function applyPressTone(s: GameState, q: PressQuestion, tone: PressResponse, won: boolean): string {
  const team = s.teams.find(t => t.id === s.userTeam)!;
  const antes = { moral: team.moral, rep: team.reputacao, quim: team.quimica };
  const player = q.playerId ? s.players.find(p => p.id === q.playerId) : undefined;
  const jogaram = s.players.filter(p => p.teamId === s.userTeam && (p.status !== 'PS' && p.status !== 'IR') && p.stats.jogos > 0);
  const notas: string[] = [];
  const moralJogador = (p: Player | undefined, d: number) => {
    if (!p) return;
    const b = p.moral; p.moral = clamp(p.moral + d, 25, 95);
    if (p.moral !== b) notas.push(`${short(p.nome)} ${p.moral > b ? '+' : ''}${p.moral - b} de moral`);
  };
  const t = (dm: number, dr: number, dq: number) => {
    team.moral = clamp(team.moral + dm, 25, 95);
    team.reputacao = clamp(team.reputacao + dr, 0, 100);
    team.quimica = clamp(team.quimica + dq, 0, 100);
  };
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
      } else t(0, 1, 0);
      break;
    case 'humble': t(0, 1, 1); break;
    case 'deflect': if (team.reputacao > 40) t(0, -1, 0); notas.push('a imprensa não gostou da evasiva'); break;
  }
  const sg = (v: number) => (v > 0 ? `+${v}` : String(v));
  const fx = [
    team.moral !== antes.moral && `moral ${sg(team.moral - antes.moral)}`,
    team.quimica !== antes.quim && `química ${sg(team.quimica - antes.quim)}`,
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
  team.reputacao = clamp(team.reputacao - 3, 0, 100); team.moral = clamp(team.moral - 3, 25, 95);
  return `Promessa quebrada: você garantiu a vitória sobre ${sigla} e perdeu. Reputação −3, moral −3.`;
}

export type { Message };
