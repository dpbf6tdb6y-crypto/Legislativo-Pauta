import { prisma } from "@/lib/prisma";

// Link do e-mail de aviso, sem login. O GET só mostra o botão (leitores de e-mail abrem links sozinhos);
// quem cancela de fato é o POST.
export const dynamic = "force-dynamic";

const pagina = (corpo: string) => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <body style="font-family:sans-serif;max-width:420px;margin:48px auto;padding:0 16px;color:#374151">${corpo}</body>`,
  { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
);

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const i = token ? await prisma.segovAcompanhamento.findUnique({ where: { token }, include: { segov: { select: { tipo: true, numero: true, ano: true } } } }) : null;
  if (!i) return pagina("<p>Este link não vale mais. Você já deixou de acompanhar esta proposição.</p>");
  const ref = `${i.segov.tipo} ${i.segov.numero}/${i.segov.ano}`.replace(/[<>&"]/g, "");
  return pagina(`<h3>Deixar de acompanhar</h3><p>Parar de receber avisos sobre <b>${ref}</b>?</p>
    <form method="post"><input type="hidden" name="token" value="${i.token}">
    <button style="background:#8B0000;color:#fff;border:0;padding:10px 20px;border-radius:8px;font-weight:bold">Deixar de acompanhar</button></form>`);
}

export async function POST(req: Request) {
  const form = await req.formData();
  const token = String(form.get("token") ?? "");
  if (token) await prisma.segovAcompanhamento.deleteMany({ where: { token } });
  return pagina("<h3>Pronto</h3><p>Você não receberá mais avisos sobre esta proposição.</p>");
}
