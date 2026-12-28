/** Chave dos playoffs: AFC de um lado, NFC do outro e o Super Bowl no meio. No celular, uma conferência abaixo da outra. */
import { useMemo } from 'react';
import type { GameState } from '../game/types';
import { montarChave, type JogoChave, type LadoChave, type VagaChave } from '../game/chave';
import { teamById } from '../game/season';
import { Panel, TeamCrest } from './ui';

const RODADAS = ['Wild Card', 'Divisional', 'Final de conferência', 'Super Bowl'];
const meuJogo = (j: JogoChave, id: string) => !j.folga && j.times.some(t => t.teamId === id);

function Vaga({ g, v, jogado, grande }: { g: GameState; v: VagaChave; jogado: boolean; grande?: boolean }) {
  const t = v.teamId ? teamById(g, v.teamId) : null;
  if (!t) return <div className={`flex items-center gap-1.5 px-2 text-[12px] text-faint ${grande ? 'h-11' : 'h-8'}`}><span className="h-4 w-4 rounded-full border border-dashed border-line" />A definir</div>;
  return (
    <div className={`flex items-center ${grande ? 'h-11 gap-1.5 px-2 text-[17px]' : 'h-8 gap-1 px-1 text-[12.5px] sm:gap-1.5 sm:px-2 sm:text-[13px]'} ${t.id === g.userTeam ? 'bg-gold/15' : ''}`} title={`${t.cidade} ${t.nome}`} data-time={t.id}>
      <span className={`w-2.5 shrink-0 text-[11px] tabular-nums text-faint ${v.pontos !== undefined && !grande ? 'max-sm:hidden' : ''}`}>{v.seed}</span>
      <span className={`shrink-0 ${jogado && !v.venceu ? 'opacity-45' : ''}`}><TeamCrest {...t} size={grande ? 30 : 20} /></span>
      <b className={jogado && !v.venceu ? 'font-normal text-faint' : 'text-ink'}>{t.sigla}</b>
      {v.pontos !== undefined && <b className={`ml-auto tabular-nums ${v.venceu ? 'text-ink' : 'font-normal text-faint'}`}>{v.pontos}</b>}
    </div>
  );
}

function Cartao({ g, j, atual }: { g: GameState; j: JogoChave; atual?: boolean }) {
  return (
    <div className={`w-full overflow-hidden rounded-md border bg-panel2 ${meuJogo(j, g.userTeam) ? 'border-gold' : atual && !j.jogado ? 'border-line' : 'border-line2'}`} data-jogo={j.id}>
      <Vaga g={g} v={j.times[0]} jogado={j.jogado} />
      <div className="border-t border-line2">{j.folga ? <div className="flex h-8 items-center px-2 text-[12px] text-faint">Folga</div> : <Vaga g={g} v={j.times[1]} jogado={j.jogado} />}</div>
    </div>
  );
}

function Lado({ g, l, rodada }: { g: GameState; l: LadoChave; rodada: number }) {
  // a NFC é espelhada na tela larga; `sai` é o lado da linha que leva ao próximo jogo
  const nfc = l.conf === 'NFC', sai = nfc ? 'right-0 lg:right-auto lg:left-0' : 'right-0', entra = nfc ? 'left-0 lg:left-auto lg:right-0' : 'left-0';
  const colunas = [l.wc, l.div, l.final];
  return (
    <section className="min-w-0" aria-label={`Chave da ${l.conf}`} data-lado={l.conf}>
      <h3 className={`mb-1 font-disp text-[15px] font-bold text-ink ${nfc ? 'lg:text-right' : ''}`}>{l.conf}</h3>
      <div className={`flex ${nfc ? 'lg:flex-row-reverse' : ''}`}>
        {colunas.map((jogos, c) => (
          <div key={c} className="flex min-w-0 flex-1 flex-col">
            <div className={`truncate px-2 pb-1 text-center text-[11.5px] ${rodada === c + 1 ? 'font-bold text-ink' : 'text-faint'}`}>{c === 2 ? <>Final<span className="hidden sm:inline"> da {l.conf}</span></> : RODADAS[c]}</div>
            <div className="flex flex-1 flex-col">
              {jogos.map((j, i) => (
                <div key={j.id} className="relative flex flex-1 items-center px-2 py-1.5">
                  {c > 0 && <i className={`absolute top-1/2 h-px w-2 bg-line ${entra}`} />}
                  {(c < 2 || rodada >= 1) && <i className={`absolute top-1/2 h-px w-2 bg-line ${sai} ${c === 2 ? 'max-lg:hidden' : ''}`} />}
                  {c < 2 && <i className={`absolute w-px bg-line ${sai} ${i % 2 ? 'bottom-1/2 top-0' : 'bottom-0 top-1/2'}`} />}
                  <Cartao g={g} j={j} atual={rodada === c + 1} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Uma frase sobre o seu time na chave. */
function situacao(g: GameState, lados: LadoChave[], sb: JogoChave, campeao?: string): string {
  const eu = g.userTeam; if (campeao === eu) return 'Você é o campeão!';
  const rodadas = [lados.flatMap(l => l.wc), lados.flatMap(l => l.div), lados.flatMap(l => l.final), [sb]];
  for (let r = 3; r >= 0; r--) {
    const j = rodadas[r].find(x => meuJogo(x, eu)); if (!j) continue;
    const m = j.times.find(t => t.teamId === eu)!, o = j.times.find(t => t.teamId !== eu)!, adv = o.teamId ? teamById(g, o.teamId).sigla : '';
    if (j.jogado && !m.venceu) return `Você caiu para o ${adv} por ${o.pontos} a ${m.pontos} (${RODADAS[r]}).`;
    if (!adv) return r === 1 && m.seed === 1 ? 'Você folga no Wild Card e joga a Divisional em casa.' : `Você está na próxima fase: ${RODADAS[r]}.`;
    return `Seu próximo jogo: ${adv}, ${RODADAS[r]}.`;
  }
  return 'Seu time ficou fora dos playoffs.';
}

export function ChavePlayoffs({ g }: { g: GameState }) {
  const { lados, sb, campeao, rodada } = useMemo(() => montarChave(g), [g]);
  const t = campeao ? teamById(g, campeao) : null;
  return (
    <Panel title="Chave dos playoffs" right={<span className="text-[12.5px] text-dim" data-situacao>{situacao(g, lados, sb, campeao)}</span>}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(150px,190px)_minmax(0,1fr)] lg:gap-0" data-chave-playoffs>
        <Lado g={g} l={lados[0]} rodada={rodada} />
        <section className="order-first flex flex-col justify-center lg:order-none lg:px-0" aria-label="Super Bowl">
          <div className={`mb-1.5 text-center font-disp text-[16px] font-bold ${rodada >= 4 ? 'text-ink' : 'text-dim'}`}>Super Bowl</div>
          <div className={`overflow-hidden rounded-md border-2 bg-panel2 ${meuJogo(sb, g.userTeam) ? 'border-gold' : 'border-line'}`} data-jogo="sb">
            <Vaga g={g} v={sb.times[0]} jogado={sb.jogado} grande /><div className="border-t border-line2"><Vaga g={g} v={sb.times[1]} jogado={sb.jogado} grande /></div>
          </div>
          <div className="mt-1.5 min-h-5 text-center text-[13px]" data-campeao>{t && <>Campeão: <b className="text-ink">{t.cidade} {t.nome}</b></>}</div>
        </section>
        <Lado g={g} l={lados[1]} rodada={rodada} />
      </div>
      {rodada === 1 && <p className="mt-3 text-[12px] text-faint">Depois do Wild Card, o 1º de cada conferência recebe o pior classificado que avançar.</p>}
    </Panel>
  );
}
