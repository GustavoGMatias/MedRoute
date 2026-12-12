"""Testes da interface de terminal do MedRoute."""
import itertools
import os
from pathlib import Path
import random
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

PROJECT = Path(__file__).resolve().parents[1]
ENV = {**os.environ, "LC_ALL": "C"}
FLAGS = ["-Wall", "-Wextra", "-Wpedantic", "-g"]

M = 2147483647
cases = []
def case(name, n, directed, edges, source, expected, rejected=0, count=None, rc=0):
    header = f'{n}\n{len(edges)-rejected if count is None else count}\n{int(directed)}\n'
    data = header + ''.join(' '.join(map(str, edge))+'\n' for edge in edges)
    data += '' if source is None else f'{source}\n'
    cases.append((name, data, rc, rejected, expected))

case('direcionado',3,1,[(0,1,4),(1,2,2)],1,[None,(0,'1'),(2,'1>2')])
case('nao direcionado',3,0,[(0,1,4),(1,2,2)],2,[(6,'2>1>0'),(2,'2>1'),(0,'2')])
case('desconectado',4,0,[(0,1,3),(2,3,5)],0,[(0,'0'),(3,'0>1'),None,None])
case('zero e ciclo de custo zero',4,1,[(0,1,0),(1,2,0),(2,1,0),(2,3,2),(0,3,9)],0,[(0,'0'),(0,'0>1'),(0,'0>1>2'),(2,'0>1>2>3')])
case('peso negativo',2,1,[(0,1,-1),(0,1,-7),(0,1,6)],0,[(0,'0'),(6,'0>1')],2)
case('duplicada direcionada e reversa valida',2,1,[(0,1,7),(0,1,2),(1,0,3)],1,[(3,'1>0'),(0,'1')],1)
# Run from 0 as well to check the original weight was not overwritten.
case('duplicada preserva peso',3,1,[(0,1,7),(0,1,2),(1,2,5)],0,[(0,'0'),(7,'0>1'),(12,'0>1>2')],1)
case('duplicada reversa nao direcionada',3,0,[(0,1,7),(1,0,2),(0,2,5)],1,[(7,'1>0'),(0,'1'),(12,'1>0>2')],1)
case('extremos invalidos',2,1,[(-1,0,1),(2,0,1),(0,-1,1),(0,2,1),(0,1,8)],0,[(0,'0'),(8,'0>1')],4)
for s in [-1,2]:
    case(f'origem invalida {s}',2,1,[(0,1,3)],s,None,rc=1)
case('um vertice',1,0,[],0,[(0,'0')])
case('sem arestas',3,1,[],1,[None,(0,'1'),None])
edges=[(0,1,8),(0,2,2),(2,1,1),(1,3,4),(2,3,9)]
case('alternativas diferentes origem 0',4,1,edges,0,[(0,'0'),(3,'0>2>1'),(2,'0>2'),(7,'0>2>1>3')])
case('mesmo grafo origem 2',4,1,edges,2,[None,(1,'2>1'),(0,'2'),(5,'2>1>3')])
case('alternativas iguais',4,1,[(0,1,2),(0,2,2),(1,3,3),(2,3,3)],0,[(0,'0'),(2,'0>1'),(2,'0>2'),(5,('0>1>3','0>2>3'))])
case('pesos altos e alternativas',5,1,[(0,1,M),(1,2,M),(2,3,M),(0,4,M),(4,3,M-1)],0,
     [(0,'0'),(M,'0>1'),(2*M,'0>1>2'),(2*M-1,'0>4>3'),(M,'0>4')])
case('soma de tres INT_MAX',4,1,[(0,1,M),(1,2,M),(2,3,M)],0,[(0,'0'),(M,'0>1'),(2*M,'0>1>2'),(3*M,'0>1>2>3')])
case('EOF durante arestas',2,1,[(0,1,1)],None,None,count=2,rc=1)
case('EOF na origem',2,1,[(0,1,1)],None,None,rc=1)
case('peso acima de INT_MAX',2,1,[(0,1,2**32),(0,1,6)],0,[(0,'0'),(6,'0>1')],1)
# Isolate the accepted value and its effect on path, with valid remaining input.
case('peso fora da faixa e entrada incompleta na nova tentativa',2,1,[(0,1,2**32)],0,None,count=1,rc=1,rejected=1)
case('origem fora de int',2,1,[(0,1,4)],2**32,None,rc=1)
case('vertice de aresta fora de int',2,1,[(2**32,1,4),(0,1,8)],0,[(0,'0'),(8,'0>1')],1)

supplemental_cases = [
    ("acima de LONG_MAX", "2\n1\n1\n0 1 999999999999999999999999\n0 1 9\n0\n",
     0, 1, [(0, "0"), (9, "0>1")]),
    ("abaixo de LONG_MIN", "2\n1\n1\n0 1 -999999999999999999999999\n0 1 3\n0\n",
     0, 1, [(0, "0"), (3, "0>1")]),
    ("abaixo de INT_MIN", "2\n1\n1\n0 1 -2147483649\n0 1 5\n0\n",
     0, 1, [(0, "0"), (5, "0>1")]),
    ("sufixo inválido", "2\n1\n1\n0 1 3abc\n0\n", 1, 0, None),
    ("sinal sem dígitos", "2\n1\n1\n0 1 +\n0\n", 1, 0, None),
    ("cabeçalho fora da faixa", "4294967297\n0\n1\n0\n", 1, 0, None),
    ("espaços, linhas vazias e EOF sem quebra", " 2\t1 1\n\n0\t1\n +7\n0",
     0, 0, [(0, "0"), (7, "0>1")]),
    ("linha truncada", "1" + " " * 300 + "\n0\n1\n0\n", 1, 0, None),
]

def read_results(output):
    results = []
    for destination, block in enumerate(output.split("Destino: ")[1:]):
        lines = block.strip().splitlines()
        if int(lines[0]) != destination:
            raise ValueError(f"Destino inesperado: {lines[0]}")
        if lines[1:] == ["Destino inacessivel."]:
            results.append(None)
        else:
            if (len(lines) != 3 or not lines[1].startswith("Distancia: ")
                    or not lines[2].startswith("Caminho: ")):
                raise ValueError(f"Resultado incompleto: {lines}")
            distance = int(lines[1].removeprefix("Distancia: "))
            path = lines[2].removeprefix("Caminho: ").replace(" -> ", ">")
            results.append((distance, path))
    return results


def paths_match(expected, actual):
    if expected is None:
        return not actual
    if len(expected) != len(actual):
        return False
    for wanted, observed in zip(expected, actual):
        if wanted is None or observed is None:
            if wanted != observed:
                return False
        else:
            cost, paths = wanted
            allowed = (paths,) if isinstance(paths, str) else paths
            if observed[0] != cost or observed[1] not in allowed:
                return False
    return True


def run_program(command, data):
    return subprocess.run(command, input=data, text=True, capture_output=True,
                          cwd=PROJECT, env=ENV, timeout=30)


def check_case(command, item, valgrind=False):
    name, data, exit_code, rejections, expected = item
    try:
        process = run_program(command, data)
        actual = read_results(process.stdout)
    except (ValueError, subprocess.TimeoutExpired) as error:
        return f"{name}: {error}"

    rejected = process.stdout.count("Aresta invalida ou duplicada.")
    functional_ok = (process.returncode == exit_code and rejected == rejections
                     and paths_match(expected, actual))
    if valgrind:
        diagnostics_ok = ("ERROR SUMMARY: 0 errors" in process.stderr and
                          "in use at exit: 0 bytes in 0 blocks" in process.stderr)
    else:
        diagnostics_ok = not process.stderr
    if functional_ok and diagnostics_ok:
        return None
    return (f"{name}: esperado {(exit_code, rejections, expected)}, "
            f"obtido {(process.returncode, rejected, actual)}\n{process.stderr}")


def run_fixed_cases(label, command, group, valgrind=False):
    with ThreadPoolExecutor(max_workers=4 if valgrind else 1) as workers:
        results = list(workers.map(lambda item: check_case(command, item, valgrind), group))
    failures = [result for result in results if result is not None]
    print(f"{label}: {len(group) - len(failures)}/{len(group)} aprovados", flush=True)
    for failure in failures:
        print(f"  REPROVADO: {failure}")
    return len(failures)


def run_generated_cases(command):
    rng = random.Random(602)
    total = 0
    failures = 0
    for directed, index in itertools.product((False, True), range(20)):
        n = rng.randrange(2, 10)
        edges = [
            (a, b, rng.choice([0, 1, 2, 5, M - 1, M]))
            for a in range(n) for b in range(n)
            if a != b and (directed or a < b) and rng.random() < 0.32
        ]
        weights = {(a, b): weight for a, b, weight in edges}
        if not directed:
            weights.update({(b, a): weight for a, b, weight in edges})
        infinity = float("inf")
        distances = [
            [0 if a == b else weights.get((a, b), infinity) for b in range(n)]
            for a in range(n)
        ]
        # Floyd–Warshall calcula as distâncias de referência para todas as origens.
        for k, a, b in itertools.product(range(n), repeat=3):
            distances[a][b] = min(distances[a][b], distances[a][k] + distances[k][b])

        header = f"{n}\n{len(edges)}\n{int(directed)}\n"
        edge_data = "".join(f"{a} {b} {weight}\n" for a, b, weight in edges)
        for origin in range(n):
            total += 1
            try:
                process = run_program(command, header + edge_data + f"{origin}\n")
                actual = read_results(process.stdout)
                if process.returncode or process.stderr or len(actual) != n:
                    raise ValueError(f"saída incompleta ou erro: {process.stderr or process.stdout}")
                for end, result in enumerate(actual):
                    expected = distances[origin][end]
                    if expected == infinity and result is None:
                        continue
                    if result is None or result[0] != expected:
                        raise ValueError(f"destino {end}: distância esperada {expected}, obtido {result}")
                    path = list(map(int, result[1].split(">")))
                    if path[0] != origin or path[-1] != end or len(set(path)) != len(path):
                        raise ValueError(f"destino {end}: caminho inválido {path}")
                    edge_costs = [weights.get((a, b), infinity) for a, b in zip(path, path[1:])]
                    if sum(edge_costs) != expected:
                        raise ValueError(f"destino {end}: custo incorreto no caminho {path}")
            except (ValueError, subprocess.TimeoutExpired) as error:
                failures += 1
                print(f"  REPROVADO: direcionado={directed}, grafo={index}, origem={origin}: {error}")
    print(f"UBSan + Floyd–Warshall: {total - failures}/{total} combinações aprovadas")
    return failures


def main():
    gcc = shutil.which("gcc")
    if gcc is None:
        print("GCC não encontrado no PATH.", file=sys.stderr)
        return 1

    valgrind = shutil.which("valgrind")
    with tempfile.TemporaryDirectory(prefix="medroute-tests-") as temporary_directory:
        build = Path(temporary_directory)
        binary = build / "medroute"
        sanitized = build / "medroute-ubsan"
        for output, extra_flags in (
            (binary, []),
            (sanitized, ["-fsanitize=undefined", "-fno-sanitize-recover=all"]),
        ):
            subprocess.run([gcc, *FLAGS, *extra_flags, "main.c", "grafo.c", "-o", output],
                           cwd=PROJECT, env=ENV, check=True)

        failures = run_fixed_cases("GCC", [binary], cases)
        failures += run_fixed_cases("UBSan", [sanitized], cases)
        failures += run_generated_cases([sanitized])
        failures += run_fixed_cases("UBSan (leitura complementar)", [sanitized], supplemental_cases)
        if valgrind is None:
            print("Valgrind não encontrado no PATH. Verificação de memória ignorada.")
        else:
            command = [valgrind, "--leak-check=full", "--show-leak-kinds=all",
                       "--errors-for-leak-kinds=all", "--error-exitcode=97", binary]
            failures += run_fixed_cases("Valgrind", command, cases, valgrind=True)

    return int(failures != 0)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except subprocess.CalledProcessError as error:
        sys.exit(f"Falha de compilação (código {error.returncode}).")
