"use client";
import { OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  Box3,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Vector3,
} from "three";
import type { ViewName } from "@/lib/studio-types";

type StudioCamera = PerspectiveCamera | OrthographicCamera;
type Controls = { target: Vector3; update: () => void };

export function CameraRig({
  view,
  reset,
  model,
  onCamera,
  framingScale = 1,
  tightFit = false,
}: {
  view: ViewName;
  reset: number;
  model: Object3D | null;
  onCamera: (camera: StudioCamera, controls: Controls | null, invalidate: () => void) => void;
  framingScale?: number;
  tightFit?: boolean;
}) {
  const { size, set, invalidate } = useThree();
  const perspective = useMemo(
    () => new PerspectiveCamera(42, 1, 0.01, 150),
    [reset],
  );
  const orthographic = useMemo(
    () => new OrthographicCamera(-3, 3, 3, -3, 0.01, 150),
    [reset],
  );
  const camera =
    view === "threeQuarter" || view === "rear" ? perspective : orthographic;
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const bindControls = useCallback((next: React.ComponentRef<typeof OrbitControls> | null) => {
    controls.current = next;
    if (next) onCamera(camera, next, invalidate);
  }, [camera, invalidate, onCamera]);
  const extent = useMemo(
    () =>
      model
        ? Math.max(
            ...new Box3().setFromObject(model).getSize(new Vector3()).toArray(),
          )
        : 4.3,
    [model],
  );

  useEffect(() => {
    set({ camera });
    if (!model) return;
    const bounds = new Box3().setFromObject(model);
    const center = bounds.getCenter(new Vector3());
    const distance = extent * (camera instanceof PerspectiveCamera ? 1.65 : 2) * framingScale;
    const direction: Record<ViewName, Vector3> = {
      threeQuarter: new Vector3(1.8, 0.85, 1.45),
      rear: new Vector3(-1.8, 0.85, -1.45),
      side: new Vector3(0, 0, 1),
      front: new Vector3(1, 0, 0),
      top: new Vector3(0, 1, 0),
    };
    const facing = direction[view].normalize();
    let fittedDistance = distance;
    if (tightFit) {
      const aspect = size.width / Math.max(1, size.height);
      const up = view === "top" ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
      const right = new Vector3().crossVectors(up, facing).normalize();
      const screenUp = new Vector3().crossVectors(facing, right).normalize();
      const corners = [bounds.min.x, bounds.max.x].flatMap((x) =>
        [bounds.min.y, bounds.max.y].flatMap((y) =>
          [bounds.min.z, bounds.max.z].map((z) => new Vector3(x, y, z).sub(center))));
      // A vista orbital tolera o box vazio nos cantos; vistas técnicas exigem o box inteiro.
      const margin = camera instanceof PerspectiveCamera ? 0.88 : 1.2;
      if (camera instanceof PerspectiveCamera) {
        camera.aspect = aspect;
        const verticalTan = Math.tan(camera.fov * Math.PI / 360);
        const horizontalTan = verticalTan * aspect;
        fittedDistance = Math.max(...corners.map((point) =>
          point.dot(facing) + margin * Math.max(Math.abs(point.dot(right)) / horizontalTan, Math.abs(point.dot(screenUp)) / verticalTan)));
      } else {
        const half = margin * Math.max(...corners.map((point) =>
          Math.max(Math.abs(point.dot(screenUp)), Math.abs(point.dot(right)) / aspect)));
        camera.left = -half * aspect;
        camera.right = half * aspect;
        camera.top = half;
        camera.bottom = -half;
        fittedDistance = extent * 2;
      }
      camera.updateProjectionMatrix();
    }
    camera.position.copy(center).add(facing.multiplyScalar(fittedDistance));
    camera.up.set(view === "top" ? 1 : 0, view === "top" ? 0 : 1, 0);
    camera.lookAt(center);
    controls.current?.target.copy(center);
    controls.current?.update();
    onCamera(camera, controls.current, invalidate);
    invalidate();
  }, [camera, extent, framingScale, tightFit, model, onCamera, reset, set, view, invalidate, size.width, size.height]);

  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    if (tightFit) return;
    if (camera instanceof PerspectiveCamera) camera.aspect = aspect;
    else {
      const half = extent * 0.68 * framingScale;
      camera.left = -half * aspect;
      camera.right = half * aspect;
      camera.top = half;
      camera.bottom = -half;
    }
    camera.updateProjectionMatrix();
  }, [camera, extent, framingScale, tightFit, size.width, size.height]);

  return (
    <OrbitControls
      key={camera.uuid}
      ref={bindControls}
      camera={camera}
      enableDamping
      dampingFactor={0.08}
      minDistance={1}
      maxDistance={30}
      maxPolarAngle={Math.PI * 0.97}
      onChange={() => { onCamera(camera, controls.current, invalidate); invalidate(); }}
    />
  );
}
