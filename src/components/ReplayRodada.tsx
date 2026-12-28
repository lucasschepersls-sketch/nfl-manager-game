/** Melhores momentos dos outros jogos da rodada, revistos no campo. */
import { useEffect, useRef, useState } from 'react';
import type { GameState, Team } from '../game/types';
import type { MomentoRodada } from '../game/momentos';
import { jogoNoturno } from '../game/weather';
import { Campo, faixaDoLance } from './Campo';
import { TeamCrest } from './ui';

const relogio = (m: MomentoRodada) => { if (m.quarto >= 5) return 'prorrogação'; const s = Math.max(0, Math.min(900, m.quarto * 900 - m.clock)); return `${m.quarto}ºQ ${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };

export function ReplayRodada({ g, momentos }: { g: GameState; momentos: MomentoRodada[] }) {
  const time = (id: string) => g.teams.find(t => t.id === id)!;
  /** qual momento, se já saiu o snap e se segue para o próximo */
  const [ver, setVer] = useState<{ i: number; snap: boolean; seguir: boolean } | null>(null);
  const [todos, setTodos] = useState(false), n = todos ? momentos.length : 3;
  const campo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ver) return;
    if (!ver.snap) { const t = setTimeout(() => setVer({ ...ver, snap: true }), 700); return () => clearTimeout(t); }
    if (!ver.seguir) return;
    const t = setTimeout(() => setVer(ver.i + 1 < momentos.length ? { i: ver.i + 1, snap: false, seguir: true } : null), 4200);
    return () => clearTimeout(t);
  }, [ver, momentos.length]);
  const abre = (i: number, seguir: boolean) => { setVer({ i, snap: false, seguir }); setTimeout(() => campo.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30); };
  const m = ver && momentos[ver.i], casa = m && time(m.casa), fora = m && time(m.fora);
  const lado = (x: Team, forte: boolean) => <span className="inline-flex items-center gap-1.5"><TeamCrest cor={x.cor} cor2={x.cor2} sigla={x.sigla} conf={x.conf} size={20} /><span className={forte ? 'font-bold text-ink' : 'text-dim'}>{x.sigla}</span></span>;
  return (
    <div data-rodada>
      {m && casa && fora && ver && <div ref={campo} className="mb-4">
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          {lado(casa, true)}<b className="tabular-nums text-ink">{m.placar[0]} a {m.placar[1]}</b>{lado(fora, true)}
          <span className="text-faint">{relogio(m)}{ver.seguir ? `, lance ${ver.i + 1} de ${momentos.length}` : ''}</span>
          <span className="ml-auto flex gap-1"><button className="btn btn-sm btn-ghost" onClick={() => abre(ver.i, false)}>Repetir</button><button className="btn btn-sm btn-ghost" onClick={() => setVer(null)}>Fechar</button></span>
        </div>
        <Campo key={`${ver.i}`} players={g.players} casa={casa} fora={fora} clima={m.clima} noite={jogoNoturno(m.matchId, m.clima, g.matches.find(x => x.id === m.matchId))}
          st={ver.snap ? { posse: m.lance.lado, ball: m.lance.volta ?? m.lance.fim ?? m.lance.ate, down: m.lance.d, toGo: m.lance.tg } : { posse: m.lance.lado, ball: m.lance.de, down: m.lance.d, toGo: m.lance.tg }}
          lance={ver.snap ? m.lance : null} chave={ver.snap ? `${m.matchId}-${m.clock}` : 'antes'} dur={1500} trilha={[]} faixa={ver.snap ? faixaDoLance(m.lance, m.texto, m.lance.lado, !!m.virou) : null} narracao={ver.snap ? m.texto : 'Prontos para o snap…'} />
      </div>}
      <button className="btn btn-sm btn-gold" onClick={() => abre(0, true)}>Ver os {momentos.length} em sequência</button>
      <ol className="mt-3">{momentos.slice(0, n).map((x, i) => { const c = time(x.casa), f = time(x.fora), quem = x.delta > 0 ? c : f; return (
        <li key={i} className={`border-t border-line2 py-2.5 ${ver?.i === i ? 'bg-panel2' : ''}`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
            {lado(c, x.pc > x.pf)}<b className="tabular-nums text-ink">{x.pc} a {x.pf}</b>{lado(f, x.pf > x.pc)}
            <span className="text-faint">{relogio(x)}</span>
            <span className="text-dim" title="Quanto o lance subiu a chance de vitória">{quem.sigla} +{Math.abs(x.delta)}%</span>
            <button className="btn btn-sm btn-ghost ml-auto" onClick={() => abre(i, false)} aria-label={`Ver o lance: ${x.texto}`}>Ver</button>
          </div>
          <p className="mt-1 text-[13.5px] text-ink">{x.texto}</p>
        </li>); })}</ol>
      {momentos.length > 3 && <button className="border-t border-line2 pt-2 text-left text-[12.5px] text-gold hover:underline" aria-expanded={todos} onClick={() => setTodos(!todos)}>{todos ? 'Mostrar só os 3 maiores' : `Mostrar mais ${momentos.length - 3}`}</button>}
    </div>
  );
}
