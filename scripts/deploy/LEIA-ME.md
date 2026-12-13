# Publicação automática (GitHub → VPS)

Mesmo modelo do GAVIX (gavix.tech). Depois de ligada, todo merge na `main` com o CI aprovado é publicado sozinho:

```
push / merge na main
  └─> CI (.github/workflows/ci.yml): testes, banco de teste, coletor
        └─> Deploy VPS (.github/workflows/deploy.yml)        [só se o CI passou]
              └─> POST https://segov.gavix.tech/deploy-webhook/deploy?commit=<sha>
                    └─> Caddy → 127.0.0.1:9092
                          └─> /opt/segov-deploy-webhook.py  (systemd: segov-deploy-webhook)
                                └─> /app-segov/scripts/deploy/publicar.sh <sha>
```

O `publicar.sh`:

1. copia o banco para `~/backups-segov` (guarda as 10 últimas cópias feitas por ele);
2. guarda a versão que está no ar;
3. baixa o código e monta a versão nova, com o sistema ainda no ar;
4. reinicia e confere `/api/health`;
5. se a versão nova não responder, volta a anterior.

O webhook responde na hora com um `id` e o GitHub fica consultando `GET /deploy-webhook/status/deploy?id=<id>` até ver `ok` ou `fail`. É assim porque a Cloudflare corta conexões paradas em ~100s e a publicação leva vários minutos.

**Por que não SSH:** a porta 22 vinda dos computadores do GitHub é bloqueada em algum ponto da rede da Hostinger (o GAVIX descobriu em 25/07/2026). Por HTTPS (porta 443) passa.

**Limites:** o banco não é restaurado sozinho. Se uma migração falhar no meio, voltar o programa pode não bastar. A conferência só diz que o programa responde, então olhe também no navegador. A cópia do banco fica no próprio servidor: guarde outra fora dele.

O registro detalhado fica no servidor, em `~/segov-publicacao.log`. O que aparece no GitHub é só o andamento, porque o repositório é público.

Também dá para publicar de novo sem commit novo: aba **Actions › Deploy VPS › Run workflow** (na `main`).

## Arquivos

| Aqui | Na VPS | O que é |
|---|---|---|
| `publicar.sh` | roda direto de `/app-segov/scripts/deploy/` | Cópia do banco, montagem, reinício e volta |
| `segov-deploy-webhook.py` | `/opt/segov-deploy-webhook.py` | Recebe o pedido do GitHub |
| `segov-deploy-webhook.service` | `/etc/systemd/system/segov-deploy-webhook.service` | Serviço systemd (modelo, com marcador no lugar do segredo) |

O listener é copiado para `/opt` de propósito, como no GAVIX: um `git pull` não consegue trocar sozinho o mecanismo que faz o deploy.

## Ligar (uma vez)

Os passos 1 a 4 são **no servidor** (`ssh segov-vps`). Nunca cole o segredo em conversas, e-mails ou arquivos do projeto: o repositório é público.

### 1. Publicar uma primeira vez à mão

Traz estes arquivos para o servidor e publica tudo o que estiver pendente na `main`, inclusive mudanças no banco. Faça em horário de pouco uso.

```bash
cd /app-segov && git pull --ff-only && bash scripts/deploy/publicar.sh
```

Só continue se terminar com `Publicado:` e o sistema abrir normalmente no navegador.

### 2. Instalar o listener e gerar o segredo

```bash
cp /app-segov/scripts/deploy/segov-deploy-webhook.py /opt/segov-deploy-webhook.py
cp /app-segov/scripts/deploy/segov-deploy-webhook.service /etc/systemd/system/segov-deploy-webhook.service
NOVO=$(openssl rand -hex 32)
sed -i "s|^Environment=SEGOV_DEPLOY_SECRET=.*|Environment=SEGOV_DEPLOY_SECRET=$NOVO|" /etc/systemd/system/segov-deploy-webhook.service
systemctl daemon-reload && systemctl enable --now segov-deploy-webhook && systemctl is-active segov-deploy-webhook
printf '\n>>> COPIE PARA O GITHUB (segredo SEGOV_DEPLOY_SECRET):\n%s\n\n' "$NOVO"
```

O segredo é gerado no próprio servidor, sem colar nada no terminal (o terminal web da Hostinger corrompe texto colado). É **outro** segredo, diferente do `DEPLOY_WEBHOOK_SECRET` do GAVIX.

O serviço roda como `root`, como o do GAVIX. Se `/app-segov` pertencer a outro usuário e o `git` reclamar de *dubious ownership*, rode uma vez: `git config --global --add safe.directory /app-segov`.

### 3. Abrir o caminho no Caddy

O Caddy é um só para a máquina inteira, e o `Caddyfile` dele é versionado no repositório do GAVIX. No bloco `segov.gavix.tech`, antes do `reverse_proxy 127.0.0.1:3002`, entra:

```
	handle_path /deploy-webhook* {
		reverse_proxy 127.0.0.1:9092
	}

	handle {
		reverse_proxy 127.0.0.1:3002
	}
```

(o `reverse_proxy 127.0.0.1:3002` solto passa a ficar dentro do `handle`). Essa mudança está num PR no repositório do GAVIX. Depois de copiar para o arquivo que o Caddy usa:

```bash
caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
```

### 4. Conferir de fora que o caminho está fechado sem o segredo

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://segov.gavix.tech/deploy-webhook/deploy
```

Tem de responder `401`. Se responder `200` com a página do sistema, o Caddy não foi recarregado.

### 5. No GitHub

Em **Settings › Environments**, crie (ou use) o ambiente `producao` e, em *Deployment branches*, permita só a `main`. Dentro dele, cadastre o segredo:

| Segredo | Conteúdo |
|---|---|
| `SEGOV_DEPLOY_SECRET` | o valor impresso no passo 2 |

Por último, em **Settings › Secrets and variables › Actions › Variables**, crie a variável de repositório `PUBLICAR_AUTOMATICO` com o valor `sim`.

Se a versão anterior (por SSH) chegou a ser configurada, os segredos `VPS_HOST`, `VPS_USUARIO`, `VPS_CHAVE` e `VPS_KNOWN_HOSTS` não são mais usados: apague-os do ambiente `producao` e remova do `~/.ssh/authorized_keys` do servidor a linha que termina em `github-publicar`.

## Trocar o segredo

```bash
NOVO=$(openssl rand -hex 32)
sed -i "s|^Environment=SEGOV_DEPLOY_SECRET=.*|Environment=SEGOV_DEPLOY_SECRET=$NOVO|" /etc/systemd/system/segov-deploy-webhook.service
systemctl daemon-reload && systemctl restart segov-deploy-webhook
printf '\n>>> COPIE PARA O GITHUB:\n%s\n\n' "$NOVO"
```

Entre a troca no servidor e a atualização no GitHub, a publicação falha com 401: esperado. Para olhar o serviço sem mostrar o segredo: `systemctl cat segov-deploy-webhook | grep -v SEGOV_DEPLOY_SECRET`.

## Instalar uma alteração do listener

```bash
cp /opt/segov-deploy-webhook.py /opt/segov-deploy-webhook.py.bak && cp /app-segov/scripts/deploy/segov-deploy-webhook.py /opt/segov-deploy-webhook.py && systemctl restart segov-deploy-webhook && systemctl is-active segov-deploy-webhook
```

Alteração no `publicar.sh` não precisa de nada: ele roda direto da pasta do sistema.

## Quando falhar

- Na VPS: `tail -50 ~/segov-publicacao.log` e `journalctl -u segov-deploy-webhook -n 50`.
- Se o GitHub não alcançar a VPS de jeito nenhum, publique à mão como antes: `cd /app-segov && bash scripts/deploy/publicar.sh`.

## Desligar

Apague a variável `PUBLICAR_AUTOMATICO` ou troque o valor. Para cortar também o caminho: `systemctl disable --now segov-deploy-webhook`.
