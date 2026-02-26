"""
SonicSight — Safety Reasoning Engine
Uses Amazon Nova Lite for contextual safety evaluation.
"""

import json
import os
import boto3
from botocore.config import Config


def get_bedrock_client():
    return boto3.client(
        "bedrock-runtime",
        region_name=os.getenv("AWS_REGION", "us-east-1"),
        config=Config(read_timeout=30, retries={"max_attempts": 2}),
    )


SAFETY_PROMPT_TEMPLATE = """You are a safety reasoning AI for a visually impaired person.
Current scene: {scene_description}
Detected objects: {objects}
Detected hazards: {hazards}
User query: {query}

Task: Evaluate safety and provide actionable guidance.
Rules:
1. If crossing street: Confirm walk signal + no approaching vehicles
2. If stairs: Count steps if visible, mention handrail presence
3. If obstacles: Describe location (left/right/center) and height
4. If crowd: Estimate density, suggest path
5. Always be specific about direction and distance

Respond ONLY with valid JSON (no markdown, no code fences):
{{"safe": true/false, "urgency": "low|medium|high", "guidance": "specific actionable guidance", "details": "additional context"}}"""


def evaluate_safety(scene_data: dict, user_query: str = "") -> dict:
    """
    Evaluate safety of the current scene using Nova Lite reasoning.

    Args:
        scene_data: Scene analysis result from scene_analyzer
        user_query: Optional user question about safety

    Returns:
        dict with safe, urgency, guidance, details
    """
    client = get_bedrock_client()

    prompt = SAFETY_PROMPT_TEMPLATE.format(
        scene_description=scene_data.get("description", "Unknown scene"),
        objects=", ".join(scene_data.get("objects", [])),
        hazards=", ".join(scene_data.get("hazards", [])),
        query=user_query or "Is it safe to proceed?",
    )

    body = json.dumps({
        "messages": [{"role": "user", "content": [{"text": prompt}]}],
        "max_tokens": 200,
        "temperature": 0.2,
        "top_p": 0.9,
    })

    try:
        response = client.invoke_model(
            modelId=os.getenv("NOVA_LITE_MODEL", "us.amazon.nova-lite-v1:0"),
            contentType="application/json",
            accept="application/json",
            body=body,
        )

        result = json.loads(response["body"].read())
        text_content = result["output"]["message"]["content"][0]["text"]

        # Parse JSON
        cleaned = text_content.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.split("\n", 1)[1]
            cleaned = cleaned.rsplit("```", 1)[0]
        cleaned = cleaned.strip()

        safety_data = json.loads(cleaned)
        return {
            "success": True,
            "safe": safety_data.get("safe", False),
            "urgency": safety_data.get("urgency", "medium"),
            "guidance": safety_data.get("guidance", "Proceed with caution."),
            "details": safety_data.get("details", ""),
        }

    except json.JSONDecodeError:
        return {
            "success": True,
            "safe": False,
            "urgency": "medium",
            "guidance": text_content[:200] if 'text_content' in dir() else "Unable to assess safety. Proceed with caution.",
            "details": "",
        }
    except Exception as e:
        return {
            "success": False,
            "safe": False,
            "urgency": "high",
            "guidance": "Safety system unavailable. Please proceed with extreme caution.",
            "details": str(e),
        }


def auto_safety_check(scene_data: dict) -> dict | None:
    """
    Automatically trigger safety checks for hazardous scenes.
    Returns safety evaluation if hazards detected, None otherwise.
    """
    hazards = scene_data.get("hazards", [])
    if not hazards:
        return None

    # High-priority hazard keywords
    urgent_keywords = ["traffic", "car", "vehicle", "stairs", "drop", "water", "construction"]
    is_urgent = any(
        keyword in " ".join(hazards).lower() for keyword in urgent_keywords
    )

    if is_urgent or len(hazards) >= 2:
        return evaluate_safety(scene_data)

    return None
