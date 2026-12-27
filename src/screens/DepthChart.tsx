import { useEffect, useMemo, useRef, useState } from 'react';
import { usePersistentState } from '../state/persist';
import { podeIrAoPS, protegidos, PS_PROTEGE_MAX } from '../game/practicesquad';
import { PS_MAX } from '../game/data';
import { useGame } from '../state/store';
import { playersOf, teamById } from '../game/season';
import { DEF_FORMS, OFF_FORMS, startersFor } from '../game/data';
import { Panel, PosBadge, Ovr } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import { Dobra } from '../components/Dobra';
import { UnitRadar } from '../components/UnitRadar';
import type { DefForm, GameState, OffForm, Player, Pos } from '../game/types';

type Spot = [Pos, number, number, number]; // posição, índice no depth chart, x%, y%

const OL: Spot[] = [30, 40, 50, 60, 70].map((x, i) => ['OL', i, x, 22] as Spot);
const OFF_SPOTS: Record<OffForm, Spot[]> = {
  '11': [['WR', 0, 7, 22], ['WR', 1, 93, 22], ['WR', 2, 86, 44], ...OL, ['TE', 0, 80, 24], ['QB', 0, 50, 44], ['RB', 0, 50, 72]],
  '12': [['WR', 0, 7, 22], ['WR', 1, 93, 22], ...OL, ['TE', 0, 80, 24], ['TE', 1, 20, 24], ['QB', 0, 50, 44], ['RB', 0, 50, 72]],
  '21': [['WR', 0, 7, 22], ['WR', 1, 93, 22], ...OL, ['TE', 0, 80, 24], ['QB', 0, 50, 42], ['RB', 1, 50, 63], ['RB', 0, 50, 84]],
};
const SEC: Spot[] = [['CB', 0, 7, 74], ['CB', 1, 93, 74], ['S', 0, 33, 20], ['S', 1, 67, 20]];
const DEF_SPOTS: Record<DefForm, Spot[]> = {
  '43': [['DL', 0, 35, 76], ['DL', 1, 45, 76], ['DL', 2, 55, 76], ['DL', 3, 65, 76], ['LB', 0, 50, 48], ['LB', 1, 30, 50], ['LB', 2, 70, 50], ...SEC],
  '34': [['DL', 0, 50, 76], ['DL', 1, 38, 76], ['DL', 2, 62, 76], ['LB', 0, 42, 48], ['LB', 1, 58, 48], ['LB', 2, 22, 70], ['LB', 3, 78, 70], ...SEC],
  nickel: [['DL', 0, 35, 76], ['DL', 1, 45, 76], ['DL', 2, 55, 76], ['DL', 3, 65, 76], ['LB', 0, 42, 50], ['LB', 1, 58, 50], ['CB', 2, 82, 56], ...SEC],
};
const OFF_POS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL'];
const DEF_POS: Pos[] = ['DL', 'LB', 'CB', 'S'];
const ST_POS: Pos[] = ['K', 'P'];

const lastName = (n: string) => n.split(' ').slice(1).join(' ') || n;
const media = (l: number[]) => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0;

/** Mesma ordem que o motor usa: titulares saudáveis primeiro, depois reservas, por nota. */
function depthOf(roster: Player[], pos: Pos) {
  return roster.filter(p => p.pos === pos && (p.status !== 'PS' && p.status !== 'IR'))
    .sort((a, b) => (a.lesao > 0 ? 1 : 0) - (b.lesao > 0 ? 1 : 0)
      || (a.status === b.status ? b.ovr - a.ovr : a.status === 'TIT' ? -1 : 1));
}

/** Nota média dos titulares de cada unidade, para qualquer time. */
function forcaUnidades(g: GameState, teamId: string) {
  const ros = playersOf(g, teamId).filter(p => p.status === 'TIT');
  const de = (l: Pos[]) => media(ros.filter(p => l.includes(p.pos)).map(p => p.ovr));
  return { ataque: de(OFF_POS), defesa: de(DEF_POS), st: de(ST_POS) };
}


/** Drag & drop: soltar um jogador sobre outro da mesma posição troca titular ↔ reserva. */
const DND = 'text/x-tag-player';
function useDrop(roster: Player[]) {
  const { dispatch } = useGame();
  return (e: React.DragEvent, pos: Pos, alvo: Player | null | undefined) => {
    e.preventDefault();
    const id = e.dataTransfer.getData(DND);
    const veio = roster.find(p => p.id === id);
    if (!veio || veio.pos !== pos || veio.id === alvo?.id) return;
    if (veio.status !== 'TIT') dispatch({ type: 'SWAP_STARTER', outId: alvo?.status === 'TIT' ? alvo.id : null, inId: veio.id });
    else if (alvo && alvo.status !== 'TIT') dispatch({ type: 'SWAP_STARTER', outId: veio.id, inId: alvo.id });
  };
}
const arrastavel = (p: Player) => ({
  draggable: true,
  onDragStart: (e: React.DragEvent) => { e.dataTransfer.setData(DND, p.id); e.dataTransfer.effectAllowed = 'move'; },
});
const aceita = (e: React.DragEvent) => { if (e.dataTransfer.types.includes(DND)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } };

interface Alerta { texto: string; sai: Player | null; entra: Player; /** lesão ou vaga: a comissão resolve antes do jogo quando a opção está ligada */ cobre?: boolean }

/** Problemas que custam jogos: titular lesionado, reserva melhor no banco, vaga vazia. */
function alertas(roster: Player[], slots: Partial<Record<Pos, number>>): Alerta[] {
  const out: Alerta[] = [];
  for (const pos of [...OFF_POS, ...DEF_POS, ...ST_POS]) {
    const vagas = slots[pos] ?? 1;
    const lista = roster.filter(p => p.pos === pos && (p.status !== 'PS' && p.status !== 'IR'));
    const tit = lista.filter(p => p.status === 'TIT');
    const banco = lista.filter(p => p.status !== 'TIT' && p.lesao === 0 && !p.holdout).sort((a, b) => b.ovr - a.ovr);
    for (const t of tit.filter(p => p.lesao > 0 || p.holdout)) {
      const sub = banco.shift();
      if (sub) out.push({ texto: t.holdout ? `${t.nome} (${pos}) está em holdout e não joga.` : `${t.nome} (${pos}) está lesionado por ${t.lesao} sem.`, sai: t, entra: sub, cobre: true });
    }
    for (let i = tit.length; i < vagas; i++) {
      const sub = banco.shift();
      if (sub) out.push({ texto: `Vaga de ${pos} sem titular.`, sai: null, entra: sub, cobre: true });
    }
    const pior = tit.filter(p => p.lesao === 0 && !p.holdout).sort((a, b) => a.ovr - b.ovr)[0];
    if (pior && banco[0] && banco[0].ovr >= pior.ovr + 3)
      out.push({ texto: `${banco[0].nome} (${banco[0].ovr}) está no banco e é melhor que ${pior.nome} (${pior.ovr}).`, sai: pior, entra: banco[0] });
  }
  return out;
}

function Field({ spots, label, roster, ataque, sel, onSel }: {
  spots: Spot[]; label: string; roster: Player[]; ataque: boolean; sel: string | null; onSel: (k: string, pos: Pos, i: number) => void;
}) {
  const solta = useDrop(roster), rola = useRef<HTMLDivElement>(null);
  // no celular o campo é mais largo que a tela: começa no meio, onde estão o QB e a linha
  useEffect(() => { const e = rola.current; if (e) e.scrollLeft = (e.scrollWidth - e.clientWidth) / 2; }, [label]);
  return (
    <div ref={rola} className="overflow-x-auto">
      <div className="depth-field relative min-w-[620px]" style={{ height: 290 }} aria-label={label}>
        <div className="absolute inset-x-0 border-t-2 border-dashed border-gold/50" style={{ top: ataque ? '11%' : '89%' }} />
        {spots.map(([pos, i, x, y]) => {
          const p = depthOf(roster, pos)[i];
          const k = `${pos}${i}`;
          return (
            <button key={k} type="button"
              className={`depth-spot absolute -translate-x-1/2 -translate-y-1/2 text-left ${sel === k ? 'ring-2 ring-gold' : ''} ${p?.lesao ? 'border-blood/70' : ''}`}
              style={{ left: `${x}%`, top: `${y}%` }}
              aria-pressed={sel === k}
              title={p ? `${p.nome} · ${pos} · ${p.ovr}${p.lesao ? ' · lesionado' : ''} — clique ou arraste um reserva para cá` : `${pos} vazio — clique ou arraste alguém`}
              onClick={() => onSel(k, pos, i)}
              {...(p ? arrastavel(p) : {})}
              onDragOver={aceita} onDrop={e => solta(e, pos, p)}>
              <div className="flex items-center justify-between gap-1"><PosBadge pos={pos} />{p && <Ovr v={p.ovr} />}</div>
              <div className={`mt-0.5 truncate text-[11.5px] ${p?.lesao ? 'text-blood line-through' : 'text-ink'}`}>{p ? lastName(p.nome) : 'vazio'}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Barra de troca: quem pode entrar no lugar do jogador do campo selecionado. */
function Troca({ roster, pos, i, fechar }: { roster: Player[]; pos: Pos; i: number; fechar: () => void }) {
  const { dispatch } = useGame();
  const atual = depthOf(roster, pos)[i];
  const atualTit = atual?.status === 'TIT' ? atual : null;
  const cands = roster.filter(p => p.pos === pos && p.status !== 'TIT' && p.id !== atual?.id)
    .sort((a, b) => (a.lesao > 0 ? 1 : 0) - (b.lesao > 0 ? 1 : 0) || b.ovr - a.ovr);
  return (
    <div className="mt-3 rounded-md border border-gold/40 bg-panel2 p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[12.5px]">
        <span>Trocar {pos}{atual ? <> · sai <b className="text-ink">{atual.nome}</b> ({atual.ovr})</> : ' · vaga vazia'}</span>
        <button className="btn btn-ghost !px-2 !py-0.5 text-[11px]" onClick={fechar}>Fechar</button>
      </div>
      {cands.length === 0 ? <p className="text-[12px] text-faint">Ninguém no banco nessa posição. Contrate no mercado.</p> : (
        <div className="flex flex-wrap gap-1.5">
          {cands.map(p => {
            const delta = atual ? p.ovr - atual.ovr : p.ovr;
            return (
              <button key={p.id} disabled={p.lesao > 0} className="btn btn-ghost !py-1 text-[12px]"
                title={p.status === 'PS' ? 'Sobe do practice squad para o elenco ativo' : undefined}
                onClick={() => { dispatch({ type: 'SWAP_STARTER', outId: atualTit?.id ?? null, inId: p.id }); fechar(); }}>
                {p.nome} <Ovr v={p.ovr} />
                {atual && <span className={`font-mono text-[11px] ${delta > 0 ? 'text-grass' : delta < 0 ? 'text-blood' : 'text-faint'}`}>{delta > 0 ? '+' : ''}{delta}</span>}
                {p.status === 'PS' && <span className="text-[10.5px] text-faint">PS</span>}
                {p.lesao > 0 && <span className="text-[10.5px] text-blood">lesão</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Depth({ posList, roster, slots, cols = 'sm:grid-cols-2 xl:grid-cols-3' }: { posList: Pos[]; roster: Player[]; slots: Partial<Record<Pos, number>>; cols?: string }) {
  const { dispatch } = useGame();
  const solta = useDrop(roster);
  const promote = (p: Player) => {
    const tit = depthOf(roster, p.pos).filter(x => x.status === 'TIT');
    const vagas = slots[p.pos] ?? 1;
    // sai o pior titular (lesionado primeiro)
    const sai = tit.length >= vagas ? [...tit].sort((a, b) => (b.lesao > 0 ? 1 : 0) - (a.lesao > 0 ? 1 : 0) || a.ovr - b.ovr)[0] : null;
    dispatch({ type: 'SWAP_STARTER', outId: sai?.id ?? null, inId: p.id });
  };
  return (
    <div className={`mt-4 grid gap-3 ${cols}`}>
      {posList.map(pos => {
        const lista = depthOf(roster, pos);
        const vagas = slots[pos] ?? 1;
        const tit = lista.filter(p => p.status === 'TIT').length;
        return (
          <div key={pos} className="rounded-md border border-line2 bg-panel2 p-2">
            <div className="mb-1 flex items-center justify-between">
              <PosBadge pos={pos} />
              <span className={`text-[11.5px] ${tit === vagas ? 'text-faint' : 'text-blood'}`}>{tit}/{vagas} titulares · méd {media(lista.slice(0, vagas).map(p => p.ovr)).toFixed(0)}</span>
            </div>
            <ol className="space-y-0.5">
              {lista.map((p, i) => (
                <li key={p.id} {...arrastavel(p)} onDragOver={aceita} onDrop={e => solta(e, pos, p)}
                  title="Arraste sobre outro jogador da posição para trocar"
                  className={`flex cursor-grab items-center gap-2 rounded text-[12.5px] active:cursor-grabbing ${i < vagas ? 'font-semibold text-ink' : 'text-dim'}`}>
                  <span className="w-4 text-right font-mono text-faint">{i + 1}</span>
                  <span className={`min-w-0 flex-1 truncate ${p.lesao ? 'text-blood' : ''}`}><PlayerLink p={p} />{p.lesao ? ` (${p.lesao} sem.)` : ''}{p.holdout ? ' · holdout' : ''}{p.suspenso && !p.suspenso.recurso ? ' · suspenso' : ''}</span>
                  <span className="hidden font-mono text-[11px] text-faint sm:inline">{p.idade}a</span>
                  <Ovr v={p.ovr} />
                  {p.status !== 'TIT' && !p.lesao
                    ? <button className="btn btn-ghost !px-2 !py-0.5 text-[11px]" onClick={() => promote(p)} aria-label={`Promover ${p.nome} a titular`}>Subir</button>
                    : <span className="w-[46px]" />}
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}

function Formacao<K extends string>({ rot, forms, value, onPick }: { rot: string; forms: Record<K, { label: string; desc: string }>; value: K; onPick: (k: K) => void }) {
  return (
    <select className="sel max-w-full" aria-label={rot} title={forms[value].desc} value={value} onChange={e => onPick(e.target.value as K)}>
      {(Object.keys(forms) as K[]).map(k => <option key={k} value={k}>{forms[k].label}: {forms[k].desc}</option>)}
    </select>
  );
}

export function DepthChartScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const roster = playersOf(g, t.id);
  const ataque = t.tactics.ataque ?? '11';
  const defesa = t.tactics.defesa ?? '43';
  const slots = startersFor(t.tactics);
  const [lado, setLado] = usePersistentState<'of' | 'df' | 'st'>('depth.lado', 'of');
  const [sel, setSel] = useState<{ k: string; pos: Pos; i: number; lado: 'of' | 'df' } | null>(null);

  const auto = g.depthAuto !== false, todosAvisos = useMemo(() => alertas(roster, slots), [roster, slots]);
  const avisos = todosAvisos.filter(a => !auto || !a.cobre), cobertos = todosAvisos.length - avisos.length;
  const ranks = useMemo(() => {
    const todos = g.teams.map(x => ({ id: x.id, ...forcaUnidades(g, x.id) }));
    const rank = (k: 'ataque' | 'defesa' | 'st') => [...todos].sort((a, b) => b[k] - a[k]).findIndex(x => x.id === t.id) + 1;
    const meu = todos.find(x => x.id === t.id)!;
    return { meu, ataque: rank('ataque'), defesa: rank('defesa'), st: rank('st') };
  }, [g, t.id]);
  const ps = roster.filter(p => p.status === 'PS').sort((a, b) => b.ovr - a.ovr);
  const prot = protegidos(g);
  const candidatosPS = roster.filter(podeIrAoPS).sort((a, b) => a.ovr - b.ovr).slice(0, 25);
  const ativos = roster.length - ps.length;

  const banco = (l: Pos[]) => `${roster.filter(p => l.includes(p.pos) && p.status === 'RES').length} no banco`;
  const assedios = (g.psAssedio ?? []).flatMap(a => { const p = ps.find(x => x.id === a.playerId); return p ? [`${teamById(g, a.teamId).sigla} quer ${p.nome}`] : []; });
  const resumoPS = <span className="text-blood">{assedios.join(', ')}</span>;
  const pick = (lado: 'of' | 'df') => (k: string, pos: Pos, i: number) => setSel(s => s?.k === k && s.lado === lado ? null : { k, pos, i, lado });

  const Unidade = ({ k, rot, v, r }: { k: typeof lado; rot: string; v: number; r: number }) => (
    <button role="tab" aria-selected={lado === k} data-lado={k} onClick={() => { setLado(k); setSel(null); }}
      className={`min-w-0 rounded-md border px-3 py-2 text-left ${lado === k ? 'border-gold bg-panel ring-1 ring-gold' : 'border-line2 bg-panel2 hover:border-gold'}`}>
      <div className={`text-[12.5px] ${lado === k ? 'font-semibold text-gold' : 'text-dim'}`}>{rot}</div>
      <div className="flex flex-wrap items-baseline gap-x-2"><span className="font-disp text-[22px] font-bold leading-none text-ink">{v.toFixed(1)}</span>
        <span className={`text-[12px] ${r <= 8 ? 'text-grass' : r >= 25 ? 'text-blood' : 'text-dim'}`}>{r}º na liga</span></div>
    </button>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[640px] text-[13px] text-dim">
          Clique num jogador do campo para trocá-lo.{cobertos > 0 && <span data-cobertos> {cobertos === 1 ? 'Há 1 titular fora: a comissão cobre a vaga antes do jogo.' : `Há ${cobertos} titulares fora: a comissão cobre as vagas antes do jogo.`}</span>}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-dim" title="Antes de cada jogo, titular lesionado ou em holdout sai e a vaga recebe o melhor reserva saudável. As suas escolhas ficam.">
            <input type="checkbox" checked={auto} onChange={() => dispatch({ type: 'DEPTH_AUTO_TOGGLE' })} />
            Cobrir lesões e vagas sozinho
          </label>
          <button className="btn btn-gold" onClick={() => dispatch({ type: 'AUTO_DEPTH' })}>Escalar os melhores</button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3" role="tablist" aria-label="Unidade">
        <Unidade k="of" rot="Ataque" v={ranks.meu.ataque} r={ranks.ataque} />
        <Unidade k="df" rot="Defesa" v={ranks.meu.defesa} r={ranks.defesa} />
        <Unidade k="st" rot="Especiais" v={ranks.meu.st} r={ranks.st} />
      </div>

      {avisos.length > 0 && (
        <Panel title={`Ajustes sugeridos (${avisos.length})`} pad={false}>
          {avisos.slice(0, 3).map((a, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 border-b border-line2 px-4 py-2 text-[13px] last:border-0">
              <span className="min-w-0 flex-1">{a.texto}</span>
              <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'SWAP_STARTER', outId: a.sai?.id ?? null, inId: a.entra.id })}>
                Colocar {a.entra.nome} ({a.entra.ovr})
              </button>
            </div>
          ))}
        </Panel>
      )}

      {lado === 'of' && <Panel title="Ataque" right={<Formacao rot="Formação do ataque" forms={OFF_FORMS} value={ataque} onPick={k => dispatch({ type: 'FORMATION', ataque: k })} />}>
        <div><Field spots={OFF_SPOTS[ataque]} label={`Formação ofensiva ${OFF_FORMS[ataque].label}`} roster={roster} ataque sel={sel?.lado === 'of' ? sel.k : null} onSel={pick('of')} /></div>
        {sel?.lado === 'of' && <Troca roster={roster} pos={sel.pos} i={sel.i} fechar={() => setSel(null)} />}
        <Dobra id="depth-of" painel={false} titulo="Reservas do ataque" resumo={banco(OFF_POS)}><Depth posList={OFF_POS} roster={roster} slots={slots} /></Dobra>
      </Panel>}
      {lado === 'df' && <Panel title="Defesa" right={<Formacao rot="Formação da defesa" forms={DEF_FORMS} value={defesa} onPick={k => dispatch({ type: 'FORMATION', defesa: k })} />}>
        <div><Field spots={DEF_SPOTS[defesa]} label={`Formação defensiva ${DEF_FORMS[defesa].label}`} roster={roster} ataque={false} sel={sel?.lado === 'df' ? sel.k : null} onSel={pick('df')} /></div>
        {sel?.lado === 'df' && <Troca roster={roster} pos={sel.pos} i={sel.i} fechar={() => setSel(null)} />}
        <Dobra id="depth-df" painel={false} titulo="Reservas da defesa" resumo={banco(DEF_POS)}><Depth posList={DEF_POS} roster={roster} slots={slots} /></Dobra>
      </Panel>}
      {lado !== 'st' && assedios.length > 0 && <p className="text-[13px] text-dim">Practice squad: {resumoPS}. <button className="text-gold hover:underline" onClick={() => setLado('st')}>Ver</button></p>}
      {lado === 'st' && <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Panel title="Special teams" className="[&>div>div]:mt-0">
          <Depth posList={ST_POS} roster={roster} slots={slots} cols="" />
        </Panel>
        <Panel title={`Practice squad (${ps.length}/${PS_MAX})`} pad={false}
          right={<span className="text-[12px] text-faint">Elenco ativo {ativos}/53 · protegidos {prot.length}/{PS_PROTEGE_MAX}</span>}>
          {ps.length === 0 ? <p className="px-4 py-4 text-[13px] text-faint">Ninguém no practice squad.</p> : ps.map(p => {
            const assedio = (g.psAssedio ?? []).find(a => a.playerId === p.id);
            const protegido = prot.includes(p.id);
            return (
              <div key={p.id} className={`flex flex-wrap items-center gap-2 border-b border-line2 px-4 py-1.5 text-[12.5px] last:border-0 ${assedio ? 'bg-blood/5' : ''}`}>
                <PosBadge pos={p.pos} /><span className="min-w-0 flex-1 truncate"><PlayerLink p={p} />{assedio && <span className="ml-1 text-[11px] text-blood">· {teamById(g, assedio.teamId).sigla} quer levá-lo</span>}</span>
                <span className="font-mono text-[11px] text-faint">{p.idade}a · pot {p.pot}</span><Ovr v={p.ovr} />
                {!assedio && <button className={`btn !px-2 !py-0.5 text-[11px] ${protegido ? 'btn-gold' : 'btn-ghost'}`} title="Protegido não pode ser contratado por outro time nesta semana"
                  onClick={() => dispatch({ type: 'PS_PROTEGER', playerId: p.id })}>{protegido ? 'Protegido' : 'Proteger'}</button>}
                {assedio && <button className="btn btn-ghost !px-2 !py-0.5 text-[11px]" disabled={ativos >= 53}
                  title={ativos >= 53 ? 'Elenco ativo cheio (53)' : 'Sobe para o elenco ativo'}
                  onClick={() => dispatch({ type: 'SET_STATUS', playerId: p.id, status: 'RES' })}>Ativar</button>}
              </div>
            );
          })}
          {ps.length < PS_MAX && candidatosPS.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line2 px-4 py-2 text-[12.5px]">
              <span className="text-faint">Rebaixar ao PS:</span>
              <select className="sel min-w-0 flex-1" aria-label="Reserva para o practice squad" value="" onChange={e => e.target.value && dispatch({ type: 'PS_REBAIXAR', playerId: e.target.value })}>
                <option value="">Escolha um reserva de até 26 anos…</option>
                {candidatosPS.map(p => <option key={p.id} value={p.id}>{p.pos} {p.nome} · {p.ovr} ({p.idade}a)</option>)}
              </select>
            </div>
          )}
        </Panel>
      </div>}
      <Dobra id="depth-radar" titulo="Unidades contra a média da liga" resumo={`Ataque ${ranks.ataque}º, defesa ${ranks.defesa}º`}><div className="p-4"><UnitRadar g={g} teamId={t.id} /></div></Dobra>
    </div>
  );
}
