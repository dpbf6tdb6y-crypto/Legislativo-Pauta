import type { ReactNode } from 'react';
import { exigir } from '@/lib/financas/auth';

// A situação da coleta mostra mensagens técnicas: só o perfil administrador abre, mesmo pelo endereço direto.
export const dynamic = 'force-dynamic';

export default async function SomenteAdministrador({ children }: { children: ReactNode }) {
  await exigir('chaves', 'Situação da coleta');
  return <>{children}</>;
}
