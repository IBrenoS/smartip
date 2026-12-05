"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import type { FrameStats } from "@/lib/studio-types";

export function PerformanceMonitor({
  onFrame,
}: {
  onFrame: (stats: FrameStats) => void;
}) {
  const { gl } = useThree();
  const frames = useRef<number[]>([]);
  const last = useRef(0);
  useFrame((_, delta) => {
    frames.current.push(delta * 1000);
    if (frames.current.length > 120) frames.current.shift();
    const now = performance.now();
    if (now - last.current < 1000) return;
    const average =
      frames.current.reduce((sum, value) => sum + value, 0) /
      frames.current.length;
    onFrame({
      fps: average > 0 ? 1000 / average : 0,
      frameMs: average,
      drawCalls: gl.info.render.calls,
      renderedTriangles: gl.info.render.triangles,
    });
    last.current = now;
  });
  return null;
}
