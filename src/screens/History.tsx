import { qtd } from '../game/texto';
import { sobrenome } from '../game/nome';
import { useMemo } from 'react';
import { useGame } from '../state/store';
import { usePersistentState } from '../state/persist';
import { CHAVES_LIDER, lideresDaFranquia } from '../game/lideresFranquia';
import { herdeiro, lendasDoTime, MAX_MENTORES, MIN_CAMISA, MIN_RING } from '../game/legado';
import { baixarAlmanaque } from '../game/almanaque';
import { teamById, playersOf } from '../game/season';
import { Panel, TeamCrest } from '../components/ui';
import type { FranchiseHistory, GameState, SeasonRecord } from '../game/types';
import { galeriaDoTime, ordemPatch, type ItemGaleria, type PatchId } from '../game/premios';
import { Patch } from '../components/Patches';
import { PlayerLink } from '../components/PlayerCard';

/** Lendas: Ring of Honor, camisas, estátua, comissão, embaixador e dia da lenda. */
function LendasFranquia({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const lendas = lendasDoTime(g, g.userTeam);
  const camisas = lendas.filter(l => l.camisa);
  const mentores = lendas.filter(l => l.mentor).length;
  const dia = g.diaDaLenda?.temporada === g.settings.temporada ? g.diaDaLenda : null;
  const act = (playerId: string, acao: 'ring' | 'camisa' | 'mentor' | 'embaixador' | 'dia') => dispatch({ type: 'LEGADO', playerId, acao });
  return (
    <Panel title="Lendas da franquia" right={<span className="font-mono text-[11.5px] text-faint">Ring of Honor {lendas.filter(l => l.ring).length} · camisas {camisas.length}</span>}>
      {camisas.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2" aria-label="Camisas aposentadas">
          {camisas.map(l => (
            <div key={l.playerId} className="flex w-[74px] flex-col items-center rounded border border-gold/50 bg-gold/10 px-1 py-1.5 text-center" title={`${l.nome} · aposentada em ${l.camisa}`}>
              <span className="font-disp text-[26px] font-extrabold leading-none text-goldhi">{l.numero}</span>
              <span className="mt-0.5 w-full truncate text-[10.5px] text-dim">{sobrenome(l.nome)}</span>
            </div>
          ))}
        </div>
      )}
      {dia && <p className="mb-2 text-[12.5px] text-dim">{dia.feito ? 'Dia da lenda desta temporada: feito.' : `Dia da lenda marcado: ${lendas.find(l => l.playerId === dia.playerId)?.nome} no próximo jogo em casa.`}</p>}
      {!lendas.length ? (
        <p className="text-[13px] text-dim">Quando um jogador marcante se aposenta (3+ temporadas aqui e conquistas com a camisa), ele vira lenda. Ring of Honor a partir de {MIN_RING} pontos de legado; camisa aposentada a partir de {MIN_CAMISA} ou com Hall of Fame.</p>
      ) : (
        <div className="divide-y divide-line2">
          {lendas.map(l => {
            const her = herdeiro(g, l);
            return (
              <div key={l.playerId} className="py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-[210px]"><b>#{l.numero} {l.nome}</b> <span className="text-faint">{l.pos}</span>{l.hof && <span className="tag ml-1 border-gold/60 text-goldhi">HoF</span>}</span>
                  <span className="text-[12.5px] text-dim">{l.de}–{l.ate} · {l.temporadas} temp.</span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-dim">{l.destaques.join(', ') || '—'}</span>
                  <span className="text-[12.5px]">legado <b>{l.legado}</b></span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {l.ring ? <span className="tag border-ice/50 text-ice">Ring {l.ring}</span>
                    : <button className="btn btn-sm btn-ghost" disabled={l.legado < MIN_RING} onClick={() => act(l.playerId, 'ring')}>Ring of Honor</button>}
                  {l.camisa ? <span className="tag border-gold/60 text-goldhi">#{l.numero} aposentada</span>
                    : <button className="btn btn-sm btn-gold" disabled={l.legado < MIN_CAMISA && !l.hof} onClick={() => act(l.playerId, 'camisa')}>Aposentar #{l.numero}</button>}
                  {l.ring && <button className={`btn btn-sm ${l.mentor ? 'btn-gold' : 'btn-ghost'}`} disabled={!l.mentor && mentores >= MAX_MENTORES} aria-pressed={!!l.mentor} onClick={() => act(l.playerId, 'mentor')}>{l.mentor ? `Assistente de ${l.pos} ✓` : `Assistente de ${l.pos}`}</button>}
                  {l.ring && (l.embaixador ? <span className="tag">Embaixador</span> : <button className="btn btn-sm btn-ghost" onClick={() => act(l.playerId, 'embaixador')}>Embaixador</button>)}
                  {l.ring && !dia && <button className="btn btn-sm btn-ghost" onClick={() => act(l.playerId, 'dia')}>Dia da lenda</button>}
                </div>
                {her && (
                  <details className="mt-1.5 text-[12.5px]">
                    <summary className="cursor-pointer text-dim">O novo {sobrenome(l.nome)}? {her.p.nome} (OVR {her.p.ovr})</summary>
                    <table className="tbl mt-1 max-w-[560px]">
                      <thead><tr><th>Por temporada no time</th><th className="num">{l.nome}</th><th className="num">{her.p.nome}</th></tr></thead>
                      <tbody>
                        <tr><td>OVR (pico × atual)</td><td className="num">{l.pico ?? '—'}</td><td className="num">{her.p.ovr}</td></tr>
                        <tr><td>Temporadas</td><td className="num">{l.temporadas}</td><td className="num">{her.temps}</td></tr>
                        {her.linhas.map(x => (
                          <tr key={x.label}><td>{x.label}</td><td className="num">{Math.round(x.lenda).toLocaleString('pt-BR')}</td>
                            <td className={`num ${x.atual >= x.lenda ? 'font-bold text-grass' : ''}`}>{Math.round(x.atual).toLocaleString('pt-BR')}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-2 text-[11.5px] text-faint">Ring of Honor: moral +2, reputação +1. Camisa: moral +4, reputação +2, $2M. Assistente (até {MAX_MENTORES}): jovens da posição evoluem mais. Embaixador: reputação +3. Dia da lenda (1 por temporada): próximo jogo em casa rende $1,5M e moral +3.</p>
    </Panel>
  );
}

/** Linha do tempo: vitórias por temporada, playoffs, títulos e conquistas individuais do ano. */
function LinhaDoTempo({ g, seasons }: { g: GameState; seasons: SeasonRecord[] }) {
  const ss = [...seasons].sort((a, b) => a.temporada - b.temporada);
  const premios = new Map<number, number>();
  for (const x of galeriaDoTime(g, g.userTeam)) premios.set(x[0], (premios.get(x[0]) ?? 0) + 1);
  const W = Math.max(1100, ss.length * 46), H = 210, base = 160, topo = 34, col = W / ss.length;
  const y = (v: number) => base - (v / 17) * (base - topo);
  const maxP = Math.max(1, ...premios.values());
  return (
    <Panel title="Linha do tempo da franquia" right={<span className="text-[11.5px] text-faint">barras: vitórias · bolinhas: conquistas individuais</span>}>
      <div className="overflow-x-auto">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Vitórias por temporada, com playoffs, títulos e prêmios">
          {[0, 9, 17].map(v => <g key={v}><line x1="0" x2={W} y1={y(v)} y2={y(v)} stroke="rgb(var(--ink-rgb) / .12)" strokeDasharray={v ? '3 4' : ''} /><text x="2" y={y(v) - 3} fontSize="9.5" fill="rgb(var(--ink-rgb) / .45)">{v}</text></g>)}
          {ss.map((r, i) => {
            const cx = i * col + col / 2, bw = Math.min(26, col * 0.6);
            const cor = r.superBowl ? '#c8a028' : r.playoffs ? 'var(--color-gold)' : 'rgb(var(--ink-rgb) / .28)';
            const n = premios.get(r.temporada) ?? 0;
            return (
              <g key={r.temporada}>
                <title>{`${r.temporada}: ${r.vitorias}-${r.derrotas}${r.empates ? `-${r.empates}` : ''}${r.superBowl ? ' · campeão' : r.playoffFinish ? ` · ${r.playoffFinish}` : r.playoffs ? ' · playoffs' : ''}${r.divisionTitle ? ' · título da divisão' : ''} · ${qtd(n, 'conquista individual', 'conquistas individuais')}`}</title>
                <rect x={cx - bw / 2} y={y(r.vitorias)} width={bw} height={base - y(r.vitorias)} rx="2" fill={cor} />
                <text x={cx} y={y(r.vitorias) - 4} fontSize="10" textAnchor="middle" fontWeight="700" fill="rgb(var(--ink-rgb) / .8)">{r.superBowl ? '🏆' : r.vitorias}</text>
                {r.divisionTitle && <rect x={cx - bw / 2} y={base + 3} width={bw} height="3" fill="var(--color-gold)" />}
                <text x={cx} y={base + 17} fontSize="10" textAnchor="middle" fill="rgb(var(--ink-rgb) / .6)">{String(r.temporada).slice(2)}</text>
                {n > 0 && <circle cx={cx} cy={base + 33} r={3 + (n / maxP) * 6} fill="#2f7d5b" opacity=".75" />}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="mt-1 text-[11.5px] text-faint">Dourado: campeão · azul: playoffs (traço embaixo: título da divisão) · cinza: fora dos playoffs.</p>
    </Panel>
  );
}

/** Galeria de patches da franquia: toda conquista individual de quem vestia a camisa naquele ano. */
/** Líderes de carreira da franquia: soma de todas as temporadas com a camisa do time. */
function LideresCarreira({ g }: { g: GameState }) {
  const [k, setK] = usePersistentState<string>('hist.lider', 'py');
  const chave = CHAVES_LIDER.find(c => c.k === k) ?? CHAVES_LIDER[0];
  const linhas = useMemo(() => lideresDaFranquia(g, g.userTeam, chave.k), [g, chave.k]);
  return (
    <Panel title="Líderes de carreira da franquia" right={
      <select className="sel" aria-label="Estatística dos líderes de carreira" value={chave.k} onChange={e => setK(e.target.value)}>
        {CHAVES_LIDER.map(c => <option key={c.k} value={c.k}>{c.label}</option>)}
      </select>}>
      {!linhas.length ? <p className="text-[13px] text-dim">Ninguém registrou {chave.label.toLowerCase()} com esta camisa ainda.</p> : (
        <table className="tbl"><thead><tr><th className="num">#</th><th>Jogador</th><th>POS</th><th className="num">Temporadas</th><th>Período</th><th className="num">{chave.label}</th></tr></thead><tbody>
          {linhas.map((l, i) => (
            <tr key={l[0]}>
              <td className="num text-faint">{i + 1}</td>
              <td>{l.ativo || g.aposentados?.[l[0]] ? <PlayerLink p={{ id: l[0], nome: l[1] }} /> : <span>{l[1]}</span>}{l.ativo && <span className="ml-1.5 text-[10.5px] text-gold">em atividade</span>}</td>
              <td className="text-dim">{l[2]}</td>
              <td className="num">{l[4]}</td>
              <td className="font-mono text-[11.5px] text-dim">{l[5] === l[6] ? l[5] : `${l[5]}–${l[6]}`}</td>
              <td className="num font-semibold">{l[3].toLocaleString('pt-BR')}</td>
            </tr>
          ))}
        </tbody></table>
      )}
      <p className="mt-2 text-[12px] text-faint">Soma de todas as temporadas de cada jogador com o time, incluindo a carreira real antes do jogo começar.</p>
    </Panel>
  );
}

function GaleriaFranquia({ g }: { g: GameState }) {
  const itens = galeriaDoTime(g, g.userTeam);
  const grupos = new Map<PatchId, ItemGaleria[]>();
  for (const x of itens) grupos.set(x[1], [...(grupos.get(x[1]) ?? []), x]);
  const ordem = [...grupos.entries()].sort((a, b) => ordemPatch(a[0]) - ordemPatch(b[0]));
  return (
    <Panel title="Galeria de patches da franquia" right={<span className="font-mono text-[11.5px] text-faint">{qtd(itens.length, 'conquista')}</span>}>
      {!ordem.length ? <p className="text-[13px] text-dim">Nenhum prêmio individual ainda. MVP, All-Pro, Pro Bowl, líderes e marcos de carreira conquistados com a sua camisa aparecem aqui.</p> : (
        <div className="grid gap-x-6 gap-y-3 md:grid-cols-2">
          {ordem.map(([id, xs]) => (
            <div key={id} className="flex items-start gap-3">
              <Patch id={id} anos={xs.map(x => x[0]).sort((a, b) => a - b)} size={44} legenda={false} />
              <div className="min-w-0 flex-1 text-[12.5px] leading-snug">
                {xs.slice(0, 6).map(x => (
                  <div key={`${x[0]}${x[2]}`} className="truncate"><span className="text-faint tabular-nums">{x[0]}</span> <PlayerLink p={{ id: x[2], nome: x[3] }} /> <span className="text-faint">{x[4]}</span></div>
                ))}
                {xs.length > 6 && <div className="text-faint">+{xs.length - 6}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

export default function HistoryScreen() {
  const { st } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const h: FranchiseHistory | undefined = g.historico?.[g.userTeam];

  if (!h || h.seasons.length === 0) {
    return (<div className="space-y-4">
      <Panel title="Histórico da Franquia">
        <div className="px-5 py-10 text-center">
          <div className="font-disp text-[26px] font-bold text-dim">Nenhuma temporada registrada ainda</div>
          <p className="mt-2 font-mono text-[12.5px] text-faint">
            A retrospectiva começa ao fim da primeira temporada. Campanhas, playoffs e líderes da franquia serão registrados automaticamente.
          </p>
        </div>
      </Panel>
      <LideresCarreira g={g} />
    </div>);
  }

  const leaderRow = (label: string, val: { nome: string; valor: number } | null, suffix = '') => (
    <tr>
      <td className="font-mono text-[12px] text-dim">{label}</td>
      <td className="num font-mono text-[12.5px]">
        {val ? <><b className="text-ink">{val.nome}</b> <span className="text-goldhi">{val.valor}{suffix}</span></> : <span className="text-faint">—</span>}
      </td>
    </tr>
  );
  const recentSeasons = [...h.seasons].sort((a, b) => b.temporada - a.temporada).slice(0, 8).reverse();

  return (
    <div className="space-y-5">
      {/* cabeçalho */}
      <div className="relative overflow-hidden border-2 border-gold/40 bg-pitcho px-5 py-4" style={{ boxShadow: '6px 6px 0 rgb(var(--ink-rgb) / 0.14)' }}>
        <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2">
          <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={46} />
          <div>
            <div className="font-disp text-[13px] font-semibold text-faint">Histórico da Franquia</div>
            <h1 className="font-disp text-[32px] font-extrabold leading-none ">
              {t.cidade} <span className="text-goldhi">{t.nome}</span>
            </h1>
          </div>
          <div className="ml-auto flex items-center gap-5">
            <button className="btn btn-sm btn-ghost" onClick={() => baixarAlmanaque(g)} title="Página HTML com campanhas, títulos, lendas e prêmios, para guardar ou compartilhar">Baixar almanaque</button>
            {h.superBowls > 0 && (
              <div className="text-center">
                <div className="font-disp text-[36px] font-black leading-none text-goldhi">{h.superBowls}</div>
                <div className="font-disp text-[11px] font-bold text-gold">Super Bowls</div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* conquistas */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {[
          { l: 'Super Bowls', v: h.superBowls, c: 'var(--color-goldhi)' },
          { l: 'Aparições SB', v: h.superBowlAppearances, c: 'var(--color-gold)' },
          { l: 'Playoffs', v: h.playoffAppearances, c: 'var(--color-grass)' },
          { l: 'Títulos Div.', v: h.divisionTitles, c: 'var(--color-ice)' },
          { l: 'Temp. vencedoras', v: h.winningSeasons, c: 'var(--color-grass)' },
          { l: 'Temp. perdedoras', v: h.losingSeasons, c: 'var(--color-blood)' },
        ].map(x => (
          <div key={x.l} className="panel px-4 py-3 text-center">
            <div className="font-disp text-[28px] font-black leading-none" style={{ color: x.c as string }}>{x.v}</div>
            <div className="mt-1 font-disp text-[11px] font-semibold text-faint">{x.l}</div>
          </div>
        ))}
      </div>

      <Panel title="Trajetória recente" right={<span className="font-mono text-[11.5px] text-faint">Últimas {recentSeasons.length} temporadas</span>}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {recentSeasons.map(season => {
            const played = season.vitorias + season.derrotas + season.empates;
            const winPct = played ? (season.vitorias + season.empates * 0.5) / played : 0;
            const diff = season.pf - season.pc;
            return <div key={season.temporada} className="border border-line2 bg-panel2 px-2.5 py-2">
              <div className="flex items-center justify-between font-mono text-[11.5px] text-faint"><span>{season.temporada}</span><span>{season.playoffFinish ?? (season.superBowl ? 'Campeão' : season.playoffs ? 'Playoffs' : '—')}</span></div>
              <div className="mt-1 font-disp text-[17px] font-bold text-ink">{season.vitorias}-{season.derrotas}{season.empates ? `-${season.empates}` : ''}</div>
              <div className="mt-1 h-1.5 bg-pitcho"><div className="h-full bg-grass" style={{ width: `${Math.round(winPct * 100)}%` }} /></div>
              <div className={`mt-1 font-mono text-[11.5px] ${diff > 0 ? 'text-grass' : diff < 0 ? 'text-blood' : 'text-faint'}`}>Saldo {diff > 0 ? '+' : ''}{diff}</div>
            </div>;
          })}
          {!recentSeasons.length && <p className="col-span-full py-3 font-mono text-[12px] text-faint">Os resultados aparecerão após a primeira temporada.</p>}
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* records */}
        <Panel title="Records da franquia">
          <dl className="space-y-2.5 font-mono text-[13px]">
            <div className="flex justify-between border-b border-line2 pb-2">
              <span className="text-dim">Melhor temporada</span>
              <b className="text-grass">{h.bestRecord}</b>
            </div>
            <div className="flex justify-between border-b border-line2 pb-2">
              <span className="text-dim">Pior temporada</span>
              <b className="text-blood">{h.worstRecord}</b>
            </div>
            <div className="flex justify-between border-b border-line2 pb-2">
              <span className="text-dim">Maior sequência de vitórias</span>
              <b className="text-grass">{h.longestWinStreak} jogos</b>
            </div>
            <div className="flex justify-between">
              <span className="text-dim">Maior sequência de derrotas</span>
              <b className="text-blood">{h.longestLoseStreak} jogos</b>
            </div>
          </dl>
        </Panel>

        {/* líderes de todos os tempos */}
        <Panel title="Melhor temporada individual" pad={false}>
          <table className="tbl">
            <tbody>
              {leaderRow('Jardas de passe', h.allTimeLeaders.passingYds, ' jd')}
              {leaderRow('TDs passados', h.allTimeLeaders.passingTds)}
              {leaderRow('Jardas corridas', h.allTimeLeaders.rushYds, ' jd')}
              {leaderRow('TDs corridos', h.allTimeLeaders.rushTds)}
              {leaderRow('Jardas recebidas', h.allTimeLeaders.receivingYds, ' jd')}
              {leaderRow('Sacks', h.allTimeLeaders.sacks)}
              {leaderRow('Tackles', h.allTimeLeaders.tackles)}
            </tbody>
          </table>
        </Panel>
      </div>

      <LinhaDoTempo g={g} seasons={h.seasons} />
      <LideresCarreira g={g} />
      <LendasFranquia g={g} />
      <GaleriaFranquia g={g} />

      {/* histórico de temporadas */}
      <Panel title={`Temporadas registradas (${h.seasons.length})`} pad={false}>
        <div className="max-h-[460px] overflow-y-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Temp.</th><th className="num">V</th><th className="num">D</th><th className="num">E</th>
                <th className="num">PF</th><th className="num">PC</th><th>Pós-temporada</th><th>Seed</th><th>Título Div.</th><th>Técnico</th>
              </tr>
            </thead>
            <tbody>
              {[...h.seasons].reverse().map((s: SeasonRecord) => (
                <tr key={s.temporada}>
                  <td className="font-disp font-bold text-goldhi">{s.temporada}</td>
                  <td className="num font-bold text-grass">{s.vitorias}</td>
                  <td className="num text-blood">{s.derrotas}</td>
                  <td className="num text-faint">{s.empates}</td>
                  <td className="num">{s.pf}</td>
                  <td className="num">{s.pc}</td>
                  <td>{s.playoffs ? <span className={`tag ${s.superBowl ? 'border-goldhi text-goldhi' : 'border-grass/60 text-grass'}`}>{s.playoffFinish ?? (s.superBowl ? 'Campeão' : 'Playoffs')}</span> : <span className="text-faint">—</span>}</td>
                  <td className="font-mono text-gold">{s.seed ? `#${s.seed}` : '—'}</td>
                  <td>{s.divisionTitle ? <span className="tag border-gold/60 text-gold">SIM</span> : <span className="text-faint">—</span>}</td>
                  <td className="text-dim">{s.coach ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
