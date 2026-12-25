import { useState } from 'react';
import { useGame } from '../state/store';
import { Ovr } from './ui';
import type { Player } from '../game/types';

/** Nota editável: clique para corrigir a avaliação de um jogador (Enter salva, Esc cancela). */
export function OvrEdit({ p, pot }: { p: Player; pot?: number }) {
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
