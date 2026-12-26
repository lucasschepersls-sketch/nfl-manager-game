/** Os playoffs como estariam se a temporada regular acabasse agora. */
import { useMemo } from 'react';
import type { Conf, GameState } from '../game/types';
import { comPlacares, confrontoHoje, explicaChave, generatePlayoffBracket } from '../game/season';
import { Panel, TeamCrest } from './ui';

/** Uma frase: a sua vaga e o adversário da wild card. Com placares, vale o momento da rodada. */
export function ConfrontoHoje({ g, placares, chave }: { g: GameState; placares?: { matchId: string; pc: number; pf: number }[]; chave?: string }) {
  const c = useMemo(() => confrontoHoje(placares ? comPlacares(g, placares) : g, g.userTeam), [g.matches, g.userTeam, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = c?.adv ? g.teams.find(x => x.id === c.adv)! : null;
  return <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-dim" data-confronto>{!c ? 'Se acabasse agora, você ficaria fora dos playoffs.' : !t ? <><b className="text-ink">1º da conferência:</b> folga na primeira rodada.</>
    : <><b className="text-ink">{c.seed}º da conferência:</b> {c.emCasa ? 'receberia' : 'visitaria'} <TeamCrest {...t} size={17} /><b className="text-ink">{t.sigla}</b> ({c.advSeed}º) na wild card.</>}</p>;
}

export function ChaveHoje({ g, conf }: { g: GameState; conf: Conf }) {
  const { bye, matchups } = useMemo(() => generatePlayoffBracket(g, conf), [g.matches, conf]); // eslint-disable-line react-hooks/exhaustive-deps
  const porque = useMemo(() => explicaChave(g, conf), [g.matches, conf]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!bye) return null;
  const lado = (id: string, seed: number, casa: boolean) => { const t = g.teams.find(x => x.id === id)!; return (
    <span className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[12.5px] ${id === g.userTeam ? 'bg-gold/10' : ''}`} data-time={id}><span className="w-5 text-faint">{seed}º</span><TeamCrest {...t} size={18} /><b className="text-ink">{t.nome}</b>{casa && <span className="ml-auto text-[11.5px] text-faint">em casa</span>}</span>); };
  return (
    <Panel title={`Playoffs da ${conf} se acabasse hoje`}>
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4" data-chave={conf}>
        <div className="overflow-hidden rounded-md border border-line2 bg-panel2">{lado(bye.teamId, 1, false)}<span className="block border-t border-line2 px-2.5 py-1.5 text-[12px] text-faint">Folga: pega o pior classificado que avançar</span></div>
        {matchups.map(m => <div key={m.casaId} className="overflow-hidden rounded-md border border-line2 bg-panel2">{lado(m.casaId, m.seedCasa, true)}<span className="block border-t border-line2">{lado(m.foraId, m.seedFora, false)}</span></div>)}
      </div>
      <details className="mt-3 text-[12.5px]" data-porque>
        <summary className="cursor-pointer text-dim">Por que esta ordem</summary>
        <ul className="mt-1.5">{porque.map(x => { const t = g.teams.find(y => y.id === x.teamId)!; return <li key={x.teamId} className={`flex items-center gap-2 border-t border-line2 py-1.5 ${x.teamId === g.userTeam ? 'bg-gold/10' : ''}`}><span className="w-5 shrink-0 text-faint">{x.seed}º</span><TeamCrest {...t} size={18} /><span className="min-w-0 flex-1 text-dim"><b className="text-ink">{t.sigla}</b> {x.texto}</span></li>; })}</ul>
      </details>
    </Panel>
  );
}
