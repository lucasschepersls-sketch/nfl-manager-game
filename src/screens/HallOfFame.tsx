import { useGame } from '../state/store';
import { Panel, PosBadge } from '../components/ui';
import { Insignias } from '../components/Patches';
import { pontosHof, VOTOS_HOF } from '../game/season';

export function HallOfFameScreen() {
  const { st } = useGame();
  const g = st.game!;
  const inducted = g.hallOfFame.filter(entry => entry.inducted);
  const candidates = g.hallOfFame.filter(entry => !entry.inducted).sort((a, b) => pontosHof(b.proBowls, b.championships, b.patches) - pontosHof(a.proBowls, a.championships, a.patches));

  return (
    <div className="space-y-5">
      <Panel title="Hall of Fame" right={<span className="font-mono text-[12px] text-goldhi">{inducted.length} imortalizados</span>}>
        <p className="text-[13px] leading-relaxed text-dim">
          A votação abre 5 anos depois da aposentadoria. O currículo soma Pro Bowl (1), título (2), All-Pro (2; 2º time 1), Jogador Ofensivo ou Defensivo do Ano (3) e MVP (5).
          Com 14 pontos o jogador entra na votação; com 9, precisa também de estatísticas de elite. Fãs, mídia e jogadores votam, e {VOTOS_HOF}% elege.
        </p>
      </Panel>
      <Panel title="Jogadores induzidos" pad={false}>
        {inducted.length === 0 ? <p className="px-4 py-7 text-[13px] text-faint">Nenhum jogador foi induzido ainda.</p> : (
          <table className="tbl"><thead><tr><th>POS</th><th>Jogador</th><th>Conquistas</th><th className="num">Currículo</th><th className="num">Votação</th><th>Honra</th></tr></thead><tbody>{inducted.map(entry => (
            <tr key={entry.playerId}>
              <td><PosBadge pos={entry.pos} /></td><td><b>{entry.nome}</b></td>
              <td><Insignias fonte={entry} size={34} vazio={`${entry.proBowls} Pro Bowls · ${entry.championships} títulos`} /></td>
              <td className="num">{pontosHof(entry.proBowls, entry.championships, entry.patches)}</td>
              <td className="num text-grass">{entry.totalVotes}%</td><td className="text-goldhi">Camisa aposentada</td>
            </tr>))}</tbody></table>
        )}
      </Panel>
      <Panel title="Na cédula" pad={false}>
        {candidates.length === 0 ? <p className="px-4 py-7 text-[13px] text-faint">Nenhum candidato aguardando elegibilidade.</p> : (
          <table className="tbl"><thead><tr><th>POS</th><th>Jogador</th><th>Conquistas</th><th className="num">Currículo</th><th className="num">Aposentado</th><th className="num">Última votação</th></tr></thead><tbody>{candidates.map(entry => (
            <tr key={entry.playerId}>
              <td><PosBadge pos={entry.pos} /></td><td><b>{entry.nome}</b></td>
              <td><Insignias fonte={entry} size={34} vazio={`${entry.proBowls} Pro Bowls · ${entry.championships} títulos`} /></td>
              <td className="num">{pontosHof(entry.proBowls, entry.championships, entry.patches)}</td>
              <td className="num">{entry.yearsRetired < 5 ? `${entry.yearsRetired}/5 anos` : `${entry.yearsRetired} anos`}</td>
              <td className="num">{entry.totalVotes ? `${entry.totalVotes}%` : '—'}</td>
            </tr>))}</tbody></table>
        )}
      </Panel>
    </div>
  );
}
