/** Base comum dos testes sem tela: sorteio com semente, registro de falhas e mundos prontos. */
import * as S from '../src/game/season';
import * as L from '../src/game/livedraft';
import * as O from '../src/game/offseason';
import { newGame, buildWorldFor } from '../src/game/generate';
import type { GameState } from '../src/game/types';

/** O jogo sorteia por Math.random: com semente fixa, toda falha se repete igual. */
export function semear(n: number) {
  let a = n >>> 0;
  Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function suite(nome: string) {
  const falhas = new Map<string, { n: number; ex: string }>(); let feitos = 0;
  return {
    ok(cond: unknown, regra: string, detalhe: () => string = () => '') {
      feitos++;
      if (cond) return;
      const f = falhas.get(regra); if (f) f.n++; else falhas.set(regra, { n: 1, ex: detalhe() });
    },
    faixa(v: number, min: number, max: number, regra: string) { this.ok(v >= min && v <= max, regra, () => `${v.toFixed(2)}, esperado de ${min} a ${max}`); },
    fim(repetir: string) {
      for (const [r, f] of falhas) {
        const txt = `[${nome}] ${r}: ${f.n}x. Exemplo: ${f.ex}`;
        console.error(`✗ ${txt}`);
        if (process.env.GITHUB_ACTIONS) console.log(`::error title=${nome}::${txt.replace(/\n/g, ' ')} | repetir: ${repetir}`);
      }
      console.log(falhas.size ? `✗ ${nome}: ${falhas.size} regra(s) quebrada(s) em ${feitos} verificações. Repetir: ${repetir}` : `✓ ${nome}: ${feitos} verificações`);
      process.exit(falhas.size ? 1 : 0);
    },
  };
}

export type Fase = 'pre' | 'regular' | 'reta' | 'playoffs' | 'off1' | 'off2' | 'draft' | 'off4' | 'ano2';
/** Joga uma carreira e entrega uma cópia do mundo em cada fase. */
export function* mundos(seed: number, time = 'kc'): Generator<[Fase, GameState]> {
  semear(seed);
  let g = newGame(time, seed); S.enforceAllCompliance(g);
  const copia = (): GameState => JSON.parse(JSON.stringify(g));
  yield ['pre', copia()];
  const joga = (ate: () => boolean) => { for (let i = 0; i < 60 && !ate(); i++) g = S.advance(g).state; if (!ate()) throw new Error(`calendário travou em ${g.settings.fase} semana ${g.settings.semana}`); };
  joga(() => g.settings.fase === 'REG' && g.settings.semana === 8); yield ['regular', copia()];
  joga(() => g.settings.fase !== 'REG' || g.settings.semana === 16); yield ['reta', copia()];
  joga(() => g.settings.fase === 'PO' || g.settings.fase === 'OFF'); if (g.settings.fase === 'PO') yield ['playoffs', copia()];
  joga(() => g.settings.fase === 'OFF'); yield ['off1', copia()];
  O.renewAllPending(g, 68); S.advanceOffPhase(g); yield ['off2', copia()];
  S.advanceOffPhase(g); yield ['draft', copia()];
  for (let i = 0; i < 400 && !g.draftState!.done; i++) {
    S.autoDraftUntilUser(g);
    if (L.onClock(g) !== g.userTeam) break;
    S.userDraftPick(g, [...g.draftClass].sort((a, b) => L.draftValue(b) - L.draftValue(a))[0].id, true);
  }
  S.advanceOffPhase(g); yield ['off4', copia()];
  if (!S.validateRoster(g).ok) S.autoFixRoster(g);
  g = S.newSeason(g, buildWorldFor); yield ['ano2', copia()];
}
export const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
