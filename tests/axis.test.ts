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
  AXIS_INTERACTION_CONSTANTS,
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

function declarations(css: string, selector: string): Map<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const block = css.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`));
  assert.ok(block, `Regra CSS ausente: ${selector}`);
  return new Map([...block[1].matchAll(/(--axis-[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]));
}

test("Axis possui exatamente os inventários mapeados do Figma (96 variáveis + 15 estilos)", () => {
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.primitives, 30);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.color, 21);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.scale, 30);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.component, 15);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.total, 96);
  assert.equal(AXIS_FIGMA_VARIABLE_COUNTS.textStyles, 15);
  assert.equal(AXIS_ELEVATION_TIERS.length, 3);
});

test("Valores dos 96 tokens, aliases alternativos e 15 estilos tipográficos correspondem ao catálogo TS", () => {
  const tokensCss = fs.readFileSync(
    path.join(ROOT, "components/axis/styles/axis-tokens.css"),
    "utf8",
  );
  const typographyCss = fs.readFileSync(
    path.join(ROOT, "components/axis/styles/axis-typography.css"),
    "utf8",
  );

  const root = declarations(tokensCss, ":root");
  const light = declarations(tokensCss, 'html[data-axis-theme="light"]');
  const dark = declarations(tokensCss, 'html[data-axis-theme="dark"]');
  const darkFallback = declarations(tokensCss, "html:not([data-axis-theme])");
  for (const primitive of Object.values(AXIS_PRIMITIVES)) {
    assert.equal(root.get(primitive.cssVar), primitive.hex.toLowerCase(), primitive.cssVar);
  }
  for (const semantic of Object.values(AXIS_COLOR_TOKENS)) {
    for (const [mode, block] of [["light", light], ["dark", dark]] as const) {
      const expected = `var(${AXIS_PRIMITIVES[semantic[mode]].cssVar})`;
      assert.equal(block.get(semantic.cssVar), expected, `${mode}:${semantic.cssVar}`);
      assert.equal((mode === "light" ? root : darkFallback).get(semantic.cssVar), expected, `fallback:${mode}:${semantic.cssVar}`);
    }
  }
  for (const componentToken of AXIS_COMPONENT_TOKENS) {
    assert.equal(root.get(componentToken.cssVar), `var(${AXIS_COLOR_TOKENS[componentToken.aliasTo].cssVar})`, componentToken.cssVar);
  }
  for (const scaleGroup of [AXIS_SPACE_TOKENS, AXIS_RADIUS_TOKENS, AXIS_SIZE_TOKENS]) {
    for (const token of Object.values(scaleGroup)) {
      assert.equal(root.get(token.cssVar), `${token.px}px`, token.cssVar);
    }
  }
  for (const token of Object.values(AXIS_MOTION_TOKENS)) {
    assert.equal(root.get(token.cssVar), `${token.ms}ms`, token.cssVar);
    if (token.ms > 0) {
      const reducedMotion = declarations(tokensCss, "html[data-axis-theme]");
      assert.equal(reducedMotion.get(token.cssVar), "0ms", `reduced-motion:${token.cssVar}`);
    }
  }

  assert.ok(tokensCss.includes('html[data-axis-theme="light"]'));
  assert.ok(tokensCss.includes('html[data-axis-theme="dark"]'));
  assert.ok(tokensCss.includes("@media (prefers-color-scheme: dark)"));
  assert.ok(tokensCss.includes("@media (prefers-reduced-motion: reduce)"));

  for (const textStyle of AXIS_TEXT_STYLES) {
    const rule = typographyCss.match(new RegExp(`\\.${textStyle.className}\\s*\\{([^}]+)\\}`));
    assert.ok(rule, `Falta ${textStyle.className}`);
    const property = (name: string) => rule[1].match(new RegExp(`${name}:\\s*([^;]+);`))?.[1];
    assert.equal(property("font-weight"), String(textStyle.fontWeight), textStyle.className);
    assert.equal(property("font-size"), `${textStyle.fontSizePx}px`, textStyle.className);
    assert.equal(property("line-height"), `${textStyle.lineHeightPx}px`, textStyle.className);
    assert.equal(property("letter-spacing"), "0", textStyle.className);
  }
});

test("Todos os pares semânticos Light e Dark atendem WCAG 2.2 SC 1.4.3 (>=4.5:1) e SC 1.4.11 (>=3.0:1)", () => {
  const results = evaluateSemanticContrastPairs();
  assert.equal(results.length, 80);
  assert.equal(new Set(results.map((item) => `${item.mode}:${item.pair.id}`)).size, 80);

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

test("Estados destrutivos variam apenas o fundo conforme constantes de engenharia", () => {
  const css = fs.readFileSync(path.join(ROOT, "components/axis/styles/axis-components.css"), "utf8");
  for (const [state, percent] of [
    ["hover", AXIS_INTERACTION_CONSTANTS.destructiveHoverBackgroundPercent],
    ["active", AXIS_INTERACTION_CONSTANTS.destructivePressedBackgroundPercent],
  ] as const) {
    const rule = css.match(new RegExp(`\\.axis-button--destructive:${state}[^{}]*\\{([^}]+)\\}`));
    assert.ok(rule, state);
    assert.ok(rule[1].includes(`color-mix(in srgb, var(--axis-button-destructive-background) ${percent}%, var(--axis-text-primary))`));
    assert.doesNotMatch(rule[1], /\bopacity\s*:/);
  }
});

test("Resolução de tema e script inline anti-flash operam corretamente para light, dark e system", () => {
  assert.equal(resolveAxisTheme("light", true), "light");
  assert.equal(resolveAxisTheme("dark", false), "dark");
  assert.equal(resolveAxisTheme("system", false), "light");
  assert.equal(resolveAxisTheme("system", true), "dark");
  assert.equal(parseAxisThemePreference("invalido"), "system");
  assert.equal(parseAxisThemePreference(null), "system");

  const runInitScript = (stored: string | null, systemDark: boolean, readFails = false) => {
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
          getItem: (key: string) => {
            if (readFails) throw new Error("storage blocked");
            return key === AXIS_THEME_STORAGE_KEY ? stored : null;
          },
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
  assert.deepEqual(runInitScript(null, true, true), {
    resolved: "dark",
    preference: "system",
    colorScheme: "dark",
  });
});
