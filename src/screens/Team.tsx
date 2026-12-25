import { jaFalou } from '../game/locker';
import { Dobra } from '../components/Dobra';
import { LinkSiglas } from '../components/Ajuda';
import { bonusEncaixe } from '../game/visitas';
import { candidatosFisio, emFisio, motivoFisio, noPlano, RISCO_FISIO, TREINO_FISIO, vagasFisio } from '../game/fisio';
import { bonusTreinador } from '../game/treinadores';
import { bonusMentoria, MAX_MENTORIAS, mentorias, MORAL_MENTOR, paresPossiveis } from '../game/mentores';
import { TagCapitao, TagPersonalidade } from '../components/Tracos';
import { personalidade } from '../game/personalidade';
import { bonusPalavra, reputacaoPalavra } from '../game/palavra';
import { sobrenome } from '../game/nome';
import { Fragment, useMemo, useState } from 'react';
import { DC_STYLES, OC_STYLES, encaixeEstilo, rotuloEncaixe, styleOf, type CoordStyle } from '../game/coordinators';
import { usePersistentState } from '../state/persist';
import { IR_MIN_SEMANAS, IR_RETORNOS, RECAIDA_SEMANAS, podeIr, podeVoltarIr } from '../game/injuries';
import { useGame } from '../state/store';
import { teamById, playersOf, staffOf, capUsed, capHitOf, standings, fmtM } from '../game/season';
import { cotacaoDespejo } from '../game/aitrades';
import { capitaes, capitaesPorUnidade, MAX_CAPITAES, MORAL_CAPITAO_AJUDA, MORAL_CAPITAO_ATRAPALHA, podeSerCapitao, sugestaoCapitaes } from '../game/capitaes';
import { cabeNaUnidade, forcaCapitao, UNIDADE_INFO, UNIDADES } from '../game/unidades';
import { esperaConversa, opcoesConversa, termometro } from '../game/termometro';
import { VestiarioChip } from '../components/VestiarioChip';
import { carenciasElenco, contratosRuins, gastoPorPosicao, idadeTitulares, titularesEnvelhecendo } from '../game/valor';
import { attrsDaPosicao, encaixeFoco, ganhoSemanal, INTENSIDADE_INFO, MAX_INDIVIDUAL, recomendacoesTreino, resumoTreino, textoAttrs } from '../game/training';
import { ATTR_KEYS, ATTR_FULL, UNIT_OF, POS_LABEL } from '../game/data';
import { Panel, PosBadge, Ovr, Bar, AttrCell } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import { FranchiseMomentPanel } from './Club';
import { cutImpact } from '../game/offseason';
import { deadCapIfCut } from '../game/contracts';
import { canPlayThrough, riskOf } from '../game/locker';
import type { AttrKey, Focus, Player, PlaybookStyle, Pos, Unit } from '../game/types';

type SortKey = 'pos' | 'nome' | 'idade' | 'ovr' | 'salario' | 'contrato' | AttrKey;


/** Nota editável: clique para corrigir a avaliação de um jogador (Enter salva, Esc cancela). */
function OvrEdit({ p, pot }: { p: Player; pot?: number }) {
  const { dispatch } = useGame();
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(String(p.ovr));
  if (!editing) return (
    <button type="button" className="cursor-pointer rounded-[2px] px-1 hover:bg-raise" title={`Editar a nota de ${p.nome}`}
      onClick={e => { e.stopPropagation(); setV(String(p.ovr)); setEditing(true); }}>
      <Ovr v={p.ovr} pot={pot} />
    </button>
  );
  const commit = () => {
    const n = Number(v);
    if (Number.isFinite(n) && n !== p.ovr) dispatch({ type: 'EDIT_OVR', playerId: p.id, ovr: n });
    setEditing(false);
  };
  return (
    <input autoFocus type="number" min={30} max={99} value={v} aria-label={`Nota de ${p.nome}`}
      className="w-[54px] rounded-[2px] border border-gold bg-panel px-1 py-0.5 text-right text-[13px] font-bold text-ink"
      onClick={e => e.stopPropagation()} onChange={e => setV(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }} />
  );
}

export function RosterScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const [filter, setFilter] = usePersistentState<'ALL' | Unit | 'PS'>('roster.unit', 'ALL');
  const [position, setPosition] = usePersistentState<Pos | 'ALL'>('roster.pos', 'ALL');
  const [playerStatus, setPlayerStatus] = usePersistentState<'ALL' | 'TIT' | 'RES' | 'PS' | 'INJURED'>('roster.status', 'ALL');
  const [search, setSearch] = useState('');
  const [sort, setSort] = usePersistentState<{ k: SortKey; dir: 1 | -1 }>('roster.sort', { k: 'ovr', dir: -1 });
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const roster = useMemo(() => {
    let ps = playersOf(g, t.id);
    if (filter === 'PS') ps = ps.filter(p => p.status === 'PS');
    else if (filter !== 'ALL') ps = ps.filter(p => (p.status !== 'PS' && p.status !== 'IR') && UNIT_OF[p.pos] === filter);
    if (position !== 'ALL') ps = ps.filter(p => p.pos === position);
    if (playerStatus === 'INJURED') ps = ps.filter(p => p.lesao > 0);
    else if (playerStatus !== 'ALL') ps = ps.filter(p => p.status === playerStatus);
    const query = search.trim().toLocaleLowerCase('pt-BR');
    if (query) ps = ps.filter(p => p.nome.toLocaleLowerCase('pt-BR').includes(query));
    const val = (p: Player): number | string => {
      if (sort.k === 'pos') return p.pos;
      if (sort.k === 'nome') return p.nome;
      if (sort.k in p.attrs) return p.attrs[sort.k as AttrKey];
      return (p as unknown as Record<string, number>)[sort.k] ?? 0;
    };
    return [...ps].sort((a, b) => {
      const va = val(a); const vb = val(b);
      const c = typeof va === 'string' ? String(va).localeCompare(String(vb)) : (va as number) - (vb as number);
      return c * sort.dir || b.ovr - a.ovr;
    });
  }, [g, t.id, filter, position, playerStatus, search, sort]);

  const fullRoster = playersOf(g, t.id);
  const ativos = fullRoster.filter(p => (p.status !== 'PS' && p.status !== 'IR'));
  const titularAtaque = ativos.filter(p => p.status === 'TIT' && ['QB', 'RB', 'WR', 'TE', 'OL'].includes(p.pos)).length;
  const titularDefesa = ativos.filter(p => p.status === 'TIT' && ['DL', 'LB', 'CB', 'S'].includes(p.pos)).length;
  const psCount = playersOf(g, t.id).filter(p => p.status === 'PS');
  const folha = capUsed(g, t.id);
  const capPct = (folha / g.settings.cap) * 100;

  const clickSort = (k: SortKey) =>
    setSort(s => (s.k === k ? { k, dir: s.dir === 1 ? -1 : 1 } : { k, dir: k === 'nome' || k === 'pos' ? 1 : -1 }));
  const th = (k: SortKey, label: string, num = false, full?: string) => (
    <th className={`${num ? 'num' : ''} cursor-pointer select-none hover:text-goldhi`} onClick={() => clickSort(k)}
      title={full ? `${full} — clique para ordenar` : 'Clique para ordenar'}>
      {label}{sort.k === k ? (sort.dir === -1 ? ' ▾' : ' ▴') : ''}
    </th>
  );

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {([['ALL', 'Todos'], ['OF', 'Ataque'], ['DF', 'Defesa'], ['ST', 'Especiais'], ['PS', 'Practice Squad']] as const).map(([k, l]) => (
            <button key={k} className={`btn btn-sm ${filter === k ? 'btn-gold' : ''}`} onClick={() => setFilter(k)}>{l}</button>
          ))}
          <span className="ml-auto font-mono text-[12px] text-dim">
            Ativos <b className={ativos.length > 53 ? 'text-blood' : 'text-ink'}>{ativos.length}</b>/53 ·
            Titulares <b className={titularAtaque > 11 || titularDefesa > 11 ? 'text-blood' : 'text-ink'}>AT {titularAtaque}/11 · DEF {titularDefesa}/11</b> ·
            PS <b className="text-ink">{psCount.length}</b>/10
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 border border-line2 bg-panel2 px-2.5 py-2">
          <input aria-label="Buscar jogador por nome" className="min-w-[190px] flex-1 border border-line bg-panel px-2 py-1.5 font-mono text-[11px] text-ink placeholder:text-faint focus:border-gold focus:outline-none" placeholder="Buscar jogador..." value={search} onChange={e => setSearch(e.target.value)} />
          <label className="flex items-center gap-1.5 font-mono text-[11.5px] text-faint">Posição
            <select aria-label="Filtrar plantel por posição" className="sel" value={position} onChange={e => setPosition(e.target.value as Pos | 'ALL')}>
              <option value="ALL">Todas</option>
              {(['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'] as Pos[]).map(pos => <option key={pos} value={pos}>{pos}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5 font-mono text-[11.5px] text-faint">Situação
            <select aria-label="Filtrar plantel por situação" className="sel" value={playerStatus} onChange={e => setPlayerStatus(e.target.value as typeof playerStatus)}>
              <option value="ALL">Todas</option><option value="TIT">Titulares</option><option value="RES">Reservas</option><option value="PS">Practice Squad</option><option value="INJURED">Lesionados</option>
            </select>
          </label>
          {(search || position !== 'ALL' || playerStatus !== 'ALL' || filter !== 'ALL') && <button className="btn btn-sm btn-ghost" onClick={() => { setSearch(''); setPosition('ALL'); setPlayerStatus('ALL'); setFilter('ALL'); }}>Limpar</button>}
          <span className="ml-auto"><LinkSiglas grupo="Elenco" /></span><span className="whitespace-nowrap font-mono text-[11.5px] text-dim">Exibindo <b className="text-ink">{roster.length}</b> de {fullRoster.length}</span>
        </div>
      </div>

      <Dobra id="capitaes" titulo="Capitães" resumo={capitaes(g).map(p => p.nome).join(', ') || 'O grupo escolhe na primeira semana, se você não escolher'}><PainelCapitaes /></Dobra>
      <Panel
        title={`Elenco — ${t.cidade} ${t.nome}`}
        pad={false}
        right={
          <div className="flex items-center gap-3 font-mono text-[12px]">
            <span className={folha > g.settings.cap ? 'text-blood' : 'text-dim'}>Folha: <b>{fmtM(folha)}</b> / {fmtM(g.settings.cap)}</span>
            <span className="w-28"><Bar pct={capPct} color={capPct > 100 ? 'var(--color-blood)' : capPct > 88 ? 'var(--color-gold)' : 'var(--color-grass)'} /></span>
          </div>
        }
      >
        {folha > g.settings.cap && (
          <div className="border-b border-blood/40 bg-[rgba(210,31,60,0.1)] px-3.5 py-2 font-mono text-[12px] text-blood">
            ⚠ ACIMA DO TETO SALARIAL em {fmtM(folha - g.settings.cap)} — o clube não pode contratar até regularizar.
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                {th('pos', 'POS', false, 'Posição')}
                {th('nome', 'Jogador', false, 'Nome')}
                {th('idade', 'Idade', true, 'Idade — jovens evoluem com tempo de jogo, veteranos declinam')}
                {th('ovr', 'OVR', true, 'Overall — média ponderada dos atributos (85+ elite, 75+ titular)')}
                <th key="clutch" className="num" title="Clutch — resposta em quarto período e jogo de até uma posse">CLT</th>
                {ATTR_KEYS.map(a => th(a.k as AttrKey, a.s, true, ATTR_FULL[a.k]))}
                {th('salario', 'Salário', true, 'Salário-base anual (cap hit inclui bônus amortizado)')}
                {th('contrato', 'Contr.', true, 'Anos restantes de contrato — 1 ano = pode renovar ou usar tag')}
                <th>Sit.</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {roster.map(p => (
                <tr key={p.id} className={p.lesao > 0 ? 'opacity-60' : ''}>
                  <td><PosBadge pos={p.pos} /></td>
                  <td className="max-w-[190px] truncate">
                    <PlayerLink p={p} face /><TagCapitao p={p} />
                    {p.rookie && <span className="tag ml-2 border-gold/50 text-gold" title="Novato">R</span>}
                    {p.tag && <span className="tag ml-2 border-ice/60 text-ice" title="Franchise tag">TAG</span>}
                  </td>
                  <td className="num">{p.idade}</td>
                  <td className="num"><OvrEdit p={p} pot={p.rookie ? p.pot : undefined} /></td>
                  <td className={`num font-bold ${p.clutchRating >= 80 ? 'text-grass' : p.clutchRating <= 40 ? 'text-blood' : 'text-goldhi'}`}>{p.clutchRating}</td>
                  {ATTR_KEYS.map(a => <td key={a.k} className="num"><AttrCell v={p.attrs[a.k]} /></td>)}
                  <td className="num text-goldhi">{fmtM(p.salario)}</td>
                  <td className="num">{p.contrato}a{p.contrato === 1 ? ' ⚠' : ''}</td>
                  <td>
                    {p.lesao > 0
                      ? <span className="tag border-blood/60 text-blood">DM {p.lesao}sem</span>
                      : p.suspenso ? <span className="tag whitespace-nowrap border-blood/60 text-blood" title={p.suspenso.recurso ? 'Recorreu: joga até a decisão' : 'Fora por punição da liga'}>{p.suspenso.recurso ? 'Recurso' : `Susp. ${p.suspenso.jogos}`}</span>
                      : p.status === 'TIT' ? <span className="tag border-grass/60 text-grass">TIT</span>
                        : p.status === 'RES' ? <span className="tag border-line text-dim">RES</span>
                          : <span className="tag border-ice/50 text-ice">PS</span>}
                  </td>
                  <td>
                    <div className="flex gap-1">
                      {(['TIT', 'RES', 'PS'] as const).map(s2 => (
                        <button key={s2} aria-pressed={p.status === s2}
                          className={`btn btn-sm ${p.status === s2 ? (s2 === 'TIT' ? 'btn-gold' : '') : 'btn-ghost'}`}
                          disabled={p.status === s2 || (s2 === 'TIT' && (
                            (['QB', 'RB', 'WR', 'TE', 'OL'].includes(p.pos) && titularAtaque >= 11)
                            || (['DL', 'LB', 'CB', 'S'].includes(p.pos) && titularDefesa >= 11)
                            || ((p.pos === 'K' || p.pos === 'P') && ativos.some(x => x.pos === p.pos && x.status === 'TIT'))
                          ))}
                          title={s2 === 'TIT' && p.status !== 'TIT' && (titularAtaque >= 11 || titularDefesa >= 11) ? 'Limite de 11 titulares atingido nessa unidade' : undefined}
                          onClick={() => dispatch({ type: 'SET_STATUS', playerId: p.id, status: s2 })}>
                          {s2}
                        </button>
                      ))}
                      {p.contrato === 1 && !p.tag && (p.status !== 'PS' && p.status !== 'IR') && (
                        <button className="btn btn-sm btn-ghost text-ice" title="Aplicar franchise tag"
                          onClick={() => dispatch({ type: 'TAG', playerId: p.id })}>TAG</button>
                      )}
                    </div>
                  </td>
                  <td>
                    {confirmId === p.id ? (
                      <div className="flex flex-wrap items-center gap-1">
                        {(() => { const ci = cutImpact(g, p); return <span className={`w-full max-w-[260px] text-[11.5px] leading-snug ${ci.estrela ? 'font-semibold text-blood' : 'text-dim'}`}>{ci.estrela ? '⚠ Estrela do elenco. ' : ''}{ci.texto}</span>; })()}
                        <button className="btn btn-sm btn-danger" onClick={() => { dispatch({ type: 'RELEASE', playerId: p.id }); setConfirmId(null); }}>Confirmar</button>
                        <button className="btn btn-sm btn-ghost" onClick={() => setConfirmId(null)}>Não</button>
                      </div>
                    ) : (
                      <button className="btn btn-sm btn-ghost hover:text-blood" onClick={() => setConfirmId(p.id)} aria-label={`Cortar ${p.nome}`}>Cortar</button>
                    )}
                  </td>
                </tr>
              ))}
              {!roster.length && <tr><td colSpan={19} className="py-6 text-center text-faint">Nenhum jogador neste filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
      <TermometroVestiario />
    </div>
  );
}

function Faisca({ v }: { v: number[] }) {
  if (v.length < 2) return <span className="text-faint">–</span>;
  const W = 56, H = 16, lo = Math.min(...v, 40), hi = Math.max(...v, 90);
  const pts = v.map((x, i) => `${(i / (v.length - 1)) * W},${H - ((x - lo) / (hi - lo || 1)) * H}`).join(' ');
  const cai = v[v.length - 1] < v[0] - 2, sobe = v[v.length - 1] > v[0] + 2;
  return <svg width={W} height={H} aria-hidden className="inline-block align-middle"><polyline points={pts} fill="none" strokeWidth="1.6"
    stroke={cai ? 'var(--color-blood)' : sobe ? 'var(--color-grass)' : 'var(--color-dim)'} /></svg>;
}

/** Quem está insatisfeito ou caindo, o que mexeu na moral e o que ele postou. */
function PainelCapitaes() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const caps = capitaes(g), por = capitaesPorUnidade(g);
  const extras = caps.filter(p => !UNIDADES.some(u => por[u]?.id === p.id));
  const papel = (m: number) => m >= MORAL_CAPITAO_AJUDA ? { t: 'segura o grupo', c: 'text-grass' } : m < MORAL_CAPITAO_ATRAPALHA ? { t: 'contamina o grupo', c: 'text-blood' } : { t: 'sem efeito com essa moral', c: 'text-faint' };
  return (
    <Panel title="Capitães" right={<span className="text-[12px] text-faint">{caps.length} de {MAX_CAPITAES}</span>}>
      <div className="grid gap-3 md:grid-cols-3">
        {UNIDADES.map(u => {
          const p = por[u], sug = p ? [] : sugestaoCapitaes(g, u).slice(0, 3);
          const f = forcaCapitao(p);
          return (
            <div key={u} className="min-w-0 border border-line2 px-3 py-2 text-[13px]" data-unidade={u}>
              <div className="mb-1 text-[12px] text-dim">{UNIDADE_INFO[u].label}</div>
              {p ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-flex flex-wrap items-center gap-1.5"><PosBadge pos={p.pos} /><PlayerLink p={p} /><TagPersonalidade p={p} /></span>
                    <div className="mt-0.5 text-[12px]"><span className="text-dim">Moral {p.moral}:</span> <span className={papel(p.moral).c}>{papel(p.moral).t}</span></div>
                    <div className={`text-[12px] ${f > 0 ? 'text-grass' : f < 0 ? 'text-blood' : 'text-faint'}`}>{f ? `${f > 0 ? '+' : '−'}${String(Math.abs(f)).replace('.', ',')} em ${UNIDADE_INFO[u].efeito}` : p.lesao > 0 ? 'Machucado: sem efeito em campo' : 'Sem efeito em campo'}</div>
                  </div>
                  <button className="btn btn-sm btn-ghost shrink-0" title="Perder a braçadeira custa 6 de moral" onClick={() => dispatch({ type: 'CAPITAO', playerId: p.id, nomear: false })}>Tirar</button>
                </div>
              ) : (
                <select className="sel w-full" aria-label={`Nomear capitão: ${UNIDADE_INFO[u].label}`} value="" onChange={e => e.target.value && dispatch({ type: 'CAPITAO', playerId: e.target.value, nomear: true, unidade: u })}>
                  <option value="">Nomear capitão…</option>
                  <optgroup label="Sugeridos">{sug.map(x => <option key={x.id} value={x.id}>{x.nome} ({x.pos}, moral {x.moral}{personalidade(x) === 'lider' ? ', líder' : ''})</option>)}</optgroup>
                  <optgroup label="Outros">{g.players.filter(x => podeSerCapitao(g, x) && cabeNaUnidade(x, u) && !caps.includes(x) && !sug.includes(x)).sort((a, b) => b.ovr - a.ovr).map(x => <option key={x.id} value={x.id}>{x.nome} ({x.pos}, moral {x.moral})</option>)}</optgroup>
                </select>)}
            </div>);
        })}
      </div>
      {extras.map(p => (
        <div key={p.id} className="mt-2 flex items-center gap-2 text-[13px]"><PosBadge pos={p.pos} /><PlayerLink p={p} /><span className="text-[12px] text-faint">capitão sem unidade: ajuda no vestiário, não em campo</span>
          <button className="btn btn-sm btn-ghost ml-auto shrink-0" onClick={() => dispatch({ type: 'CAPITAO', playerId: p.id, nomear: false })}>Tirar</button></div>))}
      <p className="mt-2 text-[12px] text-faint">A partir da 2ª derrota seguida, cada capitão com moral {MORAL_CAPITAO_AJUDA}+ devolve 1 de moral ao grupo por semana; abaixo de {MORAL_CAPITAO_ATRAPALHA}, tira 1. Quem tem perfil de líder devolve 2. Trocar ou dispensar um capitão durante a temporada custa 2 de moral ao grupo.</p>
    </Panel>
  );
}

function TermometroVestiario() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const [todos, setTodos] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const linhas = useMemo(() => termometro(g), [g]), semAcao = g.settings.fase !== 'OFF' && jaFalou(g);
  const vis = todos ? linhas : linhas.slice(0, 10);
  const cor = (m: number) => m < 50 ? 'text-blood' : m < 65 ? 'text-goldhi' : 'text-grass';
  return (
    <Panel title="Termômetro do vestiário" pad={false} right={<span className="flex items-center gap-2"><VestiarioChip />
      <button className="btn btn-sm btn-ghost" onClick={() => setTodos(v => !v)}>{todos ? 'Só os 10 em risco' : `Todos (${linhas.length})`}</button></span>}>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Jogador</th><th className="num">Moral</th><th>Últimas semanas</th><th>O que mexeu</th><th>Nas redes</th><th /></tr></thead>
          <tbody>{vis.map(({ p, hist, tendencia, eventos, post, fatores, promessa, tende }) => (<Fragment key={p.id}>
            <tr>
              <td><span className="inline-flex items-center gap-1.5"><PosBadge pos={p.pos} /><PlayerLink p={p} /><TagCapitao p={p} /><TagPersonalidade p={p} /></span></td>
              <td className={`num font-semibold ${cor(p.moral)}`}>{p.moral}{tendencia !== 0 && <span className="ml-1 text-[11px] font-normal text-faint">{tendencia > 0 ? '+' : ''}{tendencia}</span>}
                {Math.abs(tende - p.moral) >= 4 && <div className="text-[11px] font-normal text-faint">tende a {tende}</div>}</td>
              <td><Faisca v={hist} /></td>
              <td style={{ whiteSpace: "normal" }} className="max-w-[320px] text-[12px] text-dim">{[...eventos.map(e => `${e.txt} (${e.d > 0 ? '+' : ''}${e.d}, ${e.ano === g.settings.temporada ? (e.semana ? `sem. ${e.semana}` : "offseason") : e.ano})`), ...fatores].join(' · ') || '–'}</td>
              <td style={{ whiteSpace: "normal" }} className="max-w-[300px] text-[12px] italic text-faint">{post ?? '–'}</td>
              <td className="text-right">
                {promessa && <span className="tag mr-1.5 border-gold/60 text-gold" title={promessa.tipo === 'snaps' ? `Titular até a semana ${promessa.prazo}` : 'Estender o contrato até o fim da temporada'}>
                  promessa: {promessa.tipo === 'snaps' ? `titular até sem. ${promessa.prazo}` : 'renovação'}</span>}
                {(() => { const esp = esperaConversa(g, p.id); return esp
                  ? <span className="text-[11px] text-faint" title="Conversas seguidas perdem efeito">conversa em {esp} sem.</span>
                  : <button className="btn btn-sm btn-ghost" disabled={semAcao && g.pedidoConversa?.pid !== p.id} title={semAcao ? 'Você já usou a ação de vestiário desta semana' : 'Usa a ação de vestiário da semana'} aria-expanded={aberto === p.id} onClick={() => setAberto(aberto === p.id ? null : p.id)}>Conversar</button>; })()}
              </td>
            </tr>
            {aberto === p.id && <tr><td colSpan={6} className="bg-panel2">
              <div className="flex flex-wrap gap-2 py-1">
                {opcoesConversa(g, p).map(o => (
                  <button key={o.id} disabled={!o.ok} className="btn btn-sm btn-ghost flex-col items-start text-left" title={o.ok ? o.desc : 'Não cabe agora'}
                    onClick={() => { dispatch({ type: 'CONVERSAR', playerId: p.id, opcao: o.id, iniciativa: g.pedidoConversa?.pid !== p.id }); setAberto(null); }}>
                    <span className="font-semibold">{o.label}</span><span className="text-[11px] font-normal text-faint">{o.desc}</span>
                  </button>))}
              </div>
            </td></tr>}
          </Fragment>))}</tbody>
        </table>
      </div>
      <p className="px-4 py-2 text-[11.5px] text-faint">Ordenado por risco: moral baixa ou em queda primeiro. Cada jogador tende a um ponto próprio, que depende da campanha, do entrosamento, do papel dele, do contrato e da personalidade. A moral mexe com o rendimento, os impasses de contrato e as respostas à imprensa.</p>
      <Palavra />
    </Panel>
  );
}

/** Promessas já encerradas e o que elas valem nas renovações. */
function Palavra() {
  const { st } = useGame();
  const g = st.game!;
  const l = g.palavra ?? [];
  if (!l.length) return null;
  const v = bonusPalavra(g), ok = l.filter(x => x.ok).length;
  return (
    <details className="border-t border-line2 px-4 py-2.5 text-[12.5px]" data-palavra>
      <summary className="cursor-pointer text-dim">Sua palavra: <b className={v >= 4 ? 'text-grass' : v <= -5 ? 'text-blood' : 'text-ink'}>{reputacaoPalavra(v)}</b>. {ok} cumprida(s), {l.length - ok} quebrada(s), {v >= 0 ? '+' : ''}{v} na chance de renovar</summary>
      <ul className="mt-2 space-y-1">
        {[...l].reverse().slice(0, 10).map((x, i) => <li key={i}><span className={x.ok ? 'text-grass' : 'text-blood'}>{x.ok ? 'Cumprida' : 'Quebrada'}</span> <span className="text-dim">{x.ano}: {x.tipo === 'snaps' ? 'titularidade' : 'renovação'} para {x.nome}</span></li>)}
      </ul>
      <p className="mt-2 text-[11.5px] text-faint">Cada promessa cumprida vale +2, e cada quebrada, −5. O efeito cai em até 3 temporadas e dobra com o próprio jogador. Com fama ruim, prometer rende metade da moral.</p>
    </details>
  );
}

const ROSTER_POSITIONS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];

/** Visão de planejamento de contratos, necessidade por posição e impacto no cap. */
/** Linha do tempo do cap: teto projetado, contratos, dead cap e espaço de cada temporada, num só lugar. */
function CapTimeline() {
  const { st } = useGame();
  const g = st.game!;
  const team = teamById(g, g.userTeam);
  const todos = playersOf(g, team.id);
  const anos = [0, 1, 2, 3].map(i => {
    const teto = Math.round(g.settings.cap * Math.pow(1 + g.settings.tvGrowth / 100, i));
    const contratos = Math.round(todos.reduce((t, p) => t + (p.contract?.capHits?.[i] ?? (i === 0 ? p.salario : 0)), 0) * 10) / 10;
    const dead = i === 0 ? (team.deadCap ?? 0) : i === 1 ? (team.deadCapProx ?? 0) : 0;
    const credito = i === 0 ? (team.rollover ?? 0) : 0;
    const sob = todos.filter(p => (p.contract?.capHits?.length ?? p.contrato) > i).length;
    const vencem = todos.filter(p => (p.contract?.capHits?.length ?? p.contrato) === i + 1);
    const livres = todos.filter(p => p.contract?.saidaApos != null && p.contract.saidaApos <= i && (p.contract.capHits.length > i));
    const maiores = [...todos].filter(p => (p.contract?.capHits?.[i] ?? (i === 0 ? p.salario : 0)) > 0)
      .sort((a, b) => (b.contract?.capHits?.[i] ?? 0) - (a.contract?.capHits?.[i] ?? 0)).slice(0, 3);
    return { i, ano: g.settings.temporada + i, teto, contratos, dead, credito, livre: Math.round((teto + credito - contratos - dead) * 10) / 10, sob, vencem, livres, maiores };
  });
  const escala = Math.max(...anos.map(a => Math.max(a.teto + a.credito, a.contratos + a.dead)));
  const pct = (v: number) => `${Math.max(0, v / escala * 100)}%`;
  return (
    <Panel title="Linha do tempo do cap" pad={false}
      right={<span className="flex items-center gap-3 text-[11.5px] text-faint">
        <span><i className="mr-1 inline-block h-2 w-2 bg-gold align-middle" />contratos</span>
        <span><i className="mr-1 inline-block h-2 w-2 bg-blood align-middle" />dead cap</span>
        <span><i className="mr-1 inline-block h-2 w-2 bg-grass/60 align-middle" />espaço</span>
      </span>}>
      {anos.map(a => (
        <div key={a.ano} className={`grid gap-x-4 gap-y-1 border-b border-line2 px-3 py-2.5 md:grid-cols-[64px_1fr_230px] ${a.i === 0 ? 'bg-raise/40' : ''}`}>
          <div className="font-disp text-[20px] font-extrabold leading-none text-ink">{a.ano}<div className="mt-1 font-mono text-[10.5px] font-normal text-faint">{a.i === 0 ? 'agora' : `+${a.i} ano${a.i > 1 ? 's' : ''}`}</div></div>
          <div className="min-w-0">
            <div className="relative flex h-4 w-full overflow-hidden bg-panel2" title={`Teto ${fmtM(a.teto)}${a.credito ? ` + rollover ${fmtM(a.credito)}` : ''}`}>
              <div className="h-full bg-gold" style={{ width: pct(a.contratos) }} />
              {a.dead > 0 && <div className="h-full bg-blood" style={{ width: pct(a.dead) }} />}
              {a.livre > 0 && <div className="h-full bg-grass/60" style={{ width: pct(a.livre) }} />}
              <div className="absolute inset-y-0 w-px bg-ink/70" style={{ left: pct(a.teto + a.credito) }} />
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 font-mono text-[11px] text-dim">
              <span>contratos <b className="text-goldhi">{fmtM(a.contratos)}</b></span>
              {a.dead > 0 && <span>dead cap <b className="text-blood">{fmtM(a.dead)}</b></span>}
              {a.credito > 0 && <span>rollover <b className="text-grass">+{fmtM(a.credito)}</b></span>}
              <span>{a.sob} sob contrato</span>
              {a.maiores.length > 0 && <span className="truncate text-faint">maiores: {a.maiores.map(p => `${sobrenome(p.nome)} ${fmtM(p.contract?.capHits?.[a.i] ?? p.salario)}`).join(' · ')}</span>}
            </div>
          </div>
          <div className="text-right">
            <div className={`font-disp text-[20px] font-extrabold leading-none ${a.livre < 0 ? 'text-blood' : 'text-grass'}`}>{fmtM(a.livre)}</div>
            <div className="mt-1 font-mono text-[10.5px] text-faint">
              teto {fmtM(a.teto)}{a.i > 0 ? ' (proj.)' : ''}
              {a.vencem.length > 0 && <> · {a.vencem.length} vence{a.vencem.length > 1 ? 'm' : ''}</>}
              {a.livres.length > 0 && <> · <span className="text-ice" title={a.livres.map(p => p.nome).join(', ')}>{a.livres.length} sem garantia</span></>}
            </div>
          </div>
        </div>
      ))}
      <p className="px-3 py-2 font-body text-[11px] text-faint">O teto futuro usa o crescimento atual da receita de TV ({g.settings.tvGrowth}%/ano). O dead cap de {g.settings.temporada + 1} vem dos cortes pós-1º de junho e dos incentivos batidos. “Sem garantia” são contratos com cláusula de corte: cortar não deixa dead cap.</p>
    </Panel>
  );
}


/** Custo por vitória (seu time × liga) e contratos que pesam mais do que entregam. */
function ValorDaFolha({ right }: { right?: React.ReactNode }) {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const tab = standings(g);
  const jogou = tab.some(r => r.v + r.d + r.e > 0);
  const ultima = (id: string) => { const ss = g.historico?.[id]?.seasons; return ss?.[ss.length - 1]; };
  const vit = (id: string) => { if (jogou) { const r = tab.find(x => x.teamId === id); return r ? r.v + r.e * 0.5 : 0; } return ultima(id)?.vitorias ?? 0; };
  const custos = g.teams.map(t => ({ id: t.id, v: vit(t.id), c: capUsed(g, t.id) })).map(x => ({ ...x, cpv: x.c / Math.max(0.5, x.v) })).sort((a, b) => a.cpv - b.cpv);
  const eu = custos.find(x => x.id === g.userTeam)!;
  const media = custos.reduce((a, x) => a + x.cpv, 0) / custos.length;
  const rank = custos.indexOf(eu) + 1;
  const semBase = !jogou && !ultima(g.userTeam);

  // contrato ruim: cap hit muito acima do esperado pela nota (e, com 4+ jogos, pela produção)
  const ruins = useMemo(() => contratosRuins(g, g.userTeam).slice(0, 6), [g]);

  const porPos = useMemo(() => gastoPorPosicao(g, g.userTeam), [g]);

  return (
    <Panel title="Valor da folha" right={right}>
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <div>
          <div className="text-[12px] text-dim">Custo por vitória {jogou ? 'nesta temporada' : 'na última temporada'}</div>
          {semBase ? <p className="mt-1 text-[13px] text-faint">Aparece depois dos primeiros jogos.</p> : <>
            <div className="font-disp text-[30px] font-extrabold tabular-nums">{fmtM(eu.cpv)}</div>
            <div className="text-[12.5px] text-dim">Média da liga: <b className="text-ink">{fmtM(media)}</b> · {rank}º mais eficiente de {custos.length}</div>
            <div className="mt-2 h-2 bg-line2"><div className="h-2" style={{ width: `${((custos.length - rank + 1) / custos.length) * 100}%`, background: eu.cpv <= media ? 'var(--series-1)' : '#c0392b' }} /></div>
            <p className="mt-2 text-[11.5px] text-faint">Folha usada ÷ vitórias ({eu.v} vitória{eu.v === 1 ? '' : 's'}, {fmtM(eu.c)} de cap). Quanto menor, mais vitória por dólar.</p>
          </>}
        </div>
        <div>
          <div className="mb-1 text-[12px] text-dim">Contratos que pesam mais do que entregam</div>
          {!ruins.length ? <p className="text-[13px] text-faint">Nenhum contrato muito acima do valor de mercado pela nota ou pela produção.</p> : (
            <ul className="divide-y divide-line2">
              {ruins.map(({ p, cap, motivo }) => (
                <li key={p.id} className="flex flex-wrap items-baseline gap-x-2 py-1.5 text-[12.5px]">
                  <PosBadge pos={p.pos} /><PlayerLink p={p} />
                  <span className="tabular-nums text-blood">{fmtM(cap)}</span>
                  <span className="text-faint">{motivo} · {p.contrato} ano(s), corte custa {fmtM(deadCapIfCut(p))}</span>
                  {(() => {
                    const c = cotacaoDespejo(g, p.id);
                    if (!c.ok) return <span className="ml-auto text-[11.5px] text-faint" title={c.motivo}>sem saída por troca</span>;
                    const comp = g.teams.find(t => t.id === c.compradorId);
                    return <button className="btn btn-sm btn-ghost ml-auto" title={`${comp?.sigla} absorve ${fmtM(c.cap!)} por ano e fica com sua escolha de ${c.rodada}ª rodada`}
                      onClick={() => { if (confirm(`Mandar ${p.nome} e uma escolha de ${c.rodada}ª rodada para ${comp?.sigla}? Você libera ${fmtM(c.cap!)} no cap, sem dead cap.`)) dispatch({ type: 'DESPEJAR_CONTRATO', playerId: p.id }); }}>
                      Repassar por pick de {c.rodada}ª ({comp?.sigla})</button>;
                  })()}
                </li>
              ))}
            </ul>)}
          {ruins.length > 0 && <button className="btn btn-sm btn-ghost mt-2" onClick={() => dispatch({ type: 'SCREEN', screen: 'mercado-trocas' })}>Procurar troca</button>}
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <div className="mb-1 text-[12px] text-dim">Gasto × rendimento por posição</div>
        <table className="tbl"><thead><tr><th>POS</th><th className="num">Seu cap</th><th className="num">Média da liga</th><th className="num">OVR titulares</th><th className="num">Liga</th><th className="num">$ por ponto acima de 60</th><th>Leitura</th></tr></thead><tbody>
          {porPos.map(r => {
            const caro = r.cap > r.capL * 1.2 && r.ovr < r.ovrL + 1, barato = r.cap < r.capL * 0.85 && r.ovr >= r.ovrL;
            return <tr key={r.pos}><td><PosBadge pos={r.pos} /></td>
              <td className="num">{fmtM(r.cap)}</td><td className="num text-dim">{fmtM(r.capL)}</td>
              <td className="num">{r.ovr.toFixed(0)}</td><td className="num text-dim">{r.ovrL.toFixed(0)}</td>
              <td className={`num ${r.cpp > r.cppL * 1.25 ? 'text-blood' : r.cpp < r.cppL * 0.8 ? 'text-goldhi' : ''}`}>{fmtM(r.cpp)} <span className="text-faint">/ {fmtM(r.cppL)}</span></td>
              <td className="text-[12px] text-faint">{caro ? <span className="text-blood">gasta mais e não rende mais</span> : r.ovr < r.ovrL - 5 ? <span className="text-blood">carência: titulares abaixo da liga</span> : barato ? <span className="text-goldhi">rende bem pelo custo</span> : '—'}</td></tr>;
          })}
        </tbody></table>
        <p className="mt-1 text-[11.5px] text-faint">$ por ponto: cap da posição dividido pelos pontos de OVR dos titulares acima de 60 (nível de reposição). Vermelho: 25% mais caro que a média.</p>
      </div>
    </Panel>
  );
}

/** Envelhecimento do elenco: idade dos titulares × liga e quem está perto da idade de queda da posição. */
function EnvelhecimentoElenco({ right }: { right?: React.ReactNode }) {
  const { st } = useGame();
  const g = st.game!;
  const lista = useMemo(() => titularesEnvelhecendo(g, g.userTeam), [g]);
  const minha = idadeTitulares(g, g.userTeam);
  const liga = g.teams.map(t => idadeTitulares(g, t.id));
  const media = liga.reduce((a, v) => a + v, 0) / liga.length;
  const rank = [...liga].sort((a, b) => b - a).indexOf(minha) + 1;
  const passou = lista.filter(x => x.p.idade >= x.queda).length;
  return (
    <Panel title="Envelhecimento do elenco" right={right}>
      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <div>
          <div className="text-[12px] text-dim">Idade média dos titulares</div>
          <div className="font-disp text-[30px] font-extrabold tabular-nums">{minha.toFixed(1)}</div>
          <div className="text-[12.5px] text-dim">Liga: <b className="text-ink">{media.toFixed(1)}</b> · {rank}º mais velho de {liga.length}</div>
          <p className="mt-2 text-[12.5px]">{passou ? <span className="text-blood">{passou} titular(es) já passaram da idade de queda da posição.</span> : <span className="text-dim">Nenhum titular passou da idade de queda.</span>}{lista.length - passou > 0 && <span className="text-dim"> {lista.length - passou} chegam lá no próximo ano.</span>}</p>
          <p className="mt-2 text-[11.5px] text-faint">Idade de queda: quando a curva da posição na liga fica 3 pontos abaixo do pico (veja Gráficos › Idade × produção).</p>
        </div>
        <div className="overflow-x-auto">
          {!lista.length ? <p className="text-[13px] text-faint">Nenhum titular perto da idade de queda.</p> : (
            <table className="tbl"><thead><tr><th>POS</th><th>Jogador</th><th className="num">Idade</th><th className="num">Queda aos</th><th className="num">OVR</th><th className="num">Projeção</th><th className="num">Contrato</th><th>Conselho</th></tr></thead><tbody>
              {lista.map(({ p, queda, prox, conselho }) => (
                <tr key={p.id}><td><PosBadge pos={p.pos} /></td><td><PlayerLink p={p} /></td>
                  <td className={`num ${p.idade >= queda ? 'text-blood' : ''}`}>{p.idade}</td><td className="num text-dim">{queda}</td>
                  <td className="num"><Ovr v={p.ovr} /></td><td className={`num ${prox < p.ovr ? 'text-blood' : 'text-dim'}`}>{prox}</td>
                  <td className="num">{p.contrato} ano(s)</td><td className="text-[12px] text-dim">{conselho}</td></tr>
              ))}
            </tbody></table>)}
        </div>
      </div>
    </Panel>
  );
}

/** Análises do elenco em abas: valor da folha, idade e carências. */
function AnaliseElenco() {
  const { st } = useGame();
  const g = st.game!;
  const [aba, setAba] = usePersistentState<'folha' | 'idade' | 'carencias'>('plan.analise', 'folha');
  const abas = (
    <div className="flex gap-1" role="tablist" aria-label="Análise do elenco">
      {([['folha', 'Valor da folha'], ['idade', 'Envelhecimento'], ['carencias', 'Carências']] as const).map(([k, l]) => (
        <button key={k} role="tab" aria-selected={aba === k} className={`btn btn-sm ${aba === k ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setAba(k)}>{l}</button>
      ))}
    </div>
  );
  if (aba === 'folha') return <ValorDaFolha right={abas} />;
  if (aba === 'idade') return <EnvelhecimentoElenco right={abas} />;
  const car = carenciasElenco(g, g.userTeam);
  return (
    <Panel title="Carências do elenco" right={abas}>
      {!car.length ? <p className="text-[13px] text-faint">Nenhuma posição abaixo da liga, envelhecendo ou sem reposição.</p> : (
        <table className="tbl"><thead><tr><th>POS</th><th>Urgência</th><th>Por quê</th></tr></thead>
          <tbody>{car.map((c, i) => (
            <tr key={c.pos}>
              <td><PosBadge pos={c.pos} /></td>
              <td className="w-32"><span className="block h-[6px] w-24 overflow-hidden rounded-full bg-line2"><span className="block h-full bg-blood" style={{ width: `${Math.min(100, c.nota * 10)}%`, opacity: i < 3 ? 1 : 0.55 }} /></span></td>
              <td className="text-[12.5px] text-dim" style={{ whiteSpace: 'normal' }}>{c.motivos.join('; ')}</td>
            </tr>))}</tbody></table>)}
      <p className="mt-2 text-[11.5px] text-faint">Soma de: titulares abaixo da média da liga, titulares na idade de queda, contratos acabando, falta de jovens com potencial e de reserva. As mesmas carências aparecem no draft e no plano de draft do Scouting.</p>
    </Panel>
  );
}

export function PlanningScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const team = teamById(g, g.userTeam);
  const roster = playersOf(g, team.id).filter(p => (p.status !== 'PS' && p.status !== 'IR'));
  const [position, setPosition] = useState<Pos | 'ALL'>('ALL');
  const [sort, setSort] = usePersistentState<'cap' | 'expiring' | 'position'>('plan.sort', 'cap');
  const rows = roster.filter(p => position === 'ALL' || p.pos === position).sort((a, b) => {
    if (sort === 'expiring') return a.contrato - b.contrato || b.ovr - a.ovr;
    if (sort === 'position') return ROSTER_POSITIONS.indexOf(a.pos) - ROSTER_POSITIONS.indexOf(b.pos) || b.ovr - a.ovr;
    return (b.contract?.capHits[0] ?? b.salario) - (a.contract?.capHits[0] ?? a.salario);
  });
  const needs = ROSTER_POSITIONS.map(pos => {
    const group = roster.filter(p => p.pos === pos);
    const ending = group.filter(p => p.contrato <= 1).length;
    const core = group.filter(p => p.ovr >= 75 && p.contrato > 1).length;
    return { pos, count: group.length, ending, core };
  });

  return <div className="space-y-4">
    <div className="panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div><div className="font-disp text-[26px] font-extrabold ">Planejamento do elenco</div>
        <p className="font-body text-[13px] text-dim">Veja quando os contratos acabam e prepare prioridades para Free Agency e Draft.</p></div>
      <div className="flex gap-2"><button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'SCREEN', screen: 'elenco' })}>Ver elenco</button>
        <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'SCREEN', screen: g.settings.fase === 'OFF' ? 'offseason' : 'mercado' })}>{g.settings.fase === 'OFF' ? 'Abrir plano da offseason »' : 'Planejar próxima offseason »'}</button></div>
    </div>

    <FranchiseMomentPanel g={g} teamId={g.userTeam} />

    <CapTimeline />

    <AnaliseElenco />


    <Panel title={`Contratos e projeção · ${rows.length} jogadores`} pad={false} right={<div className="flex items-center gap-2"><select aria-label="Ordenar contratos" className="sel" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="cap">Maior cap hit</option><option value="expiring">Contrato mais curto</option><option value="position">Posição</option></select></div>}>
      <div className="flex flex-wrap gap-1.5 border-b border-line2 px-3 py-2.5" role="group" aria-label="Contratos por posição">
        <button className={`btn btn-sm ${position === 'ALL' ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setPosition('ALL')}>Todas · {roster.length}</button>
        {needs.map(n => (
          <button key={n.pos} className={`btn btn-sm ${position === n.pos ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setPosition(position === n.pos ? 'ALL' : n.pos)}
            title={`${n.count} no elenco · ${n.ending} no último ano · ${n.core} titulares 75+ com contrato além deste ano`}>
            {n.pos} {n.count}{n.ending > 0 && <span className={`ml-1 ${position === n.pos ? '' : 'text-gold'}`}>· {n.ending} vence{n.ending > 1 ? 'm' : ''}</span>}{n.core === 0 && n.count > 0 && <span className={`ml-1 ${position === n.pos ? '' : 'text-blood'}`}>· sem núcleo</span>}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>POS</th><th>Jogador</th><th className="num">OVR</th><th className="num">Cap hit atual</th><th className="num">Anos restantes</th><th className="num">Contrato até</th><th className="num">Dead cap se cortar agora</th><th>Cap hit / dead cap por ano</th></tr></thead><tbody>
        {rows.map(p => {
          const hits = p.contract?.capHits?.length ? p.contract.capHits : [p.salario];
          const dead = deadCapIfCut(p);
          return <tr key={p.id}><td><PosBadge pos={p.pos} /></td><td><PlayerLink p={p} /></td><td className="num"><Ovr v={p.ovr} /></td><td className="num text-goldhi">{fmtM(hits[0])}</td><td className="num">{p.contrato}</td><td className="num">{g.settings.temporada + p.contrato - 1}</td><td className="num text-blood">{fmtM(dead)}</td><td className="font-mono text-[11.5px] text-dim">{hits.map((hit, i) => <span key={i} className="mr-2 inline-block whitespace-nowrap">{g.settings.temporada + i}: {fmtM(hit)} <span className="text-faint">/ corte {fmtM(deadCapIfCut(p, i))}</span></span>)}</td></tr>;
        })}
        {!rows.length && <tr><td colSpan={8} className="py-6 text-center text-faint">Nenhum contrato nesta posição.</td></tr>}
      </tbody></table></div>
      <div className="border-t border-line2 px-3 py-2 font-body text-[11px] text-faint">O custo de corte soma o bônus de assinatura ainda não amortizado, que é acelerado no cap, e os salários garantidos restantes em cada ano. Cortes atualizam o dead cap da equipe e reduzem o espaço disponível. Nos botões de posição: quantos vencem neste ano e onde não há titular 75+ com contrato além dele (sem núcleo).</div>
    </Panel>
  </div>;
}

const FOCUS_INFO: Record<Focus, { label: string; desc: string }> = {
  CORRIDA: { label: 'Jogo terrestre', desc: 'corrida e bloqueio' },
  PASSE: { label: 'Jogo aéreo', desc: 'passe e recepção' },
  DEFESA: { label: 'Defesa', desc: 'tackle e velocidade' },
  FISICO: { label: 'Condicionamento', desc: 'resistência e velocidade' },
};

const PLAYBOOK_INFO: Record<PlaybookStyle, { label: string; desc: string }> = {
  pass_heavy: { label: 'Pass-heavy', desc: '+10% passe · -5% corrida · QB +3 rating' },
  run_heavy: { label: 'Run-heavy', desc: '+10% corrida · -5% passe · +2 min posse' },
  balanced: { label: 'Balanced', desc: 'Equilíbrio entre passe e jogo terrestre' },
  west_coast: { label: 'West Coast', desc: 'Passe curto · eficiência e controle' },
};

/** Centro de treinamento: foco, intensidade (com custo), programa individual e o que o treino rendeu na temporada. */
function CentroTreino() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const ts = g.trainingState;
  const t = teamById(g, g.userTeam);
  const elenco = playersOf(g, g.userTeam);
  const mentor = bonusMentoria(g);
  const jovens = elenco.filter(p => p.idade <= 26 && p.pot > p.ovr)
    .map(p => ({ p, ganho: ganhoSemanal(p, p.status === 'TIT' ? 50 : 15, t.centroTreino, ts.intensity, ts.playersTraining.includes(p.id), ts.focus) * (mentor.get(p.id) ?? 1) * bonusTreinador(g, p) * bonusEncaixe(g, p) * (emFisio(p) ? TREINO_FISIO : 1) }))
    .sort((a, b) => b.ganho - a.ganho);
  const resumo = resumoTreino(g);
  const recs = recomendacoesTreino(g);
  const lesoes = ts.lesoesTreino ?? [];
  return (
    <Panel title="Centro de treinamento" right={<span className="text-[12px] text-faint">CT nível {t.centroTreino} · {jovens.length} jovens em evolução</span>}>
      <div className="mb-1.5 text-[12px] text-dim">Foco da semana</div>
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(FOCUS_INFO) as Focus[]).map(f => {
          const enc = jovens.length ? Math.round(jovens.reduce((a, x) => a + encaixeFoco(x.p.pos, f), 0) / jovens.length * 100) : 0;
          return (
            <button key={f} className={`btn flex-col items-start ${ts.focus === f ? 'btn-gold' : 'btn-ghost'}`} style={{ textTransform: 'none', letterSpacing: 0 }}
              onClick={() => dispatch({ type: 'FOCUS', focus: f })}>
              <b className="text-[13.5px]">{FOCUS_INFO[f].label}</b>
              <span className="text-[11px] opacity-80">{FOCUS_INFO[f].desc} · serve {enc}% aos seus jovens</span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 mb-1.5 text-[12px] text-dim">Intensidade</div>
      <div className="grid grid-cols-3 gap-2">
        {(['LEVE', 'NORMAL', 'INTENSO'] as const).map(i => (
          <button key={i} className={`btn btn-sm ${ts.intensity === i ? 'btn-gold' : 'btn-ghost'}`} onClick={() => dispatch({ type: 'TRAINING_INTENSITY', intensity: i })}>{INTENSIDADE_INFO[i].label}</button>
        ))}
      </div>
      <p className="mt-1.5 text-[12px] text-faint">{INTENSIDADE_INFO[ts.intensity].desc} Evolução ×{INTENSIDADE_INFO[ts.intensity].ganho}, risco de lesão no treino {Math.round(INTENSIDADE_INFO[ts.intensity].lesao * 100)}% por semana.</p>

      <div className="mt-4 mb-1 flex items-baseline justify-between"><span className="text-[12px] text-dim">Programa individual ({ts.playersTraining.length}/{MAX_INDIVIDUAL})</span><span className="text-[11px] text-faint">rende 60% a mais · pontos de atributo por semana</span></div>
      <div className="max-h-[220px] overflow-y-auto">
        <table className="tbl"><tbody>
          {jovens.slice(0, 12).map(({ p, ganho }) => {
            const no = ts.playersTraining.includes(p.id);
            return <tr key={p.id}>
              <td><PosBadge pos={p.pos} /></td><td><PlayerLink p={p} /> <span className="text-[11px] text-faint">{p.idade} anos</span>
                {no && <select className="sel mt-1 block max-w-full text-[11.5px]" aria-label={`Prioridade de ${p.nome}`} value={ts.planos?.[p.id] ?? ''}
                title="Plano de desenvolvimento: metade dos pontos vai para o atributo escolhido"
                onChange={e => dispatch({ type: 'TRAINING_PLANO', playerId: p.id, attr: (e.target.value || null) as AttrKey | null })}>
                <option value="">Sem prioridade</option>
                {attrsDaPosicao(p.pos).map(k => <option key={k} value={k}>{ATTR_FULL[k]} ({p.attrs[k]})</option>)}
              </select>}</td>
              <td className="num"><Ovr v={p.ovr} /> <span className="text-faint">/ {p.pot}</span></td>
              <td className="num tabular-nums text-dim">{ganho.toFixed(2)}</td>
              <td className="text-right"><button className={`btn btn-sm ${no ? 'btn-gold' : 'btn-ghost'}`} disabled={!no && ts.playersTraining.length >= MAX_INDIVIDUAL}
                onClick={() => dispatch({ type: 'TRAINING_INDIVIDUAL', playerId: p.id })}>{no ? 'No programa' : 'Incluir'}</button></td>
            </tr>;
          })}
          {!jovens.length && <tr><td className="py-3 text-faint">Nenhum jogador de até 26 anos abaixo do potencial.</td></tr>}
        </tbody></table>
      </div>

      <PainelMentores />
      {recs.length > 0 && <ul className="mt-3 space-y-1 border-l-2 border-gold pl-3 text-[12.5px]">{recs.map(r => <li key={r}>{r}</li>)}</ul>}

      <div className="mt-4 mb-1 text-[12px] text-dim">O que o treino rendeu nesta temporada</div>
      {!resumo.length ? <p className="text-[12.5px] text-faint">Ainda nada. O resumo da semana, na Visão Geral, mostra quem sobe de nota.</p> : (
        <table className="tbl"><tbody>
          {resumo.slice(0, 8).map(r => <tr key={r.playerId}>
            <td><PosBadge pos={r.pos} /></td><td>{r.nome}{r.individual && <span className="ml-1 text-[10.5px] text-gold">individual</span>}</td>
            <td className="text-[11.5px] text-dim">{textoAttrs(r.attrs)}</td>
            <td className="num font-semibold text-grass">{r.ovr > 0 ? `+${r.ovr} OVR` : ''}</td>
          </tr>)}
        </tbody></table>)}
      {lesoes.length > 0 && <p className="mt-2 text-[12px] text-blood">Lesões no treino: {lesoes.map(l => `${l.nome} (${l.semanas} sem.)`).join(', ')}.</p>}
      {(ts.balancos?.length ?? 0) > 0 && <div className="mt-4">
        <div className="mb-1 text-[12px] text-dim">Balanços do preparador</div>
        {[...ts.balancos!].reverse().map((b, i) => (
          <details key={b.ano} open={i === 0} className="border-b border-line2 py-1.5 text-[12.5px]">
            <summary className="cursor-pointer font-semibold">Temporada {b.ano}</summary>
            <p className="mt-1 whitespace-pre-line text-dim">{b.texto}</p>
          </details>))}
      </div>}
    </Panel>
  );
}

function PainelMentores() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const atuais = mentorias(g), pares = paresPossiveis(g);
  return (
    <div className="mt-4" data-mentores>
      <div className="mb-1 flex items-baseline justify-between"><span className="text-[12px] text-dim">Mentores ({atuais.length}/{MAX_MENTORIAS})</span><span className="text-[11px] text-faint">+20% de evolução; +40% com líder ou capitão; se o jovem subir 3 pontos, ganha +1 de potencial</span></div>
      {atuais.map(x => (
        <div key={x.pupilo.id} className="flex items-center justify-between gap-2 border-b border-line2 py-1.5 text-[13px]">
          <div className="min-w-0"><PosBadge pos={x.pupilo.pos} /> <PlayerLink p={x.mentor} /> <span className="text-dim">orienta</span> <PlayerLink p={x.pupilo} />
            <div className={`text-[12px] ${x.ativa ? 'text-grass' : 'text-blood'}`}>{x.ativa ? `Evolução +${Math.round(x.bonus * 100)}%${x.m.ovr0 != null ? ` · nota ${x.m.ovr0} → ${x.pupilo.ovr} desde ${x.m.desde}` : ''}${x.m.extra ? ` · ${x.m.extra.toFixed(1).replace('.', ',')} pontos de atributo graças ao mentor` : ''}` : x.pupilo.pot <= x.pupilo.ovr ? 'Sem efeito: o jovem já chegou ao potencial' : `Sem efeito: o mentor precisa de moral ${MORAL_MENTOR}+ e estar treinando`}</div></div>
          <button className="btn btn-sm btn-ghost shrink-0" onClick={() => dispatch({ type: 'MENTORIA', mentor: x.mentor.id, pupilo: x.pupilo.id, criar: false })}>Encerrar</button>
        </div>))}
      {atuais.length < MAX_MENTORIAS && (pares.length ? (
        <select className="sel mt-1.5 w-full" aria-label="Criar mentoria" value="" onChange={e => { const [m, p] = e.target.value.split('|'); if (p) dispatch({ type: 'MENTORIA', mentor: m, pupilo: p, criar: true }); }}>
          <option value="">Criar mentoria…</option>
          {pares.slice(0, 20).map(x => <option key={`${x.mentor.id}|${x.pupilo.id}`} value={`${x.mentor.id}|${x.pupilo.id}`}>{x.pupilo.pos}: {x.mentor.nome} orienta {x.pupilo.nome} ({x.pupilo.ovr}/{x.pupilo.pot}, +{Math.round(x.bonus * 100)}%)</option>)}
        </select>) : <p className="text-[12.5px] text-faint">Nenhuma dupla possível: é preciso um veterano de 28+ anos e nota 72+ na mesma posição de um jovem de até 24. Explosivos e mercenários não topam.</p>)}
    </div>
  );
}

export function TacticsScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const [cor, setCor] = useState(t.tactics.corrida);
  const [agg, setAgg] = useState(t.tactics.agressividade);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <Panel title="Plano de jogo">
          <label className="block">
            <div className="mb-1 flex justify-between font-disp text-[15px] font-semibold ">
              <span className={cor >= 50 ? 'text-goldhi' : 'text-dim'}>Corrida {cor}%</span>
              <span className={cor < 50 ? 'text-goldhi' : 'text-dim'}>Passe {100 - cor}%</span>
            </div>
            <input type="range" min={5} max={95} value={cor} aria-label="Corrida ou passe" className="w-full"
              onChange={e => setCor(+e.target.value)}
              onPointerUp={() => dispatch({ type: 'TACTICS', corrida: cor, agressividade: agg })} />
          </label>
          <label className="mt-5 block">
            <div className="mb-1 flex justify-between font-disp text-[15px] font-semibold ">
              <span className="text-dim">Agressividade</span>
              <span className={agg >= 60 ? 'text-blood' : 'text-ink'}>{agg >= 70 ? 'ALL IN' : agg >= 45 ? 'calculada' : 'conservadora'}</span>
            </div>
            <input type="range" min={0} max={100} value={agg} aria-label="Agressividade" className="w-full"
              onChange={e => setAgg(+e.target.value)}
              onPointerUp={() => dispatch({ type: 'TACTICS', corrida: cor, agressividade: agg })} />
            <div className="mt-1 font-mono text-[11px] text-faint">
              Com {agg}, o técnico arrisca até 4ª e {agg >= 70 ? 4 : agg >= 45 ? 2 : 1}.
            </div>
          </label>
        </Panel>

        <Panel title="Playbook da franquia">
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PLAYBOOK_INFO) as PlaybookStyle[]).map(playbook => (
              <button key={playbook}
                className={`btn flex-col items-start ${t.tactics.playbook === playbook ? 'btn-gold' : 'btn-ghost'}`}
                style={{ textTransform: 'none', fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: 0 }}
                onClick={() => dispatch({ type: 'PLAYBOOK', playbook })}>
                <b className="font-disp text-[14px] ">{PLAYBOOK_INFO[playbook].label}</b>
                <span className="text-[11px] opacity-80">{PLAYBOOK_INFO[playbook].desc}</span>
              </button>
            ))}
          </div>
        </Panel>

        <CentroTreino />
      </div>

      <div className="space-y-5">
        <CoordinatorsPanel />

        <Panel title="Guia de posições" pad={false}>
          <div className="max-h-[380px] overflow-y-auto">
            {Object.entries(POS_LABEL).map(([pos, label]) => (
              <div key={pos} className="flex items-center gap-3 border-b border-line2 px-3.5 py-2">
                <PosBadge pos={pos as never} />
                <span className="font-mono text-[12.5px] text-dim">{label}</span>
                <span className="ml-auto font-mono text-[11px] text-faint">
                  {UNIT_OF[pos as keyof typeof UNIT_OF] === 'OF' ? 'ataque' : UNIT_OF[pos as keyof typeof UNIT_OF] === 'DF' ? 'defesa' : 'especiais'}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function MedicalScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const dm = playersOf(g, t.id).filter(p => p.lesao > 0 || p.sacrificio || p.status === 'IR').sort((a, b) => b.lesao - a.lesao);
  const voltando = playersOf(g, t.id).filter(p => p.lesao === 0 && p.recaida && p.status !== 'IR');
  const noIr = dm.filter(p => p.status === 'IR').length;
  const header = `${dm.length ? `${dm.length} paciente(s)` : 'DM vazio'} · IR ${noIr} · retornos ${g.irRetornos ?? 0}/${IR_RETORNOS}`;

  return (
    <div className="space-y-4">
      <Panel title="Departamento médico" right={<span className="font-mono text-[12px] text-dim">{header}</span>} pad={false}>
        {dm.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <div className="font-disp text-[26px] font-bold text-grass">Nenhuma lesão</div>
            <p className="mt-1 font-mono text-[12.5px] text-dim">Elenco inteiro à disposição do treinador.</p>
          </div>
        ) : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead>
              <tr><th>POS</th><th>Jogador</th><th>Diagnóstico</th><th className="num">Retorno</th><th>Recuperação</th><th className="num">OVR</th><th className="num">Salário</th><th>Decisão</th></tr>
            </thead>
            <tbody>
              {dm.map(p => (
                <tr key={p.id}>
                  <td><PosBadge pos={p.pos} /></td>
                  <td><PlayerLink p={p} face />{p.status === 'TIT' && <span className="tag ml-2 border-grass/60 text-grass">TIT</span>}{p.status === 'IR' && <span className="tag ml-2 border-blood/60 text-blood" title={`Pode voltar a partir da semana ${p.irAte}`}>IR</span>}</td>
                  <td className="text-blood">{p.sacrificio?.tipo ?? p.lesaoTipo}</td>
                  <td className="num font-bold text-goldhi" title={p.lesao ? `Volta na semana ${g.settings.semana + p.lesao}` : undefined}>{p.sacrificio ? 'joga' : p.lesao ? `${p.lesao} sem. (S${g.settings.semana + p.lesao})` : 'recuperado'}</td>
                  <td className="min-w-[150px]">
                    {(() => {
                      const total = Math.max(p.lesaoTotal ?? p.lesao, 1);
                      const recovery = Math.round((1 - p.lesao / total) * 100);
                      return (
                        <div title={`${recovery}% recuperado · ${p.lesao} semana(s) restante(s)`}>
                          <div className="mb-1 flex justify-between font-mono text-[11px]">
                            <span className={recovery >= 75 ? 'text-grass' : 'text-dim'}>{recovery}%</span>
                            <span className="text-faint">{total} sem. total</span>
                          </div>
                          <Bar pct={recovery} color={recovery >= 75 ? 'var(--color-grass)' : 'var(--color-blood)'} h={6} />
                        </div>
                      );
                    })()}
                  </td>
                  <td className="num"><Ovr v={p.ovr} /></td>
                  <td className="num text-goldhi">{fmtM(p.salario)}</td>
                  <td>
                    {p.status === 'IR'
                      ? (podeVoltarIr(g, p)
                        ? <button className="btn btn-gold btn-sm" onClick={() => dispatch({ type: 'IR', playerId: p.id, voltar: true })}>Voltar do IR</button>
                        : <span className="text-[12px] text-faint">No IR até a semana {p.irAte}</span>)
                      : podeIr(p) && !p.sacrificio
                        ? <button className="btn btn-ghost btn-sm" title={`Libera a vaga no elenco ativo; volta só depois de ${IR_MIN_SEMANAS} semanas`} onClick={() => dispatch({ type: 'IR', playerId: p.id })}>Colocar no IR</button>
                      : p.sacrificio
                      ? <div className="flex items-center gap-2"><span className="tag border-gold/60 text-gold">Joga no sacrifício</span>
                          <button className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: 'PLAY_HURT', playerId: p.id, undo: true })}>Desfazer</button></div>
                      : canPlayThrough(p)
                        ? <button className="btn btn-ghost btn-sm" title={`Joga esta semana com −6 no físico; ${Math.round(riskOf(p.lesao) * 100)}% de risco de agravar`}
                            onClick={() => dispatch({ type: 'PLAY_HURT', playerId: p.id })}>Jogar no sacrifício ({Math.round(riskOf(p.lesao) * 100)}% risco)</button>
                        : <span className="text-[12px] text-faint">Repouso</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Panel>
      <PainelFisio />
      {voltando.length > 0 && (
        <Panel title="Voltando de lesão" pad={false}>
          {voltando.map(p => (
            <div key={p.id} className="flex items-center gap-2 border-b border-line2 px-4 py-2 text-[13px] last:border-0">
              <PosBadge pos={p.pos} /><PlayerLink p={p} />
              <span className="ml-auto tag border-gold/60 text-gold" title="Risco de lesão 60% maior nestas semanas">Risco de recaída · {p.recaida} sem.</span>
            </div>
          ))}
        </Panel>
      )}
      <p className="font-mono text-[11.5px] text-faint">
        IR: quem fica fora por {IR_MIN_SEMANAS}+ semanas pode ir para a lista de lesionados e libera a vaga no elenco ativo; volta depois de {IR_MIN_SEMANAS} semanas, com até {IR_RETORNOS} retornos por temporada.
        Quem volta de lesão fica {RECAIDA_SEMANAS} semanas com risco maior de se machucar de novo.
        Lesões ocorrem jogada a jogada (corridas e sacks são os lances de risco, agravados pela fadiga). A contagem regressiva acontece a cada semana simulada.
        Lesões de até 3 semanas permitem jogar no sacrifício: o jogador entra com o físico reduzido e pode voltar pior.
      </p>
    </div>
  );
}

/** Plano preventivo: menos treino, menos risco de lesão. */
function PainelFisio() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const l = noPlano(g), c = candidatosFisio(g), vagas = vagasFisio(g);
  const def = (playerId: string, entrar: boolean) => dispatch({ type: 'FISIO', playerId, entrar });
  return (
    <Panel title="Fisioterapia preventiva" right={<span className="text-[12px] text-faint">{l.length} de {vagas} vagas</span>}>
      <div data-fisio>
        {l.map(p => (
          <div key={p.id} className="flex flex-wrap items-center gap-2 border-b border-line2 py-2 text-[13px]">
            <PosBadge pos={p.pos} /><PlayerLink p={p} /><span className="text-dim">{motivoFisio(p) ?? 'recuperado'}</span>
            <button className="btn btn-sm btn-ghost ml-auto" onClick={() => def(p.id, false)}>Tirar do plano</button>
          </div>))}
        {l.length < vagas && (c.length ? (
          <select className="sel mt-2 w-full" aria-label="Incluir na fisioterapia" value="" onChange={e => e.target.value && def(e.target.value, true)}>
            <option value="">Incluir jogador…</option>
            {c.slice(0, 30).map(p => <option key={p.id} value={p.id}>{p.nome} ({p.pos}, {p.ovr}): {motivoFisio(p)}</option>)}
          </select>) : <p className="text-[13px] text-dim">Ninguém no elenco precisa do plano agora.</p>)}
        <p className="mt-2 text-[12px] text-faint">Risco de lesão em campo {Math.round((1 - RISCO_FISIO) * 100)}% menor; evolução nos treinos {Math.round((1 - TREINO_FISIO) * 100)}% menor. Vale para quem volta de lesão, se machucou na faculdade ou tem 30+ anos. Médico com 4 estrelas ou mais abre uma vaga extra.</p>
      </div>
    </Panel>
  );
}

type LeagueRosterSort = 'rating' | 'idade' | 'contrato';

export function LeagueRostersScreen() {
  const { st } = useGame();
  const g = st.game!;
  const [teamId, setTeamId] = useState(g.userTeam);
  const [position, setPosition] = useState<'ALL' | Player['pos']>('ALL');
  const [sort, setSort] = usePersistentState<LeagueRosterSort>('league.sort', 'rating');
  const team = teamById(g, teamId);
  const roster = useMemo(() => {
    const players = playersOf(g, teamId).filter(player => position === 'ALL' || player.pos === position);
    return [...players].sort((a, b) => {
      if (sort === 'idade') return a.idade - b.idade || b.ovr - a.ovr;
      if (sort === 'contrato') return a.contrato - b.contrato || b.ovr - a.ovr;
      return b.ovr - a.ovr || a.idade - b.idade;
    });
  }, [g, teamId, position, sort]);
  const stats = (player: Player) => `${player.stats.jogos}J · ${player.stats.py + player.stats.ry + player.stats.recYds} jardas · ${player.stats.ptd + player.stats.rtd + player.stats.recTD} TD`;

  return (
    <div className="space-y-5">
      <Panel title="Elencos da Liga" right={<span className="font-mono text-[12px] text-dim">{roster.length} jogadores</span>}>
        <div className="grid gap-3 md:grid-cols-[1fr_180px_auto] md:items-end">
          <label className="block font-mono text-[11px] text-faint">
            Franquia
            <select value={teamId} onChange={event => setTeamId(event.target.value)} className="mt-1 block w-full border border-line bg-panel2 px-2.5 py-2 font-disp text-[15px] font-semibold text-ink outline-none focus:border-gold">
              {g.teams.map(option => <option key={option.id} value={option.id}>{option.sigla} · {option.cidade} {option.nome}</option>)}
            </select>
          </label>
          <label className="block font-mono text-[11px] text-faint">
            Posição
            <select value={position} onChange={event => setPosition(event.target.value as typeof position)} className="mt-1 block w-full border border-line bg-panel2 px-2.5 py-2 font-disp text-[15px] font-semibold text-ink outline-none focus:border-gold">
              <option value="ALL">Todas</option>
              {(['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'] as const).map(pos => <option key={pos} value={pos}>{pos}</option>)}
            </select>
          </label>
          <div className="flex gap-1.5">
            {([['rating', 'Rating'], ['idade', 'Idade'], ['contrato', 'Contrato']] as const).map(([key, label]) => (
              <button key={key} className={`btn btn-sm ${sort === key ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setSort(key)}>{label}</button>
            ))}
          </div>
        </div>
      </Panel>

      <Panel title={`${team.cidade} ${team.nome}`} pad={false} right={<span className="font-mono text-[12px] text-dim">{team.conf} · Divisão {team.div + 1}</span>}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>POS</th><th>Jogador</th><th className="num">Idade</th><th className="num">OVR</th><th>Contrato</th><th>Stats da temporada</th><th>Status</th></tr></thead>
            <tbody>{roster.map(player => <tr key={player.id} className={player.lesao > 0 ? 'opacity-65' : undefined}>
              <td><PosBadge pos={player.pos} /></td>
              <td><b><PlayerLink p={player} /></b><TagCapitao p={player} />{player.status === 'TIT' && <span className="tag ml-2 border-grass/60 text-grass">TIT</span>}</td>
              <td className="num">{player.idade}</td>
              <td className="num"><OvrEdit p={player} /></td>
              <td><span className="font-mono text-ink">{player.contrato} ano{player.contrato === 1 ? '' : 's'}</span><span className="ml-2 font-mono text-[11px] text-goldhi">{fmtM(player.salario)}</span></td>
              <td className="font-mono text-[11.5px] text-dim">{stats(player)}</td>
              <td>{player.lesao > 0 ? <span className="tag border-blood/60 text-blood">Lesionado · {player.lesao} sem.</span> : <span className="tag border-grass/60 text-grass">Saudável</span>}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function CoordinatorsPanel() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const staff = g.staff.filter(x => x.teamId === g.userTeam);
  const fit = encaixeEstilo(g.players.filter(p => p.teamId === g.userTeam), staff);
  const roles = [
    { role: 'Coordenador Ofensivo' as const, titulo: 'Ataque', opts: OC_STYLES },
    { role: 'Coordenador Defensivo' as const, titulo: 'Defesa', opts: DC_STYLES },
  ];
  return (
    <Panel title="Estilo dos coordenadores">
      <div className="space-y-4">
        {roles.map(({ role, titulo, opts }) => {
          const c = staff.find(x => x.funcao === role);
          const cur = styleOf(staff, role);
          return (
            <div key={role}>
              <div className="mb-1.5 text-[13px] text-dim">{titulo}: <b className="text-ink">{c?.nome ?? 'sem coordenador'}</b></div>
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(opts).map(([k, o]) => (
                  <button key={k} disabled={!c} title={o.desc}
                    className={`btn btn-sm ${cur === k ? 'btn-gold' : 'btn-ghost'}`}
                    onClick={() => dispatch({ type: 'COORD_STYLE', role, estilo: k as CoordStyle })}>{o.label}</button>
                ))}
              </div>
              <p className="mt-1.5 text-[12px] text-faint">{(opts as Record<string, { desc: string }>)[cur]?.desc}
                {cur !== 'equilibrado' && (() => { const r = rotuloEncaixe(role === 'Coordenador Ofensivo' ? fit.oc : fit.dc); return <> Hoje o estilo <b style={{ color: r.cor }}>{r.txt}</b>.</>; })()}
                {(() => { const meus = g.players.filter(p => p.teamId === g.userTeam); const ataque = role === 'Coordenador Ofensivo';
                  const melhor = (Object.keys(opts) as CoordStyle[]).map(k => ({ k, v: encaixeEstilo(meus, staff, ataque ? { oc: k } : { dc: k })[ataque ? 'oc' : 'dc'] })).sort((a, b) => b.v - a.v)[0];
                  return melhor.k !== cur && melhor.v >= 0.4 ? <> O elenco pede <b className="text-ink">{(opts as Record<string, { label?: string }>)[melhor.k]?.label ?? melhor.k}</b>.</> : null; })()}
                {c && <> Nível {'★'.repeat(c.nivel)} · {c.experiencia} anos de experiência; evolui com bons resultados.</>}</p>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
