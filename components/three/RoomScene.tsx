"use client";

import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

// A room that finishes itself. `target` runs 0..5 (one unit per stage):
// bare shell, steel frame, boards, lighting, finishes, security.

export type View = { yaw: number; pitch: number };
export type LightSettings = { on: boolean; color: string };

type Vec3 = [number, number, number];
type Build = RefObject<number>;

type SceneProps = {
  target: RefObject<number>;
  view: RefObject<View>;
  lights: LightSettings;
  reduced: boolean;
  active: boolean;
  onReady: () => void;
};

const W = 8; // width
const D = 6; // depth
const H = 3.6; // slab height
const CEIL = 3.05; // finished ceiling
const TRAY = 3.3; // raised centre of the ceiling
const TRAY_W = 4.8;
const TRAY_D = 3.2;

const ease = (t: number) => t * t * (3 - 2 * t);
const progress = (s: number, from: number, to: number) =>
  ease(THREE.MathUtils.clamp((s - from) / (to - from), 0, 1));

function Box({
  size,
  position,
  color,
  rough = 0.85,
  metal = 0,
  rotation,
}: {
  size: Vec3;
  position: Vec3;
  color: string;
  rough?: number;
  metal?: number;
  rotation?: Vec3;
}) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} />
    </mesh>
  );
}

// Flies its children in from `offset` while the build passes from `from` to `to`.
function Appear({
  build,
  from,
  to,
  offset = [0, 0, 0],
  children,
}: {
  build: Build;
  from: number;
  to: number;
  offset?: Vec3;
  children: ReactNode;
}) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const t = progress(build.current, from, to);
    g.visible = t > 0.001;
    const away = 1 - t;
    g.position.set(offset[0] * away, offset[1] * away, offset[2] * away);
  });
  return <group ref={group}>{children}</group>;
}

// Soft gradient used to fake light washing out of a cove.
function useGlowTexture() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const gradient = ctx.createLinearGradient(0, 0, 0, 64);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.35, "rgba(255,255,255,0.35)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 64);
    return new THREE.CanvasTexture(canvas);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function Shell({ build }: { build: Build }) {
  const walls = useRef<THREE.MeshStandardMaterial>(null);
  const raw = useMemo(() => new THREE.Color("#8d8780"), []);
  const painted = useMemo(() => new THREE.Color("#e9e4dc"), []);

  // Bare blockwork gets plastered and painted while the boards go up.
  useFrame(() => {
    walls.current?.color.lerpColors(raw, painted, progress(build.current, 1.3, 2));
  });

  return (
    <group>
      {/* floor, slab and three walls; the front is open towards the camera */}
      <Box size={[W, 0.1, D + 4]} position={[0, -0.05, 2]} color="#6f6a64" rough={1} />
      <Box size={[W, 0.1, D]} position={[0, H + 0.05, 0]} color="#3b3835" rough={1} />
      {(
        [
          [[W, H, 0.1], [0, H / 2, -D / 2 - 0.05]],
          [[0.1, H, D], [-W / 2 - 0.05, H / 2, 0]],
          [[0.1, H, D], [W / 2 + 0.05, H / 2, 0]],
        ] as [Vec3, Vec3][]
      ).map(([size, position], i) => (
        <mesh key={i} position={position}>
          <boxGeometry args={size} />
          <meshStandardMaterial
            ref={i === 0 ? walls : undefined}
            attach="material"
            color="#8d8780"
            roughness={0.95}
          />
        </mesh>
      ))}
      <SideWalls build={build} />
    </group>
  );
}

// Paint skins over the side walls, rolled on from the floor up.
function SideWalls({ build }: { build: Build }) {
  const skins = useRef<THREE.Group>(null);
  useFrame(() => {
    const group = skins.current;
    if (!group) return;
    const t = progress(build.current, 1.3, 2);
    group.visible = t > 0.001;
    group.scale.y = Math.max(t, 0.001);
  });
  return (
    <group ref={skins}>
      {[-1, 1].map((side) => (
        <Box key={side} size={[0.01, CEIL, D]} position={[side * (W / 2 - 0.006), CEIL / 2, 0]} color="#e6e1d9" rough={0.95} />
      ))}
    </group>
  );
}

// Ductwork and conduit, visible until the boards close over them.
function Services() {
  return (
    <group>
      <mesh position={[-2.2, H - 0.22, -0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.18, 0.18, D - 0.3, 16]} />
        <meshStandardMaterial color="#b9bcc0" roughness={0.35} metalness={0.8} />
      </mesh>
      {[1.4, 1.75].map((x) => (
        <mesh key={x} position={[x, H - 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.04, D, 8]} />
          <meshStandardMaterial color="#b0362c" roughness={0.5} />
        </mesh>
      ))}
      <Box size={[W - 0.4, 0.08, 0.3]} position={[0, H - 0.09, -1.8]} color="#55524e" metal={0.5} />
    </group>
  );
}

function Frame({ build }: { build: Build }) {
  const rails = [-3.6, -2.7, -1.8, -0.9, 0, 0.9, 1.8, 2.7, 3.6];
  const ties = [-2.7, -1.35, 0, 1.35, 2.7];
  return (
    <group>
      {rails.map((x, i) => (
        <Appear key={x} build={build} from={0.05 + i * 0.06} to={0.45 + i * 0.06} offset={[0, -1.4, 3]}>
          <Box size={[0.05, 0.04, D]} position={[x, TRAY + 0.08, 0]} color="#aeb4ba" metal={0.85} rough={0.35} />
          {[-2, 0, 2].map((z) => (
            <Box key={z} size={[0.015, H - TRAY - 0.08, 0.015]} position={[x, (H + TRAY + 0.08) / 2, z]} color="#8b9096" metal={0.8} />
          ))}
        </Appear>
      ))}
      {ties.map((z, i) => (
        <Appear key={z} build={build} from={0.45 + i * 0.07} to={0.75 + i * 0.06} offset={[-9, 0, 0]}>
          <Box size={[W, 0.035, 0.045]} position={[0, TRAY + 0.04, z]} color="#9aa0a6" metal={0.85} rough={0.35} />
        </Appear>
      ))}
    </group>
  );
}

function Boards({ build }: { build: Build }) {
  const side = (W - TRAY_W) / 2;
  const end = (D - TRAY_D) / 2;
  const panels: { size: Vec3; position: Vec3 }[] = [];
  // lower border, in strips
  for (let i = 0; i < 4; i++) {
    const x = -W / 2 + W / 8 + (i * W) / 4;
    panels.push({ size: [W / 4 - 0.003, 0.05, end], position: [x, CEIL, -D / 2 + end / 2] });
    panels.push({ size: [W / 4 - 0.003, 0.05, end], position: [x, CEIL, D / 2 - end / 2] });
  }
  for (const s of [-1, 1]) {
    panels.push({ size: [side, 0.05, TRAY_D - 0.003], position: [s * (W / 2 - side / 2), CEIL, 0] });
  }
  // raised centre
  for (let i = 0; i < 3; i++) {
    panels.push({
      size: [TRAY_W / 3 - 0.003, 0.04, TRAY_D],
      position: [-TRAY_W / 3 + (i * TRAY_W) / 3, TRAY, 0],
    });
  }
  return (
    <group>
      {panels.map((panel, i) => (
        <Appear key={i} build={build} from={1.02 + i * 0.045} to={1.4 + i * 0.045} offset={[0, -2.2, 1]}>
          <Box {...panel} color="#efebe4" />
        </Appear>
      ))}
      {/* fascia hiding the ceiling void at the open front */}
      <Appear build={build} from={1.75} to={2} offset={[0, 1, 0]}>
        <Box size={[W, H - CEIL, 0.04]} position={[0, (H + CEIL) / 2, D / 2]} color="#2a2724" />
      </Appear>
      {/* upstands closing the gap between the two levels */}
      <Appear build={build} from={1.7} to={2} offset={[0, -0.6, 0]}>
        {[-1, 1].map((s) => (
          <group key={s}>
            <Box size={[TRAY_W, TRAY - CEIL, 0.03]} position={[0, (TRAY + CEIL) / 2, (s * TRAY_D) / 2]} color="#e8e3da" />
            <Box size={[0.03, TRAY - CEIL, TRAY_D]} position={[(s * TRAY_W) / 2, (TRAY + CEIL) / 2, 0]} color="#e8e3da" />
          </group>
        ))}
      </Appear>
    </group>
  );
}

const DOWNLIGHTS: [number, number][] = [
  [-3.1, -1.8], [-3.1, 0], [-3.1, 1.8],
  [3.1, -1.8], [3.1, 0], [3.1, 1.8],
  [-1.2, -2.3], [1.2, -2.3],
];

function Lighting({ build, lights }: { build: Build; lights: LightSettings }) {
  const glow = useGlowTexture();
  const root = useRef<THREE.Group>(null);
  const power = useRef(0);
  const color = useRef(new THREE.Color(lights.color));
  const wanted = useMemo(() => new THREE.Color(lights.color), [lights.color]);

  useFrame((_, delta) => {
    const g = root.current;
    if (!g) return;
    const goal = lights.on ? progress(build.current, 2.15, 2.9) : 0;
    power.current = THREE.MathUtils.damp(power.current, goal, 6, delta);
    color.current.lerp(wanted, 1 - Math.exp(-6 * delta));
    const p = power.current;
    g.traverse((object) => {
      const role = object.userData.role as string | undefined;
      if (!role) return;
      if (object instanceof THREE.PointLight) {
        object.color.copy(color.current);
        object.intensity = p * (object.userData.max as number);
      } else if (object instanceof THREE.Mesh) {
        const material = object.material as THREE.MeshBasicMaterial;
        if (role === "glow") {
          material.color.copy(color.current);
          material.opacity = p * 0.85;
        } else {
          material.color.setRGB(0.25, 0.24, 0.22).lerp(color.current, p);
        }
      }
    });
  });

  // cove: a bright strip hidden on the tray edge, plus a wash on the raised ceiling
  const coves: { length: number; position: Vec3; turn: number }[] = [
    { length: TRAY_W, position: [0, 0, -TRAY_D / 2], turn: 0 },
    { length: TRAY_W, position: [0, 0, TRAY_D / 2], turn: Math.PI },
    { length: TRAY_D, position: [-TRAY_W / 2, 0, 0], turn: Math.PI / 2 },
    { length: TRAY_D, position: [TRAY_W / 2, 0, 0], turn: -Math.PI / 2 },
  ];

  return (
    <group ref={root}>
      <Appear build={build} from={2} to={2.3}>
        {coves.map((cove, i) => (
          <group key={i} position={cove.position} rotation={[0, cove.turn, 0]}>
            <mesh position={[0, TRAY - 0.06, 0.04]} userData={{ role: "lamp" }}>
              <boxGeometry args={[cove.length - 0.1, 0.035, 0.035]} />
              <meshBasicMaterial toneMapped={false} />
            </mesh>
            <mesh position={[0, TRAY - 0.025, 0.36]} rotation={[Math.PI / 2, 0, 0]} userData={{ role: "glow" }}>
              <planeGeometry args={[cove.length, 0.7]} />
              <meshBasicMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0} side={THREE.DoubleSide} />
            </mesh>
          </group>
        ))}
        {DOWNLIGHTS.map(([x, z]) => (
          <group key={`${x},${z}`} position={[x, CEIL - 0.03, z]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.07, 0.11, 24]} />
              <meshStandardMaterial color="#222" side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} userData={{ role: "lamp" }}>
              <circleGeometry args={[0.07, 24]} />
              <meshBasicMaterial toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          </group>
        ))}
      </Appear>
      {/* pendant over the middle of the room */}
      <Appear build={build} from={2.4} to={3} offset={[0, 1.2, 0]}>
        {[-0.6, 0.6].map((x) => (
          <Box key={x} size={[0.01, 0.7, 0.01]} position={[x, TRAY - 0.35, 0]} color="#1b1a19" />
        ))}
        <Box size={[1.7, 0.07, 0.14]} position={[0, TRAY - 0.72, 0]} color="#1b1a19" metal={0.6} rough={0.4} />
        <mesh position={[0, TRAY - 0.76, 0]} userData={{ role: "lamp" }}>
          <boxGeometry args={[1.6, 0.015, 0.1]} />
          <meshBasicMaterial toneMapped={false} />
        </mesh>
      </Appear>
      <pointLight position={[0, 2.35, 0]} distance={9} decay={1.6} userData={{ role: "light", max: 7 }} />
      <pointLight position={[-2.8, 2.7, -1.6]} distance={6} decay={1.8} userData={{ role: "light", max: 4 }} />
      <pointLight position={[2.8, 2.7, -1.6]} distance={6} decay={1.8} userData={{ role: "light", max: 4 }} />
    </group>
  );
}

function Finishes({ build }: { build: Build }) {
  const back = -D / 2 + 0.05;
  return (
    <group>
      {/* floor planks */}
      {Array.from({ length: 10 }, (_, i) => (
        <Appear key={i} build={build} from={3 + i * 0.04} to={3.35 + i * 0.04} offset={[0, 0, 7]}>
          <Box size={[W / 10 - 0.01, 0.02, D]} position={[-W / 2 + W / 20 + (i * W) / 10, 0.01, 0]} color={i % 2 ? "#a27b56" : "#96714e"} rough={0.55} />
        </Appear>
      ))}
      {/* feature wall: dark cladding slats with arched niches */}
      {Array.from({ length: 22 }, (_, i) => (
        <Appear key={i} build={build} from={3.1 + i * 0.022} to={3.45 + i * 0.022} offset={[0, -3.2, 0]}>
          <Box size={[0.13, CEIL, 0.07]} position={[-1.73 + i * 0.165, CEIL / 2, back]} color="#4a3b30" rough={0.7} />
        </Appear>
      ))}
      <Appear build={build} from={3.55} to={3.95} offset={[0, 0, 1.5]}>
        {[-0.95, 0, 0.95].map((x) => (
          <group key={x} position={[x, 1.75, back + 0.06]}>
            <mesh scale={[0.62, 1.3, 1]}>
              <circleGeometry args={[0.5, 40]} />
              <meshBasicMaterial color="#e7b97a" />
            </mesh>
            <mesh scale={[0.56, 1.22, 1]} position={[0, 0, 0.004]}>
              <circleGeometry args={[0.5, 40]} />
              <meshStandardMaterial color="#2b231d" roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.34, 0.09]}>
              <sphereGeometry args={[0.09, 20, 16]} />
              <meshStandardMaterial color="#d8cfc0" roughness={0.3} />
            </mesh>
          </group>
        ))}
        {/* low console */}
        <Box size={[2.6, 0.38, 0.42]} position={[0, 0.3, back + 0.25]} color="#d9d2c6" rough={0.4} />
      </Appear>
      {/* aluminium-framed glass partition on the left */}
      <Appear build={build} from={3.4} to={4} offset={[0, 0, 6]}>
        {[-2, -1.05, -0.1, 0.85].map((z) => (
          <Box key={z} size={[0.05, 2.5, 0.05]} position={[-2.7, 1.25, z]} color="#23262a" metal={0.8} rough={0.35} />
        ))}
        {[0.03, 2.5].map((y) => (
          <Box key={y} size={[0.05, 0.05, 2.9]} position={[-2.7, y, -0.575]} color="#23262a" metal={0.8} rough={0.35} />
        ))}
        <mesh position={[-2.7, 1.26, -0.575]}>
          <boxGeometry args={[0.012, 2.45, 2.82]} />
          <meshStandardMaterial color="#bfe0ea" transparent opacity={0.18} roughness={0.05} metalness={0.4} depthWrite={false} />
        </mesh>
      </Appear>
    </group>
  );
}

function Security({ build }: { build: Build }) {
  const camera = useRef<THREE.Group>(null);
  const led = useRef<THREE.MeshBasicMaterial>(null);
  const cone = useRef<THREE.MeshBasicMaterial>(null);
  const fade = useGlowTexture(); // beam dies out before its far end

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const on = progress(build.current, 4.6, 5);
    if (camera.current) camera.current.rotation.y = -0.7 + Math.sin(t * 0.7) * 0.45;
    if (cone.current) cone.current.opacity = on * 0.22;
    led.current?.color.set(Math.sin(t * 5) > 0 ? "#ff3b30" : "#4a0d0a");
  });

  return (
    <group>
      {/* CCTV in the back right corner, sweeping the room */}
      <Appear build={build} from={4.05} to={4.55} offset={[1.5, 1, 1.5]}>
        <group position={[3.6, 2.75, -2.6]}>
          <Box size={[0.08, 0.3, 0.08]} position={[0, 0.15, 0]} color="#e8e8e8" />
          <group ref={camera}>
            <group rotation={[0.42, 0, 0]}>
              <Box size={[0.2, 0.17, 0.42]} position={[0, 0, 0.08]} color="#f4f4f4" rough={0.3} />
              <mesh position={[0, 0, 0.31]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.06, 0.065, 0.06, 20]} />
                <meshStandardMaterial color="#111" roughness={0.15} metalness={0.7} />
              </mesh>
              <mesh position={[0.065, 0.05, 0.295]}>
                <sphereGeometry args={[0.018, 10, 8]} />
                <meshBasicMaterial ref={led} color="#ff3b30" toneMapped={false} />
              </mesh>
              <mesh position={[0, 0, 1.45]} rotation={[-Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.6, 2.3, 32, 1, true]} />
                <meshBasicMaterial ref={cone} map={fade} color="#ffb14a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
              </mesh>
            </group>
          </group>
        </group>
      </Appear>
      {/* door with an access keypad on the right wall */}
      <Appear build={build} from={4.3} to={4.8} offset={[2, 0, 0]}>
        <Box size={[0.07, 2.35, 1.1]} position={[W / 2 - 0.04, 1.175, -0.4]} color="#3a302a" rough={0.5} />
        <Box size={[0.05, 0.3, 0.04]} position={[W / 2 - 0.1, 1.1, 0.02]} color="#c9ccd1" metal={0.9} rough={0.25} />
      </Appear>
      <Appear build={build} from={4.55} to={5} offset={[-1.2, 0, 1]}>
        <Box size={[0.05, 0.3, 0.2]} position={[W / 2 - 0.04, 1.35, 0.42]} color="#15171a" rough={0.3} />
        <mesh position={[W / 2 - 0.07, 1.43, 0.42]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.13, 0.07]} />
          <meshBasicMaterial color="#38d67a" toneMapped={false} />
        </mesh>
      </Appear>
    </group>
  );
}

// Slow drift with the pointer, plus whatever the visitor has dragged.
function Rig({ build, view, reduced }: { build: Build; view: RefObject<View>; reduced: boolean }) {
  const look = useMemo(() => new THREE.Vector3(0, 1.9, -0.6), []);
  const angle = useRef({ yaw: 0, pitch: 0 });
  const focus = useRef(new THREE.Vector3());
  const size = useThree((state) => state.size);

  useFrame(({ camera, pointer }, delta) => {
    const aspect = size.width / size.height;
    const drift = reduced ? 0 : 1;
    const yaw = view.current.yaw + pointer.x * 0.08 * drift;
    const pitch = view.current.pitch + pointer.y * 0.05 * drift;
    angle.current.yaw = THREE.MathUtils.damp(angle.current.yaw, yaw, 5, delta);
    angle.current.pitch = THREE.MathUtils.damp(angle.current.pitch, pitch, 5, delta);

    const distance = 6.4;
    const { yaw: a, pitch: b } = angle.current;
    // A tall screen can't hold the whole width, so turn towards the newest work.
    const tall = aspect < 0.8;
    const panX = tall
      ? -1.1 * (progress(build.current, 3, 3.8) - progress(build.current, 4, 4.6)) +
        1.7 * progress(build.current, 4, 4.6)
      : 0;
    focus.current.set(panX, look.y, look.z);
    camera.position.set(
      panX * 0.3 + Math.sin(a) * Math.cos(b) * distance,
      1.45 - Math.sin(b) * distance * 0.5,
      look.z + Math.cos(a) * Math.cos(b) * distance,
    );
    camera.lookAt(focus.current);

    const lens = camera as THREE.PerspectiveCamera;
    // Keep the room's width in frame on tall phone screens.
    const fov = aspect < 1.2 ? Math.min(88, 52 + (1.2 - aspect) * 48) : 52;
    const lift = tall ? size.height * 0.13 : 0;
    if (Math.abs(lens.fov - fov) > 0.1 || (lens.view?.offsetY ?? 0) !== lift) {
      lens.fov = fov;
      if (lift) lens.setViewOffset(size.width, size.height, 0, lift, size.width, size.height);
      else lens.clearViewOffset();
      lens.updateProjectionMatrix();
    }
  });
  return null;
}

function Room({ target, view, lights, reduced, onReady }: Omit<SceneProps, "active">) {
  const build = useRef(0);
  const ready = useRef(false);

  useFrame((_, delta) => {
    build.current = reduced
      ? Math.round(target.current)
      : THREE.MathUtils.damp(build.current, target.current, 4, delta);
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  return (
    <>
      <color attach="background" args={["#14120f"]} />
      <hemisphereLight args={["#f3eee6", "#b3a695", 1]} />
      <directionalLight position={[2, 3, 6]} intensity={0.9} />
      <pointLight position={[0, 1.2, 4]} intensity={4} distance={10} />
      <Shell build={build} />
      <Services />
      <Frame build={build} />
      <Boards build={build} />
      <Lighting build={build} lights={lights} />
      <Finishes build={build} />
      <Security build={build} />
      <Rig build={build} view={view} reduced={reduced} />
    </>
  );
}

export default function RoomScene({ active, ...props }: SceneProps) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      frameloop={active ? "always" : "never"}
      camera={{ fov: 52, position: [0, 1.45, 5.8] }}
      aria-hidden>
      <Room {...props} />
    </Canvas>
  );
}
