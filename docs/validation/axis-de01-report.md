# Relatório de Validação — DE-01 | Axis Design System

Data da validação: 2026-12-05 (incremento DE-01 na raiz de `D:\smartip`).

## 1. Histórico da homologação inicial (commit `f35788e`)

Os resultados e capturas desta seção registram a homologação inicial. O refinamento e sua validação estão na seção 5; os artefatos históricos abaixo foram preservados.

| Verificação | Comando executado | Escopo e resultado observados |
| :--- | :--- | :--- |
| Typecheck | `npm run typecheck` (`tsc --noEmit`) | Passou com 0 erros |
| Build de produção | `npm run build` (`next build`, Next.js 16.5.0 Turbopack) | Passou; rotas estáticas `/`, `/_not-found`, `/design-system`, `/icon.svg` |
| Testes matemáticos e físicos | `npm run test:math` | 10/10 testes aprovados (`tests/kinematics.test.ts` e `tests/physics.test.ts`) |
| Testes do Axis Design System | `npm run test:axis` | 4/4 testes aprovados (`tests/axis.test.ts`: inventário, CSS, 48 pares WCAG e script pré-hidratação) |
| Contrato GLB | `node scripts/validate-glb.mjs` | 8/8 verificações PASS (`sha256`, `byteLength` 515484, 21 nós, 16 malhas, 29536 triângulos, 15536 vértices, 7 materiais, 0 buffers externos) |
| Suíte E2E Axis Showcase | `npx playwright test tests/design-system.spec.ts` | 4/4 testes aprovados (hidratação/console, persistência sem flash pré-`<body>`, tema Sistema/Light/Dark, teclado/`focus-visible`/`reduced-motion`/erros/slider, preservação de `<canvas>` na rota `/`, 0 overflow em `390`, `834`, `1440` e `1920 px`) |
| Regressão E2E existente | `npx playwright test tests/motion.spec.ts tests/vehicle.spec.ts tests/physics.spec.ts` | 13/13 testes aprovados (8 em `motion.spec.ts`, 3 em `vehicle.spec.ts`, 2 em `physics.spec.ts`) |

> Observação sobre escopo de suíte E2E: o arquivo [tests/evidence.spec.ts](../../tests/evidence.spec.ts) não foi executado nesta rodada para preservar inalterados os artefatos históricos da etapa cinemática em `evidence/`. Os artefatos históricos de `docs/validation/evidence/physics-*`, `docs/validation/physics-performance.json`, `evidence/playwright-results.json` e `next-env.d.ts` alterados colateralmente durante os comandos de verificação foram restaurados antes do commit para manter o registro Git restrito ao incremento DE-01.

---

## 2. Auditoria Matemática de Contraste (WCAG 2.2)

Cálculo executado diretamente sobre os pares semânticos reais implementados em `lib/axis/tokens.ts` (`evaluateSemanticContrastPairs()`), validado em Light Mode e Dark Mode:

- **Total de avaliações:** 48 (24 combinações × 2 temas).
- **Aprovadas:** 48/48.
- **Menor relação em texto normal (SC 1.4.3, mínimo 4,5:1):** `4,713:1` (`accent` `#08766B` sobre `surface-elevated` `#E9EEF2` no tema Light).
- **Menor relação em borda de controle não textual (SC 1.4.11, mínimo 3,0:1):** `3,019:1` (`control-border` `#647484` sobre `surface-elevated` `#232A32` no tema Dark), exatamente compatível com a auditoria de referência registrada no `09 · Design QA` do Figma.

| Par semântico | Critério | Light (`ratio`) | Dark (`ratio`) |
| :--- | :--- | :---: | :---: |
| `text-primary` / `background` | SC 1.4.3 (4.5:1) | 14,873:1 | 16,881:1 |
| `text-primary` / `surface` | SC 1.4.3 (4.5:1) | 15,973:1 | 15,158:1 |
| `text-primary` / `surface-elevated` | SC 1.4.3 (4.5:1) | 13,673:1 | 13,239:1 |
| `text-secondary` / `background` | SC 1.4.3 (4.5:1) | 5,831:1 | 8,575:1 |
| `text-secondary` / `surface` | SC 1.4.3 (4.5:1) | 6,262:1 | 7,699:1 |
| `text-secondary` / `surface-elevated` | SC 1.4.3 (4.5:1) | 5,361:1 | 6,725:1 |
| `accent` / `background` | SC 1.4.3 (4.5:1) | 5,127:1 | 10,282:1 |
| `accent` / `surface` | SC 1.4.3 (4.5:1) | 5,506:1 | 9,233:1 |
| `accent` / `surface-elevated` | SC 1.4.3 (4.5:1) | 4,713:1 | 8,064:1 |
| `on-accent` / `accent` | SC 1.4.3 (4.5:1) | 5,506:1 | 10,282:1 |
| `on-accent` / `accent-hover` | SC 1.4.3 (4.5:1) | 7,664:1 | 11,994:1 |
| `on-accent` / `accent-pressed` | SC 1.4.3 (4.5:1) | 9,360:1 | 8,097:1 |
| `on-destructive` / `destructive-background` | SC 1.4.3 (4.5:1) | 6,574:1 | 9,775:1 |
| `success` / `surface` | SC 1.4.3 (4.5:1) | 7,130:1 | 9,804:1 |
| `warning` / `surface` | SC 1.4.3 (4.5:1) | 5,290:1 | 10,164:1 |
| `error` / `surface` | SC 1.4.3 (4.5:1) | 6,574:1 | 8,777:1 |
| `information` / `surface` | SC 1.4.3 (4.5:1) | 5,728:1 | 8,166:1 |
| `scientific-drag` / `surface` | SC 1.4.3 (4.5:1) | 5,352:1 | 8,160:1 |
| `scientific-roll` / `surface` | SC 1.4.3 (4.5:1) | 5,290:1 | 10,164:1 |
| `scientific-traction` / `surface` | SC 1.4.3 (4.5:1) | 5,506:1 | 9,233:1 |
| `scientific-airflow` / `surface` | SC 1.4.3 (4.5:1) | 5,728:1 | 8,166:1 |
| `control-border` / `surface` | SC 1.4.11 (3.0:1) | 4,054:1 | 3,456:1 |
| `control-border` / `background` | SC 1.4.11 (3.0:1) | 3,775:1 | 3,849:1 |
| `control-border` / `surface-elevated` | SC 1.4.11 (3.0:1) | 3,470:1 | 3,019:1 |

---

## 3. Evidências Visuais, Responsividade e Comparação com o Figma

Capturas registradas automaticamente no navegador real via Playwright em [docs/validation/evidence/axis/](evidence/axis/) para os temas Light e Dark nas larguras de referência:

- `390 × 844 px`: [design-system-390-light.png](evidence/axis/design-system-390-light.png) e [design-system-390-dark.png](evidence/axis/design-system-390-dark.png)
- `834 × 1194 px`: [design-system-834-light.png](evidence/axis/design-system-834-light.png) e [design-system-834-dark.png](evidence/axis/design-system-834-dark.png)
- `1440 × 900 px`:
  - Visão inicial e tokens: [design-system-1440-light.png](evidence/axis/design-system-1440-light.png) e [design-system-1440-dark.png](evidence/axis/design-system-1440-dark.png)
  - Primitivas e controles: [design-system-1440-components-light.png](evidence/axis/design-system-1440-components-light.png) e [design-system-1440-components-dark.png](evidence/axis/design-system-1440-components-dark.png)
  - Scientific Components: [design-system-1440-scientific-light.png](evidence/axis/design-system-1440-scientific-light.png) e [design-system-1440-scientific-dark.png](evidence/axis/design-system-1440-scientific-dark.png)
- `1920 × 1080 px` (Presentation scale reference): [design-system-1920-light.png](evidence/axis/design-system-1920-light.png) e [design-system-1920-dark.png](evidence/axis/design-system-1920-dark.png)

**Resultado da inspeção visual comparativa vs. Figma:**
- Hierarquia tonal fiel em Light (`#F5F7F9` / `#FFFFFF` / `#E9EEF2`) e Dark (`#101419` / `#191F26` / `#232A32`), sem sombras projetadas artificiais.
- Ajustes aplicados após a primeira inspeção visual das capturas:
  - `AxisComparisonMetric`: alinhamento extremo entre `Cenário A` e `Cenário B` (`justify-content: space-between`) para espelhar `Axis / ComparisonMetric` no Figma (`5:64`).
  - `AxisScientificChart`: inserção em grid de duas colunas ao lado da prévia do Presentation Mode na seção científica de `/design-system`, evitando esticamento vertical excessivo em telas de `1440 px`+.

---

## 4. Limitações Conhecidas e Próximos Passos

- Nenhuma declaração formal de conformidade total WCAG 2.2 AA é emitida neste estágio; testes manuais com leitores de tela reais e validação final sobre cada tela dos laboratórios permanecem vinculados à entrega progressiva dos incrementos seguintes (DE-02+).
- `KaTeX` em runtime e motor de otimização analítica / consumo energético permanecem fora do escopo do DE-01, tendo sido preservados os slots de composição matemática em `AxisEquationBlock`.

---

## 5. Refinamento de homologação DE-01 (2026-12-05)

1. **Botão destrutivo:** hover e active misturam apenas `destructive-background` com `text-primary` (88% e 76% da cor de origem), sem reduzir a opacidade do texto. Os percentuais são constantes de engenharia, não novos tokens oficiais. Na medição de estilos computados em Chromium, sobre `background`, `surface` e `surface-elevated`, os contrastes `default / hover / active` foram **6,574 / 7,569 / 8,699:1** em Light e **9,775 / 10,429 / 11,136:1** em Dark. As 18 avaliações passaram o limite de 4,5:1, com opacidade do botão igual a 1. Capturas novas: [Light ativo](evidence/axis/de01-destructive-light.png) e [Dark ativo](evidence/axis/de01-destructive-dark.png).
2. **Theme System:** a preferência selecionada permanece em memória da página quando `localStorage` falha; o script inicial consulta a preferência do sistema mesmo se a leitura do armazenamento lançar exceção. Testes unitários cobrem leitura bloqueada e testes de navegador cobrem leitura e gravação bloqueadas, seleção subsequente e mudanças de `prefers-color-scheme`. Persistência normal, hidratação sem erros e preservação do canvas WebGL foram observadas na suíte de navegador.
3. **Paridade e contraste:** o teste compara individualmente os valores dos 30 Primitive Tokens, os 21 aliases semânticos em Light e Dark e seus dois fallbacks CSS, os 15 Component Tokens, as 30 escalas com unidade e peso/tamanho/altura de linha dos 15 estilos tipográficos. A matriz de contraste cobre **40 pares por tema, 80 avaliações**, todas aprovadas; os estados interativos do botão são avaliados separadamente. A contagem de 96 tokens é o inventário, não o número de asserções.
4. **AxisContextTabs:** `mode="tabs"` exige IDs estáveis de abas e painéis, `aria-controls` e painéis com `role="tabpanel"`/`aria-labelledby`; `mode="selection"` usa grupo de botões com `aria-pressed`. O Showcase demonstra ambos. Os testes de navegador confirmam associação, setas, `Home`, `End`, foco visível, item desabilitado e opção focalizável quando a seleção é inválida.

### Validação do refinamento

| Verificação | Resultado observado |
| :--- | :--- |
| `npm run typecheck` | 0 erros |
| `npm run build` | Build de produção concluído; rotas `/` e `/design-system` estáticas |
| `npm run test:math` | 10/10 |
| `npm run test:axis` | 5/5, incluindo paridade detalhada, 80 contrastes e falha de leitura |
| `node scripts/validate-glb.mjs` | 8/8 PASS |
| `npx playwright test tests/design-system.spec.ts tests/motion.spec.ts tests/vehicle.spec.ts tests/physics.spec.ts` | 19/19 (Axis 6/6; regressões Motion, Vehicle e Physics 13/13) |

Os testes de regressão de Physics reescrevem capturas e métricas históricas como efeito colateral. Esses arquivos e `evidence/playwright-results.json`/`next-env.d.ts` foram restaurados ao estado anterior ao refinamento após a execução. As duas capturas novas do botão foram mantidas. Não houve alteração dos motores científicos, do GLB ou dos parâmetros de simulação. A conformidade WCAG completa com leitor de tela real continua fora da evidência desta etapa.
