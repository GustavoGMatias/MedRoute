# Testes do MedRoute

A bateria testa a interface de terminal do MedRoute, incluindo as distâncias e
os caminhos que o programa imprime. Ela usa apenas a biblioteca padrão do Python.

## Como executar

Em um ambiente com `int` de 32 bits, instale Python 3.9 ou superior e GCC com
suporte ao UndefinedBehaviorSanitizer (UBSan). Deixe esses programas no `PATH`.
O Valgrind é opcional e também é detectado pelo `PATH`.

Na raiz do repositório, execute:

```sh
python3 tests/test_medroute.py
```

O script localiza os fontes em relação ao próprio arquivo. Ele compila `main.c`
e `grafo.c` com `-Wall -Wextra -Wpedantic -g` e gera também uma versão com
`-fsanitize=undefined -fno-sanitize-recover=all`. Os binários ficam em um
diretório temporário exclusivo, removido ao final. O código de saída é `0`
quando todas as verificações executadas passam e `1` quando alguma falha. Se o
Valgrind estiver ausente, o script informa que a etapa foi ignorada.

## Cobertura

- Os 24 cenários fixos verificam grafos direcionados, não direcionados,
  desconectados, sem arestas ou com um único vértice. Também testam pesos zero,
  negativos e elevados, duplicatas, vértices inválidos, alternativas com custos
  iguais e diferentes, múltiplas origens, fim de entrada e as quatro regressões
  de conversão numérica.
- A semente `602` gera 40 grafos, 20 de cada tipo. A bateria avalia cada origem,
  compara as distâncias com Floyd–Warshall e verifica os extremos, as arestas
  e o custo de cada caminho reconstruído.
- Os 8 casos complementares exercitam limites de conversão, tokens malformados,
  separação por espaços e linhas, fim de entrada e linha truncada.

## Resultados verificados

| Verificação | Resultado |
| --- | --- |
| GCC, cenários fixos | 24/24 aprovados |
| UBSan, cenários fixos | 24/24 aprovados |
| UBSan, grafos gerados | 214/214 combinações de grafo e origem aprovadas |
| UBSan, leitura complementar | 8/8 aprovados |
| Valgrind, cenários fixos | 24/24 aprovados, sem erros de memória ou blocos ainda alocados ao encerrar |

São 238 casos na bateria original e 8 complementares. As repetições dos casos
fixos com instrumentação não aumentam o total de casos distintos.
