// Quem chega por "Ver detalhes" da tela "Hoje" encontra o mesmo alerta, com a mesma cor na lateral.
// Cor e texto vêm do mesmo cálculo do quadro (getTermometro); o endereço só diz qual é o assunto.
import Link from 'next/link';
import type { Sinal } from '@/lib/compliance/faixas';
import type { CartaoTermometro } from '@/lib/compliance/hoje';
import { Selo } from '@/app/dashboard/fazenda/(modulos)/hoje/Blocos';
import RolarAteAncora from './RolarAteAncora';

/** Lateral colorida do bloco onde está a informação. O "!" vence a borda cinza da classe .cartao. */
export const LATERAL: Record<Sinal, string> = { grave: '!border-l-4 !border-l-red-600', atencao: '!border-l-4 !border-l-orange-500', folgado: '!border-l-4 !border-l-emerald-600', sem_dado: '!border-l-4 !border-l-slate-400' };
/** Fundo claro da linha ou do número procurado. */
export const REALCE: Record<Sinal, string> = { grave: 'bg-red-100', atencao: 'bg-orange-100', folgado: 'bg-emerald-100', sem_dado: 'bg-slate-100' };

export default function AlertaDestaque({ alerta }: { alerta: CartaoTermometro }) {
  return (
    <div className={`mb-3 rounded-md p-3 ${REALCE[alerta.sinal]}`}>
      <RolarAteAncora prefixo="destaque" />
      <div className="flex flex-wrap items-center gap-2">
        <Selo sinal={alerta.sinal} texto={alerta.selo} />
        <span className="mr-auto text-xs text-slate-700">Você veio deste alerta</span>
        <Link href={`/dashboard/fazenda/hoje#alerta-${alerta.assunto}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0B3A4C] underline underline-offset-2">← Voltar ao alerta</Link>
      </div>
      <p className="mt-1 text-sm text-slate-900"><b>{alerta.nome}: {alerta.valor}.</b> {alerta.folga}</p>
      <p className="text-xs text-slate-700">{alerta.regra}</p>
    </div>
  );
}
