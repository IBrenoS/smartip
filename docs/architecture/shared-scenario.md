# Cenário compartilhado — contrato M03 preservado no M04

`SharedScenarioProvider` vive no layout raiz e mantém quatro estados distintos:

| Estado | Identidade e responsabilidade |
| --- | --- |
| `selectedVehicleId` | Veículo em exploração no catálogo, sem modificar estudo ou execução. |
| `mathStudy: { id, input, result }` | Estudo confirmado, com `profileId`, fonte, distância, velocidade de comparação, faixa e preço. O rascunho inválido fica local ao laboratório. |
| `vehicleId`, `energySource`, `customPrices` | Configuração energética e identidade visual da simulação. `vehicleId` resolve asset, raio e perfil físico pela mesma entrada de `lib/vehicle-catalog.ts`. |
| `motion` de `useSimulation` | Configuração cinemática e relógio; execução em andamento ou pausada não é alterada por exploração ou estudo matemático. |

O catálogo canônico associa fabricante, modelo, versão, ano, categoria, fontes, perfil `scientific-market-data.ts`, contrato 3D e GLB por ID estável. Nenhum coeficiente matemático é copiado para o catálogo. O GLB histórico `/smarttrip-vehicle.glb` permanece preservado e não é selecionável. Dolphin e Hilux usam geometria própria aproximada, identificada na interface e nos contratos.

`selectCatalogVehicle` altera apenas a exploração. `applySelectedToStudy` preserva a fonte e o preço do estudo quando compatíveis; caso contrário, escolhe a primeira fonte válida, usa o preço cadastrado ou personalizado dessa fonte e comunica a troca. Só substitui o estudo após `evaluateStudy`. `applySelectedToSimulation` exige `motion.status=ready`, valida física, energia, fonte, preço e raio, e só então troca identidade e configuração. A seleção direta na página de simulação segue a mesma validação. Uma troca de fonte válida no laboratório continua atualizando imediatamente o estudo confirmado; entradas inválidas preservam o último resultado válido.

`importSimulationToStudy` exige velocidade positiva e resultado calculável, preservando a faixa quando possível. `applyStudyToSimulation` aceita comparação ou ótimo isolado, exige simulação pronta e valida configuração cinemática, parâmetros físicos, perfil, fonte e preço antes da atualização conjunta. Uma execução ativa, pausada ou concluída exige reinício explícito. Nenhuma transferência reinicia uma execução. A distinção entre litros, kWh da bateria, kWh da rede e custo está em `lib/energy.ts` e [contrato energético](energy-model.md).

Navegação entre páginas preserva os estados durante a sessão; recarregar a página repõe os cenários iniciais. Não há persistência em banco, dados de trânsito ou navegação urbana. `window.__smarttrip` é apenas instrumento de desenvolvimento, ativado por `?diagnostics=1` fora de produção.
