"""
SonicSight — Scene Analyzer Service
Uses Amazon Nova Lite (us.amazon.nova-lite-v1:0) for real-time scene understanding.
"""

import json
import base64
import boto3
import os
from botocore.config import Config


def get_bedrock_client():
    """Create a Bedrock Runtime client."""
    return boto3.client(
        "bedrock-runtime",
        region_name=os.getenv("AWS_REGION", "us-east-1"),
        config=Config(read_timeout=30, retries={"max_attempts": 2}),
    )


def analyze_scene(image_base64: str, custom_prompt: str = None) -> dict:
    """
    Analyze a camera frame using Nova Lite multimodal vision.

    Args:
        image_base64: Base64-encoded JPEG image
        custom_prompt: Optional override for the analysis prompt

    Returns:
        dict with scene_type, description, hazards, text_detected, people_count
    """
    client = get_bedrock_client()

    prompt = custom_prompt or (
        "You are a visual assistant for a visually impaired person. "
        "Analyze this image and respond ONLY with valid JSON (no markdown, no code fences). "
        "Focus on: navigation hazards, readable text, people, and spatial layout. "
        "JSON format: "
        '{"scene_type": "indoor|outdoor|transition", '
        '"description": "max 20 word description", '
        '"hazards": ["list of hazards"], '
        '"text_detected": ["any readable text"], '
        '"people_count": 0, '
        '"objects": ["notable objects"], '
        '"navigation_hint": "brief directional guidance"}'
    )

    body = json.dumps({
        "messages": [
            {
                "role": "user",
                "content": [
                    {
                        "image": {
                            "format": "jpeg",
                            "source": {"bytes": image_base64},
                        }
                    },
                    {"text": prompt},
                ],
            }
        ],
        "max_tokens": 300,
        "temperature": 0.3,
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

        # Try to parse JSON from the response
        # Strip potential markdown fences
        cleaned = text_content.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.split("\n", 1)[1]
            cleaned = cleaned.rsplit("```", 1)[0]
        cleaned = cleaned.strip()

        scene_data = json.loads(cleaned)
        return {
            "success": True,
            "scene_type": scene_data.get("scene_type", "unknown"),
            "description": scene_data.get("description", "Unable to describe scene"),
            "hazards": scene_data.get("hazards", []),
            "text_detected": scene_data.get("text_detected", []),
            "people_count": scene_data.get("people_count", 0),
            "objects": scene_data.get("objects", []),
            "navigation_hint": scene_data.get("navigation_hint", ""),
        }

    except json.JSONDecodeError:
        # If model didn't return valid JSON, wrap the text response
        return {
            "success": True,
            "scene_type": "unknown",
            "description": text_content[:100] if 'text_content' in dir() else "Scene analysis completed",
            "hazards": [],
            "text_detected": [],
            "people_count": 0,
            "objects": [],
            "navigation_hint": "",
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "scene_type": "unknown",
            "description": "Unable to analyze scene",
            "hazards": [],
            "text_detected": [],
            "people_count": 0,
            "objects": [],
            "navigation_hint": "",
        }


def get_demo_scene() -> dict:
    """Return a simulated scene for demo/fallback mode."""
    return {
        "success": True,
        "scene_type": "outdoor",
        "description": "A crosswalk with traffic lights ahead. Pedestrian signal is red.",
        "hazards": ["active traffic", "red pedestrian signal"],
        "text_detected": ["WALK", "DON'T WALK"],
        "people_count": 3,
        "objects": ["traffic light", "crosswalk", "cars", "sidewalk"],
        "navigation_hint": "Wait at the curb. Do not cross yet.",
    }
