import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../state/store';
import { PosBadge, TeamCrest } from './ui';
import { ehProspecto } from '../game/ficha';
import type { Player, Screen } from '../game/types';

export interface NavEntry { s: Screen; label: string; grupo: string }

const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Busca global: jogadores da liga, free agents, prospectos e telas. */
export function SearchPalette({ nav }: { nav: NavEntry[] }) {
  const { st, dispatch } = useGame();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const g = st.game;
  const mode = st.search;
  useEffect(() => { if (mode) { setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 0); } }, [mode]);

  const all = useMemo(() => g ? [...g.players, ...g.faPool, ...g.draftClass] : [], [g]);
  const results = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return [] as ({ kind: 'p'; p: Player } | { kind: 's'; e: NavEntry })[];
    const screens = mode === 'open' ? nav.filter(e => norm(e.label).includes(n)).slice(0, 4).map(e => ({ kind: 's' as const, e })) : [];
    const ps = all.filter(p => p.id !== st.cardId && norm(p.nome).includes(n))
      .sort((a, b) => (norm(a.nome).startsWith(n) ? 0 : 1) - (norm(b.nome).startsWith(n) ? 0 : 1) || b.ovr - a.ovr)
      .slice(0, 9).map(p => ({ kind: 'p' as const, p }));
    return [...screens, ...ps];
  }, [q, all, nav, mode, st.cardId]);

  if (!g || !mode) return null;
  const close = () => dispatch({ type: 'SEARCH', mode: null });
  const choose = (i: number) => {
    const r = results[i];
    if (!r) return;
    if (r.kind === 's') { dispatch({ type: 'SCREEN', screen: r.e.s }); close(); return; }
    if (mode === 'compare') dispatch({ type: 'COMPARE', playerId: r.p.id });
    else dispatch({ type: 'OPEN_CARD', playerId: r.p.id });
  };
  const team = (id: string | null) => (id ? g.teams.find(t => t.id === id) : undefined);
  const origem = (p: Player) => p.teamId ? '' : g.faPool.some(x => x.id === p.id) ? 'Free agent' : 'Prospecto do draft';

  return (
    <div className="card-backdrop fixed inset-0 z-[70] flex items-start justify-center p-3 pt-[12vh]" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label={mode === 'compare' ? 'Escolher jogador para comparar' : 'Buscar'}
        className="w-full max-w-[560px] overflow-hidden rounded-xl border border-line bg-panel shadow-2xl" onClick={e => e.stopPropagation()}>
        <input ref={input} value={q} onChange={e => { setQ(e.target.value); setSel(0); }}
          onKeyDown={e => {
            if (e.key === 'Escape') close();
            else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(i => Math.min(results.length - 1, i + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(i => Math.max(0, i - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
          }}
          placeholder={mode === 'compare' ? 'Comparar com… digite o nome do jogador' : 'Buscar jogador ou tela…'}
          className="w-full border-b border-line bg-transparent px-4 py-3.5 text-[16px] text-ink outline-none placeholder:text-faint" />
        <ul className="max-h-[50vh] overflow-y-auto py-1">
          {results.length === 0 && <li className="px-4 py-4 text-[13px] text-faint">{q ? 'Nada encontrado.' : 'Digite ao menos uma letra. Setas escolhem, Enter abre.'}</li>}
          {results.map((r, i) => (
            <li key={r.kind === 'p' ? r.p.id : r.e.s}>
              <button className={`flex w-full items-center gap-3 px-4 py-2 text-left text-[14px] ${i === sel ? 'bg-raise' : ''}`}
                onMouseEnter={() => setSel(i)} onClick={() => choose(i)}>
                {r.kind === 's' ? (
                  <><span className="w-8 text-center text-faint">↪</span><span className="font-semibold">{r.e.label}</span><span className="ml-auto text-[12px] text-faint">{r.e.grupo}</span></>
                ) : (
                  <>
                    <PosBadge pos={r.p.pos} />
                    <span className="font-semibold">{r.p.nome}</span>
                    <span className="text-[12px] text-faint">{r.p.idade} anos</span>
                    <span className="ml-auto flex items-center gap-1.5 text-[12px] text-dim">
                      {(() => { const t = team(r.p.teamId); return t ? <><TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={16} />{t.sigla}</> : origem(r.p); })()}
                      {!ehProspecto(r.p) && <b className="ml-1 text-ink">{r.p.ovr}</b>}
                    </span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
