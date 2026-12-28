/**
 * Holdout de verdade: o jogador mal pago falta ao camp e aos jogos, perde moral e treino toda semana.
 * Termina com extensão, troca ou quando ele se apresenta contrariado (semana 8) para não perder o ano.
 */
import { lideresDe, notaVestiario } from './vestiario';
import { anotarMoral } from './termometro';
import type { GameState, Player } from './types';
import type { Rng } from './rng';
import { clamp } from './rng';
import { calcExpectations, franchiseTagValue, makeContract, noTopo, novatoHoje } from './contracts';
import { ofertaIA } from './season';
import { capHitOf, capUsed, fmtM, marketValue, pushNews, teamById } from './season';
import { addEvento } from './eventos';
import { notify } from './messaging';

/** Semana da temporada regular em que quem ainda está em holdout se apresenta. */
export const HOLDOUT_LIMITE = 8;

/** Semanas de holdout já cumpridas nesta temporada. */
export const semanasHoldout = (p: Player) => p.holdoutSemanas ?? 0;

/** Jogador em impasse contratual: holdout (falta a tudo) ou hold-in (vai, mas não treina). */
export const emImpasse = (p: Player) => !!(p.holdout || p.holdin);
export const tipoImpasse = (p: Player): 'holdout' | 'holdin' | null => p.holdout ? 'holdout' : p.holdin ? 'holdin' : null;

/** Começa um impasse: estrelas de ponta (OVR 86+) costumam fazer holdout; o resto, hold-in (mais comum na NFL atual). */
export function iniciarImpasse(s: GameState, p: Player, forcarHoldout = false, soHoldin = false) {
  let h = 0; for (const c of p.id + s.settings.temporada) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const holdout = forcarHoldout || (!soHoldin && p.ovr >= 86 && h % 3 !== 0);
  p.holdout = holdout; p.holdin = !holdout; p.holdoutSemanas = 0; p.multasImpasse = 0;
}

/** Encerra o impasse e guarda no histórico do jogador como terminou. */
export function encerrarImpasse(s: GameState, p: Player, fim: string) {
  const tipo = tipoImpasse(p);
  if (!tipo) return;
  (p.impasses ??= []).push({ temporada: s.settings.temporada, tipo, semanas: p.holdoutSemanas ?? 0, multas: Math.round((p.multasImpasse ?? 0) * 100) / 100, fim });
  p.holdout = false; p.holdin = false; p.multasImpasse = 0; p.declaracao = undefined;
}

/** Time da IA estende o jogador em impasse, se couber no cap. */
export function aiEncerraHoldout(s: GameState, p: Player): boolean {
  const t = teamById(s, p.teamId!);
  const exp = calcExpectations(p, s.settings.inflacao);
  const cheio = Math.round(marketValue(p, s.settings.inflacao) * 1.04 * 10) / 10;
  const anos = clamp(exp.anos, 2, 5);
  const livre = s.settings.cap - capUsed(s, t.id) + capHitOf(p);
  const pedida = noTopo({ years: anos, base: cheio, bonus: Math.round(cheio * anos * 0.1 * 10) / 10, structure: exp.structure }, p, s.settings.cap), base = pedida.base;
  let novo = makeContract(ofertaIA(s, p, { years: anos, base, bonus: Math.round(base * anos * 0.1 * 10) / 10, structure: exp.structure }, livre));
  // sem espaço: contrato longo e backloaded, com cap hit baixo no 1º ano (como os times apertados fazem)
  if (novo.capHits[0] > livre) novo = makeContract({ years: 5, base, bonus: Math.round(base * 0.5 * 10) / 10, structure: 'BACK' });
  if (novo.capHits[0] > livre) return false;
  const tipo = tipoImpasse(p);
  p.contract = novo; p.contrato = novo.years; p.salario = novo.capHits[0]; p.incentivo = undefined;
  encerrarImpasse(s, p, `extensão com ${t.sigla} (${fmtM(base)}/ano × ${novo.years})`);
  p.moral = clamp(p.moral + 15, 25, 95);
  addEvento(p, s.settings.temporada, `Encerra ${tipo === 'holdin' ? 'hold-in' : 'holdout'} e estende com ${t.sigla} · ${fmtM(base)}/ano por ${novo.years} anos`);
  return true;
}

/** Offseason: a maioria dos times da IA resolve o impasse antes do camp (como na NFL, poucos chegam à temporada). */
export function aiResolverHoldouts(s: GameState, rng: Rng) {
  const feitos: string[] = [];
  for (const p of s.players) {
    if (!emImpasse(p) || !p.teamId || p.teamId === s.userTeam || !rng.chance(0.75)) continue;
    const t = p.teamId;
    if (aiEncerraHoldout(s, p)) feitos.push(`${p.nome} (${teamById(s, t).sigla})`);
  }
  if (feitos.length) pushNews(s, 'HOLDOUT', `Fim de impasse: ${feitos.slice(0, 3).join(', ')}${feitos.length > 3 ? ` e mais ${feitos.length - 3}` : ''} ${feitos.length === 1 ? 'assina' : 'assinam'} extensão antes do camp.`);
}

/** Multa semanal do holdout (só no seu time): no camp, multa fixa; na temporada, o jogador perde o cheque do jogo (1/17 do salário).
 *  Multar devolve dinheiro ao caixa, mas azeda a relação com o agente (atrito pesa na próxima negociação). Perdoar só cria metade do atrito.
 *  Hold-in não é multado (ele está presente), mas o atrito cresce devagar. */
export function multarHoldout(s: GameState, p: Player) {
  if (p.holdin) { p.atrito = clamp((p.atrito ?? 0) + 1, 0, 40); return; }
  const valor = s.settings.fase === 'REG' ? Math.round(p.salario / 17 * 100) / 100 : 0.5;
  if (p.multaPerdoada) { p.atrito = clamp((p.atrito ?? 0) + 2, 0, 40); return; }
  const t = teamById(s, s.userTeam);
  t.dinheiro = Math.round((t.dinheiro + valor) * 100) / 100;
  p.multas = Math.round(((p.multas ?? 0) + valor) * 100) / 100;
  p.multasImpasse = Math.round(((p.multasImpasse ?? 0) + valor) * 100) / 100;
  p.atrito = clamp((p.atrito ?? 0) + 5, 0, 40);
}

/* ---------- moral do vestiário ---------- */

const semImpasse = (s: GameState, teamId: string) => s.players.filter(x => x.teamId === teamId && x.status !== 'PS' && !emImpasse(x));
/** Líderes do vestiário: veteranos (29+), 3+ anos no clube, bons e de moral alta. Até 3. */
export const lideresVestiario = (s: GameState, teamId: string): Player[] => lideresDe(semImpasse(s, teamId));

/** O número do vestiário de um time, sem quem está em impasse. */
export function vestiario(s: GameState, teamId: string): number {
  const t = s.teams.find(x => x.id === teamId);
  return t ? notaVestiario(t, semImpasse(s, teamId)) : 60;
}

export type NivelVestiario = 'unido' | 'estavel' | 'dividido';
export const nivelVestiario = (v: number): NivelVestiario => (v >= 70 ? 'unido' : v >= 50 ? 'estavel' : 'dividido');
export const VESTIARIO_TXT: Record<NivelVestiario, { label: string; cor: string; desc: string }> = {
  unido: { label: 'Unido', cor: 'var(--color-grass)', desc: 'Elenco compra o discurso do clube: defender a estrutura salarial rende o dobro e impasses não contagiam.' },
  estavel: { label: 'Estável', cor: 'var(--color-gold)', desc: 'Sem crises. As respostas à imprensa têm o efeito normal.' },
  dividido: { label: 'Dividido', cor: 'var(--color-blood)', desc: 'Tratamento especial pesa em dobro, e cada semana de holdout tira moral de outros titulares (2 líderes ou mais seguram esse contágio).' },
};

/** Pontos de felicidade que o atrito com o agente tira da negociação. */
export const penalidadeAtrito = (p: Player) => Math.round((p.atrito ?? 0) / 4);

/** Efeito semanal (camp e temporada regular): moral cai, IA tenta resolver, quem passa do limite volta.
 *  Holdout: −3 de moral, não treina nem joga. Hold-in: −1 de moral, joga mas não treina. */
export function semanaDeHoldout(s: GameState, rng: Rng) {
  const fase = s.settings.fase;
  if (fase !== 'PRE' && fase !== 'REG') return;
  const voltaram: string[] = [];
  for (const p of s.players) {
    if (!emImpasse(p) || !p.teamId) continue;
    const hin = !!p.holdin;
    const nome = hin ? 'hold-in' : 'holdout';
    p.holdoutSemanas = semanasHoldout(p) + 1;
    p.moral = clamp(p.moral - (hin ? 1 : 3), 15, 95);
    const user = p.teamId === s.userTeam;
    if (user) multarHoldout(s, p);
    // a IA resolve rápido: estende quem cabe no cap
    if (!user && rng.chance(hin ? 0.4 : 0.55) && aiEncerraHoldout(s, p)) {
      if (!hin) pushNews(s, 'HOLDOUT', `${p.nome} (${p.pos}, ${teamById(s, p.teamId).sigla}) encerra o holdout após ${p.holdoutSemanas} semana(s) com contrato novo.`);
      continue;
    }
    if (fase === 'REG' && s.settings.semana >= HOLDOUT_LIMITE) {
      const semanas = p.holdoutSemanas;
      encerrarImpasse(s, p, 'voltou sem acordo');
      const antesMoral = p.moral;
      p.moral = Math.min(p.moral, hin ? 40 : 30);
      if (p.moral < antesMoral) anotarMoral(s, p, p.moral - antesMoral, `${hin ? 'hold-in' : 'holdout'} acabou sem acordo`);
      addEvento(p, s.settings.temporada, `Encerra o ${nome} sem acordo (${semanas} semanas)`);
      if (!hin) voltaram.push(`${p.nome} (${teamById(s, p.teamId).sigla})`);
      if (user) notify(s, {
        category: 'front_office', sender: 'Agente de ' + p.nome, senderIcon: '🧾', priority: 'normal',
        subject: hin ? `${p.nome} volta a treinar, sem acordo` : `${p.nome} se apresenta, contrariado`,
        body: `Depois de ${semanas} semanas de ${nome}, ${p.nome} ${hin ? 'volta a treinar com o time' : 'volta para não perder a temporada'}. A moral está em ${p.moral} e ele deve testar o mercado no fim do contrato se nada mudar.`,
        availableActions: [{ id: 'goto_neg', label: 'Negociar', kind: 'goto', screen: 'negociacoes' }],
      });
      continue;
    }
    if (user) declaracaoNaImprensa(s, p);
    // vestiário dividido: o impasse contagia os titulares mal pagos
    if (user && !hin && vestiario(s, s.userTeam) < 50 && lideresVestiario(s, s.userTeam).length < 2) {
      for (const x of s.players.filter(y => y.teamId === s.userTeam && y.id !== p.id && y.ovr >= 72 && !emImpasse(y)).slice(0, 6)) x.moral = clamp(x.moral - 1, 15, 99);
    }
    if (user && (p.holdoutSemanas === 1 || p.holdoutSemanas % 3 === 0)) notify(s, {
      category: 'front_office', sender: 'Agente de ' + p.nome, senderIcon: '🧾', priority: hin ? 'normal' : 'urgent',
      subject: `${p.nome} segue em ${nome} (${p.holdoutSemanas} sem.)`,
      body: hin
        ? `${p.nome} (${p.pos}, OVR ${p.ovr}) vai ao CT e joga, mas não treina até ter um contrato novo: não evolui e a moral cai 1 por semana. Sem acordo, volta a treinar na semana ${HOLDOUT_LIMITE}.`
        : `${p.nome} (${p.pos}, OVR ${p.ovr}) não treina nem joga até ter um contrato novo. Moral ${p.moral} e caindo 3 por semana; sem acordo, ele só se apresenta na semana ${HOLDOUT_LIMITE}. Extensão ou troca encerram o impasse.`,
      availableActions: [{ id: 'goto_neg', label: 'Negociar extensão', kind: 'goto', screen: 'negociacoes' }],
    });
  }
  if (voltaram.length) pushNews(s, 'HOLDOUT', `Sem acordo, ${voltaram.slice(0, 3).join(', ')}${voltaram.length > 3 ? ` e mais ${voltaram.length - 3}` : ''} ${voltaram.length === 1 ? 'se apresenta' : 'se apresentam'} para não perder o ano.`);
}

/* ---------- imprensa durante o impasse ---------- */

const FALAS_HOLDOUT = [
  (n: string, t: string) => `"${n} fez a parte dele em campo. Agora é a vez do ${t}." — agente de ${n}`,
  (n: string) => `"Não é sobre dinheiro, é sobre respeito." — ${n}, em entrevista`,
  (n: string, t: string) => `"Ele treina por conta própria e estará pronto no dia em que o ${t} levar isso a sério." — agente de ${n}`,
  (n: string) => `"Outros times já ligaram perguntando por ${n}." — agente, a jornalistas`,
];
const FALAS_HOLDIN = [
  (n: string) => `"${n} está aqui e comprometido, mas precisa de segurança para o futuro." — agente`,
  (n: string, t: string) => `"Amo o ${t}, mas não vou arriscar uma lesão sem contrato." — ${n}`,
  (n: string) => `"Ele vai jogar no domingo. O resto depende do clube." — agente de ${n}`,
];

/** Na 2ª e 5ª semana de impasse (usuário), o jogador ou o agente fala à imprensa e espera uma resposta. */
function declaracaoNaImprensa(s: GameState, p: Player) {
  // resposta não dada na semana anterior conta como ignorada
  if (p.declaracao && p.declaracao.semana < s.settings.semana) { p.declaracao = undefined; p.atrito = (p.atrito ?? 0) + 1; }
  const sem = p.holdoutSemanas ?? 0;
  if (sem !== 2 && sem !== 5) return;
  const falas = p.holdin ? FALAS_HOLDIN : FALAS_HOLDOUT;
  let h = 0; for (const c of p.id + sem) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const texto = falas[h % falas.length](p.nome, teamById(s, p.teamId!).sigla);
  p.declaracao = { semana: s.settings.semana, texto };
  pushNews(s, 'IMPRENSA', texto);
  notify(s, {
    category: 'front_office', sender: 'Assessoria de imprensa', senderIcon: '🎙️', priority: 'normal',
    subject: `${p.nome} fala sobre o impasse`,
    body: `${texto}\n\nComo o clube responde? Defender a posição do clube aumenta o atrito com o agente mas fortalece o vestiário; ceder em público acalma o jogador mas o elenco nota. Sem resposta até a próxima semana, conta como ignorar.`,
    availableActions: [{ id: 'goto_neg', label: 'Responder', kind: 'goto', screen: 'negociacoes' }],
  });
}

export type RespostaImprensa = 'defender' | 'ceder' | 'ignorar';
export function responderImprensa(s: GameState, playerId: string, r: RespostaImprensa): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId && x.teamId === s.userTeam);
  if (!p?.declaracao) return { ok: false, msg: 'Não há declaração para responder.' };
  p.declaracao = undefined;
  const elenco = s.players.filter(x => x.teamId === s.userTeam && x.id !== p.id);
  const nivel = nivelVestiario(vestiario(s, s.userTeam));
  if (r === 'defender') {
    const ganho = nivel === 'unido' ? 2 : nivel === 'dividido' ? 0 : 1;
    p.atrito = (p.atrito ?? 0) + 3;
    for (const x of elenco) x.moral = clamp(x.moral + ganho, 15, 99);
    pushNews(s, 'IMPRENSA', `${teamById(s, s.userTeam).sigla} responde: "Temos uma estrutura salarial e ela vale para todos." ${ganho ? 'O vestiário apoia' : 'O vestiário dividido não se convence'}; o agente de ${p.nome} não gostou.`);
    return { ok: true, msg: `Você defendeu o clube: elenco ${ganho ? `+${ganho}` : '±0'} de moral (vestiário ${VESTIARIO_TXT[nivel].label.toLowerCase()}), atrito com o agente +3.` };
  }
  if (r === 'ceder') {
    const perda = nivel === 'dividido' ? 2 : nivel === 'unido' ? 0 : 1;
    p.atrito = Math.max(0, (p.atrito ?? 0) - 4);
    p.moral = clamp(p.moral + 6, 15, 99);
    for (const x of elenco) x.moral = clamp(x.moral - perda, 15, 99);
    pushNews(s, 'IMPRENSA', `${teamById(s, s.userTeam).sigla} sobre ${p.nome}: "É um jogador fundamental e vamos encontrar um acordo." ${perda ? 'O vestiário nota o tratamento especial.' : 'O elenco, unido, entende.'}`);
    return { ok: true, msg: `Você cedeu em público: ${p.nome} +6 de moral, atrito −4; elenco ${perda ? `−${perda}` : '±0'} de moral (vestiário ${VESTIARIO_TXT[nivel].label.toLowerCase()}).` };
  }
  p.atrito = (p.atrito ?? 0) + 1;
  return { ok: true, msg: `Sem comentários. O agente de ${p.nome} esperava resposta (atrito +1).` };
}

/* ---------- pacto anti-impasse ---------- */

/** Bônus pago nesta temporada: 35% da diferença entre o mercado e o salário atual. */
export function valorPacto(s: GameState, p: Player): number {
  return Math.max(0.5, Math.round((marketValue(p, s.settings.inflacao) - p.salario) * 0.35 * 10) / 10);
}

export function podePacto(s: GameState, p: Player): boolean {
  return p.teamId === s.userTeam && !p.tag && !novatoHoje(s, p) && p.pacto == null && p.contrato >= 1 && p.contrato <= 2 && !!p.contract && marketValue(p, s.settings.inflacao) > p.salario;
}

/** Paga um bônus agora; o jogador encerra o impasse e não entra em outro até o fim do contrato. */
export function fazerPacto(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId);
  if (!p || !podePacto(s, p)) return { ok: false, msg: 'Pacto indisponível para este jogador.' };
  const v = valorPacto(s, p);
  const livre = s.settings.cap - capUsed(s, s.userTeam);
  if (v > livre) return { ok: false, msg: `Cap insuficiente: o pacto custa ${fmtM(v)} e restam ${fmtM(Math.max(0, Math.round(livre * 10) / 10))}.` };
  p.contract!.capHits[0] = Math.round((p.contract!.capHits[0] + v) * 10) / 10;
  p.salario = p.contract!.capHits[0];
  p.pacto = s.settings.temporada + p.contrato - (s.settings.fase === 'OFF' ? 0 : 1);
  const estava = tipoImpasse(p);
  if (estava) encerrarImpasse(s, p, `pacto (bônus de ${fmtM(v)})`);
  p.declaracao = undefined;
  p.moral = clamp(p.moral + 4, 15, 99);
  p.atrito = Math.max(0, (p.atrito ?? 0) - 2);
  addEvento(p, s.settings.temporada, `Pacto com o clube: bônus de ${fmtM(v)}, sem impasse até ${p.pacto}`);
  return { ok: true, msg: `${p.nome} aceita o pacto: ${fmtM(v)} de bônus agora${estava ? `, fim do ${estava}` : ''} e nenhum impasse até ${p.pacto}. A renovação fica para o fim do contrato.` };
}

/* ---------- prováveis tags da IA (para trocar antes do deadline) ---------- */

/** Estrela em último ano que o time da IA tende a segurar com a tag (mesma regra de aiFranchiseTags, sem sorteio). */
export function provaveisTagsIA(s: GameState): { p: Player; teamId: string; valor: number }[] {
  const out: { p: Player; teamId: string; valor: number }[] = [];
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    const saindo = s.players.filter(p => p.teamId === t.id && p.contrato === 1);
    const alvo = saindo.filter(p => !p.tag && p.ovr >= 84 && p.idade <= 30 && !tagSeguida(s, p) && p.pos !== 'K' && p.pos !== 'P')
      .sort((a, b) => b.ovr - a.ovr)[0];
    if (!alvo) continue;
    const valor = valorTag(s, alvo);
    const livre = s.settings.cap - capUsed(s, t.id) + saindo.reduce((sum, p) => sum + capHitOf(p), 0);
    if (valor > livre * 0.8) continue;
    out.push({ p: alvo, teamId: t.id, valor });
  }
  return out.sort((a, b) => b.p.ovr - a.p.ovr);
}

/* ---------- franchise tag: custo, risco de holdout e tags da IA ---------- */

/** Recebeu a tag na temporada anterior (a 2ª tag seguida custa 120% do salário anterior, como na NFL). */
export const tagSeguida = (s: GameState, p: Player) => (p.tagAnos ?? []).includes(s.settings.temporada - 1);

/** Valor da tag para este jogador: média dos top 5 da posição, ou 120% do salário atual se for tag repetida. */
export function valorTag(s: GameState, p: Player): number {
  const base = franchiseTagValue(p.pos, s.players);
  return tagSeguida(s, p) ? Math.max(base, Math.round(p.salario * 1.2 * 10) / 10) : base;
}

/** Tag de transição: média dos 10 maiores salários (≈ 82% da franchise), sem compensação se outro time levar. */
export function valorTransicao(s: GameState, p: Player): number {
  return Math.round(valorTag(s, p) * 0.82 * 10) / 10;
}

export type RiscoTag = 'baixo' | 'medio' | 'alto';
/** Risco de o jogador taggeado faltar ao camp: tag repetida = alto; estrela jovem que queria contrato longo = médio. */
export function riscoTag(s: GameState, p: Player): { nivel: RiscoTag; motivo: string } {
  if (tagSeguida(s, p)) return { nivel: 'alto', motivo: 'segunda tag seguida: ele quer segurança de longo prazo' };
  const mercado = marketValue(p, s.settings.inflacao);
  if (p.ovr >= 84 && p.idade <= 28 && mercado >= valorTag(s, p) * 0.9) return { nivel: 'medio', motivo: 'estrela jovem que queria um contrato longo' };
  return { nivel: 'baixo', motivo: '1 ano bem pago costuma bastar' };
}

/** Marca a tag no jogador: guarda a temporada, aplica a perda de moral e o risco de holdout. */
export function registrarTag(s: GameState, p: Player) {
  const r = riscoTag(s, p);
  (p.tagAnos ??= []).push(s.settings.temporada);
  p.moral = clamp(p.moral - (r.nivel === 'alto' ? 12 : r.nivel === 'medio' ? 6 : 2), 15, 95);
  anotarMoral(s, p, -(r.nivel === 'alto' ? 12 : r.nivel === 'medio' ? 6 : 2), 'recebeu a franchise tag');
  p.tagRisco = r.nivel;
}

/** Início do camp: taggeados insatisfeitos faltam (alto = sempre, médio = metade das vezes). */
export function holdoutsDeTag(s: GameState) {
  const nomes: string[] = [];
  for (const p of s.players) {
    const r = p.tagRisco;
    p.tagRisco = undefined;
    if (!p.teamId || emImpasse(p) || p.contrato !== 1 || !r || r === 'baixo') continue;
    let h = 0; for (const c of p.id + s.settings.temporada) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    if (r === 'medio' && h % 2 === 0) continue;
    iniciarImpasse(s, p, true);
    nomes.push(`${p.nome} (${teamById(s, p.teamId).sigla})`);
    addEvento(p, s.settings.temporada, 'Falta ao camp em protesto contra a franchise tag');
    if (p.teamId === s.userTeam) notify(s, {
      category: 'front_office', sender: 'Agente de ' + p.nome, senderIcon: '🧾', priority: 'urgent',
      subject: `${p.nome} não se apresenta ao camp`,
      body: `Insatisfeito com a franchise tag, ${p.nome} faltou ao camp e não joga até ter um contrato longo. Uma extensão encerra o holdout; sem acordo, ele volta na semana ${HOLDOUT_LIMITE}.`,
      availableActions: [{ id: 'goto_neg', label: 'Negociar extensão', kind: 'goto', screen: 'negociacoes' }],
    });
  }
  if (nomes.length) pushNews(s, 'HOLDOUT', `Contra a franchise tag: ${nomes.slice(0, 3).join(', ')}${nomes.length > 3 ? ` e mais ${nomes.length - 3}` : ''} não ${nomes.length === 1 ? 'se apresenta' : 'se apresentam'} ao camp.`);
}

/** Fim da temporada: cada time da IA pode taggear a melhor estrela com contrato acabando (antes do mercado abrir). */
export function aiFranchiseTags(s: GameState, rng: Rng) {
  const lista: { id: string; teamId: string; valor: number }[] = [];
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    const saindo = s.players.filter(p => p.teamId === t.id && p.contrato === 1);
    const alvo = saindo.filter(p => !p.tag && p.ovr >= 84 && p.idade <= 30 && !tagSeguida(s, p) && p.pos !== 'K' && p.pos !== 'P')
      .sort((a, b) => b.ovr - a.ovr)[0];
    if (!alvo || !rng.chance(0.6)) continue;
    const valor = valorTag(s, alvo);
    const livre = s.settings.cap - capUsed(s, t.id) + saindo.reduce((sum, p) => sum + capHitOf(p), 0);
    if (valor > livre * 0.8) continue;
    alvo.tag = true;
    registrarTag(s, alvo);
    lista.push({ id: alvo.id, teamId: t.id, valor });
  }
  s.tagsIA = { temporada: s.settings.temporada, lista };
  if (lista.length) {
    const nomes = lista.slice(0, 4).map(x => { const p = s.players.find(y => y.id === x.id)!; return `${p.nome} (${p.pos}, ${teamById(s, x.teamId).sigla}, ${fmtM(x.valor)})`; });
    pushNews(s, 'FRANCHISE TAG', `${lista.length} estrela(s) saem da classe de free agents pela tag: ${nomes.join('; ')}${lista.length > 4 ? '…' : ''}.`);
  }
}
