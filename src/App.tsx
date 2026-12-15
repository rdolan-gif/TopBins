import { Canvas } from '@react-three/fiber';
import { GameScene } from './scene/GameScene';
import { Hud } from './ui/Hud';

export default function App() {
  return (
    <div className="app">
      <div className="stage">
        <Canvas
          dpr={[1, 1.6]}
          gl={{ antialias: true, powerPreference: 'high-performance', stencil: false }}
          camera={{ fov: 50, near: 0.1, far: 400, position: [0, 3, 40] }}
          onCreated={({ gl }) => {
            (window as unknown as { __topbinsGl: unknown }).__topbinsGl = gl;
          }}
        >
          <GameScene />
        </Canvas>
        <Hud />
      </div>
    </div>
  );
}
