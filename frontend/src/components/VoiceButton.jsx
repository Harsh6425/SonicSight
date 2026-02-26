import React from 'react';

export default function VoiceButton({ status, onToggle, isSupported }) {
  const labels = {
    idle: 'Tap here to speak',
    listening: 'Listening... tap to stop',
    thinking: 'Processing...',
    speaking: 'Speaking... tap to interrupt',
  };

  const icons = {
    idle: '🎤',
    listening: '👂',
    thinking: '💭',
    speaking: '🔊',
  };

  if (!isSupported) {
    return (
      <button
        className="voice-zone voice-zone--disabled"
        disabled
        aria-label="Voice not supported on this device"
      >
        <span className="voice-zone__icon">🚫</span>
        <span className="voice-zone__label">Voice not available</span>
      </button>
    );
  }

  const stateClass = status !== 'idle' ? `voice-zone--${status}` : '';

  return (
    <button
      className={`voice-zone ${stateClass}`}
      onClick={onToggle}
      aria-label={labels[status]}
      aria-live="polite"
      role="button"
    >
      {/* Pulse rings when listening */}
      {status === 'listening' && (
        <div className="voice-zone__rings">
          <span className="voice-zone__ring" />
          <span className="voice-zone__ring" />
          <span className="voice-zone__ring" />
        </div>
      )}

      <div className="voice-zone__content">
        {status === 'listening' ? (
          <div className="waveform waveform--large">
            <div className="waveform__bar" />
            <div className="waveform__bar" />
            <div className="waveform__bar" />
            <div className="waveform__bar" />
            <div className="waveform__bar" />
          </div>
        ) : status === 'thinking' ? (
          <div className="spinner spinner--large" />
        ) : (
          <span className="voice-zone__icon">{icons[status]}</span>
        )}
        <span className="voice-zone__label">{labels[status]}</span>
      </div>
    </button>
  );
}
