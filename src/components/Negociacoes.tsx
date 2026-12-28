/** Histórico das suas propostas de contrato: a oferta, a resposta e o que pesou. */
import { useMemo } from 'react';
import type { GameState } from '../game/types';
import { STRUCT_LABEL } from '../game/contracts';
import { negociacoesCom, ultimaRecusa, type Negociacao } from '../game/negociacoes';
import { fmtM } from '../game/season';

const RESPOSTA = { recusou: ['Recusou', 'text-blood'], aceitou: ['Assinou', 'text-grass'], disputa: ['Em disputa', 'text-gold'], outro: ['Preferiu', 'text-blood'] } as const;
const quando = (n: Negociacao) => `${n.temporada}, ${n.fase === 'OFF' ? 'offseason' : n.fase === 'PRE' ? 'pré-temporada' : n.fase === 'PO' ? 'playoffs' : `semana ${n.semana}`}`;

export function ListaNegociacoes({ itens, nomes }: { itens: Negociacao[]; nomes?: boolean }) {
  return <ul className="text-[12.5px]" data-negociacoes>{itens.map((n, i) => { const [txt, cor] = RESPOSTA[n.resposta]; return (
    <li key={i} className="border-t border-line2 py-1.5 first:border-t-0">
      <span className="flex flex-wrap items-baseline gap-x-2">{nomes && <b className="text-ink">{n.nome}</b>}<span className={nomes ? 'text-dim' : 'text-ink'}>{fmtM(n.base)} × {n.years}, {STRUCT_LABEL[n.structure].toLowerCase()}{n.bonus > 0 && `, luvas de ${fmtM(n.bonus)}`}</span><b className={`ml-auto ${cor}`}>{txt}{n.resposta === 'outro' && ` ${n.motivos[0]}`}</b></span>
      <span className="block text-[11.5px] text-faint">{quando(n)}{n.resposta === 'recusou' && n.motivos.length > 0 && `. Pesou: ${n.motivos.join('; ')}`}</span>
    </li>); })}</ul>;
}
/** Conversas com uma pessoa só; não aparece se nunca houve proposta. */
export function ConversasCom({ g, playerId }: { g: GameState; playerId: string }) {
  const l = useMemo(() => negociacoesCom(g, playerId), [g, playerId]); if (!l.length) return null;
  return <details className="mt-3 border-t border-line2 pt-2"><summary className="cursor-pointer text-[12.5px] text-dim">Suas propostas anteriores ({l.length})</summary><div className="mt-1.5"><ListaNegociacoes itens={l.slice(0, 8)} /></div></details>;
}
/** O aviso de proposta repetida, com o que pesou na recusa. */
export function AvisoRepetida({ g, playerId, msg, className }: { g: GameState; playerId: string; msg: string; className: string }) {
  const l = ultimaRecusa(g, playerId);
  return <div data-repetida className={className}>{msg}{l.length > 0 && <span className="block text-dim">Pesou na recusa: {l.join('; ')}.</span>}</div>;
}
