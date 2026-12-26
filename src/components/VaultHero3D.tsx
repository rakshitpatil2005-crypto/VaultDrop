import { Component, Suspense, useMemo, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { Float, Environment, Lightformer, Html } from "@react-three/drei";
import * as THREE from "three";
import { useReducedMotion } from "framer-motion";

interface VaultHero3DProps {
  className?: string;
}

const FILE_EMOJI = ["🖼️", "📕", "📃", "🗜️", "🎬", "📄"];

/** Catches render errors from the 3D scene and falls back to 2D. */
class SceneErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    /* swallow — fallback renders */
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}


/** A glowing rotating vault with files orbiting/flying in. 2D fallback on reduced motion. */
export function VaultHero3D({ className }: VaultHero3DProps) {
  const reduce = useReducedMotion() ?? false;

  if (reduce) return <Vault2DFallback className={className} />;

  return (
    <div className={`h-full w-full ${className ?? ""}`} aria-hidden>
      <SceneErrorBoundary fallback={<Vault2DFallback className={className} />}>
        <Canvas camera={{ position: [0, 0, 7], fov: 50 }} dpr={[1, 1.8]} gl={{ alpha: true, antialias: true }}>
          <ambientLight intensity={0.5} />
          <pointLight position={[5, 5, 5]} intensity={30} color="#5b8cff" />
          <pointLight position={[-5, -3, 2]} intensity={20} color="#9b6bff" />
          <Suspense fallback={null}>
            <VaultCore />
            <FloatingFiles />
            <Environment resolution={128} frames={1}>
              <Lightformer intensity={1.2} color="#5b8cff" position={[0, 3, -5]} scale={[8, 4, 1]} />
              <Lightformer intensity={1} color="#9b6bff" position={[-4, 0, 2]} scale={[4, 8, 1]} />
            </Environment>
          </Suspense>
        </Canvas>
      </SceneErrorBoundary>
    </div>
  );
}

function VaultCore() {
  return (
    <Float speed={1.2} rotationIntensity={0.4} floatIntensity={1.4}>
      <mesh rotation={[0.4, 0, 0]}>
        <boxGeometry args={[3.2, 3.2, 3.2]} />
        <meshStandardMaterial
          color="#0d1322"
          metalness={0.6}
          roughness={0.25}
          transparent
          opacity={0.92}
          emissive="#16223a"
          emissiveIntensity={0.4}
        />
      </mesh>
      <mesh>
        <edgesGeometry args={[new THREE.BoxGeometry(3.24, 3.24, 3.24)]} />
        <lineSegments>
          <lineBasicMaterial color="#5b8cff" transparent opacity={0.8} />
        </lineSegments>
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.9, 1]} />
        <meshStandardMaterial color="#5b8cff" emissive="#5b8cff" emissiveIntensity={1.2} metalness={0.2} roughness={0.2} toneMapped={false} />
      </mesh>
      <mesh>
        <torusGeometry args={[1.7, 0.04, 16, 64]} />
        <meshStandardMaterial color="#9b6bff" emissive="#9b6bff" emissiveIntensity={1} toneMapped={false} />
      </mesh>
    </Float>
  );
}

function FloatingFiles() {
  const files = useMemo(
    () =>
      FILE_EMOJI.map((emoji, i) => {
        const angle = (i / FILE_EMOJI.length) * Math.PI * 2;
        const radius = 3.4;
        return {
          id: i,
          emoji,
          pos: [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.7, Math.sin(angle) * 2] as [number, number, number],
        };
      }),
    [],
  );

  return (
    <>
      {files.map((f) => (
        <Float key={f.id} speed={1.4} rotationIntensity={1.2} floatIntensity={1.6} position={f.pos}>
          <mesh>
            <planeGeometry args={[0.7, 0.7]} />
            <meshStandardMaterial
              color="#5b8cff"
              transparent
              opacity={0.3}
              emissive="#5b8cff"
              emissiveIntensity={0.3}
              side={THREE.DoubleSide}
            />
          </mesh>
          <Html center position={[0, 0, 0.01]} style={{ pointerEvents: "none" }}>
            <span className="text-3xl">{f.emoji}</span>
          </Html>
        </Float>
      ))}
    </>
  );
}

function Vault2DFallback({ className }: { className?: string }) {
  return (
    <div className={`flex h-full w-full items-center justify-center ${className ?? ""}`} aria-hidden>
      <div className="relative h-56 w-56">
        <div className="absolute inset-0 rounded-3xl border-2 border-vault-accent/50 shadow-glow" />
        <div className="absolute inset-4 rounded-2xl border border-vault-accent2/40 animate-floaty" />
        <div className="absolute inset-0 flex items-center justify-center text-6xl">🔒</div>
        {FILE_EMOJI.map((e, i) => (
          <div
            key={i}
            className="absolute animate-floaty text-2xl"
            style={{
              left: `${15 + i * 14}%`,
              top: i % 2 === 0 ? "-10%" : "auto",
              bottom: i % 2 === 1 ? "-10%" : "auto",
              animationDelay: `${i * 0.4}s`,
            }}
          >
            {e}
          </div>
        ))}
      </div>
    </div>
  );
}
