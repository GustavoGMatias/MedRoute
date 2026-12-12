#ifndef GRAFO_H
#define GRAFO_H

#include <stdbool.h>


typedef struct grafo Grafo;

Grafo* criar_grafo(int num_vertices, bool direcionado);
bool inserir_aresta(Grafo* grafo, int origem, int destino, int peso);
bool liberar_grafo(Grafo* grafo);
bool imprimir_grafo(Grafo* grafo);

#endif

