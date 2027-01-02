/** Acerto final de tudo que o jogo escreve: plural pelo número e dinheiro com vírgula. */
const NUM = /(\d[\d.,]*)([^\d]*)$/;
const plural = (raiz: string, suf: string) => /^is$/.test(suf) ? raiz.replace(/l$/, 'is').replace(/eis$|iis$/, m => m === 'iis' ? 'is' : 'eis') : /^ns$/.test(suf) ? raiz.replace(/m$/, 'ns') : raiz + suf;
export function arrumar(t: string): string {
  if (!t) return t;
  if (t.includes('$')) t = t.replace(/\$-(\d)/g, '−$$$1').replace(/\$(\d+)\.(\d{1,2})(?=[MB]\b)/g, '$$$1,$2');
  if (!/\((s|es|is|ns)\)/i.test(t)) return t;
  // "1 jogador(es)" vira "1 jogador"; "3 jogador(es)" vira "3 jogadores": vale o último número antes da palavra
  let out = '', i = 0;
  for (const m of t.matchAll(/(\p{L}+)\((s|es|is|ns)\)/giu)) {
    out += t.slice(i, m.index); const n = NUM.exec(out.replace(/<[^>]*>/g, '')), um = !!n && n[1].replace(/[.,]+$/, '') === '1';
    out += um ? m[1] : m[1] === m[1].toUpperCase() ? plural(m[1].toLowerCase(), m[2].toLowerCase()).toUpperCase() : plural(m[1], m[2]); i = m.index! + m[0].length;
  }
  return out + t.slice(i);
}
/** "1 ano", "3 anos". */
export const qtd = (n: number, um: string, varios = um + 's') => `${n} ${n === 1 ? um : varios}`;
/** Só a primeira letra: preserva nomes próprios como Super Bowl. */
export const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
/** "Patrick Mahomes II" vira "Mahomes". */
export const sobrenome = (nome: string) => { const p = nome.split(' '); return p.length > 2 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(p[p.length - 1]) ? p[p.length - 2] : p[p.length - 1]; };
