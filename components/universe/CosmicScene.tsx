"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { findSelected, useGame } from "@/lib/client/store";
import {
  moonLocalPosition,
  orbitSceneRadius,
  planetLocalPosition,
  planetVisualRadius,
  spinAngle,
  starVisualRadius,
  systemExtent,
} from "@/modules/cosmos/layout";
import { generateStarfield } from "@/modules/cosmos/planetSurface";
import { estimateSimMinutes } from "@/modules/universe/clock";
import { createRng, deriveSeed } from "@/modules/universe/rng";
import type { Planet, SimulationClock, StarSystem } from "@/modules/universe/types";
import { getGlowTexture, nebulaTexture, planetTexture } from "./textures";

type Registry = MutableRefObject<Map<string, THREE.Object3D>>;
interface SceneShared {
  registry: Registry;
  clockRef: MutableRefObject<SimulationClock>;
}
const SceneContext = createContext<SceneShared | null>(null);
const useScene = () => useContext(SceneContext)!;

const OVERVIEW_DIRECTION = new THREE.Vector3(0, 0.78, 0.62).normalize();

/** Overview framing: look at the centre of all star systems from far enough to see them all. */
function overviewFraming(systems: StarSystem[], target: THREE.Vector3, position: THREE.Vector3) {
  target.set(0, 0, 0);
  if (systems.length) {
    for (const s of systems) target.add(new THREE.Vector3(...s.position));
    target.divideScalar(systems.length);
  }
  const spread = systems.reduce((max, s) => Math.max(max, target.distanceTo(new THREE.Vector3(...s.position)) + systemExtent(s)), 0);
  position.copy(OVERVIEW_DIRECTION).multiplyScalar(systems.length ? Math.max(120, spread * 2.9) : 700).add(target);
}
const INITIAL_CAMERA = new THREE.Vector3(0, 380, 640);
export const ZOOM_EVENT = "creator:zoom";

function currentSimMinutes(clockRef: MutableRefObject<SimulationClock>) {
  return estimateSimMinutes(clockRef.current, Date.now());
}

function Starfield({ seed }: { seed: number }) {
  const { positions, colors } = useMemo(() => generateStarfield(seed, 7000, 3200), [seed]);
  const dust = useMemo(() => {
    const rng = createRng(deriveSeed(seed, "dust"));
    const count = 4000;
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const arm = rng.int(0, 2);
      const r = 40 + 560 * Math.sqrt(rng.next());
      const a = (arm * 2 * Math.PI) / 3 + r * 0.008 + rng.range(-0.5, 0.5);
      p[i * 3] = Math.cos(a) * r;
      p[i * 3 + 1] = rng.range(-1, 1) * 18;
      p[i * 3 + 2] = Math.sin(a) * r;
    }
    return p;
  }, [seed]);
  return (
    <>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={1.6} sizeAttenuation={false} vertexColors depthWrite={false} />
      </points>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dust, 3]} />
        </bufferGeometry>
        <pointsMaterial size={1.1} sizeAttenuation={false} color="#7f8fc9" transparent opacity={0.45} depthWrite={false} />
      </points>
    </>
  );
}

const NEBULA_COLORS = ["#5b3fa8", "#1f6f8b", "#8a2f6e", "#2f4aa8", "#6a2fa0", "#1f7f7a"];

function Nebulae({ seed }: { seed: number }) {
  const clouds = useMemo(() => {
    const rng = createRng(deriveSeed(seed, "nebula"));
    return Array.from({ length: 7 }, (_, i) => {
      const u = rng.range(-0.5, 0.5);
      const t = rng.range(0, Math.PI * 2);
      const r = rng.range(1400, 2400);
      const s = Math.sqrt(1 - u * u);
      return {
        key: i,
        position: [r * s * Math.cos(t), r * u, r * s * Math.sin(t)] as [number, number, number],
        scale: rng.range(900, 1700),
        color: rng.pick(NEBULA_COLORS),
        texture: nebulaTexture(deriveSeed(seed, `nebula-tex-${i}`)),
      };
    });
  }, [seed]);
  useEffect(() => () => clouds.forEach((c) => c.texture.dispose()), [clouds]);
  return (
    <>
      {clouds.map((c) => (
        <sprite key={c.key} position={c.position} scale={[c.scale, c.scale, 1]}>
          <spriteMaterial map={c.texture} color={c.color} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
        </sprite>
      ))}
    </>
  );
}

function OrbitRing({ radius, highlighted }: { radius: number; highlighted: boolean }) {
  const geometry = useMemo(() => {
    const pts = Array.from({ length: 129 }, (_, i) => {
      const a = (i / 128) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    });
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [radius]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    // @ts-expect-error - R3F's <line> maps to THREE.Line, not the SVG element.
    <line geometry={geometry}>
      <lineBasicMaterial color={highlighted ? "#9fc0ff" : "#5a6b9c"} transparent opacity={highlighted ? 0.6 : 0.25} />
    </line>
  );
}

function PlanetNode({ planet, system, showLabel }: { planet: Planet; system: StarSystem; showLabel: boolean }) {
  const { registry, clockRef } = useScene();
  const { select, selection } = useGame();
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  const moonRefs = useRef<(THREE.Mesh | null)[]>([]);
  const texture = useMemo(() => planetTexture(planet), [planet]);
  const radius = planetVisualRadius(planet);
  const selected = selection?.kind === "planet" && selection.id === planet.id;
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const map = registry.current;
    if (group.current) map.set(planet.id, group.current);
    return () => {
      map.delete(planet.id);
    };
  }, [planet.id, registry]);

  useFrame(() => {
    const sim = currentSimMinutes(clockRef);
    if (group.current) group.current.position.set(...planetLocalPosition(planet, system.star, sim));
    if (body.current) body.current.rotation.y = spinAngle(planet, sim);
    planet.moons.forEach((moon, i) => {
      const m = moonRefs.current[i];
      if (m) m.position.set(...moonLocalPosition(moon, planet, sim));
    });
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    select({ kind: "planet", systemId: system.id, id: planet.id });
  };

  return (
    <group ref={group}>
      <group rotation={[0, 0, (planet.derived.axialTiltDeg * Math.PI) / 180]}>
        <mesh
          ref={body}
          onClick={onClick}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHovered(false);
            document.body.style.cursor = "";
          }}
        >
          <sphereGeometry args={[radius, 48, 32]} />
          <meshStandardMaterial map={texture} roughness={0.9} metalness={0} />
        </mesh>
        {planet.parameters.climateProfile !== "volcanic" && (
          <mesh scale={1.045}>
            <sphereGeometry args={[radius, 32, 24]} />
            <meshBasicMaterial color="#8fc3ff" transparent opacity={0.1} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        )}
      </group>
      {planet.moons.map((moon, i) => (
        <mesh key={moon.id} ref={(m) => void (moonRefs.current[i] = m)}>
          <sphereGeometry args={[Math.max(0.06, radius * moon.relativeRadius), 16, 12]} />
          <meshStandardMaterial color="#a9a9b2" roughness={1} />
        </mesh>
      ))}
      {(showLabel || hovered || selected) && (
        <Html position={[0, radius + 0.6, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
          <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] ${selected ? "bg-glow/25 text-white" : "bg-black/40 text-ink/80"}`}>{planet.name}</span>
        </Html>
      )}
    </group>
  );
}

function SystemNode({ system }: { system: StarSystem }) {
  const { registry } = useScene();
  const { select, selection } = useGame();
  const group = useRef<THREE.Group>(null);
  const starR = starVisualRadius(system.star);
  const focusedHere = selection !== null && (selection.kind === "system" ? selection.id === system.id : selection.systemId === system.id);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const map = registry.current;
    if (group.current) map.set(system.id, group.current);
    return () => {
      map.delete(system.id);
    };
  }, [system.id, registry]);

  return (
    <group ref={group} position={system.position}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          select({ kind: "system", id: system.id });
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
      >
        <sphereGeometry args={[starR, 32, 24]} />
        <meshBasicMaterial color={system.star.color} toneMapped={false} />
      </mesh>
      {/* Larger invisible hit area so distant stars are easy to click. */}
      <mesh
        visible={false}
        onClick={(e) => {
          e.stopPropagation();
          select({ kind: "system", id: system.id });
        }}
      >
        <sphereGeometry args={[starR * 4, 12, 8]} />
      </mesh>
      <sprite scale={[starR * 14, starR * 14, 1]}>
        <spriteMaterial map={getGlowTexture()} color={system.star.color} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
      <pointLight color={system.star.color} intensity={Math.min(4.5, 2.2 + system.star.luminositySolar ** 0.2)} distance={systemExtent(system) * 4} decay={0} />
      {system.planets.map((p) => (
        <OrbitRing key={`ring-${p.id}`} radius={orbitSceneRadius(p, system.star)} highlighted={focusedHere} />
      ))}
      {system.planets.map((p) => (
        <PlanetNode key={p.id} planet={p} system={system} showLabel={focusedHere} />
      ))}
      <Html position={[0, starR + 3, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
        <span className={`holo-text whitespace-nowrap text-[10px] ${focusedHere || hovered ? "text-white" : "text-ink/60"}`}>{system.name}</span>
      </Html>
    </group>
  );
}

function CameraRig() {
  const { registry } = useScene();
  const { universe, selection, focusRequest, reducedMotion } = useGame();
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const flight = useRef<{ active: boolean; distance: number; approach: THREE.Vector3 | null }>({ active: true, distance: 0, approach: null });
  const overviewTarget = useMemo(() => new THREE.Vector3(), []);
  const overviewLook = useMemo(() => new THREE.Vector3(), []);
  const lastGoal = useRef(new THREE.Vector3());
  const goal = useMemo(() => new THREE.Vector3(), []);
  const temp = useMemo(() => new THREE.Vector3(), []);

  const { system, planet } = findSelected(universe, selection);
  const focusId = planet?.id ?? system?.id ?? null;
  const desiredDistance = planet ? planetVisualRadius(planet) * 9 + 3 : system ? systemExtent(system) * 2.4 + 12 : 0;
  // Let the player zoom right down to the surface of whatever is in focus.
  const minDistance = planet ? planetVisualRadius(planet) * 1.08 : system ? starVisualRadius(system.star) * 1.25 : 1.5;

  useEffect(() => {
    // Approach planets from their day side (between the star and the planet), slightly above.
    let approach: THREE.Vector3 | null = null;
    if (planet && system) {
      const obj = registry.current.get(planet.id);
      if (obj) {
        const planetPos = obj.getWorldPosition(new THREE.Vector3());
        approach = new THREE.Vector3(...system.position).sub(planetPos).normalize();
        approach.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.6).add(new THREE.Vector3(0, 0.45, 0)).normalize();
      }
    }
    flight.current = { active: true, distance: desiredDistance, approach };
    // focusRequest re-triggers a flight even when the same object is selected again.
  }, [focusRequest, desiredDistance, planet, system, registry]);

  useEffect(() => {
    const onZoom = (e: Event) => {
      const factor = (e as CustomEvent<number>).detail;
      const c = controls.current;
      if (!c) return;
      temp.copy(camera.position).sub(c.target).multiplyScalar(factor);
      const len = THREE.MathUtils.clamp(temp.length(), c.minDistance, c.maxDistance);
      camera.position.copy(c.target).add(temp.setLength(len));
      flight.current.active = false;
    };
    window.addEventListener(ZOOM_EVENT, onZoom);
    return () => window.removeEventListener(ZOOM_EVENT, onZoom);
  }, [camera, temp]);

  useFrame((_, delta) => {
    const c = controls.current;
    if (!c) return;
    const obj = focusId ? registry.current.get(focusId) : null;
    overviewFraming(universe.starSystems, overviewLook, overviewTarget);
    if (obj) obj.getWorldPosition(goal);
    else goal.copy(overviewLook);

    // Follow a moving target: carry the camera along with it.
    if (focusId && !flight.current.active) {
      temp.copy(goal).sub(lastGoal.current);
      camera.position.add(temp);
      c.target.add(temp);
    }
    lastGoal.current.copy(goal);

    if (flight.current.active) {
      const k = reducedMotion ? 1 : 1 - Math.exp(-delta * 3.5);
      c.target.lerp(goal, k);
      temp.copy(camera.position).sub(c.target);
      if (!focusId) {
        camera.position.lerp(overviewTarget, k);
      } else {
        const len = THREE.MathUtils.lerp(temp.length(), flight.current.distance, k);
        if (temp.lengthSq() < 1e-6) temp.set(0, 0.5, 1);
        temp.normalize();
        if (flight.current.approach) temp.lerp(flight.current.approach, k).normalize();
        camera.position.copy(c.target).add(temp.multiplyScalar(len));
      }
      const dist = camera.position.distanceTo(c.target);
      const targetDone = c.target.distanceTo(goal) < 0.05;
      const approachDone = !flight.current.approach || temp.angleTo(flight.current.approach) < 0.02;
      const distDone = focusId ? Math.abs(dist - flight.current.distance) < 0.5 && approachDone : camera.position.distanceTo(overviewTarget) < 1;
      if (targetDone && distDone) flight.current.active = false;
    }
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.08}
      minDistance={minDistance}
      zoomSpeed={1.2}
      maxDistance={2600}
      screenSpacePanning
      keyEvents
      onStart={() => {
        flight.current.active = false;
      }}
    />
  );
}

export default function CosmicScene() {
  const { universe, closeInspector } = useGame();
  const registry = useRef(new Map<string, THREE.Object3D>());
  const clockRef = useRef(universe.clock);
  useEffect(() => {
    clockRef.current = universe.clock;
  }, [universe.clock]);
  const shared = useMemo(() => ({ registry, clockRef }), []);

  return (
    <Canvas
      camera={{ position: INITIAL_CAMERA.toArray(), fov: 50, near: 0.1, far: 8000 }}
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onPointerMissed={closeInspector}
      aria-label="3D view of the universe"
    >
      <SceneContext.Provider value={shared}>
        <color attach="background" args={["#03040a"]} />
        <ambientLight intensity={0.16} />
        <hemisphereLight args={["#8fa8ff", "#1a1030", 0.12]} />
        <Starfield seed={universe.seed} />
        <Nebulae seed={universe.seed} />
        {universe.starSystems.map((s) => (
          <SystemNode key={s.id} system={s} />
        ))}
        <CameraRig />
      </SceneContext.Provider>
    </Canvas>
  );
}
