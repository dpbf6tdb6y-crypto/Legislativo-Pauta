#!/usr/bin/env python3
# Recebe o pedido de publicação vindo do GitHub Actions (.github/workflows/deploy.yml).
#
# Mesmo modelo do GAVIX (infra/deploy-webhook.py daquele repositório): o GitHub
# não entra mais por SSH, porque a porta 22 vinda dos computadores do GitHub é
# bloqueada em algum ponto da rede da Hostinger, fora do nosso controle. O
# pedido chega por HTTPS (porta 443) e o Caddy repassa para cá.
#
# Na VPS este arquivo vive em /opt/segov-deploy-webhook.py, rodando como o
# serviço systemd segov-deploy-webhook. ESTE ARQUIVO É A CÓPIA DE VERDADE:
# ver scripts/deploy/LEIA-ME.md para instalar uma alteração.
#
# Escuta só em 127.0.0.1:9092 (o 9091 é o webhook do GAVIX). Quem expõe para
# fora é o Caddy, em https://segov.gavix.tech/deploy-webhook/*.
#
#   POST /deploy?commit=<sha completo>   dispara o publicar.sh em segundo plano
#                                        e responde na hora: {"id": ..., "state": "running"}
#   GET  /status/deploy?id=<id>          {"id", "state": aguardando|running|ok|fail, "motivo"}
#
# Por que responde na hora e o GitHub fica consultando: a Cloudflare corta
# conexões paradas em ~100s, e a publicação (cópia do banco + montagem) leva
# vários minutos. Cada execução grava o próprio arquivo de status, então duas
# publicações seguidas não apagam o resultado uma da outra (problema que o
# GAVIX teve em 23/08/2026).
#
# O repositório do SEGOV é público e o resultado aparece no GitHub. Por isso o
# "motivo" é só a última linha de andamento do publicar.sh, que já foi escrito
# para não mostrar detalhes; o registro completo fica em ~/segov-publicacao.log.
import hmac
import http.server
import json
import os
import re
import subprocess
import threading
import time
from urllib.parse import parse_qs, urlparse

SECRET = os.environ.get("SEGOV_DEPLOY_SECRET", "")
PUBLICAR = os.environ.get("SEGOV_PUBLICAR", "/app-segov/scripts/deploy/publicar.sh")
STATUS_DIR = os.environ.get("SEGOV_STATUS_DIR", "/var/lib/segov-deploy/status")
PORTA = int(os.environ.get("SEGOV_WEBHOOK_PORTA", "9092"))

# O id vem de time.time_ns(): só dígitos. Validar impede pedir "../../algo".
ID_VALIDO = re.compile(r"[0-9]{1,32}\Z")
# O publicar.sh só aceita o identificador completo do commit, e confere que ele está na main.
COMMIT_VALIDO = re.compile(r"[0-9a-f]{40}\Z")


def caminho_status(run_id):
    return os.path.join(STATUS_DIR, "deploy-%s.json" % run_id)


def gravar_status(run_id, state, motivo=""):
    # grava em arquivo temporário e renomeia: quem consulta nunca lê pela metade
    final = caminho_status(run_id)
    tmp = final + ".tmp"
    with open(tmp, "w") as f:
        json.dump({"id": run_id, "state": state, "motivo": motivo}, f)
    os.replace(tmp, final)


def limpar_status_antigos():
    limite = time.time() - 7 * 86400
    try:
        for nome in os.listdir(STATUS_DIR):
            caminho = os.path.join(STATUS_DIR, nome)
            if os.path.getmtime(caminho) < limite:
                os.remove(caminho)
    except OSError:
        pass


def publicar(run_id, commit):
    """Roda o publicar.sh e grava o resultado. Roda numa thread própria.

    Esperar o processo aqui (em vez de só disparar) já recolhe o filho, então
    não sobram processos zumbis -- e não precisa mexer em SIGCHLD, o que no
    GAVIX quebrou o `git pull` (ver o comentário de recolher_zumbis lá).
    """
    gravar_status(run_id, "running")
    try:
        r = subprocess.run(
            ["/bin/bash", PUBLICAR, commit],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=3600,
        )
        linhas = [l for l in (r.stdout or "").splitlines() if l.strip()]
        # em falha, o publicar.sh termina com "Detalhes no servidor: ..."; o que interessa é a linha do ERRO
        erros = [l for l in linhas if l.startswith("ERRO:")]
        motivo = (erros[-1] if r.returncode != 0 and erros else (linhas[-1] if linhas else ""))[:300]
        gravar_status(run_id, "ok" if r.returncode == 0 else "fail", motivo)
    except subprocess.TimeoutExpired:
        gravar_status(run_id, "fail", "passou de 1 hora sem terminar")
    except Exception as e:  # noqa: BLE001 -- qualquer erro tem de virar "fail", nunca ficar "running"
        gravar_status(run_id, "fail", "erro ao rodar o publicar.sh: %s" % type(e).__name__)
    limpar_status_antigos()


class Handler(http.server.BaseHTTPRequestHandler):
    def _autenticado(self):
        recebido = self.headers.get("X-Deploy-Secret", "")
        # compare_digest: comparar segredo com == vaza, pelo tempo, quantos caracteres bateram
        return bool(SECRET) and hmac.compare_digest(recebido, SECRET)

    def _json(self, status, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _vazio(self, status):
        self.send_response(status)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path != "/deploy":
            return self._vazio(404)
        if not self._autenticado():
            return self._vazio(401)
        commit = (parse_qs(parsed.query).get("commit") or [""])[0]
        if not COMMIT_VALIDO.match(commit):
            return self._json(400, {"id": None, "state": "commit-invalido"})

        run_id = str(time.time_ns())
        gravar_status(run_id, "aguardando")
        threading.Thread(target=publicar, args=(run_id, commit), daemon=False).start()
        self._json(202, {"id": run_id, "state": "running"})

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path != "/status/deploy":
            return self._vazio(404)
        if not self._autenticado():
            return self._vazio(401)
        run_id = (parse_qs(parsed.query).get("id") or [""])[0]
        if not ID_VALIDO.match(run_id):
            return self._json(400, {"id": None, "state": "id-invalido"})
        try:
            with open(caminho_status(run_id)) as f:
                obj = json.load(f)
        except FileNotFoundError:
            obj = {"id": run_id, "state": "desconhecido"}
        except (ValueError, OSError):
            obj = {"id": run_id, "state": "aguardando"}
        self._json(200, obj)

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    os.makedirs(STATUS_DIR, mode=0o700, exist_ok=True)
    servidor = http.server.ThreadingHTTPServer(("127.0.0.1", PORTA), Handler)
    servidor.serve_forever()
