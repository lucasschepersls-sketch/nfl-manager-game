import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/store';
import { deleteSlot, exportSave, importSaveFile, listSlots, newSlotId, readSlot, writeSlot, type SaveMeta } from '../state/saves';
import { TEAMS_DEF } from '../game/data';
import { TeamCrest } from './ui';

const FASE: Record<string, string> = { PRE: 'Pré-temporada', REG: 'Temporada regular', PO: 'Playoffs', OFF: 'Offseason' };
const when = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Saves guardados neste navegador, com importação de arquivo. */
export function SavesPanel() {
  const { dispatch } = useGame();
  const [slots, setSlots] = useState<SaveMeta[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => listSlots().then(setSlots);
  useEffect(() => { refresh(); }, []);

  const open = async (id: string) => {
    const g = await readSlot(id);
    if (g) dispatch({ type: 'LOAD_SAVE', game: g, slotId: id });
    else setErro('Não foi possível ler este save.');
  };
  const doExport = async (m: SaveMeta) => {
    const g = await readSlot(m.id);
    if (g) exportSave(g, `tagm-${m.teamId}-${m.temporada}`);
  };
  const doImport = async (f: File) => {
    setErro(null);
    try {
      const g = await importSaveFile(f);
      const id = newSlotId();
      if (!(await writeSlot(id, g))) throw new Error('O navegador recusou guardar o save.');
      dispatch({ type: 'LOAD_SAVE', game: g, slotId: id });
    } catch (e) { setErro(e instanceof Error ? e.message : 'Arquivo inválido.'); }
  };

  return (
    <div className="panel mt-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-hand text-[22px] leading-none">Carreiras salvas</h2>
        <button className="btn btn-ghost btn-sm" onClick={() => file.current?.click()}>Importar arquivo</button>
        <input ref={file} type="file" accept="application/json,.json" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }} />
      </div>
      {erro && <p className="mt-2 text-[12.5px] text-blood" role="alert">{erro}</p>}
      {slots === null ? <p className="mt-3 text-[12.5px] text-faint">Procurando saves…</p>
        : slots.length === 0 ? <p className="mt-3 text-[12.5px] text-faint">Nenhuma carreira salva ainda. Escolha um time e comece: o jogo salva sozinho.</p>
        : (
          <ul className="mt-3 space-y-2">
            {slots.map(m => {
              const t = TEAMS_DEF.find(d => d.sigla.toLowerCase() === m.teamId);
              return (
                <li key={m.id} className="rounded-md border border-line2 bg-panel2 p-2.5">
                  <div className="flex items-center gap-2.5">
                    {t && <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={30} />}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold text-ink">{t ? `${t.cidade} ${t.nome}` : m.teamId}</div>
                      <div className="text-[11.5px] text-faint">{m.rotulo && <b className="text-goldhi">{m.rotulo} · </b>}{m.temporada} · {FASE[m.fase] ?? m.fase}{m.fase === 'REG' ? `, semana ${m.semana}` : ''} · salvo {when(m.updatedAt)}</div>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <button className="btn btn-gold btn-sm flex-1" onClick={() => open(m.id)}>Continuar</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => doExport(m)} title="Baixar arquivo do save">Exportar</button>
                    {confirm === m.id
                      ? <button className="btn btn-danger btn-sm" onClick={async () => { await deleteSlot(m.id); setConfirm(null); refresh(); }}>Confirmar</button>
                      : <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(m.id)}>Excluir</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
