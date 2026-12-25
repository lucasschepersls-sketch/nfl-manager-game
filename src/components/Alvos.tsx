/** Alvos para as carências (free agency, draft e trocas) e a simulação do cap. */
import { useMemo, useState, type ReactNode } from 'react';
import type { GameState, Player, Pos, TradeAsset } from '../game/types';
import { alvosFA } from '../game/offseason';
import { alvosDraft, alvosTroca, interessados, resumoOferta, simularCap, type ItemSim, type Moeda } from '../game/alvos';
import { disputaAtual } from '../game/disputa';
import { gmDe, PERFIL_GM } from '../game/donos';
import { entrevistasAtivas } from '../game/gms';
import { ofertasBlocoAtivas } from '../game/bloco';
import { alvosTriplos, type Tripla } from '../game/tripla';
import { rivalDeDivisao, contraAtual, escolhasFechadas, nomeAsset, nomePedido } from '../game/trades';
import { estimateAspect } from '../game/scouting';
import { fmtM, playersOf } from '../game/season';
import { PlayerLink } from './PlayerCard';
import { GradeBadge, Ovr, PosBadge, TeamCrest } from './ui';

interface Grupo { pos: Pos; motivo: string; itens: ReactNode[] }
/** Uma linha por posição, com até três cartões. Começa com três posições para não alongar a tela. */
function Lista({ nome, titulo, sub, grupos, vazio, curta }: { /** começa com dois nomes por posição */ curta?: boolean; nome: string; titulo: string; sub: ReactNode; grupos: Grupo[]; vazio?: string }) {
  const [tudo, setTudo] = useState(false), ver = tudo ? grupos : grupos.slice(0, 3);
  return (
    <div className="panel px-3 py-3" data-alvos={nome}>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-3 text-[13px]"><b className="text-ink">{titulo}</b><span className="text-faint">{sub}</span></div>
      <ul>{ver.map(x => (
        <li key={x.pos} className="flex flex-wrap items-center gap-2 border-t border-line2 py-2">
          <span className="flex w-full shrink-0 items-center gap-1.5 text-[12px] text-blood sm:w-[132px]"><PosBadge pos={x.pos} /><span className="leading-tight">{x.motivo}</span></span>
          {x.itens.length ? (curta && !tudo ? x.itens.slice(0, 2) : x.itens) : <span className="text-[12.5px] text-faint">Ninguém desta posição cabe no cap agora.</span>}
        </li>))}</ul>
      {!grupos.length && vazio && <p className="text-[12.5px] text-dim">{vazio}</p>}
      {(grupos.length > 3 || (curta && grupos.some(x => x.itens.length > 2))) && <button className="btn btn-sm btn-ghost" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : curta ? 'Ver mais alvos' : `Ver as ${grupos.length} posições`}</button>}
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
export function AlvosSugeridos({ g, sel, onOferta, simulados, onSimular }: { g: GameState; sel: Pos | 'ALL'; onOferta: (id: string) => void; simulados: ItemSim[]; /** só na offseason */ onSimular?: (p: Player) => void }) {
  const { livre, grupos } = useMemo(() => alvosFA(g), [g]), ver = grupos.filter(x => sel === 'ALL' || x.pos === sel);
  if (!ver.length) return null;
  return <Lista curta nome="fa" titulo="Alvos para as carências" sub={`cabem nos ${fmtM(Math.max(0, livre))} livres no cap`} grupos={ver.map(x => ({ pos: x.pos, motivo: x.faltam === 1 ? 'falta 1' : `faltam ${x.faltam}`, itens: x.alvos.map(a => { const na = simulados.some(i => i.id === a.p.id); return (
    <Cartao key={a.p.id} p={a.p} nota={<Ovr v={a.p.ovr} />} linha={`${a.p.idade} anos, pede ${fmtM(a.aav)} × ${a.anos}`}>
      <button className="btn btn-sm btn-ghost" onClick={() => onOferta(a.p.id)} aria-label={`Fazer proposta a ${a.p.nome}`}>Proposta</button>
      {onSimular && <button className={`btn btn-sm ${na ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={na} onClick={() => onSimular(a.p)} aria-label={`Simular ${a.p.nome} no cap`}>Simular</button>}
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

type Montada = { teamId: string; dar: TradeAsset[]; receber: TradeAsset[] };
/** Quem os outros times topariam ceder, com a oferta mais barata que tende a ser aceita. */
export function AlvosTroca({ g, onPropor, onTripla }: { g: GameState; onPropor: (x: Montada) => void; onTripla: (t: Tripla) => void }) {
  const prazo = escolhasFechadas(g), [sel, setSel] = useState<Moeda | 'tres' | null>(null), modo = sel === 'escolhas' && prazo ? 'jogadores' : sel ?? (prazo ? 'jogadores' : 'escolhas'), moeda: Moeda = modo === 'tres' ? 'jogadores' : modo;
  const { grupos, motivo } = useMemo(() => modo === 'tres' ? { grupos: [], motivo: '' } : alvosTroca(g, moeda), [g, modo, moeda]), tres = useMemo(() => modo === 'tres' ? alvosTriplos(g) : null, [g, modo]);
  const sub = <span className="inline-flex flex-wrap items-center gap-1.5">{(['escolhas', 'jogadores', 'tres'] as const).filter(m => !prazo || m !== 'escolhas').map(m => <button key={m} className={`btn btn-sm ${m === modo ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={m === modo} onClick={() => setSel(m)}>{m === 'escolhas' ? 'Por escolhas' : m === 'jogadores' ? 'Por meus reservas' : 'Com três times'}</button>)}</span>;
  if (tres) return <Lista curta nome="troca" titulo="Alvos de troca para as carências" vazio={tres.motivo} sub={sub} grupos={tres.grupos.map(x => ({ pos: x.pos, motivo: x.motivo, itens: x.alvos.map(a => { const de = g.teams.find(y => y.id === a.dono)!, ter = g.teams.find(y => y.id === a.terceiro)!; return (
    <Cartao key={a.p.id} p={a.p} nota={<><TeamCrest {...de} size={18} /><Ovr v={a.p.ovr} /></>} linha={<>{a.p.idade} anos, {fmtM(a.p.salario)}<br />você manda {a.m.nome} ({a.m.pos}, {a.m.ovr}) a {ter.sigla}<br />{ter.sigla} manda {a.paga.map(y => nomeAsset(g, y)).join(' e ')} a {de.sigla}</>}>
      <button className="btn btn-sm btn-gold" onClick={() => onTripla({ meu: a.meu, terceiro: a.terceiro, paga: a.paga, dono: a.dono, alvo: a.alvo })} aria-label={`Propor troca de três times por ${a.p.nome}`}>Propor</button>
      <span className="text-center text-[11px] text-faint" title="Chance de os dois times aceitarem">{a.chance}%</span>
    </Cartao>); }) }))} />;
  return <Lista curta nome="troca" titulo="Alvos de troca para as carências" vazio={motivo}
    sub={sub}
    grupos={grupos.map(x => ({ pos: x.pos, motivo: x.motivo, itens: x.alvos.map(a => { const t = g.teams.find(y => y.id === a.teamId)!; return (
    <Cartao key={a.p.id} p={a.p} nota={<><TeamCrest {...t} size={18} /><Ovr v={a.p.ovr} /></>} linha={<>{a.p.idade} anos, {fmtM(a.p.salario)}{a.vende && <span className="text-grass"> ({t.sigla} está vendendo)</span>}{rivalDeDivisao(g, t.id) && <span className="text-blood"> (rival: cobra mais)</span>}<br />por {a.preco}</>}>
      <button className="btn btn-sm btn-ghost" onClick={() => onPropor({ teamId: a.teamId, dar: a.dar, receber: [{ kind: 'player', playerId: a.p.id }] })} aria-label={`Montar troca por ${a.p.nome}`}>Montar</button>
      <span className="text-center text-[11px] text-faint" title="Chance estimada de aceite">{a.chance}%</span>
    </Cartao>); }) }))} />;
}

/** Oferecer alguém do seu elenco à liga e ver quem paga. */
export function OferecerJogador({ g, onPropor, onBloco }: { g: GameState; onPropor: (x: Montada) => void; onBloco: (playerId: string) => void }) {
  const [id, setId] = useState(''), meus = useMemo(() => playersOf(g, g.userTeam).filter(p => p.status !== 'PS' && p.status !== 'IR').sort((a, b) => a.pos.localeCompare(b.pos) || b.ovr - a.ovr), [g]);
  const p = meus.find(x => x.id === id), r = useMemo(() => p ? interessados(g, p.id) : null, [g, p]);
  return (
    <div className="panel px-3 py-3" data-oferecer>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]"><b className="text-ink">Oferecer jogador</b>
        <select className="sel min-w-0 max-w-full" aria-label="Jogador a oferecer" value={p?.id ?? ''} onChange={e => setId(e.target.value)}><option value="">Escolha alguém do seu elenco</option>{meus.map(x => <option key={x.id} value={x.id}>{x.pos} {x.nome}, {x.ovr}</option>)}</select>
        {p && <span className="text-faint">{p.idade} anos, {fmtM(p.salario)}, {p.contrato <= 1 ? 'último ano de contrato' : `${p.contrato} anos de contrato`}</span>}
        {p && !p.tag && g.settings.fase !== 'PO' && <button className="btn btn-sm btn-ghost" title="Os interessados mandam ofertas a cada semana" onClick={() => onBloco(p.id)}>{g.blocoTrocas?.includes(p.id) ? 'Tirar do bloco' : 'Anunciar no bloco'}</button>}</div>
      {r && (r.lista.length ? <ul className="mt-2">{r.lista.map(x => { const t = g.teams.find(y => y.id === x.teamId)!; return (
        <li key={x.teamId} className="flex items-center gap-2 border-t border-line2 py-1.5 text-[12.5px]"><TeamCrest {...t} size={20} />
          <span className="min-w-0 flex-1"><b className="text-ink">{t.sigla}</b> <span className="text-dim">paga {x.paga}</span><span className="block text-[11.5px] text-faint">{x.motivo}</span></span>
          <span className="text-[11.5px] text-faint" title="Chance estimada de aceite">{x.chance}%</span>
          <button className="btn btn-sm btn-ghost" aria-label={`Montar troca com ${t.sigla}`} onClick={() => onPropor({ teamId: x.teamId, dar: [{ kind: 'player', playerId: p!.id }], receber: x.receber })}>Montar</button></li>); })}</ul>
        : <p className="mt-2 text-[12.5px] text-dim">{r.motivo}</p>)}
    </div>
  );
}

/** Quem você anunciou e as ofertas que chegaram. */
export function BlocoTrocas({ g, onPropor, onTirar, onResponder }: { g: GameState; onPropor: (x: Montada) => void; onTirar: (playerId: string) => void; onResponder: (id: string, aceitar: boolean) => void }) {
  const lista = (g.blocoTrocas ?? []).flatMap(id => g.players.find(p => p.id === id && p.teamId === g.userTeam) ?? []), ofertas = useMemo(() => ofertasBlocoAtivas(g), [g]);
  if (!lista.length) return null;
  return (
    <div className="panel px-3 py-3" data-bloco>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-3 text-[13px]"><b className="text-ink">Bloco de trocas</b><span className="text-faint">{ofertas.length ? `${ofertas.length} oferta${ofertas.length > 1 ? 's' : ''} na mesa` : 'as ofertas chegam ao avançar a semana'}</span></div>
      <ul>{lista.map(p => (
        <li key={p.id} className="border-t border-line2 py-2 text-[12.5px]">
          <div className="flex items-center gap-2"><PosBadge pos={p.pos} /><PlayerLink p={p} className="min-w-0 truncate" /><Ovr v={p.ovr} /><button className="btn btn-sm btn-ghost ml-auto" aria-label={`Tirar ${p.nome} do bloco`} onClick={() => onTirar(p.id)}>Tirar</button></div>
          {ofertas.filter(o => o.playerId === p.id).map(o => { const t = g.teams.find(x => x.id === o.teamId)!; return (
            <div key={o.id} className="mt-1.5 flex flex-wrap items-center gap-2 rounded-md bg-panel2 px-2 py-1.5" data-oferta-bloco><TeamCrest {...t} size={18} /><span className="min-w-[160px] flex-1"><b className="text-ink">{t.sigla}</b> <span className="text-dim">paga {o.receber.map(a => nomeAsset(g, a)).join(' e ')}{o.passos <= 1 && ' (última semana)'}</span></span>
              <button className="btn btn-sm btn-gold" onClick={() => onResponder(o.id, true)}>Aceitar</button><button className="btn btn-sm btn-ghost" onClick={() => onPropor({ teamId: o.teamId, dar: [{ kind: 'player', playerId: p.id }], receber: o.receber })}>Pedir mais</button><button className="btn btn-sm btn-ghost" onClick={() => onResponder(o.id, false)}>Recusar</button></div>); })}
        </li>))}</ul>
    </div>
  );
}

/** Outro time cobriu a sua oferta: cobrir de volta ou deixar o jogador ir. */
export function DisputaMercado({ g, onResponder }: { g: GameState; onResponder: (cobrir: boolean) => void }) {
  const d = disputaAtual(g); if (!d) return null;
  const t = g.teams.find(x => x.id === d.rival)!, p = g.players.find(x => x.id === d.alvo)!, nomes = (l: TradeAsset[]) => l.map(a => nomeAsset(g, a)).join(', ');
  return (
    <div className="panel border-l-2 border-l-blood px-4 py-3 text-[13px]" role="status" data-disputa>
      <div className="flex items-center gap-2"><TeamCrest {...t} size={22} /><b className="text-[15px] text-ink">{t.sigla} entrou na disputa por {p.nome}</b></div>
      <p className="mt-1 text-dim">{gmDe(g, t.id).nome} ofereceu uma {d.rodada}ª rodada. {gmDe(g, d.to).nome} ainda prefere fechar com você, se incluir <b className="text-ink">{nomePedido(g, d.pede)}</b>.</p>
      <p className="mt-1 text-dim">No total, você entrega {nomes([...d.give, ...d.pede])} e recebe {nomes(d.get)}.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2"><button className="btn btn-sm btn-gold" onClick={() => onResponder(true)}>Cobrir a oferta</button><button className="btn btn-sm btn-ghost" onClick={() => onResponder(false)}>Deixar para o {t.sigla}</button><span className="text-[11.5px] text-faint">sem resposta nesta semana, o {t.sigla} fecha</span></div>
    </div>
  );
}

/** Entrevistas dos GMs recém-chegados: o que procuram, quem vendem e o que você tem para oferecer. */
export function EntrevistasGM({ g, onMirar, onOferecer }: { g: GameState; onMirar: (teamId: string, playerId: string) => void; onOferecer: (teamId: string, playerId: string) => void }) {
  const l = useMemo(() => entrevistasAtivas(g), [g]), [tudo, setTudo] = useState(false); if (!l.length) return null;
  return (
    <div className="panel" data-entrevistas-gm>
      <div className="panel-hd"><h2>Entrevistas dos novos GMs</h2></div>
      <ul>{(tudo ? l : l.slice(0, 3)).map(x => { const t = g.teams.find(k => k.id === x.teamId)!; return (
        <li key={x.teamId} className="border-t border-line2 px-4 py-2.5 text-[13px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><TeamCrest {...t} size={20} /><b className="text-ink">{x.gm.nome}</b><span className="text-dim">{t.sigla}, {PERFIL_GM[x.gm.perfil][0]}</span></div>
          {x.procura.length > 0 && <p className="mt-1 text-dim">Procura {x.procura.map((pos, i) => <span key={pos}>{i > 0 && ' e '}<b className="text-ink">{pos}</b></span>)} e paga 10% a mais.{x.seus.length > 0 && ' Do seu elenco:'}</p>}
          {x.procura.length > 0 && x.seus.length > 0 && <div className="mt-1 flex flex-wrap gap-1.5">{x.seus.map(p => <button key={p.id} className="btn btn-sm btn-ghost" onClick={() => onOferecer(x.teamId, p.id)}>Oferecer {p.nome} ({p.pos}, {p.ovr})</button>)}</div>}
          {x.vende && <p className="mt-1.5 flex flex-wrap items-center gap-2 text-dim"><span>Aceita vender <PlayerLink p={x.vende} /> ({x.vende.pos}, {x.vende.ovr}) com 10% de desconto.</span><button className="btn btn-sm btn-ghost" onClick={() => onMirar(x.teamId, x.vende!.id)}>Montar troca</button></p>}
        </li>); })}</ul>
      {l.length > 3 && <div className="border-t border-line2 px-4 py-2"><button className="btn btn-sm btn-ghost" onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `Ver as ${l.length} entrevistas`}</button></div>}
    </div>
  );
}

/** O outro time recusou, mas disse o que falta. */
export function Contraproposta({ g, onResponder }: { g: GameState; onResponder: (aceitar: boolean) => void }) {
  const c = contraAtual(g); if (!c) return null;
  const t = g.teams.find(x => x.id === c.to)!, nomes = (l: TradeAsset[]) => l.map(a => nomeAsset(g, a)).join(', ');
  return (
    <div className="panel border-l-2 border-l-gold px-4 py-3 text-[13px]" role="status" data-contra>
      <div className="flex items-center gap-2"><TeamCrest {...t} size={22} /><b className="text-ink">{t.sigla} fecha se você incluir {nomePedido(g, c.pede)}</b></div>
      <p className="mt-1 text-dim">Você entrega {nomes([...c.give, ...c.pede])} e recebe {nomes(c.get)}.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2"><button className="btn btn-sm btn-gold" onClick={() => onResponder(true)}>Fechar assim</button><button className="btn btn-sm btn-ghost" onClick={() => onResponder(false)}>Recusar</button><span className="text-[11.5px] text-faint">vale só nesta semana</span></div>
    </div>
  );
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
