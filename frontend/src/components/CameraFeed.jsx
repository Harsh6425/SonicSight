import React from 'react';

export default function CameraFeed({ videoRef, canvasRef, isActive, error, onStart }) {
  return (
    <div className="camera-feed">
      {isActive ? (
        <>
          <video
            ref={videoRef}
            className="camera-feed__video"
            autoPlay
            playsInline
            muted
          />
          <div className="camera-feed__overlay" />
        </>
      ) : (
        <div className="camera-feed__placeholder">
          <div className="camera-feed__placeholder-icon">👁️‍🗨️</div>
          <p className="camera-feed__placeholder-text">
            {error || 'Tap below to activate your camera and start seeing the world through sound.'}
          </p>
          <button className="camera-feed__start-btn" onClick={onStart} aria-label="Activate Camera">
            🎥 Activate Camera
          </button>
        </div>
      )}
      <canvas ref={canvasRef} className="camera-feed__canvas" aria-hidden="true" />
    </div>
  );
}
