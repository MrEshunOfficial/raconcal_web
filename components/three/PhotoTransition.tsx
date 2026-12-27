"use client";

import { useEffect, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

// Draws the current photo in WebGL. Changing `index` sweeps the next one in as a run
// of ceiling-panel slats, and the pointer leaves a small ripple on the surface.

export type Pointer = { x: number; y: number; inside: boolean };

type Props = {
  images: string[];
  index: number;
  direction: number;
  pointer: RefObject<Pointer>;
  active: boolean;
};

const DURATION = 1.2;

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uFrom;
  uniform sampler2D uTo;
  uniform float uFromAspect;
  uniform float uToAspect;
  uniform float uAspect;
  uniform float uProgress;
  uniform float uDirection;
  uniform float uTime;
  uniform float uHover;
  uniform vec2 uPointer;
  varying vec2 vUv;

  // object-fit: cover
  vec2 cover(vec2 uv, float image, float zoom) {
    vec2 scale = vec2(min(uAspect / image, 1.0), min(image / uAspect, 1.0));
    return (uv - 0.5) * scale / zoom + 0.5;
  }

  void main() {
    vec2 away = (vUv - uPointer) * vec2(uAspect, 1.0);
    float dist = length(away);
    float ripple = sin(dist * 38.0 - uTime * 5.0) * exp(-dist * 7.0) * uHover;
    vec2 uv = vUv + (away / max(dist, 0.001)) * ripple * 0.008;

    const float SLATS = 7.0;
    float slat = floor(vUv.x * SLATS);
    float order = uDirection > 0.0 ? slat : SLATS - 1.0 - slat;
    float local = clamp(uProgress * 1.6 - order / SLATS * 0.6, 0.0, 1.0);
    local = local * local * (3.0 - 2.0 * local);

    float edge = uDirection > 0.0 ? fract(vUv.x * SLATS) : 1.0 - fract(vUv.x * SLATS);
    float shown = step(edge, local);
    float bend = sin(local * 3.14159);

    vec4 from = texture2D(uFrom, cover(uv + vec2(-uDirection * local * 0.08, 0.0), uFromAspect, 1.0));
    vec4 to = texture2D(uTo, cover(uv + vec2(uDirection * (1.0 - local) * 0.08, 0.0), uToAspect, 1.0 + (1.0 - local) * 0.12));
    vec4 color = mix(from, to, shown);
    // light catching the leading edge of each slat
    color.rgb += bend * smoothstep(0.06, 0.0, abs(edge - local)) * 0.35;
    gl_FragColor = color;
    #include <colorspace_fragment>
  }
`;

function Plane({ images, index, direction, pointer }: Omit<Props, "active">) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const textures = useRef(new Map<number, THREE.Texture>());
  const wanted = useRef(index);
  const shown = useRef(-1);
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    wanted.current = index;
  }, [index]);

  useEffect(() => {
    const cache = textures.current;
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    images.forEach((src, i) => {
      loader.load(src, (texture) => {
        if (cancelled) return texture.dispose();
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter;
        gl.initTexture(texture);
        cache.set(i, texture);
      });
    });
    return () => {
      cancelled = true;
      cache.forEach((texture) => texture.dispose());
      cache.clear();
    };
  }, [images, gl]);

  useFrame(({ size }, delta) => {
    const m = material.current;
    if (!m) return;
    const u = m.uniforms;
    // Stay invisible until the first photo has loaded, leaving the <img> in view.
    m.visible = shown.current !== -1 || textures.current.has(wanted.current);
    u.uAspect.value = size.width / size.height;
    u.uTime.value += delta;

    const p = pointer.current;
    u.uHover.value = THREE.MathUtils.damp(u.uHover.value, p.inside ? 1 : 0, 4, delta);
    u.uPointer.value.lerp({ x: p.x, y: p.y }, 1 - Math.exp(-8 * delta));

    const next = textures.current.get(wanted.current);
    const aspect = (t: THREE.Texture) => {
      const image = t.image as HTMLImageElement;
      return image.width / image.height;
    };
    if (next && shown.current !== wanted.current) {
      const previous = textures.current.get(shown.current) ?? next;
      u.uFrom.value = previous;
      u.uFromAspect.value = aspect(previous);
      u.uTo.value = next;
      u.uToAspect.value = aspect(next);
      u.uProgress.value = shown.current === -1 ? 1 : 0;
      shown.current = wanted.current;
    }
    u.uProgress.value = Math.min(1, u.uProgress.value + delta / DURATION);
  });

  // The direction only matters at the start of a sweep.
  useEffect(() => {
    if (material.current) material.current.uniforms.uDirection.value = direction;
  }, [direction, index]);

  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={material}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={{
          uFrom: { value: null },
          uTo: { value: null },
          uFromAspect: { value: 1 },
          uToAspect: { value: 1 },
          uAspect: { value: 1 },
          uProgress: { value: 1 },
          uDirection: { value: 1 },
          uTime: { value: 0 },
          uHover: { value: 0 },
          uPointer: { value: new THREE.Vector2(0.5, 0.5) },
        }}
      />
    </mesh>
  );
}

export default function PhotoTransition({ active, ...props }: Props) {
  return (
    <Canvas flat dpr={[1, 1.5]} frameloop={active ? "always" : "never"} aria-hidden>
      <Plane {...props} />
    </Canvas>
  );
}
