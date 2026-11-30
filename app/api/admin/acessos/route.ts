// GET /api/admin/acessos: registro de acessos em JSON, só para Master e Administrador logados.
// Filtros opcionais: ?usuario= (parte do nome ou do e-mail) &de=AAAA-MM-DD &ate=AAAA-MM-DD &limite=
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { consultarAcessos, lerFiltros } from '@/lib/registroAcessos/consulta';

export const dynamic = 'force-dynamic';

const responder = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });

export async function GET(req: Request) {
  const sessao = await getServerSession(authOptions);
  const id = (sessao?.user as { id?: string } | undefined)?.id;
  // o cadastro vale mais que a sessão: perfil rebaixado ou usuário desativado perde o acesso na hora
  const usuario = id ? await prisma.user.findUnique({ where: { id }, select: { perfil: true, ativo: true } }) : null;
  if (!usuario?.ativo || (usuario.perfil !== 'master' && usuario.perfil !== 'admin')) {
    return responder({ erro: 'Acesso restrito a administradores logados.' }, 403);
  }

  const lido = lerFiltros(new URL(req.url).searchParams);
  if ('erro' in lido) return responder({ erro: lido.erro }, 400);

  try {
    return responder(await consultarAcessos(lido.filtros));
  } catch (e) {
    console.error('[registro de acessos] falha na leitura:', (e as { code?: string }).code || (e as Error).name);
    return responder({ erro: 'Não foi possível ler o registro de acessos.' }, 500);
  }
}
