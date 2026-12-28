import { useState } from 'react';
import { useGame } from '../state/store';
import { donoDe } from '../game/donos';
import { ALVO_TXT, ALVOS, podePrometer, premioDaPromessa, type AlvoPromessa } from '../game/promessaDono';
import { fmtM, teamById } from '../game/season';
import { Dobra } from './Dobra';

/** Pré-temporada da chegada: o que você promete ao dono, até quando, e quanto vale. */
export function PromessaDonoPainel() {
  const { st, dispatch } = useGame(), g = st.game!;
  const [alvo, setAlvo] = useState<AlvoPromessa>('make_playoffs'), [anos, setAnos] = useState(2);
  if (!podePrometer(g)) return null;
  const ano = g.settings.temporada, dono = donoDe(g, teamById(g, g.userTeam)).nome, premio = premioDaPromessa(g, alvo, anos);
  const grupo = <T extends string | number>(titulo: string, ops: [T, string][], v: T, set: (x: T) => void) => (
    <div role="radiogroup" aria-label={titulo}><div className="mb-1 text-[12px] text-faint">{titulo}</div>
      <div className="flex flex-wrap gap-1.5">{ops.map(([k, txt]) => <button key={k} role="radio" aria-checked={v === k} className={`btn btn-sm ${v === k ? 'btn-gold' : 'btn-ghost'}`} onClick={() => set(k)}>{txt}</button>)}</div></div>
  );
  return (
    <Dobra id="promessa" titulo={`Promessa a ${dono}`} resumo="Opcional: escolha uma meta e um prazo. Cumprir rende dinheiro">
      <div className="space-y-3 px-4 py-3 text-[13px]" data-promessa>
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          {grupo('O que você promete', ALVOS.map(a => [a, ALVO_TXT[a]]), alvo, setAlvo)}
          {grupo('Até o fim de', [1, 2, 3].map(n => [n, String(ano + n - 1)]), anos, setAnos)}
        </div>
        <p className="text-dim"><b className="text-ink">Se cumprir:</b> {fmtM(premio)} para o clube, dono mais contente e 3 pontos de reputação. <b className="text-ink">Se falhar:</b> dono irritado, 3 pontos a menos e menos paciência no ano seguinte. Até lá, o dono tem um pouco mais de paciência.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'PROMETER', alvo, anos })}>Prometer</button>
          <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'PROMETER', alvo: null, anos: 1 })}>Não prometer nada</button>
        </div>
      </div>
    </Dobra>
  );
}
