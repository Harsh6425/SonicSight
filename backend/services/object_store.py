"""
SonicSight — Object Store Service
Manages personal object embeddings using Amazon Nova Multimodal Embed.
"""

import json
import os
import base64
import numpy as np
import boto3
from botocore.config import Config
from pathlib import Path

OBJECTS_FILE = Path(__file__).parent.parent / "data" / "objects.json"
SIMILARITY_THRESHOLD = 0.85


def get_bedrock_client():
    return boto3.client(
        "bedrock-runtime",
        region_name=os.getenv("AWS_REGION", "us-east-1"),
        config=Config(read_timeout=30, retries={"max_attempts": 2}),
    )


class ObjectStore:
    """In-memory object embedding store with JSON persistence."""

    def __init__(self):
        self.objects: dict[str, dict] = {}
        self._load()

    def _load(self):
        """Load stored objects from JSON file."""
        if OBJECTS_FILE.exists():
            try:
                with open(OBJECTS_FILE, "r") as f:
                    data = json.load(f)
                    self.objects = data
            except (json.JSONDecodeError, IOError):
                self.objects = {}

    def _save(self):
        """Persist objects to JSON file."""
        OBJECTS_FILE.parent.mkdir(parents=True, exist_ok=True)
        with open(OBJECTS_FILE, "w") as f:
            json.dump(self.objects, f, indent=2)

    def _get_embedding(self, image_base64: str) -> list[float] | None:
        """Generate multimodal embedding from an image using Nova Embed."""
        client = get_bedrock_client()

        body = json.dumps({
            "inputImage": image_base64,
            "embeddingConfig": {"outputEmbeddingLength": 1024},
        })

        try:
            response = client.invoke_model(
                modelId=os.getenv("NOVA_EMBED_MODEL", "amazon.nova-embed-multimodal-v1:0"),
                contentType="application/json",
                accept="application/json",
                body=body,
            )
            result = json.loads(response["body"].read())
            return result.get("embedding", None)
        except Exception as e:
            print(f"Embedding error: {e}")
            return None

    def _cosine_similarity(self, a: list[float], b: list[float]) -> float:
        """Compute cosine similarity between two vectors."""
        a_np = np.array(a)
        b_np = np.array(b)
        dot = np.dot(a_np, b_np)
        norm_a = np.linalg.norm(a_np)
        norm_b = np.linalg.norm(b_np)
        if norm_a == 0 or norm_b == 0:
            return 0.0
        return float(dot / (norm_a * norm_b))

    def register_object(self, image_base64: str, label: str, object_type: str = "item") -> dict:
        """
        Register a personal object with its embedding.

        Args:
            image_base64: Base64-encoded image of the object
            label: User's label for the object (e.g., "My House Keys")
            object_type: Category (keys, medication, wallet, etc.)

        Returns:
            dict with registration result
        """
        embedding = self._get_embedding(image_base64)

        if embedding is None:
            return {"success": False, "error": "Failed to generate embedding"}

        obj_id = f"obj_{len(self.objects) + 1}_{label.lower().replace(' ', '_')}"
        self.objects[obj_id] = {
            "label": label,
            "type": object_type,
            "embedding": embedding,
        }
        self._save()

        return {
            "success": True,
            "object_id": obj_id,
            "label": label,
            "type": object_type,
            "total_objects": len(self.objects),
        }

    def identify_object(self, image_base64: str) -> dict:
        """
        Identify a personal object by comparing with stored embeddings.

        Args:
            image_base64: Base64-encoded image to identify

        Returns:
            dict with match result
        """
        if not self.objects:
            return {"success": True, "match": False, "reason": "No objects registered"}

        embedding = self._get_embedding(image_base64)
        if embedding is None:
            return {"success": False, "error": "Failed to generate embedding"}

        best_match = None
        best_score = 0.0

        for obj_id, obj_data in self.objects.items():
            score = self._cosine_similarity(embedding, obj_data["embedding"])
            if score > best_score:
                best_score = score
                best_match = {
                    "object_id": obj_id,
                    "label": obj_data["label"],
                    "type": obj_data["type"],
                    "confidence": round(score, 3),
                }

        if best_match and best_score >= SIMILARITY_THRESHOLD:
            return {"success": True, "match": True, **best_match}
        else:
            return {
                "success": True,
                "match": False,
                "best_candidate": best_match,
                "reason": f"No match above {SIMILARITY_THRESHOLD} threshold",
            }

    def list_objects(self) -> list[dict]:
        """List all registered objects (without embeddings)."""
        return [
            {"object_id": obj_id, "label": d["label"], "type": d["type"]}
            for obj_id, d in self.objects.items()
        ]

    def delete_object(self, object_id: str) -> bool:
        """Delete a registered object."""
        if object_id in self.objects:
            del self.objects[object_id]
            self._save()
            return True
        return False


# Singleton instance
object_store = ObjectStore()
