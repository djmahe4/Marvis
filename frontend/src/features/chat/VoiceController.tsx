import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Sparkles, AlertCircle, Loader2 } from 'lucide-react';
import { Badge } from '../../ui';

interface VoiceControllerProps {
  onTranscript?: (text: string) => void;
  textToSpeak?: string;
  className?: string;
}

export const VoiceController: React.FC<VoiceControllerProps> = ({
  onTranscript,
  textToSpeak = '',
  className = '',
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [backendTranscribing, setBackendTranscribing] = useState(false);
  const [pronunciationWord, setPronunciationWord] = useState('');
  const [pronunciationScore, setPronunciationScore] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const animFrameRef = useRef<number | null>(null);
  const [waveLevels, setWaveLevels] = useState<number[]>([15, 25, 45, 30, 60, 20, 35, 10]);

  // Waveform animation during listening/speaking
  useEffect(() => {
    if (isListening || isSpeaking) {
      const interval = setInterval(() => {
        setWaveLevels(Array.from({ length: 8 }, () => Math.floor(Math.random() * 70) + 15));
      }, 120);
      return () => clearInterval(interval);
    } else {
      setWaveLevels([10, 15, 10, 20, 15, 10, 15, 10]);
    }
  }, [isListening, isSpeaking]);

  // Initialize Web Speech Recognition
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        let currentInterim = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            currentInterim += event.results[i][0].transcript;
          }
        }

        setInterimText(currentInterim);
        if (finalTranscript) {
          onTranscript?.(finalTranscript.trim());
          if (pronunciationWord) {
            evaluatePronunciation(finalTranscript.trim(), pronunciationWord);
          }
        }
      };

      recognition.onerror = (err: any) => {
        if (err.error !== 'no-speech') {
          console.warn('SpeechRecognition error, falling back to backend Whisper:', err);
          startBackendRecordingFallback();
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [onTranscript, pronunciationWord]);

  // Backend Whisper / Gemini voice fallback
  const startBackendRecordingFallback = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const formData = new FormData();
        formData.append('file', audioBlob, 'audio.webm');
        setBackendTranscribing(true);
        try {
          const res = await fetch('/api/v1/voice/transcribe', {
            method: 'POST',
            body: formData,
          });
          if (res.ok) {
            const data = await res.json();
            if (data.text) {
              onTranscript?.(data.text);
              if (pronunciationWord) {
                evaluatePronunciation(data.text, pronunciationWord);
              }
            }
          }
        } catch (backendErr: any) {
          setError('Voice transcription failed on fallback server.');
        } finally {
          setBackendTranscribing(false);
        }
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start();
      setIsListening(true);
    } catch (e: any) {
      setError('Microphone access denied or unavailable.');
      setIsListening(false);
    }
  };

  const toggleListening = useCallback(async () => {
    setError(null);
    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      setIsListening(false);
    } else {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.start();
          setIsListening(true);
        } catch (e) {
          startBackendRecordingFallback();
        }
      } else {
        startBackendRecordingFallback();
      }
    }
  }, [isListening]);

  // TTS using window.speechSynthesis
  const handleSpeak = useCallback(() => {
    if (!textToSpeak) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    }
  }, [textToSpeak, isSpeaking]);

  const evaluatePronunciation = (heard: string, target: string) => {
    const cleanHeard = heard.toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanTarget = target.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanHeard.includes(cleanTarget)) {
      setPronunciationScore(100);
    } else {
      // Basic Levenshtein distance similarity
      const maxLen = Math.max(cleanHeard.length, cleanTarget.length) || 1;
      let matches = 0;
      for (let i = 0; i < Math.min(cleanHeard.length, cleanTarget.length); i++) {
        if (cleanHeard[i] === cleanTarget[i]) matches++;
      }
      const score = Math.round((matches / maxLen) * 100);
      setPronunciationScore(score);
    }
  };

  return (
    <div className={`glass-panel rounded-xl border border-white/10 p-3 bg-gray-900/60 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        {/* Mic toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleListening}
            className={`p-2.5 rounded-full transition-all flex items-center justify-center ${
              isListening
                ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/30 animate-pulse'
                : 'bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 border border-purple-500/30'
            }`}
            title={isListening ? 'Stop listening' : 'Start voice input'}
          >
            {backendTranscribing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isListening ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          {/* Audio Wave Indicator */}
          <div className="flex items-center gap-0.5 h-6 px-2 bg-black/40 rounded-lg border border-white/5">
            {waveLevels.map((lvl, idx) => (
              <div
                key={idx}
                className={`w-1 rounded-full transition-all duration-100 ${
                  isListening
                    ? 'bg-rose-400'
                    : isSpeaking
                    ? 'bg-emerald-400'
                    : 'bg-gray-600'
                }`}
                style={{ height: `${Math.max(15, (lvl / 100) * 24)}px` }}
              />
            ))}
          </div>
        </div>

        {/* Read aloud TTS */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSpeak}
            disabled={!textToSpeak}
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-all ${
              isSpeaking
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : textToSpeak
                ? 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-300'
                : 'opacity-40 cursor-not-allowed border-transparent text-gray-500'
            }`}
          >
            {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{isSpeaking ? 'Stop Read' : 'Read Aloud'}</span>
          </button>
        </div>
      </div>

      {/* Real-time Interim / Feedback */}
      {(isListening || interimText) && (
        <div className="mt-2 text-xs text-purple-300 italic px-1 truncate">
          Listening: {interimText || '...'}
        </div>
      )}

      {/* Pronunciation Helper */}
      <div className="mt-2.5 pt-2.5 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-gray-400">Pronunciation Check:</span>
          <input
            type="text"
            placeholder="Target word..."
            value={pronunciationWord}
            onChange={(e) => {
              setPronunciationWord(e.target.value);
              setPronunciationScore(null);
            }}
            className="bg-black/30 border border-white/10 rounded px-2 py-0.5 text-xs text-gray-200 focus:outline-none focus:border-purple-500/50 w-28"
          />
        </div>
        {pronunciationScore !== null && (
          <Badge color={pronunciationScore >= 80 ? 'green' : pronunciationScore >= 50 ? 'amber' : 'red'}>
            Accuracy: {pronunciationScore}%
          </Badge>
        )}
      </div>

      {error && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-rose-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
