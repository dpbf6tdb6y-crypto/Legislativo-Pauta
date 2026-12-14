#!/usr/bin/env bash
# Rotina diária dos avisos por e-mail: apaga e-mails com mais de 12 meses e avisa os administradores
# 30 dias antes do vencimento. Roda no servidor, dentro do cron (ver LEIA-ME.md desta pasta).
set -euo pipefail
: "${ACOMPANHAMENTO_ROTINA_SECRET:?defina ACOMPANHAMENTO_ROTINA_SECRET}"
curl -fsS -X POST -H "x-rotina-secret: ${ACOMPANHAMENTO_ROTINA_SECRET}" "${SEGOV_URL:-http://127.0.0.1:3002}/api/acompanhamento/rotina"
echo
