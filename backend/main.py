"""
SonicSight — FastAPI Backend Server
Real-time spatial assistant API powered by Amazon Nova AI.
"""

import os
import json
import base64
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

from services.scene_analyzer import analyze_scene, get_demo_scene
from services.safety_engine import evaluate_safety, auto_safety_check
from services.sonic_proxy import handle_sonic_websocket
from services.object_store import object_store


# ── Pydantic Models ──────────────────────────────────────────

class SceneRequest(BaseModel):
    image: str  # base64-encoded JPEG
    prompt: str | None = None

class SafetyRequest(BaseModel):
    scene: dict
    query: str = "Is it safe to proceed?"

class ObjectRegisterRequest(BaseModel):
    image: str  # base64-encoded JPEG
    label: str
    type: str = "item"

class ObjectIdentifyRequest(BaseModel):
    image: str  # base64-encoded JPEG


# ── App Setup ────────────────────────────────────────────────

# Check if AWS credentials are available
def has_aws_credentials() -> bool:
    try:
        import boto3
        sts = boto3.client("sts", region_name=os.getenv("AWS_REGION", "us-east-1"))
        sts.get_caller_identity()
        return True
    except Exception:
        return False

DEMO_MODE = not has_aws_credentials()

app = FastAPI(
    title="SonicSight API",
    description="Real-time spatial assistant for the visually impaired",
    version="1.0.0",
)

# CORS for frontend dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Routes ───────────────────────────────────────────────────

@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "demo_mode": DEMO_MODE,
        "message": "SonicSight API is running"
            + (" (demo mode — no AWS credentials)" if DEMO_MODE else " (live AWS mode)"),
    }


@app.post("/api/analyze-scene")
async def analyze_scene_endpoint(request: SceneRequest):
    """Analyze a camera frame for scene understanding."""
    if DEMO_MODE:
        return get_demo_scene()

    result = analyze_scene(request.image, request.prompt)
    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error", "Analysis failed"))
    return result


@app.post("/api/safety-check")
async def safety_check_endpoint(request: SafetyRequest):
    """Evaluate safety of a scene."""
    if DEMO_MODE:
        has_hazards = len(request.scene.get("hazards", [])) > 0
        return {
            "success": True,
            "safe": not has_hazards,
            "urgency": "high" if has_hazards else "low",
            "guidance": "Hazards detected — proceed with caution." if has_hazards else "Area appears safe.",
            "details": "Demo mode — simulated safety check",
        }

    result = evaluate_safety(request.scene, request.query)
    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error", "Safety check failed"))
    return result


@app.post("/api/objects/register")
async def register_object_endpoint(request: ObjectRegisterRequest):
    """Register a personal object with its embedding."""
    if DEMO_MODE:
        return {
            "success": True,
            "object_id": f"demo_{request.label.lower().replace(' ', '_')}",
            "label": request.label,
            "type": request.type,
            "total_objects": 1,
            "message": "Demo mode — object simulated",
        }

    result = object_store.register_object(request.image, request.label, request.type)
    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error", "Registration failed"))
    return result


@app.post("/api/objects/identify")
async def identify_object_endpoint(request: ObjectIdentifyRequest):
    """Identify a personal object from camera frame."""
    if DEMO_MODE:
        return {
            "success": True,
            "match": True,
            "label": "Demo Object",
            "type": "item",
            "confidence": 0.92,
            "message": "Demo mode — simulated match",
        }

    result = object_store.identify_object(request.image)
    return result


@app.get("/api/objects")
async def list_objects_endpoint():
    """List all registered personal objects."""
    return object_store.list_objects()


@app.delete("/api/objects/{object_id}")
async def delete_object_endpoint(object_id: str):
    """Delete a registered object."""
    if object_store.delete_object(object_id):
        return {"success": True}
    raise HTTPException(status_code=404, detail="Object not found")


@app.websocket("/api/sonic")
async def sonic_websocket_endpoint(websocket: WebSocket):
    """WebSocket endpoint for Nova Sonic voice interaction."""
    await websocket.accept()
    try:
        await handle_sonic_websocket(websocket)
    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[Sonic WS] Error: {e}")
        try:
            await websocket.close()
        except Exception:
            pass


# ── Static File Serving (Production) ────────────────────────

FRONTEND_DIST = Path(__file__).parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        """Serve the React SPA for any non-API route."""
        file_path = FRONTEND_DIST / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(file_path)
        return FileResponse(FRONTEND_DIST / "index.html")


# ── Entry Point ──────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    print(f"\n🔊 SonicSight API starting on port {port}")
    print(f"   Mode: {'DEMO' if DEMO_MODE else 'LIVE (AWS Bedrock)'}")
    print(f"   Health: http://localhost:{port}/api/health\n")
    uvicorn.run(app, host="0.0.0.0", port=port)
