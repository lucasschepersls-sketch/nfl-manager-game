/** Seus drafts: a nota do dia e a revista depois de três temporadas. */
import { useState } from 'react';
import { useGame } from '../state/store';
import { Panel, PosBadge, TeamCrest } from '../components/ui';
import { Nota } from '../components/FimDeAno';
import { PlayerLink } from '../components/PlayerCard';
import { ANOS_REVISAO, anosDaClasse, reverClasse, type ClasseDraft } from '../game/notaDraft';
import { teamById } from '../game/season';
import type { GameState } from '../game/types';

const veredito = (saldo: number) => saldo >= 6 ? ['Grande acerto', 'text-grass'] : saldo >= 2 ? ['Acima do esperado', 'text-grass'] : saldo > -3 ? ['Dentro do esperado', 'text-dim'] : saldo > -8 ? ['Abaixo do esperado', 'text-blood'] : ['Erro', 'text-blood'];

function Classe({ g, c, aberta }: { g: GameState; c: ClasseDraft; aberta: boolean }) {
  const [on, setOn] = useState(aberta), v = reverClasse(g, c), anos = anosDaClasse(g, c), final = !!c.notaFinal, jogou = anos > 1 || (anos === 1 && g.settings.fase === 'OFF'), tm = teamById(g, c.teamId);
  return (
    <section className="panel" data-classe={c.ano}>
      <button className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left" aria-expanded={on} onClick={() => setOn(!on)}>
        <TeamCrest {...tm} size={26} />
        <span className="font-hand text-[24px] leading-none text-ink">Draft de {c.ano}</span>
        <span className="flex items-center gap-2 text-[13px] text-dim">No dia <Nota n={c.notaDia} /></span>
        {jogou && <span className="flex items-center gap-2 text-[13px] text-dim">{final ? 'Final' : 'Parcial'} <Nota n={v.notaFinal!} /></span>}
        <span className="ml-auto text-[12.5px] text-dim">{final ? 'Nota fechada' : `Nota final no fim de ${c.ano + ANOS_REVISAO}`}</span>
      </button>
      {on && <div className="border-t border-line2">
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th className="num">Escolha</th><th>Pos</th><th>Jogador</th><th className="num">OVR no dia</th><th className="num">{final ? 'OVR na revisão' : 'OVR hoje'}</th><th>Onde</th><th>Balanço</th></tr></thead>
          <tbody>{v.escolhas.map(e => { const p = g.players.find(x => x.id === e.id) ?? g.faPool.find(x => x.id === e.id), [txt, cor] = veredito(e.fim!.saldo), onde = e.fim!.onde; return (
            <tr key={e.id}>
              <td className="num">{e.pick} <span className="text-faint">(R{e.round})</span></td><td><PosBadge pos={e.pos as never} /></td><td>{p ? <PlayerLink p={p} /> : e.nome}</td>
              <td className="num">{e.ovr}</td><td className="num font-bold">{e.fim!.ovr ?? '-'}</td>
              <td className="text-dim">{e.fim!.ovr == null ? 'Fora da liga' : !onde ? 'Sem time' : onde === c.teamId ? 'No time' : <span className="inline-flex items-center gap-1.5"><TeamCrest {...teamById(g, onde)} size={18} />{teamById(g, onde).sigla}</span>}</td>
              <td className={cor}>{jogou ? txt : 'Ainda não jogou'}</td>
            </tr>); })}</tbody>
        </table></div>
        {jogou && v.perdeu && <p className="border-t border-line2 px-4 py-2.5 text-[13px] text-dim">Você passou por <b className="text-ink">{v.perdeu.nome}</b> ({v.perdeu.pos}), que saiu na escolha {v.perdeu.pick} para o {teamById(g, v.perdeu.no).sigla} e {final ? 'chegou a' : 'hoje tem'} OVR {v.perdeu.ovr}.</p>}
      </div>}
    </section>
  );
}

export function DraftsCarreiraScreen() {
  const g = useGame().st.game!, l = [...(g.classesDraft ?? [])].sort((a, b) => b.ano - a.ano);
  if (!l.length) return <Panel title="Seus drafts"><p className="text-[13px] text-dim">Cada draft seu aparece aqui com a nota do dia. Três temporadas depois, sai a nota final, pelo que os jogadores viraram.</p></Panel>;
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-dim">A nota do dia compara o OVR e o potencial com quem saiu perto na ordem. A final olha só o que cada um virou, mesmo jogando em outro time.</p>
      {l.map((c, i) => <Classe key={`${c.ano}-${c.teamId}`} g={g} c={c} aberta={i === 0} />)}
    </div>
  );
}
