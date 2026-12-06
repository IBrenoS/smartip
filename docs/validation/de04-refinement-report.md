# DE-04R — Refinamento e homologação do Physics Lab

Data: 2026-12-06. Escopo: aplicação ativa em `D:\smartip`, sobre o DE-04 ainda não versionado. O asset experimental, o Axis Design System e as evidências originais de `evidence/de04/` foram preservados.

## Resultado

O veículo ocupa mais espaço útil na vista orbital. O `CameraRig` calcula o enquadramento a partir do `Box3` do GLB e da proporção real do viewport; as vistas frontal, lateral e superior usam margem ortográfica própria para manter o carro inteiro. As trajetórias do fluxo contornam a região do carro segundo seus limites geométricos, variam em quantidade com a velocidade e possuem setas em −X. São ilustrações estáticas, sem CFD ou medição local. O `frameloop="demand"` permanece ativo.

As três forças usam os resultados de `lib/physics.ts`, âncoras relativas ao asset e escala gráfica comum, indicada na barra do viewport em N/m. Nenhuma magnitude física é alterada. `ArrowHelper` é reutilizado em mudanças de magnitude; somente seus materiais próprios são descartados, pois as geometrias são compartilhadas pelo Three.js. A análise distribui equações e três gráficos em grade no desktop, conserva todo o conteúdo em mobile e tablet e mostra operandos efetivos sem arredondamento prévio. Resultados arredondados usam `≈`.

A curva inclui a velocidade positiva selecionada abaixo de 1 km/h, inclusive 0,5 km/h. Zero continua fora do modelo de equilíbrio em movimento. O cenário compartilhado valida resultados derivados e curva antes de aceitar configurações da Simulation e do Physics Lab; a aplicação combinada de configuração e parâmetros na Simulation é atômica. Cenários rejeitados preservam o último estado válido. O retry do GLB limpa o cache do `useGLTF` e remonta o boundary.

## Comparações visuais

| Item | Antes: DE-04 original | Depois: DE-04R |
| --- | --- | --- |
| Aerodinâmica e enquadramento, Light 1440 px, 72 km/h | [captura](evidence/de04/aerodynamics-light-1440.png) | [captura](evidence/de04-refinement/legacy-regression/aerodynamics-light-1440.png) |
| Forças, 72 km/h | [captura](evidence/de04/forces-active.png) | [captura](evidence/de04-refinement/legacy-regression/forces-active.png) |
| Cálculos e gráficos, Light 1440 px | [captura](evidence/de04/analysis-light-1440.png) | [captura](evidence/de04-refinement/legacy-regression/analysis-light-1440.png) |
| Mobile 390 px, Light, 72 km/h | [captura](evidence/de04/aerodynamics-light-390.png) | [captura](evidence/de04-refinement/legacy-regression/aerodynamics-light-390.png) |
| Tablet 834 px, Light, 72 km/h | [captura](evidence/de04/aerodynamics-light-834.png) | [captura](evidence/de04-refinement/legacy-regression/aerodynamics-light-834.png) |

O DE-04 original não tinha capturas da análise em 390 e 834 px. As novas evidências estão em [390 px](evidence/de04-refinement/analysis-390.png) e [834 px](evidence/de04-refinement/analysis-834.png). O enquadramento de cada câmera pode ser conferido nas capturas `camera-*-390.png` e `camera-*-1440.png` da mesma pasta. [Vídeo curto do fluxo refinado](evidence/de04-refinement/de04r-flow.webm).

## Validação

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run build` | PASS, 11 páginas estáticas geradas |
| `npm run test:math` | PASS, 13/13 |
| `npm run test:axis` | PASS, 5/5; executado antes do último ajuste apenas no guard de domínio científico, que não altera Axis |
| `node scripts/validate-glb.mjs` | PASS, 8/8; executado antes do mesmo ajuste, sem modificação do GLB ou contrato |
| Playwright, build de produção: DE-04R, DE-04, DE-02, DE-03, motion e vehicle | PASS, 28/28 antes do último ajuste na saturação dos vetores; depois dele, os 2 testes afetados de vetores, câmeras e fluxo DE-04 passaram novamente. As capturas antigas permaneceram em `evidence/de04/` graças ao redirecionamento de evidências do teste DE-04 |
| `git diff --check` | PASS |

Os testes visuais de DE-02 e DE-03 que escreveriam capturas em suas pastas antigas foram excluídos desta rodada; suas regressões funcionais e de navegação foram executadas. Os testes novos verificam 0 e 0,5 km/h, decimais de maior precisão, massa, consistência dos três gráficos, GLB com 503 seguido de recuperação, oito trocas de modo, preservação do cenário rejeitado, repouso do Canvas e as quatro vistas em 390 e 1440 px. As capturas de aerodinâmica, forças, potência e análise em 390, 834 e 1440 px foram geradas pelo mesmo build.

## Renderização e limites

Em Chrome headless, build de produção, DPR 1 e viewport 1600×900, o teste DE-04R mediu **0 frames ociosos em 1 s**, **30 draw calls** e **29.556 triângulos** após trocas repetidas de modo ([dados](evidence/de04-refinement/performance-refinement.json)). A evidência original do DE-04 registrou 0 frames ociosos, 26 draw calls no estado inicial e 30 no modo Forças ([dados](evidence/de04/performance.json)). A medição nova em Forças é comparável à antiga em Forças; não é uma medição de GPU, latência de primeiro quadro ou consumo de memória.

`validateCalculatedScenario` aplica um limite **operacional de exibição**: velocidade selecionada até 1.000.000 km/h e valores dos eixos de força, potência em kW e trabalho em kJ até 1.000.000.000. O motor matemático continua sem esses limites; a interface rejeita cenários acima deles para não produzir eixos SVG ilegíveis. Não são limites comerciais nem dados do veículo. Os casos de referência e os testes com decimais estão abaixo dessa faixa.

Em relação aos frames Figma 12:229/12:399 e 13:822/13:947, a ilustração usa o GLB homologado em vez da imagem conceitual do protótipo, e os três gráficos implementados foram preservados. Nos estudos 44:478/44:545/44:612/44:678, os controles científicos mantidos tornam a página mobile mais longa que a composição conceitual. Não foram medidos desempenho de GPU, leitor de tela real nem fidelidade fotométrica do GLB.

## Git

As alterações permanecem apenas no diretório de trabalho em `main`; nenhum arquivo foi adicionado ao staging, nenhum commit, push ou merge foi executado. O DE-04 anterior e o DE-04R estão juntos como mudanças locais. A worktree `D:\smartip-vehicle` não foi alterada.
