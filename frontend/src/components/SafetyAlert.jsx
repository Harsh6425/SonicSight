import React, { useEffect, useState } from 'react';

export default function SafetyAlert({ safety, onDismiss }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (safety) {
      setVisible(true);
      // Auto-dismiss after 8s for low/medium, 12s for high
      const timeout = safety.urgency === 'high' ? 12000 : 8000;
      const timer = setTimeout(() => {
        setVisible(false);
        setTimeout(() => onDismiss?.(), 300);
      }, timeout);
      return () => clearTimeout(timer);
    }
  }, [safety]);

  if (!safety || !visible) return null;

  const urgencyClass = safety.safe ? 'safe' : safety.urgency === 'high' ? 'danger' : 'caution';
  const icons = { safe: '✅', caution: '⚠️', danger: '🛑' };
  const urgencyLabels = { safe: 'ALL CLEAR', caution: 'CAUTION', danger: 'DANGER' };

  return (
    <div
      className={`safety-alert safety-alert--${urgencyClass}`}
      onClick={() => { setVisible(false); onDismiss?.(); }}
      role="alert"
      aria-live="assertive"
    >
      <span className="safety-alert__icon">{icons[urgencyClass]}</span>
      <div className="safety-alert__content">
        <div className="safety-alert__urgency">{urgencyLabels[urgencyClass]}</div>
        <div className="safety-alert__guidance">{safety.guidance}</div>
        <div className="safety-alert__dismiss">Tap to dismiss</div>
      </div>
    </div>
  );
}
