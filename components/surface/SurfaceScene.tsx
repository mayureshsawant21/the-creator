"use client";

import { OrbitControls, Sky, Stars } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { createLocalTerrain, scatter, TERRAIN_SIZE, type LocalTerrain } from "@/modules/cosmos/localTerrain";
import { PALETTES, type Rgb, type SurfaceMap } from "@/modules/cosmos/planetSurface";
import type { SpeciesArchetype } from "@/modules/life/archetypes";
import { spinAngle } from "@/modules/cosmos/layout";
import { createRng } from "@/modules/universe/rng";
import type { Planet, StarSystem } from "@/modules/universe/types";

/**
 * Ground-level view of one place on a planet: terrain from the planet's own
 * surface map, its sea, its star's light moving with the planet's rotation,
 * local weather, and the life that lives there drawn from the simulation.
 */

export interface SurfaceWeather {
  cloud: number;
  raining: boolean;
  snowing: boolean;
}

export type MiracleFx = { kind: "rain" | "calm" | "bloom" | "abundance" | "lightning" | "life"; at: number } | null;

interface SceneProps {
  planet: Planet;
  system: StarSystem;
  map: SurfaceMap;
  lat: number;
  lon: number;
  /** Live population fill per archetype (0 when absent). */
  fills: Partial<Record<SpeciesArchetype, number>>;
  weather: SurfaceWeather;
  simMinutesRef: MutableRefObject<() => number>;
  fx: MiracleFx;
  reducedMotion: boolean;
}

const SAND: Rgb = [196, 182, 136];
const LUSH: Rgb = [46, 112, 44];
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
const toColor = (c: Rgb) => new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255);

/** Direction to the star from this place, from the planet's rotation (no seasons yet). */
export function sunDirection(planet: Planet, lat: number, lon: number, simMinutes: number, out = new THREE.Vector3()) {
  const hourAngle = spinAngle(planet, simMinutes) + (lon * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;
  // Local frame: x = east, y = up, z = south.
  out.set(-Math.sin(hourAngle), Math.cos(phi) * Math.cos(hourAngle), Math.sin(phi) * Math.cos(hourAngle));
  return out.normalize();
}

export function localHour(planet: Planet, lon: number, simMinutes: number) {
  const a = spinAngle(planet, simMinutes) + (lon * Math.PI) / 180;
  const t = ((a / (2 * Math.PI)) % 1 + 1) % 1;
  return (t * 24 + 12) % 24;
}

function Terrain({ terrain, planet, grassFill, forestFill, microbeFill }: { terrain: LocalTerrain; planet: Planet; grassFill: number; forestFill: number; microbeFill: number }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 220, 220);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position!;
    const colors = new Float32Array(pos.count * 3);
    const palette = PALETTES[planet.parameters.climateProfile];
    const green = Math.min(1, grassFill * 1.2 + forestFill * 0.6);
    const lowland = mixRgb(palette.lowland, LUSH, green);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrain.heightAt(x, z);
      pos.setY(i, h);
      let c: Rgb;
      if (h < -0.4) c = mixRgb(mixRgb(SAND, palette.deepWater, 0.35), palette.deepWater, Math.min(1, -h / 10));
      else if (h < 1.0) c = mixRgb(SAND, [70, 120, 96], microbeFill * 0.35);
      else {
        const k = h / Math.max(4, terrain.maxHeight);
        c = k < 0.55 ? mixRgb(lowland, palette.highland, k / 0.55) : mixRgb(palette.highland, palette.peak, (k - 0.55) / 0.45);
      }
      const v = 0.92 + ((Math.sin(x * 1.7) * Math.cos(z * 1.3) + 1) / 2) * 0.12;
      colors[i * 3] = (c[0] / 255) * v;
      colors[i * 3 + 1] = (c[1] / 255) * v;
      colors[i * 3 + 2] = (c[2] / 255) * v;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [terrain, planet, grassFill, forestFill, microbeFill]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
    </mesh>
  );
}

function Water({ planet, algaeFill, microbeFill }: { planet: Planet; algaeFill: number; microbeFill: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const palette = PALETTES[planet.parameters.climateProfile];
  const color = useMemo(() => toColor(mixRgb(mixRgb(palette.shallowWater, [30, 120, 100], algaeFill * 0.6), [40, 130, 120], microbeFill * 0.15)), [palette, algaeFill, microbeFill]);
  const frozen = planet.parameters.climateProfile === "frozen";
  useFrame(({ clock }) => {
    if (mesh.current) mesh.current.position.y = Math.sin(clock.elapsedTime * 0.6) * 0.05;
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[TERRAIN_SIZE * 6, TERRAIN_SIZE * 6]} />
      <meshStandardMaterial color={frozen ? "#c9dcea" : color} transparent opacity={frozen ? 0.95 : 0.84} roughness={frozen ? 0.6 : 0.12} metalness={0.15} />
    </mesh>
  );
}

const dummy = new THREE.Object3D();

/** Trees and grass: how many you see follows the simulated population. */
function Vegetation({ terrain, seed, forestFill, grassFill, climate }: { terrain: LocalTerrain; seed: number; forestFill: number; grassFill: number; climate: Planet["parameters"]["climateProfile"] }) {
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  const grass = useRef<THREE.InstancedMesh>(null);
  const treeSpots = useMemo(
    () => scatter(seed, "trees", 2600, 150).filter(([x, z]) => {
      const h = terrain.heightAt(x, z);
      return h > 1.2 && h < Math.max(6, terrain.maxHeight * 0.62);
    }),
    [terrain, seed],
  );
  const grassSpots = useMemo(
    () => scatter(seed, "grass", 4200, 130).filter(([x, z]) => {
      const h = terrain.heightAt(x, z);
      return h > 0.9 && h < Math.max(6, terrain.maxHeight * 0.75);
    }),
    [terrain, seed],
  );
  const treeCount = Math.round(treeSpots.length * Math.min(1, forestFill * 1.1));
  const grassCount = Math.round(grassSpots.length * Math.min(1, grassFill * 1.1));
  const crownColor = climate === "tropical" ? "#1f5e2a" : climate === "arid" ? "#6f7a3a" : "#2d6b34";

  useEffect(() => {
    treeSpots.slice(0, treeCount).forEach(([x, z, r], i) => {
      const h = terrain.heightAt(x, z);
      const s = 0.7 + r * 0.9;
      dummy.position.set(x, h + 1.1 * s, z);
      dummy.scale.set(s, s, s);
      dummy.rotation.set(0, r * 6.28, 0);
      dummy.updateMatrix();
      trunks.current?.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, h + 3.2 * s, z);
      dummy.updateMatrix();
      crowns.current?.setMatrixAt(i, dummy.matrix);
    });
    if (trunks.current) {
      trunks.current.count = treeCount;
      trunks.current.instanceMatrix.needsUpdate = true;
    }
    if (crowns.current) {
      crowns.current.count = treeCount;
      crowns.current.instanceMatrix.needsUpdate = true;
    }
    grassSpots.slice(0, grassCount).forEach(([x, z, r], i) => {
      dummy.position.set(x, terrain.heightAt(x, z) + 0.25, z);
      const s = 0.5 + r * 0.8;
      dummy.scale.set(s, s * (0.8 + r), s);
      dummy.rotation.set(0, r * 6.28, 0);
      dummy.updateMatrix();
      grass.current?.setMatrixAt(i, dummy.matrix);
    });
    if (grass.current) {
      grass.current.count = grassCount;
      grass.current.instanceMatrix.needsUpdate = true;
    }
  }, [terrain, treeSpots, grassSpots, treeCount, grassCount]);

  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, Math.max(1, treeSpots.length)]} frustumCulled={false}>
        <cylinderGeometry args={[0.18, 0.28, 2.2, 6]} />
        <meshStandardMaterial color="#5a4030" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, Math.max(1, treeSpots.length)]} frustumCulled={false}>
        <coneGeometry args={[1.3, 3.6, 7]} />
        <meshStandardMaterial color={crownColor} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={grass} args={[undefined, undefined, Math.max(1, grassSpots.length)]} frustumCulled={false}>
        <coneGeometry args={[0.35, 0.6, 4]} />
        <meshStandardMaterial color="#5c9a3c" roughness={1} />
      </instancedMesh>
    </>
  );
}

interface HerdSpec {
  label: string;
  max: number;
  fill: number;
  water: boolean;
  color: string;
  size: number;
  speed: number;
  roam: number;
}

/** Animals wander around their home spots; their numbers follow the simulation. */
function Herd({ terrain, seed, spec, reducedMotion }: { terrain: LocalTerrain; seed: number; spec: HerdSpec; reducedMotion: boolean }) {
  const body = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  const homes = useMemo(
    () => scatter(seed, `herd-${spec.label}`, spec.max * 6, 110)
      .filter(([x, z]) => {
        const h = terrain.heightAt(x, z);
        return spec.water ? h < -1.6 : h > 1.2 && h < Math.max(6, terrain.maxHeight * 0.6);
      })
      .slice(0, spec.max),
    [terrain, seed, spec.label, spec.max, spec.water],
  );
  const count = Math.round(homes.length * Math.min(1, spec.fill * 1.15));
  const fwd = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const t = reducedMotion ? 0 : clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const [hx, hz, r] = homes[i]!;
      const a = r * 40 + t * spec.speed * (0.6 + r * 0.8);
      const x = hx + Math.cos(a) * spec.roam * (0.5 + r);
      const z = hz + Math.sin(a) * spec.roam * (0.5 + r);
      const ground = terrain.heightAt(x, z);
      const y = spec.water ? Math.min(-0.5 - r * 1.2, Math.max(ground + 0.6, -0.5 - r * 1.2)) : ground + spec.size * 0.55;
      const heading = -a - Math.PI / 2;
      dummy.position.set(x, y + (spec.water ? Math.sin(t * 3 + i) * 0.08 : 0), z);
      dummy.rotation.set(0, heading, 0);
      dummy.scale.setScalar(spec.size * (0.85 + r * 0.3));
      dummy.updateMatrix();
      body.current?.setMatrixAt(i, dummy.matrix);
      fwd.set(0, 0, -0.75 * spec.size).applyAxisAngle(THREE.Object3D.DEFAULT_UP, heading);
      dummy.position.add(fwd);
      dummy.position.y += spec.water ? 0 : spec.size * 0.3;
      dummy.scale.multiplyScalar(0.55);
      dummy.updateMatrix();
      head.current?.setMatrixAt(i, dummy.matrix);
    }
    for (const m of [body.current, head.current]) {
      if (!m) continue;
      m.count = count;
      m.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh ref={body} args={[undefined, undefined, Math.max(1, homes.length)]} frustumCulled={false}>
        {spec.water ? <sphereGeometry args={[0.5, 10, 8]} /> : <boxGeometry args={[0.7, 0.6, 1.3]} />}
        <meshStandardMaterial color={spec.color} roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, Math.max(1, homes.length)]} frustumCulled={false}>
        {spec.water ? <coneGeometry args={[0.35, 0.7, 6]} /> : <boxGeometry args={[0.6, 0.6, 0.7]} />}
        <meshStandardMaterial color={spec.color} roughness={0.8} />
      </instancedMesh>
    </>
  );
}

function Clouds({ cloud, seed }: { cloud: number; seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(() => scatter(seed, "clouds", 36, 220), [seed]);
  const count = Math.round(spots.length * cloud);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const drift = clock.elapsedTime * 1.2;
    for (let i = 0; i < count; i++) {
      const [x, z, r] = spots[i]!;
      dummy.position.set(((x + drift + 260) % 520) - 260, 52 + r * 14, z);
      dummy.rotation.set(0, r * 3, 0);
      dummy.scale.set(16 + r * 18, 3 + r * 3, 10 + r * 12);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.count = count;
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} frustumCulled={false}>
      <sphereGeometry args={[1, 12, 8]} />
      <meshStandardMaterial color={cloud > 0.75 ? "#8c929c" : "#f1f3f7"} transparent opacity={0.85} roughness={1} depthWrite={false} />
    </instancedMesh>
  );
}

/** Falling rain or snow around the viewer. */
function Precipitation({ snow }: { snow: boolean }) {
  const count = snow ? 2200 : 3200;
  const geometry = useMemo(() => {
    const rng = createRng(count);
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      p[i * 3] = rng.range(-40, 40);
      p[i * 3 + 1] = rng.range(0, 40);
      p[i * 3 + 2] = rng.range(-40, 40);
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, [count]);
  const points = useRef<THREE.Points>(null);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ camera }, delta) => {
    if (!points.current) return;
    const pos = points.current.geometry.attributes.position as THREE.BufferAttribute;
    const speed = snow ? 3 : 32;
    for (let i = 0; i < count; i++) {
      let y = pos.getY(i) - speed * Math.min(delta, 0.05);
      if (y < -2) y += 42;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    points.current.position.set(camera.position.x, camera.position.y - 12, camera.position.z);
  });
  return (
    <points ref={points} geometry={geometry} frustumCulled={false}>
      <pointsMaterial color={snow ? "#ffffff" : "#a9c6ff"} size={snow ? 0.16 : 0.045} transparent opacity={snow ? 0.9 : 0.6} depthWrite={false} />
    </points>
  );
}

/** Short-lived visual for a miracle: a lightning bolt, or rising sparkles. */
function MiracleEffect({ fx, terrain }: { fx: MiracleFx; terrain: LocalTerrain }) {
  const bolt = useRef<THREE.Line>(null);
  const flash = useRef<THREE.PointLight>(null);
  const sparkles = useRef<THREE.Points>(null);
  const strikeSeed = Math.round(fx?.at ?? 1);
  const boltGeometry = useMemo(() => {
    const rng = createRng(strikeSeed);
    const x = rng.range(-15, 15);
    const z = -10 - rng.range(0, 20);
    const ground = Math.max(0, terrain.heightAt(x, z));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const k = i / 14;
      const jitter = i && i < 14 ? 1 : 0;
      pts.push(new THREE.Vector3(x + jitter * rng.range(-2.5, 2.5), 80 - (80 - ground) * k, z + jitter * rng.range(-2.5, 2.5)));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [strikeSeed, terrain]);
  const sparkleGeometry = useMemo(() => {
    const rng = createRng(strikeSeed + 1);
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const r = Math.sqrt(rng.next()) * 45;
      const a = rng.next() * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r - 8;
      p[i * 3] = x;
      p[i * 3 + 1] = Math.max(0, terrain.heightAt(x, z)) + rng.range(0, 2);
      p[i * 3 + 2] = z;
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, [strikeSeed, terrain]);
  useEffect(() => () => void (boltGeometry.dispose(), sparkleGeometry.dispose()), [boltGeometry, sparkleGeometry]);

  useFrame(() => {
    const age = fx ? (performance.now() - fx.at) / 1000 : 99;
    const isBolt = fx?.kind === "lightning";
    if (bolt.current) bolt.current.visible = isBolt && age < 0.45 && Math.floor(age * 20) % 3 !== 1;
    if (flash.current) flash.current.intensity = isBolt && age < 0.5 ? 7 * (1 - age / 0.5) : 0;
    if (sparkles.current) {
      const show = !isBolt && fx !== null && age < 3;
      sparkles.current.visible = show;
      if (show) {
        sparkles.current.position.y = age * 4;
        (sparkles.current.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - age / 3);
      }
    }
  });

  const sparkleColor = fx?.kind === "abundance" ? "#ffd27a" : fx?.kind === "rain" ? "#9fd0ff" : fx?.kind === "calm" ? "#ffffff" : "#b6ff9a";
  return (
    <>
      {/* @ts-expect-error - R3F's <line> maps to THREE.Line, not the SVG element. */}
      <line ref={bolt} geometry={boltGeometry} visible={false}>
        <lineBasicMaterial color="#e9f0ff" toneMapped={false} />
      </line>
      <pointLight ref={flash} position={[0, 60, -15]} color="#dfe8ff" intensity={0} distance={0} decay={0} />
      <points ref={sparkles} geometry={sparkleGeometry} visible={false} frustumCulled={false}>
        <pointsMaterial color={sparkleColor} size={0.35} transparent opacity={1} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </>
  );
}

const DAY_FOG = new THREE.Color("#a9c8e6");
const NIGHT_FOG = new THREE.Color("#05070f");

/** The star's light, sky and fog, all driven by the planet's rotation. */
function Daylight({ planet, system, lat, lon, simMinutesRef, cloud }: { planet: Planet; system: StarSystem; lat: number; lon: number; simMinutesRef: MutableRefObject<() => number>; cloud: number }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sky = useRef<THREE.Mesh>(null);
  const stars = useRef<THREE.Points>(null);
  const disc = useRef<THREE.Mesh>(null);
  const { scene } = useThree();
  const dir = useMemo(() => new THREE.Vector3(), []);
  const starColor = useMemo(() => new THREE.Color(system.star.color), [system.star.color]);
  const fog = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    sunDirection(planet, lat, lon, simMinutesRef.current(), dir);
    const day = THREE.MathUtils.smoothstep(dir.y, -0.12, 0.2);
    if (sun.current) {
      sun.current.position.copy(dir).multiplyScalar(200);
      sun.current.intensity = 2.6 * day * (1 - cloud * 0.55);
    }
    if (hemi.current) hemi.current.intensity = 0.12 + 0.75 * day;
    const uniforms = (sky.current?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    if (uniforms?.sunPosition) uniforms.sunPosition.value.copy(dir).multiplyScalar(1000);
    if (stars.current) stars.current.visible = day < 0.6;
    if (disc.current) {
      disc.current.position.copy(dir).multiplyScalar(900);
      disc.current.visible = dir.y > -0.05;
    }
    fog.copy(NIGHT_FOG).lerp(DAY_FOG, day).lerp(starColor, 0.12 * day);
    if (cloud > 0.6) fog.lerp(new THREE.Color("#6e7684"), (cloud - 0.6) * day);
    if (scene.fog) (scene.fog as THREE.Fog).color.copy(fog);
  });

  return (
    <>
      <Sky ref={sky as never} distance={1500} turbidity={6 + cloud * 8} rayleigh={1.2 + cloud} mieCoefficient={0.006} mieDirectionalG={0.85} />
      <Stars ref={stars as never} radius={800} depth={60} count={3000} factor={6} fade speed={0} />
      <mesh ref={disc}>
        <sphereGeometry args={[18, 16, 12]} />
        <meshBasicMaterial color={system.star.color} toneMapped={false} fog={false} />
      </mesh>
      <directionalLight ref={sun} color={system.star.color} intensity={2} />
      <hemisphereLight ref={hemi} args={["#bcd4ff", "#3a3320", 0.5]} />
      <ambientLight intensity={0.08} />
    </>
  );
}

/** Orbit-and-walk camera that never sinks below the ground or the sea. */
function GroundCamera({ terrain, reducedMotion }: { terrain: LocalTerrain; reducedMotion: boolean }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const get = useThree((s) => s.get);
  const keys = useRef(new Set<string>());
  const v = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const y = Math.max(terrain.originHeight, 0) + 1.8;
    get().camera.position.set(0, y + 3.5, 16);
    controls.current?.target.set(0, y, 0);
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      keys.current.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [get, terrain]);

  useFrame(({ camera }, delta) => {
    const c = controls.current;
    if (!c) return;
    // Walk with WASD / arrow keys along the ground.
    const k = keys.current;
    const f = (k.has("w") || k.has("arrowup") ? 1 : 0) - (k.has("s") || k.has("arrowdown") ? 1 : 0);
    const r = (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0);
    if (f || r) {
      const speed = (k.has("shift") ? 40 : 14) * Math.min(delta, 0.05);
      v.copy(c.target).sub(camera.position).setY(0).normalize();
      const right = new THREE.Vector3(-v.z, 0, v.x);
      v.multiplyScalar(f * speed).add(right.multiplyScalar(r * speed));
      camera.position.add(v);
      c.target.add(v);
    }
    // Stay inside the generated region.
    const lim = TERRAIN_SIZE / 2 - 40;
    const dx = THREE.MathUtils.clamp(c.target.x, -lim, lim) - c.target.x;
    const dz = THREE.MathUtils.clamp(c.target.z, -lim, lim) - c.target.z;
    c.target.x += dx;
    c.target.z += dz;
    camera.position.x += dx;
    camera.position.z += dz;
    // Keep the point of view on the ground (or floating on the sea).
    const groundAtTarget = Math.max(terrain.heightAt(c.target.x, c.target.z), 0) + 1.6;
    const lift = groundAtTarget - c.target.y;
    c.target.y += lift * Math.min(1, delta * 6);
    camera.position.y += lift * Math.min(1, delta * 6);
    const floor = Math.max(terrain.heightAt(camera.position.x, camera.position.z), 0) + 0.7;
    if (camera.position.y < floor) camera.position.y = floor;
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.1}
      minDistance={1.2}
      maxDistance={140}
      maxPolarAngle={Math.PI * 0.53}
      screenSpacePanning={false}
      zoomSpeed={1.1}
    />
  );
}

export default function SurfaceScene({ planet, system, map, lat, lon, fills, weather, simMinutesRef, fx, reducedMotion }: SceneProps) {
  const terrain = useMemo(() => createLocalTerrain(planet, map, lat, lon), [planet, map, lat, lon]);
  // Round fills so the scene rebuilds only when populations change visibly.
  const q = (a: SpeciesArchetype) => Math.round((fills[a] ?? 0) * 40) / 40;
  const seed = (planet.seed ^ Math.round(lat * 100) ^ Math.round(lon * 1000)) >>> 0;
  const herds: HerdSpec[] = [
    { label: "grazers", max: 150, fill: q("grazers"), water: false, color: "#8a6a48", size: 1.1, speed: 0.12, roam: 6 },
    { label: "predators", max: 30, fill: q("predators"), water: false, color: "#4d4a50", size: 1.0, speed: 0.3, roam: 14 },
    { label: "fish", max: 220, fill: q("fish"), water: true, color: "#e0903c", size: 0.55, speed: 0.6, roam: 4 },
    { label: "sea-hunters", max: 14, fill: q("sea-hunters"), water: true, color: "#3b4a5c", size: 3.2, speed: 0.2, roam: 18 },
  ];

  return (
    <Canvas camera={{ fov: 60, near: 0.1, far: 4000, position: [0, 8, 16] }} dpr={[1, 2]} gl={{ antialias: true }} aria-label={`Surface of ${planet.name}`}>
      <fog attach="fog" args={["#a9c8e6", 45, 190]} />
      <Daylight planet={planet} system={system} lat={lat} lon={lon} simMinutesRef={simMinutesRef} cloud={weather.cloud} />
      <Terrain terrain={terrain} planet={planet} grassFill={q("grasses")} forestFill={q("forest")} microbeFill={q("microbes")} />
      <Water planet={planet} algaeFill={q("algae")} microbeFill={q("microbes")} />
      <Vegetation terrain={terrain} seed={seed} forestFill={q("forest")} grassFill={q("grasses")} climate={planet.parameters.climateProfile} />
      {herds.map((h) => h.fill > 0 && <Herd key={h.label} terrain={terrain} seed={seed} spec={h} reducedMotion={reducedMotion} />)}
      <Clouds cloud={weather.cloud} seed={seed} />
      {(weather.raining || weather.snowing) && !reducedMotion && <Precipitation snow={weather.snowing} />}
      <MiracleEffect fx={fx} terrain={terrain} />
      <GroundCamera terrain={terrain} reducedMotion={reducedMotion} />
    </Canvas>
  );
}
