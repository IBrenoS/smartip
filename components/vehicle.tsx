"use client";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import type { RefObject } from "react";
import {
  BoxHelper,
  MathUtils,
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
  manualAngles,
  selected,
  wireframe,
  simulation,
  onReady,
}: {
  url: string;
  manualAngles: Record<WheelName, number>;
  selected: WheelName | null;
  wireframe: boolean;
  simulation: RefObject<SimulationState>;
  onReady: (scene: Object3D, metrics: AssetMetrics) => void;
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
    onReady(
      instance.scene,
      inspectAsset(instance.scene, countGltfInventory(gltf.parser.json)),
    );
    return () => {
      for (const material of instance.materials) material.dispose();
    };
  }, [instance, gltf.parser, onReady]);

  useEffect(() => {
    instance.scene.traverse((node) => {
      if (node instanceof Mesh)
        for (const material of Array.isArray(node.material)
          ? node.material
          : [node.material])
          material.wireframe = wireframe;
    });
  }, [instance, wireframe]);

  useFrame(() => {
    const state = simulation.current;
    const angle =
      state.status === "ready" ? null : wrappedAngle(sample(state).thetaZRad);
    for (const name of wheelNames) {
      const { pivot, original } = instance.pivots[name];
      pivot.quaternion
        .copy(original)
        .multiply(
          scratch.setFromAxisAngle(
            zAxis,
            angle ?? -MathUtils.degToRad(manualAngles[name]),
          ),
        );
    }
    instance.scene.updateMatrixWorld(true);
  });

  return (
    <>
      <primitive object={instance.scene} />
      {selected && <SelectedWheel scene={instance.scene} name={selected} />}
    </>
  );
}

function SelectedWheel({ scene, name }: { scene: Object3D; name: WheelName }) {
  const target = scene.getObjectByName(name);
  const helper = useMemo(
    () => (target ? new BoxHelper(target, 0xe87731) : null),
    [target],
  );
  useFrame(() => helper?.update());
  useEffect(
    () => () => {
      helper?.geometry.dispose();
      if (helper?.material) {
        const materials = Array.isArray(helper.material)
          ? helper.material
          : [helper.material];
        materials.forEach((material) => material.dispose());
      }
    },
    [helper],
  );
  return helper ? <primitive object={helper} /> : null;
}
