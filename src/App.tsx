import { useState } from 'react';
import type { ClothingItem, EquippedItems, ClothingLayer } from './types/GameTypes';
import { DollCanvas } from './components/DollCanvas';
import { CategoryMenu } from './components/CategoryMenu';
import { MOCK_ITEMS } from './data/MockItems';

function App() {
  const [equippedItems, setEquippedItems] = useState<EquippedItems>({
    Base: null, 
    Hair: null,
    Top: null,
    Bottom: null,
    Accessory: null,
  });

  const handleEquipItem = (item: ClothingItem) => {
    setEquippedItems(prev => ({
      ...prev,
      [item.layer]: item,
    }));
  };

  const handleRemoveItem = (layer: ClothingLayer) => {
    setEquippedItems(prev => ({
      ...prev,
      [layer]: null,
    }));
  };

  return (
    <div className="app-container" style={{ display: 'flex', height: '100vh', width: '100vw', boxSizing: 'border-box', background: '#16171d', color: '#f3f4f6' }}>
      
      {/* Left Panel: PixiJS Canvas Viewport */}
      <div className="left-panel" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', background: '#0a0a0c' }}>
        <DollCanvas equippedItems={equippedItems} />
      </div>
      
      {/* Right Panel: Tabbed Menu */}
      <div className="right-panel" style={{ width: '500px', padding: '30px', display: 'flex', flexDirection: 'column', background: '#1c1d25' }}>
        <h1 style={{ marginTop: 0, marginBottom: '5px', fontSize: '32px', color: '#fff' }}>SisterGame</h1>
        <p style={{ color: '#9ca3af', marginBottom: '20px' }}>2.5D Dress-Up Prototype</p>
        
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <CategoryMenu 
            items={MOCK_ITEMS} 
            equippedItems={equippedItems}
            onEquip={handleEquipItem}
            onRemove={handleRemoveItem}
          />
        </div>
      </div>

    </div>
  );
}

export default App;
