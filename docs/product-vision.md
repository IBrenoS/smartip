# SmartTrip — visão do produto

**SmartTrip — Laboratório interativo de otimização de deslocamentos.** Projeto de Cálculo de Uma Variável, tema Otimização no Cotidiano. O problema central é: como realizar uma viagem entre dois pontos de Salvador consumindo a menor quantidade possível de combustível ou energia, considerando diferentes trajetos, velocidades e condições de trânsito? Engenharia física e visualização 3D apoiam a resolução matemática.

## Estado consolidado (M01–M05)

M01–M04 estão homologados e M05 permanece **Em validação**, após consolidação acadêmica, funcional e visual dos cinco ambientes principais. A experiência utiliza `Planejamento em Salvador` como fluxo principal da rota `/simulation` (mantendo o experimento de movimento uniforme em pista reta de forma complementar até a conclusão de M06), organiza o catálogo visual em `/vehicles` com os quatro GLBs e seis fontes energéticas, apresenta `/mathematics` como lousa digital interativa em seis etapas com ampliação para sala de aula, e removeu a rota preparatória `/presentation`.

## Ambientes

| Ambiente | Rota | Papel consolidado |
| --- | --- | --- |
| Visão geral | `/` | Compreender o problema cotidiano, o propósito do SmartTrip e os resultados dos cenários ativos |
| Veículos | `/vehicles` | Explorar os quatro modelos 3D, verificar combustíveis compatíveis e aplicá-los à viagem ou ao estudo |
| Simulação | `/simulation` | Planejar e analisar uma viagem em Salvador (com experimento complementar de movimento uniforme) |
| Matemática | `/mathematics` | Compreender e comprovar a solução ótima na lousa digital interativa (funções, derivadas, extremos e gráficos) |
| Comparação | `/comparison` | Observar benefícios, custos e compensações de tempo do cenário ativo; escopo completo de múltiplos cenários planejado em M07 |

## Regras científicas

Parâmetros internos mantêm origem, unidade, método e limites. Dados oficiais de ciclo PBEV são referências contextuais, não calibração do modelo de velocidade constante. Massa, coeficientes, área frontal, eficiência e consumo basal dos perfis são estimativas; a geometria do GLB não mede essas grandezas. Litros e kWh exigem bases separadas para comparação (e em veículos elétricos distingue-se energia consumida da bateria da energia faturada na rede). Classes viárias `waytype` do OpenRouteService (0–10) são categorias estruturais com faixas de velocidade simuladas por condição de trânsito, não limites legais de velocidade. Os cálculos alimentam simulação, gráficos e demonstração de uma fonte única, conforme [fundamentação física](physical-foundation.md) e [fundamentação matemática](mathematical-foundation.md). A cobertura dos seis conteúdos está em [requisitos acadêmicos](academic-requirements.md); o sequenciamento está no [roadmap](development-roadmap.md).
