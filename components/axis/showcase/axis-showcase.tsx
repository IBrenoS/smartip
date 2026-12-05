"use client";

import { useMemo, useState } from "react";
import {
  AXIS_COLOR_TOKENS,
  AXIS_COMPONENT_TOKENS,
  AXIS_ELEVATION_TIERS,
  AXIS_FIGMA_VARIABLE_COUNTS,
  AXIS_INTERACTION_CONSTANTS,
  AXIS_MOTION_TOKENS,
  AXIS_PRIMITIVES,
  AXIS_RADIUS_TOKENS,
  AXIS_SIZE_TOKENS,
  AXIS_SPACE_TOKENS,
  AXIS_TEXT_STYLES,
  evaluateSemanticContrastPairs,
  type AxisThemePreference,
} from "@/lib/axis";
import {
  AxisAlert,
  AxisAnalyticStep,
  AxisBadge,
  AxisButton,
  AxisCameraToolbar,
  AxisCheckbox,
  AxisComparisonMetric,
  AxisContextTabs,
  AxisEquationBlock,
  AxisForceLegend,
  AxisInput,
  AxisNavigationItem,
  AxisParameterSlider,
  AxisProgress,
  AxisScientificChart,
  AxisScientificMetric,
  AxisScientificNumberInput,
  AxisScientificViewport,
  AxisSelect,
  AxisSurface,
  AxisSwitch,
  AxisWorkspaceSidebar,
  AxisWorkspaceTopbar,
  useAxisTheme,
} from "@/components/axis";
import "./axis-showcase.css";

const SECTIONS = [
  { id: "tokens", label: "Tokens e Cores" },
  { id: "contrast", label: "Contraste WCAG" },
  { id: "typography", label: "Tipografia" },
  { id: "scale", label: "Escala e Motion" },
  { id: "primitives", label: "Primitives e Controles" },
  { id: "feedback", label: "Feedback e Navegação" },
  { id: "scientific", label: "Scientific Components" },
  { id: "patterns", label: "3D e Workspace" },
] as const;

const THEME_OPTIONS: ReadonlyArray<{ value: AxisThemePreference; label: string }> = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Sistema" },
];

/**
 * Dados ilustrativos estáticos passados via props apenas para demonstração visual do catálogo,
 * mantendo os componentes completamente desacoplados dos motores físicos e matemáticos.
 */
const ILLUSTRATIVE_CURVES = [
  {
    id: "drag",
    label: "Arrasto",
    tone: "drag" as const,
    points: [
      { x: 0, y: 0 },
      { x: 20, y: 12 },
      { x: 40, y: 48 },
      { x: 60, y: 108 },
      { x: 72, y: 156 },
      { x: 90, y: 244 },
      { x: 110, y: 364 },
      { x: 120, y: 433 },
    ],
  },
  {
    id: "roll",
    label: "Rolamento",
    tone: "rolling" as const,
    points: [
      { x: 0, y: 147 },
      { x: 20, y: 147 },
      { x: 40, y: 147 },
      { x: 60, y: 147 },
      { x: 72, y: 147 },
      { x: 90, y: 147 },
      { x: 110, y: 147 },
      { x: 120, y: 147 },
    ],
  },
  {
    id: "traction",
    label: "Tração",
    tone: "traction" as const,
    points: [
      { x: 0, y: 147 },
      { x: 20, y: 159 },
      { x: 40, y: 195 },
      { x: 60, y: 255 },
      { x: 72, y: 303 },
      { x: 90, y: 391 },
      { x: 110, y: 511 },
      { x: 120, y: 580 },
    ],
  },
];

export function AxisShowcase() {
  const { preference, resolvedTheme, systemTheme, hydrated, setPreference } = useAxisTheme();

  // Estados interativos reais dos componentes exibidos no catálogo
  const [speedValue, setSpeedValue] = useState(72);
  const [massInput, setMassInput] = useState("1500");
  const [invalidInput, setInvalidInput] = useState("150");
  const [textSample, setTextSample] = useState("Cenário 01 · Perfil experimental");
  const [selectedUnit, setSelectedUnit] = useState("kmh");
  const [activeTab, setActiveTab] = useState("aerodinamica");
  const [checkedTraction, setCheckedTraction] = useState(true);
  const [checkedDrag, setCheckedDrag] = useState(false);
  const [airflowOn, setAirflowOn] = useState(true);
  const [activeCamera, setActiveCamera] = useState("frontal");
  const [activeView, setActiveView] = useState("indisponivel");
  const [activeNav, setActiveNav] = useState("fisica");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [progressValue, setProgressValue] = useState(48);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const contrastEvaluations = useMemo(() => evaluateSemanticContrastPairs(), []);
  const lightPassingCount = useMemo(
    () => contrastEvaluations.filter((item) => item.mode === "light" && item.passes).length,
    [contrastEvaluations],
  );
  const darkPassingCount = useMemo(
    () => contrastEvaluations.filter((item) => item.mode === "dark" && item.passes).length,
    [contrastEvaluations],
  );
  const totalPairsPerMode = contrastEvaluations.length / 2;

  const isInvalidMass =
    invalidInput.trim() === "" || Number(invalidInput) < 800 || Number(invalidInput) > 3000;

  return (
    <div className="axis-showcase" data-resolved-theme={resolvedTheme}>
      <header className="axis-showcase__header">
        <div className="axis-showcase__header-inner">
          <div className="axis-showcase__brand">
            <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
              SMARTTRIP · AXIS DESIGN SYSTEM · QA CATALOG
            </span>
            <strong className="axis-text-heading-3">Axis · Graphite &amp; Energy</strong>
          </div>

          <div className="axis-showcase__controls">
            <AxisBadge tone="accent">
              {hydrated
                ? `Tema ativo: ${resolvedTheme.toUpperCase()} (${preference === "system" ? `Sistema: ${systemTheme}` : preference})`
                : "Tema: Light (SSR)"}
            </AxisBadge>

            <div className="axis-showcase__theme-group" role="group" aria-label="Selecionar tema Axis">
              {THEME_OPTIONS.map((option) => (
                <AxisButton
                  key={option.value}
                  size="small"
                  variant={preference === option.value ? "primary" : "secondary"}
                  aria-pressed={preference === option.value}
                  onClick={() => setPreference(option.value)}
                >
                  {option.label}
                </AxisButton>
              ))}
            </div>
          </div>
        </div>

        <nav className="axis-showcase__nav-bar" aria-label="Seções do catálogo Axis">
          {SECTIONS.map((section) => (
            <a key={section.id} href={`#${section.id}`} className="axis-showcase__nav-link axis-text-label">
              {section.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="axis-showcase__main">
        <section className="axis-showcase__hero">
          <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
            DE-01 · FUNDAÇÃO VISUAL DO SMARTTRIP
          </span>
          <h1 className="axis-text-display">Axis Design System Showcase</h1>
          <p className="axis-text-body" style={{ color: "var(--axis-text-secondary)", margin: 0, maxWidth: "78ch" }}>
            Catálogo interno de Design Engineering construído exclusivamente com instâncias reais dos tokens,
            primitivas e componentes implementados. Os valores científicos exibidos nesta página são amostras
            ilustrativas passadas via propriedades e não executam cálculos físicos ou energéticos.
          </p>

          <div className="axis-showcase__summary-grid">
            <AxisScientificMetric
              kind="traction"
              layout="compact"
              label="Variáveis do Figma mapeadas"
              value={String(AXIS_FIGMA_VARIABLE_COUNTS.total)}
              unit="tokens"
              caption="30 Primitives · 21 Color · 30 Scale · 15 Component"
              bordered
            />
            <AxisScientificMetric
              kind="airflow"
              layout="compact"
              label="Estilos tipográficos Inter"
              value={String(AXIS_FIGMA_VARIABLE_COUNTS.textStyles)}
              unit="estilos"
              caption="11 de interface/telemetria · 4 Presentation Mode"
              bordered
            />
            <AxisScientificMetric
              kind="rolling"
              layout="compact"
              label="Pares semânticos Light"
              value={`${lightPassingCount}/${totalPairsPerMode}`}
              caption="SC 1.4.3 (>= 4,5:1) e SC 1.4.11 (>= 3,0:1)"
              bordered
            />
            <AxisScientificMetric
              kind="drag"
              layout="compact"
              label="Pares semânticos Dark"
              value={`${darkPassingCount}/${totalPairsPerMode}`}
              caption="Sem sombras projetadas · hierarquia tonal"
              bordered
            />
          </div>
        </section>

        {/* 1. TOKENS E CORES */}
        <section id="tokens" className="axis-showcase__section">
          <div className="axis-showcase__section-head">
            <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
              01 · FOUNDATIONS &amp; DESIGN TOKENS
            </span>
            <h2 className="axis-text-heading-1">Paleta Primitiva, Tokens Semânticos e de Componente</h2>
          </div>

          <h3 className="axis-text-heading-3">Axis / Color — 21 Tokens Semânticos (Light / Dark ativos)</h3>
          <div className="axis-showcase__swatch-grid">
            {Object.values(AXIS_COLOR_TOKENS).map((token) => (
              <div key={token.name} className="axis-showcase__swatch-card">
                <div
                  className="axis-showcase__swatch-chip"
                  style={{ backgroundColor: `var(${token.cssVar})` }}
                />
                <strong className="axis-text-label">{token.figmaName}</strong>
                <code className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
                  {token.cssVar}
                </code>
                <span className="axis-text-caption axis-tabular" style={{ color: "var(--axis-text-secondary)" }}>
                  Light {AXIS_PRIMITIVES[token.light].hex} · Dark {AXIS_PRIMITIVES[token.dark].hex}
                </span>
              </div>
            ))}
          </div>

          <div className="axis-showcase__grid-2">
            <AxisSurface padding="lg" bordered>
              <h3 className="axis-text-heading-3" style={{ marginBottom: "var(--axis-space-12)" }}>
                Axis / Primitives (30)
              </h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--axis-space-8)" }}>
                {Object.values(AXIS_PRIMITIVES).map((primitive) => (
                  <div
                    key={primitive.name}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "var(--axis-space-8)",
                      padding: "var(--axis-space-4) var(--axis-space-8)",
                      borderRadius: "var(--axis-radius-xs)",
                      border: "var(--axis-border-width) solid var(--axis-divider)",
                      backgroundColor: "var(--axis-background)",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: "var(--axis-radius-xs)",
                        backgroundColor: primitive.hex,
                        border: "1px solid var(--axis-divider)",
                      }}
                    />
                    <span className="axis-text-caption axis-tabular">{primitive.hex}</span>
                  </div>
                ))}
              </div>
            </AxisSurface>

            <AxisSurface padding="lg" bordered>
              <h3 className="axis-text-heading-3" style={{ marginBottom: "var(--axis-space-12)" }}>
                Axis / Component (15 aliases)
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-8)" }}>
                {AXIS_COMPONENT_TOKENS.map((item) => (
                  <div
                    key={item.figmaName}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "var(--axis-space-8)",
                      borderBottom: "var(--axis-border-width) solid var(--axis-divider)",
                      paddingBottom: "var(--axis-space-4)",
                    }}
                  >
                    <span className="axis-text-caption">{item.figmaName}</span>
                    <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
                      → color/{item.aliasTo}
                    </span>
                  </div>
                ))}
              </div>
            </AxisSurface>
          </div>
        </section>

        {/* 2. CONTRASTE */}
        <section id="contrast" className="axis-showcase__section">
          <div className="axis-showcase__section-head">
            <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
              02 · DESIGN QA · CONTRASTE WCAG 2.2
            </span>
            <h2 className="axis-text-heading-1">Auditoria Matemática dos Pares Semânticos</h2>
          </div>

          <AxisSurface padding="md" bordered style={{ overflowX: "auto" }}>
            <table className="axis-showcase__contrast-table">
              <thead>
                <tr className="axis-text-label">
                  <th>Par semântico</th>
                  <th>Critério</th>
                  <th>Light (ratio)</th>
                  <th>Dark (ratio)</th>
                </tr>
              </thead>
              <tbody>
                {contrastEvaluations
                  .filter((entry) => entry.mode === "light")
                  .map((lightEntry) => {
                    const darkEntry = contrastEvaluations.find(
                      (candidate) =>
                        candidate.mode === "dark" && candidate.pair.id === lightEntry.pair.id,
                    );
                    return (
                      <tr key={lightEntry.pair.id} className="axis-text-body-small">
                        <td>
                          <strong>{lightEntry.pair.label}</strong>
                          <div className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
                            {lightEntry.pair.foreground} / {lightEntry.pair.background}
                          </div>
                        </td>
                        <td className="axis-text-caption">{lightEntry.pair.criterion}</td>
                        <td className="axis-tabular">
                          <AxisBadge tone={lightEntry.passes ? "success" : "error"}>
                            {lightEntry.ratio.toFixed(2)}:1
                          </AxisBadge>
                        </td>
                        <td className="axis-tabular">
                          {darkEntry && (
                            <AxisBadge tone={darkEntry.passes ? "success" : "error"}>
                              {darkEntry.ratio.toFixed(2)}:1
                            </AxisBadge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            <p className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
              Matriz: 40 pares por tema, 80 avaliações. Estados interativos do botão destrutivo são
              verificados separadamente sobre background, surface e surface-elevated.
            </p>
          </AxisSurface>
        </section>

        {/* 3. TIPOGRAFIA */}
        <section id="typography" className="axis-showcase__section">
          <div className="axis-showcase__section-head">
            <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
              03 · TIPOGRAFIA &amp; PRESENTATION MODE
            </span>
            <h2 className="axis-text-heading-1">Hierarquia Inter e Números Tabulares</h2>
          </div>

          <AxisSurface padding="lg" bordered>
            {AXIS_TEXT_STYLES.map((style) => (
              <div key={style.name} className="axis-showcase__type-row">
                <div>
                  <div className="axis-text-label">{style.figmaName}</div>
                  <div className="axis-text-caption axis-tabular" style={{ color: "var(--axis-text-secondary)" }}>
                    {style.fontWeight} · {style.fontSizePx}px / {style.lineHeightPx}px
                    {style.tabularRecommended ? " · tabular-nums" : ""}
                    {style.presentationOnly ? " · 1920×1080" : ""}
                  </div>
                </div>
                <div className={`${style.className} ${style.tabularRecommended ? "axis-tabular" : ""}`}>
                  {style.name.startsWith("telemetry")
                    ? "156,00 N · 72,0 km/h"
                    : style.name === "presentation-equation"
                      ? "Fₐ = (ρ · Cd · A · u²) / 2"
                      : "SmartTrip · Engenharia automotiva aplicada"}
                </div>
              </div>
            ))}
          </AxisSurface>
        </section>

        {/* 4. ESCALA, ELEVAÇÃO E MOTION */}
        <section id="scale" className="axis-showcase__section">
          <div className="axis-showcase__section-head">
            <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
              04 · ESCALAS, ELEVAÇÃO TONAL E MOTION
            </span>
            <h2 className="axis-text-heading-1">Espaçamentos, Dimensões, Raios e Durações</h2>
          </div>

          <div className="axis-showcase__grid-2">
            <AxisSurface padding="lg" bordered>
              <h3 className="axis-text-heading-3" style={{ marginBottom: "var(--axis-space-12)" }}>
                Axis / Space (13 tokens)
              </h3>
              {Object.values(AXIS_SPACE_TOKENS).map((item) => (
                <div key={item.figmaName} className="axis-showcase__scale-row">
                  <span className="axis-text-label">{item.figmaName}</span>
                  <span className="axis-text-caption axis-tabular">{item.px} px</span>
                  <div className="axis-showcase__scale-bar" style={{ width: `${item.px}px` }} />
                </div>
              ))}
            </AxisSurface>

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-16)" }}>
              <AxisSurface padding="lg" bordered>
                <h3 className="axis-text-heading-3" style={{ marginBottom: "var(--axis-space-12)" }}>
                  Raios, Tamanhos e Motion
                </h3>
                {Object.values(AXIS_RADIUS_TOKENS).map((item) => (
                  <div key={item.figmaName} className="axis-showcase__scale-row">
                    <span className="axis-text-label">{item.figmaName}</span>
                    <span className="axis-text-caption axis-tabular">{item.px} px</span>
                    <div
                      style={{
                        width: 48,
                        height: 24,
                        borderRadius: item.px,
                        border: "2px solid var(--axis-accent)",
                        backgroundColor: "var(--axis-surface-elevated)",
                      }}
                    />
                  </div>
                ))}
                {Object.values(AXIS_SIZE_TOKENS).map((item) => (
                  <div key={item.figmaName} className="axis-showcase__scale-row">
                    <span className="axis-text-label">{item.figmaName}</span>
                    <span className="axis-text-caption axis-tabular">{item.px} px</span>
                    <span className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
                      {item.cssVar}
                    </span>
                  </div>
                ))}
                {Object.values(AXIS_MOTION_TOKENS).map((item) => (
                  <div key={item.figmaName} className="axis-showcase__scale-row">
                    <span className="axis-text-label">{item.figmaName}</span>
                    <span className="axis-text-caption axis-tabular">{item.ms} ms</span>
                    <span className="axis-text-caption" style={{ color: "var(--axis-text-secondary)" }}>
                      {AXIS_INTERACTION_CONSTANTS.easingStandard} (0ms com reduced-motion)
                    </span>
                  </div>
                ))}
              </AxisSurface>

              <AxisSurface padding="lg" bordered>
                <h3 className="axis-text-heading-3" style={{ marginBottom: "var(--axis-space-12)" }}>
                  Elevação Tonal (zero sombras projetadas)
                </h3>
                <div className="axis-showcase__grid-3">
                  {AXIS_ELEVATION_TIERS.map((tier) => (
                    <AxisSurface
                      key={tier.name}
                      variant={
                        tier.name === "canvas"
                          ? "background"
                          : tier.name === "surface-elevated"
                            ? "elevated"
                            : "surface"
                      }
                      padding="md"
                      bordered
                    >
                      <div className="axis-text-label">Nível {tier.level} · {tier.token}</div>
                      <p className="axis-text-caption" style={{ color: "var(--axis-text-secondary)", margin: "6px 0 0" }}>
                        {tier.description}
                      </p>
                    </AxisSurface>
                  ))}
                </div>
              </AxisSurface>
            </div>
          </div>
        </section>

        {/* 5. PRIMITIVES E CONTROLES */}
        <section id="primitives" className="axis-showcase__section">
          <div className="axis-showcase__section-head">
            <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
              05 · PRIMITIVES &amp; INTERACTIVE CONTROLS
            </span>
            <h2 className="axis-text-heading-1">Botões, Campos, Sliders, Tabs, Checkboxes e Switches</h2>
          </div>

          <AxisSurface padding="lg" bordered style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-20)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-12)" }}>
              <h3 className="axis-text-heading-3">Axis / Button · Variantes e Dimensões</h3>
              <div className="axis-showcase__matrix-row">
                <AxisButton variant="primary" size="small">Small</AxisButton>
                <AxisButton variant="primary" size="medium">Primary Medium</AxisButton>
                <AxisButton variant="primary" size="large">Primary Large</AxisButton>
                <AxisButton variant="secondary" size="medium">Secondary</AxisButton>
                <AxisButton variant="ghost" size="medium">Ghost</AxisButton>
                <AxisButton variant="destructive" size="medium">Destructive</AxisButton>
              </div>
              <div className="axis-showcase__matrix-row">
                <AxisButton
                  variant="primary"
                  loading={loadingDemo}
                  onClick={() => setLoadingDemo((prev) => !prev)}
                >
                  {loadingDemo ? "Simulando" : "Alternar Loading"}
                </AxisButton>
                <AxisButton variant="primary" loading>Loading Primary</AxisButton>
                <AxisButton variant="secondary" loading>Loading Secondary</AxisButton>
                <AxisButton variant="primary" disabled>Disabled Primary</AxisButton>
                <AxisButton variant="secondary" disabled>Disabled Secondary</AxisButton>
                {loadingDemo && (
                  <AxisButton variant="ghost" size="small" onClick={() => setLoadingDemo(false)}>
                    Resetar estado
                  </AxisButton>
                )}
              </div>
            </div>

            <div className="axis-showcase__grid-2">
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-16)" }}>
                <AxisScientificNumberInput
                  label="Massa do veículo (Default)"
                  unit="kg"
                  min={800}
                  max={3000}
                  value={massInput}
                  onChange={(event) => setMassInput(event.target.value)}
                  hint="Faixa experimental: 800–3000 kg"
                />

                <AxisScientificNumberInput
                  label="Massa fora da faixa (Error)"
                  unit="kg"
                  value={invalidInput}
                  onChange={(event) => setInvalidInput(event.target.value)}
                  error={
                    isInvalidMass
                      ? "Valor fora da faixa experimental (800–3000 kg)."
                      : undefined
                  }
                  hint="Digite entre 800 e 3000 kg para limpar o erro."
                />

                <AxisScientificNumberInput
                  label="Gravidade de referência (Disabled)"
                  unit="m/s²"
                  value="9.81"
                  readOnly
                  disabled
                  hint="Constante física bloqueada nesta demonstração."
                />

                <AxisScientificNumberInput
                  label="Parâmetro compacto (Compact)"
                  layout="compact"
                  unit="km/h"
                  value={speedValue}
                  onChange={(event) => setSpeedValue(Number(event.target.value) || 0)}
                />
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-16)" }}>
                <AxisInput
                  label="Identificação do cenário"
                  value={textSample}
                  onChange={(event) => setTextSample(event.target.value)}
                  hint="Campo textual alinhado aos tokens number-input."
                />

                <AxisSelect
                  label="Unidade de apresentação"
                  value={selectedUnit}
                  onChange={(event) => setSelectedUnit(event.target.value)}
                  options={[
                    { value: "kmh", label: "Quilômetros por hora (km/h)" },
                    { value: "ms", label: "Metros por segundo (m/s)" },
                    { value: "kw", label: "Potência mecânica (kW)", disabled: true },
                  ]}
                  hint="Seletor HTML nativo para navegação por teclado."
                />

                <AxisParameterSlider
                  label="Velocidade"
                  value={speedValue}
                  min={20}
                  max={120}
                  step={2}
                  unit="km/h"
                  onChange={setSpeedValue}
                  bordered
                />
              </div>
            </div>

            <div className="axis-showcase__grid-2">
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-12)" }}>
                <h3 className="axis-text-heading-3">Axis / ContextTab (setas esquerda/direita)</h3>
                <AxisContextTabs
                  mode="tabs"
                  ariaLabel="Contextos do Physics Lab"
                  value={activeTab}
                  onChange={setActiveTab}
                  items={[
                    { id: "aerodinamica", tabId: "axis-showcase-tab-aerodinamica", panelId: "axis-showcase-panel-aerodinamica", label: "Aerodinâmica" },
                    { id: "forcas", tabId: "axis-showcase-tab-forcas", panelId: "axis-showcase-panel-forcas", label: "Forças" },
                    { id: "potencia", tabId: "axis-showcase-tab-potencia", panelId: "axis-showcase-panel-potencia", label: "Potência" },
                    { id: "bloqueada", tabId: "axis-showcase-tab-bloqueada", panelId: "axis-showcase-panel-bloqueada", label: "Energia (futuro)", disabled: true },
                  ]}
                />
                {[
                  { id: "aerodinamica", title: "Aerodinâmica" },
                  { id: "forcas", title: "Forças" },
                  { id: "potencia", title: "Potência" },
                  { id: "bloqueada", title: "Energia (futuro)" },
                ].map((panel) => (
                  <div
                    key={panel.id}
                    id={`axis-showcase-panel-${panel.id}`}
                    role="tabpanel"
                    aria-labelledby={`axis-showcase-tab-${panel.id}`}
                    hidden={activeTab !== panel.id}
                    tabIndex={0}
                    className="axis-text-caption"
                  >
                    Visualização de {panel.title} selecionada no catálogo.
                  </div>
                ))}
                <AxisContextTabs
                  mode="selection"
                  ariaLabel="Visualização sem painel"
                  value={activeView}
                  onChange={setActiveView}
                  items={[
                    { id: "resumo", label: "Resumo" },
                    { id: "detalhes", label: "Detalhes" },
                    { id: "futuro", label: "Futuro", disabled: true },
                  ]}
                />
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-12)" }}>
                <h3 className="axis-text-heading-3">Axis / Checkbox &amp; Axis / Switch</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--axis-space-16)", alignItems: "center" }}>
                  <AxisCheckbox
                    label="Força de tração"
                    checked={checkedTraction}
                    onChange={setCheckedTraction}
                  />
                  <AxisCheckbox
                    label="Resistência aerodinâmica"
                    checked={checkedDrag}
                    onChange={setCheckedDrag}
                  />
                  <AxisCheckbox label="Opção desabilitada" checked disabled />
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--axis-space-16)", alignItems: "center" }}>
                  <AxisSwitch
                    label="Fluxo ilustrativo"
                    checked={airflowOn}
                    onChange={setAirflowOn}
                  />
                  <AxisSwitch
                    label="Bloqueado"
                    checked={false}
                    disabled
                    onChange={() => {}}
                  />
                </div>
              </div>
            </div>
          </AxisSurface>
        </section>

        {/* 6. FEEDBACK E NAVEGAÇÃO */}
        <section id="feedback" className="axis-showcase__section">
          <div className="axis-showcase__section-head">
            <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
              06 · FEEDBACK, BADGES, PROGRESS &amp; NAVIGATION
            </span>
            <h2 className="axis-text-heading-1">Alertas, Indicadores, Progresso e Itens de Navegação</h2>
          </div>

          <div className="axis-showcase__grid-2">
            <AxisAlert kind="information" bordered>
              Verifique os parâmetros do cenário antes de iniciar a execução cinemática.
            </AxisAlert>
            <AxisAlert kind="success" bordered>
              Contrato GLB e malha de referência validados no workspace ativo.
            </AxisAlert>
            <AxisAlert kind="warning" bordered>
              Perfil experimental com pista plana; consumo energético previsto para etapa futura.
            </AxisAlert>
            <AxisAlert kind="error" bordered>
              Valor fora da faixa admissível impede a aplicação do cenário.
            </AxisAlert>
          </div>

          <div className="axis-showcase__grid-2">
            <AxisSurface padding="lg" bordered style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-12)" }}>
              <h3 className="axis-text-heading-3">Axis / Progress</h3>
              <AxisProgress state="ready" value={0} bordered />
              <AxisProgress state="running" value={progressValue} bordered />
              <AxisProgress state="paused" value={48} bordered />
              <AxisProgress state="completed" value={100} bordered />
              <div className="axis-showcase__matrix-row">
                <AxisButton
                  size="small"
                  variant="secondary"
                  onClick={() => setProgressValue((prev) => (prev >= 100 ? 12 : prev + 16))}
                >
                  Avançar progresso simulado
                </AxisButton>
              </div>
            </AxisSurface>

            <AxisSurface padding="lg" bordered style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-16)" }}>
              <div>
                <h3 className="axis-text-heading-3" style={{ marginBottom: "var(--axis-space-12)" }}>
                  Axis / Badge (Indicadores de Estado)
                </h3>
                <div className="axis-showcase__matrix-row">
                  <AxisBadge tone="neutral">NEUTRO</AxisBadge>
                  <AxisBadge tone="accent">EM EXECUÇÃO</AxisBadge>
                  <AxisBadge tone="information">INFORMAÇÃO</AxisBadge>
                  <AxisBadge tone="success">VERIFICADO</AxisBadge>
                  <AxisBadge tone="warning">PARCIAL</AxisBadge>
                  <AxisBadge tone="error">ERRO</AxisBadge>
                </div>
              </div>

              <div>
                <h3 className="axis-text-heading-3" style={{ marginBottom: "var(--axis-space-12)" }}>
                  Axis / NavigationItem
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-8)", maxWidth: 260 }}>
                  <AxisNavigationItem
                    label="Visão geral"
                    selected={activeNav === "visao-geral"}
                    onClick={() => setActiveNav("visao-geral")}
                  />
                  <AxisNavigationItem
                    label="Física"
                    selected={activeNav === "fisica"}
                    onClick={() => setActiveNav("fisica")}
                  />
                  <AxisNavigationItem
                    label="Simulação"
                    selected={activeNav === "simulacao"}
                    onClick={() => setActiveNav("simulacao")}
                  />
                  <AxisNavigationItem label="Energia (em breve)" disabled />
                </div>
              </div>
            </AxisSurface>
          </div>
        </section>

        {/* 7. SCIENTIFIC COMPONENTS */}
        <section id="scientific" className="axis-showcase__section">
          <div className="axis-showcase__section-head">
            <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
              07 · SCIENTIFIC COMPONENTS (EXEMPLOS ILUSTRATIVOS POR PROPS)
            </span>
            <h2 className="axis-text-heading-1">Grandezas, Equações, Etapas, Comparação e Gráficos</h2>
          </div>

          <div className="axis-showcase__grid-3">
            <AxisScientificMetric
              kind="drag"
              label="Resistência aerodinâmica"
              value="156,00"
              unit="N"
              caption="51,46% das resistências (ilustrativo)"
              bordered
            />
            <AxisScientificMetric
              kind="rolling"
              label="Resistência de rolamento"
              value="147,15"
              unit="N"
              caption="48,54% das resistências (ilustrativo)"
              bordered
            />
            <AxisScientificMetric
              kind="traction"
              label="Força de tração resultante"
              value="303,15"
              unit="N"
              caption="Regime uniforme ilustrativo"
              bordered
            />
            <AxisScientificMetric
              kind="power"
              label="Potência mecânica estimada"
              value="6,063"
              unit="kW"
              caption="Em 20 m/s (ilustrativo)"
              bordered
            />
            <AxisScientificMetric
              kind="unavailable"
              label="Eficiência energética"
              value="—"
              caption="Modelo energético fora do escopo DE-01"
              bordered
            />
          </div>

          <div className="axis-showcase__grid-2">
            <AxisEquationBlock
              eyebrow="PHYSICS LAB / EQUATION 02 (BASE PREPARADA PARA KATEX)"
              title="Resistência aerodinâmica"
              fraction={{
                lhs: "Fₐ =",
                numerator: "ρ · Cd · A · u²",
                denominator: "2",
              }}
              substitution="Fₐ = (1,20 × 0,325 × 2 × 20²) / 2"
              resultValue="156,00 N"
              interpretation="A força de arrasto cresce com o quadrado da velocidade relativa."
              bordered
            />

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-16)" }}>
              <AxisAnalyticStep
                stepLabel="03 / PRIMEIRA DERIVADA"
                title="Derivar a função objetivo"
                expression="f′(v) = 0,004v − 500/v²"
                explanation="Derivamos em relação à velocidade v no domínio estritamente positivo."
                bordered
              />

              <AxisComparisonMetric
                eyebrow="CUSTO DO PERCURSO (AMOSTRA ILUSTRATIVA)"
                scenarioALabel="Cenário A"
                scenarioAValue="R$ 54,00"
                scenarioANumeric={54}
                scenarioBLabel="Cenário B"
                scenarioBValue="R$ 42,00"
                scenarioBNumeric={42}
                deltaLabel="Diferença ilustrativa"
                deltaValue="22,22%"
                deltaTone="success"
                footnote="Valores fictícios exibidos via props. Comparação na mesma unidade."
                bordered
              />
            </div>
          </div>

          <div className="axis-showcase__grid-2" style={{ alignItems: "start" }}>
            <AxisScientificChart
              title="Curvas de forças longitudinais vs velocidade (ilustrativo)"
              xAxisLabel="Velocidade (km/h)"
              xDomain={[0, 120]}
              yDomain={[0, 600]}
              xTicks={[0, 20, 40, 60, 80, 100, 120]}
              yTicks={[0, 200, 400, 600]}
              series={ILLUSTRATIVE_CURVES.map((item) => ({
                ...item,
                highlightValue:
                  item.id === "drag"
                    ? "156,00 N"
                    : item.id === "roll"
                      ? "147,15 N"
                      : "303,15 N",
              }))}
              referenceX={speedValue}
              referenceLabel={`Velocidade selecionada no catálogo: ${speedValue} km/h`}
              bordered
            />

            <AxisSurface padding="lg" bordered style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-12)" }}>
              <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
                PRESENTATION MODE · BASE 1920 × 1080 PX
              </span>
              <div className="axis-text-presentation-label" style={{ color: "var(--axis-text-secondary)" }}>
                Prévia de leitura projetada
              </div>
              <div className="axis-formula-plate">
                <div className="axis-text-presentation-equation">Ft(72 km/h) = 303,15 N</div>
              </div>
              <p className="axis-text-body-small" style={{ color: "var(--axis-text-secondary)", margin: 0 }}>
                Escala tipográfica específica do modo apresentação preservada para os incrementos de exposição em
                tela cheia, sem execução de cálculo no componente visual.
              </p>
            </AxisSurface>
          </div>
        </section>

        {/* 8. 3D E WORKSPACE PATTERNS */}
        <section id="patterns" className="axis-showcase__section">
          <div className="axis-showcase__section-head">
            <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
              08 · 3D &amp; WORKSPACE PATTERNS
            </span>
            <h2 className="axis-text-heading-1">Padrões Espaciais e App Shell (Preview de Catálogo)</h2>
          </div>

          <div className="axis-showcase__grid-2">
            <AxisScientificViewport
              title="Vehicle inspection"
              subtitle={`Câmera: ${activeCamera}`}
              footerLeft="Escala métrica · +X frente · +Y cima"
              footerRight="Perfil ilustrativo"
              bordered
              toolbar={
                <AxisCameraToolbar
                  items={[
                    { id: "orbital", label: "Orbital" },
                    { id: "frontal", label: "Frontal" },
                    { id: "lateral", label: "Lateral" },
                    { id: "superior", label: "Superior" },
                  ]}
                  activeId={activeCamera}
                  onSelect={setActiveCamera}
                  resetLabel="Restaurar"
                  onReset={() => setActiveCamera("orbital")}
                />
              }
            />

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--axis-space-16)" }}>
              <AxisForceLegend
                title="Forças longitudinais"
                bordered
                items={[
                  { id: "fa", label: "Fa · Arrasto", value: "156,00 N", tone: "drag" },
                  { id: "fr", label: "Fr · Rolamento", value: "147,15 N", tone: "rolling" },
                  { id: "ft", label: "Ft · Tração", value: "303,15 N", tone: "traction" },
                ]}
              />

              <AxisSurface padding="none" bordered style={{ overflow: "hidden" }}>
                <AxisWorkspaceTopbar
                  scenarioSummary="Cenário 01 · Perfil experimental"
                  actions={
                    <AxisButton
                      size="small"
                      variant="secondary"
                      onClick={() => setSidebarCollapsed((prev) => !prev)}
                    >
                      {sidebarCollapsed ? "Expandir sidebar" : "Recolher sidebar"}
                    </AxisButton>
                  }
                />
                <div className="axis-showcase__workspace-preview" style={{ border: 0, borderRadius: 0 }}>
                  <AxisWorkspaceSidebar
                    collapsed={sidebarCollapsed}
                    activeId={activeNav}
                    onSelect={setActiveNav}
                    items={[
                      { id: "visao-geral", label: "Visão geral", shortLabel: "VG" },
                      { id: "veiculos", label: "Veículos", shortLabel: "VE" },
                      { id: "fisica", label: "Física", shortLabel: "FI" },
                      { id: "simulacao", label: "Simulação", shortLabel: "SI" },
                      { id: "matematica", label: "Matemática", shortLabel: "MA" },
                      { id: "comparacao", label: "Comparação", shortLabel: "CO" },
                    ]}
                  />
                  <div style={{ padding: "var(--axis-space-20)", display: "flex", flexDirection: "column", gap: "var(--axis-space-8)" }}>
                    <span className="axis-text-caption" style={{ color: "var(--axis-accent)" }}>
                      PREVIEW ISOLADO DO APP SHELL FUTURO
                    </span>
                    <div className="axis-text-heading-3">Ativo na amostra: {activeNav}</div>
                    <p className="axis-text-body-small" style={{ color: "var(--axis-text-secondary)", margin: 0 }}>
                      Conforme o escopo DE-01, o App Shell não foi acoplado à rota principal (/). Este bloco valida
                      os padrões visuais e o recolhimento de largura (224 px → 64 px).
                    </p>
                  </div>
                </div>
              </AxisSurface>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
