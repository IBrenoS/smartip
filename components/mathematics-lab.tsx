"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AxisBadge, AxisButton, AxisSelect, AxisScientificNumberInput } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import { MathGraph, curveGroups, curveUnit, formatValue, interpretation, money, time } from "@/components/math-graph";
import type { Curve } from "@/components/math-graph";
import {
  MathConclusionStep,
  MathDerivation,
  MathExtremesProof,
  MathVariablesAndObjective,
} from "@/components/math-resolution";
import { COMMERCIAL_PROFILES, FUEL_BLEND, FUEL_ENERGY_KWH_L, MARKET_PRICES } from "@/lib/scientific-market-data";
import type { EnergySource } from "@/lib/scientific-market-data";
import { INITIAL_STUDY_INPUT } from "@/lib/math-study";
import type { StudyInput } from "@/lib/math-study";
import { VEHICLES, getVehicleById } from "@/lib/vehicle-catalog";

type Field = "distance" | "reference" | "min" | "max" | "price";
type EditedHintKey = Field | "profile" | "source" | null;
type EnlargeMode = "none" | "graph" | "resolution";
type Draft = Record<Field, string> & { profileId: string; source: EnergySource };

const toDraft = (input: StudyInput): Draft => ({
  profileId: input.profileId,
  source: input.source,
  distance: String(input.distanceKm),
  reference: String(input.referenceKmh),
  min: String(input.minKmh),
  max: String(input.maxKmh),
  price: String(input.price),
});
const asNumber = (value: string) => (value.trim() === "" ? NaN : Number(value.replace(",", ".")));
const parseDraft = (draft: Draft): StudyInput => ({
  profileId: draft.profileId,
  source: draft.source,
  distanceKm: asNumber(draft.distance),
  referenceKmh: asNumber(draft.reference),
  minKmh: asNumber(draft.min),
  maxKmh: asNumber(draft.max),
  price: asNumber(draft.price),
});
function validateFields(input: StudyInput): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (!Number.isFinite(input.distanceKm) || input.distanceKm < 0)
    errors.distance = "Informe uma distância finita e não negativa.";
  if (!Number.isFinite(input.minKmh) || input.minKmh <= 0) errors.min = "Informe uma velocidade mínima positiva.";
  if (!Number.isFinite(input.maxKmh) || input.maxKmh <= 0) errors.max = "Informe uma velocidade máxima positiva.";
  if (!Number.isFinite(input.referenceKmh) || input.referenceKmh <= 0)
    errors.reference = "Informe uma velocidade de referência positiva.";
  if (!errors.min && !errors.max && input.minKmh > input.maxKmh)
    errors.max = "A velocidade mínima não pode superar a máxima.";
  if (
    !errors.reference &&
    !errors.min &&
    !errors.max &&
    (input.referenceKmh < input.minKmh || input.referenceKmh > input.maxKmh)
  )
    errors.reference = "A velocidade de referência deve estar dentro do intervalo analisado.";
  if (!Number.isFinite(input.price) || input.price < 0) errors.price = "Informe um preço finito e não negativo.";
  return errors;
}
const pct = (value: number | null) => (value === null ? "Indisponível" : `${formatValue(value, 2)}%`);

function sameStudyInput(a: StudyInput, b: StudyInput): boolean {
  return (
    a.profileId === b.profileId &&
    a.source === b.source &&
    Math.abs(a.distanceKm - b.distanceKm) <= 1e-9 &&
    Math.abs(a.referenceKmh - b.referenceKmh) <= 1e-9 &&
    Math.abs(a.minKmh - b.minKmh) <= 1e-9 &&
    Math.abs(a.maxKmh - b.maxKmh) <= 1e-9 &&
    Math.abs(a.price - b.price) <= 1e-9
  );
}

export function MathematicsLab() {
  const shared = useSharedScenario();
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => toDraft(shared.mathStudy.input));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [validationNotice, setValidationNotice] = useState<string | null>(null);
  const [compatibilityNotice, setCompatibilityNotice] = useState<string | null>(null);
  const [lastEdited, setLastEdited] = useState<EditedHintKey>(null);
  const [enlargeMode, setEnlargeMode] = useState<EnlargeMode>("none");
  const [curve, setCurve] = useState<Curve>("total");

  useEffect(() => {
    setDraft(toDraft(shared.mathStudy.input));
    setFieldErrors({});
    setValidationNotice(null);
  }, [shared.mathStudy.input]);

  useEffect(() => {
    if (enlargeMode === "none") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEnlargeMode("none");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enlargeMode]);

  const result = shared.mathStudy.result;
  const confirmed = shared.mathStudy.input;
  const editingProfile = COMMERCIAL_PROFILES.find((item) => item.id === draft.profileId) ?? COMMERCIAL_PROFILES[0];
  const confirmedProfile = COMMERCIAL_PROFILES.find((item) => item.id === confirmed.profileId) ?? COMMERCIAL_PROFILES[0];
  const activeGroup = curveGroups.find((group) => group.options.some((option) => option.id === curve)) ?? curveGroups[0];
  const curveLabel = activeGroup.options.find((option) => option.id === curve)?.label ?? "Consumo total Q(v)";
  const pointInterval = result.interval.minKmh === result.interval.maxKmh;
  const constantQ = result.distanceKm === 0 || (result.coefficients.b === 0 && result.coefficients.c === 0);
  const solution = constantQ && !pointInterval ? "Toda a faixa admissível" : `${formatValue(result.minimum.speedKmh, 2)} km/h`;
  const atBoundary = result.minimum.speedKmh === result.interval.minKmh || result.minimum.speedKmh === result.interval.maxKmh;

  function apply(candidate: Draft, editedKey: EditedHintKey = null) {
    setDraft(candidate);
    setLastEdited(editedKey);
    const parsed = parseDraft(candidate);
    const errors = validateFields(parsed);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setValidationNotice(
        "O resultado exibido pertence ao último cenário confirmado. Corrija os campos indicados para atualizar o estudo.",
      );
      return;
    }
    try {
      shared.updateMathStudy(parsed);
      setValidationNotice(null);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Não foi possível validar o cenário.";
      if (/preço|custo/i.test(message) || (/resultados energéticos/i.test(message) && parsed.price !== confirmed.price))
        setFieldErrors({ price: "Este preço produz resultado fora da faixa numérica calculável." });
      else if (/distância/i.test(message))
        setFieldErrors({ distance: "Esta distância produz resultado fora da faixa numérica calculável." });
      setValidationNotice(
        cause instanceof RangeError
          ? `Resultado fora da faixa numérica calculável: ${message}. O cenário confirmado foi mantido.`
          : message,
      );
    }
  }

  const segmentOrigin = shared.importedSegmentContext;
  const confirmedPlan = shared.confirmedTripPlan;
  const hasActiveTrip = Boolean(segmentOrigin || confirmedPlan || shared.tripPlanner.resolvedRoute);
  const isSegmentVariation = useMemo(() => {
    if (!segmentOrigin) return false;
    return !sameStudyInput(confirmed, segmentOrigin.importedInput);
  }, [confirmed, segmentOrigin]);

  const contextualEditNote = useMemo(() => {
    if (validationNotice) return null;
    if (lastEdited === "price") {
      return result.price === 0
        ? "Preço igual a zero anula a curva de custo K(v), mas não altera q(v), Q(v) nem a velocidade de mínimo consumo."
        : "Alterar o preço p ajusta apenas a curva de custo K(v) = p·Q(v); consumo Q(v) e velocidade ótima v* permanecem inalterados.";
    }
    if (lastEdited === "distance") {
      return result.distanceKm === 0
        ? "Com distância d = 0, Q(v) = 0 em toda a faixa; q(v) continua dependente de v."
        : "Alterar a distância d escala proporcionalmente Q(v) = d·q(v) e T(v), sem deslocar o ponto crítico v_c = ∛(c/(2b)).";
    }
    if (lastEdited === "reference") {
      return "Alterar a velocidade de referência muda o consumo original e a economia, sem modificar a curva Q(v) nem o ponto de mínimo de consumo.";
    }
    if (lastEdited === "min" || lastEdited === "max") {
      return result.critical.admissibleSpeedKmh === null && result.critical.mathematicalSpeedKmh !== null
        ? `O ponto crítico matemático (${formatValue(result.critical.mathematicalSpeedKmh, 2)} km/h) ficou fora do intervalo; a restrição desloca o mínimo absoluto para um dos limites do intervalo.`
        : "A alteração da faixa admissível mantém o ponto crítico interior quando ele permanece dentro de [v_min, v_max].";
    }
    return null;
  }, [lastEdited, result, validationNotice]);

  return (
    <div className={`math-lab ${enlargeMode !== "none" ? `math-lab--enlarged-${enlargeMode}` : ""}`}>
      <header className="math-lab__header">
        <div className="math-lab__header-copy">
          <p className="math-lab__eyebrow">SMARTTRIP / MATEMÁTICA</p>
          <h1>Laboratório matemático</h1>
          <p>
            Lousa interativa para resolver e comprovar, com Cálculo de Uma Variável, a velocidade de menor consumo energético.
          </p>
        </div>
        <div className="math-lab__classroom-actions" role="group" aria-label="Modo de demonstração em sala de aula">
          <AxisButton
            variant={enlargeMode === "graph" ? "primary" : "secondary"}
            size="small"
            onClick={() => setEnlargeMode((m) => (m === "graph" ? "none" : "graph"))}
          >
            {enlargeMode === "graph" ? "Reduzir gráfico" : "Ampliar gráfico"}
          </AxisButton>
          <AxisButton
            variant={enlargeMode === "resolution" ? "primary" : "secondary"}
            size="small"
            onClick={() => setEnlargeMode((m) => (m === "resolution" ? "none" : "resolution"))}
          >
            {enlargeMode === "resolution" ? "Reduzir resolução" : "Ampliar resolução"}
          </AxisButton>
          {hasActiveTrip && (
            <AxisButton
              variant="ghost"
              size="small"
              onClick={() => {
                shared.setSimulationMode("planner");
                router.push("/simulation");
              }}
            >
              Voltar à viagem
            </AxisButton>
          )}
        </div>
      </header>

      {(segmentOrigin || confirmedPlan) && (
        <section className="math-lab__route-origin" aria-label="Origem na rota e composição da viagem">
          {segmentOrigin && (
            <div className="math-lab__route-origin-card">
              <div className="math-lab__route-origin-head">
                <span className="math-lab__eyebrow">
                  {isSegmentVariation ? "VARIAÇÃO DO TRECHO ORIGINAL" : "ORIGEM DO TRECHO NA ROTA"}
                </span>
                {isSegmentVariation && (
                  <AxisBadge tone="warning" showDot={false}>
                    Parâmetros modificados
                  </AxisBadge>
                )}
              </div>
              <strong>
                Trecho {segmentOrigin.segmentIndex + 1} de {segmentOrigin.segmentCount} · {segmentOrigin.roadName} (
                {segmentOrigin.waytypeLabel})
              </strong>
              <p>
                {segmentOrigin.routeLabel}: {segmentOrigin.originLabel} → {segmentOrigin.destinationLabel} ·{" "}
                {segmentOrigin.trafficConditionLabel}.
              </p>
              <p>
                {isSegmentVariation
                  ? "Os parâmetros do estudo foram alterados em relação ao trecho importado. Estes cálculos representam uma variação exploratória e não alteram os resultados confirmados da viagem completa."
                  : "Este estudo modela somente este trecho isolado sob hipótese de velocidade uniforme. Uma viagem composta por múltiplos trechos não equivale a uma única função uniforme sem declarar essa hipótese simplificadora."}
              </p>
              <div className="math-lab__route-origin-actions">
                <AxisButton
                  variant="secondary"
                  size="small"
                  onClick={() => {
                    shared.setSimulationMode("planner");
                    router.push("/simulation");
                  }}
                >
                  Voltar à viagem
                </AxisButton>
                {isSegmentVariation && (
                  <AxisButton
                    variant="ghost"
                    size="small"
                    onClick={() => {
                      apply(toDraft(segmentOrigin.importedInput), null);
                    }}
                  >
                    Restaurar trecho original
                  </AxisButton>
                )}
              </div>
            </div>
          )}

          {(segmentOrigin?.tripSummary || confirmedPlan) && (
            <div className="math-lab__route-origin-card">
              <span className="math-lab__eyebrow">COMPOSIÇÃO ENERGÉTICA DA VIAGEM COMPLETA</span>
              <strong>Q_viagem = Σ dᵢ · q(vᵢ) + Σ c · t_parado</strong>
              {segmentOrigin?.tripSummary ? (
                <p>
                  Viagem completa ({formatValue(segmentOrigin.tripSummary.totalDistanceKm)} km,{" "}
                  {segmentOrigin.tripSummary.stopCount} parada(s)): consumo original{" "}
                  {formatValue(segmentOrigin.tripSummary.comparisonTotalQuantity, 3)}{" "}
                  {segmentOrigin.tripSummary.unit} → otimizado por trechos{" "}
                  {formatValue(segmentOrigin.tripSummary.optimumTotalQuantity, 3)}{" "}
                  {segmentOrigin.tripSummary.unit}.
                  {segmentOrigin.tripSummary.gridTotalOptimumKwh !== null &&
                    ` Energia na rede: ${formatValue(segmentOrigin.tripSummary.gridTotalComparisonKwh ?? 0, 3)} → ${formatValue(segmentOrigin.tripSummary.gridTotalOptimumKwh, 3)} kWh.`}
                </p>
              ) : confirmedPlan ? (
                <p>
                  Plano da viagem confirmado ({confirmedPlan.origin.label} → {confirmedPlan.destination.label},{" "}
                  {formatValue(confirmedPlan.geometry.orsSummaryDistanceM / 1000)} km,{" "}
                  {confirmedPlan.segments.length} trecho(s), {confirmedPlan.stopEvents.length} parada(s)): consumo{" "}
                  {formatValue(confirmedPlan.comparison.totalQuantity, 3)} →{" "}
                  {formatValue(confirmedPlan.optimum.totalQuantity, 3)} {confirmedPlan.unit}.
                  {confirmedPlan.kind === "electric" &&
                    confirmedPlan.optimum.totalGridKwh !== null &&
                    ` Energia na rede: ${formatValue(confirmedPlan.comparison.totalGridKwh ?? 0, 3)} → ${formatValue(confirmedPlan.optimum.totalGridKwh, 3)} kWh.`}
                </p>
              ) : null}
            </div>
          )}
        </section>
      )}

      <div className="math-lab__workspace">
        <aside className="math-lab__section math-lab__config" aria-labelledby="math-config-title">
          <div className="math-lab__section-heading">
            <span>PARÂMETROS</span>
            <h2 id="math-config-title">Condições do estudo</h2>
          </div>
          <p className="math-lab__fine">
            Alterações válidas recalculam o estudo automaticamente; entradas inválidas preservam o último resultado confirmado.
          </p>
          <div className="math-lab__fields">
            <AxisSelect
              label="Modelo do veículo"
              value={draft.profileId}
              options={VEHICLES.map((item) => ({
                value: item.id,
                label: item.title,
              }))}
              onChange={(event) => {
                const next = getVehicleById(event.target.value);
                if (next) {
                  const compatible = next.scientificProfile.sources.includes(draft.source);
                  const source = compatible ? draft.source : next.scientificProfile.sources[0];
                  setCompatibilityNotice(
                    compatible
                      ? null
                      : `Combustível ou energia em edição alterado para ${MARKET_PRICES[source].label}, compatível com este modelo.`,
                  );
                  apply(
                    {
                      ...draft,
                      profileId: next.id,
                      source,
                      price: compatible ? draft.price : String(MARKET_PRICES[source].value),
                    },
                    "profile",
                  );
                }
              }}
            />
            <AxisSelect
              label="Combustível ou energia"
              value={draft.source}
              options={editingProfile.sources.map((source) => ({
                value: source,
                label: MARKET_PRICES[source].label,
              }))}
              onChange={(event) => {
                const source = event.target.value as EnergySource;
                setCompatibilityNotice(null);
                apply({ ...draft, source, price: String(MARKET_PRICES[source].value) }, "source");
              }}
            />
            {(
              [
                ["distance", "Distância da viagem", "km", "Comprimento do trecho analisado."],
                ["reference", "Velocidade de referência", "km/h", "Referência para calcular economia."],
                ["min", "Velocidade mínima", "km/h", "Limite inferior do intervalo analisado; não é limite físico ou legal."],
                ["max", "Velocidade máxima", "km/h", "Limite superior do intervalo analisado; não é limite físico ou legal."],
              ] as const
            ).map(([field, label, unit, hint]) => (
              <AxisScientificNumberInput
                key={field}
                label={label}
                unit={unit}
                hint={hint}
                error={fieldErrors[field]}
                value={draft[field]}
                min={field === "distance" ? 0 : 0.001}
                step="any"
                onChange={(event) => apply({ ...draft, [field]: event.target.value }, field)}
              />
            ))}
          </div>
          <p className="math-lab__fine" style={{ marginTop: 8 }}>
            Ajuste os limites do intervalo analisado [velocidade mínima, velocidade máxima] para demonstrar mínimos interiores ou restritos a esses limites. Eles não representam limites físicos do veículo nem limites legais da via.
          </p>

          <details className="math-lab__price">
            <summary>Preço e origem dos dados</summary>
            <AxisScientificNumberInput
              label={draft.source === "electricity" ? "Tarifa elétrica" : "Preço do combustível"}
              unit={draft.source === "electricity" ? "R$/kWh" : "R$/L"}
              hint="Preço por unidade; não é custo total."
              error={fieldErrors.price}
              value={draft.price}
              min={0}
              step="any"
              onChange={(event) => apply({ ...draft, price: event.target.value }, "price")}
            />
            <p className="math-lab__fine">
              Preço em edição: {draft.price === String(MARKET_PRICES[draft.source].value) ? "referência cadastrada" : "personalizado"}.{" "}
              {MARKET_PRICES[draft.source].location} · {MARKET_PRICES[draft.source].period}.{" "}
              {MARKET_PRICES[draft.source].excludes ?? "Não é consulta em tempo real."}{" "}
              <a href={MARKET_PRICES[draft.source].citation} target="_blank" rel="noreferrer">
                Fonte
              </a>
              .
            </p>
            <AxisButton
              variant="ghost"
              onClick={() => apply({ ...draft, price: String(MARKET_PRICES[draft.source].value) }, "price")}
            >
              Restaurar preço de referência
            </AxisButton>
          </details>

          {validationNotice && (
            <p className="math-lab__error" role="status">
              {validationNotice}
            </p>
          )}
          {compatibilityNotice && (
            <p className="math-lab__notice" role="status">
              {compatibilityNotice}
            </p>
          )}
          {contextualEditNote && (
            <p className="math-lab__context-note" role="status">
              {contextualEditNote}
            </p>
          )}

          <div className="math-lab__transfer">
            <AxisButton
              variant="secondary"
              onClick={() => {
                shared.restoreInitialMathStudy();
                setCompatibilityNotice(null);
                setLastEdited(null);
              }}
            >
              Restaurar valores iniciais
            </AxisButton>
          </div>
        </aside>

        <div className="math-lab__blackboard">
          <section className="math-lab__section math-lab__statement" aria-labelledby="math-statement-title">
            <div className="math-lab__section-heading">
              <span>01 / ENUNCIADO DO PROBLEMA</span>
              <h2 id="math-statement-title">Problema de otimização</h2>
            </div>
            <p className="math-lab__statement-text">
              Para <strong>{confirmedProfile.name}</strong>, utilizando{" "}
              <strong>{MARKET_PRICES[confirmed.source].label.toLowerCase()}</strong>, qual velocidade constante{" "}
              <var>v</var> dentro do intervalo [{formatValue(confirmed.minKmh, 2)}, {formatValue(confirmed.maxKmh, 2)}] km/h
              minimiza o consumo total em <strong>{formatValue(confirmed.distanceKm)} km</strong>, e qual a economia obtida frente à referência de{" "}
              <strong>{formatValue(confirmed.referenceKmh, 2)} km/h</strong>?
            </p>
            <div className="math-lab__solution-main">
              <div>
                <span>VELOCIDADE DE MÍNIMO CONSUMO</span>
                <strong>{solution}</strong>
                <p>
                  {constantQ
                    ? pointInterval
                      ? "Única velocidade admissível; Q é constante no domínio, sem ótimo isolado."
                      : "Q é constante na faixa; não há mínimo isolado."
                    : pointInterval
                      ? "Única velocidade admissível; mínimo e máximo restritos ao conjunto."
                      : atBoundary
                        ? `Mínimo absoluto na velocidade ${result.minimum.speedKmh === result.interval.minKmh ? "mínima" : "máxima"} do intervalo analisado.`
                        : "Ponto crítico interior e mínimo absoluto."}
                </p>
              </div>
              <div>
                <span>CONSUMO MÍNIMO</span>
                <strong>
                  {formatValue(result.minimum.totalQuantity, 4)} {result.unit}
                </strong>
                <p>Consumo total Q(v*) na faixa admissível</p>
              </div>
              <div>
                <span>ECONOMIA FRENTE À VELOCIDADE DE REFERÊNCIA</span>
                <strong>
                  {formatValue(result.savings.absolute, 4)} {result.unit}
                </strong>
                <p>{pct(result.savings.percent)} do consumo original</p>
              </div>
            </div>
          </section>

          <section className="math-lab__section math-lab__graph-section" aria-labelledby="math-graph-title">
            <div className="math-lab__section-heading math-lab__section-heading--with-action">
              <div>
                <span>02 / GRÁFICO INTERATIVO</span>
                <h2 id="math-graph-title">Interpretação gráfica</h2>
              </div>
              <AxisButton
                variant="secondary"
                size="small"
                onClick={() => setEnlargeMode((m) => (m === "graph" ? "none" : "graph"))}
              >
                {enlargeMode === "graph" ? "Fechar ampliação (Esc)" : "Ampliar gráfico"}
              </AxisButton>
            </div>
            <div className="math-lab__chart-panel">
              <div className="math-lab__chart-top">
                <div>
                  <strong>{curveLabel}</strong>
                  <p>
                    Eixo vertical: {curveUnit(result, curve)} · faixa: {formatValue(result.interval.minKmh, 2)}–
                    {formatValue(result.interval.maxKmh, 2)} km/h
                  </p>
                </div>
              </div>
              <div className="math-lab__curve-groups" role="group" aria-label="Grupos de funções">
                {curveGroups.map((group) => (
                  <button
                    key={group.label}
                    type="button"
                    aria-pressed={activeGroup.label === group.label}
                    onClick={() => setCurve(group.options[0].id)}
                  >
                    {group.label}
                  </button>
                ))}
              </div>
              <div className="math-lab__curve-options" role="group" aria-label={`Funções de ${activeGroup.label}`}>
                {activeGroup.options.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={curve === option.id}
                    onClick={() => setCurve(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <MathGraph result={result} curve={curve} enlarged={enlargeMode === "graph"} />
            </div>
            <p className="math-lab__behavior">{interpretation(result, curve)}</p>
          </section>

          <section className="math-lab__section math-lab__variables" aria-labelledby="math-variables-title">
            <div className="math-lab__section-heading">
              <span>03 / VARIÁVEIS, FUNÇÃO OBJETIVO E RESTRIÇÕES</span>
              <h2 id="math-variables-title">Formulação e construção do modelo</h2>
            </div>
            <MathVariablesAndObjective result={result} model={confirmedProfile.name} />
          </section>

          <section className="math-lab__section math-lab__development" aria-labelledby="math-development-title">
            <div className="math-lab__section-heading math-lab__section-heading--with-action">
              <div>
                <span>04 / DESENVOLVIMENTO MATEMÁTICO</span>
                <h2 id="math-development-title">Derivada e ponto crítico</h2>
              </div>
              <AxisButton
                variant="secondary"
                size="small"
                onClick={() => setEnlargeMode((m) => (m === "resolution" ? "none" : "resolution"))}
              >
                {enlargeMode === "resolution" ? "Fechar ampliação (Esc)" : "Ampliar resolução"}
              </AxisButton>
            </div>
            <MathDerivation result={result} />
          </section>

          <section className="math-lab__section math-lab__extremes-section" aria-labelledby="math-extremes-title">
            <div className="math-lab__section-heading">
              <span>05 / COMPROVAÇÃO DOS EXTREMOS</span>
              <h2 id="math-extremes-title">Segunda derivada e candidatos absolutos</h2>
            </div>
            <MathExtremesProof result={result} />
          </section>

          <section className="math-lab__section math-lab__comparison" aria-labelledby="math-answer-title">
            <div className="math-lab__section-heading">
              <span>06 / RESPOSTA AO PROBLEMA</span>
              <h2 id="math-answer-title">Análise e conclusão</h2>
            </div>
            <div className="math-lab__result-grid">
              <div>
                <span>Consumo · original → ótimo</span>
                <strong>
                  {formatValue(result.reference.totalQuantity, 4)} → {formatValue(result.minimum.totalQuantity, 4)}{" "}
                  {result.unit}
                </strong>
              </div>
              <div>
                <span>Custo · original → ótimo</span>
                <strong>
                  R$ {money(result.reference.cost)} → R$ {money(result.minimum.cost)}
                </strong>
                <small>
                  Economia R$ {money(result.savings.financialAbsolute)} · {pct(result.savings.financialPercent)}
                </small>
              </div>
              <div>
                <span>Tempo · original → ótimo</span>
                <strong>
                  {time(result.reference.durationH)} → {time(result.minimum.durationH)}
                </strong>
                <small>
                  {result.minimum.durationH === result.reference.durationH
                    ? "Sem diferença"
                    : `${result.minimum.durationH > result.reference.durationH ? "Aumento" : "Redução"}: ${time(Math.abs(result.minimum.durationH - result.reference.durationH))}`}
                </small>
              </div>
            </div>
            <MathConclusionStep result={result} />
          </section>

          <section className="math-lab__section math-lab__about" aria-labelledby="math-about-title">
            <div className="math-lab__section-heading">
              <span>SOBRE OS CÁLCULOS</span>
              <h2 id="math-about-title">Fundamentação física, hipóteses e limites</h2>
            </div>
            <div className="math-lab__about-grid">
              <article>
                <h3>Origens físicas dos coeficientes</h3>
                <p>
                  Em q(v) = a + bv² + c/v, a parcela <strong>a</strong> representa a resistência ao rolamento (proporcional a C<sub>rr</sub>·m·g),{" "}
                  <strong>bv²</strong> modela a resistência aerodinâmica do ar (½·ρ·C<sub>d</sub>·A·v²) e <strong>c/v</strong> distribui pela distância a carga basal do motor em marcha lenta (L/h) ou potência auxiliar elétrica (kW).
                </p>
              </article>
              <article>
                <h3>Bateria versus rede elétrica</h3>
                <p>
                  Para veículos elétricos, q(v) e Q(v) medem a energia retirada da bateria em kWh. O custo financeiro K(v) = p·Q(v)/η<sub>recarga</sub> incorpora a eficiência de recarga na tomada para refletir a energia efetivamente faturada da rede.
                </p>
              </article>
              <article>
                <h3>Trecho isolado versus viagem completa</h3>
                <p>
                  Uma viagem urbana em Salvador combina múltiplos trechos com classes viárias distintas e eventos de parada (Q<sub>parada</sub> = c·t<sub>parado</sub>). A função uniforme q(v) aplica-se a um trecho homogêneo de cada vez; a viagem completa resulta da soma Q<sub>viagem</sub> = Σ d<sub>i</sub>·q(v<sub>i</sub>) + Σ c·t<sub>parado</sub>.
                </p>
              </article>
              <article>
                <h3>Hipóteses da defesa acadêmica</h3>
                <ul>
                  {result.assumptions.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                  <li>
                    Parâmetros comerciais ({confirmedProfile.name}) e preços cadastrados ({MARKET_PRICES[confirmed.source].location},{" "}
                    {MARKET_PRICES[confirmed.source].period}) são referências didáticas não calibradas em pista; ciclos PBEV servem apenas como contexto.
                  </li>
                  {confirmed.source !== "electricity" && confirmed.source !== "ethanol" && (
                    <li>
                      Mistura {FUEL_BLEND[confirmed.source].label}: {FUEL_BLEND[confirmed.source].renewableVolumeFraction * 100}% renovável em volume (poder energético estimado de{" "}
                      {formatValue(FUEL_ENERGY_KWH_L[confirmed.source].value, 2)} kWh/L).
                    </li>
                  )}
                </ul>
              </article>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
