# Requisitos acadêmicos — SmartTrip

## Problema central

**Barema oficial — Tema 8, Otimização no cotidiano:** “Resolver um problema real de otimização, identificando uma situação cotidiana que possa ser modelada matematicamente e utilizando derivadas para encontrar uma solução ótima.” O protótipo digital deve permitir alterar parâmetros e observar a solução ótima.

Como realizar um deslocamento com o menor consumo possível de combustível ou energia? A menor distância é objetivo complementar futuro da navegação; custo e tempo apoiam a decisão. O estudo atual usa velocidade constante em pista plana; trajetos alternativos e trânsito são escopo futuro. Aproveitamento de espaço não é modelado.

| Conteúdo obrigatório | Milestones responsáveis | Comprovação exigida |
| --- | --- | --- |
| Funções | M02, M03, M08 | Identificar v, domínio positivo, intervalo admissível e unidades; exibir q(v), Q(v), T(v) e K(v) do cenário válido. |
| Construção de modelos matemáticos | M02, M03, M05, M08 | Mostrar origem conceitual de a, bv² e c/v, coeficientes do perfil, Q=dq, hipóteses e proveniência. |
| Derivadas | M02, M03, M08 | Aplicar regras de potência a Q, apresentar Q′, Q″ e avaliações numéricas do motor. |
| Máximos e mínimos | M02, M03, M08 | Resolver Q′=0 quando aplicável, classificar pelo sinal de Q″, comparar fronteiras e tratar casos degenerados. |
| Problemas de otimização | M02, M03, M05, M07, M08 | Formular consumo total como objetivo, impor intervalo, concluir velocidade ótima e economia frente à comparação. |
| Interpretação gráfica | M03, M07, M08 | Ler Q, q, Q′, Q″, T e K com eixos e unidades, fronteiras, referência e ótimo energético identificados. |

**Estado após a correção final de M03, ainda em validação:** `lib/energy.ts` implementa `q(v)=a+bv²+c/v`; `lib/optimization.ts` fornece derivadas analíticas, críticos, classificação, extremos, economia e avaliação pontual. A rota `/mathematics` apresenta as sete etapas da resolução de Q, seis perspectivas gráficas, comparação e conclusão com dados de um único estudo confirmado, inclusive enquanto o usuário corrige um rascunho inválido. Transferências com a simulação são ações explícitas e só se aplicam após validação; a execução ativa ou pausada não é reiniciada. A [matriz de comprovação M03](validation/milestone-M03.md) relaciona cada conteúdo do barema a evidências e testes. Não há rotas urbanas nem trânsito dinâmico. Referências de PBEV são ciclos de ensaio e não calibram a curva de velocidade constante. Consulte [fundamentação matemática](mathematical-foundation.md), [física](physical-foundation.md) e [contrato energético](architecture/energy-model.md).
