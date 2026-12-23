/** Sobrenome para exibição curta, ignorando sufixos (Jr., Sr., II, III, IV, V). */
export function sobrenome(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  while (partes.length > 1 && /^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(partes[partes.length - 1])) partes.pop();
  return partes[partes.length - 1];
}
