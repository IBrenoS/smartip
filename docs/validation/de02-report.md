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

## Refinamento de homologação visual

Após a auditoria das dez capturas originais, foram investigados três defeitos. As evidências originais em `docs/validation/evidence/de02/` foram preservadas; as capturas corrigidas ficam em `docs/validation/evidence/de02-refinement/`.

1. **Hero mobile:** o breakpoint de tablet fixava o hero em `height: 260px` e aplicava `align-self: start` à região de imagem. Em 390 px, o hero passava a `flex-direction: column` sem remover a altura fixa. O conteúdo textual excedia a superfície. A região de imagem tinha largura computada de **0 px** porque o `next/image` com `fill` é absoluto e não fornece largura intrínseca ao item flex. Inspeção em navegador confirmou que o arquivo já estava carregado (`naturalWidth=960`) mesmo quando invisível. A correção define altura automática para o hero e largura integral com `align-self: stretch` para a imagem. Texto, imagem e legenda agora ocupam regiões sequenciais, com rolagem vertical.
2. **Desktop ampliado:** a Overview aceitava até `1680px`, enquanto o hero mantinha `304px` de altura. O `object-fit: cover` aumentava o corte vertical à medida que a região de imagem alargava, inclusive quando a sidebar era recolhida. A largura editorial foi limitada a `1200px`, próxima da composição aprovada em 1440 px, mantendo o mesmo asset e o enquadramento tablet. O teste compara a largura efetiva da região de imagem em 1440, 1920 e sidebar recolhida.
3. **Sidebar:** `AxisNavigationItem` já possuía a propriedade `icon`, mas `AxisWorkspaceSidebar` não a encaminhava e o estado recolhido sempre mostrava siglas. A API foi estendida de forma opcional para encaminhar o ícone e renderizá-lo no estado recolhido. O shell fornece sete desenhos SVG lineares leves: seis destinos e o controle de expansão/recolhimento. Itens sem ícone, como os exemplos do Showcase, conservam o fallback textual. `aria-label`, `title`, `aria-current`, hover e focus-visible permanecem ativos.

O nó recolhido `6:162` do Figma ainda mostra `VG`, `VE`, `FI`, `SI`, `MA` e `CO`; a troca por ícones segue a correção explícita desta homologação, alinhada à direção linear do Axis. Os SVGs não são assets extraídos desse nó nem reproduções de ícones oficiais inexistentes nele. Nenhuma dependência foi adicionada.

### Verificação do refinamento

Após a última alteração de interface, `npm run build` e `npm run typecheck` passaram; `npm run test:axis` passou 5/5, `npm run test:math` passou 10/10 e `node scripts/validate-glb.mjs` passou 8/8, inclusive o hash do GLB. A suíte Playwright de DE-02, Axis, Motion, Vehicle e Physics executou 25 testes: 24 passaram e uma asserção nova de hover leu a cor antes do fim da transição CSS. A asserção passou a aguardar o estado calculado; sem alteração de interface após isso, `npx playwright test tests/de02.spec.ts` passou 6/6. Os outros 19 testes Playwright permanecem válidos para o mesmo código de interface. A falha foi da sincronização do teste, não de um defeito visual observado.

As capturas corrigidas foram inspecionadas nos dois temas em 390, 834, 1440 e 1920 px, além da sidebar recolhida em 1440 e 1920 px. O teste verifica `src` do asset aprovado, `complete`, `naturalWidth`, visibilidade, larguras e alturas não nulas, ordem vertical e limites geométricos do hero, legenda e ausência de overflow horizontal. A inspeção visual confirma a imagem abaixo do texto em 390 px e o carro sem corte excessivo em 1920 px. Tablet mantém a composição de dois cartões. A redução da largura editorial em telas ampliadas cria margens laterais maiores; é uma decisão responsiva para conservar o enquadramento de 1440 px, não um novo frame aprovado no Figma.

Não foram repetidos os testes matemáticos, Axis, GLB, typecheck ou build após a correção da asserção de hover, pois ela alterou apenas a espera do Playwright. A verificação com leitor de tela real permanece pendente, como no DE-02 original.
