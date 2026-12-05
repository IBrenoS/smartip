# DE-02 — Validação do App Shell e da Overview

Data: 2026-12-05. Baseline: `cc9c138`, árvore limpa no início; refinamentos DE-01 presentes. O trabalho não iniciou DE-03.

## Implementação e referências

A rota inicial agora apresenta a Overview. O App Router compartilha o shell nas rotas de workspace e mantém `/design-system` independente. A simulação anterior está em `/simulation`, com parâmetros, relógio e estado de inspeção em provider persistente durante a navegação. A viewport e o GLB são carregados apenas nessa rota. `AxisWorkspaceTopbar`, `AxisWorkspaceSidebar`, `AxisNavigationItem`, `AxisButton`, `AxisBadge`, `AxisSurface` e `AxisThemeProvider` foram reutilizados sem alterar os contratos Axis. Motor físico, motor cinemático, contrato do asset e GLB permanecem inalterados.

Figma consultado: Overview desktop Dark `33:5374` e Light `33:5496`; estudos mobile `44:10` e tablet `44:210`; Workspace Patterns `2:432`; Design QA `2:435`; Engineering Handoff `46:549`. Os canvases `2:432` e `2:435` não retornaram `get_design_context` diretamente por falta de seleção, mas os metadados dos filhos e contextos dos frames responsivos foram obtidos. O asset original do nó `33:5420` foi exportado para `public/images/overview-automotive-concept.png` e entregue com `next/image`.

A composição desktop segue topbar de 56 px, sidebar de 224/64 px, hero de 304 px e diretórios lado a lado. Em 834 px, o hero usa cartões de menor altura e imagem 200 px, como o estudo tablet. Em 390 px, a navegação usa duas linhas, o hero empilha texto e imagem, e a legenda conceitual fica abaixo da imagem. O cabeçalho móvel mantém os controles funcionais de apresentação e tema, acrescentados ao estudo de composição. O simulador conserva seu visual legado até o incremento próprio. Não houve auditoria completa com leitor de tela real nem certificação WCAG integral.

## Verificações

Após a última alteração de lógica e de teste, `npm run build` gerou as dez rotas estáticas, `npm run typecheck` passou, `npm run test:math` passou 10/10, `npm run test:axis` passou 5/5 e `node scripts/validate-glb.mjs` passou 8/8 verificações, incluindo SHA-256. A suíte `npx playwright test tests/design-system.spec.ts tests/motion.spec.ts tests/vehicle.spec.ts tests/physics.spec.ts tests/de02.spec.ts` passou 25/25: 6 DE-02, 6 Axis e 13 regressões Motion/Vehicle/Physics. Após um ajuste exclusivamente CSS no enquadramento tablet, `npm run build` e o teste DE-02 de capturas e overflow passaram novamente (1/1). Os demais resultados continuam válidos porque esse ajuste não afetou seus módulos ou comportamento.

Os testes DE-02 cobrem rota inicial, URLs diretas, histórico, estado ativo, recolhimento persistente, tema, exemplos separados, parâmetros científicos, URL e ângulos do veículo, pausa, distância intermediária, retomada, teclado/foco, estados futuros, ausência de Canvas e solicitação de GLB na Overview, erros de console/hidratação e ausência de overflow. O teste de tema do Axis confirmou que a troca de tema não remonta o Canvas na mesma rota. Evidências históricas regravadas colateralmente pelos testes foram restauradas ao estado anterior; as evidências DE-02 foram mantidas.

## Evidências visuais

Capturas da Overview em `docs/validation/evidence/de02/`: `overview-{light,dark}-{390,834,1440,1920}.png`. Capturas adicionais: `sidebar-collapsed-dark-1440.png` e `simulation-dark-1440.png`. A comparação visual foi feita contra os frames Figma efetivos em ambos os temas. A imagem do carro corresponde ao asset oficial e está rotulada como conceitual. O desktop preserva hierarquia e proporções; tablet e mobile seguem os estudos responsivos com controles reais adicionais. A experiência experimental mantém o visual anterior, conforme o limite de escopo.

## Limitações

O cenário é mantido apenas durante a sessão da página; recarregar restaura o experimento pronto. O estado de execução não é retomado automaticamente. A preferência de sidebar e tema usa `localStorage` com fallback em memória. `/vehicles`, `/physics`, `/mathematics`, `/comparison` e `/presentation` exibem estados preparatórios explícitos; os controles científicos existentes permanecem em `/simulation`. Consumo, custo, otimização, comparação e apresentação funcional seguem indisponíveis.
