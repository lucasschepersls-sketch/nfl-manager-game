/** Venda de franquia: anunciada na semana 12, concluída no fim da temporada. O novo dono chega com outro perfil. */
import { genNameUnico } from './data';
import { DONOS, donoDe, gmDe, PERSONA, personaDe, type PersonaDono } from './donos';
import { encerrarPromessa } from './promessaDono';
import { avisarTroca, trocarGM } from './gms';
import { anotarMarco } from './linhaTempo';
import { notify, publishNews } from './messaging';
import { nomesStaff } from './offseason';
import type { Rng } from './rng';
import { teamById } from './season';
import type { GameState } from './types';

const CHANCE = 0.25, CHANCE_SEU = 0.3, INTERVALO = 8;
/** Dinheiro que o comprador põe no caixa. */
export const APORTE = 25;

const vendivel = (s: GameState, id: string) => DONOS[id]?.cargo !== 'presidente' && s.settings.temporada - (s.donos?.[id]?.desde ?? -99) >= INTERVALO;
export function porAVenda(s: GameState, rng: Rng) {
  if (s.aVenda?.ano === s.settings.temporada || !rng.chance(CHANCE)) return;
  const outros = s.teams.filter(t => t.id !== s.userTeam && vendivel(s, t.id));
  const id = !s.coachFired && vendivel(s, s.userTeam) && rng.chance(CHANCE_SEU) ? s.userTeam : outros.length ? rng.pick(outros).id : null;
  if (!id) return;
  s.aVenda = { teamId: id, ano: s.settings.temporada };
  const t = teamById(s, id), dono = donoDe(s, t);
  publishNews(s, 'VENDA', `O ${t.cidade} ${t.nome} está à venda. ${dono.nome} deve concluir o negócio no fim da temporada.`, { teamIds: [id] });
  if (id === s.userTeam) notify(s, { category: 'front_office', priority: 'normal', sender: dono.nome, senderIcon: '👔', subject: 'A franquia está à venda',
    body: `${dono.nome} abriu negociação para vender o clube. Nada muda até o fim da temporada. Depois, quem comprar chega com outro jeito de cobrar, outro tipo de meta e $${APORTE}M para o caixa.`, dataPayload: { venda: 'anuncio' } });
}

/** No fim da temporada o negócio fecha. */
export function fecharVenda(s: GameState, rng: Rng) {
  const v = s.aVenda; if (!v) return;
  s.aVenda = undefined;
  if (v.ano !== s.settings.temporada) return;
  const t = teamById(s, v.teamId), sai = donoDe(s, t), antes = personaDe(s, t.id), usados = nomesStaff(s);
  for (const d of Object.values(s.donos ?? {})) usados.add(d.nome);
  const persona = rng.pick((Object.keys(PERSONA) as PersonaDono[]).filter(p => p !== antes)), nome = genNameUnico(rng, usados), P = PERSONA[persona];
  (s.donos ??= {})[t.id] = { nome, cargo: 'dono', persona, desde: s.settings.temporada + 1 };
  t.dinheiro = Math.round((t.dinheiro + APORTE) * 10) / 10;
  publishNews(s, 'VENDA', `${nome} compra o ${t.cidade} ${t.nome} de ${sai.nome}. Perfil: ${P.nome}.`, { teamIds: [t.id] });
  if (t.id === s.userTeam) {
    encerrarPromessa(s);
    s.dono = undefined;   // conversa nova, humor do zero
    anotarMarco(s, 'dono', t.id, `${nome} compra o time de ${sai.nome}`);
    notify(s, { category: 'front_office', priority: 'urgent', sender: nome, senderIcon: '👔', subject: `${nome} é quem manda agora`,
      body: `A venda foi concluída: ${sai.nome} deixa o clube.\n\nPerfil ${P.nome}: ${P.txt}. A próxima meta já vem do novo dono, o humor começa do zero e o caixa recebe $${APORTE}M.`, dataPayload: { venda: 'fim' },
      availableActions: [{ id: 'goto_jobs', label: 'Ver o humor do dono', kind: 'goto', screen: 'jobs' }] });
  } else if (s.gms?.[t.id]?.desde !== s.settings.temporada + 1 && (gmDe(s, t.id).nome === sai.nome || rng.chance(0.5))) {
    // dono novo costuma trazer o próprio GM, e quem vendeu deixa os dois cargos
    const x = trocarGM(s, t.id, rng, usados);
    if (x.sai.nome !== sai.nome) s.gmsLivres = [...(s.gmsLivres ?? []), x.sai].slice(-12);
    avisarTroca(s, [x]);
  }
}
