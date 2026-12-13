"""Servidor local e adaptador do executável acadêmico MedRoute."""
import argparse
import json
import re
import subprocess
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import BoundedSemaphore
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
MAX_NODES = 32
MAX_EDGES = 256
MAX_BODY = 24_576
MAX_WEIGHT = 2_147_483_647
SLOTS = BoundedSemaphore(4)
ASSETS = {
    "/": ("index.html", "text/html"),
    "/styles.css": ("styles.css", "text/css"),
    "/app.js": ("app.js", "text/javascript"),
}
RESULT = re.compile(r"Destino: (\d+)\n(?:Destino inacessivel\.|Distancia: (\d+)\nCaminho: (\d+(?: -> \d+)*))")


def valid_int(value, minimum, maximum):
    return type(value) is int and minimum <= value <= maximum


def prepare(data):
    if not isinstance(data, dict):
        raise ValueError("Envie um objeto com a rede e a origem.")
    count, directed, source, edges = (data.get(key) for key in ("count", "directed", "source", "edges"))
    if not valid_int(count, 1, MAX_NODES) or type(directed) is not bool:
        raise ValueError("Informe de 1 a 32 unidades e um tipo de rede válido.")
    if not valid_int(source, 0, count - 1):
        raise ValueError("Selecione uma origem válida.")
    if not isinstance(edges, list) or len(edges) > MAX_EDGES:
        raise ValueError("A rede aceita até 256 conexões.")
    lines = [str(count), str(len(edges)), str(int(directed))]
    weights = {}
    for edge in edges:
        if not isinstance(edge, list) or len(edge) != 3:
            raise ValueError("Cada conexão precisa de origem, destino e peso.")
        start, end, weight = edge
        if not valid_int(start, 0, count - 1) or not valid_int(end, 0, count - 1) or start == end:
            raise ValueError("Uma conexão deve ligar duas unidades distintas da rede.")
        if not valid_int(weight, 0, MAX_WEIGHT):
            raise ValueError("Use pesos inteiros entre 0 e 2147483647.")
        if (start, end) in weights:
            raise ValueError("A rede contém conexões duplicadas.")
        weights[start, end] = weight
        if not directed:
            weights[end, start] = weight
        lines.append(f"{start} {end} {weight}")
    return "\n".join([*lines, str(source), ""]), weights


def read_results(stdout, count, source, weights):
    header, separator, results = stdout.partition("Resultados:\n")
    if not separator or "Aresta invalida" in header:
        raise RuntimeError("O motor recusou os dados da rede.")
    blocks = re.split(r"\n\s*\n", results.strip())
    if len(blocks) != count:
        raise RuntimeError("O motor retornou resultados incompletos.")
    rows = []
    for index, block in enumerate(blocks):
        match = RESULT.fullmatch(block)
        if not match or int(match[1]) != index:
            raise RuntimeError("O motor retornou um destino inválido.")
        if match[2] is None:
            if index == source:
                raise RuntimeError("O motor marcou a origem como inacessível.")
            rows.append({"distance": None, "path": []})
            continue
        distance = int(match[2])
        path = [int(vertex) for vertex in match[3].split(" -> ")]
        if path[0] != source or path[-1] != index or len(set(path)) != len(path):
            raise RuntimeError("O motor retornou um caminho inválido.")
        costs = [weights.get((a, b)) for a, b in zip(path, path[1:])]
        if None in costs or sum(costs) != distance:
            raise RuntimeError("A distância do motor diverge do caminho retornado.")
        rows.append({"distance": distance, "path": path})
    return rows


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(5)

    def respond(self, status, content, content_type):
        self.send_response(status)
        self.send_header("Content-Type", f"{content_type}; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; style-src 'self' https://fonts.googleapis.com; "
                         "font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(content)

    def respond_json(self, status, data):
        self.respond(status, json.dumps(data, ensure_ascii=False).encode(), "application/json")

    def do_GET(self):
        asset = ASSETS.get(urlsplit(self.path).path)
        if asset is None:
            self.respond_json(404, {"error": "Recurso não encontrado."})
            return
        name, content_type = asset
        self.respond(200, (ROOT / name).read_bytes(), content_type)

    def do_POST(self):
        if self.path != "/api/routes":
            self.respond_json(404, {"error": "Rota da API não encontrada."})
            return
        if self.headers.get_content_type() != "application/json":
            self.respond_json(415, {"error": "Envie application/json."})
            return
        length = self.headers.get("Content-Length", "")
        if not re.fullmatch(r"[0-9]{1,8}", length) or not 0 < int(length) <= MAX_BODY:
            self.respond_json(413, {"error": "Corpo ausente ou acima do limite."})
            return
        try:
            data = json.loads(self.rfile.read(int(length)))
            stdin, weights = prepare(data)
        except (json.JSONDecodeError, UnicodeError, RecursionError, TimeoutError):
            self.respond_json(400, {"error": "JSON inválido ou incompleto."})
            return
        except ValueError as error:
            self.respond_json(400, {"error": str(error)})
            return

        if not SLOTS.acquire(blocking=False):
            self.respond_json(503, {"error": "O motor está ocupado. Tente novamente."})
            return
        try:
            process = subprocess.run([str(self.server.engine)], input=stdin, text=True,
                                     capture_output=True, timeout=3, check=True)
            rows = read_results(process.stdout, data["count"], data["source"], weights)
        except subprocess.TimeoutExpired:
            self.respond_json(504, {"error": "O motor excedeu o tempo limite."})
        except (OSError, subprocess.CalledProcessError, RuntimeError):
            self.respond_json(502, {"error": "Não foi possível ler um resultado válido do motor C."})
        else:
            self.respond_json(200, {"results": rows})
        finally:
            SLOTS.release()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    try:
        with tempfile.TemporaryDirectory(prefix="medroute-web-") as directory:
            engine = Path(directory) / "medroute"
            subprocess.run(["gcc", "-Wall", "-Wextra", "-Wpedantic", "-g",
                            "main.c", "grafo.c", "-o", str(engine)],
                           cwd=ROOT.parent, check=True)
            with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
                server.engine = engine
                print(f"MedRoute disponível em http://127.0.0.1:{server.server_port}", flush=True)
                server.serve_forever()
    except KeyboardInterrupt:
        pass
    except (OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Falha ao iniciar a interface: {error}\n")


if __name__ == "__main__":
    main()
