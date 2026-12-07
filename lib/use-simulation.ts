"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  createSimulation,
  pauseSimulation,
  resetSimulation,
  resumeSimulation,
  startSimulation,
  tickSimulation,
} from "./kinematics";
import type { SimulationConfig, SimulationState } from "./kinematics";
import { DEFAULT_VEHICLE } from "./vehicle-catalog";

export const initialConfig: SimulationConfig = {
  ...DEFAULT_VEHICLE.defaultSimulationConfig,
};

export function useSimulation() {
  const simulation = useRef<SimulationState>(createSimulation(initialConfig));
  const [display, setDisplay] = useState<SimulationState>(simulation.current);
  const publish = useCallback(() => setDisplay(simulation.current), []);
  useEffect(() => {
    if (display.status !== "running") return;
    const interval = window.setInterval(publish, 100);
    return () => window.clearInterval(interval);
  }, [publish, display.status]);
  const configure = useCallback(
    (config: SimulationConfig) => {
      if (simulation.current.status !== "ready") return;
      simulation.current = createSimulation(config);
      publish();
    },
    [publish],
  );
  const replaceConfig = useCallback(
    (config: SimulationConfig) => {
      simulation.current = createSimulation(config);
      publish();
    },
    [publish],
  );
  const start = useCallback(() => {
    simulation.current = startSimulation(simulation.current, performance.now());
    publish();
  }, [publish]);
  const pause = useCallback(() => {
    simulation.current = pauseSimulation(simulation.current, performance.now());
    publish();
  }, [publish]);
  const resume = useCallback(() => {
    simulation.current = resumeSimulation(
      simulation.current,
      performance.now(),
    );
    publish();
  }, [publish]);
  const reset = useCallback(() => {
    simulation.current = resetSimulation(simulation.current);
    publish();
  }, [publish]);
  const tick = useCallback((nowMs: number) => {
    simulation.current = tickSimulation(simulation.current, nowMs);
  }, []);
  return { simulation, display, configure, replaceConfig, start, pause, resume, reset, tick };
}
