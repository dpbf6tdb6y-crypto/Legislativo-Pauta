# Rotina diária dos avisos por e-mail

Prazo de guarda dos e-mails de quem acompanha uma proposição: 12 meses. Trinta dias antes do vencimento,
os administradores (perfil master e admin) recebem um e-mail com a lista; quem renovar na tela da proposição
("Avisos por e-mail" > "renovar 12 meses") guarda por mais 12 meses. Sem renovação, o e-mail é apagado no vencimento.
E-mail vencido também deixa de receber avisos de mudança de situação.

## Ligar no servidor (uma vez)

1. Escolha um segredo longo e ponha no `.env` do servidor: `ACOMPANHAMENTO_ROTINA_SECRET=...`
   Depois recrie o contêiner (`docker compose up -d app`). Sem essa variável a rota responde 503.
2. Cadastre o cron (como o da coleta financeira), por exemplo todo dia às 07:00:

       0 7 * * * ACOMPANHAMENTO_ROTINA_SECRET=... /app-segov/scripts/acompanhamento/rotina.sh >> /var/log/segov-acompanhamento.log 2>&1

A saída mostra `apagados`, `avisados`, `administradores` e `pendentes`. Se o envio falhar, o aviso é tentado de novo no dia seguinte.
