# Requisitos acadêmicos — SmartTrip

## Problema central

Como realizar um deslocamento entre dois pontos com o menor consumo possível de combustível ou energia, considerando trajetos, velocidades e condições de trânsito? O produto pertence à disciplina de Cálculo de Uma Variável, tema **Otimização no Cotidiano**. A simulação atual só representa velocidade constante em pista plana; trajetos alternativos e trânsito são escopo futuro.

| Conteúdo obrigatório | Milestones responsáveis | Comprovação exigida |
| --- | --- | --- |
| Funções | M02, M03, M08 | Definição de variável, domínio, unidades e função de consumo/custo; execução com parâmetros rastreáveis. |
| Construção de modelos matemáticos | M02, M05, M08 | Hipóteses, origem dos parâmetros, equações, faixa de validade e comparação entre modelo e cenário. |
| Derivadas | M02, M03, M08 | Derivação correta, interpretação de taxas e testes numéricos independentes. |
| Máximos e mínimos | M02, M03, M08 | Pontos críticos, fronteiras, classificação e comprovação do extremo no domínio. |
| Problemas de otimização | M02, M03, M05, M07, M08 | Função objetivo, restrições, solução e interpretação do consumo mínimo. |
| Interpretação gráfica | M03, M07, M08 | Gráficos gerados do motor único, eixos/unidades, leitura de tendências e relação com a solução analítica. |

**Estado após M02, em validação:** `lib/energy.ts` implementa `q(v)=a+bv²+c/v`; `lib/optimization.ts` fornece derivadas analíticas, críticos, classificação, extremos, economia e amostragem pontual no domínio e no intervalo admissível. M03 ainda deve apresentar a resolução e os gráficos na interface. Não há rotas urbanas nem trânsito dinâmico. Referências de PBEV são ciclos de ensaio e não calibram a curva de velocidade constante. Consulte [fundamentação matemática](mathematical-foundation.md), [física](physical-foundation.md) e [contrato energético](architecture/energy-model.md).
