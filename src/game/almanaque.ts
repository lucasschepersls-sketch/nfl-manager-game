/**
 * Almanaque da franquia: uma página HTML autossuficiente (sem scripts nem rede) com a história
 * do seu time, para guardar ou compartilhar.
 */
import type { GameState } from './types';
import { teamById } from './season';
import { galeriaDoTime, patchInfo } from './premios';
import { lendasDoTime } from './legado';

const esc = (x: unknown) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function almanaqueHtml(g: GameState): string {
  const t = teamById(g, g.userTeam);
  const h = g.historico?.[g.userTeam];
  const seasons = [...(h?.seasons ?? [])].sort((a, b) => b.temporada - a.temporada);
  const lendas = lendasDoTime(g, g.userTeam);
  const galeria = galeriaDoTime(g, g.userTeam);
  const lider = (rot: string, v?: { nome: string; valor: number } | null) => v ? `<tr><td>${esc(rot)}</td><td><b>${esc(v.nome)}</b></td><td class="n">${esc(v.valor.toLocaleString('pt-BR'))}</td></tr>` : '';
  const L = h?.allTimeLeaders;
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Almanaque · ${esc(t.cidade)} ${esc(t.nome)}</title>
<style>
:root{--c:${esc(t.cor)};--c2:${esc(t.cor2)}}
body{margin:0;font:15px/1.5 Georgia,'Times New Roman',serif;color:#1b2333;background:#f6f4ef}
main{max-width:860px;margin:0 auto;padding:32px 20px 60px}
header{border-top:10px solid var(--c);border-bottom:2px solid var(--c);padding:18px 0 14px;margin-bottom:24px}
h1{font-size:40px;margin:0;line-height:1.05}h2{font-size:22px;margin:32px 0 8px;border-bottom:1px solid #c9c3b6;padding-bottom:4px}
.sub{color:#5b6475;font:13px/1.4 system-ui,sans-serif}
table{border-collapse:collapse;width:100%;font:13.5px/1.35 system-ui,sans-serif}td,th{padding:5px 8px;border-bottom:1px solid #e2ddd2;text-align:left}th{color:#5b6475;font-weight:600}.n{text-align:right;font-variant-numeric:tabular-nums}
.sb{color:#8a6a10;font-weight:700}.camisas{display:flex;flex-wrap:wrap;gap:8px}.cam{width:76px;text-align:center;border:2px solid var(--c);border-radius:6px;padding:6px 2px;background:#fff}.cam b{display:block;font-size:28px;color:var(--c)}
.stats{display:flex;gap:28px;flex-wrap:wrap;font:13px system-ui,sans-serif;color:#5b6475}.stats b{display:block;font:700 30px Georgia,serif;color:#1b2333}
footer{margin-top:40px;color:#8a909c;font:12px system-ui,sans-serif}
</style></head><body><main>
<header><div class="sub">Almanaque da franquia · TAG Manager · gerado em ${esc(g.settings.temporada)}</div><h1>${esc(t.cidade)} ${esc(t.nome)}</h1><div class="sub">${esc(t.estadioNome)} · ${esc(t.conf)}</div></header>
<div class="stats"><div><b>${h?.superBowls ?? 0}</b>Super Bowls</div><div><b>${h?.playoffAppearances ?? 0}</b>Playoffs</div><div><b>${h?.divisionTitles ?? 0}</b>Títulos de divisão</div><div><b>${seasons.reduce((a, s) => a + s.vitorias, 0)}-${seasons.reduce((a, s) => a + s.derrotas, 0)}</b>Campanha total</div></div>
<h2>Temporadas</h2>
${seasons.length ? `<table><tr><th>Ano</th><th class="n">V-D</th><th class="n">PF</th><th class="n">PC</th><th>Pós-temporada</th><th>Técnico</th></tr>${seasons.map(s => `<tr><td>${s.temporada}</td><td class="n">${s.vitorias}-${s.derrotas}${s.empates ? `-${s.empates}` : ''}</td><td class="n">${s.pf}</td><td class="n">${s.pc}</td><td${s.superBowl ? ' class="sb"' : ''}>${s.superBowl ? 'Campeão do Super Bowl' : esc(s.playoffFinish ?? (s.playoffs ? 'Playoffs' : '—'))}${s.divisionTitle ? ' · divisão' : ''}</td><td>${esc(s.coach ?? '')}</td></tr>`).join('')}</table>` : '<p class="sub">Nenhuma temporada completa ainda.</p>'}
${lendas.some(l => l.camisa) ? `<h2>Camisas aposentadas</h2><div class="camisas">${lendas.filter(l => l.camisa).map(l => `<div class="cam"><b>${l.numero}</b>${esc(l.nome)}</div>`).join('')}</div>` : ''}
${lendas.length ? `<h2>Lendas</h2><table><tr><th>Jogador</th><th>No time</th><th>Destaques</th><th>Honras</th></tr>${lendas.map(l => `<tr><td><b>#${l.numero} ${esc(l.nome)}</b> ${esc(l.pos)}</td><td>${l.de}–${l.ate}</td><td>${esc(l.destaques.join(', ') || '—')}</td><td>${[l.hof && 'Hall of Fame', l.ring && `Ring of Honor ${l.ring}`].filter(Boolean).join(' · ') || '—'}</td></tr>`).join('')}</table>` : ''}
${L ? `<h2>Melhor temporada individual</h2><table>${lider('Jardas de passe', L.passingYds)}${lider('TDs de passe', L.passingTds)}${lider('Jardas corridas', L.rushYds)}${lider('TDs corridos', L.rushTds)}${lider('Jardas recebidas', L.receivingYds)}${lider('Sacks', L.sacks)}${lider('Tackles', L.tackles)}</table>` : ''}
${galeria.length ? `<h2>Prêmios individuais</h2><table><tr><th>Ano</th><th>Prêmio</th><th>Jogador</th></tr>${galeria.filter(x => !x[1].startsWith('lider_')).map(x => `<tr><td>${x[0]}</td><td>${esc(patchInfo(x[1]).titulo)}</td><td>${esc(x[3])} (${esc(x[4])})</td></tr>`).join('')}</table>` : ''}
<footer>Dados do seu save no TAG Manager. Liga fictícia baseada na NFL.</footer>
</main></body></html>`;
}

export function baixarAlmanaque(g: GameState) {
  const t = teamById(g, g.userTeam);
  const blob = new Blob([almanaqueHtml(g)], { type: 'text/html' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `almanaque-${t.sigla.toLowerCase()}-${g.settings.temporada}.html`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
