import { redirect } from 'next/navigation';
import { exigir, podeNaGestao } from '@/lib/financas/auth';
import { PERFIS, veTecnico } from '@/lib/financas/perfis';
import {
  getCobrancas, getConfiancaDados, getDinheiroParado, getParametros, getPrazos30Dias, getResumo, getRiscos, getSecretarias, getTermometro,
} from '@/lib/compliance/hoje';
import { sincronizarRiscos } from '@/lib/compliance/ciclo';
import { diaDe } from '@/lib/compliance/ligacao';
import { BlocoResumo, Cabecalho, Cobrancas, DinheiroParado, Prazos, Riscos, Termometro } from './Blocos';

// Tela inicial do Compliance: o que o Tribunal de Contas veria se auditasse hoje.
// Ela só conversa com a camada de dados em lib/compliance/hoje.ts.
export const dynamic = 'force-dynamic';

export default async function Hoje() {
  const { s, db } = await exigir(null, 'Hoje');
  if (s.perfil === 'secretaria') redirect('/dashboard/fazenda/minha-secretaria');
  const verNumeros = podeNaGestao(s, 'orcamento');
  const tecnico = veTecnico(s.perfil);
  if (!verNumeros && !tecnico) redirect('/dashboard/fazenda/sem-permissao');

  const agora = new Date();
  const confianca = await getConfiancaDados(db, agora);
  const cabecalho = <Cabecalho nome={s.nome} cargo={s.cargo ?? PERFIS[s.perfil]?.nome ?? s.perfil} agora={agora} confianca={confianca} />;

  // o administrador não vê os números financeiros: só a situação dos dados (os detalhes ficam em Situação da coleta)
  if (!verNumeros)
    return (
      <div className="space-y-4 pb-6">
        {cabecalho}
        <p className="cartao text-sm text-slate-700">
          O perfil Administrador não inclui os números financeiros. Os detalhes da atualização dos dados estão em{' '}
          <a href="/dashboard/fazenda/coleta" className="inline-flex min-h-11 items-center font-semibold text-[#146484] underline">Administração · Situação da coleta</a>.
        </p>
      </div>
    );

  const [resumo, termometro, riscos, prazos, parado, cobrancas, secretarias, { parametros }] = await Promise.all([
    getResumo(db, agora), getTermometro(db, agora), getRiscos(db, agora), getPrazos30Dias(db, agora),
    getDinheiroParado(db, agora), getCobrancas(db, agora), getSecretarias(db, agora), getParametros(db),
  ]);

  // cada risco fica registrado com origem, fase e histórico desde a primeira vez em que aparece
  const problemas = await sincronizarRiscos(db, agora, riscos.riscos);

  return (
    <div className="space-y-4 pb-6">
      {cabecalho}
      <BlocoResumo
        frase={resumo.frase}
        atalhos={[
          { rotulo: 'Riscos graves', valor: String(resumo.graves), href: '#riscos' },
          { rotulo: 'Em atenção', valor: String(resumo.atencao), href: resumo.atencao ? '#riscos-atencao' : '#riscos' },
          { rotulo: 'Próximos 30 dias', valor: String(prazos.quantidade), detalhe: 'prazos na agenda', href: '#prazos' },
          { rotulo: 'Dinheiro parado', valor: parado.total, detalhe: `em ${parado.secretarias.length} secretaria${parado.secretarias.length === 1 ? '' : 's'}`, href: '#parado' },
        ]}
      />
      <Termometro cartoes={termometro} />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <Riscos {...riscos} problemas={problemas} secretarias={secretarias} prazoDias={parametros.cobrancaPrazoDias}
            hoje={diaDe(agora)} prazoSugerido={diaDe(new Date(agora.getTime() + parametros.cobrancaPrazoDias * 86400000))}
            pode={{ decidir: podeNaGestao(s, 'auditoria_gerir'), validar: podeNaGestao(s, 'problema_validar') }}
            podeAgir={podeNaGestao(s, 'cobrar')} podeVerRegras={podeNaGestao(s, 'apontamentos')} />
        </div>
        <div className="min-w-0 space-y-4">
          <Prazos itens={prazos.itens} />
          <DinheiroParado d={parado} />
          <Cobrancas c={cobrancas} podeDefinir={podeNaGestao(s, 'auditoria_gerir')} podeVerRegistro={podeNaGestao(s, 'apontamentos')} />
        </div>
      </div>
    </div>
  );
}
