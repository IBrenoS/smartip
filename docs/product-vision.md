# SmartTrip — visão do produto

## Estado e propósito

**Decisão aprovada:** a raiz do repositório contém a única aplicação ativa. O SmartTrip é um laboratório virtual de engenharia automotiva e otimização matemática para a disciplina de Cálculo de Uma Variável, no tema Otimização no Cotidiano. Deve simular, analisar e otimizar deslocamentos veiculares por meio de modelos físicos, cálculo diferencial e representação 3D. Seu diferencial acadêmico é mostrar dinamicamente, com parâmetros e passos rastreáveis, como se obtém e se comprova uma solução ótima.

**Existente, verificado no código:** inspeção de um GLB, vistas e controles 3D, simulação cinemática a velocidade constante, relógio físico com escala de reprodução, distância, rotação de rodas, telemetria e apresentação das equações cinemáticas. O [README](../README.md) descreve a execução; as evidências históricas permanecem em `docs/technical-research/` e `docs/validation/`.

**Implementado no Incremento 01:** resistência ao rolamento e aerodinâmica, tração de equilíbrio, força líquida, potência mecânica nas rodas, trabalho, gráficos de velocidade e vetores 3D com perfil experimental não calibrado. **Planejado:** consumo, custo, derivadas, otimização, catálogo e comparação.

## Compromisso acadêmico

O produto deve abordar funções, construção de modelos matemáticos, derivadas, máximos e mínimos, problemas de otimização e interpretação gráfica. A velocidade é a variável independente; os demais parâmetros ficam constantes em cada resolução. A demonstração analítica deve usar os mesmos resultados numéricos da simulação e dos gráficos. A [fundamentação matemática](mathematical-foundation.md) fixa o modelo inicial, seu domínio e as condições de validade; a [fundamentação física](physical-foundation.md) explicita suas hipóteses.

As sete aulas da disciplina são a referência acadêmica para os métodos de Cálculo. **Pendência:** os materiais das aulas não foram encontrados no repositório nesta inspeção; não há citação de aula, página ou bibliografia a atribuir.

## Ambientes funcionais planejados

| Módulo conceitual | Responsabilidade | Estado |
| --- | --- | --- |
| Vehicle Studio | Selecionar, configurar e inspecionar veículos 3D | Inspeção de um veículo existente; seleção e catálogo planejados |
| Physics Lab | Experimentar massa, forças resistivas, aerodinâmica e potência | Implementado com perfil hipotético não calibrado; sem CFD |
| Simulation Lab | Simular deslocamento, distância, tempo, consumo e custo | Cinemática existente; consumo e custo planejados |
| Mathematics Lab | Construir funções, derivar, localizar críticos, analisar gráficos e comprovar o ótimo | Equações cinemáticas existentes; resolução analítica planejada |
| Comparative Lab | Comparar veículos, velocidades, condições e resultados econômicos e energéticos | Planejado |

São módulos de **uma aplicação**, sem decisão ainda sobre telas ou navegação. A organização será definida na engenharia de UX/UI.

## Escopo e princípios

**Planejado:** motorizações a gasolina, etanol, diesel e elétrica. Veículos híbridos ficam fora do escopo inicial. A comparação deverá respeitar as unidades: litros e kWh não são grandezas equivalentes; custo monetário ou energia convertida por uma hipótese explícita podem servir de base comum.

**Princípios aprovados:** rigor matemático, fundamentação científica, transparência dos cálculos, interatividade, precisão numérica, consistência entre simulação, gráficos e demonstrações, qualidade visual profissional e rastreabilidade das decisões matemáticas. Modelos físicos e matemáticos devem ficar separados da interface e do 3D, com uma única fonte de resultados.

**Decisões pendentes:** seleção de automóveis, parâmetros científicos calibrados, limites de velocidade aplicáveis por cenário, organização de UX/UI e critérios quantitativos de desempenho para comparação simultânea.
