/**
 * useVoice — Voice input/output with WebSocket + browser fallback
 */
import { useState, useCallback, useRef, useEffect } from 'react';

export function useVoice({ onTranscript = null, onResponse = null } = {}) {
  const [status, setStatus] = useState('idle'); // idle | listening | thinking | speaking
  const [transcript, setTranscript] = useState('');
  const [response, setResponse] = useState('');
  const [isSupported, setIsSupported] = useState(true);
  const wsRef = useRef(null);
  const recognitionRef = useRef(null);
  const statusRef = useRef('idle');
  const onTranscriptRef = useRef(onTranscript);
  const onResponseRef = useRef(onResponse);

  // Keep refs in sync
  useEffect(() => { statusRef.current = status; }, [status]);
  useEffect(() => { onTranscriptRef.current = onTranscript; }, [onTranscript]);
  useEffect(() => { onResponseRef.current = onResponse; }, [onResponse]);

  // Check browser support
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setIsSupported(false);
    }
  }, []);

  // Text-to-Speech
  const speak = useCallback((text) => {
    const synth = window.speechSynthesis;
    if (!synth) return;

    synth.cancel();
    setStatus('speaking');
    statusRef.current = 'speaking';

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    // Try to use a natural voice
    const voices = synth.getVoices();
    const preferred = voices.find(v =>
      v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Microsoft')
    );
    if (preferred) utterance.voice = preferred;

    utterance.onend = () => {
      setStatus('idle');
      statusRef.current = 'idle';
    };
    utterance.onerror = () => {
      setStatus('idle');
      statusRef.current = 'idle';
    };

    synth.speak(utterance);
  }, []);

  // Send text query via WebSocket
  const sendTextQuery = useCallback((text, sceneContext = null) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      if (sceneContext) {
        wsRef.current.send(JSON.stringify({ type: 'scene_update', data: sceneContext }));
      }
      wsRef.current.send(JSON.stringify({ type: 'text', data: text }));
      setStatus('thinking');
      statusRef.current = 'thinking';
    }
  }, []);

  // Connect to Sonic WebSocket
  const connectWebSocket = useCallback(() => {
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/api/sonic`;

      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log('[Sonic] WebSocket connected');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'text' && msg.data) {
            setResponse(msg.data);
            if (onResponseRef.current) onResponseRef.current(msg.data);
            speak(msg.data);
          } else if (msg.type === 'status') {
            if (msg.data === 'thinking') {
              setStatus('thinking');
              statusRef.current = 'thinking';
            } else if (msg.data === 'ready' && statusRef.current === 'thinking') {
              setStatus('idle');
              statusRef.current = 'idle';
            }
          }
        } catch (e) {
          console.warn('[Sonic] Parse error:', e);
        }
      };

      ws.onerror = () => {
        console.warn('[Sonic] WebSocket error — using browser-only mode');
      };

      ws.onclose = () => {
        wsRef.current = null;
        // Auto-reconnect after 5 seconds
        setTimeout(() => {
          if (!wsRef.current) connectWebSocket();
        }, 5000);
      };

      wsRef.current = ws;
    } catch (e) {
      console.warn('[Sonic] WebSocket unavailable:', e);
    }
  }, [speak]);

  // Browser Speech Recognition
  const startListening = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    // Stop any ongoing speech (barge-in)
    window.speechSynthesis?.cancel();

    // Stop existing recognition
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) { /* ignore */ }
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setStatus('listening');
      statusRef.current = 'listening';
    };

    recognition.onresult = (event) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += t;
        } else {
          interimTranscript += t;
        }
      }

      const current = finalTranscript || interimTranscript;
      setTranscript(current);

      if (finalTranscript) {
        if (onTranscriptRef.current) onTranscriptRef.current(finalTranscript);
        sendTextQuery(finalTranscript);
      }
    };

    recognition.onerror = (event) => {
      if (event.error !== 'aborted') {
        console.warn('[Speech] Error:', event.error);
      }
      setStatus('idle');
      statusRef.current = 'idle';
    };

    recognition.onend = () => {
      // Only reset to idle if we're still in listening mode
      if (statusRef.current === 'listening') {
        setStatus('idle');
        statusRef.current = 'idle';
      }
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (e) {
      console.warn('[Speech] Start error:', e);
      setStatus('idle');
      statusRef.current = 'idle';
    }
  }, [sendTextQuery]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) { /* ignore */ }
      recognitionRef.current = null;
    }
    setStatus('idle');
    statusRef.current = 'idle';
  }, []);

  const stopSpeaking = useCallback(() => {
    window.speechSynthesis?.cancel();
    setStatus('idle');
    statusRef.current = 'idle';
  }, []);

  // Toggle voice (tap to start/stop)
  const toggleVoice = useCallback(() => {
    const current = statusRef.current;
    if (current === 'listening') {
      stopListening();
    } else if (current === 'speaking') {
      stopSpeaking();
      // Start listening after stopping speech (barge-in)
      setTimeout(() => startListening(), 200);
    } else if (current === 'thinking') {
      // Do nothing while thinking
    } else {
      startListening();
    }
  }, [startListening, stopListening, stopSpeaking]);

  // Connect WebSocket on mount
  useEffect(() => {
    connectWebSocket();
    return () => {
      if (wsRef.current) {
        wsRef.current.onclose = null; // prevent reconnect on unmount
        wsRef.current.close();
      }
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (e) { /* ignore */ }
      }
      window.speechSynthesis?.cancel();
    };
  }, []);

  return {
    status,
    transcript,
    response,
    isSupported,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    toggleVoice,
    sendTextQuery,
  };
}
