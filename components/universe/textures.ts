"use client";

import * as THREE from "three";
import { generateSurfaceMap } from "@/modules/cosmos/planetSurface";
import { createRng } from "@/modules/universe/rng";
import type { Planet } from "@/modules/universe/types";

const planetCache = new Map<string, THREE.DataTexture>();

/** Build (and cache) a planet texture from the deterministic surface map. */
export function planetTexture(planet: Planet): THREE.DataTexture {
  const key = `${planet.id}:${planet.seed}`;
  const cached = planetCache.get(key);
  if (cached) return cached;
  const map = generateSurfaceMap(planet.seed, planet.parameters, 256, 128);
  // Surface map rows run north->south; DataTexture rows run bottom->top.
  const flipped = new Uint8Array(map.pixels.length);
  const row = map.width * 4;
  for (let j = 0; j < map.height; j++) {
    flipped.set(map.pixels.subarray(j * row, (j + 1) * row), (map.height - 1 - j) * row);
  }
  const texture = new THREE.DataTexture(flipped, map.width, map.height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  planetCache.set(key, texture);
  return texture;
}

let glowTexture: THREE.CanvasTexture | null = null;

/** Soft radial glow used for stars. */
export function getGlowTexture(): THREE.CanvasTexture {
  if (glowTexture) return glowTexture;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.15, "rgba(255,255,255,0.65)");
  g.addColorStop(0.4, "rgba(255,255,255,0.16)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowTexture = new THREE.CanvasTexture(canvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

/** Cloudy nebula texture composed of seeded overlapping soft blobs. */
export function nebulaTexture(seed: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rng = createRng(seed);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 26; i++) {
    const x = size / 2 + rng.range(-70, 70);
    const y = size / 2 + rng.range(-70, 70);
    const r = rng.range(30, 110);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = rng.range(0.04, 0.12);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
