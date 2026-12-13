# MedRoute · Interface de Dijkstra

A interface mostra os caminhos mínimos calculados pelo programa em C.
Os modos **Acadêmico** e **Hospitalar** compartilham o grafo e os resultados.

## Executar

Use Python 3.9 ou superior e GCC no `PATH`. Na raiz do projeto, inicie o servidor.

```sh
python3 interface/server.py
```

Abra <http://127.0.0.1:8000>. Para mudar a porta, acrescente `--port 8080` ao
comando e abra <http://127.0.0.1:8080>. Encerre com `Ctrl+C`.

O servidor usa a biblioteca padrão do Python e compila `main.c` e `grafo.c` em
um diretório temporário a cada inicialização. Reinicie o servidor após alterar
o código C. Para testar o núcleo, execute `python3 tests/test_medroute.py`
na raiz do projeto. Veja os [requisitos dos testes](../tests/README.md).

## Calcular uma rota

1. Selecione a origem **0** no grafo ou na lista e pressione **Executar**.
2. Escolha o destino **5**. O caminho `0 → 2 → 3 → 5` tem custo **15** (4 + 5 + 6).
3. Selecione **6**. O símbolo `∞` indica que a origem não alcança esse vértice.
4. Em **Configurações**, alterne para **Hospitalar** para ver os nomes das unidades.

![Caminho mínimo entre os vértices 0 e 5](screenshots/caminho.png)

Trocar o destino reutiliza o cálculo. Mudar a origem ou editar o grafo exige
uma nova execução. Com o mouse ou por toque, arraste os vértices ou o fundo.
Ajuste o zoom e use **Enquadrar** para recentralizar. No teclado, use `Tab` para navegar,
`Enter` ou `Espaço` para selecionar e as setas para mover um vértice.

## Edição e limites

- Em **Editar grafo**, adicione ou remova vértices e crie, edite ou remova
  arestas. No modo hospitalar, também é possível editar o nome e o tipo da unidade.
  Remover um vértice exclui suas arestas e renumera os índices restantes.
- A interface aceita até **32 vértices** e **256 arestas**, com pesos inteiros
  de **0 a 2147483647**. Laços e arestas duplicadas são rejeitados.
- Em **Opções do grafo**, altere o direcionamento ou restaure o exemplo.
  Para voltar ao grafo não direcionado, remova uma aresta de cada par de sentidos opostos.
- As edições são temporárias. Recarregar a página ou restaurar o exemplo descarta as alterações.
- O servidor local recebe o grafo em `POST /api/routes` e limita cada execução do C a três segundos.

## Resultados e análise

O painel reúne [distâncias e caminhos](screenshots/resultados.png), a
[matriz de adjacência](screenshots/matriz.png), os [vetores](screenshots/vetores.png)
e a complexidade do algoritmo. A matriz usa `0` na diagonal e `−1` para arestas
ausentes. A interface deduz cada predecessor pelo penúltimo vértice do caminho
recebido do C. A origem e os destinos inalcançáveis têm predecessor `−1`.

A animação percorre as arestas do caminho final. É possível pausar, avançar,
voltar, reiniciar e ajustar a velocidade. A ordem de visita e os relaxamentos
internos de Dijkstra não são exibidos. Com movimento reduzido, a rota aparece
completa e os controles permitem avançar uma aresta por vez.

Veja também a [edição de arestas](screenshots/edicao.png), o
[modo hospitalar](screenshots/hospitalar.png) e a [tela no celular](screenshots/movel.png).

## Referências hospitalares

O cenário usa nomes de hospitais de João Pessoa (PB). O centro de distribuição,
as conexões e os pesos são fictícios e servem apenas para fins acadêmicos.
Em **Matriz** e **Vetores**, abra **Identificação dos vértices** para consultar os índices.

| Índice inicial | Rótulo | Instituição ou unidade do exemplo |
| --- | --- | --- |
| 0 | CD | Centro de Distribuição (fictício) |
| 1 | Trauma | [Hospital de Emergência e Trauma Senador Humberto Lucena](https://paraiba.pb.gov.br/diretas/saude/arquivos-1/cib-2025/resolucao_cib-pb-no-107-2025-par-rue_1o_macrorregiao_de_saude.pdf#page=118) |
| 2 | HULW | [Hospital Universitário Lauro Wanderley](https://www.gov.br/hubrasil/pt-br/hospitais-universitarios/regiao-nordeste/hulw-ufpb/acesso-a-informacao/institucional/sobre) |
| 3 | Laureano | [Hospital Napoleão Laureano](https://cnes2.datasus.gov.br/Mod_Conjunto.asp?VCo_Unidade=2507502399741) |
| 4 | São Vicente | [Hospital São Vicente de Paulo](https://paraiba.pb.gov.br/diretas/saude/arquivos-1/cib-2025/resolucao-cib-pb-no-05-2025-atualizacao-do-plano-estadual-de-oncologia-1.pdf#page=32) |
| 5 | HNSN | [Hospital Nossa Senhora das Neves](https://www.paraiba.pb.gov.br/diretas/saude/arquivos-1/cib-2025/resolucao_cib-pb-no-107-2025-par_rue_1o_macrorregiao_de_saude_compressed.pdf#page=106) |
| 6 | Edson Ramalho | [Hospital General Edson Ramalho](https://static.paraiba.pb.gov.br/2017/01/Diario-Oficial-13-01-2017.pdf#page=24) |

A [PB Saúde](https://www.pbsaude.pb.gov.br/noticias/repositorio-noticias/pb-saude-anuncia-nova-diretora-do-hospital-do-servidor-general-edson-ramalho)
usa o nome Hospital do Servidor General Edson Ramalho para a unidade de índice 6.

## Assistência de IA

O desenvolvimento da interface, a documentação e a verificação do projeto
contaram com assistência de inteligência artificial.
