# 🔊 SonicSight — Real-Time Spatial Assistant for the Visually Impaired

> _From "What am I looking at?" to "Should I cross now?" — contextual safety reasoning, not just description._

**SonicSight** transforms a smartphone into an intelligent visual interpreter using Amazon Nova AI. It processes camera frames in real-time, understands spatial context, and delivers natural voice responses — all in under a second.

---

## ✨ Features

| Feature                    | Description                                            | Powered By              |
| -------------------------- | ------------------------------------------------------ | ----------------------- |
| 🎬 **Scene Understanding** | Continuous camera analysis for hazards, text, objects  | Nova Lite (Vision)      |
| 🗣️ **Voice Conversation**  | Natural voice Q&A about surroundings                   | Nova Sonic + Web Speech |
| 🛡️ **Safety Reasoning**    | Contextual danger assessment with actionable guidance  | Nova Lite (Reasoning)   |
| 🏷️ **Personal Objects**    | Train the app to recognize your keys, medication, etc. | Nova Embed (Multimodal) |

---

## 🏗️ Architecture

```mermaid
graph TB
    subgraph Frontend ["📱 PWA (React + Vite)"]
        CAM[Camera Capture] --> FRAMES[Frame Buffer]
        MIC[Microphone] --> VOICE[Web Speech API]
        UI[Accessible UI] --> SCENE[Scene Panel]
        UI --> ALERT[Safety Alerts]
    end

    subgraph Backend ["⚙️ FastAPI Backend"]
        API[REST API] --> SA[Scene Analyzer]
        API --> SE[Safety Engine]
        API --> OS[Object Store]
        WS[WebSocket] --> SP[Sonic Proxy]
    end

    subgraph AWS ["☁️ Amazon Bedrock"]
        NL[Nova Lite v1<br/>Vision + Reasoning]
        NS[Nova Sonic v1<br/>Speech-to-Speech]
        NE[Nova Embed<br/>Multimodal]
    end

    FRAMES -->|base64 JPEG| API
    VOICE -->|text query| WS
    SA --> NL
    SE --> NL
    SP --> NS
    OS --> NE
```

---

## 🚀 Quick Start

### Prerequisites

- **Python 3.10+** and **Node.js 18+**
- AWS account with Bedrock access (or run in demo mode)

### 1. Clone & Configure

```bash
cd sonicsight/backend
cp .env.example .env
# Edit .env with your AWS credentials (optional — app works in demo mode)
```

### 2. Start Backend

```bash
cd sonicsight/backend
pip install -r requirements.txt
python main.py
# API running at http://localhost:8000
```

### 3. Start Frontend

```bash
cd sonicsight/frontend
npm install
npm run dev
# App running at http://localhost:5173
```

### 4. Open on Your Phone

Navigate to `http://<your-ip>:5173` on your phone's browser. Grant camera and microphone permissions.

---

## 📖 API Reference

| Endpoint                | Method    | Description                         |
| ----------------------- | --------- | ----------------------------------- |
| `/api/health`           | GET       | Health check + mode info            |
| `/api/analyze-scene`    | POST      | Analyze camera frame → scene JSON   |
| `/api/safety-check`     | POST      | Evaluate scene safety → guidance    |
| `/api/objects/register` | POST      | Register personal object embedding  |
| `/api/objects/identify` | POST      | Identify personal object from frame |
| `/api/objects`          | GET       | List registered objects             |
| `/api/sonic`            | WebSocket | Voice conversation bridge           |

---

## 🎮 Demo Mode

If no AWS credentials are configured, the app runs in **demo mode** with simulated responses. This lets you explore the full UI and voice flow without cloud costs.

---

## 🛠️ Tech Stack

- **Frontend**: React 18 + Vite, Vanilla CSS (glassmorphism dark theme)
- **Backend**: Python FastAPI + Uvicorn
- **AI**: Amazon Nova Lite (vision/reasoning), Nova Sonic (voice), Nova Embed (embeddings)
- **Voice**: Web Speech API (browser) + Nova Sonic (cloud)

---

## 📊 Target Metrics

| Metric                      | Target   |
| --------------------------- | -------- |
| End-to-end latency          | < 1000ms |
| Scene description accuracy  | > 90%    |
| Safety intervention latency | < 500ms  |
| Voice naturalness (MOS)     | > 4.0    |

---

## 📄 License

Built for the **Amazon Nova AI Hackathon**. MIT License.

> _"Accessibility is a right, not a luxury."_
