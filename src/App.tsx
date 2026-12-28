import { qtd } from './game/texto';
import { Component, Suspense, lazy, useEffect, useState, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import { GameProvider, useGame } from './state/store';
import { teamById } from './game/season';
import { Icons, TeamCrest, ThemeToggle } from './components/ui';
import type { Screen } from './game/types';

/* ---------- ícones SVG desenhados (envelope e maleta) ---------- */
const InboxIcon = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 8 L12 13 L21 8" />
  </svg>
);
const JobsIcon = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="8" width="18" height="12" rx="2" />
    <path d="M8 8 V6 a2 2 0 0 1 2-2 h4 a2 2 0 0 1 2 2 v2" />
    <path d="M3 13 h18" />
  </svg>
);

import StartScreen from './screens/Start';
import { ClubHomeScreen } from './screens/Club';
import { isInformativa } from './game/messaging';
import { PlayerCard } from './components/PlayerCard';
import { ExcessoElenco } from './components/ExcessoElenco';
import { SearchPalette } from './components/Search';
import { Ajuda, abrirAjuda, Dica } from './components/Ajuda';
import { BotaoPendencias } from './components/Pendencias';
import { SimPainel } from './components/SimPainel';
import { AvancarOffseason, ModoJogoSelect, PlayControl, Shortcuts, UndoBar } from './components/Controls';
import { exportSave, writeSlot } from './state/saves';
import { enviarJa, marcarMudou, useNuvem } from './state/nuvem';
import { vestiario } from './game/holdout';
import { abrirDobra, Dobra } from './components/Dobra';
import { usePersistentState } from './state/persist';
import { currentTheme, followSystemTheme, setTeamPalette, teamDarkPalette } from './theme';

/* As demais telas carregam sob demanda: a abertura do jogo baixa só o necessário. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
/** O nome é conferido pelo TypeScript: apagar ou renomear uma tela em uso quebra o typecheck. */
const L = <M, K extends keyof M>(load: () => Promise<M>, name: K) => lazy(() => load().then(m => ({ default: m[name] as ComponentType<any> })));
const MatchScreen = L(() => import('./screens/Match'), 'default');
const StatsScreen = L(() => import('./screens/Stats'), 'default');
const ChartsScreen = L(() => import('./screens/Charts'), 'default');
const RosterScreen = L(() => import('./screens/Team'), 'RosterScreen');
const TacticsScreen = L(() => import('./screens/Team'), 'TacticsScreen');
const MedicalScreen = L(() => import('./screens/Team'), 'MedicalScreen');
const LeagueRostersScreen = L(() => import('./screens/Team'), 'LeagueRostersScreen');
const PlanningScreen = L(() => import('./screens/Team'), 'PlanningScreen');
const DepthChartScreen = L(() => import('./screens/DepthChart'), 'DepthChartScreen');
const ScheduleScreen = L(() => import('./screens/League'), 'ScheduleScreen');
const RivalriesScreen = L(() => import('./screens/League'), 'RivalriesScreen');
const TeamComparatorScreen = L(() => import('./screens/League'), 'TeamComparatorScreen');
const PowerRankingsScreen = L(() => import('./screens/League'), 'PowerRankingsScreen');
const StorylinesScreen = L(() => import('./screens/League'), 'StorylinesScreen');
const MarketScreen = L(() => import('./screens/Market'), 'MarketScreen');
const DraftScreen = L(() => import('./screens/Draft'), 'DraftScreen');
const OffseasonScreen = L(() => import('./screens/Offseason'), 'OffseasonScreen');
const OffseasonStrip = L(() => import('./screens/Offseason'), 'OffseasonStrip');
const ScoutingScreen = L(() => import('./screens/Scouting'), 'ScoutingScreen');
const NegotiationsScreen = L(() => import('./screens/Negotiations'), 'NegotiationsScreen');
const TradeMarketScreen = L(() => import('./screens/TradeMarket'), 'TradeMarketScreen');
const InboxScreen = L(() => import('./screens/Inbox'), 'InboxScreen');
const AvisosDoClube = L(() => import('./screens/Inbox'), 'AvisosDoClube');
const JobsScreen = L(() => import('./screens/Inbox'), 'JobsScreen');
const StandingsScreen = L(() => import('./screens/Standings'), 'StandingsScreen');
const WeekLeagueScreen = L(() => import('./screens/WeekLeague'), 'WeekLeagueScreen');
const ProBowlScreen = L(() => import('./screens/ProBowl'), 'ProBowlScreen');
const PremiosScreen = L(() => import('./screens/Premios'), 'PremiosScreen');
const HallOfFameScreen = L(() => import('./screens/HallOfFame'), 'HallOfFameScreen');
const RecordsScreen = L(() => import('./screens/Records'), 'RecordsScreen');
const AchievementsScreen = L(() => import('./screens/Achievements'), 'AchievementsScreen');
const MediaScreen = L(() => import('./screens/Media'), 'MediaScreen');
const RetrospectivaScreen = L(() => import('./screens/Retrospectiva'), 'RetrospectivaScreen');
const LinhaTempoScreen = L(() => import('./screens/LinhaTempo'), 'LinhaTempoScreen');
const DraftsCarreiraScreen = L(() => import('./screens/DraftsCarreira'), 'DraftsCarreiraScreen');
const TrocasCarreiraScreen = L(() => import('./screens/TrocasCarreira'), 'TrocasCarreiraScreen');
const StaffScreen = L(() => import('./screens/Staff'), 'StaffScreen');
const WeeklyScreen = L(() => import('./screens/Weekly'), 'WeeklyScreen');
const HistoryScreen = L(() => import('./screens/History'), 'default');
const ForecastsScreen = L(() => import('./screens/Forecasts'), 'default');

/* ---------- navegação ---------- */
const NAV: { s: Screen; label: string; glyph: ReactNode; grupo: string }[] = [
  { s: 'home', label: 'Visão Geral', glyph: Icons.home, grupo: 'Clube' },
  { s: 'inbox', label: 'Mensagens', glyph: InboxIcon, grupo: 'Clube' },
  { s: 'jobs', label: 'Carreira', glyph: JobsIcon, grupo: 'Clube' },
  { s: 'offseason', label: 'Offseason', glyph: Icons.offseason, grupo: 'Clube' },
  { s: 'elenco', label: 'Elenco', glyph: Icons.roster, grupo: 'Gestão' },
  { s: 'depth', label: 'Depth chart', glyph: Icons.tactics, grupo: 'Gestão' },
  { s: 'planejamento', label: 'Planejamento & Cap', glyph: Icons.money, grupo: 'Gestão' },
  { s: 'taticas', label: 'Táticas & Treino', glyph: Icons.tactics, grupo: 'Gestão' },
  { s: 'staff', label: 'Comissão técnica', glyph: Icons.roster, grupo: 'Gestão' },
  { s: 'dm', label: 'Depto. Médico', glyph: Icons.medical, grupo: 'Gestão' },
  { s: 'negociacoes', label: 'Contratos', glyph: Icons.contract, grupo: 'Gestão' },
  { s: 'mercado', label: 'Free Agents', glyph: Icons.contract, grupo: 'Gestão' },
  { s: 'trades', label: 'Trades', glyph: Icons.trade, grupo: 'Gestão' },
  { s: 'financas', label: 'Finanças', glyph: Icons.money, grupo: 'Gestão' },
  { s: 'jornal', label: 'Jornal da rodada', glyph: Icons.grid, grupo: 'Temporada' },
  { s: 'midia', label: 'Mídia', glyph: InboxIcon, grupo: 'Temporada' },
  { s: 'calendario', label: 'Calendário', glyph: Icons.calendar, grupo: 'Temporada' },
  { s: 'calendario-liga', label: 'Semana da Liga', glyph: Icons.grid, grupo: 'Temporada' },
  { s: 'classificacao', label: 'Classificação', glyph: Icons.standings, grupo: 'Temporada' },
  { s: 'previsoes', label: 'Previsões', glyph: Icons.standings, grupo: 'Temporada' },
  { s: 'power-rankings', label: 'Power Rankings', glyph: Icons.standings, grupo: 'Temporada' },
  { s: 'graficos', label: 'Gráficos', glyph: Icons.standings, grupo: 'Temporada' },
  { s: 'stats-teams', label: 'Rankings', glyph: Icons.standings, grupo: 'Temporada' },
  { s: 'probowl', label: 'Pro Bowl', glyph: Icons.trophy, grupo: 'Liga' },
  { s: 'premios', label: 'Premiação', glyph: Icons.trophy, grupo: 'Liga' },
  { s: 'draft', label: 'Draft', glyph: Icons.draft, grupo: 'Liga' },
  { s: 'scouting', label: 'Scouting', glyph: Icons.scout, grupo: 'Liga' },
  { s: 'rivalidades', label: 'Rivalidades', glyph: Icons.trophy, grupo: 'Liga' },
  { s: 'elencos-liga', label: 'Elencos da Liga', glyph: Icons.roster, grupo: 'Liga' },
  { s: 'comparador', label: 'Comparador H2H', glyph: Icons.standings, grupo: 'Liga' },
  { s: 'storylines', label: 'Narrativas da Temporada', glyph: Icons.grid, grupo: 'Liga' },
  { s: 'hall-of-fame', label: 'Hall of Fame', glyph: Icons.trophy, grupo: 'Histórico' },
  { s: 'recordes', label: 'Recordes', glyph: Icons.trophy, grupo: 'Histórico' },
  { s: 'retrospectiva', label: 'Retrospectiva', glyph: Icons.standings, grupo: 'Histórico' },
  { s: 'linha-tempo', label: 'Linha do tempo', glyph: Icons.calendar, grupo: 'Histórico' },
  { s: 'drafts-carreira', label: 'Seus drafts', glyph: Icons.standings, grupo: 'Histórico' },
  { s: 'trocas-carreira', label: 'Trocas da carreira', glyph: Icons.standings, grupo: 'Histórico' },
  { s: 'conquistas', label: 'Conquistas', glyph: Icons.trophy, grupo: 'Histórico' },
  { s: 'history', label: 'Histórico da Franquia', glyph: Icons.standings, grupo: 'Histórico' },
];

/* famílias: uma entrada no menu lateral, abas no topo da tela */
/** Telas que viraram seções recolhidas de outra: o endereço antigo continua valendo e abre a seção. */
const SECOES: Partial<Record<Screen, { s: Screen; titulo: string; resumo: string }[]>> = {
  'linha-tempo': [
    { s: 'retrospectiva', titulo: 'Retrospectiva', resumo: 'A temporada semana a semana' },
    { s: 'trocas-carreira', titulo: 'Trocas da carreira', resumo: 'Quem levou a melhor em cada uma' },
    { s: 'drafts-carreira', titulo: 'Seus drafts', resumo: 'O que virou cada escolha' },
    { s: 'conquistas', titulo: 'Conquistas', resumo: 'Marcos da carreira' },
  ],
  jornal: [
    { s: 'midia', titulo: 'Mídia', resumo: 'Coletivas, manchetes, repórteres e redes' },
    { s: 'storylines', titulo: 'Narrativas da temporada', resumo: 'As histórias que a liga acompanha' },
  ],
  calendario: [{ s: 'calendario-liga', titulo: 'Semana da liga', resumo: 'Todos os jogos da rodada' }],
  classificacao: [
    { s: 'previsoes', titulo: 'Previsões', resumo: 'Chances de playoffs e projeção final' },
    { s: 'power-rankings', titulo: 'Power rankings', resumo: 'A força dos 32 times hoje' },
  ],
  'stats-teams': [{ s: 'graficos', titulo: 'Gráficos', resumo: 'Times e jogadores comparados em gráfico' }],
  'elencos-liga': [
    { s: 'comparador', titulo: 'Comparar dois times', resumo: 'Setor por setor' },
    { s: 'rivalidades', titulo: 'Rivalidades', resumo: 'Histórico dos clássicos' },
  ],
  premios: [{ s: 'probowl', titulo: 'Pro Bowl', resumo: 'Votação e selecionados' }],
  history: [
    { s: 'recordes', titulo: 'Recordes', resumo: 'Da liga e da franquia' },
    { s: 'hall-of-fame', titulo: 'Hall of Fame', resumo: 'Os eternizados' },
  ],
};
const BASE_DE = Object.fromEntries(Object.entries(SECOES).flatMap(([b, l]) => l!.map(x => [x.s, b]))) as Partial<Record<Screen, Screen>>;

type Familia = { id: string; label: string; glyph: ReactNode; grupo: string; telas: Screen[]; extra?: Screen[]; soOff?: boolean };
const FAMILIAS: Familia[] = [
  { id: 'home', label: 'Visão Geral', glyph: Icons.home, grupo: 'Clube', telas: ['home'] },
  { id: 'inbox', label: 'Mensagens', glyph: InboxIcon, grupo: 'Clube', telas: ['inbox'] },
  { id: 'offseason', label: 'Offseason', glyph: Icons.offseason, grupo: 'Clube', telas: ['offseason'], soOff: true },
  { id: 'jobs', label: 'Carreira', glyph: JobsIcon, grupo: 'Clube', telas: ['jobs', 'linha-tempo'] },
  { id: 'elenco', label: 'Elenco', glyph: Icons.roster, grupo: 'Gestão', telas: ['elenco', 'depth', 'dm'] },
  { id: 'taticas', label: 'Táticas & Treino', glyph: Icons.tactics, grupo: 'Gestão', telas: ['taticas', 'staff'] },
  { id: 'contratos', label: 'Contratos', glyph: Icons.contract, grupo: 'Gestão', telas: ['negociacoes', 'mercado', 'trades', 'planejamento'], extra: ['mercado-trocas', 'financas'] },
  { id: 'jornal', label: 'Jornal', glyph: Icons.grid, grupo: 'Temporada', telas: ['jornal'] },
  { id: 'calendario', label: 'Calendário', glyph: Icons.calendar, grupo: 'Temporada', telas: ['calendario'] },
  { id: 'classificacao', label: 'Classificação', glyph: Icons.standings, grupo: 'Temporada', telas: ['classificacao', 'stats-teams'], extra: ['stats-off', 'stats-def', 'stats-st'] },
  { id: 'draft', label: 'Draft & Scouting', glyph: Icons.draft, grupo: 'Liga', telas: ['draft', 'scouting'] },
  { id: 'liga', label: 'Liga & história', glyph: Icons.trophy, grupo: 'Liga', telas: ['elencos-liga', 'premios', 'history'] },
];
const TAB_LABEL: Partial<Record<Screen, string>> = {
  elenco: 'Elenco', depth: 'Depth chart', dm: 'Depto. médico',
  negociacoes: 'Negociações', planejamento: 'Cap & finanças', financas: 'Finanças',
  jobs: 'Vagas', retrospectiva: 'Retrospectiva', 'trocas-carreira': 'Trocas da carreira', 'drafts-carreira': 'Seus drafts', 'linha-tempo': 'Sua história', jornal: 'Jornal', midia: 'Mídia', taticas: 'Táticas e treino', staff: 'Comissão', mercado: 'Free agents', trades: 'Trocas', 'mercado-trocas': 'Mercado de trocas', graficos: 'Gráficos',
  calendario: 'Meu calendário', 'calendario-liga': 'Semana da liga',
  classificacao: 'Classificação', previsoes: 'Previsões', 'power-rankings': 'Power rankings', 'stats-teams': 'Estatísticas',
  draft: 'Draft', scouting: 'Scouting',
  'elencos-liga': 'Times', comparador: 'Comparador', rivalidades: 'Rivalidades', storylines: 'Narrativas', probowl: 'Pro Bowl', premios: 'Premiação',
  history: 'Franquia', recordes: 'Recordes', 'hall-of-fame': 'Hall of Fame', conquistas: 'Conquistas',
};
const TAB_ORDER = FAMILIAS.flatMap(f => f.telas.map(s => ({ s, grupo: f.id })));
/** Telas sem aba própria acendem a aba de onde se chega a elas. */
const ABA_PAI: Partial<Record<Screen, Screen>> = { 'stats-off': 'stats-teams', 'stats-def': 'stats-teams', 'stats-st': 'stats-teams', previsoes: 'classificacao', 'power-rankings': 'classificacao', 'mercado-trocas': 'trades', financas: 'planejamento', ...BASE_DE };
const familiaDe = (sc: Screen) => FAMILIAS.find(f => f.telas.includes(BASE_DE[sc] ?? sc) || f.extra?.includes(sc));

function FamilyTabs() {
  const { st, dispatch } = useGame();
  const f = familiaDe(st.screen);
  if (!f || f.telas.length < 2) return null;
  const ativa = ABA_PAI[st.screen] ?? st.screen;
  return (
    <nav className="family-tabs mb-4 flex gap-1 overflow-x-auto border-b border-line" aria-label={f.label}>
      {f.telas.map(sc => (
        <button key={sc} className={`family-tab ${ativa === sc ? 'on' : ''}`} aria-current={ativa === sc ? 'page' : undefined}
          onClick={() => dispatch({ type: 'SCREEN', screen: sc })}>{TAB_LABEL[sc] ?? sc}</button>
      ))}
    </nav>
  );
}

const FASE_LABEL: Record<string, string> = {
  PRE: 'Pré-Temporada', REG: 'Temporada Regular', PO: 'Playoffs', OFF: 'Offseason',
};

/* ---------- ErrorBoundary: nenhum erro derruba a árvore ---------- */
class ErrorBoundary extends Component<{ children: ReactNode }, { erro: string | null }> {
  state = { erro: null as string | null };
  static getDerivedStateFromError(e: Error) { return { erro: e.message }; }
  componentDidCatch(e: Error, info: ErrorInfo) { console.error('TAG:', e, info); }
  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div className="panel mx-auto mt-10 max-w-xl p-8 text-center">
        <div className="font-disp text-[28px] font-extrabold text-blood">Bola perdida!</div>
        <p className="mt-2 font-mono text-[13px] leading-relaxed text-dim">
          Um erro inesperado interrompeu esta tela. Seu save automático está intacto.
        </p>
        <p className="mt-1 truncate font-mono text-[11px] text-faint">{this.state.erro}</p>
        <button className="btn btn-gold mt-5" onClick={() => window.location.reload()}>Recarregar o jogo</button>
      </div>
    );
  }
}

/* ---------- header ---------- */
function Header({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const { fase, semana, temporada } = g.settings;

  const faseChip = fase === 'REG' ? `${FASE_LABEL[fase]} · Semana ${semana}/18`
    : fase === 'PRE' ? `${FASE_LABEL[fase]} · Semana ${semana}/2`
      : fase === 'PO' ? `${FASE_LABEL[fase]} · Rodada ${Math.min(semana, 4)}/4`
        : FASE_LABEL[fase];

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-pitcho/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1460px] items-center gap-4 px-5 py-2.5 max-sm:gap-2 max-sm:px-3 max-[399px]:gap-1.5 max-[399px]:px-2 sm:flex-wrap sm:gap-y-2">
        <button className="flex shrink-0 items-center gap-3" onClick={() => dispatch({ type: 'SCREEN', screen: 'home' })} title="Visão geral">
          <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={38} />
          <span className="hidden text-left leading-tight sm:block">
            <span className="block font-disp text-[19px] font-extrabold ">{t.cidade} {t.nome}</span>
            <span className="block font-mono text-[11.5px] text-faint">TAG Manager · {temporada}</span>
          </span>
        </button>

        <button className="mobile-nav-trigger btn btn-sm btn-ghost ml-auto" onClick={onOpenMenu} aria-label="Abrir menu de navegação">
          <span aria-hidden>☰</span><span className="max-[420px]:sr-only">Menu</span>
        </button>

        <span className={`phase-chip tag ml-2 ${fase === 'OFF' ? 'border-gold/60 text-gold' : fase === 'PO' ? 'border-blood/60 text-blood' : 'border-grass/50 text-grass'}`}>
          {faseChip}
        </span>

        <div className="ml-auto flex items-center gap-2 max-sm:gap-1.5 max-[399px]:gap-1 sm:flex-wrap sm:justify-end">
          <button className="btn btn-sm btn-ghost max-[339px]:!hidden" onClick={() => dispatch({ type: 'SEARCH', mode: 'open' })} title="Buscar (atalho: /)" aria-label="Buscar jogador ou tela">
            <span aria-hidden>⌕</span>
          </button>
          <button className="btn btn-sm btn-ghost max-sm:!hidden" onClick={() => abrirAjuda()} title="Ajuda e glossário" aria-label="Ajuda e glossário">?</button>
          <BotaoPendencias />
          <ThemeToggle curto className="max-[399px]:!hidden" />
          <span className="hidden whitespace-nowrap font-mono text-[12px] text-dim md:block xl:max-[1459px]:hidden">
            Caixa <b className="text-goldhi">${t.dinheiro}M</b> · Vestiário <b className="text-ink">{vestiario(g, t.id)}</b>
          </span>
          {fase !== 'OFF' && (
            <ModoJogoSelect className="hidden sm:flex" />
          )}
          {fase !== 'OFF' && st.live && st.screen !== 'partida' && (
            <button className="btn btn-gold btn-pulse" onClick={() => dispatch({ type: 'SCREEN', screen: 'partida' })}>
              <span className="text-white">{Icons.play}</span> <span className="whitespace-nowrap">Voltar<span className="hidden sm:inline"> à partida</span> »</span>
            </button>
          )}
          {fase !== 'OFF' && !st.live && st.screen !== 'partida' && <PlayControl />}
          {fase !== 'OFF' && !st.live && st.screen === 'partida' && <button className="btn btn-gold" onClick={() => dispatch({ type: 'DISMISS_RESULT' })}>Continuar »</button>}
          {fase === 'OFF' && (
            <AvancarOffseason />
          )}
        </div>
      </div>
    </header>
  );
}

/* ---------- sidebar ---------- */
function NavigationGroups({ onNavigate }: { onNavigate?: () => void }) {
  const { st, dispatch } = useGame();
  const off = st.game?.settings.fase === 'OFF';
  const visiveis = FAMILIAS.filter(f => !f.soOff || off || st.screen === 'offseason');
  const grupos = [...new Set(visiveis.map(f => f.grupo))];
  const ativa = familiaDe(st.screen)?.id;
  const [fechados, setFechados] = usePersistentState<string[]>('nav-fechados', []);
  const [ultima, setUltima] = usePersistentState<Record<string, Screen>>('nav-ultima', {});
  useEffect(() => {
    if (ativa && ultima[ativa] !== st.screen && FAMILIAS.find(f => f.id === ativa)?.telas.includes(st.screen)) setUltima(u => ({ ...u, [ativa]: st.screen }));
  }, [ativa, st.screen]); // eslint-disable-line react-hooks/exhaustive-deps
  // o selo conta só o que pede decisão; informativas ficam na caixa sem gritar
  const unreadMsgs = st.game ? st.game.messages.filter(m => !m.isRead && !m.isArchived && !isInformativa(m)) : [];
  const unread = unreadMsgs.length;
  const urgentUnread = unreadMsgs.filter(m => m.priority === 'urgent').length;

  return (
    <>
      {grupos.map(gr => {
        const aberto = !fechados.includes(gr);
        return (
          <section key={gr} className="mb-1.5">
            <button className="flex w-full items-center justify-between px-4 py-1.5 font-mono text-[11.5px] text-faint hover:text-ink"
              onClick={() => setFechados(cur => cur.includes(gr) ? cur.filter(x => x !== gr) : [...cur, gr])} aria-expanded={aberto}>
              <span>{gr}</span><span aria-hidden>{aberto ? '−' : '+'}</span>
            </button>
            {visiveis.filter(f => f.grupo === gr && (aberto || f.id === ativa)).map(f => (
              <button
                key={f.id}
                className={`nav-item ${ativa === f.id ? 'on' : ''}`}
                onClick={() => { if (ativa !== f.id) dispatch({ type: 'SCREEN', screen: ultima[f.id] && f.telas.includes(ultima[f.id]) ? ultima[f.id] : f.telas[0] }); onNavigate?.(); }}
              >
                <span className="flex shrink-0 items-center opacity-90">{f.glyph}</span>
                <span className="truncate">{f.label}</span>
                {f.id === 'inbox' && unread > 0 && (
                  <span
                    className={[
                      'ml-auto inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold',
                      urgentUnread > 0 ? 'animate-pulse bg-blood text-white' : 'bg-gold text-pitcho',
                    ].join(' ')}
                    title={urgentUnread > 0
                      ? `${qtd(urgentUnread, 'URGENTE', 'URGENTES')} · ${qtd(unread, 'não lida', 'não lidas')}`
                      : qtd(unread, 'mensagem não lida', 'mensagens não lidas')}
                  >
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </button>
            ))}
          </section>
        );
      })}
    </>
  );
}

function Sidebar() {
  return (
    <aside className="sticky top-[61px] hidden h-[calc(100vh-61px)] w-[218px] shrink-0 overflow-y-auto border-r border-line bg-pitcho/80 py-3 md:block">
      <NavigationGroups />
      <SaveActions />
    </aside>
  );
}

function SaveActions() {
  const { st, dispatch } = useGame(), nuvem = useNuvem();
  const g = st.game!;
  return (
    <div className="mt-5 space-y-2 px-4 text-center">
      {st.saveOk === false && nuvem.ligada && !nuvem.erro
        ? <div className="font-mono text-[11.5px] text-faint" role="status">Sem espaço neste navegador: salvando só na sua conta</div>
        : st.saveOk === false
        ? <div className="font-mono text-[11.5px] font-semibold text-blood" role="status">Save automático falhou: sem espaço no navegador. Exporte o save.</div>
        : <div className="font-mono text-[11.5px] text-faint" data-salvo>{!nuvem.ligada ? 'Salvo neste navegador ✓' : nuvem.erro === 'cheia' ? 'Salvo aqui; sua conta está sem espaço' : nuvem.erro ? 'Salvo aqui; tentando a conta de novo' : 'Salvo aqui e na sua conta ✓'}</div>}
      <div className="flex justify-center gap-1.5">
        <button className="btn btn-ghost btn-sm" onClick={() => exportSave(g, `tagm-${g.userTeam}-${g.settings.temporada}`)} title="Baixar arquivo do save">Exportar</button>
        <button className="btn btn-ghost btn-sm" onClick={async () => { if (st.slotId) { await writeSlot(st.slotId, g); marcarMudou(st.slotId); enviarJa(); } dispatch({ type: 'QUIT' }); }} title="Voltar à escolha de carreira">Menu inicial</button>
      </div>
    </div>
  );
}

function MobileLiveToggle() {
  const { st } = useGame();
  if (!st.game || st.game.settings.fase === 'OFF') return null;
  return (
    <div className="mx-4 mb-3 rounded-md border border-line2 px-3 py-2 text-[13px]">
      <b>Como jogar as partidas</b>
      <ModoJogoSelect className="mt-1.5 flex" />
    </div>
  );
}

function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="mobile-nav-overlay fixed inset-0 z-50">
      <button className="absolute inset-0 h-full w-full bg-black/70" onClick={onClose} aria-label="Fechar menu" />
      <aside className="relative h-full w-[min(86vw,340px)] overflow-y-auto border-r border-line bg-pitcho py-3 shadow-2xl">
        <div className="mb-2 flex items-center justify-between border-b border-line2 px-4 pb-3">
          <span className="font-disp text-[18px] font-bold ">Navegação</span>
          <button className="btn btn-sm btn-ghost" onClick={onClose}>Fechar ×</button>
        </div>
        <MobileLiveToggle />
        <NavigationGroups onNavigate={onClose} />
        <div className="mt-4 px-4"><button className="btn btn-ghost btn-sm w-full" onClick={() => { onClose(); abrirAjuda(); }}>Ajuda e glossário</button></div>
        <SaveActions />
      </aside>
    </div>
  );
}

/* ---------- roteador de telas ---------- */
function Content() {
  return (
    <Suspense fallback={<Abrindo />}>
      <ScreenView />
    </Suspense>
  );
}

const Abrindo = () => <div className="px-2 py-10 text-center text-[13px] text-faint" role="status">Abrindo…</div>;

function irParaSecao(s: Screen) {
  abrirDobra(`tela-${s}`);
  let n = 0; const id = setInterval(() => {
    if (++n < 20 && document.querySelector('main [role=status]')) return;
    clearInterval(id); document.getElementById(`dobra-tela-${s}`)?.scrollIntoView({ block: 'start' });
  }, 50);
  return () => clearInterval(id);
}

function ScreenView() {
  const { st, dispatch } = useGame();
  const secao = BASE_DE[st.screen] ? st.screen : null, base = BASE_DE[st.screen] ?? st.screen, secoes = SECOES[base];
  // chegou por um atalho: abre a seção e rola até ela quando o conteúdo de cima já tem altura
  useEffect(() => secao ? irParaSecao(secao) : undefined, [secao]);
  if (!secoes) return <Tela s={base} />;
  return (
    <div className="space-y-5">
      <p className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]" data-nesta-pagina><span className="text-faint">Mais abaixo:</span>{secoes.map(x => (
        <button key={x.s} className="text-gold hover:underline" onClick={() => st.screen === x.s ? irParaSecao(x.s) : dispatch({ type: 'SCREEN', screen: x.s })}>{x.titulo}</button>))}</p>
      <Suspense fallback={<Abrindo />}><Tela s={base} /></Suspense>
      {base === 'jornal' && <Suspense fallback={null}><AvisosDoClube /></Suspense>}
      {secoes.map(x => <Dobra key={x.s} id={`tela-${x.s}`} titulo={x.titulo} resumo={x.resumo} solto><Suspense fallback={<Abrindo />}><Tela s={x.s} /></Suspense></Dobra>)}
    </div>
  );
}

function Tela({ s }: { s: Screen }) {
  switch (s) {
    case 'partida': return <MatchScreen />;
    case 'elenco': return <RosterScreen />;
    case 'depth': return <DepthChartScreen />;
    case 'planejamento': case 'financas': return <PlanningScreen />;
    case 'taticas': return <TacticsScreen />;
    case 'dm': return <MedicalScreen />;
    case 'negociacoes': return <NegotiationsScreen />;
    case 'trades': return <TradeMarketScreen />;
    case 'mercado-trocas': return <TradeMarketScreen />;
    case 'graficos': return <ChartsScreen />;
    case 'mercado': return <MarketScreen />;
    case 'calendario': return <ScheduleScreen />;
    case 'calendario-liga': return <WeekLeagueScreen />;
    case 'probowl': return <ProBowlScreen />;
    case 'premios': return <PremiosScreen />;
    case 'hall-of-fame': return <HallOfFameScreen />;
    case 'recordes': return <RecordsScreen />;
    case 'conquistas': return <AchievementsScreen />;
    case 'jornal': return <WeeklyScreen />;
    case 'retrospectiva': return <RetrospectivaScreen />;
    case 'linha-tempo': return <LinhaTempoScreen />;
    case 'drafts-carreira': return <DraftsCarreiraScreen />;
    case 'trocas-carreira': return <TrocasCarreiraScreen />;
    case 'midia': return <MediaScreen />;
    case 'staff': return <StaffScreen />;
    case 'history': return <HistoryScreen />;
    case 'rivalidades': return <RivalriesScreen />;
    case 'elencos-liga': return <LeagueRostersScreen />;
    case 'comparador': return <TeamComparatorScreen />;
    case 'power-rankings': return <PowerRankingsScreen />;
    case 'storylines': return <StorylinesScreen />;
    case 'scouting': return <ScoutingScreen />;
    case 'draft': return <DraftScreen />;
    case 'offseason': return <OffseasonScreen />;
    case 'stats-teams': return <StatsScreen tab="teams" />;
    case 'stats-off': return <StatsScreen tab="off" />;
    case 'stats-def': return <StatsScreen tab="def" />;
    case 'stats-st': return <StatsScreen tab="st" />;
    case 'classificacao': return <StandingsScreen />;
    case 'previsoes': return <ForecastsScreen />;
    case 'inbox': return <InboxScreen />;
    case 'jobs': return <JobsScreen />;
    default: return <ClubHomeScreen />;
  }
}

/* ---------- toast ---------- */
function Toast() {
  const { st, dispatch } = useGame();
  if (!st.toast) return null;
  return (
    <button
      className="toast-anim fixed bottom-6 max-sm:bottom-24 left-1/2 z-50 w-max max-w-[min(620px,calc(100vw-24px))] border border-gold/60 bg-panel px-5 py-3 text-left shadow-[0_14px_40px_rgb(var(--ink-rgb)_/_0.14)]"
      onClick={() => dispatch({ type: 'TOAST_CLEAR' })}
      title="Clique para fechar"
    >
      <span className="font-mono text-[12.5px] leading-snug text-ink">{st.toast}</span>
    </button>
  );
}

/* ---------- shell ---------- */
/** No tema escuro, o jogo veste as cores do clube comandado. */
function useTeamPalette(cor?: string, cor2?: string) {
  useEffect(() => {
    const sync = () => setTeamPalette(cor && cor2 && currentTheme() === 'dark' ? teamDarkPalette(cor, cor2) : null);
    sync();
    window.addEventListener('tagm-theme', sync);
    const unfollow = followSystemTheme(sync);
    return () => { window.removeEventListener('tagm-theme', sync); unfollow(); setTeamPalette(null); };
  }, [cor, cor2]);
}

function Shell() {
  const { st } = useGame();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const myTeam = st.game ? teamById(st.game, st.game.userTeam) : undefined;
  useTeamPalette(myTeam?.cor, myTeam?.cor2);
  // carreira nova ou carregada começa no topo da página
  useEffect(() => { window.scrollTo(0, 0); }, [st.slotId, st.sim === null]);
  if (!st.game) return <StartScreen />;
  return (
    <div className="min-h-screen">
      <Header onOpenMenu={() => setMobileMenuOpen(true)} />
      <MobileMenu open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      <div className="mx-auto flex max-w-[1460px]">
        <Sidebar />
        <main className="min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-5">
          <div key={st.screen} className="reveal">
            {st.game.settings.fase === 'OFF' && <Suspense fallback={null}><OffseasonStrip /></Suspense>}
            {st.sim ? <SimPainel /> : <>
              <FamilyTabs />
              <Dica />
              <ErrorBoundary>
                <Content />
              </ErrorBoundary>
            </>}
          </div>
        </main>
      </div>
      <ErrorBoundary><PlayerCard /></ErrorBoundary>
      <SearchPalette nav={NAV} />
      <Shortcuts order={TAB_ORDER} />
      <ErrorBoundary><ExcessoElenco /></ErrorBoundary>
      <UndoBar />
      <Ajuda />
      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <Shell />
    </GameProvider>
  );
}
