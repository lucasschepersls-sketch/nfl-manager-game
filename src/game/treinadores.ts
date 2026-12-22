/** Mentor que se aposenta pode virar treinador da posição na sua comissão. */
import type { GameState, Player, Staff, StaffRole } from './types';
import type { Rng } from './rng';
import { staffMarketValue } from './negotiations';
import { adjustReputation } from './franchise';
import { notify, publishNews } from './messaging';
import { personalidade } from './personalidade';

export const MAX_TREINADORES = 2;
export const CUSTO_TREINADOR = 1;
export interface TreinadorPosicao { playerId: string; nome: string; pos: Player['pos']; teamId: string; desde: number; bonus: number }

export const treinadores = (s: GameState) => (s.treinadores ?? []).filter(t => t.teamId === s.userTeam);
/** Multiplicador do treino para jovens (até 24 anos) da posição. */
export function bonusTreinador(s: GameState, p: Player): number {
  if (p.idade > 24 || p.teamId !== s.userTeam) return 1;
  return 1 + (treinadores(s).find(t => t.pos === p.pos)?.bonus ?? 0);
}

/** Na aposentadoria de quem já foi mentor no seu time: ele se oferece para a comissão. */
export function oferecerTreinador(s: GameState, p: Player) {
  if (p.teamId !== s.userTeam || s.coachFired) return;
  if (!s.jaMentor?.includes(p.id) && !s.mentorias?.some(m => m.mentor === p.id)) return;
  const bonus = personalidade(p) === 'lider' ? 0.3 : 0.2;
  (s.propostasTreinador ??= []).push({ playerId: p.id, nome: p.nome, pos: p.pos, teamId: s.userTeam, desde: s.settings.temporada + 1, bonus });
  notify(s, {
    category: 'front_office', sender: p.nome, senderIcon: '🎓', priority: 'normal',
    subject: `${p.nome} se aposenta e quer ser treinador`,
    body: `${p.nome} pendurou as chuteiras depois de orientar os jovens do elenco e quer continuar no clube como treinador de ${p.pos}.\n\n`
      + `• Contratar: $${CUSTO_TREINADOR.toFixed(1)}M agora e a cada temporada. Os ${p.pos} de até 24 anos evoluem ${Math.round(bonus * 100)}% mais nos treinos.\n• Agradecer: ele segue a vida longe do futebol.\n\nO limite é de ${MAX_TREINADORES} treinadores, um por posição. A resposta vale até a pré-temporada.`,
    dataPayload: { treinador: p.id },
    availableActions: [
      { id: 'tr_sim', label: `Contratar ($${CUSTO_TREINADOR.toFixed(1)}M)`, kind: 'treinador', playerId: p.id, segurar: true },
      { id: 'tr_nao', label: 'Agradecer', kind: 'treinador', playerId: p.id, segurar: false },
    ],
  });
}

function encerrar(s: GameState, pid: string, fim: string) {
  s.propostasTreinador = (s.propostasTreinador ?? []).filter(x => x.playerId !== pid);
  const m = s.messages.find(x => x.dataPayload?.treinador === pid && x.availableActions?.length);
  if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${fim}`; }
}

export function responderTreinador(s: GameState, pid: string, contratar: boolean): { ok: boolean; msg: string } {
  const p = (s.propostasTreinador ?? []).find(x => x.playerId === pid && x.teamId === s.userTeam);
  if (!p) return { ok: false, msg: 'Essa proposta já se encerrou.' };
  if (!contratar) { encerrar(s, pid, 'Você agradeceu, e ele seguiu a vida.'); return { ok: true, msg: `${p.nome} se despede do clube.` }; }
  const atuais = treinadores(s), t = s.teams.find(x => x.id === s.userTeam)!;
  if (atuais.some(x => x.pos === p.pos)) return { ok: false, msg: `Você já tem um treinador de ${p.pos}. Dispense-o em Comissão antes.` };
  if (atuais.length >= MAX_TREINADORES) return { ok: false, msg: `O limite é de ${MAX_TREINADORES} treinadores. Dispense um em Comissão antes.` };
  if (t.dinheiro < CUSTO_TREINADOR) return { ok: false, msg: 'Caixa insuficiente.' };
  t.dinheiro = Math.round((t.dinheiro - CUSTO_TREINADOR) * 100) / 100;
  (s.treinadores ??= []).push(p);
  const msg = `${p.nome} é o novo treinador de ${p.pos}: jovens da posição evoluem +${Math.round(p.bonus * 100)}%.`;
  encerrar(s, pid, msg);
  publishNews(s, 'COMISSÃO', `${p.nome} troca a camisa pela prancheta e vira treinador de ${p.pos} do ${t.sigla}.`, { teamIds: [t.id] });
  return { ok: true, msg };
}
export function dispensarTreinador(s: GameState, pid: string): { ok: boolean; msg: string } {
  const t = treinadores(s).find(x => x.playerId === pid);
  if (!t) return { ok: false, msg: 'Esse treinador já saiu.' };
  s.treinadores = s.treinadores!.filter(x => x !== t);
  return { ok: true, msg: `${t.nome} deixou a comissão.` };
}

/** Pré-temporada: propostas vencem e os treinadores contratados em anos anteriores recebem. */
export function virarAnoTreinadores(s: GameState) {
  vencerConvite(s);
  for (const x of [...(s.propostasTreinador ?? [])]) encerrar(s, x.playerId, 'Sem resposta até a pré-temporada, ele aceitou outra vida.');
  const t = s.teams.find(x => x.id === s.userTeam)!;
  s.treinadores = treinadores(s);   // quem ficou em um clube anterior não acompanha você
  const n = s.treinadores.filter(x => x.desde < s.settings.temporada).length;
  t.dinheiro = Math.round((t.dinheiro - n * CUSTO_TREINADOR) * 100) / 100;
}

/* ---------- evolução, convites e árvore ---------- */
export interface RamoArvore { id: string; nome: string; cargo: string; teamId: string; ano: number }
const OFENSIVAS = ['QB', 'RB', 'WR', 'TE', 'OL'], DEFENSIVAS = ['DL', 'LB', 'CB', 'S'];
export const cargoDe = (t: Pick<TreinadorPosicao, 'pos'>): StaffRole | null => OFENSIVAS.includes(t.pos) ? 'Coordenador Ofensivo' : DEFENSIVAS.includes(t.pos) ? 'Coordenador Defensivo' : null;
/** Temporadas completas na comissão. */
export const temporadasDe = (s: GameState, t: TreinadorPosicao) => Math.max(0, s.settings.temporada - t.desde + (s.settings.fase === 'OFF' ? 1 : 0));
export const nivelComoCoord = (t: TreinadorPosicao) => 2 + (t.bonus >= 0.3 ? 1 : 0) + (t.bonus >= 0.4 ? 1 : 0);
export const podePromover = (s: GameState, t: TreinadorPosicao) => !!cargoDe(t) && s.settings.fase === 'OFF' && temporadasDe(s, t) >= 2;
export const registrarRamo = (s: GameState, r: RamoArvore) => { s.arvore = [...(s.arvore ?? []).filter(x => x.id !== r.id), r].slice(-20); };

function virarCoordenador(s: GameState, t: TreinadorPosicao, teamId: string): Staff {
  const funcao = cargoDe(t)!, nivel = nivelComoCoord(t);
  const novo: Staff = { id: `tp${t.playerId}`, teamId, nome: t.nome, funcao, nivel, experiencia: temporadasDe(s, t), salario: staffMarketValue(nivel, 2), bonus: 0, contrato: 3, moral: 80 };
  s.staff = s.staff.filter(x => !(x.teamId === teamId && x.funcao === funcao) && x.id !== novo.id);
  s.staff.push(novo);
  s.treinadores = (s.treinadores ?? []).filter(x => x.playerId !== t.playerId);
  registrarRamo(s, { id: novo.id, nome: t.nome, cargo: `treinador de ${t.pos}`, teamId: s.userTeam, ano: s.settings.temporada });
  return novo;
}
function encerrarConvite(s: GameState, pid: string, fim: string) {
  s.conviteTreinador = undefined;
  const m = s.messages.find(x => x.dataPayload?.convite === pid && x.availableActions?.length);
  if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${fim}`; }
}

export function promoverTreinador(s: GameState, pid: string): { ok: boolean; msg: string } {
  const t = treinadores(s).find(x => x.playerId === pid);
  if (!t) return { ok: false, msg: 'Esse treinador já saiu.' };
  if (!podePromover(s, t)) return { ok: false, msg: 'A promoção é feita na offseason, depois de 2 temporadas na comissão.' };
  const atual = s.staff.find(x => x.teamId === s.userTeam && x.funcao === cargoDe(t)), time = s.teams.find(x => x.id === s.userTeam)!;
  const multa = atual ? Math.round(atual.salario * Math.max(0, atual.contrato) * 0.5 * 10) / 10 : 0;
  if (time.dinheiro < multa) return { ok: false, msg: `Caixa insuficiente para a rescisão de ${atual!.nome} ($${multa.toFixed(1)}M).` };
  time.dinheiro = Math.round((time.dinheiro - multa) * 100) / 100;
  const novo = virarCoordenador(s, t, s.userTeam);
  const msg = `${t.nome} é o novo ${novo.funcao.toLowerCase()} (${'★'.repeat(novo.nivel)})${atual ? `, no lugar de ${atual.nome}` : ''}${multa ? `. Rescisão paga: $${multa.toFixed(1)}M` : ''}.`;
  if (s.conviteTreinador?.playerId === pid) encerrarConvite(s, pid, msg);
  publishNews(s, 'COMISSÃO', msg, { teamIds: [s.userTeam] });
  return { ok: true, msg };
}
export function liberarTreinador(s: GameState, pid: string): { ok: boolean; msg: string } {
  const c = s.conviteTreinador, t = treinadores(s).find(x => x.playerId === pid);
  if (!c || c.playerId !== pid || !t) return { ok: false, msg: 'Esse convite já se encerrou.' };
  const novo = virarCoordenador(s, t, c.teamId), sig = s.teams.find(x => x.id === c.teamId)!.sigla;
  adjustReputation(s, s.userTeam, 2);
  const msg = `${t.nome} vira ${novo.funcao.toLowerCase()} do ${sig}. Formar técnicos rende reputação +2.`;
  encerrarConvite(s, pid, msg);
  publishNews(s, 'COMISSÃO', msg, { teamIds: [s.userTeam, c.teamId] });
  return { ok: true, msg };
}

/** Fim da temporada: quem fez a posição evoluir melhora; depois de 2 temporadas, rivais aparecem. */
export function evoluirTreinadores(s: GameState, rng: Rng) {
  for (const t of treinadores(s)) {
    if (t.desde > s.settings.temporada) continue;
    const ganho = (s.trainingState.log ?? []).filter(l => l.pos === t.pos).reduce((a, l) => a + l.ovrPara - l.ovrDe, 0);
    if (t.bonus < 0.4 && rng.chance(Math.min(0.9, 0.35 + ganho * 0.1))) t.bonus = Math.round((t.bonus + 0.05) * 100) / 100;
    const cargo = cargoDe(t);
    if (!cargo || s.conviteTreinador || s.settings.temporada - t.desde + 1 < 2 || !rng.chance(0.35)) continue;
    // o rival com o coordenador mais fraco daquela função
    const alvo = s.staff.filter(x => x.teamId && x.teamId !== s.userTeam && x.funcao === cargo && x.nivel <= nivelComoCoord(t)).sort((a, b) => a.nivel - b.nivel || a.id.localeCompare(b.id))[0];
    if (!alvo) continue;
    const time = s.teams.find(x => x.id === alvo.teamId)!;
    s.conviteTreinador = { playerId: t.playerId, teamId: time.id };
    notify(s, {
      category: 'job', sender: 'Diretoria', senderIcon: '🌳', priority: 'normal',
      subject: `${time.sigla} quer ${t.nome} como coordenador`,
      body: `O ${time.cidade} ${time.nome} oferece a ${t.nome}, seu treinador de ${t.pos}, o cargo de ${cargo.toLowerCase()}.\n\n• Promover aqui: ele assume a função no seu time com ${'★'.repeat(nivelComoCoord(t))}. Você paga a rescisão do atual.\n• Liberar: ele segue para o ${time.sigla} e a sua reputação sobe 2.\n\nSem resposta até a pré-temporada, ele aceita o convite.`,
      dataPayload: { convite: t.playerId },
      availableActions: [{ id: 'tr_prom', label: 'Promover aqui', kind: 'treinador', playerId: t.playerId }, { id: 'tr_lib', label: 'Liberar', kind: 'treinador', playerId: t.playerId }],
    });
  }
}
/** Pré-temporada: convite sem resposta vira saída. */
export function vencerConvite(s: GameState) {
  const c = s.conviteTreinador;
  if (c && !liberarTreinador(s, c.playerId).ok) encerrarConvite(s, c.playerId, 'O convite se encerrou.');
}
/** Onde está cada nome formado por você. */
export const arvoreAtual = (s: GameState) => (s.arvore ?? []).map(r => { const m = s.staff.find(x => x.id === r.id && x.teamId); return { ...r, hoje: m ? { teamId: m.teamId, cargo: m.funcao, nivel: m.nivel } : null }; }).reverse();
