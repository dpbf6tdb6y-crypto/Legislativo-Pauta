// Aviso por e-mail quando a situação de uma proposição muda.
import { prisma } from "@/lib/prisma"
import { enviarEmail } from "@/lib/gmail"
import { classificar, DIAS_AVISO } from "@/lib/acompanhamento-prazo"

export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

export function montarAviso(p: {
  tipo: string; numero: string; ano: number; ementa: string; statusAnterior: string; statusNovo: string; linkSair: string
}) {
  const ref = `${p.tipo} ${p.numero}/${p.ano}`
  return {
    subject: `${ref}: situação mudou para ${p.statusNovo}`,
    html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
      <h3 style="color:#8B0000;margin:0 0 8px">Câmara Municipal de Nova Lima</h3>
      <p><strong>${esc(ref)}</strong></p>
      <p style="color:#374151">${esc(p.ementa.slice(0, 400))}</p>
      <p>Situação: ${esc(p.statusAnterior)} → <strong>${esc(p.statusNovo)}</strong></p>
      <p style="color:#94a3b8;font-size:12px">Você recebe este aviso porque pediu para acompanhar esta proposição.
      <a href="${esc(p.linkSair)}">Deixar de acompanhar</a></p></div>`,
  }
}

/** Avisa quem acompanha. Nunca lança erro: falha de e-mail não pode travar a gravação da proposição. */
export async function avisarMudancaStatus(segovId: string, statusAnterior: string, statusNovo: string) {
  if (!statusNovo || statusAnterior === statusNovo) return
  try {
    const [p, inscritos] = await Promise.all([
      prisma.segov.findUnique({ where: { id: segovId }, select: { tipo: true, numero: true, ano: true, ementa: true } }),
      prisma.segovAcompanhamento.findMany({ where: { segovId, venceEm: { gt: new Date() } } }),
    ])
    if (!p) return
    const base = process.env.NEXTAUTH_URL || "http://localhost:3000"
    for (const i of inscritos) {
      const aviso = montarAviso({ ...p, statusAnterior, statusNovo, linkSair: `${base}/api/acompanhamento/sair?token=${i.token}` })
      try { await enviarEmail({ to: i.email, subject: aviso.subject, html: aviso.html }) } catch (e) { console.error("aviso de acompanhamento falhou", e) }
    }
  } catch (e) {
    console.error("aviso de acompanhamento falhou", e)
  }
}

export type ResumoRotina = { apagados: number; avisados: number; administradores: number; pendentes: number }

/**
 * Rotina diária: apaga e-mails vencidos (12 meses) e avisa os administradores dos que vencem em até 30 dias.
 * O aviso só é marcado como feito depois de enviado; se falhar, tenta de novo no dia seguinte.
 */
export async function rotinaPrazoAcompanhamento(agora = new Date()): Promise<ResumoRotina> {
  const todos = await prisma.segovAcompanhamento.findMany({
    select: { id: true, email: true, venceEm: true, avisadoEm: true, segov: { select: { tipo: true, numero: true, ano: true } } },
  })
  const { vencidos, aAvisar } = classificar(todos, agora)

  if (vencidos.length) await prisma.segovAcompanhamento.deleteMany({ where: { id: { in: vencidos.map(v => v.id) } } })

  const resumo: ResumoRotina = { apagados: vencidos.length, avisados: 0, administradores: 0, pendentes: aAvisar.length }
  if (aAvisar.length === 0) return resumo

  const admins = await prisma.user.findMany({ where: { ativo: true, perfil: { in: ["master", "admin"] } }, select: { email: true } })
  resumo.administradores = admins.length
  if (admins.length === 0) return resumo

  const ids = new Set(aAvisar.map(a => a.id))
  const linhas = todos.filter(t => ids.has(t.id)).sort((a, b) => a.venceEm.getTime() - b.venceEm.getTime())
    .map(t => `<li>${esc(`${t.segov.tipo} ${t.segov.numero}/${t.segov.ano}`)}: ${esc(t.email)} (vence em ${t.venceEm.toLocaleDateString("pt-BR", { timeZone: "UTC" })})</li>`).join("")
  const base = process.env.NEXTAUTH_URL || "http://localhost:3000"
  const html = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px">
    <h3 style="color:#8B0000;margin:0 0 8px">Câmara Municipal de Nova Lima</h3>
    <p>Estes e-mails de acompanhamento de proposições serão apagados em até ${DIAS_AVISO} dias, pelo prazo de guarda de 12 meses:</p>
    <ul>${linhas}</ul>
    <p>Para guardar por mais 12 meses, abra a proposição em <a href="${esc(base)}/dashboard/segov">${esc(base)}/dashboard/segov</a>, vá em "Avisos por e-mail" e use "Renovar 12 meses". Sem renovação, o e-mail é apagado no vencimento.</p></div>`

  let enviou = false
  for (const a of admins) {
    try { await enviarEmail({ to: a.email, subject: `Avisos por e-mail: ${aAvisar.length} cadastro(s) vencem em até ${DIAS_AVISO} dias`, html }); enviou = true }
    catch (e) { console.error("aviso de vencimento falhou", e) }
  }
  if (enviou) {
    await prisma.segovAcompanhamento.updateMany({ where: { id: { in: aAvisar.map(a => a.id) } }, data: { avisadoEm: agora } })
    resumo.avisados = aAvisar.length
  }
  return resumo
}
