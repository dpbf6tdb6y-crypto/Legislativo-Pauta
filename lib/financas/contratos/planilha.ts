// Exportação em Excel. Valores vão como número e textos como texto (nunca como fórmula).
import * as XLSX from 'xlsx';

export type Celula = string | number | bigint | Date | null | undefined;
const LIMITE = 32000; // o Excel aceita até 32.767 letras por célula

export function planilha(abas: { nome: string; titulos: string[]; linhas: Celula[][] }[]): Buffer {
  const wb = XLSX.utils.book_new();
  for (const a of abas) {
    const ws = XLSX.utils.aoa_to_sheet([a.titulos, ...a.linhas.map((l) => l.map((v) => (v === null || v === undefined ? '' : typeof v === 'bigint' ? Number(v) / 100 : typeof v === 'string' ? v.slice(0, LIMITE) : v instanceof Date ? v.toISOString().slice(0, 10).split('-').reverse().join('/') : v)))]);
    a.linhas.forEach((l, i) => l.forEach((v, j) => { if (typeof v === 'bigint') ws[XLSX.utils.encode_cell({ r: i + 1, c: j })].z = '#,##0.00'; }));
    ws['!cols'] = a.titulos.map((t) => ({ wch: Math.max(12, Math.min(40, t.length + 4)) }));
    XLSX.utils.book_append_sheet(wb, ws, a.nome.slice(0, 31));
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

export const respostaPlanilha = (b: Buffer, nome: string) => new Response(new Uint8Array(b), {
  headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${nome}.xlsx"`, 'Cache-Control': 'no-store' },
});
