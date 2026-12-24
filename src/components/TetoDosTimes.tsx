import { useMemo, useState } from 'react';
import type { GameState } from '../game/types';
import { capHitOf, capUsed, fmtM, teamById } from '../game/season';
import { alivios, aliviosFeitos, MAX_ALIVIOS, NIVEL_TETO, tetoDe, vendeBarato, type NivelTeto } from '../game/tetoRivais';
import { prazoPassou } from '../game/trades';
import { Ovr, Panel, PosBadge, TeamCrest } from './ui';
import { PlayerLink } from './PlayerCard';

const COR: Record<NivelTeto, string> = { apertado: 'border-blood/60 text-blood', aperta: 'border-gold/60 text-gold', normal: 'border-line text-dim', folgado: 'border-grass/60 text-grass' };
const ORDEM: NivelTeto[] = ['apertado', 'aperta', 'normal', 'folgado'];
const anos = (n: number) => `${n} ano${n > 1 ? 's' : ''}`;

/** Quem está apertado no teto, quem pode sair barato e quem paga para você assumir um contrato. */
export function TetoDosTimes({ g, onMirar, onAssumir }: { g: GameState; onMirar: (teamId: string, playerId: string) => void; onAssumir: (playerId: string) => void }) {
  const [so, setSo] = useState(true);
  const linhas = useMemo(() => g.teams.map(t => ({ t, ...tetoDe(g, t.id), venda: vendeBarato(g, t.id) })).sort((a, b) => ORDEM.indexOf(a.nivel) - ORDEM.indexOf(b.nivel) || a.livre - b.livre), [g]);
  const ofertas = useMemo(() => alivios(g), [g]), feitos = aliviosFeitos(g), livre = g.settings.cap - capUsed(g, g.userTeam);
  const fechado = g.settings.fase === 'PO' || prazoPassou(g), apertados = linhas.filter(l => l.nivel === 'apertado' || l.nivel === 'aperta'), ver = so && apertados.length ? apertados : linhas;
  return (
    <div className="space-y-4" data-teto-times>
      <Panel title="Assumir um contrato e ganhar uma escolha" pad={false} right={<span className="text-[12px] text-faint">{feitos}/{MAX_ALIVIOS} neste ano</span>}>
        <p className="border-b border-line2 px-4 py-2.5 text-[13px] text-dim">Times com a folha apertada mandam o jogador e uma escolha de draft para quem absorver o salário inteiro. Você tem <b className={livre < 0 ? 'text-blood' : 'text-ink'}>{fmtM(Math.round(livre * 10) / 10)}</b> livres.</p>
        {!ofertas.length ? <p className="px-4 py-4 text-[13px] text-faint">{fechado ? 'A janela de trocas está fechada até o fim da temporada.' : feitos >= MAX_ALIVIOS ? 'Você já chegou ao limite deste ano.' : g.settings.fase === 'OFF' && g.draftState?.done ? 'As escolhas deste Draft já foram usadas. Volte na pré-temporada.' : 'Nenhum time precisa se livrar de contrato agora.'}</p> : ofertas.map(o => {
          const t = teamById(g, o.teamId), cabe = o.cap <= livre;
          return (
            <div key={o.p.id} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-line2 px-4 py-2.5 text-[13px] last:border-0" data-alivio>
              <TeamCrest {...t} size={18} /><b>{t.sigla}</b><PosBadge pos={o.p.pos} /><PlayerLink p={o.p} /><Ovr v={o.p.ovr} />
              <span className="text-dim">{fmtM(o.cap)} neste ano, mais {anos(o.anos - 1)} de contrato; pela nota valeria {fmtM(o.esperado)}</span>
              <span className="ml-auto flex items-center gap-2"><b className="whitespace-nowrap text-grass">+ escolha de {o.rodada}ª</b>
                <button className="btn btn-sm btn-gold" disabled={!cabe} onClick={() => onAssumir(o.p.id)}>{cabe ? 'Assumir' : 'Não cabe no teto'}</button></span>
            </div>
          );
        })}
      </Panel>
      <Panel title="Situação do teto" pad={false} right={apertados.length > 0 && <button className={`btn btn-sm ${so ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={so} onClick={() => setSo(!so)}>Só os apertados ({apertados.length})</button>}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Time</th><th>Situação</th><th className="num">Livre agora</th><th className="num">Livre no ano que vem</th><th>Pode sair mais barato</th></tr></thead>
            <tbody>{ver.map(({ t, livre: l, prox, nivel, venda }) => (
              <tr key={t.id} className={t.id === g.userTeam ? 'bg-gold/5' : undefined}>
                <td><span className="flex items-center gap-1.5"><TeamCrest {...t} size={18} />{t.sigla}{t.id === g.userTeam && <span className="text-[12px] text-faint">você</span>}</span></td>
                <td><span className={`tag whitespace-nowrap ${COR[nivel]}`} title={NIVEL_TETO[nivel].desc}>{NIVEL_TETO[nivel].label}</span></td>
                <td className={`num tabular-nums ${l < 0 ? 'text-blood' : ''}`}>{fmtM(l)}</td><td className={`num tabular-nums ${prox < 0 ? 'text-blood' : ''}`}>{fmtM(prox)}</td>
                <td className="min-w-[260px] text-[12.5px]">{!venda.length ? <span className="text-faint">—</span> : <div className="flex flex-wrap gap-x-3 gap-y-1">{venda.map(p => (
                  <span key={p.id} className="inline-flex items-center gap-1 whitespace-nowrap"><PosBadge pos={p.pos} /><PlayerLink p={p} /><span className="text-faint">{p.ovr} · {fmtM(capHitOf(p))}</span>
                    {!fechado && <button className="text-gold hover:underline" onClick={() => onMirar(t.id, p.id)}>Propor</button>}</span>))}</div>}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <p className="px-4 py-2 text-[12px] text-faint">Apertado: aceita 15% menos por quem ganha {fmtM(5)} ou mais. Aperta em breve: 8% menos. Quarterback fica fora do desconto. O ano que vem conta só os contratos já assinados, com o teto projetado.</p>
      </Panel>
    </div>
  );
}
