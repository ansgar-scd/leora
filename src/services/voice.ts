/**
 * Browser MediaRecorder mit dynamischer MIME-Erkennung (audio/mp4 für iOS Safari,
 * audio/webm sonst) + Web-Audio-AnalyserNode für Live-Wellenform.
 */

export interface VoiceRecorderController {
  stop: () => Promise<Blob | null>;
  cancel: () => void;
}

export function detectBestAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/mp4';
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export async function startVoiceRecording(
  onLevels: (levels: number[]) => void
): Promise<VoiceRecorderController> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = detectBestAudioMimeType();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: Blob[] = [];

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  source.connect(analyser);

  const dataArray = new Uint8Array(analyser.frequencyBinCount);
  let rafId = 0;

  const tick = () => {
    analyser.getByteFrequencyData(dataArray);
    const bars: number[] = [];
    const barCount = 18;
    const step = Math.max(1, Math.floor(dataArray.length / barCount));
    for (let i = 0; i < barCount; i++) {
      const val = dataArray[i * step] ?? 0;
      bars.push(Math.max(0.14, Math.min(1, val / 190)));
    }
    onLevels(bars);
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  recorder.start(250);

  const cleanup = () => {
    cancelAnimationFrame(rafId);
    stream.getTracks().forEach((t) => t.stop());
    audioCtx.close().catch(() => undefined);
  };

  return {
    stop: () =>
      new Promise((resolve) => {
        recorder.onstop = () => {
          cleanup();
          if (chunks.length === 0) resolve(null);
          else resolve(new Blob(chunks, { type: mimeType || 'audio/mp4' }));
        };
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          cleanup();
          resolve(null);
        }
      }),
    cancel: () => {
      if (recorder.state !== 'inactive') recorder.stop();
      cleanup();
    },
  };
}
