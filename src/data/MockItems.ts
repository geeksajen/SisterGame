import type { ClothingItem } from '../types/GameTypes';

export const MOCK_ITEMS: ClothingItem[] = [
  { id: 'hair_1', name: 'Pink Short Hair', layer: 'Hair', imageUrl: '/assets/hair_1_front.svg', backImageUrl: '/assets/hair_1_back.svg', color: '#FFB6C1' },
  { id: 'hair_2', name: 'Brown Long Hair', layer: 'Hair', imageUrl: '/assets/hair_2_front.svg', backImageUrl: '/assets/hair_2_back.svg', color: '#8B4513' },
  { id: 'top_1', name: 'Blue T-Shirt', layer: 'Top', imageUrl: '/assets/top_1.svg', color: '#4682B4' },
  { id: 'top_2', name: 'Pink Sweater', layer: 'Top', imageUrl: '/assets/top_2.svg', color: '#FF69B4' },
  { id: 'bottom_1', name: 'Blue Jeans', layer: 'Bottom', imageUrl: '/assets/bottom_1.svg', color: '#1E90FF' },
  { id: 'bottom_2', name: 'Purple Skirt', layer: 'Bottom', imageUrl: '/assets/bottom_2.svg', color: '#9370DB' },
  { id: 'acc_1', name: 'Black Glasses', layer: 'Accessory', imageUrl: '/assets/acc_1.svg', color: '#333333' },
];

export const BASE_BODY_IMAGE = '/assets/body.svg';
