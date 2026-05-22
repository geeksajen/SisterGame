import { useEffect, useRef, useState } from 'react';
import { DollRenderer } from '../game/DollRenderer';
import type { EquippedItems } from '../types/GameTypes';

interface DollCanvasProps {
  equippedItems: EquippedItems;
}

export function DollCanvas({ equippedItems }: DollCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<DollRenderer | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);

  // Initialize Pixi App
  useEffect(() => {
    if (!canvasRef.current) return;

    const renderer = new DollRenderer();
    rendererRef.current = renderer;

    renderer.init(canvasRef.current).then(() => {
      setIsInitialized(true);
    });

    return () => {
      // Cleanup on unmount (React 18 StrictMode compatibility)
      renderer.destroy();
      rendererRef.current = null;
      setIsInitialized(false);
    };
  }, []);

  // Sync React state to Pixi Renderer
  useEffect(() => {
    if (isInitialized && rendererRef.current) {
      rendererRef.current.updateEquippedItems(equippedItems);
    }
  }, [equippedItems, isInitialized]);

  return (
    <div 
      className="doll-canvas-container" 
      style={{ 
        border: '4px solid #aa3bff', 
        borderRadius: '12px', 
        overflow: 'hidden', 
        display: 'inline-block',
        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)'
      }}
    >
      <canvas ref={canvasRef} />
    </div>
  );
}
