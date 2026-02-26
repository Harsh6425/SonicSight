import React, { useState } from 'react';

const STEPS = [
  {
    icon: '🎤',
    title: 'Tap to Talk',
    text: 'Tap the microphone button and ask anything. "What\'s in front of me?" "Is it safe to cross?"',
  },
  {
    icon: '👁️',
    title: 'I See For You',
    text: 'Point your camera and I\'ll continuously analyze your surroundings, warning you of hazards and reading text.',
  },
  {
    icon: '🏷️',
    title: 'Train Your Items',
    text: 'Teach me your personal items — keys, medication, wallet — and I\'ll recognize them for you.',
  },
];

export default function Onboarding({ onComplete }) {
  const [step, setStep] = useState(0);

  // Speak the current step aloud for accessibility
  const speakStep = (index) => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const s = STEPS[index];
    const text = index === 0
      ? `Welcome to SonicSight. ${s.title}. ${s.text}. Tap anywhere on screen to continue.`
      : `${s.title}. ${s.text}. Tap anywhere to continue.`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    synth.speak(utterance);
  };

  // Speak first step on mount
  React.useEffect(() => {
    // Small delay to let the page render and speech engine load
    const timer = setTimeout(() => speakStep(0), 500);
    return () => clearTimeout(timer);
  }, []);

  const handleTapAnywhere = () => {
    if (step < STEPS.length - 1) {
      const next = step + 1;
      setStep(next);
      speakStep(next);
    } else {
      window.speechSynthesis?.cancel();
      localStorage.setItem('sonicsight_onboarded', 'true');
      onComplete();
    }
  };

  const handleSkip = (e) => {
    e.stopPropagation();
    window.speechSynthesis?.cancel();
    localStorage.setItem('sonicsight_onboarded', 'true');
    onComplete();
  };

  const current = STEPS[step];

  return (
    <div
      className="onboarding"
      role="dialog"
      aria-label="Welcome tutorial"
      onClick={handleTapAnywhere}
    >
      <div className="onboarding__content" key={step}>
        <div className="onboarding__icon">{current.icon}</div>
        <h1 className="onboarding__title">{current.title}</h1>
        <p className="onboarding__text">{current.text}</p>

        <div className="onboarding__dots">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className={`onboarding__dot ${i === step ? 'onboarding__dot--active' : ''}`}
            />
          ))}
        </div>

        <div className="onboarding__tap-hint" aria-live="polite">
          {step < STEPS.length - 1 ? 'Tap anywhere to continue' : 'Tap anywhere to get started'}
        </div>

        {step < STEPS.length - 1 && (
          <button
            className="btn btn--secondary onboarding__skip"
            onClick={handleSkip}
            aria-label="Skip tutorial"
          >
            Skip Tutorial
          </button>
        )}
      </div>
    </div>
  );
}
