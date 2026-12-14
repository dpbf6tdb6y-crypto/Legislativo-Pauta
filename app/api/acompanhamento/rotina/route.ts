import { NextResponse } from "next/server";
import crypto from "crypto";
import { rotinaPrazoAcompanhamento } from "@/lib/acompanhamento";

// Chamada uma vez por dia pelo cron do servidor (scripts/acompanhamento/rotina.sh), sem login de usuário.
// Protegida por segredo: sem ACOMPANHAMENTO_ROTINA_SECRET no ambiente a rota fica desligada.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const segredo = process.env.ACOMPANHAMENTO_ROTINA_SECRET;
  if (!segredo) return NextResponse.json({ error: "Rotina desligada" }, { status: 503 });
  const enviado = req.headers.get("x-rotina-secret") ?? "";
  const a = crypto.createHash("sha256").update(enviado).digest();
  const b = crypto.createHash("sha256").update(segredo).digest();
  if (!crypto.timingSafeEqual(a, b)) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  return NextResponse.json(await rotinaPrazoAcompanhamento());
}
