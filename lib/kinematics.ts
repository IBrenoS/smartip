import contract from "../assets/asset-contract.json" with { type: "json" };

export const WHEEL_RADIUS_M = contract.dimensions_m.wheel_radius_m;
const TAU = 2 * Math.PI;

function finiteNonnegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0)
    throw new RangeError(`${name} deve ser finito e não negativo`);
}

export function linearSpeed(speedKmh: number): number {
  finiteNonnegative(speedKmh, "Velocidade");
  return speedKmh / 3.6;
}

export function travelDistance(speedKmh: number, seconds: number): number {
  finiteNonnegative(seconds, "Tempo");
  return linearSpeed(speedKmh) * seconds;
}

export function angularSpeed(
  speedKmh: number,
  radiusM = WHEEL_RADIUS_M,
): number {
  if (!Number.isFinite(radiusM) || radiusM <= 0)
    throw new RangeError("Raio deve ser finito e positivo");
  return linearSpeed(speedKmh) / radiusM;
}

export function angularPosition(
  distanceM: number,
  radiusM = WHEEL_RADIUS_M,
): number {
  finiteNonnegative(distanceM, "Distância");
  if (!Number.isFinite(radiusM) || radiusM <= 0)
    throw new RangeError("Raio deve ser finito e positivo");
  return -distanceM / radiusM;
}

export function revolutions(angleRad: number): number {
  if (!Number.isFinite(angleRad))
    throw new RangeError("Ângulo deve ser finito");
  return Math.abs(angleRad) / TAU;
}

export function rpm(speedKmh: number, radiusM = WHEEL_RADIUS_M): number {
  return (60 * angularSpeed(speedKmh, radiusM)) / TAU;
}

export function wrappedAngle(angleRad: number): number {
  if (!Number.isFinite(angleRad))
    throw new RangeError("Ângulo deve ser finito");
  return angleRad % TAU;
}

export type SimulationConfig = {
  speedKmh: number;
  totalDistanceM: number;
  timeScale: number;
  radiusM: number;
};
export type SimulationStatus = "ready" | "running" | "paused" | "completed";
export type SimulationState = {
  status: SimulationStatus;
  config: SimulationConfig;
  simulatedSeconds: number;
  realSeconds: number;
  lastTimestampMs: number | null;
};

export function validateConfig(config: SimulationConfig): SimulationConfig {
  linearSpeed(config.speedKmh);
  finiteNonnegative(config.totalDistanceM, "Distância total");
  if (!Number.isFinite(config.timeScale) || config.timeScale <= 0)
    throw new RangeError("Escala temporal deve ser finita e positiva");
  angularSpeed(config.speedKmh, config.radiusM);
  const angle = angularPosition(config.totalDistanceM, config.radiusM);
  revolutions(angle);
  if (![angularSpeed(config.speedKmh, config.radiusM), rpm(config.speedKmh, config.radiusM),
    angularSpeed(config.speedKmh, config.radiusM) * config.timeScale,
    rpm(config.speedKmh, config.radiusM) * config.timeScale].every(Number.isFinite))
    throw new RangeError("Grandezas cinemáticas derivadas devem ser finitas");
  if (config.speedKmh > 0 && !Number.isFinite(config.totalDistanceM / linearSpeed(config.speedKmh)))
    throw new RangeError("Duração do percurso deve ser finita");
  return config;
}

export function createSimulation(config: SimulationConfig): SimulationState {
  validateConfig(config);
  return {
    status: "ready",
    config: { ...config },
    simulatedSeconds: 0,
    realSeconds: 0,
    lastTimestampMs: null,
  };
}

export function sample(state: SimulationState) {
  const u = linearSpeed(state.config.speedKmh);
  const distanceM = state.status === "completed"
    ? state.config.totalDistanceM
    : Math.min(state.config.totalDistanceM, u * state.simulatedSeconds);
  const thetaZRad = angularPosition(distanceM, state.config.radiusM);
  return {
    speedMs: u,
    distanceM,
    remainingM: state.status === "completed" ? 0 : Math.max(0, state.config.totalDistanceM - distanceM),
    omegaRadS: angularSpeed(state.config.speedKmh, state.config.radiusM),
    effectiveOmegaRadS: state.status === "running" ? angularSpeed(state.config.speedKmh, state.config.radiusM) * state.config.timeScale : 0,
    thetaZRad,
    revolutions: revolutions(thetaZRad),
    rpm: rpm(state.config.speedKmh, state.config.radiusM),
    effectiveRpm: state.status === "running" ? rpm(state.config.speedKmh, state.config.radiusM) * state.config.timeScale : 0,
    progress:
      state.status === "completed" ? 1 : state.config.totalDistanceM === 0
        ? 0
        : distanceM / state.config.totalDistanceM,
  };
}

export function startSimulation(
  state: SimulationState,
  nowMs: number,
): SimulationState {
  if (state.status !== "ready") throw new Error("Simulação não está pronta");
  if (!Number.isFinite(nowMs)) throw new RangeError("Timestamp inválido");
  if (state.config.totalDistanceM === 0)
    return { ...state, status: "completed" };
  return { ...state, status: "running", lastTimestampMs: nowMs };
}

export function tickSimulation(
  state: SimulationState,
  nowMs: number,
): SimulationState {
  if (state.status !== "running") return state;
  if (
    !Number.isFinite(nowMs) ||
    state.lastTimestampMs === null ||
    nowMs < state.lastTimestampMs
  )
    throw new RangeError("Timestamp não monotônico");
  const deltaReal = (nowMs - state.lastTimestampMs) / 1000;
  const speedMs = linearSpeed(state.config.speedKmh);
  const finishAt =
    speedMs > 0 ? state.config.totalDistanceM / speedMs : Infinity;
  const remainingSim = Math.max(0, finishAt - state.simulatedSeconds);
  const effectiveReal = Math.min(
    deltaReal,
    remainingSim / state.config.timeScale,
  );
  const simulatedSeconds = Math.min(
    finishAt,
    state.simulatedSeconds + effectiveReal * state.config.timeScale,
  );
  const completed = simulatedSeconds >= finishAt;
  return {
    ...state,
    status: completed ? "completed" : "running",
    simulatedSeconds,
    realSeconds: state.realSeconds + effectiveReal,
    lastTimestampMs: completed ? null : nowMs,
  };
}

export function pauseSimulation(
  state: SimulationState,
  nowMs: number,
): SimulationState {
  const advanced = tickSimulation(state, nowMs);
  return advanced.status === "running"
    ? { ...advanced, status: "paused", lastTimestampMs: null }
    : advanced;
}

export function resumeSimulation(
  state: SimulationState,
  nowMs: number,
): SimulationState {
  if (state.status !== "paused") throw new Error("Simulação não está pausada");
  if (!Number.isFinite(nowMs)) throw new RangeError("Timestamp inválido");
  return { ...state, status: "running", lastTimestampMs: nowMs };
}

export function resetSimulation(state: SimulationState): SimulationState {
  return createSimulation(state.config);
}
