/** Troca grande sua repercute: a torcida, o vestiário e quem manda no clube respondem, e isso mexe no time. */
import type { ItemTroca } from './balanco';
import { ehCapitao } from './capitaes';
import { donoDe, personaDe } from './donos';
import { mexerHumor } from './dono';
import { notify, publishNews } from './messaging';
import { clamp } from './rng';
import { teamById } from './season';
import { playerValue } from './trades';
import type { GameState, Player } from './types';

export interface Reacao { quem: 'torcida' | 'vestiario' | 'dono'; txt: string; efeito: number }
type Lado = { nome: string; p?: Player; v: number; anos: number; cap: boolean }[];

/** Chamar com os itens anotados antes da troca. Troca pequena não gera reação. */
export function reagirTroca(s: GameState, itens: { deu: ItemTroca[]; recebeu: ItemTroca[] }): Reacao[] {
  const lado = (l: ItemTroca[]): Lado => l.map(i => { const p = s.players.find(x => x.id === i.playerId); return { nome: i.nome.replace(/ \([^)]*\)$/, ''), p, v: i.v ?? (p ? playerValue(p) : 0), anos: i.anos ?? 0, cap: !!i.capitao }; });
  const saiu = lado(itens.deu), veio = lado(itens.recebeu), soma = (l: Lado) => l.reduce((a, x) => a + x.v, 0), top = (l: Lado) => l.filter(x => x.p).sort((a, b) => b.p!.ovr - a.p!.ovr)[0];
  const vs = soma(saiu), vv = soma(veio), foi = top(saiu), chegou = top(veio), peso = Math.max(foi?.p?.ovr ?? 0, chegou?.p?.ovr ?? 0);
  if (peso < 82 && Math.max(vs, vv) < 45) return [];
  const t = teamById(s, s.userTeam), dono = donoDe(s, t), saldo = (vv - vs) / Math.max(1, Math.max(vs, vv)), out: Reacao[] = [];
  const idolo = foi && (foi.p!.ovr >= 85 || foi.cap || foi.anos >= 5), estrela = chegou && chegou.p!.ovr >= 85;
  const tor = estrela && !(idolo && foi.p!.ovr > chegou.p!.ovr) ? 1 : idolo ? (saldo < -0.1 || !chegou ? -2 : -1) : saldo > 0.15 ? 1 : saldo < -0.2 ? -1 : 0;
  out.push({ quem: 'torcida', efeito: tor, txt: tor > 0 ? (estrela ? `festeja a chegada de ${chegou.nome}` : 'acha que você levou a melhor') : tor < 0 ? (idolo ? `não perdoa a saída de ${foi!.nome}${foi!.anos >= 5 ? `, ${foi!.anos} anos de casa` : ''}` : 'acha que você pagou caro') : 'está dividida' });
  const ves = foi && (foi.cap || foi.anos >= 4 && foi.p!.ovr >= 80) ? -2 : estrela ? 1 : foi && !chegou && foi.p!.ovr >= 82 ? -1 : 0;
  out.push({ quem: 'vestiario', efeito: ves, txt: ves < 0 ? (foi!.cap ? `perdeu ${foi!.nome}, que era capitão, e sentiu` : `sentiu a saída de ${foi!.nome}`) : ves > 0 ? `gostou do reforço: ${chegou!.nome} chega para jogar` : 'segue a rotina' });
  const estilo = t.ownerStyle ?? 'balanced', agora = (chegou?.p?.ovr ?? 60) - (foi?.p?.ovr ?? 60), futuro = (l: Lado) => l.reduce((a, x) => a + (!x.p || x.p.idade <= 25 ? x.v : 0), 0), jovem = futuro(veio) - futuro(saiu);
  const don = estilo === 'win_now' ? (agora >= 6 ? 1 : agora <= -6 ? -1 : 0) : estilo === 'development' || estilo === 'patient' ? (jovem > 12 ? 1 : jovem < -25 ? -1 : 0) : saldo > 0.12 ? 1 : saldo < -0.2 ? -1 : 0;
  out.push({ quem: 'dono', efeito: don, txt: don > 0 ? (estilo === 'win_now' ? 'queria reforço para já e aprovou' : estilo === 'balanced' ? 'viu um bom negócio' : 'gostou de ver o futuro mais forte') : don < 0 ? (estilo === 'win_now' ? 'quer vencer agora e não entendeu' : estilo === 'balanced' ? 'achou o preço alto' : 'reclamou de gastar o futuro') : 'só vai julgar pelo resultado' });
  // efeitos: reputação, moral do elenco e paciência da diretoria neste ano
  t.reputacao = clamp(t.reputacao + tor, 0, 100);
  if (ves) for (const p of s.players) if (p.teamId === s.userTeam && !veio.some(x => x.p?.id === p.id)) p.moral = clamp(p.moral + ves, 25, 95);
  const humor = mexerHumor(s, don * (personaDe(s, t.id) === 'presente' ? 2 : 1), foi ? `troca de ${foi.nome}` : chegou ? `troca por ${chegou.nome}` : 'troca de escolhas'), sinal = (n: number) => n > 0 ? `+${n}` : `−${-n}`;
  const linha = (r: Reacao) => `${r.quem === 'torcida' ? 'A torcida' : r.quem === 'vestiario' ? 'O vestiário' : `${dono.nome} (${dono.cargo})`} ${r.txt}${!r.efeito ? '' : r.quem === 'torcida' ? ` (reputação ${sinal(r.efeito)})` : r.quem === 'vestiario' ? ` (moral do elenco ${sinal(r.efeito)})` : humor ? ` (humor ${sinal(humor)})` : ''}.`;
  notify(s, { category: 'media', priority: 'normal', sender: 'Assessoria de imprensa', senderIcon: '🗣️', subject: `A troca ${foi ? `de ${foi.nome}` : chegou ? `por ${chegou.nome}` : 'de escolhas'} repercutiu`, body: out.map(linha).join('\n'), dataPayload: { reacaoTroca: true } });
  if (tor) publishNews(s, 'TORCIDA', `${t.sigla}: a torcida ${out[0].txt}.`, { teamIds: [t.id] });
  return out;
}
