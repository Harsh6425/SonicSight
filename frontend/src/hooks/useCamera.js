/**
 * useCamera — Camera stream & frame capture hook
 */
import { useRef, useState, useCallback, useEffect } from 'react';

export function useCamera({ interval = 3000, onFrame = null } = {}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const intervalRef = useRef(null);
  const onFrameRef = useRef(onFrame);

  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState(null);
  const [facingMode, setFacingMode] = useState('environment');

  // Keep onFrame ref current to avoid stale closures
  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  const stopCamera = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
  }, []);

  const captureFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return null;
    if (videoRef.current.readyState < 2) return null; // HAVE_CURRENT_DATA

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    canvas.width = 640;
    canvas.height = 480;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Get base64 JPEG (strip data URL prefix)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    const base64 = dataUrl.split(',')[1];
    return base64;
  }, []);

  const startCamera = useCallback(async (facing) => {
    // Stop existing stream first
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    const mode = facing || facingMode;

    try {
      setError(null);
      const constraints = {
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setIsActive(true);

      // Start auto-capture interval
      if (interval > 0) {
        // Give camera a moment to stabilize
        setTimeout(() => {
          const frame = captureFrame();
          if (frame && onFrameRef.current) onFrameRef.current(frame);
        }, 1000);

        intervalRef.current = setInterval(() => {
          const frame = captureFrame();
          if (frame && onFrameRef.current) onFrameRef.current(frame);
        }, interval);
      }
    } catch (err) {
      const message = err.name === 'NotAllowedError'
        ? 'Camera access denied. Please allow camera permissions.'
        : err.name === 'NotFoundError'
          ? 'No camera found on this device.'
          : `Camera error: ${err.message}`;
      setError(message);
      setIsActive(false);
    }
  }, [facingMode, interval, captureFrame]);

  const toggleFacing = useCallback(() => {
    const newMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(newMode);
    // Restart camera with new facing mode
    startCamera(newMode);
  }, [facingMode, startCamera]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  return {
    videoRef,
    canvasRef,
    isActive,
    error,
    facingMode,
    startCamera,
    stopCamera,
    captureFrame,
    toggleFacing,
  };
}
