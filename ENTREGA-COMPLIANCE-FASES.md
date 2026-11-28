# Entrega: Compliance "Hoje" com gravidade, origem e fases (28/11/2026)

Branch `feat/compliance-origem-fases`, na cópia de trabalho `.claude\worktrees\segov-origem-fases`.
**As Fases 1 e 2 foram aprovadas e salvas em commit local neste branch. Nada foi enviado ao GitHub nem publicado.**
Este documento substitui o `ENTREGA-COMPLIANCE-HOJE.md`, que é anterior.

## O que foi feito

Já vinha do trabalho anterior (reaproveitado): tela `/dashboard/fazenda/hoje`, camada de dados `lib/compliance/hoje.ts`, perfis Vice-Prefeito e Assessor, menu enxuto, "Pedir explicação" com "Desfazer", "Levar ao controlador" (vira apontamento "para análise"), telas "Parâmetros e prazos" e "Responsáveis", e o registro de origem, fase e histórico.

Feito agora:

- Governança separada: a rota, a tela, o protótipo e os testes dela estão iguais aos da `main`.
- Um selo de gravidade só; situação de cobrança e confiança dos dados sem cor.
- Auditoria interna com gravidade, origem, fases, histórico e legenda em cada apontamento.
- Resolvidos saem das listas de trabalho. Nova aba **Resolvidos**, com linha do tempo e "Reabrir" (exige motivo). O resumo avisa quando um resolvido ainda aparece nos números.
- Quadro de exemplos com os 5 modelos e a etiqueta de origem.
- Cartão que junta vários casos avisa que as fases são do conjunto.
- Rótulo único: "Vencem de hoje a N dias".
- Hoje e Painel contam as regras pendentes do mesmo jeito.
- O selo "Confiáveis" agora também confere a folha do mês, como o Painel.
- Link para o registro dos resolvidos na tela Hoje.

## Conferências

| O quê | Resultado |
|---|---|
| Testes sem banco | 491 passaram. Os `*.db.test.ts` não foram rodados nesta rodada. |
| Build | Passou. A configuração do projeto faz o build ignorar erros de tipo e de lint. |
| Tipos | 5 erros, todos em `app/dashboard/DashboardCharts.tsx` (antigos). |
| Lint (Compliance e componentes) | 0 erros, 9 avisos. |
| Migrações | Em PostgreSQL 18 local: estrutura da `main` (por `db push`) e depois as duas migrações. Sem erro e sem diferença para o código. Não é uma cópia dos seus dados. |

Telas, com login e dados fictícios neste computador:

| Perfil | Conferido |
|---|---|
| Prefeito | Hoje em 1440 e 390 px; sem rolagem lateral; em 390 px, links, botões e seletores do conteúdo com 44 px ou mais. Pedir explicação, Desfazer, Levar ao controlador, decisão, histórico, reabrir. |
| Secretaria | Ao abrir a Hoje vai para "Minha secretaria"; informou a conclusão. |
| Controlador | Validou; o assunto saiu da lista (graves de 3 para 2) e entrou em Resolvidos. |
| Vice e Assessor | Menu enxuto, sem Administração; Vice com "Registrar decisão", Assessor sem. "Situação da coleta" do Vice mostra "Sem permissão" (Assessor: não aberta na tela). |
| Administrador | Hoje só com a situação dos dados, em 1440 e 390 px; "Situação da coleta" abre. |

Números conferidos: contratos de hoje a 30 dias (3) e a 90 dias (5) iguais entre Painel e Contratos, com o link da Hoje filtrando e ordenando por vencimento; diferença entre receita e despesa paga (R$ 14,0 mi) igual na Hoje e no Painel (antes dos últimos ajustes de contagem e selo).

**Não verificado:** dados reais; o site publicado; "Parâmetros e prazos" e "Responsáveis" nesta rodada; modo reunião e ficha da secretaria nos navegadores; os botões da tela foram acionados por comandos na página, não com o mouse.

## Parâmetros configuráveis (Auditoria › Parâmetros e prazos)

| Parâmetro | Padrão |
|---|---|
| Folga dos mínimos para "Folgado" | 3 pontos |
| Câmara: atenção a partir de | 85% do teto |
| Câmara: grave acima de (atual ou projeção) | 100% do teto |
| Dívida: atenção a partir de | 90% do limite (108% se o limite for 120%) |
| Tolerância de créditos sem cobertura | R$ 0 |
| Dinheiro parado: atraso mínimo | 10 pontos |
| Dinheiro parado: saldo mínimo | R$ 1.000.000 |
| Prazo do "Pedir explicação" | 7 dias |

Também ali: secretaria de cada assunto, prazos do Tribunal e comprovação de caixa por fonte. Limites da folha e da dívida vêm do RGF.

## Limitações para saber

- Cartão que junta mais de 3 casos de uma regra tem fases próprias, separadas das de cada apontamento.
- Apontamentos entram como "Atenção".
- O sistema impede alterar ou apagar o histórico; o banco não tem essa trava.
- A etiqueta de origem mostra o nome curto; a frase "Levantado por..." aparece ao passar o mouse e para leitor de tela.
- Os exemplos "Aviso de uma secretaria" e "Ponto da auditoria interna" são só modelos: pontos abertos à mão aparecem na Auditoria por secretaria, **não** na lista da Hoje, e a secretaria ainda não tem botão para abrir aviso.
- O Controlador continua vendo a aba Administração (com o que o perfil permite). Ela está escondida para Prefeito, Vice e Assessor; mensagens técnicas são só do Administrador.

## Pendências

- Responsáveis por secretaria (a tela existe: `/dashboard/fazenda/auditoria/responsaveis`) e secretaria de cada assunto.
- Cadastro dos prazos do Tribunal de Contas.
- Um usuário Controlador (sem ele ninguém aprova regras nem valida) e a aprovação das regras.
- ERP: base de cálculo dos mínimos (folga em reais), caixa por fonte, fonte de recurso e convênios.
- Confirmar com dados reais o total de contratos a vencer em 90 dias.


## Arquivos alterados

Em relação à `main` publicada: `git status` e `git diff origin/main --stat`. Principais grupos: `lib/compliance/`, `lib/problemas/`, `app/components/problemas/`, `app/dashboard/fazenda/`, `lib/financas/`, `prisma/` (duas migrações), `__tests__/`. Fora do Compliance: `app/dashboard/usuarios/page.tsx` (perfis novos no cadastro) e `lib/cargos.ts`.

## Como desfazer

Nada disto está no site. Os comandos abaixo foram escritos para antes do commit das fases e não foram testados; rode-os dentro de `.claude\worktrees\segov-origem-fases`. Depois deles, os arquivos aparecem como alterados no Git.

**Só a Fase 2** (volta ao fim da Fase 1):

```powershell
Copy-Item -Recurse -Force "..\..\..\backups\fase2-2026-11-28\arquivos\*" .
```

```powershell
git --literal-pathspecs restore --source=77ea31c --worktree -- "__tests__/compliance/dadosFicticios.ts" "__tests__/compliance/hoje.test.ts" "app/dashboard/fazenda/(modulos)/auditoria/[orgao]/contratos/page.tsx" "app/dashboard/fazenda/(modulos)/contratos/page.tsx" "app/dashboard/fazenda/(modulos)/resumo/page.tsx"
```

**Fases 1 e 2:** o estado anterior completo está no commit `2cad075` (branch `feat/segov-origem-fases`, inclui a Governança) e em `backups\reaproveitar-2026-11-28`. A tela Hoje sem as fases continua no branch `feat/compliance-hoje`.

O backup não desfaz banco de dados.

## Como publicar

Rode um passo por vez e pare se algo sair diferente. Comandos do servidor adaptados do `PUBLICACAO-GOVERNANCA.md`; não foram testados por mim.

**1. Envio** (o repositório é público: o código ficará visível). O commit local já foi feito. Dentro da cópia de trabalho:

```powershell
git push -u origin feat/compliance-origem-fases
```

**2. Pull Request** para a `main`. Espere as verificações ficarem verdes e **não junte ainda**.

**3. No servidor, conferir a atualização automática.** Na `main`, desde 27/11, o `auto_atualizar.sh` só atualiza os dados. O roteiro de 26/11 dizia que ele publicava sozinho. Confira qual versão está no servidor:

```text
cd /app-segov && git log --oneline -1 && grep -nE "git pull|docker compose (build|up)" scripts/fazenda-atualizador/auto_atualizar.sh
```

Se aparecer um comando que baixa, compila ou reinicia (fora de comentário), pause o agendamento antes de juntar (passo 3 do `PUBLICACAO-GOVERNANCA.md`).

**4. Copiar o banco** e testar a restauração (passo 4 do `PUBLICACAO-GOVERNANCA.md`). Cópia:

```text
mkdir -p ~/backups-segov && chmod 700 ~/backups-segov && cd /app-segov && ARQ=~/backups-segov/antes-compliance-$(date +%F-%H%M).dump && docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$ARQ" && ls -lh "$ARQ"
```

**5. Guardar a versão no ar:**

```text
docker tag segov-app:producao segov-app:antes-compliance && docker image ls segov-app
```

**6. Juntar o Pull Request e publicar:**

```text
cd /app-segov && git pull --ff-only && docker compose build app && docker compose up -d app
```

Ao iniciar, o sistema aplica `20261128_compliance_hoje` e `20261129_compliance_problemas`, que só acrescentam estrutura.

**7. Conferir:**

```text
cd /app-segov && docker compose logs --tail 80 app && docker compose ps app
```

No navegador, abra `/dashboard/fazenda/hoje` no endereço publicado e confira como Prefeito e como Administrador. Confira também Governança e o sistema legislativo.

**8. Usuários:** escolher o perfil novo no cadastro e dar "cadastrar" no menu Compliance a Prefeito, Vice e Assessor (com só "visualizar", o SEGOV esconde os botões).

**Voltar atrás:** `docker tag segov-app:antes-compliance segov-app:producao && docker compose up -d --no-build app`, e depois reverter o Pull Request no GitHub. Não restaure o banco se as migrações terminaram sem erro.
