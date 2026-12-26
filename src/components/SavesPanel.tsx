import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/store';
import { exportSave, importSaveFile, listSlots, newSlotId, readSlot, writeSlot } from '../state/saves';
import { apagar, sincronizar, trazer, useNuvem, type Carreira } from '../state/nuvem';
import { TEAMS_DEF } from '../game/data';
import { TeamCrest } from './ui';

const FASE: Record<string, string> = { PRE: 'Pré-temporada', REG: 'Temporada regular', PO: 'Playoffs', OFF: 'Offseason' };
const when = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Carreiras do navegador e da conta, com importação de arquivo. */
export function SavesPanel() {
  const { dispatch } = useGame();
  const [slots, setSlots] = useState<Carreira[] | null>(null);
  const nuvem = useNuvem();
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const refresh = async () => { setSlots(await listSlots()); setSlots(await sincronizar()); };
  useEffect(() => { refresh(); }, []);
  /** Lê a carreira; se a versão mais nova está na conta, baixa antes. */
  const ler = async (m: Carreira) => {
    const baixa = async () => { setAbrindo(m.id); const r = await trazer(m.id); setAbrindo(null); return r; };
    let r = m.naConta ? await baixa() : 'ok', g = r === 'ok' ? await readSlot(m.id) : null;
    // o navegador perdeu a cópia daqui: vale a da conta
    if (!g && !m.naConta && nuvem.ligada) { r = await baixa(); if (r === 'ok') g = await readSlot(m.id); }
    if (!g) setErro(r === 'fora' ? 'Não deu para baixar esta carreira da sua conta. Confira a internet e tente de novo.' : r === 'sumiu' ? 'Esta carreira não está mais na sua conta: foi excluída em outro aparelho.' : 'O navegador não conseguiu ler esta carreira. Recarregue a página e tente de novo.');
    return g;
  };

  const open = async (m: Carreira) => {
    setErro(null);
    const g = await ler(m);
    if (g) dispatch({ type: 'LOAD_SAVE', game: g, slotId: m.id });
  };
  const doExport = async (m: Carreira) => {
    setErro(null);
    const g = await ler(m);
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
      <p className="mt-2 text-[12.5px] text-dim" data-onde-salva>{nuvem.ligada === null ? 'Conferindo sua conta…'
        : !nuvem.ligada ? 'Ficam guardadas só neste navegador. Exporte o arquivo para não perder ou para levar a outro aparelho.'
        : nuvem.erro === 'cheia' ? 'Sua conta está sem espaço para mais carreiras: exclua alguma para voltar a copiar.'
        : nuvem.erro ? 'Não deu para falar com a sua conta agora. As carreiras deste aparelho seguem salvas aqui.'
        : 'Ficam guardadas na sua conta do Claude: abra o jogo em outro aparelho e continue de onde parou.'}</p>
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
                      <div className="text-[11.5px] text-faint">{m.rotulo && <b className="text-goldhi">{m.rotulo} · </b>}{m.temporada} · {FASE[m.fase] ?? m.fase}{m.fase === 'REG' ? `, semana ${m.semana}` : ''} · salvo {when(m.updatedAt)}{nuvem.ligada && (m.naConta ? ' · na conta' : nuvem.versoes[m.id] === m.updatedAt ? ' · aqui e na conta' : nuvem.enviando ? ' · copiando para a conta…' : ' · só neste aparelho')}</div>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <button className="btn btn-gold btn-sm flex-1" disabled={abrindo !== null} onClick={() => open(m)}>{abrindo === m.id ? 'Baixando…' : 'Continuar'}</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => doExport(m)} title="Baixar arquivo do save">Exportar</button>
                    {confirm === m.id
                      ? <button className="btn btn-danger btn-sm" onClick={async () => { const ok = await apagar(m.id); setConfirm(null); if (!ok) setErro('Não deu para excluir da conta agora. Tente de novo em instantes.'); refresh(); }}>Confirmar</button>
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
