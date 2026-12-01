# Smart Medicine Dispenser with Facial Recognition

A hardware + software system designed to automate medication schedules and ensure the right person receives the right dose. It secures dispensing by verifying the user’s face before triggering the mechanism.

## How It Works
- The Arduino handles physical pill dispensing using a servo motor and buzzer feedback.
- An ESP32-CAM captures an image when a dispense request is made and sends it to the backend for facial verification.
- A FastAPI backend manages schedules, runs recognition checks via a MobileFaceNet model, and decides whether to allow dispensing.
- A web dashboard is used to set medication schedules and manage registered users.

## Goal of the Project
To build an end-to-end system that blends IoT hardware, backend infrastructure, and lightweight AI models into a real-world assistive tool. The project focuses on security, automation, and practical application of ML inside a physical device workflow.

## Why This Matters
Medication mistakes and missed doses are common, especially for elderly or dependent patients. This system attempts to solve that using automation, identity verification, and scheduled control — demonstrating how software + AI can improve healthcare reliability in everyday settings.

## Run it

| Part | Folder | Start |
|---|---|---|
| Schedules + dispense API (FastAPI, :8000) | `backend/` | `cd backend && ../.venv/bin/uvicorn app.main:app --port 8000` |
| Face verification (MobileFaceNet ONNX + MediaPipe, :8001) | `facial-recognition/` | `.venv/bin/python facial-recognition/app.py` |
| Dashboard (Vite + React + shadcn/ui) | `frontend/` | `cd frontend && npm install && npm run dev` |
| Dispenser firmware (servo + buzzer) | `arduino/dispenser/` | flash `dispenser.ino`; `backend/app/serial_bridge.py` relays serial commands |

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt -r facial-recognition/requirements.txt
.venv/bin/python facial-recognition/test_onnx.py   # loads the model: 112x112 face -> 128-d embedding
```

Faces are matched by cosine similarity against stored embeddings (threshold 0.4). Registered embeddings live in `facial-recognition/db.sqlite`, which is created on first run and kept out of git because it holds biometric data.
