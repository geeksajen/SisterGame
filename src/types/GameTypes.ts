export type ClothingLayer = 'Base' | 'Hair' | 'Top' | 'Bottom' | 'Accessory';

export const LayerConst = {
  Base: 'Base' as ClothingLayer,
  Hair: 'Hair' as ClothingLayer,
  Top: 'Top' as ClothingLayer,
  Bottom: 'Bottom' as ClothingLayer,
  Accessory: 'Accessory' as ClothingLayer,
};

export interface ClothingItem {
  id: string;
  name: string;
  layer: ClothingLayer;
  imageUrl: string;
  backImageUrl?: string; // Used for things like back hair that render behind the body
  color?: string; // Used for placeholder generation
}

// Record holding one item per layer
export type EquippedItems = Record<ClothingLayer, ClothingItem | null>;
