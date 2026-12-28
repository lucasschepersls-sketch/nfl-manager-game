import { qtd } from '../game/texto';
import { useMemo, useState } from 'react';
import { usePersistentState } from '../state/persist';
import { useGame } from '../state/store';
import { calcularPremios, LIDER_INFO, PREMIO_INFO, type PremiosTemporada, type PremioTemporada } from '../game/premios';
import { weeksPlayed } from '../game/seasonStats';
import { Panel, PosBadge, TeamCrest } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import { Patch } from '../components/Patches';
import { Dobra } from '../components/Dobra';
import type { GameState, Pos } from '../game/types';

const ORDEM_POS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];

function Time({ g, id }: { g: GameState; id: string }) {
  const t = g.teams.find(x => x.id === id);
  if (!t) return null;
  return <span className="inline-flex items-center gap-1 text-[12px] text-dim"><TeamCrest {...t} size={16} />{t.sigla}</span>;
}

function CartaoPremio({ g, x, ano, aoVivo }: { g: GameState; x: PremioTemporada; ano: number; aoVivo: boolean }) {
  const info = PREMIO_INFO[x.id];
  const meu = x.vencedor?.teamId === g.userTeam || x.tecnico?.teamId === g.userTeam;
  return (
    <div className={`panel flex gap-3 p-3.5 ${meu ? 'border-gold/70' : ''}`}>
      {x.id !== 'coy' && x.vencedor ? <Patch id={x.id} anos={[ano]} size={56} legenda={false} /> : <div className="w-[56px] shrink-0 pt-2 text-center text-[26px]">📋</div>}
      <div className="min-w-0 flex-1">
        <div className="text-[12px] text-faint">{info.nome} · {info.sigla}</div>
        {x.id === 'coy' ? (
          x.tecnico ? <>
            <div className="font-hand text-[20px] leading-tight text-ink">{x.tecnico.usuario ? 'Você' : x.tecnico.nome}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2"><Time g={g} id={x.tecnico.teamId} /><span className="text-[12px] text-dim">{x.tecnico.linha}</span></div>
          </> : <div className="text-dim">—</div>
        ) : x.vencedor ? <>
          <div className="flex items-center gap-1.5"><PosBadge pos={x.vencedor.pos} /><PlayerLink p={{ id: x.vencedor.playerId, nome: x.vencedor.nome }} className="font-hand text-[20px] leading-tight" /></div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2"><Time g={g} id={x.vencedor.teamId} /><span className="text-[12px] text-dim">{x.vencedor.linha}</span></div>
          {x.finalistas.length > 1 && (
            <details className="mt-1.5 text-[12px]">
              <summary className="cursor-pointer text-faint">{aoVivo ? 'Corrida' : 'Finalistas'} ({x.finalistas.length - 1})</summary>
              <ol className="mt-1 space-y-0.5">
                {x.finalistas.slice(1).map((f, i) => (
                  <li key={f.playerId} className="flex flex-wrap items-center gap-1.5">
                    <span className="w-4 text-faint">{i + 2}.</span><PosBadge pos={f.pos} /><PlayerLink p={{ id: f.playerId, nome: f.nome }} />
                    <Time g={g} id={f.teamId} /><span className="text-faint">{f.linha}</span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </> : <div className="text-[13px] text-dim">Ninguém qualificado ainda.</div>}
      </div>
    </div>
  );
}

/** Linha da dobra fechada: quem do seu time está lá dentro. */
const resumoMeus = (nomes: string[]) => { const l = [...new Set(nomes)]; return !l.length ? 'Ninguém do seu time' : `Do seu time: ${l.slice(0, 2).join(', ')}${l.length > 2 ? ` e mais ${l.length - 2}` : ''}`; };

/** NFL Honors: um prêmio por vez, finalistas primeiro e o envelope depois. */
const ORDEM_CERIMONIA = ['moy', 'cpoy', 'droy', 'oroy', 'dpoy', 'opoy', 'coy', 'mvp'] as const;
function Cerimonia({ g, pr, onFim }: { g: GameState; pr: PremiosTemporada; onFim: () => void }) {
  const lista = ORDEM_CERIMONIA.map(id => pr.premios.find(x => x.id === id)).filter((x): x is PremioTemporada => !!x && (!!x.vencedor || !!x.tecnico));
  const [i, setI] = useState(0);
  const [aberto, setAberto] = useState(false);
  const x = lista[i];
  if (!x) return null;
  const info = PREMIO_INFO[x.id];
  const finalistas = x.id === 'coy' ? [] : [...x.finalistas.slice(0, 3)].sort((a, b) => a.nome.localeCompare(b.nome));
  const ultimo = i === lista.length - 1;
  const meu = x.vencedor?.teamId === g.userTeam || x.tecnico?.usuario;
  return (
    <section className="panel overflow-hidden" aria-live="polite">
      <div className="flex items-center justify-between border-b border-line2 px-4 py-2 text-[12px] text-dim">
        <span>Cerimônia NFL Honors {pr.temporada} · prêmio {i + 1} de {lista.length}</span>
        <button className="btn btn-sm btn-ghost" onClick={onFim}>Pular cerimônia</button>
      </div>
      <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
        <div className="text-[13px] text-faint">E o {info.nome} vai para…</div>
        <h3 className="font-disp text-[28px] font-extrabold">{info.sigla}</h3>
        {!aberto ? <>
          {finalistas.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2">
              {finalistas.map(f => (
                <div key={f.playerId} className={`rounded border px-3 py-2 text-left text-[13px] ${f.teamId === g.userTeam ? 'border-gold/70' : 'border-line2'}`}>
                  <div className="flex items-center gap-1.5"><PosBadge pos={f.pos} /><b>{f.nome}</b></div>
                  <div className="mt-0.5 flex items-center gap-2"><Time g={g} id={f.teamId} /><span className="text-[12px] text-dim">{f.linha}</span></div>
                </div>
              ))}
            </div>
          )}
          <button className="btn btn-gold mt-2" onClick={() => setAberto(true)} autoFocus>Abrir o envelope</button>
        </> : <>
          {x.id !== 'coy' && <Patch id={x.id} anos={[pr.temporada]} size={84} legenda={false} />}
          <div className="font-hand text-[30px] leading-tight text-ink">
            {x.id === 'coy' ? (x.tecnico!.usuario ? 'Você!' : x.tecnico!.nome) : x.vencedor!.nome}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Time g={g} id={x.id === 'coy' ? x.tecnico!.teamId : x.vencedor!.teamId} />
            <span className="text-[13px] text-dim">{x.id === 'coy' ? x.tecnico!.linha : x.vencedor!.linha}</span>
          </div>
          {meu && <div className="tag border-gold/60 text-goldhi">{x.id === 'coy' ? 'Reputação da franquia +4 · paciência da diretoria +3' : x.id === 'moy' ? 'Do seu time! Reputação da franquia +2' : 'Do seu time!'}</div>}
          <button className="btn btn-gold mt-2" autoFocus onClick={() => { if (ultimo) onFim(); else { setI(i + 1); setAberto(false); } }}>
            {ultimo ? 'Ver toda a premiação' : 'Próximo prêmio'}
          </button>
        </>}
      </div>
    </section>
  );
}

export function PremiosScreen() {
  const { st } = useGame();
  const g = st.game!;
  const anos = (g.premios ?? []).map(p => p.temporada).sort((a, b) => b - a);
  const emAndamento = g.settings.fase === 'REG' && !(g.premios ?? []).some(p => p.temporada === g.settings.temporada);
  const [ano, setAno] = useState<number | 'atual'>(emAndamento ? 'atual' : anos[0] ?? 'atual');
  const semanas = weeksPlayed(g);
  const aoVivo = useMemo<PremiosTemporada | null>(() => emAndamento && semanas > 0 ? calcularPremios(g, Math.max(1, Math.floor(semanas * 0.55))) : null, [g, emAndamento, semanas]);
  const pr = ano === 'atual' ? aoVivo : (g.premios ?? []).find(p => p.temporada === ano) ?? null;
  const oculto = !!pr && ano !== 'atual' && !pr.anunciado;
  const [vistas, setVistas] = usePersistentState<string[]>('premios.cerimonias', []);
  const chaveCerimonia = pr ? `${g.userTeam}-${pr.temporada}` : '';
  const ultimaAnunciada = (g.premios ?? []).filter(p => p.anunciado).map(p => p.temporada).sort((a, b) => b - a)[0];
  const cerimonia = !!pr && ano !== 'atual' && pr.anunciado && pr.temporada === ultimaAnunciada && !vistas.includes(chaveCerimonia) && pr.premios.some(v => v.vencedor || v.tecnico);
  const fimCerimonia = () => setVistas(v => [...v.slice(-20), chaveCerimonia]);

  const allPro = useMemo(() => {
    const m = new Map<Pos, { t1: PremiosTemporada['allPro']; t2: PremiosTemporada['allPro'] }>();
    for (const v of pr?.allPro ?? []) {
      const e = m.get(v.pos) ?? { t1: [], t2: [] };
      (v.time === 1 ? e.t1 : e.t2).push(v); m.set(v.pos, e);
    }
    return m;
  }, [pr]);

  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-center justify-between gap-3 border-l-2 border-l-gold px-4 py-3">
        <div>
          <h2 className="font-disp text-[24px] font-extrabold">NFL Honors {ano === 'atual' ? g.settings.temporada : ano}</h2>
          <p className="text-[13px] text-dim">
            {ano === 'atual' ? `Corrida aos prêmios depois de ${qtd(semanas, 'semana')}: a votação fecha na semana 18 e o anúncio sai na semana do Super Bowl.`
              : oculto ? 'Votação encerrada. Os vencedores serão anunciados na semana do Super Bowl.'
                : 'Prêmios da temporada regular. Cada conquista vira um patch no cartão do jogador.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {anos.length + (emAndamento ? 1 : 0) > 1 && (
            <select className="sel" aria-label="Temporada da premiação" value={ano} onChange={e => setAno(e.target.value === 'atual' ? 'atual' : +e.target.value)}>
              {emAndamento && <option value="atual">{g.settings.temporada} (ao vivo)</option>}
              {anos.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          )}
        </div>
      </div>

      {!pr ? (
        <Panel title="Premiação"><p className="text-[13px] text-dim">Os prêmios começam a ser disputados com a temporada regular. Volte depois das primeiras semanas.</p></Panel>
      ) : cerimonia ? (
        <Cerimonia g={g} pr={pr} onFim={fimCerimonia} />
      ) : oculto ? (
        <Panel title="Aguardando o anúncio"><p className="text-[13px] text-dim">Os votos foram computados. MVP, prêmios do ano, All-Pro e líderes saem juntos no NFL Honors.</p></Panel>
      ) : <>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {pr.premios.map(x => <CartaoPremio key={x.id} g={g} x={x} ano={pr.temporada} aoVivo={ano === 'atual'} />)}
        </div>

        <div className="space-y-3">
          <Dobra id="premios-allpro" titulo={ano === 'atual' ? 'All-Pro (projeção)' : 'Time All-Pro'} resumo={resumoMeus(pr.allPro.filter(v => v.teamId === g.userTeam).map(v => v.nome))}>
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>POS</th><th>1º time</th><th>2º time</th></tr></thead>
                <tbody>
                  {ORDEM_POS.filter(p => allPro.has(p)).map(pos => {
                    const e = allPro.get(pos)!;
                    const cel = (vs: typeof e.t1) => (
                      <div className="flex flex-col gap-0.5">
                        {vs.map(v => (
                          <span key={v.playerId} className={`inline-flex items-center gap-1.5 ${v.teamId === g.userTeam ? 'font-bold text-goldhi' : ''}`}>
                            <PlayerLink p={{ id: v.playerId, nome: v.nome }} /><Time g={g} id={v.teamId} />
                          </span>
                        ))}
                      </div>
                    );
                    return <tr key={pos}><td><PosBadge pos={pos} /></td><td>{cel(e.t1)}</td><td>{cel(e.t2)}</td></tr>;
                  })}
                </tbody>
              </table>
            </div>
          </Dobra>
          <Dobra id="premios-lideres" titulo="Líderes da temporada" resumo={resumoMeus(pr.lideres.filter(l => l.teamId === g.userTeam).map(l => l.nome))}>
            {pr.lideres.map(l => (
              <div key={l.id} className={`flex items-center gap-2 border-b border-line2 px-4 py-2 text-[13px] last:border-0 ${l.teamId === g.userTeam ? 'bg-[rgba(212,167,44,0.08)]' : ''}`}>
                <span className="w-[120px] shrink-0 text-dim">{LIDER_INFO[l.id].nome}</span>
                <PosBadge pos={l.pos} /><PlayerLink p={{ id: l.playerId, nome: l.nome }} /><Time g={g} id={l.teamId} />
                <b className="ml-auto font-mono">{l.valor.toLocaleString('pt-BR')} <span className="text-[11px] font-normal text-faint">{LIDER_INFO[l.id].un}</span></b>
              </div>
            ))}
          </Dobra>
        </div>
      </>}
    </div>
  );
}
