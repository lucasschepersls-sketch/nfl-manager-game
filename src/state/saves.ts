import type { GameState } from '../game/types';

/** Resumo de um save, para listar sem abrir o jogo inteiro. */
export interface SaveMeta {
  id: string;
  teamId: string;
  temporada: number;
  fase: string;
  semana: number;
  updatedAt: number;
  rotulo?: string;   // ex.: "Backup antes do draft"
}

export interface Slot { meta: SaveMeta; data: GameState }

const DB = 'tagm-saves';
const STORE = 'slots';
const LEGACY_KEY = 'gridiron-nfl-save-v1';
const LS_PREFIX = 'tagm-slot:';

let dbp: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
  dbp ??= new Promise<IDBDatabase | null>(resolve => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'meta.id' });
      req.onsuccess = () => { const d = req.result, caiu = () => { dbp = null; }; d.onclose = caiu; d.onversionchange = () => { d.close(); caiu(); }; resolve(d); };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbp;
}

/** O navegador derruba a conexão quando quer (comum no celular em segundo plano): reabre e tenta mais uma vez. */
async function comBanco<T>(d: IDBDatabase, f: (d: IDBDatabase) => Promise<T>): Promise<T> {
  try { return await f(d); } catch (e) {
    dbp = null;
    const novo = await db();
    if (!novo) throw e;
    return f(novo);
  }
}
const tx = <T,>(d: IDBDatabase, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => comBanco(d, b => new Promise((resolve, reject) => {
  const t = b.transaction(STORE, mode), r = run(t.objectStore(STORE));
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  t.onabort = () => reject(t.error);
}));

/** Carreiras que o navegador não quis guardar: valem enquanto a página estiver aberta e ainda podem ir para a conta. */
const memoria = new Map<string, Slot>();

export const metaOf = (id: string, g: GameState): SaveMeta => ({
  id, teamId: g.userTeam, temporada: g.settings.temporada, fase: g.settings.fase,
  semana: g.settings.semana, updatedAt: Date.now(),
});

export const newSlotId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Remove os zeros das estatísticas (normalizeSave os repõe): o save fica bem menor. */
type Stats = Record<string, number>;
const slim = (st: Stats | undefined) => {
  if (!st) return st;
  const o: Stats = {};
  for (const k in st) if (st[k]) o[k] = st[k];
  return o;
};
const slimPlayers = <T extends { stats?: unknown; careerStats?: unknown }>(ps: T[]): T[] =>
  ps.map(p => ({ ...p, stats: slim(p.stats as Stats), careerStats: slim(p.careerStats as Stats) }));
export function compactSave(g: GameState): GameState {
  return {
    ...g,
    players: slimPlayers(g.players),
    faPool: slimPlayers(g.faPool ?? []),
    draftClass: slimPlayers(g.draftClass ?? []),
  };
}

export async function writeSlot(id: string, g0: GameState, rotulo?: string): Promise<boolean> {
  return putSlot({ meta: { ...metaOf(id, g0), ...(rotulo ? { rotulo } : {}) }, data: compactSave(g0) });
}
/** Grava um save como ele veio, com a data original. Sem lugar no navegador, devolve falso e guarda só na memória. */
export async function putSlot(slot: Slot): Promise<boolean> {
  const d = await db();
  try {
    if (d) await tx(d, 'readwrite', s => s.put(slot));
    else localStorage.setItem(LS_PREFIX + slot.meta.id, JSON.stringify(slot));
    memoria.delete(slot.meta.id);
    return true;
  } catch { memoria.set(slot.meta.id, slot); return false; }
}

/** Pede ao navegador para não apagar os saves quando faltar espaço. */
export const protegerSaves = () => { try { navigator.storage?.persist?.().catch(() => {}); } catch { /* navegador antigo */ } };

export async function readFull(id: string): Promise<Slot | null> {
  const m = memoria.get(id);
  if (m) return m;
  const d = await db();
  try {
    if (d) return ((await tx(d, 'readonly', s => s.get(id))) as Slot | undefined) ?? null;
    const raw = localStorage.getItem(LS_PREFIX + id);
    return raw ? JSON.parse(raw) as Slot : null;
  } catch { return null; }
}
export const readSlot = async (id: string): Promise<GameState | null> => (await readFull(id))?.data ?? null;

export async function deleteSlot(id: string): Promise<void> {
  memoria.delete(id);
  const d = await db();
  try {
    if (d) await tx(d, 'readwrite', s => s.delete(id));
    else localStorage.removeItem(LS_PREFIX + id);
  } catch { /* nada a apagar */ }
}

/** Saves do mais recente para o mais antigo. Na primeira vez, traz o save antigo do localStorage. */
export async function listSlots(): Promise<SaveMeta[]> {
  await migrateLegacy();
  const d = await db();
  let metas: SaveMeta[] = [];
  try {
    if (d) {
      metas = await comBanco(d, b => new Promise<SaveMeta[]>((resolve, reject) => {
        const out: SaveMeta[] = [];
        const r = b.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
        r.onsuccess = () => { const c = r.result; if (!c) return resolve(out); out.push((c.value as { meta: SaveMeta }).meta); c.continue(); };
        r.onerror = () => reject(r.error);
      }));
    } else {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith(LS_PREFIX)) metas.push((JSON.parse(localStorage.getItem(k)!) as { meta: SaveMeta }).meta);
      }
    }
  } catch { /* lista vazia */ }
  return [...metas.filter(m => !memoria.has(m.id)), ...[...memoria.values()].map(s => s.meta)].sort((a, b) => b.updatedAt - a.updatedAt);
}

let migrated = false;
async function migrateLegacy() {
  if (migrated) return;
  migrated = true;
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return;
    const g = JSON.parse(raw) as GameState;
    if (!g?.teams || !(await db())) return;   // sem IndexedDB o save antigo fica onde está
    if (await writeSlot(newSlotId(), g)) localStorage.removeItem(LEGACY_KEY);
  } catch { /* save antigo ilegível: deixa como está */ }
}

/** Arquivo .json para guardar ou levar o save para outro navegador. */
export async function exportSave(g: GameState, nome: string) {
  const blob = new Blob([JSON.stringify({ format: 'tagm-save', version: 1, game: compactSave(g) })], { type: 'application/json' });
  // dentro do Claude quem baixa arquivos é ele; fora, o navegador
  const w = (window as unknown as { claude?: { use(n: string): Promise<{ save(r: { filename: string; data: Blob }): Promise<unknown> } | null> } }).claude;
  const baixa = await w?.use('downloads').catch(() => null);
  if (baixa) { await baixa.save({ filename: `${nome}.json`, data: blob }).catch(() => {}); return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${nome}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function importSaveFile(file: File): Promise<GameState> {
  const txt = await file.text();
  const obj = JSON.parse(txt) as { format?: string; game?: GameState } & Partial<GameState>;
  const g = obj.format === 'tagm-save' ? obj.game : (obj as GameState);
  if (!g?.teams || !g.players || !g.settings) throw new Error('Arquivo não é um save do jogo.');
  return g;
}
