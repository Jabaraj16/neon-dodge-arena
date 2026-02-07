import { useEffect, useRef } from 'react';
import { NeonDodgeArena } from './game/engine';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<NeonDodgeArena | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new NeonDodgeArena(canvas);
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.stop();
    };
  }, []);

  return (
    <div className="w-screen h-screen bg-black overflow-hidden select-none" style={{ cursor: 'none' }}>
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
        style={{ touchAction: 'none' }}
      />
    </div>
  );
}
