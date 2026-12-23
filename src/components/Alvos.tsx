/** Alvos para as carências (free agency, draft e trocas) e a simulação do cap. */
import { useMemo, useState, type ReactNode } from 'react';
import type { GameState, Player, Pos, TradeAsset } from '../game/types';
import { alvosFA } from '../game/offseason';
import { alvosDraft, alvosTroca, resumoOferta, simularCap, type ItemSim } from '../game/alvos';
import { estimateAspect } from '../game/scouting';
import { fmtM } from '../game/season';
import { PlayerLink } from './PlayerCard';
import { GradeBadge, Ovr, PosBadge, TeamCrest } from './ui';

interface Grupo { pos: Pos; motivo: string; itens: ReactNode[] }
/** Uma linha por posição, com até três cartões. Começa com três posições para não alongar a tela. */
function Lista({ nome, titulo, sub, grupos, vazio }: { nome: string; titulo: string; sub: ReactNode; grupos: Grupo[]; vazio?: string }) {
  const [tudo, setTudo] = useState(false), ver = tudo ? grupos : grupos.slice(0, 3);
  return (
    <div className="panel px-3 py-3" data-alvos={nome}>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-3 text-[13px]"><b className="text-ink">{titulo}</b><span className="text-faint">{sub}</span></div>
      <ul>{ver.map(x => (
        <li key={x.pos} className="flex flex-wrap items-center gap-2 border-t border-line2 py-2">
          <span className="flex w-full shrink-0 items-center gap-1.5 text-[12px] text-blood sm:w-[132px]"><PosBadge pos={x.pos} /><span className="leading-tight">{x.motivo}</span></span>
          {x.itens.length ? x.itens : <span className="text-[12.5px] text-faint">Ninguém desta posição cabe no cap agora.</span>}
        </li>))}</ul>
      {!grupos.length && vazio && <p className="text-[12.5px] text-dim">{vazio}</p>}
      {grupos.length > 3 && <button className="btn btn-sm btn-ghost" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `Ver as ${grupos.length} posições`}</button>}
    </div>
  );
}
const Cartao = ({ nota, p, linha, children }: { nota: ReactNode; p: Player; linha: ReactNode; children: ReactNode }) => (
  <span className="flex min-w-[230px] flex-1 items-center gap-2 rounded-md border border-line2 bg-panel2 px-2 py-1 text-[12.5px]">
    {nota}<span className="min-w-0 flex-1"><PlayerLink p={p} className="block max-w-full truncate" /><span className="block text-[11.5px] leading-tight text-faint">{linha}</span></span>
    <span className="flex shrink-0 flex-col gap-1">{children}</span>
  </span>
);

/** Os melhores free agents para cada carência que cabem no seu cap. */
export function AlvosSugeridos({ g, sel, onOferta, simulados, onSimular }: { g: GameState; sel: Pos | 'ALL'; onOferta: (id: string) => void; simulados: ItemSim[]; onSimular: (p: Player) => void }) {
  const { livre, grupos } = useMemo(() => alvosFA(g), [g]), ver = grupos.filter(x => sel === 'ALL' || x.pos === sel);
  if (!ver.length) return null;
  return <Lista nome="fa" titulo="Alvos para as carências" sub={`cabem nos ${fmtM(Math.max(0, livre))} livres no cap`} grupos={ver.map(x => ({ pos: x.pos, motivo: x.faltam === 1 ? 'falta 1' : `faltam ${x.faltam}`, itens: x.alvos.map(a => { const na = simulados.some(i => i.id === a.p.id); return (
    <Cartao key={a.p.id} p={a.p} nota={<Ovr v={a.p.ovr} />} linha={`${a.p.idade} anos, pede ${fmtM(a.aav)} × ${a.anos}`}>
      <button className="btn btn-sm btn-ghost" onClick={() => onOferta(a.p.id)} aria-label={`Fazer proposta a ${a.p.nome}`}>Proposta</button>
      <button className={`btn btn-sm ${na ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={na} onClick={() => onSimular(a.p)} aria-label={`Simular ${a.p.nome} no cap`}>Simular</button>
    </Cartao>); }) }))} />;
}

/** Quem deve sobrar na sua próxima escolha, por carência. */
export function AlvosDraft({ g, sel, onDraftar, onBoard }: { g: GameState; sel: Pos | 'ALL'; /** só na sua vez */ onDraftar?: (id: string) => void; onBoard: (id: string) => void }) {
  const a = useMemo(() => alvosDraft(g), [g]); if (!a) return null;
  const ver = a.grupos.filter(x => sel === 'ALL' || x.pos === sel); if (!ver.length) return null;
  return <Lista nome="draft" titulo="Alvos para as carências" sub={onDraftar ? `é a sua vez: escolha ${a.escolha}` : `devem sobrar na sua escolha ${a.escolha} (${Math.ceil(a.escolha / 32)}ª rodada)`} grupos={ver.map(x => ({ pos: x.pos, motivo: x.motivo, itens: x.alvos.map(({ p, proj }) => (
    <Cartao key={p.id} p={p} nota={<GradeBadge grade={estimateAspect(p, 'pot').grade} />} linha={`${p.idade} anos, projeção ${proj}`}>
      {onDraftar && <button className="btn btn-sm btn-gold" onClick={() => onDraftar(p.id)} aria-label={`Draftar ${p.nome}`}>Draftar</button>}
      <button className={`btn btn-sm ${p.scout?.onBoard ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={!!p.scout?.onBoard} onClick={() => onBoard(p.id)} aria-label={`${p.nome} no seu board`}>Board</button>
    </Cartao>)) }))} />;
}

/** Quem os outros times topariam ceder, com a oferta mais barata que tende a ser aceita. */
export function AlvosTroca({ g, onPropor }: { g: GameState; onPropor: (x: { teamId: string; playerId: string; dar: TradeAsset[] }) => void }) {
  const { grupos, motivo } = useMemo(() => alvosTroca(g), [g]);
  return <Lista nome="troca" titulo="Alvos de troca para as carências" sub={grupos.length ? 'a oferta mais barata que o outro time tende a aceitar' : ''} vazio={motivo} grupos={grupos.map(x => ({ pos: x.pos, motivo: x.motivo, itens: x.alvos.map(a => { const t = g.teams.find(y => y.id === a.teamId)!; return (
    <Cartao key={a.p.id} p={a.p} nota={<><TeamCrest {...t} size={18} /><Ovr v={a.p.ovr} /></>} linha={<>{a.p.idade} anos, {fmtM(a.p.salario)}{a.vende && <span className="text-grass"> ({t.sigla} está vendendo)</span>}<br />por {a.preco}</>}>
      <button className="btn btn-sm btn-ghost" onClick={() => onPropor({ teamId: a.teamId, playerId: a.p.id, dar: a.dar })} aria-label={`Montar troca por ${a.p.nome}`}>Montar</button>
      <span className="text-center text-[11px] text-faint" title="Chance estimada de aceite">{a.chance}%</span>
    </Cartao>); }) }))} />;
}

/** Lista de contratações imaginárias: quanto sobra no cap se todas assinarem. */
export function SimuladorCap({ g, lista, onTirar, onLimpar, onOferta }: { g: GameState; lista: ItemSim[]; onTirar: (id: string) => void; onLimpar: () => void; onOferta: (i: ItemSim) => void }) {
  const c = useMemo(() => simularCap(g, lista), [g, lista]); if (!c.itens.length) return null;
  const linha = (l: string, v: number, forte?: boolean) => <div className={`flex justify-between gap-3 py-0.5 ${forte ? 'mt-1 border-t border-line2 pt-1.5 text-[14px]' : ''}`}><span className={forte ? 'font-semibold text-ink' : 'text-dim'}>{l}</span><b className={`tabular-nums ${forte ? c.sobra < 0 ? 'text-blood' : 'text-grass' : 'text-ink'}`}>{v < 0 ? '−' : ''}{fmtM(Math.abs(v))}</b></div>;
  return (
    <div className="panel px-3 py-3" data-sim-cap>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 text-[13px]"><b className="text-ink">Simulação do cap</b><span className="text-faint">nada é enviado até você propor</span><button className="btn btn-sm btn-ghost ml-auto" onClick={onLimpar}>Limpar</button></div>
      <div className="grid gap-4 md:grid-cols-[1fr_280px]">
        <ul className="min-w-0">{c.itens.map(i => (
          <li key={i.p.id} className="flex items-center gap-2 border-t border-line2 py-1.5 text-[12.5px]"><PosBadge pos={i.p.pos} /><Ovr v={i.p.ovr} />
            <span className="min-w-0 flex-1"><PlayerLink p={i.p} className="block max-w-full truncate" /><span className="block text-[11.5px] text-faint">{resumoOferta(i.offer)}, pesa {fmtM(i.hits[0])} neste ano</span></span>
            <button className="btn btn-sm btn-ghost" onClick={() => onOferta({ id: i.p.id, offer: i.offer })} aria-label={`Propor a ${i.p.nome}`}>Propor</button>
            <button className="btn btn-sm btn-ghost" onClick={() => onTirar(i.p.id)} aria-label={`Tirar ${i.p.nome} da simulação`}>✕</button></li>))}</ul>
        <div className="text-[12.5px]" aria-live="polite">
          {linha('Livre hoje', c.livre)}{c.propostas > 0 && linha('Propostas na mesa', -c.propostas)}{linha(`Esta lista (${c.itens.length})`, -c.lista)}{linha(c.sobra < 0 ? 'Estoura o cap em' : 'Sobra no cap', Math.abs(c.sobra), true)}
          <p className="mt-2 text-faint">Já comprometido em {g.settings.temporada + 1}: {fmtM(c.anoQueVem)}, e {fmtM(c.anoQueVemDepois)} com a lista.</p>
          <p className="mt-1 text-faint">Elenco ativo: {c.ativos}. {c.faltam.length ? `Ainda faltaria: ${c.faltam.map(f => `${f.n} ${f.pos}`).join(', ')}.` : 'Todas as posições ficam cobertas.'}</p>
        </div>
      </div>
    </div>
  );
}
