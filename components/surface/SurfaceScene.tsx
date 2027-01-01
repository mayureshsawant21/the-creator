"use client";

import { OrbitControls, Sky, Stars } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import {
  CHUNK,
  CHUNK_SEGMENTS,
  chunkOf,
  chunkScatter,
  chunksAround,
  createWorldTerrain,
  type WorldTerrain,
} from "@/modules/cosmos/localTerrain";
import { PALETTES, type Rgb, type SurfaceMap } from "@/modules/cosmos/planetSurface";
import { spinAngle } from "@/modules/cosmos/layout";
import type { MiracleKind } from "@/modules/creator/commands";
import type { SpeciesArchetype } from "@/modules/life/archetypes";
import { createRng } from "@/modules/universe/rng";
import type { Planet, StarSystem } from "@/modules/universe/types";

/**
 * Ground-level view of a planet: terrain from the planet's own surface map,
 * built in chunks around the viewer so the whole world can be walked or flown
 * over; its sea; its star's light moving with the planet's rotation; local
 * weather; the life the simulation says lives there; and miracles.
 */

export interface SurfaceWeather {
  cloud: number;
  raining: boolean;
  snowing: boolean;
  flood: boolean;
  drought: boolean;
  aurora: boolean;
  rainbow: boolean;
}

export type MiracleFx = { kind: MiracleKind | "life"; at: number } | null;

/** Shared, mutable view state: where the viewer looks, and any camera shake. */
interface View {
  target: THREE.Vector3;
  forward: THREE.Vector3;
  shakeUntil: number;
  shakeStrength: number;
}

interface SceneProps {
  planet: Planet;
  system: StarSystem;
  map: SurfaceMap;
  /** Landing point: the scene origin. */
  lat: number;
  lon: number;
  fills: Partial<Record<SpeciesArchetype, number>>;
  weather: SurfaceWeather;
  simMinutesRef: MutableRefObject<() => number>;
  fx: MiracleFx;
  reducedMotion: boolean;
  /** Held movement keys, from the keyboard or the on-screen pad. */
  inputRef: MutableRefObject<Set<string>>;
  flying: boolean;
  /** Called when the viewer moves into a new chunk, with their latitude/longitude. */
  onMove: (lat: number, lon: number) => void;
}

const SAND: Rgb = [196, 182, 136];
const LUSH: Rgb = [46, 112, 44];
const DRY: Rgb = [168, 146, 92];
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
const toColor = (c: Rgb) => new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255);
const keyOf = (i: number, j: number) => `${i}:${j}`;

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

// ---------------------------------------------------------------- terrain

type Colorizer = (h: number) => Rgb;

function makeColorizer(climate: Planet["parameters"]["climateProfile"], terrain: WorldTerrain, grass: number, forest: number, microbes: number, drought: boolean): Colorizer {
  const palette = PALETTES[climate];
  const green = Math.min(1, grass * 1.2 + forest * 0.6);
  let lowland = mixRgb(palette.lowland, LUSH, green);
  if (drought) lowland = mixRgb(lowland, DRY, 0.6);
  const shore = mixRgb(SAND, [70, 120, 96], microbes * 0.35);
  return (h) => {
    if (h < -0.4) return mixRgb(mixRgb(SAND, palette.deepWater, 0.35), palette.deepWater, Math.min(1, -h / 10));
    if (h < 1.0) return shore;
    const k = h / terrain.peakHeight;
    return k < 0.55 ? mixRgb(lowland, palette.highland, k / 0.55) : mixRgb(palette.highland, palette.peak, (k - 0.55) / 0.45);
  };
}

function buildTile(terrain: WorldTerrain, ci: number, cj: number) {
  const g = new THREE.PlaneGeometry(CHUNK, CHUNK, CHUNK_SEGMENTS, CHUNK_SEGMENTS);
  g.rotateX(-Math.PI / 2);
  g.translate(CHUNK / 2, 0, CHUNK / 2);
  const pos = g.attributes.position!;
  const x0 = ci * CHUNK;
  const z0 = cj * CHUNK;
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrain.heightAt(x0 + pos.getX(i), z0 + pos.getZ(i)));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g);
  mesh.position.set(x0, 0, z0);
  return mesh;
}

function paintTile(mesh: THREE.Mesh, colorize: Colorizer) {
  const g = mesh.geometry;
  const pos = g.attributes.position!;
  const col = g.attributes.color as THREE.BufferAttribute;
  const x0 = mesh.position.x;
  const z0 = mesh.position.z;
  for (let i = 0; i < pos.count; i++) {
    const c = colorize(pos.getY(i));
    const x = x0 + pos.getX(i);
    const z = z0 + pos.getZ(i);
    const v = 0.92 + ((Math.sin(x * 1.7) * Math.cos(z * 1.3) + 1) / 2) * 0.12;
    col.setXYZ(i, (c[0] / 255) * v, (c[1] / 255) * v, (c[2] / 255) * v);
  }
  col.needsUpdate = true;
}

/** Terrain tiles around the viewer, created and dropped as they move. */
function TerrainTiles({ terrain, colorize, viewRef }: { terrain: WorldTerrain; colorize: Colorizer; viewRef: MutableRefObject<View> }) {
  const group = useRef<THREE.Group>(null);
  const tiles = useRef(new Map<string, THREE.Mesh>());
  const current = useRef("");
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), []);
  const colorRef = useRef(colorize);

  useEffect(() => {
    colorRef.current = colorize;
    for (const m of tiles.current.values()) paintTile(m, colorize);
  }, [colorize]);

  useEffect(() => {
    const map = tiles.current;
    return () => {
      for (const m of map.values()) m.geometry.dispose();
      map.clear();
      current.current = "";
      material.dispose();
    };
  }, [terrain, material]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const ci = chunkOf(viewRef.current.target.x);
    const cj = chunkOf(viewRef.current.target.z);
    const key = keyOf(ci, cj);
    if (key === current.current) return;
    current.current = key;
    const want = new Set<string>();
    for (const [i, j] of chunksAround(ci, cj)) {
      const k = keyOf(i, j);
      want.add(k);
      if (!tiles.current.has(k)) {
        const m = buildTile(terrain, i, j);
        m.material = material;
        m.receiveShadow = true;
        paintTile(m, colorRef.current);
        tiles.current.set(k, m);
        g.add(m);
      }
    }
    for (const [k, m] of tiles.current) {
      if (want.has(k)) continue;
      g.remove(m);
      m.geometry.dispose();
      tiles.current.delete(k);
    }
  });

  return <group ref={group} />;
}

// ---------------------------------------------------------------- water

function Water({ planet, algaeFill, microbeFill, flood, viewRef }: { planet: Planet; algaeFill: number; microbeFill: number; flood: boolean; viewRef: MutableRefObject<View> }) {
  const mesh = useRef<THREE.Mesh>(null);
  const level = useRef(0);
  const palette = PALETTES[planet.parameters.climateProfile];
  const color = useMemo(() => toColor(mixRgb(mixRgb(palette.shallowWater, [30, 120, 100], algaeFill * 0.6), [40, 130, 120], microbeFill * 0.15)), [palette, algaeFill, microbeFill]);
  const frozen = planet.parameters.climateProfile === "frozen";
  useFrame(({ clock }, delta) => {
    if (!mesh.current) return;
    level.current += ((flood ? 3.2 : 0) - level.current) * Math.min(1, delta * 0.4);
    mesh.current.position.set(viewRef.current.target.x, level.current + Math.sin(clock.elapsedTime * 0.6) * 0.05, viewRef.current.target.z);
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[2400, 2400]} />
      <meshStandardMaterial color={frozen ? "#c9dcea" : color} transparent opacity={frozen ? 0.95 : 0.84} roughness={frozen ? 0.6 : 0.12} metalness={0.15} />
    </mesh>
  );
}

// ---------------------------------------------------------------- vegetation and animals

const dummy = new THREE.Object3D();

/** Trees and grass: which spots are filled follows the simulated population, and each spot is fixed in the world. */
function Vegetation({ terrain, forestFill, grassFill, climate, viewRef }: { terrain: WorldTerrain; forestFill: number; grassFill: number; climate: Planet["parameters"]["climateProfile"]; viewRef: MutableRefObject<View> }) {
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  const grass = useRef<THREE.InstancedMesh>(null);
  const current = useRef("");
  const cache = useRef(new Map<string, { trees: [number, number, number, number][]; grass: [number, number, number, number][] }>());
  const TREES = 60;
  const GRASS = 90;
  const cap = (CHUNK_RADIUS_COUNT * TREES) | 0;
  const gcap = (CHUNK_RADIUS_COUNT * GRASS) | 0;

  useEffect(() => {
    current.current = "";
  }, [forestFill, grassFill, terrain]);
  useEffect(() => {
    const map = cache.current;
    return () => map.clear();
  }, [terrain]);

  useFrame(() => {
    const ci = chunkOf(viewRef.current.target.x);
    const cj = chunkOf(viewRef.current.target.z);
    const key = keyOf(ci, cj);
    if (key === current.current) return;
    current.current = key;
    const treeShare = Math.min(1, forestFill * 1.1);
    const grassShare = Math.min(1, grassFill * 1.1);
    let t = 0;
    let gi = 0;
    const alive = new Set<string>();
    for (const [i, j] of chunksAround(ci, cj)) {
      const k = keyOf(i, j);
      alive.add(k);
      let entry = cache.current.get(k);
      if (!entry) {
        const withHeight = (list: [number, number, number][], lo: number, hi: number) =>
          list.map(([x, z, r]) => [x, z, r, terrain.heightAt(x, z)] as [number, number, number, number]).filter(([, , , h]) => h > lo && h < hi);
        entry = {
          trees: withHeight(chunkScatter(terrain.seed, "trees", i, j, TREES), 1.2, terrain.peakHeight * 0.62),
          grass: withHeight(chunkScatter(terrain.seed, "grass", i, j, GRASS), 0.9, terrain.peakHeight * 0.75),
        };
        cache.current.set(k, entry);
      }
      for (const [x, z, r, h] of entry.trees) {
        if (r >= treeShare || t >= cap) continue;
        const s = 0.7 + ((r * 7.31) % 1) * 0.9;
        dummy.position.set(x, h + 1.1 * s, z);
        dummy.scale.set(s, s, s);
        dummy.rotation.set(0, r * 40, 0);
        dummy.updateMatrix();
        trunks.current?.setMatrixAt(t, dummy.matrix);
        dummy.position.set(x, h + 3.2 * s, z);
        dummy.updateMatrix();
        crowns.current?.setMatrixAt(t, dummy.matrix);
        t++;
      }
      for (const [x, z, r, h] of entry.grass) {
        if (r >= grassShare || gi >= gcap) continue;
        const s = 0.5 + ((r * 5.17) % 1) * 0.8;
        dummy.position.set(x, h + 0.25, z);
        dummy.scale.set(s, s * (0.8 + r), s);
        dummy.rotation.set(0, r * 40, 0);
        dummy.updateMatrix();
        grass.current?.setMatrixAt(gi, dummy.matrix);
        gi++;
      }
    }
    for (const k of cache.current.keys()) if (!alive.has(k)) cache.current.delete(k);
    for (const [m, n] of [
      [trunks.current, t],
      [crowns.current, t],
      [grass.current, gi],
    ] as const) {
      if (!m) continue;
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
  });

  const crownColor = climate === "tropical" ? "#1f5e2a" : climate === "arid" ? "#6f7a3a" : "#2d6b34";
  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, cap]} frustumCulled={false}>
        <cylinderGeometry args={[0.18, 0.28, 2.2, 6]} />
        <meshStandardMaterial color="#5a4030" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, cap]} frustumCulled={false}>
        <coneGeometry args={[1.3, 3.6, 7]} />
        <meshStandardMaterial color={crownColor} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={grass} args={[undefined, undefined, gcap]} frustumCulled={false}>
        <coneGeometry args={[0.35, 0.6, 4]} />
        <meshStandardMaterial color="#5c9a3c" roughness={1} />
      </instancedMesh>
    </>
  );
}

const CHUNK_RADIUS_COUNT = chunksAround(0, 0).length;

interface HerdSpec {
  label: string;
  /** Candidate spots per chunk. */
  perChunk: number;
  fill: number;
  water: boolean;
  color: string;
  size: number;
  speed: number;
  roam: number;
}

/** Animals wander around fixed home spots; how many spots are occupied follows the simulation. */
function Herd({ terrain, spec, reducedMotion, viewRef }: { terrain: WorldTerrain; spec: HerdSpec; reducedMotion: boolean; viewRef: MutableRefObject<View> }) {
  const body = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  const homes = useRef<[number, number, number][]>([]);
  const current = useRef("");
  const fwd = useMemo(() => new THREE.Vector3(), []);
  const cap = Math.ceil(CHUNK_RADIUS_COUNT * spec.perChunk);

  useEffect(() => {
    current.current = "";
  }, [spec.fill, terrain]);

  useFrame(({ clock }) => {
    const ci = chunkOf(viewRef.current.target.x);
    const cj = chunkOf(viewRef.current.target.z);
    const key = keyOf(ci, cj);
    if (key !== current.current) {
      current.current = key;
      const share = Math.min(1, spec.fill * 1.15);
      const list: [number, number, number][] = [];
      for (const [i, j] of chunksAround(ci, cj)) {
        for (const [x, z, r] of chunkScatter(terrain.seed, `herd-${spec.label}`, i, j, Math.ceil(spec.perChunk))) {
          if (r >= share * (spec.perChunk / Math.ceil(spec.perChunk)) || list.length >= cap) continue;
          const h = terrain.heightAt(x, z);
          if (spec.water ? h < -1.6 : h > 1.2 && h < terrain.peakHeight * 0.6) list.push([x, z, r]);
        }
      }
      homes.current = list;
    }
    const t = reducedMotion ? 0 : clock.elapsedTime;
    const list = homes.current;
    for (let i = 0; i < list.length; i++) {
      const [hx, hz, r] = list[i]!;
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
      m.count = list.length;
      m.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh ref={body} args={[undefined, undefined, Math.max(1, cap)]} frustumCulled={false}>
        {spec.water ? <sphereGeometry args={[0.5, 10, 8]} /> : <boxGeometry args={[0.7, 0.6, 1.3]} />}
        <meshStandardMaterial color={spec.color} roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, Math.max(1, cap)]} frustumCulled={false}>
        {spec.water ? <coneGeometry args={[0.35, 0.7, 6]} /> : <boxGeometry args={[0.6, 0.6, 0.7]} />}
        <meshStandardMaterial color={spec.color} roughness={0.8} />
      </instancedMesh>
    </>
  );
}

// ---------------------------------------------------------------- sky

const CLOUD_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const CLOUD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uCover;
uniform float uDay;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec2 uCenter;
varying vec3 vWorld;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; }
  return s;
}
void main() {
  vec2 p = vWorld.xz * 0.0045 + vec2(uTime * 0.012, uTime * 0.005);
  float n = fbm(p);
  float c = smoothstep(1.0 - uCover, 1.0 - uCover + 0.3, n);
  float d = length(vWorld.xz - uCenter);
  float fade = 1.0 - smoothstep(500.0, 1300.0, d);
  float alpha = c * fade * mix(0.55, 0.92, uDay);
  if (alpha < 0.01) discard;
  vec3 col = mix(uLit, uShade, clamp(c * 0.5 + uCover * 0.45, 0.0, 1.0));
  col *= mix(0.12, 1.0, uDay);
  gl_FragColor = vec4(col, alpha);
}`;

/** A soft, moving cloud layer lit by the star (it replaces solid cloud shapes). */
function CloudLayer({ cover, dayRef, storm }: { cover: number; dayRef: MutableRefObject<number>; storm: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uCover: { value: 0.3 },
          uDay: { value: 1 },
          uLit: { value: new THREE.Color("#ffffff") },
          uShade: { value: new THREE.Color("#8d95a3") },
          uCenter: { value: new THREE.Vector2() },
        },
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock, camera }) => {
    if (!mesh.current) return;
    const u = (mesh.current.material as THREE.ShaderMaterial).uniforms;
    u.uTime!.value = clock.elapsedTime;
    u.uCover!.value += (0.12 + cover * 0.72 - u.uCover!.value) * 0.02;
    u.uDay!.value = dayRef.current;
    (u.uShade!.value as THREE.Color).set(storm ? "#545b66" : "#8d95a3");
    (u.uCenter!.value as THREE.Vector2).set(camera.position.x, camera.position.z);
    mesh.current.position.set(camera.position.x, 130, camera.position.z);
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} material={material} frustumCulled={false}>
      <planeGeometry args={[3000, 3000]} />
    </mesh>
  );
}

const AURORA_FRAG = /* glsl */ `
uniform float uTime;
uniform float uNight;
varying vec2 vUv;
float hash(float n) { return fract(sin(n) * 43758.5453); }
float noise(float x) { float i = floor(x); float f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  float x = vUv.x * 14.0;
  float wave = noise(x + uTime * 0.25) * 0.5 + noise(x * 2.3 - uTime * 0.4) * 0.5;
  float band = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35 + wave * 0.5, 1.0, vUv.y));
  float rays = 0.6 + 0.4 * noise(vUv.x * 160.0 + uTime);
  vec3 col = mix(vec3(0.15, 1.0, 0.55), vec3(0.65, 0.3, 1.0), smoothstep(0.35, 0.9, vUv.y));
  gl_FragColor = vec4(col, band * rays * uNight * 0.75);
}`;

function Aurora({ dayRef }: { dayRef: MutableRefObject<number> }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: AURORA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock, camera }) => {
    if (!mesh.current) return;
    const u = (mesh.current.material as THREE.ShaderMaterial).uniforms;
    u.uTime!.value = clock.elapsedTime;
    u.uNight!.value = Math.max(0.15, 1 - dayRef.current * 1.4);
    mesh.current.position.set(camera.position.x, 120, camera.position.z);
  });
  return (
    <mesh ref={mesh} material={material} frustumCulled={false} rotation={[0, Math.PI * 0.75, 0]}>
      <cylinderGeometry args={[650, 650, 320, 96, 1, true, 0, Math.PI * 1.3]} />
    </mesh>
  );
}

const RAINBOW = ["#ff3b3b", "#ff9a2e", "#ffe83a", "#4de35a", "#3aa0ff", "#5b4dff", "#b14dff"];

function Rainbow({ sunDir, dayRef }: { sunDir: THREE.Vector3; dayRef: MutableRefObject<number> }) {
  const group = useRef<THREE.Group>(null);
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useFrame(({ camera }) => {
    const g = group.current;
    if (!g) return;
    // A rainbow stands opposite the star.
    const away = new THREE.Vector3(-sunDir.x, 0, -sunDir.z);
    if (away.lengthSq() < 1e-4) away.set(0, 0, -1);
    away.normalize();
    g.position.set(camera.position.x + away.x * 520, camera.position.y - 40, camera.position.z + away.z * 520);
    g.lookAt(camera.position.x, camera.position.y - 40, camera.position.z);
    const k = Math.max(0, Math.min(1, dayRef.current * 1.5 - 0.2)) * 0.55;
    for (const m of mats.current) if (m) m.opacity = k;
  });
  return (
    <group ref={group}>
      {RAINBOW.map((c, i) => (
        <mesh key={c}>
          <torusGeometry args={[300 - i * 7, 3.6, 8, 96, Math.PI]} />
          <meshBasicMaterial ref={(m) => void (mats.current[i] = m)} color={c} transparent opacity={0.5} depthWrite={false} fog={false} />
        </mesh>
      ))}
    </group>
  );
}

const DAY_FOG = new THREE.Color("#a9c8e6");
const NIGHT_FOG = new THREE.Color("#05070f");
const STORM_FOG = new THREE.Color("#6e7684");
const DUST_FOG = new THREE.Color("#c9ac7c");

/** The star's light, sky and fog, all driven by the planet's rotation. */
function Daylight({
  planet,
  system,
  viewRef,
  terrain,
  simMinutesRef,
  weather,
  dayRef,
  sunDir,
  flying,
}: {
  planet: Planet;
  system: StarSystem;
  viewRef: MutableRefObject<View>;
  terrain: WorldTerrain;
  simMinutesRef: MutableRefObject<() => number>;
  weather: SurfaceWeather;
  dayRef: MutableRefObject<number>;
  sunDir: THREE.Vector3;
  flying: boolean;
}) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sky = useRef<THREE.Mesh>(null);
  const stars = useRef<THREE.Points>(null);
  const disc = useRef<THREE.Mesh>(null);
  const starColor = useMemo(() => new THREE.Color(system.star.color), [system.star.color]);
  const fog = useMemo(() => new THREE.Color(), []);

  useFrame(({ camera, scene }) => {
    const { lat, lon } = terrain.toLatLon(viewRef.current.target.x, viewRef.current.target.z);
    sunDirection(planet, lat, lon, simMinutesRef.current(), sunDir);
    const day = THREE.MathUtils.smoothstep(sunDir.y, -0.12, 0.2);
    dayRef.current = day;
    const cloud = weather.cloud;
    if (sun.current) {
      sun.current.position.copy(sunDir).multiplyScalar(200).add(camera.position);
      sun.current.target.position.copy(camera.position);
      sun.current.target.updateMatrixWorld();
      sun.current.intensity = 2.6 * day * (1 - cloud * 0.55);
    }
    if (hemi.current) hemi.current.intensity = 0.14 + 0.75 * day;
    const uniforms = (sky.current?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    if (uniforms?.sunPosition) uniforms.sunPosition.value.copy(sunDir).multiplyScalar(1000);
    sky.current?.position.copy(camera.position);
    if (stars.current) {
      stars.current.visible = day < 0.6;
      stars.current.position.copy(camera.position);
    }
    if (disc.current) {
      disc.current.position.copy(sunDir).multiplyScalar(900).add(camera.position);
      disc.current.visible = sunDir.y > -0.05 && cloud < 0.9;
    }
    fog.copy(NIGHT_FOG).lerp(DAY_FOG, day).lerp(starColor, 0.12 * day);
    if (cloud > 0.6) fog.lerp(STORM_FOG, (cloud - 0.6) * day);
    if (weather.drought) fog.lerp(DUST_FOG, 0.45 * day);
    const f = scene.fog as THREE.Fog | null;
    if (f) {
      f.color.copy(fog);
      const range = weather.snowing && cloud > 0.95 ? [8, 70] : weather.raining ? [30, 140] : [45, 190];
      const scale = flying ? 1.8 : 1;
      f.near += (range[0]! * scale - f.near) * 0.05;
      f.far += (range[1]! * scale - f.far) * 0.05;
    }
  });

  return (
    <>
      <Sky ref={sky as never} distance={1500} turbidity={weather.drought ? 14 : 6 + weather.cloud * 8} rayleigh={1.2 + weather.cloud} mieCoefficient={0.006} mieDirectionalG={0.85} />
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

/** Falling rain or snow around the viewer. */
function Precipitation({ snow }: { snow: boolean }) {
  const count = snow ? 2600 : 3200;
  const points = useRef<THREE.Points>(null);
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
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ camera, clock }, delta) => {
    if (!points.current) return;
    const pos = points.current.geometry.attributes.position as THREE.BufferAttribute;
    const speed = snow ? 3 : 32;
    const drift = snow ? Math.sin(clock.elapsedTime * 0.7) * 1.5 : 0;
    for (let i = 0; i < count; i++) {
      let y = pos.getY(i) - speed * Math.min(delta, 0.05);
      if (y < -2) y += 42;
      pos.setY(i, y);
      if (snow) pos.setX(i, ((pos.getX(i) + drift * Math.min(delta, 0.05) + 40) % 80) - 40);
    }
    pos.needsUpdate = true;
    points.current.position.set(camera.position.x, camera.position.y - 12, camera.position.z);
  });
  return (
    <points ref={points} geometry={geometry} frustumCulled={false}>
      <pointsMaterial map={snow ? softSprite() : null} color={snow ? "#ffffff" : "#a9c6ff"} size={snow ? 0.3 : 0.045} transparent opacity={snow ? 0.95 : 0.6} depthWrite={false} />
    </points>
  );
}

// ---------------------------------------------------------------- particles

let spriteTexture: THREE.Texture | null = null;
/** A soft round dot, so particles read as flakes, embers and puffs rather than squares. */
function softSprite(): THREE.Texture {
  if (spriteTexture) return spriteTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.75)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  spriteTexture = new THREE.CanvasTexture(c);
  return spriteTexture;
}

// ---------------------------------------------------------------- miracle effects

interface BurstSpec {
  count: number;
  radius: number;
  color: string;
  size: number;
  rise: number;
  height: number;
  duration: number;
  additive?: boolean;
  opacity?: number;
  /** Seconds before the burst appears. */
  delay?: number;
}

/** Particles rising from the ground around an anchor point, fading out over `duration`. */
function Burst({ fx, anchor, terrain, spec, seed }: { fx: NonNullable<MiracleFx>; anchor: MutableRefObject<THREE.Vector3>; terrain: WorldTerrain; spec: BurstSpec; seed: number }) {
  const points = useRef<THREE.Points>(null);
  const placed = useRef(false);
  const geometry = useMemo(() => {
    const rng = createRng(seed);
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(spec.count * 3);
    const extra = new Float32Array(spec.count * 2);
    for (let i = 0; i < spec.count; i++) {
      const r = Math.sqrt(rng.next()) * spec.radius;
      const a = rng.next() * Math.PI * 2;
      p[i * 3] = Math.cos(a) * r;
      p[i * 3 + 1] = rng.next() * spec.height;
      p[i * 3 + 2] = Math.sin(a) * r;
      extra[i * 2 + 1] = 0.5 + rng.next();
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    // x: ground height under the particle (set once the anchor is known), y: speed factor.
    g.setAttribute("extra", new THREE.BufferAttribute(extra, 2));
    return g;
  }, [seed, spec]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((_, delta) => {
    const pts = points.current;
    if (!pts) return;
    const age = (performance.now() - fx.at) / 1000 - (spec.delay ?? 0);
    pts.visible = age >= 0 && age < spec.duration;
    if (!pts.visible) return;
    const a = anchor.current;
    pts.position.copy(a);
    const pos = pts.geometry.attributes.position as THREE.BufferAttribute;
    const extra = pts.geometry.attributes.extra as THREE.BufferAttribute;
    if (!placed.current) {
      placed.current = true;
      for (let i = 0; i < spec.count; i++) {
        const ground = Math.max(0, terrain.heightAt(a.x + pos.getX(i), a.z + pos.getZ(i))) - a.y;
        extra.setX(i, ground);
        pos.setY(i, ground + pos.getY(i));
      }
    }
    const dt = Math.min(delta, 0.05);
    for (let i = 0; i < spec.count; i++) {
      const base = extra.getX(i);
      let y = pos.getY(i) + spec.rise * extra.getY(i) * dt;
      if (y > base + spec.height) y = base;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    const fade = Math.min(1, age / 0.4) * Math.min(1, (spec.duration - age) / Math.min(3, spec.duration * 0.4));
    (pts.material as THREE.PointsMaterial).opacity = (spec.opacity ?? 1) * Math.max(0, fade);
  });
  return (
    <points ref={points} geometry={geometry} visible={false} frustumCulled={false}>
      <pointsMaterial
        map={softSprite()}
        color={spec.color}
        size={spec.size * 1.6}
        transparent
        opacity={0}
        depthWrite={false}
        blending={spec.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending}
      />
    </points>
  );
}

const SPARKLE_COLOR: Partial<Record<MiracleKind | "life", string>> = {
  bloom: "#b6ff9a",
  life: "#b6ff9a",
  abundance: "#ffd27a",
  heal: "#fff3b0",
  revive: "#ffe9a8",
  rain: "#9fd0ff",
  calm: "#ffffff",
  warm: "#ffae5c",
  cool: "#9fe3ff",
  aurora: "#7dffb0",
  rainbow: "#ffffff",
};

/** The visible part of a miracle, placed in front of wherever the viewer is looking. */
function MiracleEffect({ fx, terrain, viewRef, reducedMotion }: { fx: MiracleFx; terrain: WorldTerrain; viewRef: MutableRefObject<View>; reducedMotion: boolean }) {
  const anchor = useRef(new THREE.Vector3());
  const at = fx?.at ?? 0;
  const kind = fx?.kind ?? null;
  const bolt = useRef<THREE.Line>(null);
  const flash = useRef<THREE.PointLight>(null);
  const pillar = useRef<THREE.Mesh>(null);
  const meteor = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const fireLight = useRef<THREE.PointLight>(null);

  useEffect(() => {
    if (!kind) return;
    const ahead = kind === "meteor" ? 110 : kind === "wildfire" ? 45 : 28;
    const { target, forward } = viewRef.current;
    let x = target.x + forward.x * ahead;
    let z = target.z + forward.z * ahead;
    // Fire, quakes and meteors belong on land: look for the nearest land in front of the viewer.
    if (kind === "wildfire" || kind === "earthquake" || kind === "meteor" || kind === "plague") {
      search: for (const d of [ahead, ahead * 0.6, ahead * 1.5, ahead * 0.35, ahead * 2.2]) {
        for (const turn of [0, 0.35, -0.35, 0.8, -0.8, 1.3, -1.3]) {
          const fx2 = forward.x * Math.cos(turn) - forward.z * Math.sin(turn);
          const fz2 = forward.x * Math.sin(turn) + forward.z * Math.cos(turn);
          const cx = target.x + fx2 * d;
          const cz = target.z + fz2 * d;
          if (terrain.heightAt(cx, cz) > 1.2) {
            x = cx;
            z = cz;
            break search;
          }
        }
      }
    }
    anchor.current.set(x, Math.max(0, terrain.heightAt(x, z)), z);
    const shake = { earthquake: [3.5, 0.55], meteor: [2.6, 0.9], lightning: [0.35, 0.12] }[kind as string];
    if (shake && !reducedMotion) {
      viewRef.current.shakeUntil = performance.now() + (kind === "meteor" ? 1500 + shake[0]! * 1000 : shake[0]! * 1000);
      viewRef.current.shakeStrength = shake[1]!;
    }
  }, [at, kind, terrain, viewRef, reducedMotion]);

  const boltGeometry = useMemo(() => {
    const rng = createRng(Math.round(at) + 7);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const k = i / 16;
      const j = i && i < 16 ? 1 : 0;
      pts.push(new THREE.Vector3(j * rng.range(-3, 3), 110 * (1 - k), j * rng.range(-3, 3)));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [at]);
  useEffect(() => () => boltGeometry.dispose(), [boltGeometry]);

  useFrame(() => {
    const age = fx ? (performance.now() - fx.at) / 1000 : 99;
    const isBolt = kind === "lightning";
    if (bolt.current) {
      bolt.current.visible = isBolt && age < 0.45 && Math.floor(age * 20) % 3 !== 1;
      bolt.current.position.copy(anchor.current);
    }
    if (pillar.current) {
      const show = (kind === "heal" || kind === "revive" || kind === "life") && age < 4;
      pillar.current.visible = show;
      if (show) {
        pillar.current.position.set(anchor.current.x, anchor.current.y + 60, anchor.current.z);
        (pillar.current.material as THREE.MeshBasicMaterial).opacity = 0.35 * Math.min(1, age * 2) * Math.max(0, 1 - age / 4);
      }
    }
    // Meteor: falls for 1.5 s, then strikes.
    const fall = 1.5;
    if (meteor.current) {
      const show = kind === "meteor" && age < fall;
      meteor.current.visible = show;
      if (show) {
        const k = age / fall;
        meteor.current.position.set(anchor.current.x - 260 * (1 - k), anchor.current.y + 320 * (1 - k), anchor.current.z - 120 * (1 - k));
      }
    }
    if (ring.current) {
      const t = age - fall;
      const show = kind === "meteor" && t > 0 && t < 2.5;
      ring.current.visible = show;
      if (show) {
        ring.current.position.set(anchor.current.x, anchor.current.y + 1, anchor.current.z);
        ring.current.scale.setScalar(1 + t * 60);
        (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t / 2.5);
      }
    }
    if (flash.current) {
      let intensity = 0;
      if (isBolt && age < 0.5) intensity = 7 * (1 - age / 0.5);
      if (kind === "meteor" && age > fall && age < fall + 1.2) intensity = 14 * (1 - (age - fall) / 1.2);
      if (kind === "meteor" && age < fall) intensity = 3;
      flash.current.intensity = intensity;
      if (kind === "meteor" && age < fall && meteor.current) flash.current.position.copy(meteor.current.position);
      else flash.current.position.set(anchor.current.x, anchor.current.y + 50, anchor.current.z);
    }
    if (fireLight.current) {
      const on = kind === "wildfire" && age < 12;
      fireLight.current.intensity = on ? (4 + Math.sin(age * 23) * 1.2 + Math.sin(age * 7) * 0.8) * Math.min(1, (12 - age) / 3) : 0;
      fireLight.current.position.set(anchor.current.x, anchor.current.y + 6, anchor.current.z);
    }
  });

  if (!fx) return null;
  const seed = Math.round(fx.at);
  const bursts: BurstSpec[] = [];
  switch (fx.kind) {
    case "wildfire":
      bursts.push({ count: 900, radius: 28, color: "#ff7a1a", size: 0.9, rise: 4, height: 7, duration: 12 });
      bursts.push({ count: 500, radius: 28, color: "#ffd04a", size: 0.5, rise: 6, height: 4, duration: 12 });
      bursts.push({ count: 400, radius: 30, color: "#3b3836", size: 3.2, rise: 3, height: 40, duration: 14, additive: false, opacity: 0.55 });
      break;
    case "meteor":
      bursts.push({ count: 600, radius: 40, color: "#ffab4a", size: 1.2, rise: 14, height: 30, duration: 4, delay: 1.5 });
      bursts.push({ count: 500, radius: 55, color: "#5a4a3c", size: 4, rise: 5, height: 60, duration: 9, delay: 1.6, additive: false, opacity: 0.6 });
      break;
    case "earthquake":
      bursts.push({ count: 500, radius: 45, color: "#8d7a62", size: 1.6, rise: 1.5, height: 4, duration: 5, additive: false, opacity: 0.6 });
      break;
    case "plague":
      bursts.push({ count: 700, radius: 40, color: "#8fbf4a", size: 1.4, rise: 0.8, height: 8, duration: 7, opacity: 0.45 });
      break;
    case "flood":
    case "blizzard":
    case "drought":
    case "lightning":
      break;
    default:
      bursts.push({ count: 900, radius: 40, color: SPARKLE_COLOR[fx.kind] ?? "#ffffff", size: 0.35, rise: 4, height: 6, duration: 3.5 });
  }

  return (
    <>
      {bursts.map((b, i) => (
        <Burst key={`${seed}-${i}`} fx={fx} anchor={anchor} terrain={terrain} spec={b} seed={seed + i * 31} />
      ))}
      {/* @ts-expect-error - R3F's <line> maps to THREE.Line, not the SVG element. */}
      <line ref={bolt} geometry={boltGeometry} visible={false}>
        <lineBasicMaterial color="#e9f0ff" toneMapped={false} />
      </line>
      <mesh ref={pillar} visible={false}>
        <cylinderGeometry args={[6, 10, 120, 24, 1, true]} />
        <meshBasicMaterial color="#fff2b8" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={meteor} visible={false}>
        <sphereGeometry args={[4, 16, 12]} />
        <meshBasicMaterial color="#ffd9a0" toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={ring} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.9, 1, 64]} />
        <meshBasicMaterial color="#ffd6a0" transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <pointLight ref={flash} color="#dfe8ff" intensity={0} distance={0} decay={0} />
      <pointLight ref={fireLight} color="#ff8a3a" intensity={0} distance={120} decay={1} />
    </>
  );
}

// ---------------------------------------------------------------- camera

/** Orbit-and-walk (or fly) camera that never sinks below the ground or the sea, anywhere on the planet. */
function GroundCamera({
  terrain,
  viewRef,
  inputRef,
  flying,
  reducedMotion,
  onMove,
}: {
  terrain: WorldTerrain;
  viewRef: MutableRefObject<View>;
  inputRef: MutableRefObject<Set<string>>;
  flying: boolean;
  reducedMotion: boolean;
  onMove: (lat: number, lon: number) => void;
}) {
  const controls = useRef<OrbitControlsImpl>(null);
  const get = useThree((s) => s.get);
  const v = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const shake = useMemo(() => new THREE.Vector3(), []);
  const altitude = useRef(1.6);
  const lastChunk = useRef("");

  useEffect(() => {
    const y = Math.max(terrain.originHeight, 0) + 1.8;
    const { camera } = get();
    camera.position.set(0, y + 3.5, 16);
    controls.current?.target.set(0, y, 0);
    viewRef.current.target.set(0, y, 0);
    lastChunk.current = "";
  }, [get, terrain, viewRef]);

  useEffect(() => {
    altitude.current = flying ? Math.max(altitude.current, 30) : 1.6;
  }, [flying]);

  useEffect(() => {
    const keys = inputRef.current;
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      keys.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const clear = () => keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [inputRef]);

  useFrame(({ camera }, delta) => {
    const c = controls.current;
    if (!c) return;
    camera.position.sub(shake);
    shake.set(0, 0, 0);
    const dt = Math.min(delta, 0.05);
    const k = inputRef.current;
    const f = (k.has("w") || k.has("arrowup") ? 1 : 0) - (k.has("s") || k.has("arrowdown") ? 1 : 0);
    const r = (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0);
    const upDown = (k.has("e") || k.has("pageup") ? 1 : 0) - (k.has("q") || k.has("pagedown") ? 1 : 0);
    if (f || r) {
      const fast = k.has("shift");
      const speed = (flying ? (fast ? 160 : 55) : fast ? 40 : 14) * dt;
      v.copy(c.target).sub(camera.position).setY(0);
      if (v.lengthSq() < 1e-6) v.set(0, 0, -1);
      v.normalize();
      right.set(-v.z, 0, v.x);
      v.multiplyScalar(f * speed).add(right.multiplyScalar(r * speed));
      camera.position.add(v);
      c.target.add(v);
    }
    if (flying && upDown) altitude.current = THREE.MathUtils.clamp(altitude.current + upDown * (k.has("shift") ? 60 : 25) * dt, 3, 220);
    // Stay away from the poles, where the map converges.
    const [zMin, zMax] = terrain.zLimits;
    const dz = THREE.MathUtils.clamp(c.target.z, zMin + 20, zMax - 20) - c.target.z;
    c.target.z += dz;
    camera.position.z += dz;
    // Keep the point of view on the ground (or floating on the sea), or at flying height.
    const ground = Math.max(terrain.heightAt(c.target.x, c.target.z), 0);
    const wanted = ground + (flying ? altitude.current : 1.6);
    const lift = wanted - c.target.y;
    const ease = Math.min(1, dt * (flying ? 3 : 6));
    c.target.y += lift * ease;
    camera.position.y += lift * ease;
    const floor = Math.max(terrain.heightAt(camera.position.x, camera.position.z), 0) + 0.7;
    if (camera.position.y < floor) camera.position.y = floor;
    c.update();
    viewRef.current.target.copy(c.target);
    viewRef.current.forward.copy(c.target).sub(camera.position).setY(0);
    if (viewRef.current.forward.lengthSq() < 1e-6) viewRef.current.forward.set(0, 0, -1);
    viewRef.current.forward.normalize();
    // Camera shake from earthquakes and meteors.
    const now = performance.now();
    if (now < viewRef.current.shakeUntil) {
      const s = viewRef.current.shakeStrength * Math.min(1, (viewRef.current.shakeUntil - now) / 800);
      shake.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s * 0.6, (Math.random() - 0.5) * s);
      camera.position.add(shake);
    }
    const key = `${chunkOf(c.target.x)}:${chunkOf(c.target.z)}`;
    if (key !== lastChunk.current) {
      lastChunk.current = key;
      const { lat, lon } = terrain.toLatLon(c.target.x, c.target.z);
      onMove(lat, lon);
    }
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.1}
      minDistance={1.2}
      maxDistance={flying ? 400 : 140}
      maxPolarAngle={Math.PI * 0.53}
      screenSpacePanning={false}
      zoomSpeed={1.1}
    />
  );
}

// ---------------------------------------------------------------- scene

export default function SurfaceScene({ planet, system, map, lat, lon, fills, weather, simMinutesRef, fx, reducedMotion, inputRef, flying, onMove }: SceneProps) {
  // Depend only on what shapes the ground, so live updates to the universe do not rebuild it (or move the viewer).
  const climate = planet.parameters.climateProfile;
  const terrain = useMemo(() => createWorldTerrain(planet.seed, climate, map, lat, lon), [planet.seed, climate, map, lat, lon]);
  const view = useRef<View>({ target: new THREE.Vector3(), forward: new THREE.Vector3(0, 0, -1), shakeUntil: 0, shakeStrength: 0 });
  const dayRef = useRef(1);
  const sunDir = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  // Round fills so the scene rebuilds only when populations change visibly.
  const q = (a: SpeciesArchetype) => Math.round((fills[a] ?? 0) * 40) / 40;
  const grass = q("grasses");
  const forest = q("forest");
  const microbes = q("microbes");
  const colorize = useMemo(() => makeColorizer(climate, terrain, grass, forest, microbes, weather.drought), [climate, terrain, grass, forest, microbes, weather.drought]);
  const herds: HerdSpec[] = [
    { label: "grazers", perChunk: 3, fill: q("grazers"), water: false, color: "#8a6a48", size: 1.1, speed: 0.12, roam: 6 },
    { label: "predators", perChunk: 0.6, fill: q("predators"), water: false, color: "#4d4a50", size: 1.0, speed: 0.3, roam: 14 },
    { label: "fish", perChunk: 4.5, fill: q("fish"), water: true, color: "#e0903c", size: 0.55, speed: 0.6, roam: 4 },
    { label: "sea-hunters", perChunk: 0.3, fill: q("sea-hunters"), water: true, color: "#3b4a5c", size: 3.2, speed: 0.2, roam: 18 },
  ];
  const storm = weather.cloud > 0.8 || weather.snowing;

  return (
    <Canvas camera={{ fov: 60, near: 0.1, far: 4000, position: [0, 8, 16] }} dpr={[1, 2]} gl={{ antialias: true }} aria-label={`Surface of ${planet.name}`}>
      <fog attach="fog" args={["#a9c8e6", 45, 190]} />
      <Daylight planet={planet} system={system} viewRef={view} terrain={terrain} simMinutesRef={simMinutesRef} weather={weather} dayRef={dayRef} sunDir={sunDir} flying={flying} />
      <CloudLayer cover={weather.cloud} dayRef={dayRef} storm={storm} />
      {weather.aurora && <Aurora dayRef={dayRef} />}
      {weather.rainbow && <Rainbow sunDir={sunDir} dayRef={dayRef} />}
      <TerrainTiles terrain={terrain} colorize={colorize} viewRef={view} />
      <Water planet={planet} algaeFill={q("algae")} microbeFill={microbes} flood={weather.flood} viewRef={view} />
      <Vegetation terrain={terrain} forestFill={forest} grassFill={grass} climate={planet.parameters.climateProfile} viewRef={view} />
      {herds.map((h) => h.fill > 0 && <Herd key={h.label} terrain={terrain} spec={h} reducedMotion={reducedMotion} viewRef={view} />)}
      {(weather.raining || weather.snowing) && !reducedMotion && <Precipitation key={weather.snowing ? "snow" : "rain"} snow={weather.snowing} />}
      <MiracleEffect fx={fx} terrain={terrain} viewRef={view} reducedMotion={reducedMotion} />
      <GroundCamera terrain={terrain} viewRef={view} inputRef={inputRef} flying={flying} reducedMotion={reducedMotion} onMove={onMove} />
    </Canvas>
  );
}
