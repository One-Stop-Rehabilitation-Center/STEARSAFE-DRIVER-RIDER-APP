// Records a few seconds from the microphone and analyses it ON THE PHONE (patent claim 1, steps a–b).
// The audio is thrown away as soon as the numbers are worked out; it is never saved or uploaded.
import { extractVoiceFeatures, type VoiceFeatures } from '../../../shared/safety/voiceFeatures';

/** Phrases drivers read aloud. Same words for the baseline and every check, so the comparison is fair. */
export const CHECK_PHRASE = 'Safety first. I am alert, rested and ready to drive my passengers home safely today.';

export interface Recording {
  stop: () => Promise<VoiceFeatures>;
  cancel: () => void;
  /** 0–1 input level, for the on-screen meter. */
  level: () => number;
}

export async function startRecording(maxSec = 10): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This device cannot record audio.');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
  } catch {
    throw new Error('Microphone permission is off. Turn it on for STEARSafe in Settings to take your safety check.');
  }
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  await ctx.resume();
  const source = ctx.createMediaStreamSource(stream);
  // ScriptProcessorNode is old but works everywhere, including iPhone app web views.
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  let total = 0;
  let lastLevel = 0;
  const maxSamples = Math.round(maxSec * ctx.sampleRate);
  proc.onaudioprocess = (e) => {
    const data = e.inputBuffer.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
    lastLevel = peak;
    if (total < maxSamples) {
      chunks.push(new Float32Array(data));
      total += data.length;
    }
  };
  source.connect(proc);
  proc.connect(ctx.destination);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    proc.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
  };

  return {
    level: () => lastLevel,
    cancel: () => {
      close();
      chunks.length = 0;
    },
    stop: async () => {
      const rate = ctx.sampleRate;
      close();
      const all = new Float32Array(total);
      let o = 0;
      for (const c of chunks) {
        all.set(c, o);
        o += c.length;
      }
      chunks.length = 0;
      const features = extractVoiceFeatures(all, rate);
      all.fill(0); // nothing of the voice is kept
      return features;
    },
  };
}
