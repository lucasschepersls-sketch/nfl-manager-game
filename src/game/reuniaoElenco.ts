/** Reunião de elenco: uma vez por temporada, custa o treino da semana e pode virar o clima, para um lado ou para o outro. */
import type { GameState } from './types';
import { clamp, type Rng } from './rng';
import { publishNews } from './messaging';
import { capitaes, derrotasSeguidas } from './capitaes';
import { bonusPalavra } from './palavra';
import { personalidade, reacao } from './personalidade';

export const reuniaoFeita = (s: GameState) => s.reuniaoElenco?.ano === s.settings.temporada ? s.reuniaoElenco : undefined;
/** A reunião ocupa o treino desta semana. */
export const semTreino = (s: GameState) => { const r = reuniaoFeita(s); return s.settings.fase === 'REG' && r?.semana === s.settings.semana; };

export function chanceReuniao(s: GameState): { chance: number; fatores: { txt: string; v: number }[] } {
  const caps = capitaes(s).filter(p => p.moral >= 60), seq = derrotasSeguidas(s), pal = clamp(bonusPalavra(s), -15, 8);
  const quim = Math.round(clamp(((s.teams.find(t => t.id === s.userTeam)?.quimica ?? 60) - 60) * 0.4, -10, 10));
  const fatores = [
    { txt: 'capitães com moral boa', v: caps.reduce((t, p) => t + (personalidade(p) === 'lider' ? 9 : 5), 0) },
    { txt: 'química do elenco', v: quim },
    { txt: 'sua palavra', v: pal },
    { txt: seq >= 2 ? `${seq} derrotas seguidas: o grupo quer ouvir` : 'sem crise, o grupo não vê motivo', v: seq >= 2 ? 10 : -15 },
  ].filter(f => f.v !== 0);
  return { chance: Math.round(clamp(45 + fatores.reduce((t, f) => t + f.v, 0), 15, 85)), fatores };
}

export function reunirElenco(s: GameState, rng: Rng): { ok: boolean; msg: string } {
  if (s.settings.fase !== 'REG') return { ok: false, msg: 'A reunião de elenco só cabe na temporada regular.' };
  if (reuniaoFeita(s)) return { ok: false, msg: 'Você já fez a reunião de elenco nesta temporada.' };
  const deu = rng.chance(chanceReuniao(s).chance / 100);
  s.reuniaoElenco = { ano: s.settings.temporada, semana: s.settings.semana, deu };
  const t = s.teams.find(x => x.id === s.userTeam)!;
  for (const p of s.players) if (p.teamId === s.userTeam && p.status !== 'PS') p.moral = clamp(p.moral + reacao(p, deu ? 8 : -5), 25, 95);
  t.moral = clamp(t.moral + (deu ? 6 : -4), 25, 95);
  t.quimica = clamp(t.quimica + (deu ? 3 : -2), 0, 100);
  publishNews(s, 'IMPRENSA', deu
    ? `O ${t.sigla} fechou as portas para uma reunião só de elenco. Quem estava lá diz que o time saiu outro.`
    : `A reunião de elenco do ${t.sigla} vazou: teve cobrança, dedo na cara e gente saindo antes do fim.`, { teamIds: [s.userTeam] });
  return { ok: true, msg: deu ? 'A reunião funcionou: moral do elenco +8 em média, química +3. Sem treino nesta semana.' : 'A reunião saiu do controle: moral do elenco −5 em média, química −2. Sem treino nesta semana.' };
}
