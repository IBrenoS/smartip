"use client";

import Link from "next/link";
import { AxisBadge, AxisSurface } from "@/components/axis";
import { formatValue, money, time } from "@/components/math-graph";
import { optimalSpeedSummary, percentageSummary } from "@/lib/math-summary";
import { useSharedScenario } from "@/components/scenario-provider";
import { TRAFFIC_PROFILES } from "@/lib/navigation/traffic";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import { getVehicleById } from "@/lib/vehicle-catalog";
import "./overview.css";

export function ComparisonWorkspace() {
  const { confirmedTripPlan, tripPlanner, tripEvaluatedAlternatives, mathStudy } = useSharedScenario();

  const activeAlt =
    tripEvaluatedAlternatives[tripPlanner.selectedRouteIndex] ?? tripEvaluatedAlternatives[0] ?? null;

  const tripReference = confirmedTripPlan
    ? {
        badge: "Viagem confirmada",
        title: `${confirmedTripPlan.origin.label} → ${confirmedTripPlan.destination.label}`,
        vehicle: confirmedTripPlan.vehicle.title,
        source: MARKET_PRICES[confirmedTripPlan.energySource].label,
        traffic: TRAFFIC_PROFILES[confirmedTripPlan.trafficCondition].label,
        distanceKm: confirmedTripPlan.geometry.orsSummaryDistanceM / 1000,
        unit: confirmedTripPlan.unit,
        kind: confirmedTripPlan.kind,
        comparisonQty: confirmedTripPlan.comparison.totalQuantity,
        optimumQty: confirmedTripPlan.optimum.totalQuantity,
        comparisonGrid: confirmedTripPlan.comparison.totalGridKwh,
        optimumGrid: confirmedTripPlan.optimum.totalGridKwh,
        savingsAbs: confirmedTripPlan.savings.absoluteQuantity,
        savingsPct: confirmedTripPlan.savings.percentQuantity,
        comparisonCost: confirmedTripPlan.comparison.totalCost,
        optimumCost: confirmedTripPlan.optimum.totalCost,
        comparisonDurationH: confirmedTripPlan.comparison.totalDurationH,
        optimumDurationH: confirmedTripPlan.optimum.totalDurationH,
      }
    : tripPlanner.resolvedRoute && activeAlt
      ? {
          badge: "Viagem em planejamento",
          title: `${tripPlanner.resolvedRoute.origin.label} → ${tripPlanner.resolvedRoute.destination.label}`,
          vehicle: activeAlt.evaluation.vehicleTitle,
          source: MARKET_PRICES[activeAlt.evaluation.source].label,
          traffic: TRAFFIC_PROFILES[activeAlt.evaluation.trafficCondition].label,
          distanceKm: activeAlt.evaluation.distanceKm,
          unit: activeAlt.evaluation.unit,
          kind: activeAlt.evaluation.kind,
          comparisonQty: activeAlt.evaluation.comparison.totalQuantity,
          optimumQty: activeAlt.evaluation.optimum.totalQuantity,
          comparisonGrid: activeAlt.evaluation.comparison.totalGridKwh,
          optimumGrid: activeAlt.evaluation.optimum.totalGridKwh,
          savingsAbs: activeAlt.evaluation.savings.absoluteQuantity,
          savingsPct: activeAlt.evaluation.savings.percentQuantity,
          comparisonCost: activeAlt.evaluation.comparison.totalCost,
          optimumCost: activeAlt.evaluation.optimum.totalCost,
          comparisonDurationH: activeAlt.evaluation.comparison.totalDurationH,
          optimumDurationH: activeAlt.evaluation.optimum.totalDurationH,
        }
      : null;

  const studyResult = mathStudy.result;
  const studyVehicle = getVehicleById(studyResult.profileId)?.title ?? studyResult.profileId;

  return (
    <div className="overview">
      <header className="overview__heading">
        <div>
          <p className="axis-text-caption overview__eyebrow">SMARTTRIP / COMPARAÇÃO</p>
          <h1 className="axis-text-heading-1">Comparação</h1>
        </div>
        <p className="axis-text-caption overview__subtitle">Benefícios, custos e compensações de tempo da otimização</p>
      </header>

      <AxisSurface as="section" padding="lg" radius="lg" className="overview__scenario">
        <div className="overview__scenario-top">
          <span className="axis-text-caption overview__eyebrow">
            {tripReference ? "VIAGEM ORIGINAL VERSUS SOLUÇÃO OTIMIZADA" : "ESTUDO ATUAL: REFERÊNCIA VERSUS SOLUÇÃO OTIMIZADA"}
          </span>
          <AxisBadge tone={tripReference ? "accent" : "information"} showDot={false}>
            {tripReference ? tripReference.badge : "Comparação entre múltiplos cenários em preparação"}
          </AxisBadge>
        </div>

        {tripReference ? (
          <>
            <h2 className="axis-text-heading-2">{tripReference.title}</h2>
            <p className="axis-text-body-small">
              {tripReference.vehicle} · {tripReference.source} · {tripReference.traffic}. A referência representa as velocidades médias simuladas de cada classe viária na viagem original, confrontadas com a solução otimizada por trecho.
            </p>
            <div className="overview__metrics">
              <div>
                <span className="axis-text-caption">Distância total</span>
                <strong className="axis-text-telemetry-sm">{formatValue(tripReference.distanceKm, 2)} km</strong>
              </div>
              <div>
                <span className="axis-text-caption">Consumo (original → ótimo)</span>
                <strong className="axis-text-telemetry-sm">
                  {formatValue(tripReference.comparisonQty, 3)} → {formatValue(tripReference.optimumQty, 3)} {tripReference.unit}
                </strong>
              </div>
              <div>
                <span className="axis-text-caption">Economia absoluta e %</span>
                <strong className="axis-text-telemetry-sm">
                  {formatValue(tripReference.savingsAbs, 3)} {tripReference.unit} (
                  {percentageSummary(tripReference.savingsPct, formatValue)})
                </strong>
              </div>
              <div>
                <span className="axis-text-caption">Custo financeiro</span>
                <strong className="axis-text-telemetry-sm">
                  R$ {money(tripReference.comparisonCost)} → R$ {money(tripReference.optimumCost)}
                </strong>
              </div>
              <div>
                <span className="axis-text-caption">Duração (original → ótimo)</span>
                <strong className="axis-text-telemetry-sm">
                  {time(tripReference.comparisonDurationH)} → {time(tripReference.optimumDurationH)}
                </strong>
              </div>
              {tripReference.kind === "electric" && tripReference.optimumGrid !== null && (
                <div>
                  <span className="axis-text-caption">Energia faturada na rede</span>
                  <strong className="axis-text-telemetry-sm">
                    {formatValue(tripReference.comparisonGrid ?? 0, 3)} → {formatValue(tripReference.optimumGrid, 3)} kWh
                  </strong>
                </div>
              )}
            </div>
            <p className="axis-text-caption">
              {tripReference.optimumDurationH > tripReference.comparisonDurationH
                ? `A redução de consumo aumenta o tempo total em ${time(tripReference.optimumDurationH - tripReference.comparisonDurationH)}.`
                : tripReference.optimumDurationH < tripReference.comparisonDurationH
                  ? `Neste cenário, o tempo total reduz em ${time(tripReference.comparisonDurationH - tripReference.optimumDurationH)}.`
                  : "A duração total permanece inalterada entre os cenários."}
            </p>
          </>
        ) : (
          <>
            <h2 className="axis-text-heading-2">{studyVehicle} · {MARKET_PRICES[mathStudy.input.source].label}</h2>
            <p className="axis-text-body-small">
              Nenhuma viagem em Salvador foi consultada nesta sessão. Abaixo está a comparação explícita entre a velocidade de referência ({formatValue(studyResult.reference.speedKmh, 1)} km/h) e a solução de mínimo consumo ({optimalSpeedSummary(studyResult, formatValue)}) do estudo atual.
            </p>
            <div className="overview__metrics">
              <div>
                <span className="axis-text-caption">Distância</span>
                <strong className="axis-text-telemetry-sm">{formatValue(studyResult.distanceKm, 2)} km</strong>
              </div>
              <div>
                <span className="axis-text-caption">Consumo (original → ótimo)</span>
                <strong className="axis-text-telemetry-sm">
                  {formatValue(studyResult.reference.totalQuantity, 3)} → {formatValue(studyResult.minimum.totalQuantity, 3)}{" "}
                  {studyResult.unit}
                </strong>
              </div>
              <div>
                <span className="axis-text-caption">Custo financeiro</span>
                <strong className="axis-text-telemetry-sm">
                  R$ {money(studyResult.reference.cost)} → R$ {money(studyResult.minimum.cost)}
                </strong>
              </div>
              <div>
                <span className="axis-text-caption">Tempo</span>
                <strong className="axis-text-telemetry-sm">
                  {time(studyResult.reference.durationH)} → {time(studyResult.minimum.durationH)}
                </strong>
              </div>
            </div>
          </>
        )}

        <div className="overview__scenario-links">
          <Link href="/simulation" className="overview__scenario-link axis-text-label">
            Planejar viagem e alternativas em Salvador →
          </Link>
          <Link href="/mathematics" className="overview__scenario-link axis-text-label">
            Analisar derivadas e gráficos →
          </Link>
        </div>
      </AxisSurface>

      <AxisSurface as="section" padding="lg" radius="lg" className="overview__scenario">
        <div className="overview__scenario-top">
          <span className="axis-text-caption overview__eyebrow">ESCOPO CONSOLIDADO DE COMPARAÇÃO</span>
          <AxisBadge tone="neutral" showDot={false}>
            Em preparação
          </AxisBadge>
        </div>
        <h2 className="axis-text-heading-3">Comparação lado a lado entre múltiplos cenários</h2>
        <p className="axis-text-body-small">
          A comparação completa entre viagens distintas está em consolidação e preservará estritamente: viagem original identificada versus viagem otimizada, consumo absoluto e percentual, custo financeiro, distância, tempo total (sem prometer ganho de tempo quando a redução de velocidade eleva a duração), influência das condições de trânsito e confronto entre rotas equivalentes — mantendo litros e kWh em bases separadas.
        </p>
      </AxisSurface>
    </div>
  );
}
