import React, { useState, useCallback, useEffect, useRef } from 'react';
import CameraFeed from './components/CameraFeed.jsx';
import VoiceButton from './components/VoiceButton.jsx';
import ScenePanel from './components/ScenePanel.jsx';
import SafetyAlert from './components/SafetyAlert.jsx';
import ObjectTrainer from './components/ObjectTrainer.jsx';
import Onboarding from './components/Onboarding.jsx';
import { useCamera } from './hooks/useCamera.js';
import { useVoice } from './hooks/useVoice.js';
import { useApi } from './hooks/useApi.js';

export default function App() {
  // ── State ──────────────────────────────────────────────────
  const [showOnboarding, setShowOnboarding] = useState(
    !localStorage.getItem('sonicsight_onboarded')
  );
  const [demoMode, setDemoMode] = useState(true);
  const [scene, setScene] = useState(null);
  const [safety, setSafety] = useState(null);
  const [showObjectTrainer, setShowObjectTrainer] = useState(false);
  const [registeredObjects, setRegisteredObjects] = useState([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [messages, setMessages] = useState([]);
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [hasAutoStarted, setHasAutoStarted] = useState(false);

  // Refs to avoid stale closures
  const isAnalyzingRef = useRef(false);
  const autoAnalyzeRef = useRef(true);
  const voiceRef = useRef(null);

  // Keep refs in sync
  useEffect(() => { autoAnalyzeRef.current = autoAnalyze; }, [autoAnalyze]);

  // ── API ────────────────────────────────────────────────────
  const api = useApi();

  // ── Voice Callbacks ────────────────────────────────────────
  const handleTranscript = useCallback((text) => {
    setMessages(prev => [...prev.slice(-4), { role: 'user', text }]);
  }, []);

  const handleResponse = useCallback((text) => {
    setMessages(prev => [...prev.slice(-4), { role: 'assistant', text }]);
  }, []);

  // ── Voice (declared BEFORE handleFrame so we can use it) ──
  const voice = useVoice({
    onTranscript: handleTranscript,
    onResponse: handleResponse,
  });

  // Store voice in ref for use in callbacks
  useEffect(() => { voiceRef.current = voice; }, [voice]);

  // ── Scene Frame Handler ────────────────────────────────────
  const handleFrame = useCallback(async (imageBase64) => {
    if (isAnalyzingRef.current || !autoAnalyzeRef.current) return;
    isAnalyzingRef.current = true;
    setIsAnalyzing(true);

    try {
      const result = await api.analyzeScene(imageBase64);
      if (result?.success) {
        setScene(result);

        // Auto safety check if hazards detected
        if (result.hazards && result.hazards.length > 0) {
          const safetyResult = await api.checkSafety(result);
          if (safetyResult?.success) {
            setSafety(safetyResult);

            // Speak urgent safety alerts
            if (safetyResult.urgency === 'high' && !safetyResult.safe) {
              voiceRef.current?.speak?.(`Caution! ${safetyResult.guidance}`);
            }
          }
        }
      }
    } catch (err) {
      console.error('Scene analysis error:', err);
    } finally {
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
    }
  }, [api]);

  // ── Camera ─────────────────────────────────────────────────
  const camera = useCamera({
    interval: 4000,
    onFrame: handleFrame,
  });

  // ── Auto-start camera after onboarding ─────────────────────
  useEffect(() => {
    if (!showOnboarding && !hasAutoStarted) {
      setHasAutoStarted(true);
      // Auto-start camera after a brief delay for the UI to settle
      const timer = setTimeout(() => {
        camera.startCamera();
        // Announce to the user via speech
        setTimeout(() => {
          voiceRef.current?.speak?.('Camera activated. Point your phone at your surroundings. Tap the bottom of the screen to talk to me.');
        }, 1500);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [showOnboarding, hasAutoStarted]);

  // ── Health Check ───────────────────────────────────────────
  useEffect(() => {
    api.checkHealth().then(health => {
      setDemoMode(health.demo_mode ?? true);
    });
  }, []);

  // ── Load registered objects ────────────────────────────────
  useEffect(() => {
    api.listObjects().then(objects => setRegisteredObjects(objects));
  }, []);

  // ── Object Registration ────────────────────────────────────
  const handleRegisterObject = useCallback(async (imageBase64, label) => {
    const result = await api.registerObject(imageBase64, label);
    if (result?.success) {
      setRegisteredObjects(prev => [...prev, { label, type: 'item' }]);
      voiceRef.current?.speak?.(`Saved. I'll remember your ${label}.`);
    }
  }, [api]);

  // ── Manual Analyze ─────────────────────────────────────────
  const handleManualAnalyze = useCallback(() => {
    if (camera.isActive) {
      const frame = camera.captureFrame();
      if (frame) {
        const prevAuto = autoAnalyzeRef.current;
        autoAnalyzeRef.current = true;
        handleFrame(frame).finally(() => {
          autoAnalyzeRef.current = prevAuto;
        });
      }
    }
  }, [camera, handleFrame]);

  // ── Render ─────────────────────────────────────────────────
  if (showOnboarding) {
    return <Onboarding onComplete={() => setShowOnboarding(false)} />;
  }

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="header__logo">
          <div className="header__icon">👁️</div>
          <h1 className="header__title">SonicSight</h1>
        </div>
        <div className="header__status">
          <span className={`header__status-dot ${demoMode ? 'header__status-dot--demo' : ''}`} />
          {demoMode ? 'Demo Mode' : 'Live'}
        </div>
      </header>

      {/* Camera */}
      <CameraFeed
        videoRef={camera.videoRef}
        canvasRef={camera.canvasRef}
        isActive={camera.isActive}
        error={camera.error}
        onStart={camera.startCamera}
      />

      {/* Safety Alert */}
      <SafetyAlert safety={safety} onDismiss={() => setSafety(null)} />

      {/* Transcript Bubbles */}
      {messages.length > 0 && (
        <div className="transcript" aria-label="Conversation">
          {messages.map((msg, i) => (
            <div key={i} className={`transcript__bubble transcript__bubble--${msg.role}`}>
              {msg.text}
            </div>
          ))}
        </div>
      )}

      {/* Voice Button — full-width bottom tap zone for blind users */}
      <VoiceButton
        status={voice.status}
        onToggle={voice.toggleVoice}
        isSupported={voice.isSupported}
      />

      {/* Controls Bar — small icons, top-right for sighted helpers */}
      {camera.isActive && (
        <div className="controls-bar">
          <button
            className="controls-bar__btn"
            onClick={camera.toggleFacing}
            title="Switch Camera"
            aria-label="Switch Camera"
          >
            🔄
          </button>

          <button
            className={`controls-bar__btn ${autoAnalyze ? 'controls-bar__btn--active' : ''}`}
            onClick={() => setAutoAnalyze(prev => !prev)}
            title={autoAnalyze ? 'Auto-analyze ON' : 'Auto-analyze OFF'}
            aria-label="Toggle auto scene analysis"
          >
            {autoAnalyze ? '🔍' : '⏸️'}
          </button>

          <button
            className="controls-bar__btn"
            onClick={() => setShowObjectTrainer(true)}
            title="Train Personal Object"
            aria-label="Train Personal Object"
          >
            🏷️
          </button>

          <button
            className="controls-bar__btn"
            onClick={handleManualAnalyze}
            title="Analyze Now"
            aria-label="Analyze current scene"
          >
            {isAnalyzing ? <span className="spinner" /> : '⚡'}
          </button>
        </div>
      )}

      {/* Scene Panel */}
      <ScenePanel scene={scene} loading={isAnalyzing} />

      {/* Object Trainer Modal */}
      <ObjectTrainer
        isOpen={showObjectTrainer}
        onClose={() => setShowObjectTrainer(false)}
        onRegister={handleRegisterObject}
        registeredObjects={registeredObjects}
      />
    </div>
  );
}
