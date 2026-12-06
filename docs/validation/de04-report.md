# DE-04 — Physics Lab

Data: 2026-12-05. Implementação na aplicação da raiz, branch `main`; DE-03 presente no commit `658cc5e`. A árvore estava limpa antes deste incremento. Nenhum asset, arquivo da worktree Vehicle Engineering ou arquivo histórico de evidência foi alterado.

## Arquitetura e correspondência visual

**PASS** — `/physics` usa o App Shell do DE-02, `SharedScenarioProvider`, o GLB experimental validado, `CameraRig`, `StudioEnvironment`, `Vehicle`, `ModelErrorBoundary` e `PhysicsEffects`. A nova composição fica em `components/physics-lab.tsx` e `components/physics-lab.css`; não há outro provider nem motor. `calculatePhysics` fornece telemetria, equações e vetores. `physicsCurve` produz três gráficos de análise; a velocidade selecionada é incluída como amostra exata. Velocidade e distância são as do cenário cinemático. Troca de modo altera somente a apresentação; os parâmetros persistem entre modos e rotas na sessão da página.

**PASS** — Os frames Figma 12:229, 12:399, 12:569, 12:739, 12:909 e 12:1073 orientaram, nos temas Dark e Light, cabeçalho, tabs, viewport, quatro métricas, demonstração e painel lateral. Os frames 13:822 e 13:947 orientaram o ambiente complementar de análise. Os componentes 12:189, 12:194, 12:220 e 13:819 foram compostos com `AxisScientificNumberInput`, `AxisScientificMetric`, `AxisSwitch`, `AxisEquationBlock` e `AxisSurface`. Os estudos responsivos 44:478, 44:545, 44:612 e 44:678 foram conferidos como referência de ordem e densidade. O relatório de QA 46:486 classifica ciência, composição e responsividade como parciais; o handoff 46:549 ainda aponta QA funcional e científico pendente no protótipo. A implementação foi comparada com essas referências, não com uma imagem usada como viewport.

**PASS com divergência visual** — O viewport exibe o GLB real e interativo, enquanto os frames usam fotografia conceitual. O veículo experimental tem geometria e materiais menos detalhados. A aplicação mantém o valor inicial contratado de 36 km/h; os frames exemplificam 72 km/h. Para a comparação das capturas, os testes configuraram 72 km/h no mesmo cenário. O controle preciso de velocidade e a gravidade aparecem explicitamente porque integram o contrato físico. A análise adiciona curvas separadas de potência e trabalho, com unidades próprias, além do gráfico de forças do frame.

## Integridade científica e interações

**PASS** — `u = v/3,6`, `Fr = Crr·m·g`, `Fa = ρ·Cd·A·u²/2`, `Ftotal = Fr + Fa`, `Ftração = Ftotal`, `Fresultante = 0`, `P = Ftotal·u` e `W = Ftotal·s` seguem o motor existente. A análise explicita domínio positivo, parâmetros constantes, distância fixa nas curvas de trabalho e interpretação de que trabalho nas rodas não equivale a consumo de combustível ou energia retirada da bateria. Os valores são hipotéticos, sem calibração comercial. Em 0 km/h, o estado `stationary` não exibe forças de equilíbrio como resultados válidos.

**PASS** — Campos aceitam vírgula ou ponto decimal, mostram unidades e erro visível, e rejeitam vazios, negativos fora do contrato, `NaN` e resultados que excedam a faixa numérica finita. `lib/physics.ts` rejeita overflow dos resultados derivados. A edição de parâmetros científicos fica bloqueada durante reprodução, pausa ou conclusão para não reinterpretar trabalho acumulado sob parâmetros alterados. Os controles de camadas mudam o 3D, sem mudar a física. Vetores mostram magnitudes e sentidos em legenda textual; usam a escala existente de 250 N/m, saturada em 2,5 m. O fluxo está rotulado **“Fluxo ilustrativo · sem CFD”**. A área frontal é referência geométrica ilustrativa, não medida da silhueta do GLB.

**PASS** — WebGL indisponível mostra um estado informativo sem montar Canvas; os resultados e controles seguem disponíveis. Falha do GLB mostra erro e ação de nova tentativa. Asset incompatível com o contrato selecionado é sinalizado. `frameloop="demand"` e o desmonte ao sair da rota restringem renderização ociosa; a telemetria diagnóstica só é ativada com `?diagnostics=1`.

## Validações após a alteração final

| Verificação | Estado | Resultado observado |
| --- | --- | --- |
| `npm run typecheck` | PASS | Sem erros TypeScript após a alteração final |
| `npm run build` | PASS | Next 16.5.0 compilou, executou TypeScript e gerou `/physics` |
| `npm run test:math` | PASS | 11/11, incluindo o caso independente DE-04 de 72 km/h, propriedades, domínio e overflow |
| `npx playwright test tests/de04.spec.ts --reporter=list --output=docs/validation/evidence/de04/test-results` | PASS | 5/5 após a alteração final: modos, edição, camadas, análise, navegação, 0 km/h, 8 combinações de tema/largura, falha do GLB, WebGL indisponível e diagnóstico do renderer |

## Verificações anteriores ainda válidas

| Verificação | Estado | Resultado observado e validade |
| --- | --- | --- |
| `npm run test:axis` | PASS | 5/5; componentes Axis e tokens não foram alterados depois |
| `node scripts/validate-glb.mjs` | PASS | 8/8; SHA-256 `F24EA6D2B51564D45F9B52B2D3D42BB90DB80CD8FD06861F6F5FEE356332D2C1`; GLB não foi alterado |
| `npx playwright test tests/design-system.spec.ts tests/de02.spec.ts tests/de03.spec.ts tests/motion.spec.ts tests/vehicle.spec.ts --grep-invert 'visual|capturas|responsividade|botão destrutivo' --reporter=list --output=docs/validation/evidence/de04/regression-results` | PASS | 22/22 após a mudança do motor; as edições posteriores ficaram no Physics Lab e no teste DE-04 |

As capturas e o vídeo foram gerados por testes reais; exemplos em `evidence/de04/aerodynamics-dark-1440.png`, `forces-light-1440.png`, `power-dark-1440.png`, `analysis-light-1440.png`, `aerodynamics-light-390.png`, `aerodynamics-dark-834.png`, `zero-speed.png`, `mass-2000.png`, `airflow-off.png`, `scenario-preserved.png` e `de04-flow.webm`. As imagens desktop, tablet e mobile foram abertas e inspecionadas. Light, Dark e System foram exercitados; System usa a preferência do navegador no teste de 0 km/h.

## Desempenho, acessibilidade e limites

**PASS — medição limitada:** no Chrome headless de produção, 1600×900 e DPR 1, `WebGLRenderer.info` registrou 26 draw calls e 29.576 triângulos em Aerodinâmica, 30 e 29.566 em Forças. O contador de quadros permaneceu em 46 durante uma janela ociosa de 1 s; subiu para 47 ao trocar o modo e 48 ao trocar o tema. O Canvas foi removido ao sair da rota. O GLB contém 29.536 triângulos; a diferença por modo vem das camadas e da cena. **BLOCKED:** tempo exclusivo de GPU, latência de primeira apresentação e desempenho em dispositivo físico não foram medidos. Não se infere ganho percentual dessas amostras.

**PASS — verificações de navegador:** testes verificaram ausência de overflow horizontal em 390, 834, 1440 e 1920 px nos dois temas, tabs e switches com estados acessíveis, labels associados aos campos, erro visível e alternativa textual para sentidos dos vetores. `prefers-reduced-motion` permanece coberto pelo Axis; não há animação contínua de fluxo no DE-04. **NOT RUN:** leitor de tela real e auditoria perceptual de contraste sobre todos os quadros WebGL.

**BLOCKED — representatividade física:** o perfil é sintético e não calibrado para Volkswagen Polo ou outro veículo comercial. As linhas de fluxo não são CFD; o plano frontal não mede a área real do asset. O modelo não inclui aceleração, inclinação, vento externo, energia de bateria ou combustível. Essas limitações não afetam a correção algébrica dos casos sintéticos testados.

## Git

Arquivos de implementação: `app/(workspace)/physics/page.tsx`, `components/physics-lab.tsx`, `components/physics-lab.css`, `lib/physics.ts`. Testes: `tests/de04.spec.ts`, `tests/physics.test.ts` e atualização da expectativa de rota em `tests/de02.spec.ts`. Arquitetura atualizada em `docs/architecture/app-shell.md`; evidências novas em `docs/validation/evidence/de04/`. Alterações permanecem no diretório de trabalho, sem staging, commit ou push. O DE-05 não foi iniciado.
