"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AxisButton, AxisSelect, AxisScientificNumberInput } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import { MathGraph, curveGroups, curveUnit, formatValue, interpretation, money, time } from "@/components/math-graph";
import type { Curve } from "@/components/math-graph";
import { MathResolution } from "@/components/math-resolution";
import { COMMERCIAL_PROFILES, MARKET_PRICES } from "@/lib/scientific-market-data";
import type { EnergySource } from "@/lib/scientific-market-data";
import { evaluateStudy, INITIAL_STUDY_INPUT } from "@/lib/math-study";
import type { StudyInput } from "@/lib/math-study";
import { VEHICLES, getVehicleById } from "@/lib/vehicle-catalog";

type Field = "distance" | "reference" | "min" | "max" | "price";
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
  if (!Number.isFinite(input.distanceKm) || input.distanceKm < 0) errors.distance = "Informe uma distância finita e não negativa.";
  if (!Number.isFinite(input.minKmh) || input.minKmh <= 0) errors.min = "Informe uma velocidade mínima positiva.";
  if (!Number.isFinite(input.maxKmh) || input.maxKmh <= 0) errors.max = "Informe uma velocidade máxima positiva.";
  if (!Number.isFinite(input.referenceKmh) || input.referenceKmh <= 0) errors.reference = "Informe uma velocidade de comparação positiva.";
  if (!errors.min && !errors.max && input.minKmh > input.maxKmh) errors.max = "A velocidade mínima não pode superar a máxima.";
  if (!errors.reference && !errors.min && !errors.max && (input.referenceKmh < input.minKmh || input.referenceKmh > input.maxKmh))
    errors.reference = "A velocidade de comparação deve estar dentro da faixa analisada.";
  if (!Number.isFinite(input.price) || input.price < 0) errors.price = "Informe um preço finito e não negativo.";
  return errors;
}
const pct = (value: number | null) => (value === null ? "Indisponível" : `${formatValue(value, 2)}%`);

export function MathematicsLab() {
  const shared = useSharedScenario();
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => toDraft(shared.mathStudy.input));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [validationNotice, setValidationNotice] = useState<string | null>(null);
  const [compatibilityNotice, setCompatibilityNotice] = useState<string | null>(null);
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [transferNotice, setTransferNotice] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [curve, setCurve] = useState<Curve>("total");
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

  function apply(candidate: Draft) {
    setDraft(candidate);
    setPresetNotice(null);
    setTransferNotice(null);
    const parsed = parseDraft(candidate);
    const errors = validateFields(parsed);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setValidationNotice("O resultado exibido pertence ao último cenário confirmado. Corrija os campos indicados para atualizar o estudo.");
      return;
    }
    try {
      shared.updateMathStudy(parsed);
      setValidationNotice(null);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Não foi possível validar o cenário.";
      if (/preço|custo/i.test(message) || (/resultados energéticos/i.test(message) && parsed.price !== confirmed.price))
        setFieldErrors({ price: "Este preço produz resultado fora da faixa numérica calculável." });
      else if (/distância/i.test(message)) setFieldErrors({ distance: "Esta distância produz resultado fora da faixa numérica calculável." });
      setValidationNotice(cause instanceof RangeError ? `Resultado fora da faixa numérica calculável: ${message}. O cenário confirmado foi mantido.` : message);
    }
  }

  function preset(which: "interior" | "lower" | "upper") {
    if (Object.keys(validateFields(parseDraft(draft))).length || validationNotice) {
      setPresetNotice("Corrija ou restaure as entradas em edição antes de aplicar um experimento demonstrativo. Nenhum valor foi descartado.");
      return;
    }
    if (confirmed.distanceKm === 0) {
      setPresetNotice("Com distância zero, Q é constante: não há mínimo isolado no interior ou nas fronteiras. Defina distância positiva.");
      return;
    }
    const critical = result.critical.mathematicalSpeedKmh;
    if (critical === null || !Number.isFinite(critical) || critical <= 0) {
      setPresetNotice("Este modelo não possui ponto crítico positivo para construir a faixa didática.");
      return;
    }
    const minKmh = Number((critical * (which === "lower" ? 1.15 : 0.6)).toPrecision(5));
    const maxKmh = Number((critical * (which === "upper" ? 0.85 : 1.5)).toPrecision(5));
    const referenceKmh = which === "lower" ? maxKmh : which === "upper" ? minKmh : Math.max(minKmh, Math.min(maxKmh, confirmed.referenceKmh));
    const candidate = { ...confirmed, minKmh, maxKmh, referenceKmh };
    try {
      evaluateStudy(candidate);
      apply(toDraft(candidate));
    } catch (cause) {
      setPresetNotice(`A faixa demonstrativa não é calculável: ${cause instanceof Error ? cause.message : "limite numérico"}`);
    }
  }

  function importSimulation() {
    const imported = shared.importSimulationToStudy();
    if (typeof imported === "string") {
      setImportNotice(imported);
      return;
    }
    setDraft(toDraft(imported));
    setFieldErrors({});
    setValidationNotice(null);
    setPresetNotice(null);
    setTransferNotice(null);
    setImportNotice("Configuração compatível da simulação importada para o estudo confirmado.");
  }

  function transfer(target: "comparison" | "optimum") {
    const message = shared.applyStudyToSimulation(target);
    if (message) {
      setTransferNotice(message);
      return;
    }
    setTransferNotice(null);
    router.push("/simulation");
  }

  const segmentOrigin = shared.importedSegmentContext;
  const confirmedPlan = shared.confirmedTripPlan;

  return (
    <div className="math-lab">
      <header className="math-lab__header">
        <p className="math-lab__eyebrow">SMARTTRIP / MATEMÁTICA</p>
        <h1>Laboratório matemático</h1>
        <p>
          Para {confirmedProfile.name}, com {MARKET_PRICES[confirmed.source].label.toLowerCase()}, encontre a velocidade que minimiza o consumo em{" "}
          {formatValue(confirmed.distanceKm)} km, entre {formatValue(confirmed.minKmh, 2)} e {formatValue(confirmed.maxKmh, 2)} km/h. Compare com{" "}
          {formatValue(confirmed.referenceKmh, 2)} km/h.
        </p>
      </header>
      {(segmentOrigin || confirmedPlan) && (
        <section className="math-lab__route-origin" aria-label="Origem na rota e composição da viagem">
          {segmentOrigin && (
            <div className="math-lab__route-origin-card">
              <span className="math-lab__eyebrow">ORIGEM DO TRECHO NA ROTA</span>
              <strong>
                Trecho {segmentOrigin.segmentIndex + 1} de {segmentOrigin.segmentCount} · {segmentOrigin.roadName} (
                {segmentOrigin.waytypeLabel})
              </strong>
              <p>
                {segmentOrigin.routeLabel}: {segmentOrigin.originLabel} → {segmentOrigin.destinationLabel} ·{" "}
                {segmentOrigin.trafficConditionLabel}.
              </p>
              <p>
                A resolução A–G abaixo modela <strong>somente este trecho isolado</strong> sob hipótese de velocidade
                uniforme. Uma viagem com múltiplos trechos e velocidades não equivale a uma única função uniforme sem
                hipótese simplificadora; a otimização contínua de velocidade (v* por derivadas neste trecho) é distinta
                da seleção discreta entre rotas alternativas.
              </p>
            </div>
          )}
          {(segmentOrigin?.tripSummary || confirmedPlan) && (
            <div className="math-lab__route-origin-card">
              <span className="math-lab__eyebrow">COMPOSIÇÃO MATEMÁTICA DA VIAGEM</span>
              <strong>Q_viagem = Σ dᵢ · q(vᵢ) + Σ c · t_parado</strong>
              {segmentOrigin?.tripSummary ? (
                <p>
                  Rota completa ({formatValue(segmentOrigin.tripSummary.totalDistanceKm)} km,{" "}
                  {segmentOrigin.tripSummary.stopCount} parada(s)): consumo comparado{" "}
                  {formatValue(segmentOrigin.tripSummary.comparisonTotalQuantity, 3)}{" "}
                  {segmentOrigin.tripSummary.unit} → otimizado por trechos{" "}
                  {formatValue(segmentOrigin.tripSummary.optimumTotalQuantity, 3)} {segmentOrigin.tripSummary.unit}.
                </p>
              ) : confirmedPlan ? (
                <p>
                  Plano confirmado ({confirmedPlan.origin.label} → {confirmedPlan.destination.label},{" "}
                  {formatValue(confirmedPlan.geometry.orsSummaryDistanceM / 1000)} km,{" "}
                  {confirmedPlan.segments.length} trecho(s), {confirmedPlan.stopEvents.length} parada(s)): consumo{" "}
                  {formatValue(confirmedPlan.comparison.totalQuantity, 3)} →{" "}
                  {formatValue(confirmedPlan.optimum.totalQuantity, 3)} {result.unit}.
                </p>
              ) : null}
            </div>
          )}
        </section>
      )}
      <div className="math-lab__workspace">
        <section className="math-lab__section math-lab__solution" aria-labelledby="math-solution-title">
          <div className="math-lab__section-heading"><span>02 / SOLUÇÃO</span><h2 id="math-solution-title">Menor consumo possível</h2></div>
          <div className="math-lab__solution-main">
            <div>
              <span>VELOCIDADE ÓTIMA ENERGÉTICA</span>
              <strong>{solution}</strong>
              <p>
                {constantQ
                  ? pointInterval
                    ? "Única velocidade admissível; Q é constante no domínio, sem ótimo isolado."
                    : "Q é constante na faixa; não há mínimo isolado."
                  : pointInterval
                    ? "Única velocidade admissível; mínimo e máximo restritos ao conjunto."
                    : atBoundary
                      ? `Solução na fronteira ${result.minimum.speedKmh === result.interval.minKmh ? "inferior" : "superior"} da faixa.`
                      : "Ponto crítico interior e mínimo absoluto."}
              </p>
            </div>
            <div>
              <span>CONSUMO MÍNIMO</span>
              <strong>{formatValue(result.minimum.totalQuantity, 4)} {result.unit}</strong>
              <p>Consumo total Q na faixa admissível</p>
            </div>
            <div>
              <span>ECONOMIA FRENTE À COMPARAÇÃO</span>
              <strong>{formatValue(result.savings.absolute, 4)} {result.unit}</strong>
              <p>{pct(result.savings.percent)} do consumo original</p>
            </div>
          </div>
        </section>
        <section className="math-lab__section math-lab__config" aria-labelledby="math-config-title">
          <div className="math-lab__section-heading"><span>01 / EXPERIMENTO</span><h2 id="math-config-title">Condições do estudo</h2></div>
          <p className="math-lab__fine">
            Entradas em edição. Os resultados mostram sempre o último cenário confirmado. Distância altera consumo total e tempo; preço altera custo; comparação altera economia; a faixa pode restringir o ótimo; veículo e fonte alteram coeficientes.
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
                    compatible ? null : `Fonte em edição alterada para ${MARKET_PRICES[source].label}, compatível com este modelo.`,
                  );
                  apply({ ...draft, profileId: next.id, source, price: compatible ? draft.price : String(MARKET_PRICES[source].value) });
                }
              }}
            />
            <AxisSelect
              label="Combustível ou energia"
              value={draft.source}
              options={editingProfile.sources.map((source) => ({ value: source, label: MARKET_PRICES[source].label }))}
              onChange={(event) => {
                const source = event.target.value as EnergySource;
                setCompatibilityNotice(null);
                apply({ ...draft, source, price: String(MARKET_PRICES[source].value) });
              }}
            />
            {(
              [
                ["distance", "Distância da viagem", "km", "Percurso total; zero é um caso didático."],
                ["reference", "Velocidade de comparação", "km/h", "Cenário original para calcular a economia."],
                ["min", "Velocidade mínima", "km/h", "Início da faixa analisada."],
                ["max", "Velocidade máxima", "km/h", "Fim da faixa analisada."],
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
                onChange={(event) => apply({ ...draft, [field]: event.target.value })}
              />
            ))}
          </div>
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
              onChange={(event) => apply({ ...draft, price: event.target.value })}
            />
            <p className="math-lab__fine">
              Preço em edição: {draft.price === String(MARKET_PRICES[draft.source].value) ? "referência cadastrada" : "personalizado"}.{" "}
              {MARKET_PRICES[draft.source].location} · {MARKET_PRICES[draft.source].period}. {MARKET_PRICES[draft.source].excludes ?? "Não é consulta em tempo real."}{" "}
              <a href={MARKET_PRICES[draft.source].citation} target="_blank" rel="noreferrer">Fonte</a>.
            </p>
            <AxisButton variant="ghost" onClick={() => apply({ ...draft, price: String(MARKET_PRICES[draft.source].value) })}>
              Restaurar preço de referência
            </AxisButton>
          </details>
          {validationNotice && <p className="math-lab__error" role="status">{validationNotice}</p>}
          {compatibilityNotice && <p className="math-lab__notice" role="status">{compatibilityNotice}</p>}
          <div className="math-lab__presets">
            <strong>Experimentos demonstrativos</strong>
            <div>
              <AxisButton variant="secondary" onClick={() => preset("interior")}>Mínimo no interior</AxisButton>
              <AxisButton variant="ghost" onClick={() => preset("lower")}>Mínimo na fronteira inferior</AxisButton>
              <AxisButton variant="ghost" onClick={() => preset("upper")}>Mínimo na fronteira superior</AxisButton>
              <AxisButton
                variant="ghost"
                onClick={() => {
                  apply(toDraft(INITIAL_STUDY_INPUT));
                  setCompatibilityNotice(null);
                }}
              >
                Restaurar cenário inicial
              </AxisButton>
            </div>
            <small>As faixas preservam veículo, fonte, distância e preço confirmados.</small>
            {presetNotice && <p className="math-lab__notice" role="status">{presetNotice}</p>}
          </div>
          <div className="math-lab__transfer">
            <strong>Entre ambientes</strong>
            <AxisButton variant="secondary" onClick={importSimulation}>Importar configuração da simulação</AxisButton>
            {importNotice && <p className="math-lab__notice" role="status">{importNotice}</p>}
            {shared.catalogNotice && <p className="math-lab__notice" role="status">{shared.catalogNotice}</p>}
            <p className="math-lab__fine">
              {`${confirmedProfile.name} possui um GLB correspondente no catálogo; para Dolphin e Hilux a geometria é aproximada. A transferência ativa o asset e o raio de roda correspondentes após validação (ativo atual: ${shared.vehicle.title}).`}
            </p>
          </div>
        </section>
        <section className="math-lab__section math-lab__graph-section" aria-labelledby="math-graph-title">
          <div className="math-lab__section-heading"><span>03 / COMPORTAMENTO</span><h2 id="math-graph-title">Leia as funções</h2></div>
          <div className="math-lab__chart-panel">
            <div className="math-lab__chart-top">
              <div>
                <strong>{curveLabel}</strong>
                <p>Eixo vertical: {curveUnit(result, curve)} · faixa: {formatValue(result.interval.minKmh, 2)}–{formatValue(result.interval.maxKmh, 2)} km/h</p>
              </div>
            </div>
            <div className="math-lab__curve-groups" role="group" aria-label="Grupos de funções">
              {curveGroups.map((group) => (
                <button key={group.label} type="button" aria-pressed={activeGroup.label === group.label} onClick={() => setCurve(group.options[0].id)}>
                  {group.label}
                </button>
              ))}
            </div>
            <div className="math-lab__curve-options" role="group" aria-label={`Funções de ${activeGroup.label}`}>
              {activeGroup.options.map((option) => (
                <button key={option.id} type="button" aria-pressed={curve === option.id} onClick={() => setCurve(option.id)}>
                  {option.label}
                </button>
              ))}
            </div>
            <MathGraph result={result} curve={curve} />
          </div>
          <p className="math-lab__behavior">{interpretation(result, curve)}</p>
        </section>
        <section className="math-lab__section math-lab__comparison" aria-labelledby="math-comparison-title">
          <div className="math-lab__section-heading"><span>04 / COMPARAÇÃO</span><h2 id="math-comparison-title">Cenário original e otimizado</h2></div>
          <div className="math-lab__result-grid">
            <div>
              <span>Consumo · comparação → ótimo</span>
              <strong>{formatValue(result.reference.totalQuantity, 4)} → {formatValue(result.minimum.totalQuantity, 4)} {result.unit}</strong>
            </div>
            <div>
              <span>Custo · comparação → ótimo</span>
              <strong>R$ {money(result.reference.cost)} → R$ {money(result.minimum.cost)}</strong>
              <small>Economia R$ {money(result.savings.financialAbsolute)} · {pct(result.savings.financialPercent)}</small>
            </div>
            <div>
              <span>Tempo · comparação → ótimo</span>
              <strong>{time(result.reference.durationH)} → {time(result.minimum.durationH)}</strong>
              <small>
                {result.minimum.durationH === result.reference.durationH
                  ? "Sem diferença"
                  : `${result.minimum.durationH > result.reference.durationH ? "Aumento" : "Redução"}: ${time(Math.abs(result.minimum.durationH - result.reference.durationH))}`}
              </small>
            </div>
          </div>
          <p className="math-lab__conclusion">
            {constantQ
              ? `Para ${confirmedProfile.name}, todas as velocidades admissíveis produzem ${formatValue(result.minimum.totalQuantity, 4)} ${result.unit} de consumo total; não há ótimo isolado de Q.`
              : `Para ${confirmedProfile.name}, percorrer ${formatValue(result.distanceKm)} km a ${solution} reduz o consumo estimado em ${formatValue(result.savings.absolute, 4)} ${result.unit} frente à comparação em ${formatValue(result.reference.speedKmh, 2)} km/h.`}{" "}
            {result.minimum.durationH === result.reference.durationH
              ? "O tempo permanece igual."
              : `O tempo ${result.minimum.durationH > result.reference.durationH ? "aumenta" : "diminui"} em ${time(Math.abs(result.minimum.durationH - result.reference.durationH))}.`}
          </p>
          <p className="math-lab__fine">
            Preço confirmado {result.price === MARKET_PRICES[confirmed.source].value ? "de referência" : "personalizado"}: R$ {money(result.price)} {result.priceUnit}. Fonte da referência cadastrada: {MARKET_PRICES[confirmed.source].location} · {MARKET_PRICES[confirmed.source].period}; não é preço em tempo real.{" "}
            {result.chargeEfficiency === null ? "" : "No elétrico, o custo inclui a eficiência de recarga; o consumo Q é da bateria."}
          </p>
          <div className="math-lab__transfer-actions">
            <AxisButton variant="secondary" onClick={() => transfer("comparison")}>Aplicar comparação à simulação</AxisButton>
            <AxisButton variant="ghost" onClick={() => transfer("optimum")}>Aplicar condição ótima à simulação</AxisButton>
          </div>
          {transferNotice && <p className="math-lab__notice" role="status">{transferNotice}</p>}
        </section>
      </div>
      <section className="math-lab__section math-lab__resolution" aria-labelledby="math-resolution-title">
        <div className="math-lab__section-heading"><span>05 / RESOLUÇÃO</span><h2 id="math-resolution-title">Da função ao extremo absoluto</h2></div>
        <MathResolution result={result} model={confirmedProfile.name} />
        <details className="math-lab__details">
          <summary>Hipóteses e fundamentação física completas</summary>
          <ul>{result.assumptions.map((item) => <li key={item}>{item}</li>)}</ul>
        </details>
      </section>
    </div>
  );
}
