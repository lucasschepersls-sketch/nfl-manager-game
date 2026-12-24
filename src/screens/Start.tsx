import { useEffect, useMemo, useRef, useState } from 'react';
import { usePersistentState } from '../state/persist';
import { SeletorDificuldade } from '../components/Assistente';
import type { Dificuldade } from '../game/dificuldade';
import { useGame } from '../state/store';
import { SavesPanel } from '../components/SavesPanel';
import { newGame } from '../game/generate';
import { teamStrength, capUsed, playersOf } from '../game/season';
import { teamStage } from '../game/franchise';
import { TEAMS_DEF, DIV_NAMES, CONF_LABEL } from '../game/data';
import type { Conf } from '../game/types';
import { TeamCrest, Bar, ThemeToggle } from '../components/ui';

export default function StartScreen() {
  const { dispatch } = useGame();
  const [sel, setSel] = useState('kc');
  const [ready, setReady] = useState(false);
  const [dif, setDif] = usePersistentState<Dificuldade>('inicio.dificuldade', 'facil');
  const [comissao, setComissao] = usePersistentState('inicio.comissao', true);
  const painel = useRef<HTMLDivElement>(null);
  const escolher = (id: string) => {
    setSel(id);
    // no celular o painel do time fica embaixo da lista: leva até ele
    if (window.innerWidth < 1024) setTimeout(() => painel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
  };

  useEffect(() => { const t = setTimeout(() => setReady(true), 60); return () => clearTimeout(t); }, []);

  const preview = useMemo(() => {
    const def = TEAMS_DEF.find(d => d.sigla.toLowerCase() === sel) ?? TEAMS_DEF[0];
    const id = def.sigla.toLowerCase();
    try {
      const g = newGame(id, 20260001);
      const t = g.teams.find(x => x.id === id);
      if (!t) return null;
      const stg = teamStage(g, id);
      const lugar = g.teams.filter(x => teamStrength(g, x.id) > teamStrength(g, id)).length + 1;
      return {
        t, forca: teamStrength(g, id), cap: capUsed(g, id), capMax: g.settings.cap,
        elenco: playersOf(g, id).length,
        stage: stg.score, stageLabel: stg.label, lugar,
      };
    } catch { return null; }
  }, [sel]);

  const capPct = preview ? (preview.cap / preview.capMax) * 100 : 0;

  const renderConf = (conf: Conf) => {
    const teams = TEAMS_DEF.filter(d => d.conf === conf);
    return (
      <div key={conf} className="space-y-3">
        <div className="flex items-baseline gap-2.5 border-b-[1.5px] border-ink pb-1.5"><span className="font-hand text-[28px] leading-none">{conf}</span><span className="text-[12.5px] text-faint">{CONF_LABEL[conf]}</span></div>
        {[0, 1, 2, 3].map(div => (
          <div key={div}>
            <div className="mb-1.5 font-mono text-[11.5px] text-faint">Divisão {DIV_NAMES[div]}</div>
            <div className="grid grid-cols-4 gap-2">
              {teams.filter(d => d.div === div).map(d => {
                const id = d.sigla.toLowerCase();
                const on = sel === id;
                return (
                  <button key={id} onClick={() => escolher(id)}
                    className={`group flex flex-col items-center gap-1.5 border p-2 transition-all ${on ? 'border-gold bg-[rgba(36,87,214,0.1)]' : 'border-line2 hover:border-line hover:bg-raise'}`}>
                    <TeamCrest cor={d.cor} cor2={d.cor2} sigla={d.sigla} conf={d.conf} size={on ? 42 : 36} />
                    <span className={`font-disp text-[13px] font-bold ${on ? 'text-goldhi' : 'text-dim group-hover:text-ink'}`}>{d.sigla}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="min-h-screen px-6 py-10">
      <div className="mx-auto max-w-[1100px]">
        <div className="-mt-4 mb-2 flex justify-end"><ThemeToggle /></div>
        <div className={`mb-10 flex flex-wrap items-center justify-between gap-6 transition-all duration-700 ${ready ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'}`}>
          <div className="max-w-[560px]">
            <h1 className="font-hand text-[44px] leading-[0.95] text-ink sm:text-[72px]">
              The American Game Manager
            </h1>
            <p className="mt-4 max-w-[52ch] text-[15px] leading-relaxed text-dim">
              A franquia agora é sua. Monte o elenco, negocie cada contrato, acerte no draft
              e leve o time ao Super Bowl. Se der errado, sempre tem a próxima temporada.
            </p>
          </div>
          <PlayDiagram play={ready} />
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <div className="grid gap-6 md:grid-cols-2">
            {renderConf('AFC')}
            {renderConf('NFC')}
          </div>

          <div ref={painel} className="scroll-mt-4 lg:sticky lg:top-8 lg:self-start">
            {preview && (
              <div className="panel p-5">
                <div className="flex items-center gap-3">
                  <TeamCrest cor={preview.t.cor} cor2={preview.t.cor2} sigla={preview.t.sigla} conf={preview.t.conf} size={52} />
                  <div>
                    <div className="font-disp text-[22px] font-extrabold leading-tight">{preview.t.cidade}</div>
                    <div className="font-disp text-[15px] font-bold text-goldhi">{preview.t.nome}</div>
                    <div className="font-mono text-[11.5px] text-faint">{preview.t.estadioNome}</div>
                  </div>
                </div>

                <div className="mt-4 space-y-3 font-mono text-[12px]">
                  <div>
                    <div className="mb-1 flex justify-between text-dim"><span>Força do time</span><b className="text-ink">{preview.forca} · {preview.lugar}º da liga</b></div>
                    <Bar pct={preview.forca} color={preview.forca >= 78 ? 'var(--color-gold)' : 'var(--color-grass)'} />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-dim">
                      <span>Folha salarial</span>
                      <b className={capPct > 100 ? 'text-blood' : 'text-ink'}>${preview.cap.toFixed(0)}M / ${preview.capMax}M</b>
                    </div>
                    <Bar pct={capPct} color={capPct > 95 ? 'var(--color-blood)' : capPct > 82 ? 'var(--color-gold)' : 'var(--color-grass)'} />
                  </div>
                  <div className="flex justify-between text-dim" title={`${preview.stageLabel} (${preview.stage}/100)`}>
                    <span>Momento</span>
                    <b className={preview.stage >= 75 ? 'text-goldhi' : preview.stage >= 40 ? 'text-grass' : 'text-ice'}>
                      {preview.stageLabel} · {preview.stage}
                    </b>
                  </div>
                </div>

                <p className="mt-4 border-t border-line2 pt-3 text-[13px] leading-snug text-dim" data-nivel-time>
                  {preview.lugar <= 10 ? <><b className="text-grass">Bom para começar.</b> Elenco pronto para brigar pelos playoffs.</>
                    : preview.lugar <= 22 ? <><b className="text-ink">Time do meio.</b> Dá para chegar aos playoffs com alguns acertos.</>
                      : <><b className="text-blood">Desafio.</b> Elenco fraco: conte com uns 2 anos de reconstrução.</>}
                </p>
                <div className="mt-3">
                  <div className="mb-1.5 text-[13px] text-dim">Dificuldade</div>
                  <SeletorDificuldade valor={dif} mudar={setDif} />
                  <label className="mt-3 flex cursor-pointer items-start gap-2 text-[13px] leading-snug">
                    <input type="checkbox" className="mt-0.5" checked={comissao} onChange={e => setComissao(e.target.checked)} />
                    <span>A comissão cuida das tarefas da semana <span className="text-dim">(dá para mudar depois)</span></span>
                  </label>
                </div>

                <button className="btn btn-gold btn-pulse mt-4 w-full text-[16px]" onClick={() => dispatch({ type: 'NEW_GAME', teamId: sel, dificuldade: dif, assistente: comissao })}>
                  Assumir o comando »
                </button>
              </div>
            )}

            <SavesPanel />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Jogada desenhada no quadro: ataque em O, defesa em X, rotas em caneta azul e blitz em vermelho. */
function PlayDiagram({ play }: { play: boolean }) {
  const O = (x: number, y: number, k: string) => <circle key={k} cx={x} cy={y} r="8" fill="none" stroke="var(--color-ink)" strokeWidth="2.4" />;
  const X = (x: number, y: number, k: string) => (
    <path key={k} d={`M${x - 7} ${y - 7} L${x + 7} ${y + 7} M${x + 7} ${y - 7} L${x - 7} ${y + 7}`} stroke="var(--color-ink)" strokeWidth="2.4" strokeLinecap="round" />
  );
  const line = [130, 152, 174, 196, 218];
  return (
    <svg viewBox="0 0 360 200" className={`play-diagram w-full max-w-[300px] sm:max-w-[400px] ${play ? 'is-drawn' : ''}`} role="img"
      aria-label="Diagrama de jogada: quarterback lança para o recebedor em rota profunda">
      <defs>
        <marker id="arw" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M1 1 L8 5 L1 9" fill="none" stroke="var(--color-gold)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
        <marker id="arwr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M1 1 L8 5 L1 9" fill="none" stroke="var(--color-blood)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>
      {/* linha de scrimmage */}
      <path d="M14 128 C90 126 260 130 346 127" fill="none" stroke="var(--color-faint)" strokeWidth="1.6" strokeDasharray="2 6" strokeLinecap="round" />
      {line.map((x, i) => O(x, 142, `ol${i}`))}
      {O(174, 172, 'qb')}
      {O(40, 142, 'wr1')}
      {O(318, 142, 'wr2')}
      {O(248, 150, 'te')}
      {X(150, 108, 'd1')}{X(198, 108, 'd2')}{X(174, 82, 'lb')}{X(44, 96, 'cb1')}{X(312, 96, 'cb2')}{X(240, 60, 's')}
      {/* rotas */}
      <path className="route" d="M40 132 C42 92 44 64 58 34 C64 22 82 18 96 22" fill="none" stroke="var(--color-gold)" strokeWidth="2.6" strokeLinecap="round" markerEnd="url(#arw)" />
      <path className="route" d="M318 132 C316 104 312 86 300 74 C288 62 270 62 254 70" fill="none" stroke="var(--color-gold)" strokeWidth="2.6" strokeLinecap="round" markerEnd="url(#arw)" />
      <path className="route" d="M252 140 C266 122 286 116 304 118" fill="none" stroke="var(--color-gold)" strokeWidth="2.6" strokeLinecap="round" markerEnd="url(#arw)" />
      <path className="route route-blitz" d="M174 90 C176 112 178 136 180 158" fill="none" stroke="var(--color-blood)" strokeWidth="2.4" strokeDasharray="5 5" strokeLinecap="round" markerEnd="url(#arwr)" />
      {/* passe */}
      <path className="route route-pass" d="M168 166 C120 110 100 60 92 30" fill="none" stroke="var(--color-gold)" strokeWidth="1.6" strokeDasharray="1 6" strokeLinecap="round" />
    </svg>
  );
}
