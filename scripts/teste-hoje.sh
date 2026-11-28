#!/usr/bin/env bash
# Teste ISOLADO da tela "Hoje" na VPS, com uma cópia do banco. Roda no SERVIDOR, como root.
#   bash teste-hoje.sh preparar | conferir | apagar
# O que NÃO faz: não altera /app-segov, não toca na imagem nem no contêiner da produção,
# não escreve no banco da produção (só lê, com pg_dump) e não grava a cópia em arquivo.
# O que usa em comum com a produção: o mesmo servidor PostgreSQL (cria um banco e um usuário de teste).
set -Eeuo pipefail

PROD=/app-segov
BASE=/root/teste-segov
PACOTE=/root/segov-teste-hoje.tar.gz
IMAGEM=segov-app:teste-hoje
NOME=segov-teste-hoje
BANCO=segov_teste_hoje
PAPEL=segov_teste
PORTA=3003

falhar() { echo "RESULTADO: FALHOU - $*"; exit 1; }
trap 'echo "RESULTADO: FALHOU na linha $LINENO. Veja as linhas acima. Para limpar: bash /root/teste-hoje.sh apagar"' ERR

dc() { (cd "$PROD" && docker compose "$@"); }
# SQL pela entrada padrão (assim a senha de teste não aparece na lista de processos)
sql_prod() { dc exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAq' <<<"$1"; }
sql_teste() { dc exec -T db sh -c "psql -v ON_ERROR_STOP=1 -U \"\$POSTGRES_USER\" -d $BANCO -tAq" <<<"$1"; }
saude() { curl -fsS -m 5 "http://127.0.0.1:$1/api/health" >/dev/null 2>&1; }

preparar() {
  [ -d "$PROD" ] || falhar "não achei a pasta $PROD"
  [ -f "$PACOTE" ] || falhar "não achei $PACOTE (envie o pacote para /root)"
  saude 3002 || falhar "a produção não respondeu em 127.0.0.1:3002; não vou começar o teste"
  [ "$(sql_prod "select count(*) from pg_database where datname='$BANCO'")" = 0 ] || falhar "o banco de teste já existe; rode: apagar"
  [ "$(sql_prod "select count(*) from pg_roles where rolname='$PAPEL'")" = 0 ] || falhar "o usuário de teste já existe; rode: apagar"
  [ -z "$(docker ps -aq -f "name=^${NOME}$")" ] || falhar "o contêiner de teste já existe; rode: apagar"
  if ss -ltn | grep -q ":$PORTA "; then falhar "a porta $PORTA já está em uso"; fi

  local disco memoria
  disco=$(df --output=avail -BG / | tail -1 | tr -dc '0-9')
  memoria=$(awk '/MemAvailable|SwapFree/ {t+=$2} END {print int(t/1024)}' /proc/meminfo)
  echo "Livre: ${disco} GB de disco, ${memoria} MB de memória (com swap)."
  [ "$disco" -ge 8 ] || falhar "menos de 8 GB livres no disco"
  [ "$memoria" -ge 2500 ] || falhar "menos de 2500 MB de memória livre: montar o sistema poderia derrubar a produção"

  echo "== 1/4 Montando o sistema de teste (demora alguns minutos)"
  rm -rf "$BASE"; mkdir -p "$BASE/codigo"; chmod 700 "$BASE"
  tar -xzf "$PACOTE" -C "$BASE/codigo"
  (cd "$BASE/codigo" && docker build -f docker/Dockerfile -t "$IMAGEM" .)
  saude 3002 || falhar "a produção parou de responder durante a montagem"

  echo "== 2/4 Copiando o banco (de dentro do servidor, sem arquivo)"
  local senha
  senha=$(openssl rand -hex 24)
  sql_prod "create role $PAPEL login password '$senha';"
  sql_prod "create database $BANCO owner $PAPEL;"
  dc exec -T db sh -c "set -o pipefail; pg_dump -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Fc | pg_restore -U \"\$POSTGRES_USER\" -d $BANCO --no-owner --no-privileges --role=$PAPEL --exit-on-error"

  # trava: o usuário de teste não pode ler nem gravar nas tabelas da produção
  local pode
  pode=$(sql_prod "select count(*) from pg_tables where schemaname='public' and has_table_privilege('$PAPEL', format('%I.%I', schemaname, tablename), 'select,insert,update,delete')")
  [ "$pode" = 0 ] || falhar "o usuário de teste teria acesso a $pode tabela(s) da produção; não vou ligar o teste"

  echo "== 3/4 Ligando o sistema de teste (ao ligar, ele aplica as mudanças no banco DE TESTE)"
  local rede
  rede=$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{println $k}}{{end}}' "$(dc ps -q db)" | head -1)
  # só o necessário: sem as chaves de e-mail, Google e Azure da produção
  (umask 077; cat >"$BASE/teste.env" <<EOF
DATABASE_URL=postgresql://$PAPEL:$senha@db:5432/$BANCO
DIRECT_URL=postgresql://$PAPEL:$senha@db:5432/$BANCO
NEXTAUTH_SECRET=$(openssl rand -hex 32)
NEXTAUTH_URL=http://localhost:$PORTA
FIN_DADOS_DIR=/tmp/dados
EOF
  )
  docker run -d --name "$NOME" --network "$rede" --env-file "$BASE/teste.env" --memory 768m -p "127.0.0.1:$PORTA:3000" "$IMAGEM" >/dev/null

  local i
  for i in $(seq 1 60); do
    saude "$PORTA" && break
    sleep 3
  done
  if ! saude "$PORTA"; then
    docker logs --tail 40 "$NOME"
    falhar "o sistema de teste não ligou"
  fi

  echo "== 4/4 Conferindo"
  local aplicadas
  aplicadas=$(sql_teste "select count(*) from _prisma_migrations where migration_name in ('20261128_compliance_hoje','20261128_usuario_cargo') and finished_at is not null and rolled_back_at is null")
  [ "$aplicadas" = 2 ] || falhar "esperava as 2 mudanças novas no banco de teste e achei $aplicadas"
  saude 3002 || falhar "a produção não respondeu depois do teste ligado"
  echo "RESULTADO: OK - teste no ar na porta $PORTA do servidor; mudanças no banco aplicadas só na cópia; produção respondendo."
}

conferir() {
  echo "Somente leitura, na CÓPIA do banco."
  dc exec -T db sh -c "PGOPTIONS='-c default_transaction_read_only=on' psql -v ON_ERROR_STOP=1 -U \"\$POSTGRES_USER\" -d $BANCO" <<'SQL'
\echo
\echo Contratos vigentes que vencem de hoje a 90 dias, por situacao do portal:
select situacao,
       count(*) filter (where fim::date between h and h + 90) as de_0_a_90_dias,
       count(*) filter (where fim::date between h and h + 30) as de_0_a_30_dias
  from fin_contrato, (select (now() at time zone 'America/Sao_Paulo')::date as h) d
 where situacao like 'Contrato Vigente%'
 group by situacao order by situacao;
\echo Regras de conferencia:
select estado, count(*) from fin_regra group by estado order by estado;
\echo Usuarios por perfil do Compliance (sem nomes):
select coalesce("gestaoPerfil", '(sem perfil)') as perfil, count(*) from "User" where ativo group by 1 order by 1;
SQL
}

apagar() {
  docker rm -f "$NOME" >/dev/null 2>&1 || true
  dc exec -T db sh -c "dropdb -U \"\$POSTGRES_USER\" --if-exists --force $BANCO"
  sql_prod "drop role if exists $PAPEL;"
  docker rmi "$IMAGEM" >/dev/null 2>&1 || true
  rm -rf "$BASE"
  rm -f "$PACOTE"
  rm -rf /root/teste-segov-src
  saude 3002 || falhar "teste apagado, mas a produção não respondeu em 127.0.0.1:3002"
  echo "RESULTADO: OK - teste apagado (contêiner, banco, usuário, imagem e pacote); produção respondendo."
}

case "${1:-}" in
  preparar) preparar ;;
  conferir) conferir ;;
  apagar) apagar ;;
  *) echo "Use: bash teste-hoje.sh preparar | conferir | apagar"; exit 2 ;;
esac
