import { useSyncExternalStore } from 'react';
import { deleteSlot, listSlots, newSlotId, putSlot, readFull, type SaveMeta, type Slot } from './saves';

/**
 * Cópia das carreiras na conta de quem joga. Só existe quando o jogo roda dentro do Claude, que oferece um banco por pessoa;
 * fora dele tudo continua só no navegador. O navegador é sempre gravado primeiro: a conta recebe a cópia logo depois.
 *
 * Cada carreira é um documento de resumo mais as partes do save comprimido (um documento tem limite de 256 KB). As partes
 * alternam entre dois conjuntos e o resumo só troca no fim, então um envio cortado no meio nunca estraga a cópia anterior.
 */
interface Snap { id: string; exists: boolean; data(): Record<string, unknown> | undefined }
interface Doc { get(): Promise<Snap>; set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void>; collection(p: string): Col }
interface Col { doc(id: string): Doc; get(): Promise<{ docs: Snap[] }> }
interface Claude { use(n: 'db'): Promise<{ collection(p: string): Col } | null>; use(n: 'user'): Promise<{ id(): Promise<string | null> } | null> }
const claude = () => (window as unknown as { claude?: Claude }).claude;

interface Resumo { meta: SaveMeta; v: number; lado: 0 | 1; n: number; /** excluída por quem joga: os outros aparelhos também apagam a cópia igual */ apagada?: boolean }
export interface EstadoNuvem { /** null enquanto pergunta */ ligada: boolean | null; enviando: boolean; erro: 'cheia' | 'fora' | null; versoes: Record<string, number> }
const PARTE = 240_000, ESPERA = 45_000, CHAVE = 'tagm-nuvem';

/** Versão de cada carreira que este aparelho enviou ou baixou por último. */
const conhecidas = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(CHAVE) ?? '{}') ?? {}; } catch { return {}; } };
const conhecer = (id: string, v: number | null) => { const c = conhecidas(); if (v == null) delete c[id]; else c[id] = v; try { localStorage.setItem(CHAVE, JSON.stringify(c)); } catch { /* sem espaço */ } muda({ versoes: c }); };

let est: EstadoNuvem = { ligada: null, enviando: false, erro: null, versoes: conhecidas() };
const ouvintes = new Set<() => void>();
function muda(p: Partial<EstadoNuvem>) { est = { ...est, ...p }; ouvintes.forEach(f => f()); }
export const useNuvem = () => useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => est);

let colp: Promise<Col | null> | null = null;
function colecao(): Promise<Col | null> {
  colp ??= (async () => {
    try {
      const c = claude();
      if (!c || typeof CompressionStream === 'undefined') return null;
      const [banco, pessoa] = await Promise.all([c.use('db'), c.use('user')]), id = await pessoa?.id();
      return banco && id ? banco.collection(`data/users/${id}`) : null;
    } catch { return null; }
  })().then(c => { muda({ ligada: !!c }); return c; });
  return colp;
}

async function comprimir(o: unknown): Promise<string> {
  const b = new Uint8Array(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
async function abrirTexto(t: string): Promise<Slot> {
  const b = Uint8Array.from(atob(t), c => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text()) as Slot;
}

async function baixar(col: Col, id: string, r: Resumo): Promise<Slot> {
  const partes = await Promise.all(Array.from({ length: r.n }, (_, i) => col.doc(id).collection('partes').doc(`${r.lado}-${i}`).get()));
  const d = partes.map(p => p.data() as { v: number; t: string } | undefined);
  if (d.some(x => !x || x.v !== r.v)) throw new Error('cópia incompleta');
  return abrirTexto(d.map(x => x!.t).join(''));
}

async function enviarUm(col: Col, id: string) {
  const slot = await readFull(id);
  if (!slot || conhecidas()[id] === slot.meta.updatedAt) return;
  const doc = col.doc(id), snap = await doc.get(), lido = snap.data() as unknown as Resumo | undefined, la = snap.exists && lido && !lido.apagada ? lido : null;
  // outro aparelho gravou esta carreira depois da nossa última cópia: guarda a versão dele à parte antes de seguir
  if (la && la.v > (conhecidas()[id] ?? 0) && la.v !== slot.meta.updatedAt) {
    const outra = await baixar(col, id, la), novo = newSlotId();
    // sem lugar no navegador, a versão dele vai para a conta antes de a nossa entrar no lugar
    if (await putSlot({ ...outra, meta: { ...outra.meta, id: novo, rotulo: 'Versão de outro aparelho' } })) fila.add(novo);
    else await enviarUm(col, novo);
  }
  const t = await comprimir(slot), lado: 0 | 1 = la?.lado === 0 ? 1 : 0, v = slot.meta.updatedAt, n = Math.ceil(t.length / PARTE);
  for (let i = 0; i < n; i++) await doc.collection('partes').doc(`${lado}-${i}`).set({ v, t: t.slice(i * PARTE, (i + 1) * PARTE) });
  await doc.set({ meta: { ...slot.meta }, v, lado, n });
  conhecer(id, v);
}

const fila = new Set<string>();
let rodando: Promise<void> | null = null, relogio: ReturnType<typeof setTimeout> | undefined, ultimo = 0;
/** Manda agora o que está na fila. Uma carreira de cada vez; o que falhar volta para a fila. */
export function enviarJa(): Promise<void> {
  clearTimeout(relogio); relogio = undefined;
  return rodando ??= (async () => {
    const col = await colecao();
    if (!col) { fila.clear(); return; }
    if (!fila.size) return;
    muda({ enviando: true }); ultimo = Date.now();
    try {
      for (let id = [...fila][0]; id; id = [...fila][0]) {
        fila.delete(id);
        try { await enviarUm(col, id); } catch (e) { fila.add(id); throw e; }
      }
      muda({ erro: null });
    } catch (e) {
      const cheia = (e as { code?: string })?.code === 'quota_exceeded';
      muda({ erro: cheia ? 'cheia' : 'fora' });
      if (!cheia) agendar();
    } finally { muda({ enviando: false }); }
  })().finally(() => { rodando = null; if (fila.size && !est.erro) agendar(); });
}
const agendar = () => { relogio ??= setTimeout(() => { enviarJa(); }, Math.max(3000, ultimo + ESPERA - Date.now())); };
/** A carreira mudou neste aparelho: entra na fila (no máximo um envio a cada 45 segundos). */
export function marcarMudou(id: string) { if (est.ligada === false) return; fila.add(id); agendar(); }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && fila.size) enviarJa(); });

export interface Carreira extends SaveMeta { /** a versão mais nova está na conta e precisa ser baixada */ naConta?: boolean }
/** Junta as carreiras do navegador com as da conta e manda para a conta o que só existe aqui. */
export async function sincronizar(): Promise<Carreira[]> {
  const col = await colecao();
  if (!col) return listSlots();
  try {
    await rodando;
    const docs = (await col.get()).docs, locais = await listSlots(), c = conhecidas();
    const la = new Map(docs.map(d => [d.id, d.data() as unknown as Resumo]).filter((x): x is [string, Resumo] => !!x[1]));
    const out: Carreira[] = [];
    for (const m of locais) {
      const r = la.get(m.id), suja = c[m.id] !== m.updatedAt;
      la.delete(m.id);
      // só um aviso explícito de exclusão apaga daqui, e só se nada mudou desde a última cópia
      if (r?.apagada && !suja) { await deleteSlot(m.id); conhecer(m.id, null); continue; }
      if (r && !r.apagada && r.v > m.updatedAt && !suja) { out.push({ ...r.meta, naConta: true }); continue; }
      out.push(m);
      if (!r) conhecer(m.id, null);
      if (suja || !r) fila.add(m.id);
    }
    for (const [id, r] of la) if (!r.apagada) out.push({ ...r.meta, id, naConta: true });
    muda({ erro: null });
    if (fila.size) enviarJa();
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch { muda({ erro: 'fora' }); return listSlots(); }
}

/** Traz para o navegador a versão que está na conta, com até três tentativas. Se o navegador não guardar, ela abre da memória. */
export async function trazer(id: string): Promise<'ok' | 'sumiu' | 'fora'> {
  const col = await colecao();
  if (!col) return 'fora';
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise(r => setTimeout(r, 700 * i));
    try {
      const s = await col.doc(id).get(), r = s.data() as unknown as Resumo | undefined;
      if (!r || r.apagada) return 'sumiu';
      await putSlot(await baixar(col, id, r));
      conhecer(id, r.v);
      return 'ok';
    } catch { /* tenta de novo */ }
  }
  return 'fora';
}

/** Apaga do navegador e da conta. */
export async function apagar(id: string): Promise<boolean> {
  fila.delete(id);
  await rodando;
  const col = await colecao();
  try {
    if (col) {
      const s = await col.doc(id).get();
      if (s.exists) await col.doc(id).set({ apagada: true, v: Date.now() });
      if (s.exists) for (const p of (await col.doc(id).collection('partes').get()).docs) await col.doc(id).collection('partes').doc(p.id).delete();
    }
  } catch { return false; }
  await deleteSlot(id); conhecer(id, null);
  return true;
}
