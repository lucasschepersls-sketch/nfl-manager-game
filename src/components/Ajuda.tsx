import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useGame } from '../state/store';
import { usePersistentState } from '../state/persist';
import { ANO_INICIAL } from '../game/dificuldade';
import { GLOSSARIO, GRUPOS_GLOSSARIO, type GrupoGlossario } from '../game/glossario';
import type { GameState, Screen } from '../game/types';

export const abrirAjuda = (busca = '') => window.dispatchEvent(new CustomEvent('tagm-ajuda', { detail: busca }));

/** Sigla ou termo da NFL: tocar explica. */
export function Termo({ k, children, className = '' }: { k: string; children?: ReactNode; className?: string }) {
  const d = GLOSSARIO.find(x => x.k === k);
  return <button type="button" className={`cursor-help underline decoration-dotted underline-offset-2 ${className}`} title={d?.txt} onClick={e => { e.stopPropagation(); abrirAjuda(k); }}>{children ?? k}</button>;
}
export function LinkSiglas({ grupo }: { grupo: GrupoGlossario }) {
  return <button type="button" className="text-[12.5px] text-gold hover:underline" onClick={() => abrirAjuda(`grupo:${grupo}`)}>O que significam as siglas?</button>;
}

const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Janela de ajuda: como funciona um ano e o glossário com busca. */
export function Ajuda() {
  const [aberta, setAberta] = useState(false), [q, setQ] = useState(''), [grupo, setGrupo] = useState<GrupoGlossario | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const abre = (e: Event) => { const b = String((e as CustomEvent).detail ?? ''); if (b.startsWith('grupo:')) { setGrupo(b.slice(6) as GrupoGlossario); setQ(''); } else { setGrupo(null); setQ(b); } setAberta(true); };
    window.addEventListener('tagm-ajuda', abre);
    return () => window.removeEventListener('tagm-ajuda', abre);
  }, []);
  useEffect(() => {
    if (!aberta) return;
    campo.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberta(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [aberta]);
  const lista = useMemo(() => { const n = norm(q.trim()); return GLOSSARIO.filter(x => (!grupo || x.g === grupo) && (!n || norm(`${x.k} ${x.nome} ${x.txt}`).includes(n)))
    .sort((a, b) => (norm(a.k) === n ? 0 : 1) - (norm(b.k) === n ? 0 : 1)); }, [q, grupo]);
  if (!aberta) return null;
  return (
    <div className="card-backdrop fixed inset-0 z-[70] flex items-start justify-center p-3 pt-[8vh]" onClick={() => setAberta(false)}>
      <div role="dialog" aria-modal="true" aria-labelledby="aj-t" className="flex max-h-[84vh] w-full max-w-[600px] flex-col rounded-xl border border-line bg-panel shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-5 pt-4">
          <h2 id="aj-t" className="font-hand text-[26px] text-ink">Ajuda</h2>
          <button className="btn btn-sm btn-ghost ml-auto" onClick={() => setAberta(false)}>Fechar</button>
        </div>
        <div className="overflow-y-auto px-5 pb-5">
          {!q && !grupo && (
            <ol className="mb-4 mt-2 list-decimal space-y-1 pl-5 text-[13.5px] text-dim">
              <li><b className="text-ink">Pré-temporada:</b> 2 jogos que não contam, para testar o elenco.</li>
              <li><b className="text-ink">Temporada regular:</b> 17 jogos em 18 semanas. Trocas fecham na semana 9.</li>
              <li><b className="text-ink">Playoffs:</b> 7 times por conferência, jogo único até o Super Bowl.</li>
              <li><b className="text-ink">Offseason:</b> renovar, contratar, draftar e fechar 53 jogadores. O botão “Resolver por mim” faz cada fase.</li>
            </ol>
          )}
          <input ref={campo} className="sel mt-1 w-full" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar sigla ou termo" aria-label="Buscar no glossário" />
          <div className="my-2.5 flex flex-wrap gap-1.5">
            {GRUPOS_GLOSSARIO.map(x => <button key={x} aria-pressed={grupo === x} className={`btn btn-sm ${grupo === x ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setGrupo(grupo === x ? null : x)}>{x}</button>)}
          </div>
          <dl className="divide-y divide-line2">
            {lista.map(x => <div key={x.k} className="py-2 text-[13.5px]"><dt className="font-semibold text-ink">{x.k}{x.nome !== x.k && <span className="font-normal text-dim"> · {x.nome}</span>}</dt><dd className="leading-snug text-dim">{x.txt}</dd></div>)}
          </dl>
          {!lista.length && <p className="py-3 text-[13px] text-dim">Nada com “{q}”. Tente outra palavra ou limpe o filtro.</p>}
        </div>
      </div>
    </div>
  );
}

/** Uma dica por tela, na primeira vez que ela é aberta na temporada de estreia. */
function dicaDe(g: GameState, tela: Screen): { id: string; txt: string } | null {
  const { fase } = g.settings, ph = g.offPhase ?? 1;
  if (tela === 'home') {
    if (fase === 'PRE') return { id: 'home-pre', txt: 'Comece por “Precisa de você”: é só o que espera uma decisão sua. O resto está com a comissão. Depois, jogue ou simule a semana no botão do topo.' };
    if (fase === 'REG') return { id: 'home-reg', txt: 'Agora vale. Em “Preparar a partida” você escolhe focos contra o adversário e ganha uma vantagem pequena. Quer ir rápido? Use “Simular”.' };
    if (fase === 'PO') return { id: 'home-po', txt: 'Playoffs: um jogo por semana, quem perde está fora.' };
    return { id: 'home-off', txt: 'A temporada acabou. “Por onde começar” traz o mais urgente. O botão do topo leva às 4 fases da offseason.' };
  }
  if (tela === 'offseason') return ([
    { id: 'off1', txt: 'Contratos venceram. Renove titulares primeiro; quem ficar sem acordo vai ao mercado. Na dúvida, “Resolver por mim” renova quem vale a pena.' },
    { id: 'off2', txt: 'Mercado aberto. Olhe as carências do elenco antes de contratar e guarde uns $10M para os novatos.' },
    { id: 'off3', txt: 'São 7 rodadas. Escolha o melhor jogador disponível, a não ser que falte muito numa posição.' },
    { id: 'off4', txt: 'Para começar o ano: 53 jogadores e folha abaixo do teto. “Resolver por mim” acerta o que faltar.' }])[ph - 1];
  const fixas: Partial<Record<Screen, string>> = {
    partida: 'Em Assistir, o coordenador decide tudo. Em Críticos, o jogo só para nos momentos decisivos. Em Completo, você chama cada jogada. Dá para simular o resto a qualquer hora.',
    elenco: 'OVR é a nota geral, de 0 a 99. Titular bom fica acima de 75. Toque num nome para abrir o cartão com tudo sobre o jogador.',
    depth: 'Aqui você define os titulares. Se trocar alguém, a escalação passa a ser sua e a comissão para de mexer.',
    taticas: 'O estilo dos coordenadores rende mais quando combina com o elenco. A comissão já escolhe o melhor encaixe.',
    mercado: 'Contratar exige vaga entre os 53 e espaço no teto salarial. A porcentagem é a chance de o jogador aceitar a oferta.',
    trades: 'Some jogadores e escolhas dos dois lados até a chance ficar boa. Trocas fecham na semana 9.',
    'mercado-trocas': 'Aqui estão os jogadores que outros times aceitam negociar. Trocas fecham na semana 9.',
    negociacoes: 'Renove quem você quer manter antes do último ano. A resposta é firme: repetir a mesma oferta não muda nada.',
    financas: 'O teto salarial vale para todos os times. Dead cap é o que você paga por quem já saiu.',
    planejamento: 'O teto salarial vale para todos os times. Dead cap é o que você paga por quem já saiu.',
    draft: 'OVR é o que o jogador rende hoje; potencial é até onde pode chegar. Novatos custam pouco por 4 anos.',
    scouting: 'Cada relatório gasta um ponto e deixa a nota do novato mais precisa.',
    inbox: 'Mensagens informativas somem sozinhas. Só as que têm botão pedem uma decisão.',
  };
  return fixas[tela] ? { id: tela, txt: fixas[tela]! } : null;
}

export function Dica() {
  const { st } = useGame();
  const [vistas, setVistas] = usePersistentState<string[]>('dicas.vistas', []);
  const g = st.game!;
  if (g.settings.temporada !== ANO_INICIAL || vistas.includes('todas')) return null;
  const d = dicaDe(g, st.screen);
  if (!d || vistas.includes(d.id)) return null;
  return (
    <aside className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-l-[4px] border-gold bg-gold/5 px-4 py-2.5 text-[13.5px]" aria-label="Dica" data-dica={d.id}>
      <p className="min-w-[220px] flex-1 leading-snug text-ink">{d.txt}</p>
      <div className="flex gap-1.5">
        <button className="btn btn-sm btn-gold" onClick={() => setVistas([...vistas, d.id])}>Entendi</button>
        <button className="btn btn-sm btn-ghost" onClick={() => setVistas([...vistas, 'todas'])}>Sem dicas</button>
      </div>
    </aside>
  );
}
