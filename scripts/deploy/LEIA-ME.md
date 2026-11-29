# Publicação automática (GitHub → VPS)

Depois de ligada, todo merge na `main` com os testes aprovados é publicado pelo trabalho `publicar` do GitHub Actions. Ele entra no servidor por SSH e roda `publicar.sh`, que:

1. copia o banco para `~/backups-segov` (guarda as 10 últimas cópias feitas por ele);
2. guarda a versão que está no ar;
3. baixa o código e monta a versão nova, com o sistema ainda no ar;
4. reinicia e confere `/api/health`;
5. se a versão nova não responder, volta a anterior.

**Limites:** o banco não é restaurado sozinho. Se uma migração falhar no meio, voltar o programa pode não bastar. A conferência só diz que o programa responde, então olhe também no navegador. A cópia do banco fica no próprio servidor: guarde outra fora dele.

O registro detalhado fica no servidor, em `~/segov-publicacao.log`.

## Ligar (uma vez)

Os passos 1 a 3 são **no servidor**. Nunca cole a chave privada em conversas, e-mails ou arquivos do projeto: o repositório é público.

### 1. Levar o script ao servidor e publicar uma primeira vez à mão

Publica tudo o que estiver pendente na `main`, inclusive mudanças no banco. Faça em horário de pouco uso.

```bash
cd /app-segov && git pull --ff-only && bash scripts/deploy/publicar.sh
```

Só continue se terminar com `Publicado:` e o sistema abrir normalmente no navegador.

### 2. Criar uma chave que só serve para publicar

```bash
ssh-keygen -t ed25519 -N "" -C github-publicar -f ~/chave-github
```

```bash
echo "restrict,command=\"/bin/bash /app-segov/scripts/deploy/publicar.sh\" $(cat ~/chave-github.pub)" >> ~/.ssh/authorized_keys
```

Com `restrict` e `command=`, quem tiver essa chave só consegue rodar o `publicar.sh`.

### 3. Pegar os dados para o GitHub

A chave privada (copie tudo, da linha `BEGIN` até a `END`):

```bash
cat ~/chave-github
```

A identificação do servidor (troque `ENDERECO_DO_SERVIDOR` pelo mesmo endereço que vai no segredo `VPS_HOST`):

```bash
echo "ENDERECO_DO_SERVIDOR $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)"
```

Se o SSH não usar a porta 22, esta configuração precisa ser ajustada antes.

### 4. No GitHub

Em **Settings › Environments**, crie o ambiente `producao` e, em *Deployment branches*, permita só a `main`. Dentro dele, cadastre os segredos:

| Segredo | Conteúdo |
|---|---|
| `VPS_HOST` | endereço do servidor |
| `VPS_USUARIO` | usuário do SSH (o mesmo em que a chave foi autorizada) |
| `VPS_CHAVE` | a chave privada do passo 3 |
| `VPS_KNOWN_HOSTS` | a linha de identificação do passo 3 |

Depois de salvar, apague a chave privada do servidor:

```bash
rm ~/chave-github ~/chave-github.pub
```

Por último, em **Settings › Secrets and variables › Actions › Variables**, crie a variável de repositório `PUBLICAR_AUTOMATICO` com o valor `sim`.

## Desligar

Apague a variável `PUBLICAR_AUTOMATICO` ou troque o valor. Para cortar também o acesso, remova do `~/.ssh/authorized_keys` do servidor a linha que termina em `github-publicar`.
