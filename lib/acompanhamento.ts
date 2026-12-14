// Aviso por e-mail quando a situação de uma proposição muda.
import { prisma } from "@/lib/prisma"
import { enviarEmail } from "@/lib/gmail"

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
      prisma.segovAcompanhamento.findMany({ where: { segovId } }),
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
