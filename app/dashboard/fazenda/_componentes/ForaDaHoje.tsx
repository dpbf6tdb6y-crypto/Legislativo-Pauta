'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Mostra o conteúdo em todas as telas do Compliance, menos na "Hoje" (que tem o próprio cabeçalho). */
export default function ForaDaHoje({ children }: { children: ReactNode }) {
  return usePathname() === '/dashboard/fazenda/hoje' ? null : <>{children}</>;
}
