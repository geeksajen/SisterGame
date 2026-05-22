import { useState } from 'react';
import type { ClothingItem, ClothingLayer } from '../types/GameTypes';
import { LayerConst } from '../types/GameTypes';

interface CategoryMenuProps {
  items: ClothingItem[];
  equippedItems: Record<ClothingLayer, ClothingItem | null>;
  onEquip: (item: ClothingItem) => void;
  onRemove: (layer: ClothingLayer) => void;
}

export function CategoryMenu({ items, equippedItems, onEquip, onRemove }: CategoryMenuProps) {
  // Exclude 'Base' from tabs since it's the fixed character body
  const availableLayers: ClothingLayer[] = [
    LayerConst.Hair,
    LayerConst.Top,
    LayerConst.Bottom,
    LayerConst.Accessory
  ];
  
  const [activeTab, setActiveTab] = useState<ClothingLayer>(availableLayers[0]);

  // Filter items by the currently active tab
  const tabItems = items.filter(item => item.layer === activeTab);

  return (
    <div className="category-menu" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#2e303a', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.4)' }}>
      
      {/* Tabs Header */}
      <div className="tabs-header" style={{ display: 'flex', background: '#1f2028' }}>
        {availableLayers.map(layer => (
          <button 
            key={layer}
            onClick={() => setActiveTab(layer)}
            style={{ 
              flex: 1, 
              padding: '16px 12px', 
              cursor: 'pointer',
              background: activeTab === layer ? '#aa3bff' : 'transparent',
              color: activeTab === layer ? '#fff' : '#9ca3af',
              border: 'none',
              fontWeight: activeTab === layer ? 'bold' : 'normal',
              borderBottom: activeTab === layer ? '3px solid #fff' : '3px solid transparent',
              transition: 'all 0.2s ease',
              fontSize: '16px'
            }}
          >
            {layer}
          </button>
        ))}
      </div>

      {/* Items Container */}
      <div className="items-container" style={{ padding: '20px', flex: 1, overflowY: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '15px' }}>
          
          {/* Unequip Button */}
          <button
            onClick={() => onRemove(activeTab)}
            style={{
              height: '110px',
              borderRadius: '8px',
              border: equippedItems[activeTab] === null ? '3px solid #aa3bff' : '2px solid #555',
              background: '#16171d',
              color: '#fff',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 'bold',
              fontSize: '16px',
              transition: 'transform 0.1s ease',
            }}
          >
            🚫 None
          </button>

          {/* Item Buttons */}
          {tabItems.map(item => {
            const isEquipped = equippedItems[activeTab]?.id === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onEquip(item)}
                style={{
                  height: '110px',
                  borderRadius: '8px',
                  border: isEquipped ? '4px solid #aa3bff' : '2px solid rgba(255,255,255,0.1)',
                  background: item.color || '#333',
                  color: '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'center',
                  padding: '10px',
                  textShadow: '0px 2px 4px rgba(0,0,0,0.8)',
                  fontWeight: 'bold',
                  fontSize: '15px',
                  transition: 'transform 0.1s ease',
                  boxShadow: isEquipped ? '0 0 10px rgba(170, 59, 255, 0.5)' : 'none'
                }}
              >
                {item.name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
