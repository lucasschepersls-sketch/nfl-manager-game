import { qtd } from '../game/texto';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { mudosDe, useGame } from '../state/store';
import { preWeekIssues, SIM_TARGETS, simTargetAvailable } from '../game/checks';
import { validateRoster } from '../game/season';
import { Icons } from './ui';
import { abrirDobra } from './Dobra';
import { PERGUNTAS, type Pergunta } from '../game/decisoes';
import type { Screen } from '../game/types';
import type { ModoPartida } from '../game/engine';

/** Próximo passo da offseason: na tela da offseason avança a fase; nas outras, leva até ela. */
export function AvancarOffseason({ curto = false }: { curto?: boolean }) {
  const { st, dispatch } = useGame();
  const g = st.game!, ph = g.offPhase ?? 1, aqui = st.screen === 'offseason' || curto;
  const pronto = useMemo(() => ph < 4 || validateRoster(g).ok, [g, ph]);
  const draftAberto = ph === 3 && !g.draftState?.done;
  const [txt, acao]: [string, () => void] = !aqui ? [`Offseason · Fase ${ph}/4 »`, () => dispatch({ type: 'SCREEN', screen: 'offseason' })]
    : draftAberto ? ['Ir ao Draft »', () => dispatch({ type: 'SCREEN', screen: 'draft' })]
      : ph < 4 ? [ph === 1 ? 'Abrir a Free Agency »' : ph === 2 ? 'Fechar o mercado e ir ao Draft »' : 'Ir para o elenco final »', () => { dispatch({ type: 'ADVANCE_OFFPHASE' }); window.scrollTo(0, 0); }]
        : pronto ? [`Iniciar temporada ${g.settings.temporada + 1} »`, () => { dispatch({ type: 'START_SEASON' }); window.scrollTo(0, 0); }] : ['Acertar o elenco', () => dispatch({ type: 'RESOLVER_FASE' })];
  const breve = !aqui ? 'Offseason »' : draftAberto ? 'Draft »' : ph < 4 ? 'Avançar »' : pronto ? 'Começar »' : 'Acertar';
  return <button className="btn btn-gold" data-avancar onClick={acao}>{curto ? txt : <><span className="hidden lg:inline">{txt}</span><span className="lg:hidden">{breve}</span></>}</button>;
}

/** Botão "Jogar semana" com avisos antes da partida e o menu "Simular até…". */
export function PlayControl() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const { fase, semana } = g.settings;
  const [menu, setMenu] = useState(false);
  const [issuesOpen, setIssuesOpen] = useState(false);
  const issues = useMemo(() => preWeekIssues(g), [g]);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const off = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setMenu(false); };
    window.addEventListener('mousedown', off);
    return () => window.removeEventListener('mousedown', off);
  }, [menu]);
  useEffect(() => {
    const play = () => (issues.length ? setIssuesOpen(true) : dispatch({ type: 'CONTINUE' }));
    window.addEventListener('tagm-play', play);
    return () => window.removeEventListener('tagm-play', play);
  }, [issues, dispatch]);

  const play = () => (issues.length ? setIssuesOpen(true) : dispatch({ type: 'CONTINUE' }));
  const targets = SIM_TARGETS.filter(t => simTargetAvailable(g, t.k));

  if (st.sim) return null;
  return (
    <div ref={wrap} className="relative flex">
      <button className="btn btn-gold btn-pulse rounded-r-none" onClick={play} title={issues.length ? `${qtd(issues.length, 'aviso')} antes da partida` : 'Atalho: espaço'}>
        <span className="text-white">{issues.length ? '⚠' : Icons.play}</span>
        <span className="whitespace-nowrap">{fase === 'PRE' || fase === 'REG' ? <><span className="hidden sm:inline">Jogar </span>Semana {semana}</> : <><span className="hidden sm:inline">Simular </span>Rodada</>} »</span>
      </button>
      <button className="btn btn-gold rounded-none border-l border-white/30 px-2.5 max-sm:!hidden" data-simular title="Simula a semana e volta para a visão geral, sem abrir a partida"
        onClick={() => dispatch({ type: 'CONTINUE', auto: true, direto: true })}>Simular</button>
      <button className="btn btn-gold rounded-l-none border-l border-white/30 px-2" aria-label="Simular várias semanas" aria-expanded={menu}
        onClick={() => setMenu(m => !m)}>▾</button>
      {menu && (
        <div className="absolute right-0 top-full z-40 mt-1 w-[260px] rounded-lg border border-line bg-panel p-1 shadow-xl" role="menu">
          <button role="menuitem" className="block w-full rounded px-3 py-2 text-left text-[13.5px] hover:bg-raise sm:hidden"
            onClick={() => { setMenu(false); dispatch({ type: 'CONTINUE', auto: true, direto: true }); }}>⏭ Simular a semana</button>
          {(fase === 'PRE' || fase === 'REG' || fase === 'PO') && (
            <button role="menuitem" className="block w-full rounded px-3 py-2 text-left text-[13.5px] hover:bg-raise"
              onClick={() => { setMenu(false); dispatch({ type: 'CONTINUE', auto: true }); }}>📋 Simular e abrir o pós-jogo</button>
          )}
          {targets.map(t => (
            <button key={t.k} role="menuitem" className="block w-full rounded px-3 py-2 text-left text-[13.5px] hover:bg-raise"
              onClick={() => { setMenu(false); dispatch({ type: 'SIM_INICIO', target: t.k }); }}>⏩ {t.label}</button>
          ))}
          <p className="px-3 pb-1.5 pt-1 text-[11.5px] text-faint">As partidas são simuladas sem narração. Avisos do elenco não interrompem.</p>
        </div>
      )}
      {issuesOpen && issues.length > 0 && createPortal(
        <div className="card-backdrop fixed inset-0 z-[65] flex items-start justify-center p-3 pt-[14vh]" onClick={() => setIssuesOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="iss-t" className="w-full max-w-[480px] rounded-xl border border-line bg-panel p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h2 id="iss-t" className="font-hand text-[24px] text-ink">Antes da partida</h2>
            <ul className="mt-3 space-y-2">
              {issues.map((i, n) => (
                <li key={n} className="flex flex-wrap items-start justify-end gap-2 text-[13.5px]">
                  <span className="text-blood">⚠</span>
                  <span className="min-w-[200px] flex-1">{i.texto}</span>
                  {i.urgencia && <button className="btn btn-gold btn-sm" onClick={() => dispatch({ type: 'URGENCIA', pos: i.urgencia! })}>Trazer reserva</button>}
                  <button className="btn btn-ghost btn-sm" onClick={() => { setIssuesOpen(false); dispatch({ type: 'SCREEN', screen: i.tela as Screen }); }}>{i.urgencia ? 'Mercado' : 'Corrigir'}</button>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button className="btn btn-ghost" onClick={() => { setIssuesOpen(false); dispatch({ type: 'AUTO_DEPTH' }); }}>Ajustar depth chart automaticamente</button>
              <button className="btn btn-gold" onClick={() => { setIssuesOpen(false); dispatch({ type: 'CONTINUE' }); }}>Jogar assim mesmo</button>
            </div>
          </div>
        </div>,
        document.body)}
    </div>
  );
}

const MODOS: { k: ModoPartida; label: string; desc: string }[] = [
  { k: 'assistir', label: 'Assistir', desc: 'A partida corre sem parar; o coordenador decide tudo.' },
  { k: 'criticos', label: 'Críticos', desc: 'O jogo corre e só para no que mais pesa: 4ªs descidas decisivas, intervalo, prorrogação e o chute final.' },
  { k: 'completo', label: 'Completo', desc: 'Você chama cada jogada pelo playbook e toma todas as decisões.' },
];

/** Seletor do modo de jogo das partidas. */
export function ModoJogoSelect({ className = '' }: { className?: string }) {
  const { st, dispatch } = useGame();
  const atual = st.modoJogo ?? 'assistir';
  const [aberto, setAberto] = useState(false);
  const mudos = atual === 'assistir' ? [] : mudosDe(st.mudos, atual), caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', fora); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  return (
    <div ref={caixa} className={`relative items-center gap-1 ${className}`}>
    <div className="flex items-center gap-0.5 rounded-md border border-line2 p-0.5" role="radiogroup" aria-label="Como jogar as partidas">
      {MODOS.map(m => (
        <button key={m.k} role="radio" aria-checked={atual === m.k} title={m.desc}
          className={`rounded px-2 py-0.5 text-[12px] ${atual === m.k ? 'bg-gold text-white' : 'text-dim hover:text-ink'}`}
          onClick={() => dispatch({ type: 'MODO_JOGO', modo: m.k })}>{m.label}</button>
      ))}
    </div>
    {atual !== 'assistir' && <button className="rounded px-1.5 py-0.5 text-[12px] text-dim hover:text-ink" aria-expanded={aberto} data-perguntas title="Escolher o que o jogo pergunta durante a partida" onClick={() => setAberto(!aberto)}>Perguntas{mudos.length ? ` (${Object.keys(PERGUNTAS).length - mudos.length})` : ''}</button>}
    {aberto && atual !== 'assistir' && (
      <div className="absolute right-0 top-full z-50 mt-1 w-[260px] rounded-md border border-line bg-panel p-3 text-left shadow-xl" data-lista-perguntas>
        <div className="text-[13px] font-semibold text-ink">O que você quer decidir</div>
        <p className="mb-2 mt-0.5 text-[12px] text-faint">O que estiver desmarcado fica com o coordenador.{atual === 'criticos' ? ' Neste modo, a 4ª descida só para o jogo quando é decisiva.' : ''}{st.live ? ' Vale a partir da próxima partida.' : ''}</p>
        {(Object.keys(PERGUNTAS) as Pergunta[]).map(k => (
          <label key={k} className="flex cursor-pointer items-center gap-2 py-1 text-[13px] text-ink">
            <input type="checkbox" checked={!mudos.includes(k)} onChange={e => dispatch({ type: 'PERGUNTA', pergunta: k, ligar: e.target.checked })} />{PERGUNTAS[k].label}
          </label>))}
      </div>)}
    </div>
  );
}

/** Barra fixa para desfazer a última contratação, corte ou troca. */
export function UndoBar() {
  const { st, dispatch } = useGame();
  if (!st.undo) return null;
  return (
    <div className="fixed bottom-6 right-5 z-50 flex items-center gap-3 rounded-lg border border-line bg-panel px-4 py-2 shadow-xl">
      <span className="text-[13px] text-dim">{st.undo.label[0].toUpperCase() + st.undo.label.slice(1)}</span>
      <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'UNDO' })}>Desfazer</button>
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ['Espaço', 'Jogar a semana'],
  ['/  ou  Ctrl+K', 'Buscar jogador ou tela'],
  ['Espaço na offseason', 'Abrir o painel / avançar de fase'],
  ['← →', 'Aba anterior / próxima'],
  ['G depois H', 'Visão geral'],
  ['G depois E', 'Elenco'],
  ['G depois D', 'Depth chart'],
  ['G depois M', 'Free agents'],
  ['G depois C', 'Classificação'],
  ['G depois T', 'Trocas'],
  ['G depois I', 'Mensagens'],
  ['G depois F', 'Finanças'],
  ['G depois S', 'Scouting'],
  ['G depois L', 'Liga'],
  ['G depois X', 'Gráficos'],
  ['G depois V', 'Vagas e carreira'],
  ['P', 'Plano de jogo (visão geral)'],
  ['A', 'Liga/desliga depth chart automático'],
  ['Shift+U', 'Desfazer a última semana'],
  ['Ctrl+Z', 'Desfazer a última ação de elenco'],
  ['Esc', 'Fechar janela'],
  ['?', 'Esta lista'],
];
const GOTO: Record<string, Screen> = { h: 'home', e: 'elenco', d: 'depth', m: 'mercado', c: 'classificacao', t: 'trades', i: 'inbox', f: 'financas', s: 'scouting', l: 'elencos-liga', x: 'graficos', v: 'jobs' };

/** Atalhos de teclado globais. */
export function Shortcuts({ order }: { order: { s: Screen; grupo: string }[] }) {
  const { st, dispatch } = useGame();
  const [help, setHelp] = useState(false);
  const gPressed = useRef(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (!st.game || st.sim) return;
      const modal = st.cardId || st.search || help || document.querySelector('[aria-modal="true"]');
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !modal)) { e.preventDefault(); dispatch({ type: 'SEARCH', mode: 'open' }); return; }
      if (e.key === 'z' && (e.ctrlKey || e.metaKey) && st.undo) { e.preventDefault(); dispatch({ type: 'UNDO' }); return; }
      if (e.key === 'Escape' && help) { setHelp(false); return; }
      if (modal || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '?') { setHelp(true); return; }
      if (e.key === ' ' && el.tagName !== 'BUTTON') {
        if (st.game.settings.fase !== 'OFF' && !st.live && st.screen !== 'partida') { e.preventDefault(); window.dispatchEvent(new Event('tagm-play')); }
        else if (st.game.settings.fase === 'OFF') {
          e.preventDefault();
          if (st.screen !== 'offseason') dispatch({ type: 'SCREEN', screen: 'offseason' });
          else dispatch({ type: (st.game.offPhase ?? 1) < 4 ? 'ADVANCE_OFFPHASE' : 'START_SEASON' });
        }
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const cur = order.find(o => o.s === st.screen);
        if (!cur) return;
        const grupo = order.filter(o => o.grupo === cur.grupo);
        const i = grupo.findIndex(o => o.s === st.screen);
        const next = grupo[(i + (e.key === 'ArrowRight' ? 1 : -1) + grupo.length) % grupo.length];
        dispatch({ type: 'SCREEN', screen: next.s });
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'g') { gPressed.current = Date.now(); return; }
      if (Date.now() - gPressed.current < 1200 && GOTO[k]) { gPressed.current = 0; dispatch({ type: 'SCREEN', screen: GOTO[k] }); return; }
      if (e.key === 'U' && e.shiftKey && st.semanaAnterior) { dispatch({ type: 'UNDO_WEEK' }); return; }
      if (k === 'p') { dispatch({ type: 'SCREEN', screen: 'home' }); setTimeout(() => { abrirDobra('preparar'); setTimeout(() => document.getElementById('plano-de-jogo')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); }, 60); return; }
      if (k === 'a') { dispatch({ type: 'DEPTH_AUTO_TOGGLE' }); return; }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.game, st.cardId, st.search, st.undo, st.semanaAnterior, st.live, st.sim, st.screen, help, order, dispatch]);
  // clique com o mouse não deixa o botão focado: assim a barra de espaço segue jogando/avançando
  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (e.detail > 0) (e.target as HTMLElement | null)?.closest?.('button')?.blur(); };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  if (!help) return null;
  return (
    <div className="card-backdrop fixed inset-0 z-[70] flex items-start justify-center p-3 pt-[12vh]" onClick={() => setHelp(false)}>
      <div role="dialog" aria-modal="true" aria-labelledby="sc-t" className="w-full max-w-[440px] rounded-xl border border-line bg-panel p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h2 id="sc-t" className="font-hand text-[24px] text-ink">Atalhos de teclado</h2>
        <table className="mt-2 w-full text-[13.5px]"><tbody>
          {SHORTCUTS.map(([k, d]) => <tr key={k} className="border-b border-line2 last:border-0"><td className="py-1.5 pr-4"><kbd className="rounded border border-line2 bg-panel2 px-1.5 py-0.5 text-[12px]">{k}</kbd></td><td className="text-dim">{d}</td></tr>)}
        </tbody></table>
      </div>
    </div>
  );
}
