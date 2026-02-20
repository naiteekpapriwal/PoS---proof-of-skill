<![CDATA[<div align="center">

# 🛡️ PoS — Proof of Skill

**AI-Powered Real-Time Proctoring System**

An intelligent assessment platform that uses computer vision and behavioral analysis to ensure candidate integrity — all running locally, no cloud APIs required.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![MediaPipe](https://img.shields.io/badge/MediaPipe-0.10-4285F4?logo=google&logoColor=white)](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)](https://python.org)

</div>

---

## ✨ Features

| Feature | Description |
|---|---|
| 🎥 **3D Head Pose Estimation** | Tracks yaw, pitch & roll using MediaPipe Face Mesh + OpenCV `solvePnP`. Flags when candidates look away from the screen. |
| 👤 **Face Detection & Counting** | Detects face presence and flags multiple faces (potential impersonation). |
| ⌨️ **Typing Cadence Analysis** | Monitors keystroke intervals, WPM & variance to detect bot-like patterns. |
| 📋 **Copy-Paste Detection** | Instantly flags pasted code with character count. |
| 📊 **Dynamic Reliability Score** | Live trust metric (0–100%) that drops with violations and recovers with clean behavior. |
| 🔴 **Real-Time Activity Log** | Violations appear instantly with severity levels (warning/critical) and smart throttling. |
| 💻 **Built-in Code Editor** | Editable code environment with line numbers, Tab indentation, and syntax-friendly styling. |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────┐
│                   React Frontend                │
│  ┌──────────┐  ┌──────────┐  ┌───────────────┐  │
│  │ Webcam   │  │ Code     │  │ Activity Log  │  │
│  │ Feed     │  │ Editor   │  │ + Gauge       │  │
│  └────┬─────┘  └────┬─────┘  └───────────────┘  │
│       │              │                           │
│       │    useProctoring Hook                    │
│       │      (Dual WebSocket)                    │
└───────┼──────────────┼───────────────────────────┘
        │              │
   WS /ws/proctor  WS /ws/cadence
   (video frames)  (keystrokes)
        │              │
┌───────┼──────────────┼───────────────────────────┐
│       ▼              ▼                           │
│  ┌──────────┐  ┌──────────┐   FastAPI Backend    │
│  │MediaPipe │  │ Cadence  │                      │
│  │Face Mesh │  │ Analyzer │                      │
│  │+solvePnP │  │(WPM/var) │                      │
│  └──────────┘  └──────────┘                      │
└──────────────────────────────────────────────────┘
```

**Why dual WebSockets?** Video frame processing (~50ms/frame) is kept on a separate channel from lightweight keystroke analysis, preventing blocking.

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** ≥ 18 & **npm**
- **Python** ≥ 3.10
- A webcam

### 1. Clone the repository

```bash
git clone https://github.com/<your-username>/PoS-Proofofskill.git
cd PoS-Proofofskill
```

### 2. Install frontend dependencies

```bash
npm install
```

### 3. Set up the backend

```bash
cd proctoring_backend
python -m venv venv
source venv/bin/activate      # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 4. Download the MediaPipe model

```bash
# Inside proctoring_backend/
curl -O https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task
```

### 5. Run

**Terminal 1 — Backend:**
```bash
cd proctoring_backend
uvicorn proctoring_backend:app --reload --port 8000
```

**Terminal 2 — Frontend:**
```bash
npm run dev
```

Open **http://localhost:5173**, select **Candidate**, allow webcam access, and start the assessment.

---

## 📂 Project Structure

```
PoS-Proofofskill/
├── src/
│   └── app/
│       ├── App.tsx                  # Main app with ProctoringView
│       ├── hooks/
│       │   └── useProctoring.ts     # Dual WebSocket hook
│       └── components/
│           ├── WebcamFeed.tsx        # Real webcam capture + head-pose overlay
│           ├── CodeEditor.tsx        # Editable code editor with paste detection
│           ├── ActivityLog.tsx       # Real-time violation log
│           ├── ReliabilityGauge.tsx  # Circular gauge with dynamic colors
│           ├── TypingCadenceGraph.tsx# WPM sparkline chart
│           ├── LandingPage.tsx       # Role selection + login
│           ├── RecruiterDashboard.tsx # Recruiter analytics view
│           └── ...
├── proctoring_backend/
│   ├── proctoring_backend.py        # FastAPI server (head-pose + cadence)
│   ├── requirements.txt             # Python dependencies
│   └── face_landmarker.task         # MediaPipe model (download separately)
├── package.json
├── vite.config.ts
└── README.md
```

---

## 🔧 How It Works

### Head Pose Estimation

1. Webcam frames are captured at ~2 fps and sent as base64 via WebSocket
2. MediaPipe `FaceLandmarker` detects 478 facial landmarks
3. 6 key landmarks (nose, chin, eyes, mouth corners) are mapped to a canonical 3D face model
4. OpenCV `solvePnP` computes the rotation vector → converted to Euler angles (yaw, pitch, roll)
5. Violations triggered when **|yaw| > 25°** or **|pitch| > 20°**

### Typing Cadence Analysis

1. Every keydown in the code editor records a timestamp
2. Timestamps are batched (≥5 keystrokes) and sent every 3 seconds
3. Backend computes inter-key intervals, WPM, and variance
4. **Variance < 10ms²** with sufficient keystrokes = flagged as bot-like / suspicious

### Reliability Score

- Starts at **100%**
- **−5 points** per critical violation (no face, copy-paste, suspicious typing)
- **−3 points** per warning (head turned/tilted)
- **+0.5 recovery** per clean frame from the backend
- Gauge color: 🟢 ≥80% → 🟡 60–79% → 🔴 <60%

---

## ⚙️ Configuration

| Parameter | Location | Default | Description |
|---|---|---|---|
| `YAW_THRESHOLD` | `proctoring_backend.py` | 25° | Max head yaw before flagging |
| `PITCH_THRESHOLD` | `proctoring_backend.py` | 20° | Max head pitch before flagging |
| `SCORE_PENALTY` | `proctoring_backend.py` | 3 | Backend score penalty per violation |
| `SCORE_RECOVERY` | `proctoring_backend.py` | 0.5 | Score recovery per clean frame |
| `CADENCE_VARIANCE_THRESHOLD` | `proctoring_backend.py` | 10.0 ms² | Below this = suspicious |
| `FRAME_INTERVAL_MS` | `WebcamFeed.tsx` | 500 | Frame capture interval (2 fps) |
| `VIOLATION_THROTTLE_MS` | `useProctoring.ts` | 3000 | Same violation type cooldown |

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript 5.7, Vite 6, Recharts, Lucide Icons |
| **Backend** | Python, FastAPI, Uvicorn, WebSockets |
| **Computer Vision** | MediaPipe Tasks API (FaceLandmarker), OpenCV, NumPy |
| **Styling** | Tailwind CSS |

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">

**Built with ❤️ by [Naiteek Papriwal](https://github.com/<your-username>)**

</div>
]]>