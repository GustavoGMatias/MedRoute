#include <stdbool.h>
#include <stdlib.h>
#include "grafo.h"
#include <stdio.h>

struct grafo{
    int num_vertices;
    int num_arestas;
    bool direcionado;
    int **matriz;
};

Grafo* criar_grafo(int num_vertices, bool direcionado){
    if (num_vertices <= 0) return NULL;

    Grafo* novo = malloc(sizeof(Grafo));

    if(novo == NULL) return NULL;

    novo->num_vertices = num_vertices;
    novo->num_arestas = 0;
    novo->direcionado = direcionado;

    novo->matriz = malloc(num_vertices * sizeof(int*));
    if(novo->matriz == NULL){
        free(novo);
        return NULL;
    }
    for (int i = 0; i < num_vertices; i++) {
        novo->matriz[i] = malloc(num_vertices * sizeof(int));

        if(novo->matriz[i] == NULL){
          for(int j = 0; j < i; j++){
              free(novo->matriz[j]);
          }
            free(novo->matriz);
            free(novo);
            return NULL;
        } 
}
    for (int g = 0; g < num_vertices; g++){
        for(int h = 0; h < num_vertices; h++){
            if(g == h) {
                novo->matriz[g][h] = 0;
            }
            if(g != h){
                novo->matriz[g][h] = -1;
            }
    
            }
        }
        
        return novo;
    }

    bool inserir_aresta(Grafo* grafo, int origem, int destino, int peso){
        if(grafo == NULL || grafo->num_vertices <= origem|| grafo->num_vertices <= destino || origem < 0 || destino < 0 || peso < 0 ) return false;
        if(grafo->matriz[origem][destino] != -1) return false;

        grafo->matriz[origem][destino] = peso;
        grafo->num_arestas++;

        if(grafo->direcionado != 1){
            grafo->matriz[destino][origem] = peso;
        }

        return true;
    }

    bool liberar_grafo(Grafo* grafo){
        if(grafo == NULL) return false;

        for(int i = 0; i < grafo->num_vertices; i++){
                free(grafo->matriz[i]);
            }
    
        free(grafo->matriz);
        free(grafo);

        return true;
    }

    bool imprimir_grafo(Grafo* grafo){
        if(grafo == NULL) return 0;

        printf("Matriz de adjacência:\n\n");

        for (int i=0; i < grafo->num_vertices; i++){
            for (int j=0; j < grafo->num_vertices; j++){
            printf("%d ", grafo->matriz[i][j]);
            }
            printf("\n");
        }
        return 1;
    }
        