#include <stdbool.h>
#include <stdlib.h>
#include <stdio.h>
#include "grafo.h"

int main(){

    Grafo* grafo1 = criar_grafo(4, 0);
    inserir_aresta(grafo1, 0,2,7);
    imprimir_grafo(grafo1);
    liberar_grafo(grafo1);
    

    return 0;
}