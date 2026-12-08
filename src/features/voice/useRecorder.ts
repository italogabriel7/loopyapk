import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_RECORD_SEC, pickAudioMime } from '../../domain/voice';

export type RecState = 'idle' | 'recording' | 'denied' | 'unsupported';

/** Grava áudio do microfone com MediaRecorder; para sozinho em MAX_RECORD_SEC. */
export function useRecorder(onDone: (audio: Blob, mime: string) => void) {
  const supported = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;
  const [state, setState] = useState<RecState>(supported ? 'idle' : 'unsupported');
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const done = useRef(onDone);
  done.current = onDone;

  const cleanup = () => {
    window.clearInterval(timer.current);
    rec.current?.stream.getTracks().forEach((t) => t.stop());
    rec.current = null;
  };

  const stop = useCallback(() => {
    if (rec.current?.state === 'recording') rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (!supported || rec.current) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState('denied');
      return;
    }
    const mime = pickAudioMime((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      const type = r.mimeType || mime || 'audio/webm';
      cleanup();
      setState('idle');
      if (chunks.length) done.current(new Blob(chunks, { type }), type);
    };
    rec.current = r;
    r.start();
    setSeconds(0);
    setState('recording');
    const t0 = Date.now();
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      setSeconds(s);
      if (s >= MAX_RECORD_SEC) stop();
    }, 250);
  }, [supported, stop]);

  // Sai da tela gravando: descarta.
  useEffect(
    () => () => {
      if (rec.current) {
        rec.current.onstop = null;
        if (rec.current.state === 'recording') rec.current.stop();
        cleanup();
      }
    },
    []
  );

  return { state, seconds, start, stop };
}
