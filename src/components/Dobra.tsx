import { useEffect, type ReactNode } from 'react';
import { usePersistentState } from '../state/persist';

/** Abre uma dobra de fora (atalho, pendência que leva até ela). */
export const abrirDobra = (id: string) => window.dispatchEvent(new CustomEvent('tagm-dobra', { detail: id }));

/** Bloco recolhido: mostra um resumo de uma linha e abre no clique. Lembra a sua escolha. */
export function Dobra({ id, titulo, resumo, children, painel = true, aberta = false }: { id: string; titulo: string; resumo?: ReactNode; children: ReactNode; painel?: boolean; aberta?: boolean }) {
  const [on, setOn] = usePersistentState(`dobra.${id}`, aberta);
  useEffect(() => {
    const f = (e: Event) => { if ((e as CustomEvent).detail === id) setOn(true); };
    window.addEventListener('tagm-dobra', f);
    return () => window.removeEventListener('tagm-dobra', f);
  }, [id, setOn]);
  return (
    <section id={`dobra-${id}`} className={`scroll-mt-20 ${painel ? 'panel' : 'mt-3 border-t border-line2'}`}>
      <button className={`flex w-full items-center gap-3 text-left hover:text-gold ${painel ? 'px-4 py-3' : 'py-2.5'}`} aria-expanded={on} onClick={() => setOn(!on)}>
        <span aria-hidden className={`text-[12px] text-faint transition-transform ${on ? 'rotate-90' : ''}`}>▶</span>
        <span className="shrink-0 text-[14px] font-semibold text-ink">{titulo}</span>
        {resumo && !on && <span className="min-w-0 flex-1 truncate text-[12.5px] text-dim">{resumo}</span>}
      </button>
      {on && <div className={painel ? 'border-t border-line2' : 'pb-1'}>{children}</div>}
    </section>
  );
}
