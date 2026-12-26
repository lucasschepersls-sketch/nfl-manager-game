/** Mapa de lances do pós-jogo: de onde saiu e onde terminou cada passe, corrida e recepção de um jogador. */
import { useMemo, useState } from 'react';
import type { LiveEvent, PlayerLine, Team } from '../game/types';
import { mapaDeLances, type JogadaMapa } from '../game/momentos';
import { TeamCrest } from './ui';

export const PAPEL = { passe: 'Passes', corrida: 'Corridas', recepcao: 'Recepções' } as const;
export const COR = { ok: '#ffffff', td: '#ffd400', inc: '#ff8d7a', int: '#ff4d3d', fumble: '#ff4d3d' } as const;
const NOME = { ok: 'Ganho', td: 'Touchdown', inc: 'Incompleto', int: 'Interceptação', fumble: 'Fumble' } as const;
const L = 640, X = (jd: number) => 24 + jd * (L - 48) / 100;

export function MapaDeLances({ live, linhas, casa, fora, meu, onVer }: { live: LiveEvent[]; linhas: PlayerLine[]; casa: Team; fora: Team; meu: string; onVer?: (ev: number, ln: number) => void }) {
  const mapa = useMemo(() => mapaDeLances(live), [live]);
  const lista = useMemo(() => linhas.filter(l => mapa.has(l.id)).map(l => { const js = mapa.get(l.id)!; return { l, js, jd: js.reduce((a, j) => a + j.jd, 0) }; })
    .sort((a, b) => (b.l.teamId === meu ? 1 : 0) - (a.l.teamId === meu ? 1 : 0) || b.jd - a.jd), [linhas, mapa, meu]);
  const [sel, setSel] = useState<{ id: string; papel: JogadaMapa['papel'] } | null>(null);
  const [hov, setHov] = useState<number | null>(null);
  const quem = lista.find(x => x.l.id === sel?.id) ?? lista[0];
  if (!quem) return <p className="px-4 py-6 text-[13px] text-faint">Esta partida não guardou os lances.</p>;
  const papeis = (Object.keys(PAPEL) as JogadaMapa['papel'][]).filter(p => quem.js.some(j => j.papel === p));
  const maior = [...papeis].sort((a, b) => quem.js.filter(j => j.papel === b).length - quem.js.filter(j => j.papel === a).length)[0];
  const papel = sel && papeis.includes(sel.papel) ? sel.papel : maior, js = quem.js.filter(j => j.papel === papel), t = quem.l.teamId === casa.id ? casa : fora;
  const certos = js.filter(j => j.res === 'ok' || j.res === 'td'), jd = js.reduce((a, j) => a + j.jd, 0), H = Math.max(120, 26 + js.length * 11);
  const resumo = papel === 'passe' ? `${certos.length} de ${js.length} passes, ${jd} jardas` : papel === 'corrida' ? `${js.length} corridas, ${jd} jardas, média ${(jd / js.length).toFixed(1)}` : `${js.length} recepções, ${jd} jardas, média ${(jd / js.length).toFixed(1)}`;
  const grupos: [string, (j: JogadaMapa) => boolean][] = [['1ª descida', j => j.d === 1], ['2ª descida', j => j.d === 2], ['3ª e 4ª descidas', j => j.d >= 3], ['Últimas 20 jardas', j => j.de >= 80]];
  const rel = (j: JogadaMapa) => `${j.quarto >= 5 ? 'OT' : `${j.quarto}ºQ`}, ${j.d}ª e ${j.tg}: ${NOME[j.res]}${j.res === 'ok' || j.res === 'td' ? `, ${j.jd} jd` : ''}`;
  return (
    <div className="p-4" data-mapa>
      <div className="flex flex-wrap items-center gap-2">
        <select className="btn btn-sm bg-panel" aria-label="Jogador do mapa" value={quem.l.id} onChange={e => { setSel({ id: e.target.value, papel }); setHov(null); }}>
          {[casa, fora].sort((a, b) => (b.id === meu ? 1 : 0) - (a.id === meu ? 1 : 0)).map(tm => <optgroup key={tm.id} label={`${tm.cidade} ${tm.nome}`}>
            {lista.filter(x => x.l.teamId === tm.id).map(x => <option key={x.l.id} value={x.l.id}>{x.l.nome} ({x.l.pos}), {x.jd} jd</option>)}</optgroup>)}
        </select>
        {papeis.length > 1 && papeis.map(p => <button key={p} className={`btn btn-sm ${p === papel ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={p === papel} onClick={() => { setSel({ id: quem.l.id, papel: p }); setHov(null); }}>{PAPEL[p]}</button>)}
        <span className="flex items-center gap-1.5 text-[13px] text-dim"><TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={18} /><b className="text-ink" data-mapa-resumo>{resumo}</b></span>
      </div>
      <div className="mt-3 overflow-x-auto">
        <svg viewBox={`0 0 ${L} ${H}`} className="block w-full min-w-[460px] rounded" role="img" aria-label={`${PAPEL[papel]} de ${quem.l.nome}: ${resumo}`} onPointerLeave={() => setHov(null)}>
          <rect width={L} height={H} fill="#235c36" /><rect x={X(100)} width={L - X(100)} height={H} fill={(t === casa ? fora : casa).cor} /><rect width={X(0)} height={H} fill={t.cor} />
          {[10, 20, 30, 40, 50, 60, 70, 80, 90].map(j => <g key={j}><line x1={X(j)} x2={X(j)} y1="16" y2={H} stroke="#fff" strokeOpacity=".22" /><text x={X(j)} y="12" textAnchor="middle" fontSize="10" fill="#fff" fillOpacity=".8">{j > 50 ? 100 - j : j}</text></g>)}
          {js.map((j, i) => { const y = 24 + i * 11, c = COR[j.res], a = X(j.de), b = X(j.ate);
            return <g key={i} opacity={hov == null || hov === i ? 1 : 0.35} onPointerEnter={() => setHov(i)} onClick={() => j.ev != null && onVer?.(j.ev, j.ln ?? 0)} style={{ cursor: onVer ? 'pointer' : undefined }}>
              <rect x="0" y={y - 5.5} width={L} height="11" fill="transparent" />
              {j.res === 'inc' || j.res === 'int' ? <path d={`M${a - 3} ${y - 3}l6 6m0 -6l-6 6`} stroke={c} strokeWidth={j.res === 'int' ? 3 : 1.6} />
                : <><line x1={a} x2={b} y1={y} y2={y} stroke={c} strokeWidth="3" strokeLinecap="round" strokeDasharray={j.jd < 0 ? '2 5' : undefined} /><circle cx={b} cy={y} r={j.res === 'td' ? 4.5 : 3} fill={c} /></>}
            </g>; })}
        </svg>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-faint">
        <span className="min-h-[18px] text-ink">{hov != null && js[hov] ? rel(js[hov]) : `O ataque vai para a direita, um lance por linha, na ordem do jogo.${onVer ? ' Toque em um para rever.' : ''}`}</span>
        <span className="ml-auto flex flex-wrap gap-3">{(papel === 'passe' ? ['ok', 'td', 'inc', 'int'] as const : ['ok', 'td'] as const).map(k => <span key={k}><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full border border-line align-middle" style={{ background: COR[k] }} />{papel === 'passe' && k === 'ok' ? 'Completo' : NOME[k]}</span>)}</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {grupos.map(([n, f]) => { const l = js.filter(f), y = l.reduce((a, j) => a + j.jd, 0), c = l.filter(j => j.res === 'ok' || j.res === 'td').length;
          return <div key={n} className="rounded-md border border-line2 bg-panel2 px-2.5 py-1.5"><div className="text-[11.5px] text-faint">{n}</div>
            <div className="text-[13px] font-semibold text-ink">{l.length ? papel === 'passe' ? `${c}/${l.length}, ${y} jd` : `${l.length}, média ${(y / l.length).toFixed(1)} jd` : 'nenhum'}</div></div>; })}
      </div>
    </div>
  );
}
