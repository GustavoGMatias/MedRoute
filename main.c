#include <stdbool.h>
#include <stdlib.h>
#include "grafo.h"
#include <stdio.h>
#include <limits.h>
#include <ctype.h>
#include <errno.h>
#include <string.h>

#define TAMANHO_LINHA 256

static bool ler_inteiro(char linha[], int *posicao, int *numero) {
    int i = *posicao;

    while (1) {
        while (isspace((unsigned char)linha[i]))
            i++;
        if (linha[i] != '\0')
            break;

        if (fgets(linha, TAMANHO_LINHA, stdin) == NULL)
            return false;
        if (strchr(linha, '\n') == NULL && !feof(stdin))
            return false;
        i = 0;
    }

    char *fim;
    errno = 0;
    long valor = strtol(&linha[i], &fim, 10);
    if (fim == &linha[i])
        return false;
    if (*fim != '\0' && !isspace((unsigned char)*fim))
        return false;

    *posicao = fim - linha;

    // Todos os campos do MedRoute rejeitam -1.
    if (errno == ERANGE || valor < INT_MIN || valor > INT_MAX)
        *numero = -1;
    else
        *numero = (int) valor;

    return true;
}

int main() {

    char linha[TAMANHO_LINHA] = "";
    int posicao = 0;
    int num_vertices, num_arestas, direcionado, origem;
    printf("MedRoute - Dijkstra\n\n");
    printf("Quantidade de vertices: ");
    if (!ler_inteiro(linha, &posicao, &num_vertices) || num_vertices <= 0)
        return 1;
    printf("Quantidade de arestas: ");
    if (!ler_inteiro(linha, &posicao, &num_arestas) || num_arestas < 0)
        return 1;
    printf("Grafo direcionado? (1 = Sim, 0 = Nao): ");
    if (!ler_inteiro(linha, &posicao, &direcionado) || (direcionado != 0 && direcionado != 1))
        return 1;
    long long max_arestas = (long long) num_vertices * (num_vertices - 1);

    if (direcionado == 0)
    max_arestas = max_arestas / 2;

    if (num_arestas > max_arestas) {
    printf("Quantidade de arestas invalida.\n");
    return 1;
}
    Grafo *grafo1 = criar_grafo(num_vertices, direcionado);
    if (grafo1 == NULL)
        return 1;

    printf("\nInforme as arestas (origem, destino e peso):\n");

    for (int i = 0; i < num_arestas; i++)
    {

        int inicio, destino, peso;
        printf("Aresta %d: ", i + 1);

        if (!ler_inteiro(linha, &posicao, &inicio) ||
            !ler_inteiro(linha, &posicao, &destino) ||
            !ler_inteiro(linha, &posicao, &peso))
        {
            liberar_grafo(grafo1);
            return 1;
        }

        if (!inserir_aresta(grafo1, inicio, destino, peso))
        {
            printf("Aresta invalida ou duplicada.\n");
            i--;
        }
    }

    printf("\nVertice de origem: ");
    if (!ler_inteiro(linha, &posicao, &origem) || origem < 0 || origem >= num_vertices)
    {
        liberar_grafo(grafo1);
        return 1;
    }

    long long *distancias = malloc(num_vertices * sizeof(long long));
    int *veio_de = malloc(num_vertices * sizeof(int));
    int *caminho = malloc(num_vertices * sizeof(int));

    if (distancias == NULL || veio_de == NULL || caminho == NULL)
    {
        free(distancias);
        free(veio_de);
        free(caminho);
        liberar_grafo(grafo1);
        return 1;
    }

    if (!dijkstra(grafo1, origem, distancias, veio_de))
    {
        free(distancias);
        free(veio_de);
        free(caminho);
        liberar_grafo(grafo1);
        return 1;
    }

    printf("\nResultados:\n");

    for (int i = 0; i < num_vertices; i++)
    {
        printf("\nDestino: %d\n", i);

        if (distancias[i] == LLONG_MAX)
        {
            printf("Destino inacessivel.\n");
            continue;
        }
        printf("Distancia: %lld\n", distancias[i]);

        int atual = i;
        int tamanho = 0;

        while (atual != -1)
        {
            caminho[tamanho] = atual;
            tamanho++;
            atual = veio_de[atual];
        }

        printf("Caminho: ");

        for (int j = tamanho - 1; j >= 0; j--)
        {
            printf("%d", caminho[j]);
            if (j > 0) {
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