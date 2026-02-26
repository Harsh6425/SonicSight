import React from 'react';

export default function ScenePanel({ scene, loading }) {
  if (!scene && !loading) return null;

  return (
    <div className="scene-panel" role="region" aria-label="Scene Description" aria-live="polite">
      <div className="scene-panel__header">
        <span className="scene-panel__title">
          {loading ? '⏳ Analyzing...' : '👁️ Scene'}
        </span>
        {scene?.scene_type && (
          <span className="scene-panel__type">{scene.scene_type}</span>
        )}
      </div>

      {scene?.description && (
        <p className="scene-panel__description" key={scene.description}>
          {scene.description}
        </p>
      )}

      <div className="scene-panel__meta">
        {/* Hazards */}
        {scene?.hazards?.map((hazard, i) => (
          <span key={`h-${i}`} className="scene-panel__tag scene-panel__tag--hazard">
            ⚠️ {hazard}
          </span>
        ))}

        {/* People */}
        {scene?.people_count > 0 && (
          <span className="scene-panel__tag scene-panel__tag--people">
            👤 {scene.people_count} {scene.people_count === 1 ? 'person' : 'people'}
          </span>
        )}

        {/* Detected text */}
        {scene?.text_detected?.map((text, i) => (
          <span key={`t-${i}`} className="scene-panel__tag scene-panel__tag--text">
            📝 "{text}"
          </span>
        ))}

        {/* Objects */}
        {scene?.objects?.slice(0, 4).map((obj, i) => (
          <span key={`o-${i}`} className="scene-panel__tag scene-panel__tag--object">
            {obj}
          </span>
        ))}
      </div>

      {scene?.navigation_hint && (
        <div className="scene-panel__navigation">
          🧭 {scene.navigation_hint}
        </div>
      )}
    </div>
  );
}
