"use client";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import type { RefObject } from "react";
import {
  Material,
  Mesh,
  Object3D,
  Quaternion,
  Vector3,
} from "three";
import { countGltfInventory, inspectAsset, wheelNames } from "@/lib/asset";
import type { AssetMetrics, WheelName } from "@/lib/asset";
import { sample, wrappedAngle } from "@/lib/kinematics";
import type { SimulationState } from "@/lib/kinematics";

const zAxis = new Vector3(0, 0, 1);
const scratch = new Quaternion();

export function Vehicle({
  url,
  simulation,
  onReady,
  onError,
}: {
  url: string;
  simulation: RefObject<SimulationState>;
  onReady: (url: string, scene: Object3D, metrics: AssetMetrics) => void;
  onError?: (url: string, error: Error) => void;
}) {
  const gltf = useGLTF(url);
  const instance = useMemo(() => {
    const scene = gltf.scene.clone(true);
    const materials: Material[] = [];
    scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      if (Array.isArray(node.material)) {
        node.material = node.material.map((material) => {
          const copy = material.clone();
          materials.push(copy);
          return copy;
        });
      } else {
        const copy = node.material.clone();
        materials.push(copy);
        node.material = copy;
      }
      node.castShadow = true;
      node.receiveShadow = true;
    });
    const pivots = Object.fromEntries(
      wheelNames.map((name) => {
        const pivot = scene.getObjectByName(name);
        if (!pivot) throw new Error(`Pivô ausente: ${name}`);
        return [name, { pivot, original: pivot.quaternion.clone() }];
      }),
    ) as Record<WheelName, { pivot: Object3D; original: Quaternion }>;
    return { scene, materials, pivots };
  }, [gltf.scene]);

  useEffect(() => {
    let cancelled = false;
    try {
      const metrics = inspectAsset(instance.scene, countGltfInventory(gltf.parser.json));
      if (!cancelled) onReady(url, instance.scene, metrics);
    } catch (cause) {
      const error = cause instanceof Error ? cause : new Error("Falha ao inspecionar o modelo 3D.");
      if (!cancelled) {
        if (onError) onError(url, error);
        else throw error;
      }
    }
    return () => {
      cancelled = true;
      for (const material of instance.materials) material.dispose();
    };
  }, [url, instance, gltf.parser, onReady, onError]);

  useFrame(() => {
    const state = simulation.current;
    const angle = wrappedAngle(sample(state).thetaZRad);
    for (const name of wheelNames) {
      const { pivot, original } = instance.pivots[name];
      pivot.quaternion
        .copy(original)
        .multiply(
          scratch.setFromAxisAngle(zAxis, angle),
        );
    }
    instance.scene.updateMatrixWorld(true);
  });

  return <primitive object={instance.scene} />;
}
