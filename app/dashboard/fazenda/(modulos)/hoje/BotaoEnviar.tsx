'use client';
import { useFormStatus } from 'react-dom';
import type { ReactNode } from 'react';

/** Botão de formulário que trava enquanto envia, para não repetir o clique. */
export default function BotaoEnviar({ children, className }: { children: ReactNode; className: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} aria-busy={pending} className={`${className} disabled:opacity-60`}>{pending ? 'Enviando…' : children}</button>;
}
