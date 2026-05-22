# 🎀 SisterGame - 2.5D 紙娃娃穿搭遊戲 🎀

[![Vite](https://img.shields.io/badge/Vite-5.x-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-18.x-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PixiJS](https://img.shields.io/badge/PixiJS-v8.x-E91E63?style=for-the-badge&logo=pixijs&logoColor=white)](https://pixijs.com/)
[![Electron](https://img.shields.io/badge/Electron-Latest-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)

一款專為桌面端設計的精美 **2.5D 紙娃娃穿搭遊戲 (Paper Doll Dress-Up Game)** 雛型系統。結合了現代前端技術與強大的 WebGL 2D 渲染引擎，呈現流暢、動態且極具質感的視覺互動體驗。

---

## ✨ 核心特色 (Features)

*   🎨 **2.5D 層級渲染系統 (Z-Indexing)**：基於 PixiJS v8 構建的高效分層渲染。完美解決紙娃娃髮型穿插問題，精準區分**後髮 (BackHair)**、**身體 (Body)**、**服飾 (Clothing)** 與**前髮 (FrontHair)**，告別傳統 2D 圖層遮擋的突兀感。
*   🍭 **向量 SVG 渲染支援**：全面採用細緻的 SVG 向量圖形進行縮放與渲染，確保任何解析度下皆呈現銳利、不失真的精緻畫質。
*   🔮 **磨砂玻璃質感 UI (Glassmorphism)**：採用現代美學設計的深色系毛玻璃介面，具微動態點選反饋與平滑分頁切換，體驗無比流暢。
*   ⚡ **極致性能**：基於 Vite + TypeScript 高速開發環境，並將 React 狀態管理與 PixiJS 畫布渲染進行解耦優化，避免不必要的重新渲染。
*   💻 **Electron 跨平台桌面端**：完美封裝為桌面應用程式，具備原生視窗體驗，隨時隨地輕鬆開玩。

---

## 🛠️ 技術棧 (Technology Stack)

*   **前端核心 (Core)**：React 18 & TypeScript 5
*   **渲染引擎 (Renderer)**：PixiJS v8 (WebGL / WebGPU 支援)
*   **打包與建置工具 (Bundler)**：Vite 5
*   **桌面端架構 (Desktop)**：Electron
*   **樣式與美化 (Styling)**：Vanilla CSS (CSS Variables) 打造極簡高彈性磨砂玻璃 UI

---

## 📂 專案結構 (Directory Structure)

```text
SisterGame/
├── electron/              # Electron 桌面端主進程與預載腳本
├── public/                # 靜態資源與遊戲素材 (SVGs)
│   └── assets/            # 紙娃娃部位素材 (Body, Hair, Tops, Bottoms, Acc)
├── src/
│   ├── assets/            # 前端靜態資源
│   ├── components/        # React UI 組件 (分類選單、畫布容器等)
│   ├── data/              # 遊戲資料與 MockItems 配置
│   ├── game/              # PixiJS 核心渲染器 (DollRenderer)
│   ├── types/             # TypeScript 型別定義
│   ├── App.tsx            # 主應用邏輯與狀態控制
│   └── main.tsx           # 入口檔案
├── package.json           # 專案相依性與腳本
└── vite.config.ts         # Vite 設定檔
```

---

## 🚀 快速開始 (Quick Start)

### 1. 複製專案與安裝依賴

```bash
# 複製專案
git clone git@github.com:geeksajen/SisterGame.git
cd SisterGame

# 安裝套件
npm install
```

### 2. 啟動開發伺服器 (Electron 視窗)

```bash
npm run dev
```
此命令會同時啟動 Vite 的 HMR 伺服器，並開啟 Electron 原生桌面視窗進行即時預覽與除錯。

### 3. 編譯與打包

```bash
# 打包 React 前端程式碼
npm run build

# 建置 Electron 專案
npm run dist
```

---

## 🎨 換裝層級說明 (Layering Detail)

為了完美呈現 2.5D 的前後空間立體感，紙娃娃的角色渲染順序定義如下：

| 層級名稱 | Z-Index | 說明 |
| :--- | :--- | :--- |
| **後髮 (BackHair)** | `-10` | 渲染在身體後方的長髮或背景髮飾 |
| **角色身體 (Body)** | `0` | 角色的主幹基礎（頭、軀幹、手腳） |
| **下裝 (Bottoms)** | `10` | 裙子、褲子等下半身服飾 |
| **上裝 (Tops)** | `20` | 上衣、外套等上半身服飾 |
| **飾品 (Accessories)** | `25` | 眼鏡、耳環、頭飾等配件 |
| **前髮 (FrontHair)** | `30` | 瀏海、側髮，渲染於臉部與服飾前方 |

---

## 💌 開發者備註

此專案目前為 **SisterGame** 的精緻原型階段。所有向量素材、圖層渲染架構均已就緒，未來將會擴充更多衣服款式、動態物理骨骼效果以及存檔系統！

有任何建議或想法，歡迎提交 Issue 或 Pull Request！✨
