#include <stdbool.h>
#include <stdlib.h>
#include "grafo.h"
#include <stdio.h>
#include <limits.h>
#include <ctype.h>
#include <errno.h>
#include <string.h>

enum resultado_leitura {
    LEITURA_OK,
    LEITURA_INVALIDA,
    LEITURA_FORA_DA_FAIXA
};

static enum resultado_leitura ler_inteiro(int *numero){
    static char linha[256];
    static char *inicio = linha;

    for (;;) {
        while (isspace((unsigned char)*inicio)) inicio++;
        if (*inicio != '\0') break;

        if (fgets(linha, sizeof(linha), stdin) == NULL)
            return LEITURA_INVALIDA;

        inicio = linha;
        if (strchr(linha, '\n') == NULL && !feof(stdin))
            return LEITURA_INVALIDA;
    }

    char *fim;
    errno = 0;
    long valor = strtol(inicio, &fim, 10);

    if (fim == inicio || (*fim != '\0' && !isspace((unsigned char)*fim)))
        return LEITURA_INVALIDA;

    inicio = fim;
    if (errno == ERANGE || valor < INT_MIN || valor > INT_MAX)
        return LEITURA_FORA_DA_FAIXA;

    *numero = (int)valor;
    return LEITURA_OK;
}

int main(){

    int num_vertices, num_arestas, direcionado, origem;

    printf("MedRoute - Dijkstra\n\n");

    printf("Quantidade de vertices: ");
    if(ler_inteiro(&num_vertices) != LEITURA_OK || num_vertices <= 0) return 1;

    printf("Quantidade de arestas: ");
    if(ler_inteiro(&num_arestas) != LEITURA_OK || num_arestas < 0) return 1;

    printf("Grafo direcionado? (1 = Sim, 0 = Nao): ");
    if(ler_inteiro(&direcionado) != LEITURA_OK || (direcionado != 0 && direcionado != 1)) return 1;

    Grafo* grafo1 = criar_grafo(num_vertices, direcionado);
    if(grafo1 == NULL) return 1;

    printf("\nInforme as arestas (origem, destino e peso):\n");

    for (int i = 0; i < num_arestas; i++){

        int inicio, destino, peso;

        printf("Aresta %d: ", i+1);

        enum resultado_leitura leitura_inicio = ler_inteiro(&inicio);
        enum resultado_leitura leitura_destino = ler_inteiro(&destino);
        enum resultado_leitura leitura_peso = ler_inteiro(&peso);

        if(leitura_inicio == LEITURA_INVALIDA ||
           leitura_destino == LEITURA_INVALIDA || leitura_peso == LEITURA_INVALIDA){
            liberar_grafo(grafo1);
            return 1;
        }

        if(leitura_inicio == LEITURA_FORA_DA_FAIXA ||
           leitura_destino == LEITURA_FORA_DA_FAIXA || leitura_peso == LEITURA_FORA_DA_FAIXA ||
           !inserir_aresta(grafo1, inicio, destino, peso)){
            printf("Aresta invalida ou duplicada.\n");
            i--;
        }
    }

    printf("\nVertice de origem: ");
    if(ler_inteiro(&origem) != LEITURA_OK || origem < 0 || origem >= num_vertices){
        liberar_grafo(grafo1);
        return 1;
    }

    long long *distancias = malloc(num_vertices * sizeof(long long));
    int *veio_de = malloc(num_vertices * sizeof(int));
    int *caminho = malloc(num_vertices * sizeof(int));

    if(distancias == NULL || veio_de == NULL || caminho == NULL){
        free(distancias);
        free(veio_de);
        free(caminho);
        liberar_grafo(grafo1);
        return 1;
    }

    if(!dijkstra(grafo1, origem, distancias, veio_de)){
        free(distancias);
        free(veio_de);
        free(caminho);
        liberar_grafo(grafo1);
        return 1;
    }

    printf("\nResultados:\n");

    for (int i = 0; i < num_vertices; i++){

        printf("\nDestino: %d\n", i);

        if(distancias[i] == LLONG_MAX){
            printf("Destino inacessivel.\n");
            continue;
        }

        printf("Distancia: %lld\n", distancias[i]);

        int atual = i;
        int tamanho = 0;

        while(atual != -1){
            caminho[tamanho] = atual;
            tamanho++;
            atual = veio_de[atual];
        }

        printf("Caminho: ");

        for(int j = tamanho-1; j >= 0; j--){
            printf("%d", caminho[j]);

            if(j > 0){
                printf(" -> ");
            }
        }
        printf("\n");
    }

    free(distancias);
    free(veio_de);
    free(caminho);
    liberar_grafo(grafo1);

    return 0;
}
