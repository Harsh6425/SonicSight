import React, { useState, useRef, useEffect } from 'react';

export default function ObjectTrainer({ isOpen, onClose, onRegister, registeredObjects = [] }) {
  const [label, setLabel] = useState('');
  const [captured, setCaptured] = useState(null);
  const [saving, setSaving] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  // Start camera when modal opens
  useEffect(() => {
    if (isOpen) {
      startCamera();
    }
    return () => stopCamera();
  }, [isOpen]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      console.error('Camera error:', err);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    canvas.width = 640;
    canvas.height = 480;
    ctx.drawImage(videoRef.current, 0, 0, 640, 480);
    const base64 = canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
    setCaptured(base64);
  };

  const handleSave = async () => {
    if (!captured || !label.trim()) return;
    setSaving(true);
    try {
      await onRegister(captured, label.trim());
      setCaptured(null);
      setLabel('');
    } finally {
      setSaving(false);
    }
  };

  const handleRetake = () => {
    setCaptured(null);
    setLabel('');
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal__header">
          <h2 className="modal__title">📸 Train Object</h2>
          <button className="modal__close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="modal__viewfinder">
          {captured ? (
            <img
              src={`data:image/jpeg;base64,${captured}`}
              alt="Captured object"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <>
              <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div className="modal__crosshair" />
            </>
          )}
        </div>

        <canvas ref={canvasRef} style={{ display: 'none' }} />

        {captured ? (
          <>
            <input
              className="modal__input"
              type="text"
              placeholder="Name this object (e.g., My House Keys)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              autoFocus
              maxLength={50}
              aria-label="Object label"
            />
            <div className="modal__actions">
              <button className="btn btn--secondary" onClick={handleRetake}>
                ↩️ Retake
              </button>
              <button
                className="btn btn--primary"
                onClick={handleSave}
                disabled={!label.trim() || saving}
              >
                {saving ? <span className="spinner" /> : '💾 Save'}
              </button>
            </div>
          </>
        ) : (
          <div className="modal__actions">
            <button className="btn btn--primary" onClick={capturePhoto}>
              📷 Capture
            </button>
          </div>
        )}

        {registeredObjects.length > 0 && (
          <div className="object-gallery">
            <div className="object-gallery__title">Saved Objects ({registeredObjects.length})</div>
            <div className="object-gallery__list">
              {registeredObjects.map((obj, i) => (
                <div key={i} className="object-gallery__item">
                  <span className="object-gallery__item-icon">🏷️</span>
                  {obj.label}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
