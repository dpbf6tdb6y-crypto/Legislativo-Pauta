// Constantes das ações em lote. Ficam num arquivo SEM nenhum import de código de servidor, porque a tela
// (componente de navegador) também usa: se elas morassem em lib/segov-lote.ts, o navegador puxaria junto
// lib/segov-anexos.ts, que lê arquivos ("fs"), e a montagem do sistema (next build) falha com "Can't resolve 'fs'".
export const STATUS_VALIDOS = ["Aguardando", "Em análise", "Aprovado", "Sancionado", "Promulgado", "Rejeitado", "Arquivado", "Retirado"] as const
export const MAX_LOTE = 200
