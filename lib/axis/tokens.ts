/**
 * Axis Design System — Design Tokens (Graphite & Energy)
 *
 * Fonte de referência visual: Figma SmartTrip (`i3slDSHYy3PHXOtqcQidVB`),
 * contemplando as 96 variáveis oficiais das coleções:
 * - Axis / Primitives (30 tokens)
 * - Axis / Color (21 tokens semânticos em modos Light e Dark)
 * - Axis / Scale (30 tokens de espaço, raio, dimensão e motion)
 * - Axis / Component (15 tokens de componente com alias para Axis / Color)
 * E os 15 estilos tipográficos baseados na família Inter.
 */

export type AxisPrimitiveName =
  | "f5f7f9"
  | "101419"
  | "ffffff"
  | "191f26"
  | "e9eef2"
  | "232a32"
  | "17232d"
  | "f2f5f7"
  | "526273"
  | "a6b2bf"
  | "08766b"
  | "48d6c3"
  | "065e55"
  | "70e3d4"
  | "045047"
  | "32bfae"
  | "d6dee6"
  | "303a44"
  | "71808e"
  | "647484"
  | "166534"
  | "86d99a"
  | "966000"
  | "f4c36a"
  | "b42318"
  | "fda4af"
  | "2467b3"
  | "82b9ff"
  | "b84439"
  | "ff9b8d";

export interface AxisPrimitiveToken {
  name: AxisPrimitiveName;
  figmaName: string;
  cssVar: `--axis-palette-${AxisPrimitiveName}`;
  hex: `#${string}`;
}

export const AXIS_PRIMITIVES: Record<AxisPrimitiveName, AxisPrimitiveToken> = {
  f5f7f9: { name: "f5f7f9", figmaName: "palette/f5f7f9", cssVar: "--axis-palette-f5f7f9", hex: "#F5F7F9" },
  "101419": { name: "101419", figmaName: "palette/101419", cssVar: "--axis-palette-101419", hex: "#101419" },
  ffffff: { name: "ffffff", figmaName: "palette/ffffff", cssVar: "--axis-palette-ffffff", hex: "#FFFFFF" },
  "191f26": { name: "191f26", figmaName: "palette/191f26", cssVar: "--axis-palette-191f26", hex: "#191F26" },
  e9eef2: { name: "e9eef2", figmaName: "palette/e9eef2", cssVar: "--axis-palette-e9eef2", hex: "#E9EEF2" },
  "232a32": { name: "232a32", figmaName: "palette/232a32", cssVar: "--axis-palette-232a32", hex: "#232A32" },
  "17232d": { name: "17232d", figmaName: "palette/17232d", cssVar: "--axis-palette-17232d", hex: "#17232D" },
  f2f5f7: { name: "f2f5f7", figmaName: "palette/f2f5f7", cssVar: "--axis-palette-f2f5f7", hex: "#F2F5F7" },
  "526273": { name: "526273", figmaName: "palette/526273", cssVar: "--axis-palette-526273", hex: "#526273" },
  a6b2bf: { name: "a6b2bf", figmaName: "palette/a6b2bf", cssVar: "--axis-palette-a6b2bf", hex: "#A6B2BF" },
  "08766b": { name: "08766b", figmaName: "palette/08766b", cssVar: "--axis-palette-08766b", hex: "#08766B" },
  "48d6c3": { name: "48d6c3", figmaName: "palette/48d6c3", cssVar: "--axis-palette-48d6c3", hex: "#48D6C3" },
  "065e55": { name: "065e55", figmaName: "palette/065e55", cssVar: "--axis-palette-065e55", hex: "#065E55" },
  "70e3d4": { name: "70e3d4", figmaName: "palette/70e3d4", cssVar: "--axis-palette-70e3d4", hex: "#70E3D4" },
  "045047": { name: "045047", figmaName: "palette/045047", cssVar: "--axis-palette-045047", hex: "#045047" },
  "32bfae": { name: "32bfae", figmaName: "palette/32bfae", cssVar: "--axis-palette-32bfae", hex: "#32BFAE" },
  d6dee6: { name: "d6dee6", figmaName: "palette/d6dee6", cssVar: "--axis-palette-d6dee6", hex: "#D6DEE6" },
  "303a44": { name: "303a44", figmaName: "palette/303a44", cssVar: "--axis-palette-303a44", hex: "#303A44" },
  "71808e": { name: "71808e", figmaName: "palette/71808e", cssVar: "--axis-palette-71808e", hex: "#71808E" },
  "647484": { name: "647484", figmaName: "palette/647484", cssVar: "--axis-palette-647484", hex: "#647484" },
  "166534": { name: "166534", figmaName: "palette/166534", cssVar: "--axis-palette-166534", hex: "#166534" },
  "86d99a": { name: "86d99a", figmaName: "palette/86d99a", cssVar: "--axis-palette-86d99a", hex: "#86D99A" },
  "966000": { name: "966000", figmaName: "palette/966000", cssVar: "--axis-palette-966000", hex: "#966000" },
  f4c36a: { name: "f4c36a", figmaName: "palette/f4c36a", cssVar: "--axis-palette-f4c36a", hex: "#F4C36A" },
  b42318: { name: "b42318", figmaName: "palette/b42318", cssVar: "--axis-palette-b42318", hex: "#B42318" },
  fda4af: { name: "fda4af", figmaName: "palette/fda4af", cssVar: "--axis-palette-fda4af", hex: "#FDA4AF" },
  "2467b3": { name: "2467b3", figmaName: "palette/2467b3", cssVar: "--axis-palette-2467b3", hex: "#2467B3" },
  "82b9ff": { name: "82b9ff", figmaName: "palette/82b9ff", cssVar: "--axis-palette-82b9ff", hex: "#82B9FF" },
  b84439: { name: "b84439", figmaName: "palette/b84439", cssVar: "--axis-palette-b84439", hex: "#B84439" },
  ff9b8d: { name: "ff9b8d", figmaName: "palette/ff9b8d", cssVar: "--axis-palette-ff9b8d", hex: "#FF9B8D" },
};

export type AxisSemanticColorName =
  | "background"
  | "surface"
  | "surface-elevated"
  | "text-primary"
  | "text-secondary"
  | "accent"
  | "accent-hover"
  | "accent-pressed"
  | "on-accent"
  | "divider"
  | "control-border"
  | "success"
  | "warning"
  | "error"
  | "information"
  | "scientific-drag"
  | "scientific-roll"
  | "scientific-traction"
  | "scientific-airflow"
  | "destructive-background"
  | "on-destructive";

export interface AxisSemanticColorToken {
  name: AxisSemanticColorName;
  figmaName: `color/${AxisSemanticColorName}`;
  cssVar: `--axis-${AxisSemanticColorName}`;
  category: "surface" | "text" | "accent" | "border" | "feedback" | "scientific" | "action";
  light: AxisPrimitiveName;
  dark: AxisPrimitiveName;
}

export const AXIS_COLOR_TOKENS: Record<AxisSemanticColorName, AxisSemanticColorToken> = {
  background: {
    name: "background",
    figmaName: "color/background",
    cssVar: "--axis-background",
    category: "surface",
    light: "f5f7f9",
    dark: "101419",
  },
  surface: {
    name: "surface",
    figmaName: "color/surface",
    cssVar: "--axis-surface",
    category: "surface",
    light: "ffffff",
    dark: "191f26",
  },
  "surface-elevated": {
    name: "surface-elevated",
    figmaName: "color/surface-elevated",
    cssVar: "--axis-surface-elevated",
    category: "surface",
    light: "e9eef2",
    dark: "232a32",
  },
  "text-primary": {
    name: "text-primary",
    figmaName: "color/text-primary",
    cssVar: "--axis-text-primary",
    category: "text",
    light: "17232d",
    dark: "f2f5f7",
  },
  "text-secondary": {
    name: "text-secondary",
    figmaName: "color/text-secondary",
    cssVar: "--axis-text-secondary",
    category: "text",
    light: "526273",
    dark: "a6b2bf",
  },
  accent: {
    name: "accent",
    figmaName: "color/accent",
    cssVar: "--axis-accent",
    category: "accent",
    light: "08766b",
    dark: "48d6c3",
  },
  "accent-hover": {
    name: "accent-hover",
    figmaName: "color/accent-hover",
    cssVar: "--axis-accent-hover",
    category: "accent",
    light: "065e55",
    dark: "70e3d4",
  },
  "accent-pressed": {
    name: "accent-pressed",
    figmaName: "color/accent-pressed",
    cssVar: "--axis-accent-pressed",
    category: "accent",
    light: "045047",
    dark: "32bfae",
  },
  "on-accent": {
    name: "on-accent",
    figmaName: "color/on-accent",
    cssVar: "--axis-on-accent",
    category: "accent",
    light: "ffffff",
    dark: "101419",
  },
  divider: {
    name: "divider",
    figmaName: "color/divider",
    cssVar: "--axis-divider",
    category: "border",
    light: "d6dee6",
    dark: "303a44",
  },
  "control-border": {
    name: "control-border",
    figmaName: "color/control-border",
    cssVar: "--axis-control-border",
    category: "border",
    light: "71808e",
    dark: "647484",
  },
  success: {
    name: "success",
    figmaName: "color/success",
    cssVar: "--axis-success",
    category: "feedback",
    light: "166534",
    dark: "86d99a",
  },
  warning: {
    name: "warning",
    figmaName: "color/warning",
    cssVar: "--axis-warning",
    category: "feedback",
    light: "966000",
    dark: "f4c36a",
  },
  error: {
    name: "error",
    figmaName: "color/error",
    cssVar: "--axis-error",
    category: "feedback",
    light: "b42318",
    dark: "fda4af",
  },
  information: {
    name: "information",
    figmaName: "color/information",
    cssVar: "--axis-information",
    category: "feedback",
    light: "2467b3",
    dark: "82b9ff",
  },
  "scientific-drag": {
    name: "scientific-drag",
    figmaName: "color/scientific-drag",
    cssVar: "--axis-scientific-drag",
    category: "scientific",
    light: "b84439",
    dark: "ff9b8d",
  },
  "scientific-roll": {
    name: "scientific-roll",
    figmaName: "color/scientific-roll",
    cssVar: "--axis-scientific-roll",
    category: "scientific",
    light: "966000",
    dark: "f4c36a",
  },
  "scientific-traction": {
    name: "scientific-traction",
    figmaName: "color/scientific-traction",
    cssVar: "--axis-scientific-traction",
    category: "scientific",
    light: "08766b",
    dark: "48d6c3",
  },
  "scientific-airflow": {
    name: "scientific-airflow",
    figmaName: "color/scientific-airflow",
    cssVar: "--axis-scientific-airflow",
    category: "scientific",
    light: "2467b3",
    dark: "82b9ff",
  },
  "destructive-background": {
    name: "destructive-background",
    figmaName: "color/destructive-background",
    cssVar: "--axis-destructive-background",
    category: "action",
    light: "b42318",
    dark: "fda4af",
  },
  "on-destructive": {
    name: "on-destructive",
    figmaName: "color/on-destructive",
    cssVar: "--axis-on-destructive",
    category: "action",
    light: "ffffff",
    dark: "101419",
  },
};

export interface AxisComponentToken {
  figmaName: string;
  cssVar: `--axis-${string}`;
  aliasTo: AxisSemanticColorName;
}

export const AXIS_COMPONENT_TOKENS: readonly AxisComponentToken[] = [
  { figmaName: "button/primary/background", cssVar: "--axis-button-primary-background", aliasTo: "accent" },
  { figmaName: "button/primary/hover", cssVar: "--axis-button-primary-hover", aliasTo: "accent-hover" },
  { figmaName: "button/primary/pressed", cssVar: "--axis-button-primary-pressed", aliasTo: "accent-pressed" },
  { figmaName: "button/primary/foreground", cssVar: "--axis-button-primary-foreground", aliasTo: "on-accent" },
  { figmaName: "button/secondary/background", cssVar: "--axis-button-secondary-background", aliasTo: "surface-elevated" },
  { figmaName: "button/secondary/foreground", cssVar: "--axis-button-secondary-foreground", aliasTo: "text-primary" },
  { figmaName: "button/ghost/foreground", cssVar: "--axis-button-ghost-foreground", aliasTo: "accent" },
  { figmaName: "button/destructive/background", cssVar: "--axis-button-destructive-background", aliasTo: "destructive-background" },
  { figmaName: "button/destructive/foreground", cssVar: "--axis-button-destructive-foreground", aliasTo: "on-destructive" },
  { figmaName: "button/disabled/background", cssVar: "--axis-button-disabled-background", aliasTo: "surface-elevated" },
  { figmaName: "button/disabled/foreground", cssVar: "--axis-button-disabled-foreground", aliasTo: "text-secondary" },
  { figmaName: "number-input/background", cssVar: "--axis-number-input-background", aliasTo: "surface" },
  { figmaName: "number-input/border", cssVar: "--axis-number-input-border", aliasTo: "control-border" },
  { figmaName: "number-input/focus", cssVar: "--axis-number-input-focus", aliasTo: "accent" },
  { figmaName: "number-input/error", cssVar: "--axis-number-input-error", aliasTo: "error" },
] as const;

export const AXIS_SPACE_TOKENS = {
  2: { figmaName: "space/2", cssVar: "--axis-space-2", px: 2 },
  4: { figmaName: "space/4", cssVar: "--axis-space-4", px: 4 },
  8: { figmaName: "space/8", cssVar: "--axis-space-8", px: 8 },
  12: { figmaName: "space/12", cssVar: "--axis-space-12", px: 12 },
  16: { figmaName: "space/16", cssVar: "--axis-space-16", px: 16 },
  20: { figmaName: "space/20", cssVar: "--axis-space-20", px: 20 },
  24: { figmaName: "space/24", cssVar: "--axis-space-24", px: 24 },
  32: { figmaName: "space/32", cssVar: "--axis-space-32", px: 32 },
  40: { figmaName: "space/40", cssVar: "--axis-space-40", px: 40 },
  48: { figmaName: "space/48", cssVar: "--axis-space-48", px: 48 },
  64: { figmaName: "space/64", cssVar: "--axis-space-64", px: 64 },
  80: { figmaName: "space/80", cssVar: "--axis-space-80", px: 80 },
  96: { figmaName: "space/96", cssVar: "--axis-space-96", px: 96 },
} as const;

export const AXIS_RADIUS_TOKENS = {
  xs: { figmaName: "radius/xs", cssVar: "--axis-radius-xs", px: 4 },
  sm: { figmaName: "radius/sm", cssVar: "--axis-radius-sm", px: 6 },
  md: { figmaName: "radius/md", cssVar: "--axis-radius-md", px: 10 },
  lg: { figmaName: "radius/lg", cssVar: "--axis-radius-lg", px: 16 },
} as const;

export const AXIS_SIZE_TOKENS = {
  small: { figmaName: "size/small", cssVar: "--axis-size-small", px: 32 },
  medium: { figmaName: "size/medium", cssVar: "--axis-size-medium", px: 40 },
  large: { figmaName: "size/large", cssVar: "--axis-size-large", px: 48 },
  topbar: { figmaName: "size/topbar", cssVar: "--axis-size-topbar", px: 56 },
  sidebar: { figmaName: "size/sidebar", cssVar: "--axis-size-sidebar", px: 224 },
  "sidebar-collapsed": { figmaName: "size/sidebar-collapsed", cssVar: "--axis-size-sidebar-collapsed", px: 64 },
  panel: { figmaName: "size/panel", cssVar: "--axis-size-panel", px: 320 },
} as const;

export const AXIS_MOTION_TOKENS = {
  instant: { figmaName: "motion/instant", cssVar: "--axis-motion-instant", ms: 0 },
  fast: { figmaName: "motion/fast", cssVar: "--axis-motion-fast", ms: 120 },
  normal: { figmaName: "motion/normal", cssVar: "--axis-motion-normal", ms: 180 },
  panel: { figmaName: "motion/panel", cssVar: "--axis-motion-panel", ms: 240 },
  page: { figmaName: "motion/page", cssVar: "--axis-motion-page", ms: 300 },
  camera: { figmaName: "motion/camera", cssVar: "--axis-motion-camera", ms: 500 },
} as const;

/**
 * Curva padrão e largura de borda definidas para engenharia CSS,
 * complementando as variáveis numéricas de duração do Figma.
 */
export const AXIS_INTERACTION_CONSTANTS = {
  easingStandard: "cubic-bezier(0.2, 0, 0, 1)",
  borderDefaultPx: 1,
  borderFocusPx: 2,
  destructiveHoverBackgroundPercent: 88,
  destructivePressedBackgroundPercent: 76,
  disabledOpacity: 0.56,
  referenceViewportsPx: [390, 834, 1440] as const,
  presentationResolutionPx: { width: 1920, height: 1080 } as const,
} as const;

/**
 * O arquivo Figma não define effectStyles nem drop-shadows: a hierarquia
 * visual é puramente tonal entre camadas de superfície e divisores.
 */
export const AXIS_ELEVATION_TIERS = [
  {
    level: 0,
    name: "canvas",
    token: "color/background",
    cssVar: "--axis-background",
    description: "Plano de fundo do workspace; zero sombra projetada.",
  },
  {
    level: 1,
    name: "surface",
    token: "color/surface",
    cssVar: "--axis-surface",
    description: "Superfície primária de cartões, painéis e barras.",
  },
  {
    level: 2,
    name: "surface-elevated",
    token: "color/surface-elevated",
    cssVar: "--axis-surface-elevated",
    description: "Camada tonal elevada para estados selecionados, slots e placas de equação.",
  },
] as const;

export interface AxisTextStyle {
  name: string;
  figmaName: string;
  className: `axis-text-${string}`;
  fontFamily: "Inter";
  fontWeight: 400 | 500 | 600;
  fontSizePx: number;
  lineHeightPx: number;
  letterSpacingPercent: number;
  tabularRecommended?: boolean;
  presentationOnly?: boolean;
}

export const AXIS_TEXT_STYLES: readonly AxisTextStyle[] = [
  { name: "display", figmaName: "Axis/display", className: "axis-text-display", fontFamily: "Inter", fontWeight: 600, fontSizePx: 48, lineHeightPx: 56, letterSpacingPercent: 0 },
  { name: "heading-1", figmaName: "Axis/heading-1", className: "axis-text-heading-1", fontFamily: "Inter", fontWeight: 600, fontSizePx: 32, lineHeightPx: 40, letterSpacingPercent: 0 },
  { name: "heading-2", figmaName: "Axis/heading-2", className: "axis-text-heading-2", fontFamily: "Inter", fontWeight: 600, fontSizePx: 24, lineHeightPx: 32, letterSpacingPercent: 0 },
  { name: "heading-3", figmaName: "Axis/heading-3", className: "axis-text-heading-3", fontFamily: "Inter", fontWeight: 600, fontSizePx: 20, lineHeightPx: 28, letterSpacingPercent: 0 },
  { name: "body", figmaName: "Axis/body", className: "axis-text-body", fontFamily: "Inter", fontWeight: 400, fontSizePx: 16, lineHeightPx: 24, letterSpacingPercent: 0 },
  { name: "body-small", figmaName: "Axis/body-small", className: "axis-text-body-small", fontFamily: "Inter", fontWeight: 400, fontSizePx: 14, lineHeightPx: 20, letterSpacingPercent: 0 },
  { name: "label", figmaName: "Axis/label", className: "axis-text-label", fontFamily: "Inter", fontWeight: 500, fontSizePx: 13, lineHeightPx: 18, letterSpacingPercent: 0 },
  { name: "caption", figmaName: "Axis/caption", className: "axis-text-caption", fontFamily: "Inter", fontWeight: 400, fontSizePx: 12, lineHeightPx: 16, letterSpacingPercent: 0 },
  { name: "telemetry-lg", figmaName: "Axis/telemetry-lg", className: "axis-text-telemetry-lg", fontFamily: "Inter", fontWeight: 500, fontSizePx: 40, lineHeightPx: 48, letterSpacingPercent: 0, tabularRecommended: true },
  { name: "telemetry-md", figmaName: "Axis/telemetry-md", className: "axis-text-telemetry-md", fontFamily: "Inter", fontWeight: 500, fontSizePx: 28, lineHeightPx: 36, letterSpacingPercent: 0, tabularRecommended: true },
  { name: "telemetry-sm", figmaName: "Axis/telemetry-sm", className: "axis-text-telemetry-sm", fontFamily: "Inter", fontWeight: 500, fontSizePx: 20, lineHeightPx: 28, letterSpacingPercent: 0, tabularRecommended: true },
  { name: "presentation-title", figmaName: "Axis/Presentation/title", className: "axis-text-presentation-title", fontFamily: "Inter", fontWeight: 600, fontSizePx: 56, lineHeightPx: 68, letterSpacingPercent: 0, presentationOnly: true },
  { name: "presentation-equation", figmaName: "Axis/Presentation/equation", className: "axis-text-presentation-equation", fontFamily: "Inter", fontWeight: 500, fontSizePx: 44, lineHeightPx: 58, letterSpacingPercent: 0, presentationOnly: true },
  { name: "presentation-body", figmaName: "Axis/Presentation/body", className: "axis-text-presentation-body", fontFamily: "Inter", fontWeight: 400, fontSizePx: 24, lineHeightPx: 34, letterSpacingPercent: 0, presentationOnly: true },
  { name: "presentation-label", figmaName: "Axis/Presentation/label", className: "axis-text-presentation-label", fontFamily: "Inter", fontWeight: 500, fontSizePx: 20, lineHeightPx: 28, letterSpacingPercent: 0, presentationOnly: true },
] as const;

export const AXIS_FIGMA_VARIABLE_COUNTS = {
  primitives: Object.keys(AXIS_PRIMITIVES).length,
  color: Object.keys(AXIS_COLOR_TOKENS).length,
  scale:
    Object.keys(AXIS_SPACE_TOKENS).length +
    Object.keys(AXIS_RADIUS_TOKENS).length +
    Object.keys(AXIS_SIZE_TOKENS).length +
    Object.keys(AXIS_MOTION_TOKENS).length,
  component: AXIS_COMPONENT_TOKENS.length,
  total:
    Object.keys(AXIS_PRIMITIVES).length +
    Object.keys(AXIS_COLOR_TOKENS).length +
    Object.keys(AXIS_SPACE_TOKENS).length +
    Object.keys(AXIS_RADIUS_TOKENS).length +
    Object.keys(AXIS_SIZE_TOKENS).length +
    Object.keys(AXIS_MOTION_TOKENS).length +
    AXIS_COMPONENT_TOKENS.length,
  textStyles: AXIS_TEXT_STYLES.length,
} as const;

export function resolveSemanticHex(
  token: AxisSemanticColorName,
  mode: "light" | "dark",
): `#${string}` {
  const semantic = AXIS_COLOR_TOKENS[token];
  return AXIS_PRIMITIVES[semantic[mode]].hex;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const value = parseInt(clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface AxisContrastPairSpec {
  id: string;
  foreground: AxisSemanticColorName;
  background: AxisSemanticColorName;
  criterion: "SC 1.4.3 (4.5:1)" | "SC 1.4.11 (3.0:1)";
  minimumRatio: number;
  label: string;
}

/**
 * Pares semânticos utilizados nos componentes e validados em Light e Dark.
 */
export const AXIS_SEMANTIC_CONTRAST_PAIRS: readonly AxisContrastPairSpec[] = [
  { id: "text-primary-on-background", foreground: "text-primary", background: "background", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto primário sobre background" },
  { id: "text-primary-on-surface", foreground: "text-primary", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto primário sobre surface" },
  { id: "text-primary-on-elevated", foreground: "text-primary", background: "surface-elevated", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto primário sobre surface-elevated" },
  { id: "text-secondary-on-background", foreground: "text-secondary", background: "background", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto secundário sobre background" },
  { id: "text-secondary-on-surface", foreground: "text-secondary", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto secundário sobre surface" },
  { id: "text-secondary-on-elevated", foreground: "text-secondary", background: "surface-elevated", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto secundário sobre surface-elevated" },
  { id: "accent-on-background", foreground: "accent", background: "background", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Accent sobre background" },
  { id: "accent-on-surface", foreground: "accent", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Accent sobre surface" },
  { id: "accent-on-elevated", foreground: "accent", background: "surface-elevated", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Accent selecionado sobre surface-elevated" },
  { id: "on-accent-over-accent", foreground: "on-accent", background: "accent", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto sobre botão primário (default)" },
  { id: "on-accent-over-accent-hover", foreground: "on-accent", background: "accent-hover", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto sobre botão primário (hover)" },
  { id: "on-accent-over-accent-pressed", foreground: "on-accent", background: "accent-pressed", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto sobre botão primário (pressed)" },
  { id: "on-destructive-over-destructive", foreground: "on-destructive", background: "destructive-background", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Texto sobre botão destrutivo" },
  { id: "success-on-surface", foreground: "success", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Feedback sucesso sobre surface" },
  { id: "warning-on-surface", foreground: "warning", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Feedback aviso sobre surface" },
  { id: "error-on-surface", foreground: "error", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Feedback erro sobre surface" },
  { id: "information-on-surface", foreground: "information", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Feedback informação sobre surface" },
  { id: "scientific-drag-on-surface", foreground: "scientific-drag", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Cor científica Arrasto sobre surface" },
  { id: "scientific-roll-on-surface", foreground: "scientific-roll", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Cor científica Rolamento sobre surface" },
  { id: "scientific-traction-on-surface", foreground: "scientific-traction", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Cor científica Tração sobre surface" },
  { id: "scientific-airflow-on-surface", foreground: "scientific-airflow", background: "surface", criterion: "SC 1.4.3 (4.5:1)", minimumRatio: 4.5, label: "Cor científica Fluxo de ar sobre surface" },
  { id: "control-border-on-surface", foreground: "control-border", background: "surface", criterion: "SC 1.4.11 (3.0:1)", minimumRatio: 3.0, label: "Borda de controle sobre surface" },
  { id: "control-border-on-background", foreground: "control-border", background: "background", criterion: "SC 1.4.11 (3.0:1)", minimumRatio: 3.0, label: "Borda de controle sobre background" },
  { id: "control-border-on-elevated", foreground: "control-border", background: "surface-elevated", criterion: "SC 1.4.11 (3.0:1)", minimumRatio: 3.0, label: "Borda de controle sobre surface-elevated" },
  ...(["success", "warning", "error", "information", "scientific-drag", "scientific-roll", "scientific-traction", "scientific-airflow"] as const)
    .flatMap((foreground) => (["background", "surface-elevated"] as const).map((background) => ({
      id: `${foreground}-on-${background}`,
      foreground,
      background,
      criterion: "SC 1.4.3 (4.5:1)" as const,
      minimumRatio: 4.5,
      label: `${foreground} sobre ${background}`,
    }))),
] as const;

export interface AxisContrastEvaluation {
  pair: AxisContrastPairSpec;
  mode: "light" | "dark";
  foregroundHex: `#${string}`;
  backgroundHex: `#${string}`;
  ratio: number;
  passes: boolean;
}

export function evaluateSemanticContrastPairs(): AxisContrastEvaluation[] {
  const results: AxisContrastEvaluation[] = [];
  for (const mode of ["light", "dark"] as const) {
    for (const pair of AXIS_SEMANTIC_CONTRAST_PAIRS) {
      const foregroundHex = resolveSemanticHex(pair.foreground, mode);
      const backgroundHex = resolveSemanticHex(pair.background, mode);
      const ratio = getContrastRatio(foregroundHex, backgroundHex);
      results.push({
        pair,
        mode,
        foregroundHex,
        backgroundHex,
        ratio,
        passes: ratio >= pair.minimumRatio,
      });
    }
  }
  return results;
}
