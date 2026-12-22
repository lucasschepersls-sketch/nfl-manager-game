import { nivelRelacao, relacaoDe, TONE_LABEL } from '../game/press';
import type { Message, PressResponse } from '../game/types';
import { useGame } from '../state/store';

/** Botões da coletiva: escolher a pergunta ou responder. Usado na caixa de mensagens e na tela Mídia. */
export function PressActions({ msg }: { msg: Message }) {
  const { st, dispatch } = useGame();
  const rel = (rep?: string) => { const n = nivelRelacao(relacaoDe(st.game!, rep)); return n === 'hostil' ? <span className="ml-1.5 font-normal text-blood">hostil</span> : n === 'proxima' ? <span className="ml-1.5 font-normal text-grass">próximo de você</span> : null; };
  const acoes = msg.availableActions ?? [];
  if (!acoes.length) return null;
  if (acoes.every(a => a.kind === 'press_pick')) return (
    <div className="mt-4">
      <div className="mb-1.5 text-[12.5px] text-dim">
        Escolha a quem responder ({((msg.dataPayload?.feitas as number[]) ?? []).length + 1} de {(msg.dataPayload?.responder as number) ?? 2}). Quem ficar sem resposta vira manchete.
      </div>
      <div className="grid gap-2">
        {acoes.map(a => (
          <button key={a.id} onClick={() => a.pick != null && dispatch({ type: 'PRESS_PICK', messageId: msg.id, pick: a.pick })}
            className="flex flex-col items-start gap-0.5 border border-line bg-panel2 px-3 py-2 text-left transition-colors hover:border-gold">
            <span className="text-[11.5px] font-semibold text-goldhi">{a.reporter ?? 'Repórter'}{rel(a.reporter)}</span>
            <span className="font-body text-[13.5px] text-ink">“{a.label}”</span>
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div className="mt-4 grid gap-2">
      {acoes.filter(a => a.kind === 'press_response').map(a => (
        <button key={a.id} onClick={() => dispatch({ type: 'PRESS_RESPONSE', messageId: msg.id, response: a.response as PressResponse })}
          className="flex items-start gap-3 border border-line bg-panel2 px-3 py-2 text-left transition-colors hover:border-gold">
          <span className="mt-0.5 shrink-0 rounded-sm bg-gold/15 px-1.5 py-0.5 font-mono text-[10.5px] text-goldhi">{TONE_LABEL[a.response as PressResponse] ?? 'Resposta'}</span>
          <span className="font-body text-[13.5px] text-ink">“{a.label}”</span>
        </button>
      ))}
    </div>
  );
}
