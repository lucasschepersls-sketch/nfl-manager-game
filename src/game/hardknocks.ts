/**
 * Hard Knocks: a cada verão, um time abre o training camp para as câmeras.
 * Ficam de fora quem estreia técnico e quem apareceu nas últimas oito edições; ter ido aos playoffs não livra ninguém.
 */
import type { GameState, GameResult } from './types';
import { notify, publishNews } from './messaging';
import { playersOf, teamById, teamStrength } from './season';
import { mexerHumor } from './dono';
import { Rng, clamp } from './rng';

export interface HardKnocks { ano: number; teamId: string; /** sua escolha: portas abertas ou só o obrigatório */ aberto?: boolean }
/** Edições reais de training camp (2026 já anunciada). */
const REAIS: [number, string][] = [[2018, 'cle'], [2019, 'lv'], [2020, 'lac'], [2020, 'lar'], [2021, 'dal'], [2022, 'det'], [2023, 'nyj'], [2024, 'chi'], [2025, 'buf']];
const CARENCIA = 8, PRESSAO_ATE = 4;

/** Técnico no primeiro ano no clube: o do fim da temporada passada era outro. */
const estreante = (s: GameState, id: string) => { const u = s.historico?.[id]?.seasons.find(x => x.temporada === s.settings.temporada - 1), t = s.staff.find(x => x.teamId === id && x.funcao === 'Técnico Principal'); return !!u?.coach && u.coach !== '—' && !!t && u.coach !== t.nome; };
export function elegiveis(s: GameState): string[] {
  const ano = s.settings.temporada, foi = new Set([...REAIS, ...(s.hardKnocksAnos ?? [])].filter(([a]) => a < ano && ano - a <= CARENCIA).map(x => x[1]));
  return s.teams.map(t => t.id).filter(id => !foi.has(id) && !estreante(s, id));
}

/** Abertura do camp: escolhe o time do ano. */
export function escolherHardKnocks(s: GameState) {
  const ano = s.settings.temporada; if (s.hardKnocks?.ano === ano) return;
  const l = elegiveis(s); if (!l.length) return;
  const rng = new Rng(ano * 7919 + Math.round(s.teams.reduce((a, t) => a + Math.abs(t.dinheiro) * 100, 0)) % 1000003);
  // atrai quem é forte e popular; o seu time entra com peso dobrado
  const peso = (id: string) => (1 + Math.max(0, teamStrength(s, id) - 70) / 8 + teamById(s, id).reputacao / 50) * (id === s.userTeam ? 2 : 1);
  let r = rng.f(0, l.reduce((a, id) => a + peso(id), 0)), teamId = l[l.length - 1];
  for (const id of l) { r -= peso(id); if (r <= 0) { teamId = id; break; } }
  if (ano === 2026) teamId = 'sea';
  s.hardKnocks = { ano, teamId }; s.hardKnocksAnos = [...(s.hardKnocksAnos ?? []), [ano, teamId] as [number, string]].slice(-12);
  const t = teamById(s, teamId);
  publishNews(s, 'HARD KNOCKS', `${t.cidade} ${t.nome} é o time do documentário Hard Knocks de ${ano}: as câmeras acompanham o training camp.`, { teamIds: [teamId] });
  if (teamId !== s.userTeam) return;
  notify(s, { category: 'media', priority: 'normal', sender: 'NFL Films', senderIcon: '🎥', subject: 'Seu time é o Hard Knocks deste ano',
    body: `As câmeras chegam com o training camp. Quanto você quer mostrar?\n\n• Abrir as portas: +2 de reputação e $2M. Até a semana ${PRESSAO_ATE}, cada vitória rende +1 de moral, e cada derrota custa 2 de moral e irrita o dono.\n• Só o obrigatório: +1 de reputação, sem pressão extra.\n\nSem resposta, vale o obrigatório.`,
    dataPayload: { hardknocks: 1 }, availableActions: [{ id: 'hk_abrir', label: 'Abrir as portas', kind: 'camp' }, { id: 'hk_minimo', label: 'Só o obrigatório', kind: 'camp' }] });
}

export function responderHardKnocks(s: GameState, id: string): { ok: boolean; msg: string } {
  const h = s.hardKnocks;
  if (!h || h.ano !== s.settings.temporada || h.teamId !== s.userTeam || h.aberto != null || s.settings.fase !== 'PRE') return { ok: false, msg: 'Esse assunto já se encerrou.' };
  const t = teamById(s, s.userTeam); h.aberto = id === 'hk_abrir';
  t.reputacao = Math.min(100, t.reputacao + (h.aberto ? 2 : 1)); if (h.aberto) t.dinheiro = Math.round((t.dinheiro + 2) * 100) / 100;
  const txt = h.aberto ? 'Portas abertas: +2 de reputação e $2M. O país vai cobrar o começo da temporada.' : 'Só o obrigatório: +1 de reputação e nenhuma pressão extra.';
  const m = s.messages.find(x => x.dataPayload?.hardknocks && x.availableActions?.length); if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${txt}`; }
  return { ok: true, msg: txt };
}

/** Um episódio por semana de pré-temporada: um jovem vira o personagem. */
export function episodioHardKnocks(s: GameState, rng: Rng) {
  const h = s.hardKnocks, { temporada, semana } = s.settings; if (!h || h.ano !== temporada) return;
  const t = teamById(s, h.teamId), l = playersOf(s, h.teamId).filter(p => p.idade <= 25 && !p.lesao && !p.holdout && p.status !== 'IR');
  if (l.length) {
    const p = rng.pick(l); p.moral = Math.min(95, p.moral + 4);
    publishNews(s, 'HARD KNOCKS', `${rng.pick([`${p.nome} (${p.pos}, ${t.sigla}) rouba a cena no episódio da semana com a briga por espaço no elenco.`, `A rotina de ${p.nome} (${p.pos}, ${t.sigla}) emociona no episódio da semana.`, `Com microfone ligado, ${p.nome} (${p.pos}, ${t.sigla}) vira o personagem favorito do episódio.`])}`, { teamIds: [t.id], playerIds: [p.id] });
  }
  if (semana >= 2 && h.teamId === s.userTeam && h.aberto == null) responderHardKnocks(s, 'hk_minimo');
}

/** Começo da temporada com o país de olho: só para quem abriu as portas. */
export function pressaoHardKnocks(s: GameState, r: GameResult | null) {
  const h = s.hardKnocks; if (!r || !h?.aberto || h.ano !== s.settings.temporada || h.teamId !== s.userTeam || s.settings.fase !== 'REG' || s.settings.semana > PRESSAO_ATE) return;
  const casa = r.casaId === s.userTeam, dif = (r.placarCasa - r.placarFora) * (casa ? 1 : -1), t = teamById(s, s.userTeam); if (!dif) return;
  t.moral = clamp(t.moral + (dif > 0 ? 1 : -2), 0, 100);
  if (dif < 0) mexerHumor(s, -1, 'derrota depois do Hard Knocks');
}
