import { Canvas } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { Lineup } from './scene/Lineup';
import { Locker } from './scene/Locker';
import { GameScene } from './scene/GameScene';
import { Hud } from './ui/Hud';

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  if (hash === '#lineup') return <Lineup />;
  if (hash === '#locker') return <Locker />;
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
