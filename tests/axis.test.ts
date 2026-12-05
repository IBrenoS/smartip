import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import {
  AXIS_COLOR_TOKENS,
  AXIS_COMPONENT_TOKENS,
  AXIS_ELEVATION_TIERS,
  AXIS_FIGMA_VARIABLE_COUNTS,
  AXIS_MOTION_TOKENS,
  AXIS_PRIMITIVES,
  AXIS_RADIUS_TOKENS,
  AXIS_SIZE_TOKENS,
  AXIS_SPACE_TOKENS,
  AXIS_TEXT_STYLES,
  AXIS_THEME_ATTRIBUTE,
  AXIS_PREFERENCE_ATTRIBUTE,
  AXIS_THEME_STORAGE_KEY,
  evaluateSemanticContrastPairs,
  getAxisThemeInitScript,
  parseAxisThemePreference,
  resolveAxisTheme,
  resolveSemanticHex,
} from "../lib/axis/index.ts";

const ROOT = process.cwd();

test("Axis possui exatamente os inventários mapeados do Figma (96 variáveis + 15 estilos)", () => {
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.primitives, 30);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.color, 21);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.scale, 30);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.component, 15);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.total, 96);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.textStyles, 15);
  assert.equal(AXIS_ELEVATION_TIERS.length, 3);
});

test("Todos os 96 tokens CSS e 15 classes tipográficas estão declarados nas folhas Axis", () => {
  const tokensCss = fs.readFileSync(
    path.join(ROOT, "components/axis/styles/axis-tokens.css"),
    "utf8",
  );
  const typographyCss = fs.readFileSync(
    path.join(ROOT, "components/axis/styles/axis-typography.css"),
    "utf8",
  );

  for (const primitive of Object.values(AXIS_PRIMITIVES)) {
    assert.ok(tokensCss.includes(`${primitive.cssVar}: ${primitive.hex.toLowerCase()};`), `Falta ${primitive.cssVar}`);
  }
  for (const semantic of Object.values(AXIS_COLOR_TOKENS)) {
    assert.ok(tokensCss.includes(`${semantic.cssVar}:`), `Falta ${semantic.cssVar}`);
  }
  for (const componentToken of AXIS_COMPONENT_TOKENS) {
    assert.ok(tokensCss.includes(`${componentToken.cssVar}:`), `Falta ${componentToken.cssVar}`);
  }
  for (const scaleGroup of [AXIS_SPACE_TOKENS, AXIS_RADIUS_TOKENS, AXIS_SIZE_TOKENS, AXIS_MOTION_TOKENS]) {
    for (const token of Object.values(scaleGroup)) {
      assert.ok(tokensCss.includes(`${token.cssVar}:`), `Falta ${token.cssVar}`);
    }
  }

  assert.ok(tokensCss.includes('html[data-axis-theme="light"]'));
  assert.ok(tokensCss.includes('html[data-axis-theme="dark"]'));
  assert.ok(tokensCss.includes("@media (prefers-color-scheme: dark)"));
  assert.ok(tokensCss.includes("@media (prefers-reduced-motion: reduce)"));

  for (const textStyle of AXIS_TEXT_STYLES) {
    assert.ok(
      typographyCss.includes(`.${textStyle.className}`),
      `Falta classe tipográfica ${textStyle.className}`,
    );
    assert.ok(
      typographyCss.includes(`font-size: ${textStyle.fontSizePx}px;`),
      `Tamanho incorreto para ${textStyle.className}`,
    );
    assert.ok(
      typographyCss.includes(`line-height: ${textStyle.lineHeightPx}px;`),
      `Altura de linha incorreta para ${textStyle.className}`,
    );
  }
});

test("Todos os pares semânticos Light e Dark atendem WCAG 2.2 SC 1.4.3 (>=4.5:1) e SC 1.4.11 (>=3.0:1)", () => {
  const results = evaluateSemanticContrastPairs();
  assert.equal(results.length, 48);

  const failures = results.filter((item) => !item.passes);
  assert.deepEqual(
    failures.map((item) => `${item.mode}:${item.pair.id}=${item.ratio.toFixed(3)}`),
    [],
  );

  // Confere valores-chave explícitos do Figma
  assert.equal(resolveSemanticHex("background", "light"), "#F5F7F9");
  assert.equal(resolveSemanticHex("background", "dark"), "#101419");
  assert.equal(resolveSemanticHex("accent", "light"), "#08766B");
  assert.equal(resolveSemanticHex("accent", "dark"), "#48D6C3");
});

test("Resolução de tema e script inline anti-flash operam corretamente para light, dark e system", () => {
  assert.equal(resolveAxisTheme("light", true), "light");
  assert.equal(resolveAxisTheme("dark", false), "dark");
  assert.equal(resolveAxisTheme("system", false), "light");
  assert.equal(resolveAxisTheme("system", true), "dark");
  assert.equal(parseAxisThemePreference("invalido"), "system");
  assert.equal(parseAxisThemePreference(null), "system");

  const runInitScript = (stored: string | null, systemDark: boolean) => {
    const attrs = new Map<string, string>();
    const documentElement = {
      style: { colorScheme: "" },
      setAttribute(key: string, value: string) {
        attrs.set(key, value);
      },
    };
    const sandbox = {
      window: {
        localStorage: {
          getItem: (key: string) => (key === AXIS_THEME_STORAGE_KEY ? stored : null),
        },
        matchMedia: () => ({ matches: systemDark }),
      },
      document: { documentElement },
    };
    vm.runInNewContext(getAxisThemeInitScript(), sandbox);
    return {
      resolved: attrs.get(AXIS_THEME_ATTRIBUTE),
      preference: attrs.get(AXIS_PREFERENCE_ATTRIBUTE),
      colorScheme: documentElement.style.colorScheme,
    };
  };

  assert.deepEqual(runInitScript("dark", false), {
    resolved: "dark",
    preference: "dark",
    colorScheme: "dark",
  });
  assert.deepEqual(runInitScript("light", true), {
    resolved: "light",
    preference: "light",
    colorScheme: "light",
  });
  assert.deepEqual(runInitScript("system", true), {
    resolved: "dark",
    preference: "system",
    colorScheme: "dark",
  });
  assert.deepEqual(runInitScript(null, false), {
    resolved: "light",
    preference: "system",
    colorScheme: "light",
  });
});
