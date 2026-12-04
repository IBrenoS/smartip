# SPK-04 — Relatório de validação web

Data: 2026-12-04. Escopo: prova de conceito isolada, sem motor matemático nem remodelagem do veículo. Status dos 18 critérios: **18 PASS, 0 FAIL, 0 BLOCKED**; o timestamp exato do primeiro frame apresentado pela GPU é uma medição adicional **BLOCKED**. O detalhamento individual está em `validation-results.json`.

## Diagnóstico do ambiente

O repositório `D:\smartip` continha apenas `spikes/01-blender-integration`, `spikes/02-vehicle-prototype` e `spikes/03-asset-export`; não havia aplicação web, `package.json` ou dependências instaladas na raiz. Não havia repositório Git em `D:\smartip`. Foram verificados Node.js 24.12.0, npm 11.6.2 e Chrome 158.0.8127.108. O spike usa Next 16.5.0, React 19.3.1, Three 0.187.0, Fiber 9.8.2 e Drei 10.7.9. As faixas de peer dependencies foram consultadas antes da instalação. O lockfile preserva as resoluções exatas.

## Asset e contrato

`node scripts/validate-glb.mjs` leu diretamente os chunks JSON e BIN do GLB copiado. O SHA-256 do original e da cópia é `F24EA6D2B51564D45F9B52B2D3D42BB90DB80CD8FD06861F6F5FEE356332D2C1`. O contrato original e a cópia também têm SHA idêntico (`0DCFB9D7D548849A07C32AD19CF06DD9B40B48F4A66A7B56BCC797C767425FC7`). O confronto binário resultou em 515.484 bytes, 21 nós, 16 meshes, 24 primitivas, 15.536 vértices, 29.536 triângulos, 7 materiais, nenhum buffer externo e nenhuma extensão obrigatória. **Nenhuma divergência encontrada nas propriedades conferidas.** Evidência: `evidence/glb-inspection.json`.

## Verificações web executadas

- `npm run typecheck`: PASS.
- `npm run build`: PASS, build de produção Next.js.
- `npm test`: os quatro testes Playwright passaram no Chrome real. O teste de desempenho/capturas e os testes funcionais foram também executados isoladamente após alterações apenas em seus respectivos testes.
- `tests/vehicle.spec.ts` lê `window.__smarttrip.scene`, que referencia a cena efetivamente carregada por `useGLTF`. Comparou a hierarquia, posições, `Box3`, materiais, quaternions, matrizes locais e câmera com o contrato, usando tolerância de 0,001 m para medidas físicas. Testou os quatro pivôs de 45° a 360° em incrementos de 45°, rotações conjuntas, restauração e falha HTTP de um GLB ausente.
- `tests/evidence.spec.ts` capturou imagens e vídeo da viewport real. O GLB não foi substituído por primitivas. A contagem da cena foi 24 geometrias e 24 objetos Mesh instanciados, distinta dos 16 meshes e 24 primitivas glTF. O renderer registrou 50 draw calls e 59.074 triângulos no quadro amostrado; essa contagem inclui passes de sombra e elementos auxiliares e não é a contagem topológica do asset.

## Desempenho observado

Chrome Headless 158.0.0.0 em Windows, ANGLE/D3D11 sobre NVIDIA GeForce GTX 1050 Ti, WebGL 2, viewport 1600 × 900, DPR 1. Build de produção, renderer em modo **contínuo** (`frameloop="always"`). Amostragem de `requestAnimationFrame` por 6 segundos em repouso e por 6 segundos com arrasto orbital distribuído ao longo da janela. Os intervalos incluem agendamento do browser e eventuais outras tarefas da página; não medem isoladamente o tempo de GPU.

| Medida | Repouso | Arrasto orbital |
| --- | ---: | ---: |
| Amostras | 360 | 360 |
| Média de FPS observada | 60,00 | 60,00 |
| Média por quadro | 16,666 ms | 16,666 ms |
| Mediana | 16,7 ms | 16,7 ms |
| p95 | 16,8 ms | 16,8 ms |
| Máximo | 16,9 ms | 16,9 ms |
| Quadros acima de 33,3 ms | 0 | 0 |

Download local do GLB: 16,9 ms. Da requisição até `asset-ready`: 421,1 ms, dos quais 400,5 ms após `responseEnd`; este intervalo inclui parsing, criação de objetos e agendamento React, portanto não é tempo puro de parse. Da navegação do Playwright ao estado PRONTO: 1.167 ms. O marcador exato de **primeiro frame apresentado na tela/GPU** ficou **BLOCKED**, porque `requestAnimationFrame` e o estado do componente não fornecem confirmação de apresentação. Esses dados demonstram o desempenho observado nesta máquina e cena; não garantem 60 FPS em outros dispositivos. Detalhes e buckets: `performance-report.json`.

## Validação visual

As capturas `evidence/01` a `11` cobrem interface, vistas frontal e traseira em três quartos, lateral, superior, detalhe da roda, ângulos 45° e 180°, wireframe, eixos com bounding box e painel de inspeção. `evidence/interaction-demo.webm` é a gravação real do teste automatizado. Comparação com `spikes/03-asset-export/compare-01-front-three-quarter.png`: silhueta, proporções, rodas, retrovisores, faróis, vidros e recortes principais correspondem visualmente. A pintura e os aros aparecem mais claros e com reflexos diferentes no navegador. **Inferência:** a diferença decorre da iluminação neutra e do ambiente de reflexos `RoomEnvironment`; o confronto numérico de geometria e materiais não indica corrupção do GLB. O vidro conserva a aparência escura e plana que já é limitação conhecida do asset. Não foi identificada inversão visual de normais nas vistas capturadas, mas não houve análise por pixel de cada triângulo. A peça inferior dianteira e os pods de iluminação conservam as interseções já documentadas no SPK-03.

## Problemas e limitações

- Não houve erros de console no caminho válido. Há avisos `THREE.Clock` deprecated e `PCFSoftShadowMap` removed; neste último caso o Three usa `PCFShadowMap`. A falha 404 é provocada apenas no teste intencional de tratamento de erro.
- Medição de GPU frame time, timestamp de apresentação do primeiro frame e desempenho em outros navegadores/dispositivos: **BLOCKED** nesta rodada.
- O teste automatizado verificou os fatores `metalness` e `roughness` e os nomes dos sete materiais. A fidelidade perceptual de reflexos depende do ambiente do renderizador.
- O protótipo do SPK-03 não tem pivô de esterçamento; somente a rolagem local em Z foi exercitada. A rotação é manual, sem integração com tempo, velocidade ou física.
- Este spike usa renderização contínua para a medição e interação previsível. Uma implementação de produto poderia avaliar renderização sob demanda, especialmente em repouso.

## Compatibilidade com próximas etapas

O loader preserva a hierarquia, o tamanho métrico, os materiais e os quatro pivôs. A convenção `+X` frente, `+Y` cima e `−Z` esquerda está explícita; rotação negativa em Z local corresponde ao avanço em `+X`. O asset pode alimentar experimentos posteriores sem exigir remodelagem neste spike. Antes de integrar dinâmica, será necessário definir esterçamento frontal, política de renderização em repouso e orçamento de desempenho em dispositivos alvo. Nenhuma dessas etapas foi implementada aqui.
