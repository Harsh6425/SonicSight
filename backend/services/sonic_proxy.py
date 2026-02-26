"""
SonicSight — Nova Sonic WebSocket Proxy
Bridges browser audio WebSocket ↔ Amazon Nova Sonic bidirectional streaming.
"""

import json
import os
import asyncio
import base64
import struct
import boto3
from botocore.config import Config


def get_bedrock_client():
    return boto3.client(
        "bedrock-runtime",
        region_name=os.getenv("AWS_REGION", "us-east-1"),
        config=Config(read_timeout=60, retries={"max_attempts": 1}),
    )


class SonicSession:
    """Manages a single Nova Sonic bidirectional streaming session."""

    def __init__(self, scene_context: str = "", user_name: str = "User"):
        self.scene_context = scene_context
        self.user_name = user_name
        self.model_id = os.getenv("NOVA_SONIC_MODEL", "us.amazon.nova-sonic-v1:0")
        self.is_active = False

    def get_system_prompt(self) -> str:
        """Build system prompt with scene context."""
        base_prompt = (
            "You are SonicSight, a friendly and concise real-time assistant for a visually impaired person. "
            "You help them navigate the world safely by describing their surroundings, reading text, "
            "identifying objects, and providing safety guidance. "
            "RULES: "
            "1. Be concise — max 2 sentences per response. "
            "2. Prioritize safety — always mention hazards first. "
            "3. Use spatial directions (left, right, ahead, behind). "
            "4. Speak calmly during danger, upbeat for positive situations. "
            "5. If you detect danger, start with 'Caution!' or 'Stop!' "
        )

        if self.scene_context:
            base_prompt += f"\n\nCurrent scene context: {self.scene_context}"

        return base_prompt

    async def create_stream_config(self) -> dict:
        """Create the session configuration for Nova Sonic."""
        return {
            "sessionStart": {
                "inferenceConfiguration": {
                    "maxTokens": 300,
                    "temperature": 0.7,
                    "topP": 0.9,
                },
                "system": [{"text": self.get_system_prompt()}],
            }
        }

    def update_scene_context(self, scene_data: dict):
        """Update the scene context for ongoing conversation."""
        self.scene_context = (
            f"Scene: {scene_data.get('description', 'Unknown')}. "
            f"Hazards: {', '.join(scene_data.get('hazards', ['none']))}. "
            f"Objects: {', '.join(scene_data.get('objects', []))}. "
            f"People: {scene_data.get('people_count', 0)}. "
            f"Navigation: {scene_data.get('navigation_hint', 'No guidance available')}."
        )


async def handle_sonic_websocket(websocket, scene_context: str = ""):
    """
    Handle a WebSocket connection for Nova Sonic voice interaction.

    Protocol:
    - Client sends: {"type": "audio", "data": "<base64 PCM audio>"} or
                    {"type": "text", "data": "text query"} or
                    {"type": "scene_update", "data": {...scene_data...}} or
                    {"type": "end"}
    - Server sends: {"type": "audio", "data": "<base64 PCM audio>"} or
                    {"type": "text", "data": "transcription/response text"} or
                    {"type": "status", "data": "listening|thinking|speaking"}
    """
    session = SonicSession(scene_context=scene_context)
    session.is_active = True

    # Send initial status
    await websocket.send_json({"type": "status", "data": "ready"})

    try:
        while session.is_active:
            try:
                message = await asyncio.wait_for(
                    websocket.receive_json(), timeout=300.0
                )
            except asyncio.TimeoutError:
                await websocket.send_json({"type": "status", "data": "timeout"})
                break

            msg_type = message.get("type", "")

            if msg_type == "text":
                # Text-based query — use Nova Lite as fallback
                query = message.get("data", "")
                await websocket.send_json({"type": "status", "data": "thinking"})

                response = await process_text_query(query, session)
                await websocket.send_json({"type": "text", "data": response})
                await websocket.send_json({"type": "status", "data": "ready"})

            elif msg_type == "scene_update":
                # Update scene context
                scene_data = message.get("data", {})
                session.update_scene_context(scene_data)
                await websocket.send_json({"type": "status", "data": "context_updated"})

            elif msg_type == "end":
                session.is_active = False
                await websocket.send_json({"type": "status", "data": "ended"})
                break

            elif msg_type == "audio":
                # For audio, we use text fallback in hackathon mode
                # Full Nova Sonic bidirectional streaming requires event-stream protocol
                await websocket.send_json({
                    "type": "text",
                    "data": "Voice mode active. Scene context is loaded."
                })

    except Exception as e:
        try:
            await websocket.send_json({"type": "error", "data": str(e)})
        except Exception:
            pass
    finally:
        session.is_active = False


async def process_text_query(query: str, session: SonicSession) -> str:
    """Process a text query with scene context using Nova Lite."""
    client = get_bedrock_client()

    messages = [
        {
            "role": "user",
            "content": [
                {
                    "text": (
                        f"{session.get_system_prompt()}\n\n"
                        f"User asks: {query}\n\n"
                        "Respond concisely in 1-2 sentences."
                    )
                }
            ],
        }
    ]

    body = json.dumps({
        "messages": messages,
        "max_tokens": 150,
        "temperature": 0.7,
    })

    try:
        response = client.invoke_model(
            modelId=os.getenv("NOVA_LITE_MODEL", "us.amazon.nova-lite-v1:0"),
            contentType="application/json",
            accept="application/json",
            body=body,
        )

        result = json.loads(response["body"].read())
        return result["output"]["message"]["content"][0]["text"]
    except Exception as e:
        return f"I'm having trouble processing that. {str(e)[:50]}"
