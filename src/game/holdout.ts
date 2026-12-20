/**
 * Holdout de verdade: o jogador mal pago falta ao camp e aos jogos, perde moral e treino toda semana.
 * Termina com extensão, troca ou quando ele se apresenta contrariado (semana 8) para não perder o ano.
 */
import type { GameState, Player } from './types';
import type { Rng } from './rng';
import { clamp } from './rng';
import { calcExpectations, franchiseTagValue, makeContract } from './contracts';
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
  p.holdout = false; p.holdin = false; p.multasImpasse = 0;
}

/** Time da IA estende o jogador em impasse, se couber no cap. */
export function aiEncerraHoldout(s: GameState, p: Player): boolean {
  const t = teamById(s, p.teamId!);
  const exp = calcExpectations(p, s.settings.inflacao);
  const base = Math.round(marketValue(p, s.settings.inflacao) * 1.04 * 10) / 10;
  const anos = clamp(exp.anos, 2, 5);
  const livre = s.settings.cap - capUsed(s, t.id) + capHitOf(p);
  let novo = makeContract(ofertaIA(s, { years: anos, base, bonus: Math.round(base * anos * 0.1 * 10) / 10, structure: exp.structure }, livre));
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
  if (feitos.length) pushNews(s, 'HOLDOUT', `Fim de impasse: ${feitos.slice(0, 3).join(', ')}${feitos.length > 3 ? ` e mais ${feitos.length - 3}` : ''} assinam extensão antes do camp.`);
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
      p.moral = Math.min(p.moral, hin ? 40 : 30);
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
    if (user && (p.holdoutSemanas === 1 || p.holdoutSemanas % 3 === 0)) notify(s, {
      category: 'front_office', sender: 'Agente de ' + p.nome, senderIcon: '🧾', priority: hin ? 'normal' : 'urgent',
      subject: `${p.nome} segue em ${nome} (${p.holdoutSemanas} sem.)`,
      body: hin
        ? `${p.nome} (${p.pos}, OVR ${p.ovr}) vai ao CT e joga, mas não treina até ter um contrato novo: não evolui e a moral cai 1 por semana. Sem acordo, volta a treinar na semana ${HOLDOUT_LIMITE}.`
        : `${p.nome} (${p.pos}, OVR ${p.ovr}) não treina nem joga até ter um contrato novo. Moral ${p.moral} e caindo 3 por semana; sem acordo, ele só se apresenta na semana ${HOLDOUT_LIMITE}. Extensão ou troca encerram o impasse.`,
      availableActions: [{ id: 'goto_neg', label: 'Negociar extensão', kind: 'goto', screen: 'negociacoes' }],
    });
  }
  if (voltaram.length) pushNews(s, 'HOLDOUT', `Sem acordo, ${voltaram.slice(0, 3).join(', ')}${voltaram.length > 3 ? ` e mais ${voltaram.length - 3}` : ''} se apresentam para não perder o ano.`);
}

/* ---------- franchise tag: custo, risco de holdout e tags da IA ---------- */

/** Recebeu a tag na temporada anterior (a 2ª tag seguida custa 120% do salário anterior, como na NFL). */
export const tagSeguida = (s: GameState, p: Player) => (p.tagAnos ?? []).includes(s.settings.temporada - 1);

/** Valor da tag para este jogador: média dos top 5 da posição, ou 120% do salário atual se for tag repetida. */
export function valorTag(s: GameState, p: Player): number {
  const base = franchiseTagValue(p.pos, s.players);
  return tagSeguida(s, p) ? Math.max(base, Math.round(p.salario * 1.2 * 10) / 10) : base;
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
  if (nomes.length) pushNews(s, 'HOLDOUT', `Contra a franchise tag: ${nomes.slice(0, 3).join(', ')} não se apresentam ao camp.`);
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
