/** Mapa da temporada no cartão: cada jogada do ano, da saída mais recuada à mais avançada. */
import { useMemo, useState } from 'react';
import type { GameState, Player } from '../game/types';
import { jogadasDoAno } from '../game/mapaAno';
import type { JogadaMapa } from '../game/momentos';
import { COR, PAPEL } from './MapaLances';

const L = 640, X = (jd: number) => 24 + jd * (L - 48) / 100, certo = (j: JogadaMapa) => j.res === 'ok' || j.res === 'td';
const f1 = (v: number) => v.toFixed(1).replace('.', ',');

/** Dois jogadores lado a lado, sempre no mesmo papel. */
export function MapasLadoALado({ g, a, b }: { g: GameState; a: Player; b: Player }) {
  const [sel, setSel] = useState<JogadaMapa['papel'] | null>(null);
  const tem = (p: Player) => new Set(jogadasDoAno(g, p.id).map(j => j.papel)), ta = useMemo(() => tem(a), [g, a.id]), tb = useMemo(() => tem(b), [g, b.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const papeis = (Object.keys(PAPEL) as JogadaMapa['papel'][]).filter(k => ta.has(k) || tb.has(k));
  if (!papeis.length) return null;
  const padrao = a.pos === 'QB' ? 'passe' : a.pos === 'RB' ? 'corrida' : 'recepcao', papel = sel ?? (papeis.includes(padrao) ? padrao : papeis[0]);
  return (
    <section className="mt-4 border-t border-line2 pt-3" data-mapas>
      <div className="mb-2 flex flex-wrap items-center gap-2"><b className="mr-1 text-[13.5px] text-ink">Mapa de {g.mapaAno!.ano}</b>
        {papeis.length > 1 && papeis.map(k => <button key={k} className={`btn btn-sm ${k === papel ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={k === papel} onClick={() => setSel(k)}>{PAPEL[k]}</button>)}</div>
      <div className="grid gap-4 sm:grid-cols-2">{[a, b].map(p => <div key={p.id}><div className="mb-1 text-[13px] font-semibold text-dim">{p.nome}</div>
        {(p === a ? ta : tb).has(papel) ? <MapaTemporada g={g} p={p} papel={papel} /> : <p className="text-[12.5px] text-faint">Sem {PAPEL[papel].toLowerCase()} nesta temporada.</p>}</div>)}</div>
    </section>
  );
}

export function MapaTemporada({ g, p, papel: fixo }: { g: GameState; p: Player; /** papel escolhido por quem compara */ papel?: JogadaMapa['papel'] }) {
  const todas = useMemo(() => jogadasDoAno(g, p.id), [g, p.id]);
  const [sel, setSel] = useState<JogadaMapa['papel'] | null>(null);
  const papeis = (Object.keys(PAPEL) as JogadaMapa['papel'][]).filter(k => todas.some(j => j.papel === k));
  if (!papeis.length) return null;
  const n = (k: JogadaMapa['papel']) => todas.filter(j => j.papel === k).length;
  const papel = fixo ?? (sel && papeis.includes(sel) ? sel : [...papeis].sort((a, b) => n(b) - n(a))[0]), js = todas.filter(j => j.papel === papel).sort((a, b) => a.de - b.de || a.ate - b.ate);
  const jd = js.reduce((a, j) => a + j.jd, 0), passo = Math.min(9, 330 / js.length), H = Math.max(110, 26 + js.length * passo), t = g.teams.find(x => x.id === p.teamId);
  const conta = (f: (j: JogadaMapa) => boolean) => { const l = js.filter(f), y = l.reduce((a, j) => a + j.jd, 0); return !l.length ? 'nenhuma' : papel === 'passe' ? `${Math.round(l.filter(certo).length / l.length * 100)}% certos, ${f1(y / l.length)} jd` : `${l.length}, média ${f1(y / l.length)} jd`; };
  const longas = js.filter(j => j.jd >= 20).length, tds = js.filter(j => j.res === 'td').length;
  const resumo = `${js.length} ${papel === 'passe' ? 'passes' : papel === 'corrida' ? 'corridas' : 'recepções'}, ${jd.toLocaleString('pt-BR')} jardas, ${tds} TD`;
  return (
    <div data-mapa-ano>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {!fixo && papeis.length > 1 && papeis.map(k => <button key={k} className={`btn btn-sm ${k === papel ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={k === papel} onClick={() => setSel(k)}>{PAPEL[k]}</button>)}
        <b className="text-[13px] text-ink">{resumo}</b>
      </div>
      <svg viewBox={`0 0 ${L} ${H}`} className="block w-full rounded" role="img" aria-label={`${PAPEL[papel]} de ${p.nome} em ${g.mapaAno!.ano}: ${resumo}`}>
        <rect width={L} height={H} fill="#235c36" /><rect width={X(0)} height={H} fill={t?.cor ?? '#444'} /><rect x={X(100)} width={L - X(100)} height={H} fill="#2b3440" />
        {[10, 20, 30, 40, 50, 60, 70, 80, 90].map(j => <g key={j}><line x1={X(j)} x2={X(j)} y1="18" y2={H} stroke="#fff" strokeOpacity=".22" /><text x={X(j)} y="13" textAnchor="middle" fontSize="13" fill="#fff" fillOpacity=".85">{j > 50 ? 100 - j : j}</text></g>)}
        {js.map((j, i) => { const y = 22 + (i + 0.5) * passo, c = COR[j.res], e = Math.max(1, Math.min(3, passo * 0.75));
          return certo(j) ? <line key={i} x1={X(j.de)} x2={X(j.ate) + (j.jd ? 0 : 1)} y1={y} y2={y} stroke={c} strokeOpacity={j.res === 'td' ? 1 : 0.75} strokeWidth={j.res === 'td' ? e + 0.6 : e} />
            : <circle key={i} cx={X(j.de)} cy={y} r={j.res === 'int' ? e + 1 : Math.max(1, e * 0.8)} fill={c} />; })}
      </svg>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-faint">
        <span>Cada linha é uma jogada, da saída à chegada. O ataque vai para a direita.</span>
        {(papel === 'passe' ? [['ok', 'Completo'], ['td', 'Touchdown'], ['inc', 'Incompleto'], ['int', 'Interceptação']] as const : [['ok', 'Ganho'], ['td', 'Touchdown']] as const).map(([k, r]) => <span key={k}><i className="mr-1 inline-block h-2 w-2 rounded-full border border-line align-middle" style={{ background: COR[k] }} />{r}</span>)}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-1.5 text-[12.5px]">
        {([['1ª descida', conta(j => j.d === 1)], ['2ª descida', conta(j => j.d === 2)], ['3ª e 4ª descidas', conta(j => j.d >= 3)], ['Últimas 20 jardas', conta(j => j.de >= 80)], ['Jogadas de 20+ jardas', String(longas)], ['Mais longa', `${Math.max(0, ...js.map(j => j.jd))} jd`]] as const).map(([k, v]) =>
          <div key={k} className="rounded-md border border-line2 bg-panel2 px-2.5 py-1.5"><dt className="text-[11.5px] text-faint">{k}</dt><dd className="font-semibold text-ink">{v}</dd></div>)}
      </dl>
      {g.mapaAno!.desde > 1 && <p className="mt-1.5 text-[11.5px] text-faint">O mapa começa na semana {g.mapaAno!.desde}: este save é de antes dele.</p>}
    </div>
  );
}
