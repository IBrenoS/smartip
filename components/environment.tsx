"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { Color, Group, PMREMGenerator } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { sample } from "@/lib/kinematics";
import type { SimulationState } from "@/lib/kinematics";

const SEGMENT_M = 12;
const SEGMENT_COUNT = 9;

export function StudioEnvironment({ background = "#d7e2e8" }: { background?: string }) {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room);
    scene.environment = env.texture;
    return () => {
      scene.environment = null;
      env.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  useEffect(() => {
    scene.background = new Color(background);
    invalidate();
    return () => { scene.background = null; };
  }, [background, invalidate, scene]);
  return (
    <>
      <hemisphereLight intensity={0.9} color="#ffffff" groundColor="#6a7479" />
      <ambientLight intensity={0.25} />
      <directionalLight
        castShadow
        position={[4, 8, 5]}
        intensity={2}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-bias={-0.0001}
      />
      <directionalLight position={[-5, 4, -4]} intensity={1.1} />
    </>
  );
}

export function ModularRoad({
  simulation,
  onRoad,
}: {
  simulation: RefObject<SimulationState>;
  onRoad: (road: Group | null) => void;
}) {
  const road = useRef<Group>(null);
  useEffect(() => {
    onRoad(road.current);
    return () => onRoad(null);
  }, [onRoad]);
  useFrame(() => {
    if (!road.current) return;
    const phase = sample(simulation.current).distanceM % SEGMENT_M;
    road.current.children.forEach((segment, index) => {
      segment.position.x =
        (index - Math.floor(SEGMENT_COUNT / 2)) * SEGMENT_M - phase;
    });
  });
  return (
    <group ref={road} name="Road_Root">
      {Array.from({ length: SEGMENT_COUNT }, (_, index) => (
        <group
          key={index}
          name={`Road_Segment_${index}`}
          position={[(index - 4) * SEGMENT_M, 0, 0]}
        >
          <mesh
            receiveShadow
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, -0.018, 0]}
          >
            <planeGeometry args={[SEGMENT_M, 6]} />
            <meshStandardMaterial color="#343d42" roughness={0.96} />
          </mesh>
          {[-2.6, 2.6].map((z) => (
            <mesh
              key={z}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, -0.015, z]}
            >
              <planeGeometry args={[SEGMENT_M, 0.08]} />
              <meshBasicMaterial color="#d8dee0" />
            </mesh>
          ))}
          {[-4.5, -1.5, 1.5, 4.5].map((x) => (
            <mesh
              key={x}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[x, -0.014, 0]}
            >
              <planeGeometry args={[1.4, 0.07]} />
              <meshBasicMaterial color="#d1b66f" />
            </mesh>
          ))}
          <mesh position={[0, 0.2, -3.15]}>
            <boxGeometry args={[0.08, 0.4, 0.08]} />
            <meshStandardMaterial color="#ebeee8" />
          </mesh>
          <mesh position={[0, 0.2, 3.15]}>
            <boxGeometry args={[0.08, 0.4, 0.08]} />
            <meshStandardMaterial color="#ebeee8" />
          </mesh>
        </group>
      ))}
    </group>
  );
}
