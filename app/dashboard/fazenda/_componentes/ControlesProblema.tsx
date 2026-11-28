// Os controles de decisão e validação de um problema, usados na tela Hoje e no registro da auditoria.
// Mostra só o que o perfil pode fazer na fase atual; o servidor confere de novo.
import {
  acaoConclusaoInformada, acaoDecidir, acaoDesfazerDecisao, acaoDevolver, acaoValidar,
} from '@/app/dashboard/fazenda/(modulos)/problemas-acoes';
import BotaoEnviar from '@/app/dashboard/fazenda/(modulos)/hoje/BotaoEnviar';
import { podeDesfazerDecisao } from '@/lib/compliance/ciclo';
import type { Problema } from '@/lib/compliance/problemas';

export const BOTAO_PRIMARIO = 'inline-flex min-h-11 items-center justify-center rounded-md bg-[#0B3A4C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#146484]';
export const BOTAO_SECUNDARIO = 'inline-flex min-h-11 items-center justify-center rounded-md border border-[#146484] bg-white px-4 py-2 text-sm font-semibold text-[#0B3A4C] hover:bg-sky-50';
const CAMPO = 'campo mt-1 block min-h-11 w-full';
const ROTULO = 'block text-xs font-semibold text-slate-700';

export interface PodeNoProblema { decidir: boolean; validar: boolean }

function Quadro({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <details className="w-full">
      <summary className={`${BOTAO_SECUNDARIO} cursor-pointer list-none`}>{titulo}</summary>
      <div className="mt-2 max-w-xl space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">{children}</div>
    </details>
  );
}

export default function ControlesProblema({ problema: p, pode, secretarias, secretariaSugerida, textoSugerido, prazoSugerido, hoje }: {
  problema: Problema; pode: PodeNoProblema; secretarias: { orgaoCod: string; orgaoNome: string }[];
  secretariaSugerida: string; textoSugerido: string; prazoSugerido: string; hoje: string;
}) {
  const { fase, concluido } = p.estado;
  const chave = <input type="hidden" name="chave" value={p.chave} />;
  if (fase === 'resolvido') return null;

  if (fase === 'levantado' || fase === 'em_analise') {
    if (!pode.decidir) return null;
    return (
      <Quadro titulo="Registrar decisão">
        <form action={acaoDecidir} className="space-y-2">
          {chave}
          <label className={ROTULO}>Decisão
            <textarea name="texto" required rows={3} maxLength={1000} defaultValue={textoSugerido} className={CAMPO} />
          </label>
          <label className={ROTULO}>Secretaria responsável
            <select name="orgaoCod" required defaultValue={secretariaSugerida} className={CAMPO}>
              <option value="" disabled>Escolha a secretaria</option>
              {secretarias.map((s) => <option key={s.orgaoCod} value={s.orgaoCod}>{s.orgaoNome}</option>)}
            </select>
          </label>
          <label className={ROTULO}>Prazo
            <input type="date" name="prazo" required min={hoje} defaultValue={prazoSugerido} className={CAMPO} />
          </label>
          <BotaoEnviar className={BOTAO_PRIMARIO}>Salvar decisão</BotaoEnviar>
        </form>
      </Quadro>
    );
  }

  if (concluido) {
    if (!pode.validar) return <p className="text-sm font-semibold text-slate-700">Aguardando o controlador validar.</p>;
    return (
      <Quadro titulo="Validar a conclusão">
        <form action={acaoValidar} className="space-y-2">
          {chave}
          <label className={ROTULO}>O que comprovou a solução<textarea name="texto" required rows={2} maxLength={1000} className={CAMPO} /></label>
          <BotaoEnviar className={BOTAO_PRIMARIO}>Validar e resolver</BotaoEnviar>
        </form>
        <form action={acaoDevolver} className="space-y-2 border-t border-slate-200 pt-2">
          {chave}
          <label className={ROTULO}>O que falta<textarea name="texto" required rows={2} maxLength={1000} className={CAMPO} /></label>
          <BotaoEnviar className={BOTAO_SECUNDARIO}>Devolver à secretaria</BotaoEnviar>
        </form>
      </Quadro>
    );
  }

  if (!pode.decidir) return null;
  return (
    <div className="flex w-full flex-wrap items-start gap-2">
      {podeDesfazerDecisao(p) && (
        <form action={acaoDesfazerDecisao}>{chave}<BotaoEnviar className={BOTAO_SECUNDARIO}>Desfazer decisão</BotaoEnviar></form>
      )}
      <Quadro titulo="Registrar conclusão informada pela secretaria">
        <form action={acaoConclusaoInformada} className="space-y-2">
          {chave}
          <label className={ROTULO}>O que foi feito<textarea name="texto" required rows={3} maxLength={2000} className={CAMPO} /></label>
          <label className={ROTULO}>Quem informou (nome e cargo)<input name="emNomeDe" className={CAMPO} /></label>
          <BotaoEnviar className={BOTAO_PRIMARIO}>Salvar conclusão</BotaoEnviar>
        </form>
      </Quadro>
    </div>
  );
}
