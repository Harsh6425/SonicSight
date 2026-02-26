/**
 * useApi — Typed fetch wrappers for all SonicSight REST endpoints
 */
import { useCallback, useRef } from 'react';

export function useApi() {
  const baseUrl = '/api';

  /**
   * Generic fetch wrapper with error handling
   */
  const request = useCallback(async (path, options = {}) => {
    try {
      const url = `${baseUrl}${path}`;
      const res = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => 'Unknown error');
        console.warn(`[API] ${options.method || 'GET'} ${path} → ${res.status}: ${errorText}`);
        return null;
      }

      return await res.json();
    } catch (err) {
      console.warn(`[API] ${path} failed:`, err.message);
      return null;
    }
  }, []);

  // ── Health Check ─────────────────────────────────────────
  const checkHealth = useCallback(async () => {
    const result = await request('/health');
    return result || { status: 'error', demo_mode: true, message: 'Backend unreachable' };
  }, [request]);

  // ── Scene Analysis ───────────────────────────────────────
  const analyzeScene = useCallback(async (imageBase64, prompt = null) => {
    return await request('/analyze-scene', {
      method: 'POST',
      body: JSON.stringify({ image: imageBase64, prompt }),
    });
  }, [request]);

  // ── Safety Check ─────────────────────────────────────────
  const checkSafety = useCallback(async (sceneData, query = null) => {
    return await request('/safety-check', {
      method: 'POST',
      body: JSON.stringify({ scene: sceneData, query }),
    });
  }, [request]);

  // ── Object Registration ──────────────────────────────────
  const registerObject = useCallback(async (imageBase64, label) => {
    return await request('/objects/register', {
      method: 'POST',
      body: JSON.stringify({ image: imageBase64, label }),
    });
  }, [request]);

  // ── Object Identification ────────────────────────────────
  const identifyObject = useCallback(async (imageBase64) => {
    return await request('/objects/identify', {
      method: 'POST',
      body: JSON.stringify({ image: imageBase64 }),
    });
  }, [request]);

  // ── List Objects ─────────────────────────────────────────
  const listObjects = useCallback(async () => {
    const result = await request('/objects');
    return result || [];
  }, [request]);

  // ── Delete Object ────────────────────────────────────────
  const deleteObject = useCallback(async (label) => {
    return await request(`/objects/${encodeURIComponent(label)}`, {
      method: 'DELETE',
    });
  }, [request]);

  return {
    checkHealth,
    analyzeScene,
    checkSafety,
    registerObject,
    identifyObject,
    listObjects,
    deleteObject,
  };
}
