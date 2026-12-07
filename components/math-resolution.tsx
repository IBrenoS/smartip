import { evaluateMathematicalModel } from "@/lib/optimization";
import type { OptimizationPoint, OptimizationResult } from "@/lib/optimization";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import { formatValue, money, time } from "@/components/math-graph";

function Fraction({ top, bottom }: { top: React.ReactNode; bottom: React.ReactNode }) {
  return (
    <span className="math-fraction">
      <span>{top}</span>
      <span>{bottom}</span>
    </span>
  );
}
function Line({ children }: { children: React.ReactNode }) {
  return <div className="math-equation">{children}</div>;
}

export function MathVariablesAndObjective({ result, model }: { result: OptimizationResult; model: string }) {
  const { a, b, c } = result.coefficients;
  const d = result.distanceKm;
  return (
    <div className="math-steps">
      <section id="math-formulation">
        <h3>Variáveis, domínio e restrições</h3>
        <p>
          Para {model}, com {MARKET_PRICES[result.source].label.toLowerCase()}, determine a velocidade constante <var>v</var> que minimiza o consumo total em {formatValue(d)} km, usando {formatValue(result.reference.speedKmh, 2)} km/h como velocidade de referência.
        </p>
        <p>
          <var>v</var>: km/h; <var>d</var> = {formatValue(d)} km; <var>p</var> = R$ {money(result.price)} por {result.unit}. Domínio matemático: <var>v &gt; 0</var>. Restrição admissível: [{formatValue(result.interval.minKmh, 2)}, {formatValue(result.interval.maxKmh, 2)}] km/h.
        </p>
      </section>
      <section id="math-model">
        <h3>Função objetivo e composição do consumo</h3>
        <p>
          <var>a</var> representa a parcela de rolamento; <var>bv²</var>, o crescimento aerodinâmico; <var>c/v</var>, a carga basal distribuída pela distância e ligada ao tempo por quilômetro.
        </p>
        <div className="math-equations">
          <Line>
            q(v) = a + bv² + <Fraction top="c" bottom="v" />
          </Line>
          <Line>
            q(v) ≈ {formatValue(a, 8)} + {formatValue(b, 8)}v² + <Fraction top={formatValue(c, 8)} bottom="v" /> {result.unit}/km
          </Line>
          <Line>Q(v) = d · q(v)</Line>
          <Line>
            Q(v) ≈ {formatValue(d * a, 8)} + {formatValue(d * b, 8)}v² + <Fraction top={formatValue(d * c, 8)} bottom="v" /> {result.unit}
          </Line>
        </div>
        <p>
          Os coeficientes exibidos são arredondados apenas para leitura. O motor mantém a precisão interna; ≈ identifica aproximações.
        </p>
        {d === 0 && (
          <p>
            Q(v) = 0, mas q(v) {b !== 0 || c !== 0 ? "continua variável" : "também é constante para estes coeficientes"}.
          </p>
        )}
      </section>
    </div>
  );
}

export function MathDerivation({ result }: { result: OptimizationResult }) {
  const { b, c } = result.coefficients;
  const d = result.distanceKm;
  const critical = result.critical.mathematicalSpeedKmh;
  const pointInterval = result.interval.minKmh === result.interval.maxKmh;

  return (
    <div className="math-steps">
      <section id="math-derivative">
        <h3>Primeira derivada Q′(v)</h3>
        <div className="math-equations">
          <Line>(a)′ = 0</Line>
          <Line>(bv²)′ = b · 2v = 2bv</Line>
          <Line>
            <Fraction top="c" bottom="v" /> = cv<sup>−1</sup>
          </Line>
          <Line>
            (cv<sup>−1</sup>)′ = −cv<sup>−2</sup> = −<Fraction top="c" bottom="v²" />
          </Line>
          <Line>
            Q′(v) = d · (2bv − <Fraction top="c" bottom="v²" />)
          </Line>
          <Line>
            Q′(v) ≈ {formatValue(d)} · (2 · {formatValue(b, 8)}v − <Fraction top={formatValue(c, 8)} bottom="v²" />)
          </Line>
          <Line>
            Q′({formatValue(result.reference.speedKmh, 2)}) ≈ {formatValue(result.reference.first.total, 8)} {result.unit}/(km/h)
          </Line>
        </div>
        {d === 0 && <p>Q′(v) = 0 em todo o domínio, mesmo que q′(v) varie.</p>}
      </section>
      <section id="math-critical">
        <h3>Ponto crítico</h3>
        {d > 0 && critical !== null ? (
          <>
            <div className="math-equations">
              <Line>Q′(v) = 0</Line>
              <Line>
                d · (2bv − <Fraction top="c" bottom="v²" />) = 0
              </Line>
              <Line>
                2bv − <Fraction top="c" bottom="v²" /> = 0, pois d &gt; 0
              </Line>
              <Line>2bv³ = c</Line>
              <Line>
                v³ = <Fraction top="c" bottom="2b" />
              </Line>
              <Line>
                v<sub>c</sub> = ∛(<Fraction top="c" bottom="2b" />)
              </Line>
              <Line>
                v<sub>c</sub> ≈ ∛(<Fraction top={formatValue(c, 8)} bottom={<>2 · {formatValue(b, 8)}</>} />) ≈ {formatValue(critical, 6)} km/h
              </Line>
            </div>
            <p>
              {result.critical.admissibleSpeedKmh === null
                ? "O ponto crítico minimiza Q no domínio matemático, mas está fora do intervalo admissível. A solução restrita vem de um dos limites do intervalo."
                : "O ponto crítico pertence ao intervalo admissível e é candidato ao mínimo absoluto."}
            </p>
          </>
        ) : d === 0 ? (
          <p>
            Q′(v) = 0 para toda velocidade; Q não tem mínimo isolado.{" "}
            {critical === null ? "Analise q separadamente." : `q ainda possui ponto crítico próprio em ${formatValue(critical, 6)} km/h.`}
          </p>
        ) : (
          <p>{pointInterval ? "O conjunto admissível tem uma única velocidade; não há ponto interior." : result.critical.reason}</p>
        )}
      </section>
    </div>
  );
}

export function MathExtremesProof({ result }: { result: OptimizationResult }) {
  const { b, c } = result.coefficients;
  const d = result.distanceKm;
  const critical = result.critical.mathematicalSpeedKmh;
  let criticalPoint: OptimizationPoint | null = null;
  if (critical !== null) {
    try {
      criticalPoint = evaluateMathematicalModel(result, critical);
    } catch {
      /* O crítico fora da faixa pode não ter avaliação finita; os extremos admissíveis continuam válidos. */
    }
  }
  const pointInterval = result.interval.minKmh === result.interval.maxKmh;
  const candidates = [
    ...new Set([
      result.interval.minKmh,
      result.interval.maxKmh,
      ...(result.critical.admissibleSpeedKmh !== null ? [result.critical.admissibleSpeedKmh] : []),
    ]),
  ];

  return (
    <div className="math-steps">
      <section id="math-second">
        <h3>Segunda derivada e classificação</h3>
        <div className="math-equations">
          <Line>Q″(v) = d · (q′(v))′</Line>
          <Line>
            Q″(v) = d · (2b + 2cv<sup>−3</sup>)
          </Line>
          <Line>
            Q″(v) = d · (2b + <Fraction top="2c" bottom="v³" />)
          </Line>
          {criticalPoint && critical !== null && (
            <>
              <Line>
                Q″({formatValue(critical, 6)}) ≈ {formatValue(d)} · (2 · {formatValue(b, 8)} +{" "}
                <Fraction top={<>2 · {formatValue(c, 8)}</>} bottom={`${formatValue(critical, 6)}³`} />)
              </Line>
              <Line>
                Q″({formatValue(critical, 6)}) ≈ {formatValue(criticalPoint.second.total, 8)} {result.unit}/(km/h)²
              </Line>
            </>
          )}
        </div>
        <p>
          {d === 0
            ? "Q″ = 0 porque Q é constante; q pode ter curvatura positiva."
            : pointInterval
              ? "A única velocidade é mínimo e máximo restritos ao conjunto, sem implicar Q constante no domínio."
              : criticalPoint && criticalPoint.second.total > 0
                ? result.critical.admissibleSpeedKmh === null
                  ? "Q″ positivo classifica o crítico como mínimo no domínio, fora da faixa admissível."
                  : "Q″ positivo classifica o crítico como mínimo local. Os extremos absolutos exigem comparar os limites do intervalo."
                : "Compare os candidatos do intervalo para classificar os extremos."}
        </p>
        {critical !== null && criticalPoint === null && (
          <p>
            A avaliação numérica de Q″ no crítico matemático está fora da faixa calculável; os extremos do intervalo foram avaliados pelo motor.
          </p>
        )}
      </section>
      <section id="math-extremes">
        <h3>Comparação de extremos absolutos</h3>
        <div className="math-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Velocidade</th>
                <th>Tipo de candidato</th>
                <th>Q calculado</th>
                <th>Classificação</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((candidate) => {
                const point =
                  candidate === result.interval.minKmh
                    ? result.endpoints.min
                    : candidate === result.interval.maxKmh
                      ? result.endpoints.max
                      : evaluateMathematicalModel(result, candidate);
                const types = [
                  candidate === result.interval.minKmh && "Velocidade mínima",
                  candidate === result.interval.maxKmh && "Velocidade máxima",
                  candidate === result.critical.admissibleSpeedKmh && "Ponto crítico",
                ]
                  .filter(Boolean)
                  .join(" + ");
                const classes = [
                  (result.minimumSpeeds === "entire-interval" || result.minimumSpeeds.includes(candidate)) &&
                    "Mínimo absoluto",
                  (result.maximumSpeeds === "entire-interval" || result.maximumSpeeds.includes(candidate)) &&
                    "Máximo absoluto",
                ]
                  .filter(Boolean)
                  .join(" e ");
                return (
                  <tr key={candidate}>
                    <td data-label="Velocidade">{formatValue(candidate, 6)} km/h</td>
                    <td data-label="Tipo de candidato">{types}</td>
                    <td data-label="Q calculado">
                      {formatValue(point.totalQuantity, 8)} {result.unit}
                    </td>
                    <td data-label="Classificação">{classes || "Candidato avaliado"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p>
          Extremos de consumo: mínimo {formatValue(result.minimum.totalQuantity, 8)} {result.unit}; máximo{" "}
          {formatValue(result.maximum.totalQuantity, 8)} {result.unit}.{" "}
          {result.maximumSpeeds === "entire-interval"
            ? "Toda velocidade também maximiza Q."
            : result.maximumSpeeds.length > 1
              ? "As velocidades mínima e máxima empatam no máximo de consumo."
              : "O máximo absoluto está identificado na tabela."}
        </p>
      </section>
    </div>
  );
}

export function MathConclusionStep({ result }: { result: OptimizationResult }) {
  const { b, c } = result.coefficients;
  const constantQ = result.distanceKm === 0 || (b === 0 && c === 0);
  return (
    <div className="math-steps">
      <section id="math-result">
        <h3>Conclusão matemática</h3>
        <p>
          {constantQ
            ? "Todas as velocidades admissíveis minimizam Q; não há velocidade ótima isolada."
            : `A velocidade de menor consumo é ${formatValue(result.minimum.speedKmh, 2)} km/h, com ${formatValue(result.minimum.totalQuantity, 4)} ${result.unit}.`}{" "}
          Na velocidade de referência, o consumo é {formatValue(result.reference.totalQuantity, 4)} {result.unit}; economia estimada:{" "}
          {formatValue(result.savings.absolute, 4)} {result.unit}.
        </p>
        <p>
          Custo: R$ {money(result.reference.cost)} → R$ {money(result.minimum.cost)}. Tempo: {time(result.reference.durationH)} →{" "}
          {time(result.minimum.durationH)};{" "}
          {result.minimum.durationH === result.reference.durationH
            ? "sem alteração"
            : `${result.minimum.durationH > result.reference.durationH ? "aumento" : "redução"} de ${time(Math.abs(result.minimum.durationH - result.reference.durationH))}`}
          .{" "}
          {result.price === 0
            ? "Preço zero torna K constante; o percentual financeiro é indisponível."
            : result.chargeEfficiency === null
              ? "Para combustível, K = pQ."
              : `No elétrico, Q é energia consumida pela bateria; a rede fornece Q/ηrecarga, com ηrecarga = ${formatValue(result.chargeEfficiency, 4)}, e K = pQ/ηrecarga.`}
        </p>
      </section>
    </div>
  );
}

export function MathResolution({ result, model }: { result: OptimizationResult; model: string }) {
  return (
    <>
      <MathVariablesAndObjective result={result} model={model} />
      <MathDerivation result={result} />
      <MathExtremesProof result={result} />
      <MathConclusionStep result={result} />
    </>
  );
}
