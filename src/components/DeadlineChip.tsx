import { useGame } from '../state/store';
import { ofertasBlocoAtivas } from '../game/bloco';
import { ofertasAtivas } from '../game/aitrades';
import { prazoPassou, TRADE_DEADLINE_WEEK } from '../game/trades';

/** Contagem regressiva até o deadline, para a home e para esta tela. */
export function DeadlineChip() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  if (g.settings.fase !== 'REG' || prazoPassou(g)) return null;
  const faltam = TRADE_DEADLINE_WEEK - g.settings.semana;
  const n = ofertasAtivas(g).length + ofertasBlocoAtivas(g).length;
  return (
    <button className={`tag ${faltam <= 1 ? 'border-blood/60 text-blood' : 'border-gold/60 text-gold'}`}
      onClick={() => dispatch({ type: 'SCREEN', screen: 'mercado-trocas' })}
      title="Abrir o mercado de trocas">
      {faltam === 0 ? 'Trade deadline nesta semana' : `Deadline em ${faltam} semana${faltam > 1 ? 's' : ''}`}{n ? ` · ${n} oferta${n > 1 ? 's' : ''}` : ''}
    </button>
  );
}

