import Link from 'next/link';
import { BASE, momento } from './ContratosBase';

const TIPO: Record<string, string> = { novo: 'Novo', alterado: 'Alterado', sumiu: 'Saiu da fonte', voltou: 'Voltou' };
const FONTE: Record<string, string> = { portal: 'Portal da Transparência', pncp: 'PNCP', regras: 'Regras de conferência', pessoa: 'Decisão de uma pessoa' };
interface Linha { id: number; identificadaEm: Date; coletaId: number | null; fonte: string; entidade: string; contratoId: number | null; tipo: string; campo: string; anterior: string; novo: string; evidencia: string }

export default function TabelaHistorico({ linhas, contratos }: { linhas: Linha[]; contratos?: Map<number, string> }) {
  if (!linhas.length) return <div className="cartao text-sm text-slate-500">Nenhuma mudança registrada.</div>;
  return (
    <div className="cartao overflow-x-auto p-0"><table className="tabela !text-xs min-w-[800px]">
      <thead><tr><th>Percebida em</th>{contratos && <th>Contrato</th>}<th>Mudança</th><th>Antes</th><th>Depois</th><th>Fonte e evidência</th></tr></thead>
      <tbody>{linhas.map((l) => (
        <tr key={l.id}><td className="whitespace-nowrap">{momento(l.identificadaEm)}</td>
          {contratos && <td>{l.contratoId ? <Link className="text-emerald-700 hover:underline" href={`${BASE}/${l.contratoId}`}>{contratos.get(l.contratoId) ?? l.contratoId}</Link> : '—'}</td>}
          <td>{TIPO[l.tipo] ?? l.tipo}: {l.campo || l.entidade}</td><td className="break-words">{l.anterior || '—'}</td><td className="break-words">{l.novo || '—'}</td>
          <td className="text-slate-500">{FONTE[l.fonte] ?? l.fonte}{l.coletaId ? `, coleta ${l.coletaId}` : ''}<div>{l.evidencia}</div></td></tr>))}</tbody>
    </table></div>
  );
}
