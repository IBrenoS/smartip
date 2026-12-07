# Cenário compartilhado — estado consolidado

`SharedScenarioProvider` vive no layout raiz e mantém estados independentes para evitar acoplamentos implícitos entre exploração, planejamento geográfico, estudo matemático e experimento uniforme:

| Estado | Responsabilidade |
| --- | --- |
| `selectedVehicleId` | Veículo em exploração no catálogo `/vehicles`, sem modificar estudo, viagem ou simulação em andamento. |
| `tripPlanner` | Configuração e resultado do planejamento em Salvador: `draftOrigin`, `draftDestination`, `vehicleId`, `energySource`, `customPrices`, `trafficCondition`, `customTraffic`, `resolvedRoute` (que fixa origem/destino exatos da resposta ORS/contingência) e `selectedRouteIndex`. Preservado na navegação entre ambientes. |
| `confirmedTripPlan` | Plano confirmado (`ConfirmedTripPlan` com `kind` e `unit` próprios) independente do planejamento em edição e da execução temporal. |
| `mathStudy` + `importedSegmentContext` | Estudo confirmado em `/mathematics` e procedência opcional de trecho importado de rota (`importedInput` preservado para identificar variações sem perder a origem). |
| `vehicleId`, `energySource`, `customPrices`, `motion` | Estado exclusivo do experimento complementar de movimento uniforme em pista reta; não sincroniza implicitamente com `tripPlanner`. |

As alterações de preço, veículo, fonte ou trânsito em `tripPlanner` são validadas com `evaluateTrip` antes de atualizar o estado, preservando o último resultado válido em caso de valores inválidos ou extremos. Respostas ORS ou Overpass obsoletas são canceladas/descartadas quando a origem ou o destino em edição mudam durante uma consulta, e a confirmação de plano é bloqueada enquanto houver alteração pendente de origem/destino sem nova consulta.
