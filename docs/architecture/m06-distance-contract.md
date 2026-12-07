# Contrato de distâncias do plano confirmado

O `ConfirmedTripPlan` do M05 é a fonte de verdade da futura viagem. Este documento especifica a interpretação dos dados já registrados; a execução temporal pertence ao M06 e ainda não foi implementada.

| Dado | Campo | Unidade e significado |
| --- | --- | --- |
| Distância geodésica da geometria | `geometry.geometryTotalM` e `geometry.cumulativeMeters` | Metros medidos pela polilinha entre vértices. `cumulativeMeters[i]` localiza o vértice `coordinates[i]` no eixo geométrico. |
| Distância reconciliada do percurso | `geometry.orsSummaryDistanceM` | Metros informados pelo resumo ORS; é a base da distância de deslocamento usada no cálculo energético. `geometry.reconciliationFactor = orsSummaryDistanceM / geometryTotalM`. |
| Distâncias dos trechos | `segments[].startCumulativeM`, `endCumulativeM`, `geometryDistanceM`, `distanceM`, `distanceKm` | Início e fim acumulados e `geometryDistanceM` estão no eixo geodésico. `distanceM = geometryDistanceM × reconciliationFactor` e `distanceKm = distanceM / 1000`, sem arredondamento interno. A soma dos `distanceM` representa a distância reconciliada, sujeita apenas à tolerância de ponto flutuante. |
| Eventos de parada | `stopEvents[].atDistanceM` e `coordinate` | Posição projetada no eixo geodésico e coordenada sobre a polilinha. O evento é localizado por `atDistanceM` em `geometry.cumulativeMeters`; a distância matemática percorrida até ele é `atDistanceM × reconciliationFactor`. A espera `waitS` não adiciona deslocamento. |

Na futura execução temporal, cada trecho deverá consumir sua `distanceM` reconciliada para o relógio e sua posição correspondente no eixo geométrico para a animação. Uma conversão explícita pelo fator vincula os dois eixos. Não se deve acumular `distanceM` diretamente sobre `geometry.cumulativeMeters`, nem interpretar `stopEvents[].atDistanceM` como distância reconciliada.

Uma nova consulta ou alteração de parâmetros produz um planejamento em edição; não altera silenciosamente o `ConfirmedTripPlan` já confirmado. Uma confirmação posterior substitui explicitamente o plano da sessão.
