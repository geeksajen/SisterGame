import { Application, Container, Sprite, Texture } from 'pixi.js';
import type { EquippedItems, ClothingLayer } from '../types/GameTypes';
import { LayerConst } from '../types/GameTypes';
import { BASE_BODY_IMAGE } from '../data/MockItems';

export class DollRenderer {
  public app: Application;
  private dollContainer: Container;
  
  // Keep track of sprites by layer, including our special BackHair layer
  private layerSprites: Record<ClothingLayer | 'BackHair', Sprite | null> = {
    BackHair: null,
    Base: null,
    Hair: null,
    Top: null,
    Bottom: null,
    Accessory: null,
  };

  constructor() {
    this.app = new Application();
    this.dollContainer = new Container();
  }

  public async init(canvas: HTMLCanvasElement) {
    try {
      // Initialize the PixiJS Application
      await this.app.init({
        canvas,
        width: 400,
        height: 600,
        backgroundColor: 0x333333,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      });

      this.app.stage.addChild(this.dollContainer);
      
      // Position doll in the center of the canvas
      this.dollContainer.x = 200;
      this.dollContainer.y = 300;

      // Use sortableChildren to automatically manage z-indexing for layering
      this.dollContainer.sortableChildren = true;

      // Draw the Base (placeholder body) using our generated SVG texture
      await this.drawBasePlaceholder();
    } catch (e) {
      console.error("Failed to initialize PixiJS:", e);
    }
  }

  private async drawBasePlaceholder() {
    try {
      const img = new Image();
      img.src = BASE_BODY_IMAGE;
      await img.decode();
      const texture = Texture.from(img);

      const baseSprite = new Sprite(texture);
      baseSprite.anchor.set(0.5); 
      baseSprite.zIndex = 0; 

      this.dollContainer.addChild(baseSprite);
      this.layerSprites.Base = baseSprite;
    } catch (e) {
      console.error("Failed to load base body texture:", e);
    }
  }

  public async updateEquippedItems(items: EquippedItems) {
    const Z_INDEX_MAP: Record<string, number> = {
      BackHair: -10, // Renders behind the base body
      Base: 0,
      Bottom: 10,
      Top: 20,
      Hair: 30, // Front bangs and top hair
      Accessory: 40,
    };

    for (const [layerKey, item] of Object.entries(items)) {
      const layer = layerKey as ClothingLayer;
      if (layer === LayerConst.Base) continue;

      const existingSprite = this.layerSprites[layer];

      if (item) {
        try {
          const img = new Image();
          img.src = item.imageUrl;
          await img.decode();
          const texture = Texture.from(img);
          
          if (existingSprite) {
            this.dollContainer.removeChild(existingSprite);
            existingSprite.destroy();
          }

          const itemSprite = new Sprite(texture);
          itemSprite.anchor.set(0.5);
          itemSprite.zIndex = Z_INDEX_MAP[layer];
          itemSprite.y = 0;
          itemSprite.x = 0;

          this.dollContainer.addChild(itemSprite);
          this.layerSprites[layer] = itemSprite;
          
          // Special logic: Handle back hair if present
          if (layer === LayerConst.Hair && item.backImageUrl) {
            const backImg = new Image();
            backImg.src = item.backImageUrl;
            await backImg.decode();
            const backTexture = Texture.from(backImg);
            
            const existingBackSprite = this.layerSprites['BackHair'];
            if (existingBackSprite) {
              this.dollContainer.removeChild(existingBackSprite);
              existingBackSprite.destroy();
            }
            
            const backSprite = new Sprite(backTexture);
            backSprite.anchor.set(0.5);
            backSprite.zIndex = Z_INDEX_MAP['BackHair'];
            backSprite.y = 0;
            backSprite.x = 0;
            
            this.dollContainer.addChild(backSprite);
            this.layerSprites['BackHair'] = backSprite;
          } else if (layer === LayerConst.Hair && !item.backImageUrl) {
             // If we equip a hair without a back piece, make sure we remove any existing back hair
             const existingBackSprite = this.layerSprites['BackHair'];
             if (existingBackSprite) {
               this.dollContainer.removeChild(existingBackSprite);
               existingBackSprite.destroy();
               this.layerSprites['BackHair'] = null;
             }
          }
          
        } catch (e) {
          console.error(`Failed to load texture for ${layer}:`, e);
        }
      } else {
        if (existingSprite) {
          this.dollContainer.removeChild(existingSprite);
          existingSprite.destroy();
          this.layerSprites[layer] = null;
        }
        
        // Remove back hair if we are unequipping hair completely
        if (layer === LayerConst.Hair) {
          const existingBackSprite = this.layerSprites['BackHair'];
          if (existingBackSprite) {
            this.dollContainer.removeChild(existingBackSprite);
            existingBackSprite.destroy();
            this.layerSprites['BackHair'] = null;
          }
        }
      }
    }
  }

  public destroy() {
    if (this.app) {
      this.app.destroy(false, { children: true });
    }
  }
}
