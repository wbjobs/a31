## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 (React + Vite)"
        A["视频上传组件"] --> B["FFmpeg.wasm 解码引擎"]
        B --> C["IndexedDB 帧存储"]
        C --> D["帧浏览器组件"]
        D --> E["Canvas 涂鸦引擎"]
        E --> F["涂鸦 JSON 数据层"]
        F --> G["FFmpeg.wasm 编码引擎"]
        G --> H["视频拼接 & 下载"]
    end
    subgraph "后端 (Express.js)"
        I["视频指纹计算 API"]
        I --> J["SHA-256 逐帧哈希"]
        I --> K["整体文件哈希"]
    end
    H -->|"上传原始+新视频"| I
    I -->|"返回指纹对比结果"| A
```

## 2. 技术说明

- **前端**：React@18 + TypeScript + Tailwind CSS@3 + Vite
- **初始化工具**：vite-init（react-express-ts 模板）
- **音视频处理**：@ffmpeg/ffmpeg@0.12 + @ffmpeg/util（FFmpeg.wasm）
- **本地存储**：idb（IndexedDB 封装库）
- **状态管理**：zustand
- **后端**：Express@4 + TypeScript（ESM 格式）
- **后端依赖**：crypto（Node.js 内置，SHA-256 计算）
- **数据库**：无（前端 IndexedDB + 后端无状态）

### 关键技术决策

| 决策点 | 选择 | 理由 |
|--------|------|------|
| H.265 解码 | FFmpeg.wasm 0.12+ | 浏览器端唯一可行的 H.265 解码方案 |
| 帧存储 | IndexedDB (idb) | 支持大二进制存储、异步API、跨会话持久化 |
| 涂鸦数据格式 | JSON 坐标+颜色 | 可编辑、可回放、体积小、方便渲染叠加 |
| 重编码 | FFmpeg.wasm libx265 | 与解码同一引擎，保证编解码一致性 |
| 指纹算法 | SHA-256 | 密码学安全、碰撞抗性强、Node.js 原生支持 |
| 帧渲染 | YUV→RGB 手动转换 | FFmpeg.wasm 输出 YUV420P，需手动转为 RGBA 供 Canvas 使用 |

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/` | 上传解码页 — 视频上传与 FFmpeg.wasm 解码 |
| `/frames` | 帧浏览器页 — 帧时间线浏览与选择 |
| `/doodle/:frameIndex` | 帧涂鸦页 — Canvas 绘图与 JSON 记录 |
| `/export` | 导出对比页 — 重编码导出与指纹对比 |

## 4. API 定义

### 4.1 计算视频指纹

**POST** `/api/fingerprint`

请求体（multipart/form-data）：
- `originalVideo`: File — 原始视频文件
- `modifiedVideo`: File — 修改后的视频文件

响应体：
```typescript
interface FingerprintResponse {
  original: {
    fileHash: string;
    frameHashes: string[];
  };
  modified: {
    fileHash: string;
    frameHashes: string[];
  };
  diffFrames: number[];
  matchPercentage: number;
}
```

### 4.2 计算单文件指纹

**POST** `/api/fingerprint/single`

请求体（multipart/form-data）：
- `video`: File — 视频文件

响应体：
```typescript
interface SingleFingerprintResponse {
  fileHash: string;
  fileSize: number;
  timestamp: string;
}
```

## 5. 服务器架构图

```mermaid
graph LR
    A["Express Router"] --> B["FingerprintController"]
    B --> C["FingerprintService"]
    C --> D["CryptoUtil (SHA-256)"]
    C --> E["FrameExtractor (FFmpeg)"]
```

## 6. 数据模型

### 6.1 IndexedDB 数据模型

```mermaid
erDiagram
    VideoFile ||--o{ VideoFrame : contains
    VideoFrame ||--o| DoodleData : has

    VideoFile {
        string id PK
        string name
        number size
        number duration
        number width
        number height
        number fps
        string codec
        number totalFrames
        blob originalBlob
        string fileHash
    }

    VideoFrame {
        string id PK
        string videoId FK
        number frameIndex
        blob yuvData
        number width
        number height
    }

    DoodleData {
        string id PK
        string frameId FK
        json strokes
        number createdAt
    }
```

### 6.2 涂鸦 JSON 数据结构

```typescript
interface Stroke {
  id: string;
  color: string;
  size: number;
  tool: "pen" | "eraser";
  points: Array<{ x: number; y: number }>;
}

interface DoodleData {
  frameIndex: number;
  strokes: Stroke[];
  canvasWidth: number;
  canvasHeight: number;
}
```
