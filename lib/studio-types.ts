import type {
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Vector3,
  WebGLRenderer,
  Group,
} from "three";
import type { RefObject } from "react";
import type { AssetMetrics } from "./asset";
import type { SimulationState } from "./kinematics";

export type ViewName = "threeQuarter" | "rear" | "side" | "front" | "top";
export const viewLabels: Record<ViewName, string> = {
  threeQuarter: "Frontal ¾",
  rear: "Traseira ¾",
  side: "Lateral",
  front: "Frontal",
  top: "Superior",
};
export type FrameStats = {
  fps: number;
  frameMs: number;
  drawCalls: number;
  renderedTriangles: number;
};
export type AssetState = {
  metrics: AssetMetrics | null;
  scene: Object3D | null;
  status: "loading" | "ready" | "error";
  error: string | null;
  compatible: boolean;
};
export type StudioDebug = {
  scene: Object3D;
  metrics: AssetMetrics;
  renderer: WebGLRenderer;
  camera: PerspectiveCamera | OrthographicCamera;
  controls: { target: Vector3; update: () => void } | null;
  road: Group | null;
  simulation: RefObject<SimulationState>;
};
declare global {
  interface Window {
    __smarttrip?: StudioDebug;
  }
}
