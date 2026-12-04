"use client";
import { useFrame } from "@react-three/fiber";

export function SimulationDriver({ tick }: { tick: (nowMs: number) => void }) {
  useFrame(() => tick(performance.now()), -1);
  return null;
}
