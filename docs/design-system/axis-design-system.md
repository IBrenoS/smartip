# Axis Design System — Arquitetura e Mapeamento (DE-01)

Este documento é o registro histórico da fundação Axis em DE-01; o estado atual dos ambientes está em [app-shell](../architecture/app-shell.md) e no [roadmap](../development-roadmap.md). A paleta, os tokens e os mecanismos de tema permanecem ativos. Ele descreve a implementação da fundação do **Axis Design System (identidade Graphite & Energy)** no incremento **DE-01** na raiz da aplicação SmartTrip (`app/`, `components/axis/`, `lib/axis/`).

## 1. Referências e Fronteira de Escopo

- **Referência visual oficial:** arquivo Figma do SmartTrip (`i3slDSHYy3PHXOtqcQidVB`), páginas `01 · Foundations` a `09 · Design QA`.
- **Referências científicas e arquiteturais:** `AGENTS.md`, `docs/product-vision.md`, `docs/physical-foundation.md`, `docs/mathematical-foundation.md`, `docs/vehicle-standard.md` e `docs/development-roadmap.md`.
- **Escopo estrito do DE-01 (o existente vs. o planejado):**
  - Implementado neste incremento: tokens oficiais, sistema de tema (`Light`, `Dark`, `System`), carregamento tipográfico com `Inter`, biblioteca base de primitivas/compósitos, componentes científicos puramente guiados por propriedades, padrões 3D/Workspace desacoplados e catálogo QA interno em `/design-system`.
  - Deliberadamente fora do DE-01 (previsto para incrementos subsequentes): redesenho da Overview e dos cinco laboratórios na rota `/`, ativação do App Shell na navegação principal, renderização KaTeX em runtime, modelos energéticos/otimização analítica e alterações nos arquivos GLB/Blender ou motores `lib/kinematics.ts` e `lib/physics.ts`.

---

## 2. Arquitetura de Arquivos

- **`lib/axis/` (núcleo puro sem dependência de UI/DOM):**
  - [tokens.ts](../../lib/axis/tokens.ts): catálogo tipado das 96 variáveis do Figma, 15 estilos tipográficos, níveis tonais de elevação, constantes de interação e funções de cálculo de contraste WCAG (`getRelativeLuminance`, `getContrastRatio`, `evaluateSemanticContrastPairs`).
  - [theme.ts](../../lib/axis/theme.ts): resolução de preferência (`light` | `dark` | `system`), chave de persistência `"smarttrip-axis-theme"` e gerador do script síncrono anti-flash (`getAxisThemeInitScript`).
  - [index.ts](../../lib/axis/index.ts): exportação pública da camada pura.
- **`components/axis/styles/` (camada CSS global e modular):**
  - [axis-tokens.css](../../components/axis/styles/axis-tokens.css): declaração das 96 variáveis `--axis-*`, seletores `html[data-axis-theme="light"]` e `html[data-axis-theme="dark"]`, fallback `@media (prefers-color-scheme: dark)` e suporte a `@media (prefers-reduced-motion: reduce)`.
  - [axis-typography.css](../../components/axis/styles/axis-typography.css): 15 classes tipográficas `.axis-text-*`, `.axis-tabular` e container estruturado `.axis-formula-plate` preparado para integração futura com KaTeX.
  - [axis-components.css](../../components/axis/styles/axis-components.css): regras visuais e de foco/estado para todos os componentes Axis consumindo exclusivamente tokens `--axis-*`.
  - [axis.css](../../components/axis/styles/axis.css): ponto único de importação CSS.
- **`components/axis/` (camada React):**
  - `theme-provider.tsx`: `AxisThemeProvider` e `useAxisTheme`.
  - Primitivas e compósitos: `surface.tsx`, `button.tsx`, `input.tsx`, `scientific-number-input.tsx`, `select.tsx`, `context-tab.tsx`, `checkbox.tsx`, `switch.tsx`, `parameter-slider.tsx`, `badge.tsx`, `alert.tsx`, `progress.tsx`, `navigation-item.tsx`.
  - Padrões espaciais e de workspace (`components/axis/patterns/`): `camera-toolbar.tsx`, `force-legend.tsx`, `scientific-viewport.tsx`, `workspace-topbar.tsx`, `workspace-sidebar.tsx`.
  - Componentes científicos (`components/axis/scientific/`): `scientific-metric.tsx`, `equation-block.tsx`, `analytic-step.tsx`, `comparison-metric.tsx`, `scientific-chart.tsx`.
  - Showcase QA interno (`components/axis/showcase/`): `axis-showcase.tsx` + rota [app/design-system/page.tsx](../../app/design-system/page.tsx).
  - API pública única: [components/axis/index.ts](../../components/axis/index.ts).

---

## 3. Mapeamento Figma → Código

### 3.1 Coleções de Variáveis (96 variáveis confirmadas)

| Coleção Figma | Quantidade | Prefixos / Estrutura no Código | Observação |
| :--- | :---: | :--- | :--- |
| `Axis / Primitives` | 30 | `--axis-palette-<hex>` | 100% dos valores exatos da paleta Graphite & Energy |
| `Axis / Color` | 21 | `--axis-<token>` em `Light` e `Dark` | Preserva aliases para `Axis / Primitives` |
| `Axis / Scale` | 30 | `--axis-space-*` (13), `--axis-radius-*` (4), `--axis-size-*` (7), `--axis-motion-*` (6) | Valores numéricos em `px` e `ms` |
| `Axis / Component` | 15 | `--axis-button-*` (11), `--axis-number-input-*` (4) | Preserva aliases para `Axis / Color` |

### 3.2 Tipografia (`Inter`, 15 estilos)

Carregada via `next/font/google` no root layout ([app/layout.tsx](../../app/layout.tsx)) com `variable: "--font-inter"`, `subsets: ["latin"]` e `display: "swap"`.

- **Interface & hierarquia:** `display` (48/56, 600), `heading-1` (32/40, 600), `heading-2` (24/32, 600), `heading-3` (20/28, 600), `body` (16/24, 400), `body-small` (14/20, 400), `label` (13/18, 500), `caption` (12/16, 400).
- **Telemetria (com `.axis-tabular` / `tabular-nums`):** `telemetry-lg` (40/48, 500), `telemetry-md` (28/36, 500), `telemetry-sm` (20/28, 500).
- **Presentation Mode (1920 × 1080 px):** `presentation-title` (56/68, 600), `presentation-equation` (44/58, 500), `presentation-body` (24/34, 400), `presentation-label` (20/28, 500). Em larguras móveis estreitas (`<= 600 px`), os títulos de exibição e apresentação reduzem de escala para evitar quebra ou overflow horizontal.

### 3.3 Divergências e Complementos Justificados

1. **Zero `effectStyles` / sombras projetadas no Figma:** O arquivo oficial não possui `effectStyles` nem nós com drop-shadow; a elevação é estritamente tonal em três camadas (`color/background` → `color/surface` → `color/surface-elevated`) apoiadas por divisores (`color/divider`). Esse contrato é expresso por `--axis-elevation-shadow: none` e `AxisSurface`.
2. **Curva de easing e espessuras de borda:** O Figma registra durações em `ms` na coleção `Axis / Scale`, mas não define variáveis separadas de *easing* nem largura de foco em variáveis. Para CSS, definiram-se constantes documentadas (`cubic-bezier(0.2, 0, 0, 1)`, borda padrão `1px`, foco visível `2px`), mantendo todas as durações fiéis às variáveis `--axis-motion-*`.
3. **Componentes complementares de engenharia:**
   - `AxisButton` com estado `focus-visible`: usa `outline` de `2px` com `outline-offset: 2px` em vez de alterar o *border-width* interno, evitando deslocamento de layout (*layout shift*) durante navegação por teclado.
   - `AxisScientificNumberInput` inclui `layout="compact"` alinhado ao padrão `Physics / CompactParameter` (`12:189`, 32 px de altura) encontrado nas telas de produto do Figma, além do layout vertical padrão (`4:58`, 40 px).
   - `AxisBadge`: aplica fundo `var(--axis-surface)` com borda `1px solid var(--axis-divider)` em vez de `surface-elevated` ao exibir cores de status como `warning` (`#966000`), assegurando margem segura acima de `4,5:1` em Light Mode.
   - `AxisInput`, `AxisSelect` e `AxisSurface`: construídos integralmente sobre os tokens semânticos e de `number-input/*` do Figma para cobrir controles fundamentais exigidos pela aplicação web que apareciam nos fluxos de produto sem `COMPONENT_SET` isolado nas páginas `02`/`03`.
4. **KaTeX futuro:** `AxisEquationBlock` oferece `formulaSlot?: ReactNode` e estrutura fracionária CSS (`.axis-formula-plate`, `.axis-fraction`) pronta para receber saída KaTeX em incrementos futuros sem introduzir dependência ou motor analítico em DE-01.

---

## 4. Sistema de Tema e Integração Global

- **Preferências suportadas:** `"light"`, `"dark"` e `"system"`.
- **Persistência:** `localStorage` sob a chave `smarttrip-axis-theme`.
- **Storage indisponível:** a preferência escolhida fica em memória até o fim da sessão da página; falhas de leitura no script inicial não impedem a consulta a `prefers-color-scheme`. Uma alteração de `storage` em outra aba volta a consultar o valor persistido.
- **Prevenção de FOUC e hidratação limpa (Next.js 16):**
  - [app/layout.tsx](../../app/layout.tsx) renderiza `html` com `suppressHydrationWarning`, `data-axis-theme="light"`, `data-axis-preference="system"` e injeta um `<script>` síncrono em `<head>` gerado por `getAxisThemeInitScript()`. Esse script aplica o tema salvo (ou resolvido via `prefers-color-scheme`) antes da primeira pintura.
  - `AxisThemeProvider` sincroniza estado via `useSyncExternalStore` (compatível com SSR/React 19 sem erros de hidratação), escuta alterações de `matchMedia("(prefers-color-scheme: dark)")` e eventos `storage`.
  - A troca de tema atua apenas nos atributos de `document.documentElement` e nas variáveis CSS, nunca alterando `key` ou desmontando filhos — preservando intacta a cena WebGL 3D (`<Canvas>`) e o estado da simulação na rota `/`.
- **Preservação da interface existente em `/`:** [app/style.css](../../app/style.css) manteve os estilos da simulação atual encapsulados em `.studio` (removendo apenas regras conflitantes em `:root`), enquanto `body` passou a herdar `--axis-font-sans`, `--axis-background` e `--axis-text-primary`.

---

## 5. Catálogo de Componentes Exportados (`@/components/axis`)

### Primitivas e Controles
- `AxisSurface` (`variant`: `surface | elevated | background`, `radius`: `sm | md | lg`, `padding`: `none | sm | md | lg`, `bordered`)
- `AxisButton` (`variant`: `primary | secondary | ghost | destructive`, `size`: `small | medium | large`, `loading`, `disabled`, `fullWidth`)
- `AxisInput` (`label`, `hint`, `error`, `disabled`, associação explícita `<label>` + `aria-invalid` + `aria-describedby`)
- `AxisScientificNumberInput` (`label`, `unit`, `hint`, `error`, `layout`: `vertical | compact`, `tabular`)
- `AxisSelect` (`label`, `options`, `hint`, `error`, `disabled` sobre `<select>` nativo)
- `AxisContextTabs` exige `mode="tabs"` com `tabId` e `panelId` estáveis em cada item e painéis com `role="tabpanel"`, `id` e `aria-labelledby` correspondentes. Para escolha de visualização sem painéis, `mode="selection"` usa `role="group"` e `aria-pressed`. Ambos preservam setas, `Home`, `End`, foco visível e uma opção focalizável quando o valor é inválido ou desabilitado.
- `AxisCheckbox` (`<input type="checkbox">` nativo com indicador visual `20×20`)
- `AxisSwitch` (`role="switch"` + `aria-checked`)
- `AxisParameterSlider` (`<input type="range">` nativo sobre trilha preenchida, leitura tabular e limites mínimo/máximo)
- `AxisBadge` (`tone`: `neutral | accent | information | success | warning | error`, `showDot`)
- `AxisAlert` (`kind`: `information | success | warning | error`, `role="status" | "alert"`)
- `AxisProgress` (`state`: `ready | running | paused | completed`, `role="progressbar"`)
- `AxisNavigationItem` (`selected`, `collapsed`, `disabled`, `href` ou `onClick`)

### Scientific Components (orientados a props)
- `AxisScientificMetric` (`kind`: `drag | rolling | traction | airflow | power | unavailable`, `layout`: `card | compact`)
- `AxisEquationBlock` (`eyebrow`, `title`, `formula` / `fraction` / `formulaSlot`, `substitution`, `resultValue`, `interpretation`)
- `AxisAnalyticStep` (`stepLabel`, `title`, `expression`, `explanation`)
- `AxisComparisonMetric` (`scenarioALabel`, `scenarioAValue`, `scenarioANumeric`, `scenarioBLabel`, `scenarioBValue`, `scenarioBNumeric`, `deltaLabel`, `deltaValue`, `deltaTone`)
- `AxisScientificChart` (SVG puro orientado a `series`, `xDomain`, `yDomain`, `xTicks`, `yTicks`, `referenceX`, sem cálculo físico interno)

### Padrões 3D e Workspace (fundação para DE-02+)
- `AxisCameraToolbar`
- `AxisForceLegend`
- `AxisScientificViewport`
- `AxisWorkspaceTopbar`
- `AxisWorkspaceSidebar`

---

## 6. Convenções de Utilização e Acessibilidade

1. **Nunca use valores hexadecimais arbitrários em componentes de interface:** utilize exclusivamente `--axis-*` definidos em `axis-tokens.css`.
2. **Separação científica estrita:** nenhum componente visual (`components/axis/*`) deve importar motores físicos/cinemáticos ou calcular equações; passe valores já formatados e séries pré-calculadas via `props`.
3. **Alvo WCAG 2.2 AA:** foco visível mantido via `:focus-visible`, rótulos associados por `htmlFor`/`aria-labelledby`, estados inválidos por `aria-invalid`/`aria-describedby`, suporte integral a teclado e respeito a `prefers-reduced-motion: reduce`. A declaração de conformidade completa depende da homologação das telas finais nos incrementos seguintes.
4. **Catálogo QA (`/design-system`):** ferramenta interna não vinculada à navegação principal do produto em `/`.
5. **Complemento de engenharia DE-01:** o botão destrutivo conserva o texto opaco e mistura somente seu fundo com `--axis-text-primary` em hover (88% da cor destrutiva) e active (76%). Os percentuais não são tokens oficiais do Figma; estão em `AXIS_INTERACTION_CONSTANTS` e no CSS. A paleta semântica oficial permanece intacta. A matriz de QA cobre 40 pares por tema (80 avaliações), com estados interativos testados à parte sobre as três superfícies.
