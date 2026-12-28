/** O que o jogo escreve bate com o jogo: confere cada notícia, mensagem e aviso contra o estado na hora em que sai. */
import { computeStandings } from '../src/game/season';
import { pendencias } from '../src/game/pendencias';
import type { GameState } from '../src/game/types';
import type { suite } from './base';

type T = ReturnType<typeof suite>;
const QUEBRADO = /undefined|NaN|\bnull\b|\[object|\p{L}\((s|es|is|ns)\)|\$\d+\.\d+M|\$-|(?<![\d.,])1 (anos|semanas|jogos|jogadores|times|temporadas|titulares|contratos|vagas|repórteres|estrelas|técnicos|veteranos)\b/u;
const JOGADOR = /(\p{Lu}[\p{L}'.-]*(?: (?:\p{Lu}[\p{L}'.-]*|de|da|dos|do))+) \((QB|RB|WR|TE|OL|DL|LB|CB|S|K|P)(?=[,)])(?:, OVR (\d+))?(?:, (\d+) anos)?/gu;
const RECORDE = /^(.+?) (?:chega a|passa de) ([\d.,]+) (jardas de passe|jardas de corrida|jardas de recepção|TDs de passe|sacks|interceptações|recepções|tackles)/;
const STAT = { 'jardas de passe': 'py', 'jardas de corrida': 'ry', 'jardas de recepção': 'recYds', 'TDs de passe': 'ptd', sacks: 'sacks', 'interceptações': 'intDef', 'recepções': 'rec', tackles: 'tackles' } as const;
const lidos = new Set<string>();

export function conferirTextos(g: GameState, t: T, onde: string) {
  const { fase, temporada: ano, semana } = g.settings, porNome = new Map<string, GameState['players']>(), sigla = new Map(g.teams.map(x => [x.sigla, x.id]));
  for (const p of [...g.players, ...g.faPool, ...g.draftClass]) porNome.set(p.nome, [...(porNome.get(p.nome) ?? []), p]);
  const itens = [
    ...g.news.filter(n => n.season === ano).map(n => ({ id: `n${n.id}|${n.texto}`, rot: n.rotulo, txt: n.texto })),
    ...g.messages.filter(m => m.season === ano).map(m => ({ id: `m${m.id}|${m.subject}`, rot: m.sender, txt: `${m.subject}\n${m.body}` })),
    ...pendencias(g).map(p => ({ id: `p${ano}${fase}${semana}|${p.txt}`, rot: 'pendência', txt: p.txt })),
  ].filter(x => !lidos.has(x.id));
  const tab = fase === 'REG' ? computeStandings(g) : null;
  for (const { id, rot, txt } of itens) {
    lidos.add(id);
    const diz = (q: string) => () => `${onde} [${rot}] ${q}: ${txt.replace(/\s+/g, ' ').slice(0, 260)}`;
    const q = QUEBRADO.exec(txt); t.ok(!q, 'texto inteiro, no plural certo', diz(`"${q?.[0]}"`));
    // "Nome (POS, OVR 88" e "Nome (POS, 31 anos": posição, nota e idade do jogador de hoje
    if (fase !== 'OFF') for (const m of txt.matchAll(JOGADOR)) {
      const l = porNome.get(m[1]); if (!l) continue;
      t.ok(l.some(p => p.pos === m[2]), 'a posição citada é a do jogador', diz(m[0]));
      if (m[3]) t.ok(l.some(p => Math.abs(p.ovr - +m[3]) <= 2), 'o OVR citado é o do jogador', diz(`${m[0]} × ${l.map(p => p.ovr)}`));
      if (m[4]) t.ok(l.some(p => Math.abs(p.idade - +m[4]) <= 1), 'a idade citada é a do jogador', diz(m[0]));
    }
    // "DET 24–21 CHI" e "BAL 12 × 31 DET": o jogo existe com esse placar
    for (const m of txt.matchAll(/\b([A-Z]{2,3}) (\d+) ?[–×] ?(\d+) ([A-Z]{2,3})\b/g)) {
      const a = sigla.get(m[1]), b = sigla.get(m[4]), pa = +m[2], pb = +m[3]; if (!a || !b) continue;
      t.ok(g.matches.some(x => x.jogada && ((x.casa === a && x.fora === b && x.placarCasa === pa && x.placarFora === pb) || (x.casa === b && x.fora === a && x.placarCasa === pb && x.placarFora === pa))), 'o placar citado existe', diz(m[0]));
    }
    // "BAL: briga pelo título (3-0)": campanha de agora ou da semana que acabou
    if (tab) for (const m of txt.matchAll(/\b([A-Z]{2,3})(?::[^()\n]*)? \((\d+)-(\d+)(?:-\d+)?\)/g)) {
      const r = tab.get(sigla.get(m[1]) ?? ''); if (r) t.ok(Math.abs(r.wins - +m[2]) + Math.abs(r.losses - +m[3]) <= 1, 'a campanha citada é a do time', diz(`${m[0]} × ${r.wins}-${r.losses}`));
    }
    for (const m of txt.matchAll(/^(.+?) \([A-Z]{1,2}, OVR \d+\) está no último ano/gmu)) t.ok(!!porNome.get(m[1])?.some(p => p.contrato === 1), 'quem está no último ano está mesmo', diz(m[1]));
    const rec = rot === 'RECORDE' ? RECORDE.exec(txt) : null;
    if (rec) { const k = STAT[rec[3] as keyof typeof STAT], v = +rec[2].replace(/\./g, '').replace(',', '.'); t.ok(!!porNome.get(rec[1])?.some(p => p.stats[k] >= v), 'o recorde bate com a estatística do jogador', diz(`${rec[1]} ${porNome.get(rec[1])?.[0]?.stats[k]}`)); }
    if (fase === 'PRE' && semana > 1) t.ok(!/Na tabela|prorrogação resolveu|corrida da conferência|corrida por vaga|redesenhando a tabela/.test(txt), 'amistoso não vale tabela', diz(fase));
    if (fase === 'OFF' || (fase === 'PO' && semana > 1)) t.ok(!/corrida da conferência|corrida por vaga|redesenhando a tabela|separar os candidatos/.test(txt), 'playoff não mexe na tabela', diz(fase));
    t.ok(!/O dono (desceu|quis|não|acenou|franziu)/.test(txt), 'o dono é citado sem presumir gênero', diz('dono'));
  }
  if (fase === 'PO') t.ok(g.players.every(p => p.stats.jogos <= 18), 'playoffs não entram na estatística da temporada', () => `${onde}: ${g.players.filter(p => p.stats.jogos > 18).slice(0, 3).map(p => `${p.nome} ${p.stats.jogos} jogos`)}`);
}
