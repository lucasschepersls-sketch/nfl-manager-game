/* ============================================================
 * 🏆 Classificação Oficial — duas camadas.
 * CAMADA 1: campanha (Win %) sempre em primeiro lugar.
 * CAMADA 2: tiebreakers só entre campanhas idênticas, com o
 *           critério usado explicado embaixo de cada divisão.
 * ============================================================ */

import { useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { teamById, divisionTable, conferenceTable, fmtRecord } from '../game/season';
import { fmtWinPct, fmtGB } from '../game/tiebreakers';
import type { Conf } from '../game/types';
import { Dobra } from '../components/Dobra';
import { TeamCrest } from '../components/ui';
import { SemanaDecisiva } from '../components/SemanaDecisiva';
import { ChaveHoje } from '../components/ChaveHoje';
import { calculateForecasts } from '../game/forecasts';
import { fraseDesempate } from '../game/season';

const CONF_LABEL: Record<Conf, string> = { AFC: 'AFC', NFC: 'NFC' };
const DIV_NAMES = ['Leste', 'Norte', 'Sul', 'Oeste'];

function RecordCell({ v, e, d }: { v: number; e: number; d: number }) {
  return (
    <span className="font-disp text-[15px] font-bold text-ink">
      {v}-{d}{e > 0 ? <span className="text-faint">-{e}</span> : null}
      <span className="sr-only">{fmtRecord(v, d, e)}</span>
    </span>
  );
}

function DivisionCard({ conf, div, delay, po }: { conf: Conf; div: number; delay: number; po: Map<string, number> | null }) {
  const { st } = useGame();
  const g = st.game!;
  const rows = useMemo(() => divisionTable(g, conf, div), [g, conf, div]);

  return (
    <div className="reveal-panel border border-line bg-panel" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center gap-2.5 border-b border-line bg-panel2 px-3.5 py-2.5">
        <span className="font-disp text-[15px] font-extrabold text-goldhi">
          {CONF_LABEL[conf]} {DIV_NAMES[div]}
        </span>
      </div>

      <table className="w-full">
        <thead>
          <tr className="border-b border-line2 font-mono text-[11px] text-faint">
            <th className="px-2 py-1.5 text-left font-medium">#</th>
            <th className="px-1 py-1.5 text-left font-medium">Time</th>
            <th className="px-1 py-1.5 text-right font-medium">Campanha</th>
            <th className="px-1 py-1.5 text-right font-medium" title="Jogos atrás do líder">Atrás</th>
            <th className="hidden px-1 py-1.5 text-right font-medium sm:table-cell" >Na divisão</th>
            {po && <th className="py-1.5 pl-1 pr-3.5 text-right font-medium" title="Chance de ir aos playoffs, simulando o resto da temporada">Playoffs</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const t = teamById(g, r.teamId);
            const isMe = r.teamId === g.userTeam;
            return (
              <tr
                key={r.teamId}
                className={[
                  'reveal-row border-b border-line2/60 transition-colors last:border-0 hover:bg-white/[0.04]',
                  isMe ? 'bg-gold/[0.07]' : '',
                ].join(' ')}
                style={{ animationDelay: `${delay + i * 55}ms` }}
              >
                <td className="px-2 py-2 align-middle">
                  <span className={`font-disp text-[13px] font-bold ${i === 0 ? 'text-goldhi' : 'text-faint'}`}>{i + 1}</span>
                  {r.isChamp && <span className="ml-0.5 text-[11.5px]" title="Campeão da divisão">★</span>}
                </td>
                <td className="px-1 py-2">
                  <span className="flex items-center gap-2">
                    <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={24} />
                    <span className={`font-disp text-[14px] font-bold ${isMe ? 'text-goldhi' : 'text-ink'}`}>
                      {t.sigla}
                    </span>
                  </span>
                </td>
                <td className="px-1 py-2 text-right"><RecordCell v={r.v} e={r.e} d={r.d} /></td>
                <td className="px-1 py-2 text-right font-mono text-[12px] text-dim">{fmtGB(r.gamesBehind ?? 0)}</td>
                <td className="hidden px-1 py-2 text-right font-mono text-[12px] text-dim sm:table-cell">{r.divRec}</td>
                {po && <td className={`py-2 pl-1 pr-3.5 text-right font-mono text-[12px] ${(po.get(r.teamId) ?? 0) >= 50 ? 'text-grass' : 'text-dim'}`}>{po.get(r.teamId) ?? 0}%</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.some(r => r.desempate) && <ul className="border-t border-line2 px-3.5 py-2 text-[12px] text-dim" data-desempates>{rows.filter(r => r.desempate).map(r => <li key={r.teamId}><b className="text-ink">{teamById(g, r.teamId).sigla}</b> atrás de <b className="text-ink">{teamById(g, r.desempate!.acima).sigla}</b>: {fraseDesempate(r.desempate!)}</li>)}</ul>}
    </div>
  );
}

/* faixa de seeds da conferência (1–7), com a zona de corte */
function SeedStrip({ conf, delay }: { conf: Conf; delay: number }) {
  const { st } = useGame();
  const g = st.game!;
  const rows = useMemo(() => conferenceTable(g, conf).filter(r => r.seed != null), [g, conf]);

  return (
    <div className="reveal-panel border border-line bg-panel2 px-3 py-2.5" style={{ animationDelay: `${delay}ms` }}>
      <div className="mb-2 flex items-baseline gap-2">
        <span className="font-disp text-[13px] font-extrabold text-ink">Classificados da {CONF_LABEL[conf]}</span>
        <span className="font-mono text-[11px] text-faint">★ campeão de divisão</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {rows.map(r => {
          const t = teamById(g, r.teamId);
          const isChamp = r.isChamp;
          const isMe = r.teamId === g.userTeam;
          return (
            <div
              key={r.teamId}
              className={[
                'flex items-center gap-1.5 border px-2 py-1',
                isMe ? 'border-gold bg-gold/10' : isChamp ? 'border-gold/40 bg-gold/[0.05]' : 'border-line bg-panel',
              ].join(' ')}
              title={`${t.cidade} ${t.nome} — seed ${r.seed} · ${fmtWinPct(r.winPct ?? 0)}`}
            >
              <span className={`font-disp text-[12px] font-extrabold ${r.seed === 1 ? 'text-goldhi' : 'text-faint'}`}>{r.seed}</span>
              <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={18} />
              <span className="font-disp text-[12.5px] font-bold text-ink">{t.sigla}</span>
              {isChamp && <span className="text-[11.5px] text-goldhi" title="Campeão de divisão">★</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const CRITERIOS = ['Confronto direto', 'Jogos na divisão', 'Adversários em comum (mínimo de 4 jogos)', 'Jogos na conferência', 'Campanha dos times que venceu', 'Campanha dos times que enfrentou', 'Saldo de pontos', 'Sorteio'];

function Regras() {
  return (
    <Dobra id="regras-desempate" titulo="Como funciona o desempate" resumo="Só vale entre campanhas iguais">
      <div className="px-4 py-3 text-[12.5px] text-dim">
        <p>Entre times com a mesma campanha, vale o primeiro critério que separar os dois:</p>
        <ol className="mt-2 list-inside list-decimal space-y-1">{CRITERIOS.map(c => <li key={c}>{c}</li>)}</ol>
        <p className="mt-2">Campeões de divisão (1º ao 4º) ficam sempre à frente dos wild cards (5º ao 7º).</p>
      </div>
    </Dobra>
  );
}

export function StandingsScreen() {
  const { st } = useGame();
  const g = st.game!;
  const [conf, setConf] = useState<Conf>(() => g.settings.fase === 'REG' && g.settings.semana === 18 ? teamById(g, g.userTeam).conf : 'AFC');

  const po = useMemo(() => g.settings.fase === 'REG' && g.settings.semana > 1 ? new Map([...calculateForecasts(g, 500).byTeam].map(([id, f]) => [id, f.playoffs])) : null, [g.matches, g.settings.semana]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      {/* cabeçalho */}
      <header className="relative overflow-hidden border border-line bg-panel">
        <div className="relative flex flex-wrap items-center gap-4 px-5 py-4">
          <div>
            <h1 className="font-disp text-[28px] font-extrabold leading-none">
              Classificação
            </h1>
            <p className="mt-1 font-mono text-[11px] text-faint">
              Temporada {g.settings.temporada} · Semana {g.settings.semana}
            </p>
          </div>
          <div className="ml-auto flex flex-wrap gap-1.5">
            {(['AFC', 'NFC'] as Conf[]).map(c => (
              <button
                key={c}
                onClick={() => setConf(c)}
                className={`btn btn-sm ${conf === c ? 'btn-gold' : 'btn-ghost'}`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </header>

      {g.settings.fase === 'REG' && g.settings.semana === 18 && <SemanaDecisiva g={g} conf={conf} />}
      {g.settings.fase === 'REG' && g.settings.semana > 1 ? <ChaveHoje g={g} conf={conf} /> : <SeedStrip conf={conf} delay={40} />}

      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1, 2, 3].map(div => (
          <DivisionCard key={`${conf}-${div}`} conf={conf} div={div} delay={100 + div * 70} po={po} />
        ))}
      </div>

      <Regras />
    </div>
  );
}

export default StandingsScreen;
