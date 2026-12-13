#!/bin/bash
# Publica a versão da main no servidor (VPS, Docker). Quem chama:
#   - o serviço segov-deploy-webhook (scripts/deploy/segov-deploy-webhook.py), a pedido do GitHub Actions
#     depois que os testes passam (o commit chega como 1º argumento);
#   - uma pessoa no servidor: bash /app-segov/scripts/deploy/publicar.sh   (publica a main atual)
#
# Ordem: conferências → cópia do banco → guarda a versão no ar → baixa o código → monta → reinicia → confere.
# Se a montagem falhar, o sistema no ar não é tocado. Se a versão nova não responder, volta a anterior.
# O BANCO NUNCA é restaurado sozinho: a cópia fica guardada para uma decisão manual.
#
# O repositório é público, e a saída deste script aparece no GitHub. Por isso ela traz só o andamento;
# o detalhe (git, Docker, registros do sistema) fica no servidor, em ARQUIVO_LOG.
set -uo pipefail

# Tudo dentro de funções: o bash lê o arquivo inteiro antes de executar, e o "git merge" abaixo
# pode trocar este próprio arquivo durante a execução.

diz() { echo "$*" 2>/dev/null; echo "$(date '+%F %T') $*" >> "$ARQUIVO_LOG"; }
falha() { diz "ERRO: $*"; diz "Detalhes no servidor: $ARQUIVO_LOG"; exit 1; }

responde() {
  local i
  for ((i = 0; i < TENTATIVAS; i++)); do
    curl -fsS -m 5 "$URL_SAUDE" > /dev/null 2>&1 && return 0
    sleep "$ESPERA"
  done
  return 1
}

copiar_banco() {
  local arq="$DIR_COPIAS/publicacao-$(date +%F-%H%M%S).dump"
  mkdir -p "$DIR_COPIAS" && chmod 700 "$DIR_COPIAS" || return 1
  docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
    < /dev/null > "$arq" 2>> "$ARQUIVO_LOG" || { rm -f "$arq"; return 1; }
  # cópia vazia ou ilegível não serve (isto confere o índice do arquivo, não substitui um teste de restauração)
  [ -s "$arq" ] && docker compose exec -T db pg_restore --list < "$arq" > /dev/null 2>> "$ARQUIVO_LOG" \
    || { rm -f "$arq"; return 1; }
  diz "Cópia do banco guardada no servidor: $(basename "$arq")"
  # mantém as últimas cópias feitas por este script; outras cópias da pasta não são apagadas
  ls -1t "$DIR_COPIAS"/publicacao-*.dump | tail -n +"$((MANTER_COPIAS + 1))" | while read -r velha; do rm -f -- "$velha"; done
}

voltar_codigo() { git reset --keep "$1" >> "$ARQUIVO_LOG" 2>&1 || diz "AVISO: não consegui voltar o código para a versão anterior"; }

principal() {
  APP_DIR="${SEGOV_DIR:-/app-segov}"
  DIR_COPIAS="${SEGOV_COPIAS:-$HOME/backups-segov}"
  ARQUIVO_LOG="${SEGOV_LOG:-$HOME/segov-publicacao.log}"
  URL_SAUDE="${SEGOV_URL_SAUDE:-http://127.0.0.1:3002/api/health}"
  TRAVA="${SEGOV_TRAVA:-/tmp/segov-publicar.lock}"
  TENTATIVAS="${SEGOV_TENTATIVAS:-36}"
  ESPERA="${SEGOV_ESPERA:-5}"
  MINIMO_LIVRE_GB="${SEGOV_MINIMO_LIVRE_GB:-5}"
  MANTER_COPIAS=10
  umask 077
  trap '' HUP PIPE # queda da conexão não interrompe a publicação no meio

  local pedido="${SSH_ORIGINAL_COMMAND:-${1:-}}"
  if [ -n "$pedido" ] && ! [[ "$pedido" =~ ^[0-9a-f]{40}$ ]]; then
    falha "pedido recusado: informe só o identificador completo do commit"
  fi

  exec 9> "$TRAVA"
  flock -w 900 9 || falha "outra publicação ainda está em andamento"

  cd "$APP_DIR" || falha "pasta do sistema não encontrada"
  echo "===== $(date '+%F %T') =====" >> "$ARQUIVO_LOG"

  [ "$(git branch --show-current)" = "main" ] || falha "o servidor não está na main"
  git fetch --quiet origin main >> "$ARQUIVO_LOG" 2>&1 || falha "não consegui baixar o código do GitHub"
  local alvo="${pedido:-$(git rev-parse origin/main)}"
  git merge-base --is-ancestor "$alvo" origin/main >> "$ARQUIVO_LOG" 2>&1 || falha "o commit pedido não está na main"

  local livre
  livre=$(df -Pk "$APP_DIR" | awk 'NR==2 { print int($4 / 1048576) }')
  [ "$livre" -ge "$MINIMO_LIVRE_GB" ] || falha "pouco espaço em disco (${livre} GB livres, mínimo ${MINIMO_LIVRE_GB})"

  diz "Copiando o banco..."
  copiar_banco || falha "a cópia do banco falhou; nada foi publicado"

  # guarda a imagem que está rodando agora (e não só a etiqueta "producao")
  local conteiner imagem
  conteiner=$(docker compose ps -q app 2>> "$ARQUIVO_LOG")
  [ -n "$conteiner" ] || falha "o sistema não está no ar; publique manualmente e confira o motivo"
  imagem=$(docker inspect --format '{{.Image}}' "$conteiner" 2>> "$ARQUIVO_LOG")
  docker tag "$imagem" segov-app:anterior >> "$ARQUIVO_LOG" 2>&1 || falha "não consegui guardar a versão que está no ar"

  local antes
  antes=$(git rev-parse HEAD)
  # se o servidor já passou deste commit (publicação mais nova ou "git pull" manual), monta o que está no disco
  if ! git merge-base --is-ancestor "$alvo" HEAD; then
    git merge --ff-only "$alvo" >> "$ARQUIVO_LOG" 2>&1 || falha "o código do servidor divergiu da main (há alteração local?)"
  fi

  diz "Montando a versão $(git rev-parse --short HEAD) (o sistema continua no ar)..."
  if ! docker compose build app >> "$ARQUIVO_LOG" 2>&1; then
    voltar_codigo "$antes"
    falha "a montagem falhou; o sistema no ar não foi alterado"
  fi

  diz "Reiniciando o sistema..."
  if docker compose up -d app >> "$ARQUIVO_LOG" 2>&1 && responde; then
    diz "Publicado: $(git rev-parse --short HEAD)"
    return 0
  fi

  diz "A versão nova não respondeu. Voltando para a anterior..."
  docker compose logs --tail 200 app >> "$ARQUIVO_LOG" 2>&1
  voltar_codigo "$antes"
  docker tag segov-app:anterior segov-app:producao >> "$ARQUIVO_LOG" 2>&1
  if docker compose up -d --no-build app >> "$ARQUIVO_LOG" 2>&1 && responde; then
    falha "publicação desfeita; a versão anterior está no ar. O banco não foi restaurado"
  fi
  falha "O SISTEMA PODE ESTAR FORA DO AR: a versão anterior também não respondeu. Não apague a cópia do banco"
}

principal "$@"
exit $?
