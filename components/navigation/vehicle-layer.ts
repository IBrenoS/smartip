import type { CustomLayerInterface, Map as MapLibreMap } from "maplibre-gl";
import {
  AmbientLight,
  BufferGeometry,
  Camera,
  DirectionalLight,
  Group,
  HemisphereLight,
  Material,
  Matrix4,
  Mesh,
  Object3D,
  PMREMGenerator,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { countGltfInventory, inspectAsset, wheelNames } from "@/lib/asset";
import type { WheelName } from "@/lib/asset";
import type { Coordinate } from "@/lib/navigation/places";
import type { VehicleRecord } from "@/lib/vehicle-catalog";

type MaplibreModule = typeof import("maplibre-gl");

export type VehiclePose = {
  coordinate: Coordinate;
  bearingDeg: number;
  distanceM: number;
};

export type VehicleMapLayer = {
  layer: CustomLayerInterface;
  setPose: (pose: VehiclePose | null) => void;
  setVehicle: (vehicle: VehicleRecord) => void;
};

const Z_AXIS = new Vector3(0, 0, 1);
const WHEEL_QUAT = new Quaternion();

function disposeObject3D(root: Object3D) {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (node.geometry instanceof BufferGeometry) node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (material instanceof Material) material.dispose();
    }
  });
}

/**
 * Adaptador Three.js generalizado para os quatro veículos homologados do catálogo.
 * Compartilha o contexto WebGL do MapLibre e utiliza dimensões, orientação e raio de roda de cada contrato GLB.
 */
export function createVehicleMapLayer(
  maplibre: MaplibreModule,
  initialVehicle: VehicleRecord,
  onStatus: (status: { ready: boolean; contractOk: boolean; message: string }) => void,
): VehicleMapLayer {
  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0x6a7479, 0.9));
  scene.add(new AmbientLight(0xffffff, 0.35));
  const keyLight = new DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(8, -12, 18);
  scene.add(keyLight);
  const fillLight = new DirectionalLight(0xffffff, 1.1);
  fillLight.position.set(-10, 10, 10);
  scene.add(fillLight);

  const camera = new Camera();
  const loader = new GLTFLoader();
  let renderer: WebGLRenderer | null = null;
  let model: Group | null = null;
  let pivots: Record<WheelName, { pivot: Object3D; original: Quaternion }> | null = null;
  let envDispose: (() => void) | null = null;
  let active = true;
  let loadToken = 0;
  let currentVehicle = initialVehicle;
  let loadedVehicleId: string | null = null;
  let pose: VehiclePose | null = null;
  let map: MapLibreMap | null = null;
  let marker: import("maplibre-gl").Marker | null = null;

  function updateMarkerVisibility() {
    if (!marker || !map) return;
    marker.getElement().hidden = !pose || map.getZoom() >= 17;
  }

  function unloadModel() {
    if (model) {
      scene.remove(model);
      disposeObject3D(model);
      model = null;
    }
    pivots = null;
    loadedVehicleId = null;
  }

  function loadVehicle(target: VehicleRecord) {
    currentVehicle = target;
    if (!active || !renderer) return;
    if (loadedVehicleId === target.id && model) return;

    const token = ++loadToken;
    unloadModel();
    onStatus({ ready: false, contractOk: false, message: `Carregando ${target.title}…` });

    loader.load(
      target.asset.url,
      (gltf) => {
        if (!active || token !== loadToken) {
          disposeObject3D(gltf.scene);
          return;
        }
        try {
          const loaded = gltf.scene;
          const metrics = inspectAsset(loaded, countGltfInventory(gltf.parser.json));
          const contractOk = target.asset.validate(metrics);
          loaded.traverse((node) => {
            if (node instanceof Mesh) node.frustumCulled = false;
          });
          pivots = Object.fromEntries(
            wheelNames.map((name) => {
              const pivot = loaded.getObjectByName(name);
              if (!pivot) throw new Error(`Pivô ausente: ${name}`);
              return [name, { pivot, original: pivot.quaternion.clone() }];
            }),
          ) as Record<WheelName, { pivot: Object3D; original: Quaternion }>;
          model = loaded;
          loadedVehicleId = target.id;
          scene.add(loaded);
          onStatus({
            ready: true,
            contractOk,
            message: contractOk ? `${target.title} pronto` : `${target.title} incompatível na visualização 3D`,
          });
          map?.triggerRepaint();
        } catch {
          onStatus({ ready: false, contractOk: false, message: `Falha ao validar ${target.title}` });
        }
      },
      undefined,
      () => {
        if (active && token === loadToken) {
          onStatus({ ready: false, contractOk: false, message: `Falha ao carregar ${target.title}` });
        }
      },
    );
  }

  const layer: CustomLayerInterface = {
    id: "smarttrip-vehicle-3d",
    type: "custom",
    renderingMode: "3d",
    onAdd(addedMap, gl) {
      active = true;
      map = addedMap;
      renderer = new WebGLRenderer({ canvas: addedMap.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      const markerElement = document.createElement("div");
      markerElement.className = "nav-planner__vehicle-marker";
      markerElement.setAttribute("role", "img");
      markerElement.setAttribute("aria-label", `Veículo ${currentVehicle.title}`);
      markerElement.innerHTML =
        '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M8 2h8l4 7v17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9l4-7Z" fill="currentColor"/><path d="M8 10h8v6H8z" fill="#fff" opacity=".92"/><path d="M7 22h2m6 0h2" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>';
      marker = new maplibre.Marker({
        element: markerElement,
        anchor: "center",
        rotationAlignment: "map",
      }).setLngLat([0, 0]).addTo(addedMap);
      markerElement.hidden = true;
      addedMap.on("zoom", updateMarkerVisibility);
      const pmrem = new PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      const env = pmrem.fromScene(room);
      scene.environment = env.texture;
      renderer.resetState();
      envDispose = () => {
        scene.environment = null;
        env.dispose();
        room.dispose();
        pmrem.dispose();
      };
      loadVehicle(currentVehicle);
    },
    render(_gl, options) {
      if (!renderer || !model || !pose) return;
      if (pivots) {
        const angle = -pose.distanceM / currentVehicle.asset.radiusM;
        for (const name of wheelNames) {
          const { pivot, original } = pivots[name];
          pivot.quaternion.copy(original).multiply(WHEEL_QUAT.setFromAxisAngle(Z_AXIS, angle));
        }
        model.updateMatrixWorld(true);
      }
      const position = maplibre.MercatorCoordinate.fromLngLat(
        { lng: pose.coordinate[0], lat: pose.coordinate[1] },
        0,
      );
      const scale = position.meterInMercatorCoordinateUnits();
      const localToMap = new Matrix4()
        .makeTranslation(position.x, position.y, position.z)
        .multiply(new Matrix4().makeRotationZ(((pose.bearingDeg - 90) * Math.PI) / 180))
        .multiply(new Matrix4().makeScale(scale, -scale, scale))
        .multiply(new Matrix4().makeRotationX(Math.PI / 2));
      camera.projectionMatrix.fromArray(options.defaultProjectionData.mainMatrix).multiply(localToMap);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.render(scene, camera);
      renderer.resetState();
    },
    onRemove() {
      active = false;
      loadToken++;
      unloadModel();
      envDispose?.();
      envDispose = null;
      map?.off("zoom", updateMarkerVisibility);
      marker?.remove();
      marker = null;
      renderer?.dispose();
      renderer = null;
      map = null;
    },
  };

  return {
    layer,
    setPose(next) {
      pose = next;
      if (next) {
        marker?.setLngLat([next.coordinate[0], next.coordinate[1]]);
        marker?.setRotation(next.bearingDeg);
      }
      updateMarkerVisibility();
      map?.triggerRepaint();
    },
    setVehicle(nextVehicle) {
      if (nextVehicle.id === currentVehicle.id && loadedVehicleId === nextVehicle.id) return;
      marker?.getElement().setAttribute("aria-label", `Veículo ${nextVehicle.title}`);
      loadVehicle(nextVehicle);
    },
  };
}
