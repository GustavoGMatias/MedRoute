# MedRoute

O MedRoute usa o **algoritmo de Dijkstra em C** para calcular caminhos de menor custo em grafos ponderados.
Na simulação de logística hospitalar, uma única execução encontra a rota de menor custo do centro de distribuição até cada hospital alcançável.

![Modo hospitalar do MedRoute com a rota do centro de distribuição ao Hospital Nossa Senhora das Neves e custo total 15](interface/screenshots/hospitalar.png)

O exemplo usa nomes de hospitais de João Pessoa (PB). **O centro de distribuição, as conexões e os pesos são fictícios.** O projeto tem finalidade acadêmica.

## Identificação acadêmica

| Campo | Informação |
| --- | --- |
| Aluno | Gustavo Gabriel Amorim Matias |
| Matrícula | `20250018575` |
| Instituição | Universidade Federal da Paraíba (UFPB) |
| Curso | Ciência da Computação |
| Disciplina | Estrutura de Dados I — 2026.2 |
| Professor | Daniel Faustino Lacerda de Souza |
| Trabalho | Algoritmo 9 — Dijkstra |

## Execução em C

Na raiz do projeto, compile os dois arquivos C com GCC e execute o programa.

```sh
gcc -std=c17 -Wall -Wextra -Wpedantic main.c grafo.c -o medroute
./medroute
```

### Formato da entrada

O programa lê inteiros em base 10, separados por espaços, tabulações ou quebras de linha.

| Ordem | Campo | Valores aceitos |
| --- | --- | --- |
| 1 | `V` | Quantidade de vértices, maior que zero. Os índices vão de `0` a `V - 1`. |
| 2 | `E` | Quantidade de arestas, a partir de zero. |
| 3 | `direcionado` | `0` para grafo não direcionado ou `1` para direcionado. |
| 4 | `u v peso` | Uma tripla por aresta, de `u` para `v`, com índices distintos e peso de `0` a `INT_MAX` (`2147483647` com `int` de 32 bits). |
| 5 | `origem` | Índice do vértice de partida, após as `E` arestas válidas. |

Em um grafo direcionado, o limite é `V × (V - 1)` arestas. Em um grafo não direcionado,
o limite é `V × (V - 1) / 2`, pois `u v` e `v u` representam a mesma conexão.

O programa solicita outra tripla se a aresta for um laço, estiver duplicada, tiver um extremo
inexistente ou um peso fora da faixa. Se a entrada estiver incompleta, contiver texto como `3abc`
ou exceder o limite da linha, o programa encerra com código `1`.

### Exemplo da rede hospitalar

O grafo da captura tem sete vértices, nove arestas não direcionadas e origem `0`.
Cole a entrada no terminal ou salve-a em `entrada.txt` e execute `./medroute < entrada.txt`.

```text
7
9
0
0 1 8
0 2 4
1 2 6
1 3 9
2 3 5
2 4 7
3 4 3
3 5 6
4 5 8
0
```

O caminho até o Hospital Nossa Senhora das Neves (`5`) passa pelo HULW (`2`) e pelo Hospital Napoleão Laureano (`3`).
A soma dos pesos é **4 + 5 + 6 = 15**. O vértice `6` está isolado.

<details>
<summary>Saída esperada para os sete destinos</summary>

O bloco reproduz a saída do executável após as solicitações de entrada.

```text
Resultados:

Destino: 0
Distancia: 0
Caminho: 0

Destino: 1
Distancia: 8
Caminho: 0 -> 1

Destino: 2
Distancia: 4
Caminho: 0 -> 2

Destino: 3
Distancia: 9
Caminho: 0 -> 2 -> 3

Destino: 4
Distancia: 11
Caminho: 0 -> 2 -> 4

Destino: 5
Distancia: 15
Caminho: 0 -> 2 -> 3 -> 5

Destino: 6
Destino inacessivel.
```

</details>

## Interface web

Extra desenvolvido com auxílio de IA para visualizar os resultados. O trabalho avaliado é a implementação em C.

Com Python 3.9 ou superior e GCC no `PATH`, inicie o servidor na raiz do projeto.

```sh
python3 interface/server.py
```

Abra <http://127.0.0.1:8000>, selecione a origem **0**, pressione **Executar** e escolha o destino **5**.
Em **Configurações**, alterne entre **Acadêmico** e **Hospitalar** para ver os índices ou os nomes das unidades.
Encerre o servidor com `Ctrl+C`.

O servidor compila o núcleo em C em um diretório temporário ao iniciar.
Cada execução calcula todos os destinos. Trocar o destino reutiliza a resposta.
Mudar a origem ou editar o grafo exige um novo cálculo.

A [documentação da interface](interface/README.md) detalha a edição do grafo, a reprodução das rotas,
os painéis de análise e as referências hospitalares.

## Implementação

### TAD Grafo

O tipo abstrato de dados (TAD) `Grafo` expõe suas operações em [grafo.h](grafo.h).
A definição da estrutura fica em [grafo.c](grafo.c), que gerencia a alocação e a liberação da
[matriz de adjacência](interface/screenshots/matriz.png).

A célula `matriz[u][v]` guarda o peso da aresta de `u` para `v`.
A diagonal vale `0` e a ausência de aresta é representada por `-1`, o que permite conexões de custo zero.
Em grafos não direcionados, a inserção também preenche `matriz[v][u]`.

### Algoritmo de Dijkstra

1. Atribui distância zero à origem e infinito (`LLONG_MAX`) aos demais vértices.
2. Entre os vértices ainda não visitados, seleciona o de menor distância finita e o marca como visitado. Como os pesos são não negativos, essa distância já é definitiva.
3. Percorre a linha desse vértice na matriz. Para cada vizinho ainda não visitado, soma a distância atual ao peso da aresta. Se o custo for menor que o registrado, atualiza `distancias` e `veio_de`. Essa operação é o **relaxamento**.
4. Repete a seleção até não restar vértice alcançável sem visita.

Para reconstruir uma rota, [main.c](main.c) segue os predecessores desde o destino e imprime a sequência em ordem inversa.
No exemplo, a busca pelos predecessores percorre `5 → 3 → 2 → 0` e a saída mostra `0 → 2 → 3 → 5`.

### Complexidade

| Recurso | Pior caso | Justificativa |
| --- | --- | --- |
| Tempo de Dijkstra | O(V²) | Até V iterações, cada uma com uma busca linear e a leitura de uma linha da matriz. |
| Espaço do grafo | O(V²) | A matriz reserva uma célula para cada par de vértices. |
| Espaço auxiliar | O(V) | Os vetores de visitas, distâncias, predecessores e reconstrução crescem linearmente. |

## Estrutura do projeto

| Arquivo ou diretório | Responsabilidade |
| --- | --- |
| [main.c](main.c) | Leitura, validação da entrada, reconstrução e impressão dos caminhos. |
| [grafo.h](grafo.h) e [grafo.c](grafo.c) | Contrato e implementação do TAD Grafo e de Dijkstra. |
| [interface/server.py](interface/server.py) | Servidor local e comunicação com o executável C. |
| [interface/](interface/) | Página HTML, estilos, interação em JavaScript e capturas de tela. |
| [tests/](tests/) | Testes automatizados e documentação da validação. |

## Testes

A bateria requer Python 3.9 ou superior, GCC com suporte ao UndefinedBehaviorSanitizer (UBSan)
e um ambiente com `int` de 32 bits. O script detecta o Valgrind quando disponível.

```sh
python3 tests/test_medroute.py
```

| Grupo | Casos aprovados |
| --- | ---: |
| Cenários fixos | 24/24 |
| Combinações de grafo e origem comparadas com Floyd–Warshall | 214/214 |
| Casos complementares de leitura de inteiros | 8/8 |
| **Total de casos distintos** | **246/246** |

A [bateria de testes](tests/README.md) gera 40 grafos com a semente `602`, compara as distâncias
com Floyd–Warshall e verifica as arestas e o custo de cada caminho.
Os 24 cenários fixos também passaram com UBSan e Valgrind, sem erros detectados ou blocos de memória
ainda alocados ao encerrar. Essas repetições ficam fora do total de casos distintos.

## Limitações

- A matriz ocupa espaço quadrático mesmo em grafos com poucas arestas.
- Os pesos devem ser inteiros não negativos. Em caso de empate, o programa apresenta um dos caminhos mínimos.
- A leitura no terminal usa um buffer de 256 bytes por linha. Todos os valores de entrada devem caber em `int`. As distâncias acumuladas usam `long long`.
- A interface aceita até 32 vértices e 256 arestas. Recarregar a página descarta as edições.
- A animação exibe o caminho final. A ordem de visita e os relaxamentos internos ficam fora da visualização.

## Assistência de inteligência artificial

O TAD Grafo e a implementação do algoritmo de Dijkstra (grafo.h e grafo.c) foram desenvolvidos por mim em C. Utilizei IA apenas como apoio para gerar casos de teste automatizados, revisar a formatação deste README e estruturar a interface web de visualização.

## Vídeo de apresentação

https://www.youtube.com/watch?v=RKISbx_UYQA
