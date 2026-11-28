"use client";
import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import PasswordInput from "../../components/PasswordInput";
import { useToast } from "@/contexts/toast";
import { PERMISSOES } from "@/lib/permissoes";
import { MENUS, acessoDoMenu } from "@/lib/acessos";
import { CARGOS, rotuloCargo } from "@/lib/cargos";

type Usuario = {
  id: string;
  nome: string;
  email: string;
  perfil: string;
  ativo: boolean;
  podeVerIndicacoes: boolean;
  podeCriar: boolean;
  podeEditar: boolean;
  podeExcluir: boolean;
  podeImportar: boolean;
  podeExportar: boolean;
  podeGerenciarVereadores: boolean;
  podeVerAuditoria: boolean;
  acessos?: string | null;
  fluxoResumido?: boolean;
  senhaAreaRestrita?: boolean;
  podeUsarMicrofone?: boolean;
  podeVerConfiguracoes?: boolean;
  gestaoPerfil?: string | null;
  gestaoOrgaoCod?: string;
  cargo?: string | null;
  createdAt: string;
};

// Gestão $$$: perfil nos módulos financeiros (só o Master define)
const PERFIS_GESTAO_ROTULO: [string, string][] = [
  ["", "Sem acesso aos módulos"], ["prefeito", "Prefeito"], ["vice_prefeito", "Vice-Prefeita"], ["assessor_governanca", "Assessor de Governança"], ["controlador", "Controlador"], ["financeiro", "Financeiro"],
  ["rh", "Recursos Humanos"], ["juridico", "Jurídico"], ["auditor", "Auditor"], ["administrador", "Administrador"], ["secretaria", "Secretaria (uma só)"],
];

export default function UsuariosPage() {
  const { data: session } = useSession();
  const toast = useToast();
  const meuId = (session?.user as any)?.id;

  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [modal, setModal] = useState<null | "novo" | Usuario>(null);
  const [erro, setErro] = useState("");
  const [msgReset, setMsgReset] = useState("");
  const [enviandoReset, setEnviandoReset] = useState(false);
  const [salvando, setSalvando] = useState(false);
  // acesso por menu: visualizar / cadastrar (cadastrar implica visualizar)
  const [acc, setAcc] = useState<Record<string, { ver: boolean; cad: boolean }>>({});
  const [fluxoResumido, setFluxoResumido] = useState(false);
  const [senhaAreaRestrita, setSenhaAreaRestrita] = useState(true);
  const [podeUsarMicrofone, setPodeUsarMicrofone] = useState(true);
  const [podeVerConfiguracoes, setPodeVerConfiguracoes] = useState(false);
  const [gestaoPerfil, setGestaoPerfil] = useState("");
  const [gestaoOrgaoCod, setGestaoOrgaoCod] = useState("");
  const souMaster = (session?.user as any)?.perfil === "master";

  async function carregar() {
    setCarregando(true);
    try {
      const r = await fetch("/api/usuarios");
      const d = await r.json();
      if (r.ok) setUsuarios(d);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => { carregar(); }, []);

  const isNovo = modal === "novo";
  const u = isNovo ? null : (modal as Usuario | null);

  function abrirModal(alvo: "novo" | Usuario | null) {
    if (alvo) {
      const inicial: Record<string, { ver: boolean; cad: boolean }> = {};
      for (const m of MENUS) {
        inicial[m.chave] = alvo === "novo"
          ? { ver: m.chave !== "indicacoes", cad: false }
          : acessoDoMenu({ ...(alvo as any), perfil: (alvo as any).perfil === "master" || (alvo as any).perfil === "admin" ? "operador" : (alvo as any).perfil }, m.chave);
      }
      setAcc(inicial);
      setFluxoResumido(alvo === "novo" ? false : !!(alvo as any).fluxoResumido);
      setSenhaAreaRestrita(alvo === "novo" ? true : (alvo as any).senhaAreaRestrita !== false);
      setPodeUsarMicrofone(alvo === "novo" ? true : (alvo as any).podeUsarMicrofone !== false);
      setPodeVerConfiguracoes(alvo === "novo" ? false : (alvo as any).podeVerConfiguracoes === true);
      setGestaoPerfil(alvo === "novo" ? "" : (alvo as any).gestaoPerfil ?? "");
      setGestaoOrgaoCod(alvo === "novo" ? "" : (alvo as any).gestaoOrgaoCod ?? "");
    }
    setModal(alvo);
    setErro("");
    setMsgReset("");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    const fd = new FormData(e.currentTarget);
    const permissoes = Object.fromEntries(PERMISSOES.map(p => [p.chave, fd.get(p.chave) === "on"]));

    try {
      if (isNovo) {
        const r = await fetch("/api/usuarios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nome: fd.get("nome"),
            email: fd.get("email"),
            perfil: fd.get("perfil"),
            cargo: fd.get("cargo"),
            senha: fd.get("senha"),
            podeVerIndicacoes: !!(acc.indicacoes?.ver || acc.indicacoes?.cad),
            acessos: acc,
            fluxoResumido,
            senhaAreaRestrita,
            podeUsarMicrofone,
            podeVerConfiguracoes,
            ...(souMaster ? { gestaoPerfil: gestaoPerfil || null, gestaoOrgaoCod } : {}),
            ...permissoes,
          }),
        });
        const d = await r.json();
        if (!r.ok) { setErro(d.error ?? "Erro ao criar usuário"); return; }
      } else if (u) {
        const r = await fetch(`/api/usuarios/${u.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nome: fd.get("nome"),
            perfil: fd.get("perfil"),
            cargo: fd.get("cargo"),
            ativo: fd.get("ativo") === "true",
            novaSenha: fd.get("novaSenha") || undefined,
            podeVerIndicacoes: !!(acc.indicacoes?.ver || acc.indicacoes?.cad),
            acessos: acc,
            fluxoResumido,
            senhaAreaRestrita,
            podeUsarMicrofone,
            podeVerConfiguracoes,
            ...(souMaster ? { gestaoPerfil: gestaoPerfil || null, gestaoOrgaoCod } : {}),
            ...permissoes,
          }),
        });
        const d = await r.json();
        if (!r.ok) { setErro(d.error ?? "Erro ao atualizar usuário"); return; }
      }
      abrirModal(null);
      carregar();
    } finally {
      setSalvando(false);
    }
  }

  async function handleExcluir(id: string) {
    if (!confirm("Excluir este usuário?")) return;
    const r = await fetch(`/api/usuarios/${id}`, { method: "DELETE" });
    const d = await r.json();
    if (!r.ok) { toast.error(d.error ?? "Erro ao excluir"); return; }
    carregar();
  }

  async function handleEnviarReset(id: string) {
    setEnviandoReset(true);
    setMsgReset("");
    setErro("");
    try {
      const r = await fetch(`/api/usuarios/${id}/reset-senha`, { method: "POST" });
      const d = await r.json();
      if (!r.ok) { setErro(d.error ?? "Erro ao enviar e-mail"); return; }
      setMsgReset(d.message);
    } finally {
      setEnviandoReset(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto pb-8">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Usuários</h1>
          <p className="text-sm text-gray-500">{usuarios.length} usuário(s) cadastrado(s)</p>
        </div>
        <button onClick={() => abrirModal("novo")}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white transition hover:opacity-90"
          style={{ background: "linear-gradient(135deg, #f97316 0%, #a855f7 100%)" }}>
          + Novo Usuário
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Nome</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">E-mail</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Perfil</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {carregando ? (
              <tr><td colSpan={5} className="text-center py-8 text-gray-400">Carregando...</td></tr>
            ) : usuarios.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-8 text-gray-400">Nenhum usuário cadastrado.</td></tr>
            ) : usuarios.map(item => (
              <tr key={item.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-700">{item.nome}</td>
                <td className="px-4 py-3 text-gray-500">{item.email}</td>
                <td className="px-4 py-3">
                  <span className={`inline-block text-xs font-semibold px-2 py-1 rounded-full border ${
                    item.perfil === "master"
                      ? "bg-orange-50 text-orange-700 border-orange-200"
                      : item.perfil === "admin"
                      ? "bg-purple-50 text-purple-700 border-purple-200"
                      : item.perfil === "leitor"
                      ? "bg-blue-50 text-blue-700 border-blue-200"
                      : "bg-gray-100 text-gray-600 border-gray-200"
                  }`}>
                    {item.perfil === "master" ? "👑 Master" : item.perfil === "admin" ? "Administrador" : item.perfil === "leitor" ? "👁️ Leitor" : "Operador"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full border ${
                    item.ativo ? "bg-green-50 text-green-700 border-green-200" : "bg-gray-100 text-gray-500 border-gray-200"
                  }`}>
                    {item.ativo ? "Ativo" : "Inativo"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button onClick={() => abrirModal(item)} className="text-xs font-semibold text-blue-600 hover:text-blue-800">
                      Editar
                    </button>
                    {item.id !== meuId && item.perfil !== "master" && (
                      <button onClick={() => handleExcluir(item.id)} className="text-xs font-semibold text-red-600 hover:text-red-800">
                        Excluir
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl p-5 max-h-[94vh] overflow-y-auto">
            <h2 className="text-base font-bold text-gray-800 mb-3">
              {isNovo ? "Novo Usuário" : `Editar: ${u?.nome}`}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-0.5">
                    Nome Completo <span className="text-red-400">*</span>
                  </label>
                  <input name="nome" required defaultValue={u?.nome ?? ""}
                    className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400/40" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-0.5">
                    E-mail {isNovo && <span className="text-red-400">*</span>}
                  </label>
                  <input name="email" type="email" required={isNovo} disabled={!isNovo} defaultValue={u?.email ?? ""}
                    className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400/40 disabled:bg-gray-50 disabled:text-gray-500" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-0.5">Perfil</label>
                  <select name="perfil" defaultValue={u?.perfil ?? "operador"}
                    className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400/40 bg-white text-gray-800">
                    {u?.perfil === "master" && <option value="master">👑 Master</option>}
                    <option value="admin">Administrador</option>
                    <option value="operador">Operador</option>
                    <option value="leitor">Leitor (somente leitura)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="usuario-cargo" className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-0.5">Cargo no gabinete</label>
                  <select id="usuario-cargo" name="cargo" defaultValue={u?.cargo ?? ""} title="Usado na aba Governança. Não muda permissões."
                    className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400/40 bg-white text-gray-800">
                    <option value="">Sem cargo</option>
                    {CARGOS.map(c => <option key={c} value={c}>{rotuloCargo(c)}</option>)}
                  </select>
                </div>
                {!isNovo && (
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-0.5">Status</label>
                    <select name="ativo" defaultValue={u?.ativo ? "true" : "false"}
                      className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400/40 bg-white text-gray-800">
                      <option value="true">Ativo</option>
                      <option value="false">Inativo</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-0.5">Acesso aos menus</label>
                <p className="text-[11px] text-gray-400 mb-1">
                  <b>Visualizar</b>: a pessoa vê o menu e consulta, sem botões de cadastro. <b>Cadastrar</b>: também cria e edita.
                  Master e Administrador têm acesso total.
                </p>
                <label className="flex items-center gap-2 mb-2 px-3 py-2 rounded-lg border border-purple-200 bg-purple-50 text-sm text-purple-900 cursor-pointer">
                  <input type="checkbox" checked={podeVerConfiguracoes} onChange={e => setPodeVerConfiguracoes(e.target.checked)}
                    className="w-4 h-4 accent-purple-600" />
                  <span><b>⚙️ Autorizar acesso a Configurações</b> — pede a senha de login ao entrar. O Master sempre tem acesso.</span>
                </label>
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <div className="grid grid-cols-[1fr_80px_80px] bg-gray-50 text-[10px] font-semibold text-gray-500 uppercase tracking-wide px-3 py-1">
                    <span>Menu</span><span className="text-center">Visualizar</span><span className="text-center">Cadastrar</span>
                  </div>
                  {MENUS.map(m => {
                    const a = acc[m.chave] ?? { ver: false, cad: false };
                    return (
                      <div key={m.chave} className="border-t border-gray-100 px-3 py-0.5">
                        <div className="grid grid-cols-[1fr_80px_80px] items-center">
                          <span className="text-[13px] text-gray-700">{m.chave === "indicacoes" ? "🔒 " : ""}{m.label}</span>
                          <label className="flex justify-center">
                            <input type="checkbox" checked={a.ver || a.cad}
                              onChange={e => setAcc(s => ({ ...s, [m.chave]: { ver: e.target.checked, cad: e.target.checked ? s[m.chave]?.cad ?? false : false } }))}
                              className="w-3.5 h-3.5 accent-purple-600" />
                          </label>
                          <label className="flex justify-center">
                            <input type="checkbox" checked={a.cad}
                              onChange={e => setAcc(s => ({ ...s, [m.chave]: { ver: e.target.checked ? true : s[m.chave]?.ver ?? false, cad: e.target.checked } }))}
                              className="w-4 h-4 accent-purple-600" />
                          </label>
                        </div>
                        {m.chave === "proposicoes" && (a.ver || a.cad) && (
                          <label className="flex items-center gap-2 mt-1 ml-1 text-xs text-gray-600 cursor-pointer">
                            <input type="checkbox" checked={fluxoResumido} onChange={e => setFluxoResumido(e.target.checked)}
                              className="w-3.5 h-3.5 accent-purple-600" />
                            Mostrar só o fluxo resumido (sem a opção de ver o detalhado)
                          </label>
                        )}
                        {m.chave === "gestao" && (
                          <label className="flex items-center gap-2 mt-1 ml-1 text-xs text-gray-600 cursor-pointer">
                            <input type="checkbox" checked={podeUsarMicrofone} onChange={e => setPodeUsarMicrofone(e.target.checked)}
                              className="w-3.5 h-3.5 accent-purple-600" />
                            🎤 Pode usar a pesquisa por pergunta e o microfone (voz) no painel anterior do Compliance
                          </label>
                        )}
                        {m.chave === "gestao" && (a.ver || a.cad) && (
                          <div className="mt-1 ml-1 mb-1 text-xs text-gray-600 flex flex-wrap items-center gap-2">
                            <span>Perfil no Compliance:</span>
                            <select value={gestaoPerfil} onChange={e => setGestaoPerfil(e.target.value)} disabled={!souMaster}
                              className="border border-gray-300 rounded px-1.5 py-0.5 text-xs disabled:bg-gray-100">
                              {PERFIS_GESTAO_ROTULO.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
                            </select>
                            {gestaoPerfil === "secretaria" && (
                              <input value={gestaoOrgaoCod} onChange={e => setGestaoOrgaoCod(e.target.value.replace(/\D/g, "").slice(0, 6))} disabled={!souMaster}
                                placeholder="código da secretaria" className="border border-gray-300 rounded px-1.5 py-0.5 text-xs w-36 disabled:bg-gray-100" />
                            )}
                            {!souMaster && <span className="text-gray-400">(só o Master altera)</span>}
                          </div>
                        )}
                        {m.chave === "indicacoes" && (a.ver || a.cad) && (
                          <label className="flex items-center gap-2 mt-1 ml-1 text-xs text-amber-800 cursor-pointer">
                            <input type="checkbox" checked={senhaAreaRestrita} onChange={e => setSenhaAreaRestrita(e.target.checked)}
                              className="w-3.5 h-3.5 accent-amber-600" />
                            Pedir a senha de novo ao entrar na área restrita (dados sigilosos)
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-0.5">Outras permissões</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {PERMISSOES.filter(p => p.chave !== "podeCriar" && p.chave !== "podeEditar").map(p => (
                    <label key={p.chave} title={p.descricao}
                      className="flex items-center gap-2 border border-gray-200 rounded-lg px-2.5 py-1 cursor-pointer hover:bg-gray-50">
                      <input type="checkbox" name={p.chave} defaultChecked={(u as any)?.[p.chave] ?? true}
                        className="w-4 h-4 accent-purple-600" />
                      <span className="text-xs text-gray-700">{p.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                  {isNovo ? "Senha" : "Redefinir Senha"} {isNovo && <span className="text-red-400">*</span>}
                  <span className="text-gray-400 font-normal normal-case ml-1">(mín. 6 car.)</span>
                </label>
                <div className="flex gap-2">
                  <PasswordInput name={isNovo ? "senha" : "novaSenha"}
                    required={isNovo}
                    placeholder={isNovo ? "Mínimo 6 caracteres" : "Deixe em branco para não alterar"}
                    wrapperClassName="flex-1"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400/40" />
                  {!isNovo && u && (
                    <button type="button"
                      onClick={() => handleEnviarReset(u.id)}
                      disabled={enviandoReset}
                      className="whitespace-nowrap bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold px-3 rounded-lg transition-colors disabled:opacity-50">
                      {enviandoReset ? "Enviando..." : "✉️ Enviar e-mail para redefinir senha"}
                    </button>
                  )}
                </div>
                {msgReset && <p className="text-green-600 text-xs mt-1">{msgReset}</p>}
              </div>

              {erro && (
                <p className="text-red-600 text-xs bg-red-50 border border-red-200 px-3 py-2 rounded-lg">{erro}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => abrirModal(null)}
                  className="border border-gray-300 text-gray-600 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors">
                  Cancelar
                </button>
                <button type="submit" disabled={salvando}
                  className="text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
                  style={{ background: "linear-gradient(135deg, #f97316 0%, #a855f7 100%)" }}>
                  {salvando ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
