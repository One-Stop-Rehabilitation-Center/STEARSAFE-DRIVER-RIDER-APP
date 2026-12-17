// STEARSafe voice check, step 1 of patent claim 1 (U.S. App. No. 19/767,352):
// take a recorded voice sample and run a Fast Fourier Transform (FFT) on it to extract
//   - fundamental frequency (F0) and how much it shifts,
//   - pitch jitter (period-to-period instability),
//   - shimmer (loudness instability),
//   - formant acoustic tremor (wobble of the first vowel resonance, F1),
//   - how much of the phrase is voiced, and how long the pauses are.
//
// Everything here runs on the phone. The raw audio never leaves the device; only these numbers are sent
// to the server ("zero honeypot" design). No libraries, so the same code runs in the app, on the server and in tests.
//
// This is a screening signal for fatigue or impairment compared with the driver's OWN rested baseline.
// It is not a medical device and not a sobriety test.

export interface VoiceFeatures {
  /** Average fundamental frequency of voiced speech, Hz. */
  f0MeanHz: number;
  /** Spread of F0 across the phrase, Hz (a flat, monotone voice has a low value). */
  f0SdHz: number;
  /** Frame-to-frame pitch-period instability, percent. */
  jitterPct: number;
  /** Frame-to-frame loudness instability of voiced speech, percent. */
  shimmerPct: number;
  /** Frame-to-frame wobble of the first formant (F1), percent of its mean. */
  formantTremorPct: number;
  /** Share of the spoken stretch that is voiced, 0–1. */
  voicedRatio: number;
  /** Share of the spoken stretch spent in pauses longer than 250 ms, 0–1. */
  pauseRatio: number;
  /** Seconds of voiced speech analysed. */
  voicedSec: number;
}

export const MIN_VOICED_SEC = 1.5;
const F0_MIN = 70;
const F0_MAX = 400;

// ── FFT (iterative radix-2, in place) ─────────────────────────────────────────

export function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  if (n !== im.length || (n & (n - 1)) !== 0) throw new Error('FFT size must be a power of two.');
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const ai = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k + len / 2] = re[i + k] - ar;
        im[i + k + len / 2] = im[i + k] - ai;
        re[i + k] += ar;
        im[i + k] += ai;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

function nextPow2(x: number): number {
  let p = 1;
  while (p < x) p <<= 1;
  return p;
}

const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const sd = (a: number[]) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
};
/** Mean absolute difference between neighbours, as a percent of the mean. */
const localPerturbationPct = (a: number[]) => {
  if (a.length < 3) return 0;
  let d = 0;
  for (let i = 1; i < a.length; i++) d += Math.abs(a[i] - a[i - 1]);
  return (d / (a.length - 1) / mean(a)) * 100;
};

interface Frame {
  rms: number;
  f0: number | null;
  f1: number | null;
}

/** Analyses one frame: FFT → power spectrum → (inverse FFT) autocorrelation for F0; spectral peak for F1. */
function analyseFrame(samples: Float32Array, start: number, frameLen: number, fftLen: number, sampleRate: number, window: Float64Array): Frame {
  const re = new Float64Array(fftLen);
  const im = new Float64Array(fftLen);
  let sumSq = 0;
  for (let i = 0; i < frameLen; i++) {
    const s = samples[start + i] ?? 0;
    sumSq += s * s;
    re[i] = s * window[i];
  }
  const rms = Math.sqrt(sumSq / frameLen);
  fft(re, im);

  // F1: strongest smoothed spectral peak between 250 and 900 Hz (first vowel formant region).
  const binHz = sampleRate / fftLen;
  const mag = new Float64Array(fftLen / 2);
  for (let k = 0; k < fftLen / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
  let f1: number | null = null;
  let best = 0;
  const lo = Math.ceil(250 / binHz);
  const hi = Math.min(mag.length - 3, Math.floor(900 / binHz));
  for (let k = lo; k <= hi; k++) {
    const smooth = (mag[k - 2] + 2 * mag[k - 1] + 3 * mag[k] + 2 * mag[k + 1] + mag[k + 2]) / 9;
    if (smooth > best) {
      best = smooth;
      f1 = k * binHz;
    }
  }

  // F0: autocorrelation = inverse FFT of the power spectrum (Wiener–Khinchin).
  for (let k = 0; k < fftLen; k++) {
    re[k] = re[k] * re[k] + im[k] * im[k];
    im[k] = 0;
  }
  fft(re, im, true);
  const r0 = re[0] || 1e-12;
  const minLag = Math.floor(sampleRate / F0_MAX);
  const maxLag = Math.min(frameLen - 1, Math.ceil(sampleRate / F0_MIN));
  let peakLag = -1;
  let peak = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    // Correct for the shrinking overlap of the windowed frame at longer lags.
    const v = re[lag] / r0 / (1 - lag / frameLen);
    if (v > peak && re[lag] >= re[lag - 1] && re[lag] >= re[lag + 1]) {
      peak = v;
      peakLag = lag;
    }
  }
  let f0: number | null = null;
  if (peakLag > 0 && peak > 0.45) {
    const a = re[peakLag - 1];
    const b = re[peakLag];
    const c = re[peakLag + 1];
    const denom = a - 2 * b + c;
    const shift = denom !== 0 ? (0.5 * (a - c)) / denom : 0;
    f0 = sampleRate / (peakLag + Math.max(-0.5, Math.min(0.5, shift)));
  }
  return { rms, f0, f1 };
}

/**
 * Extracts the voice features from mono audio (values −1..1).
 * Throws with a message for the driver when there isn't enough clear speech.
 */
export function extractVoiceFeatures(samples: Float32Array, sampleRate: number): VoiceFeatures {
  if (!(sampleRate >= 8000)) throw new Error('Unsupported microphone sample rate.');
  // Remove any DC offset.
  let dc = 0;
  for (let i = 0; i < samples.length; i++) dc += samples[i];
  dc /= samples.length || 1;
  const x = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) x[i] = samples[i] - dc;

  const frameLen = Math.round(0.04 * sampleRate); // 40 ms
  const hop = Math.round(0.01 * sampleRate); // 10 ms
  const fftLen = nextPow2(frameLen * 2);
  const window = new Float64Array(frameLen);
  for (let i = 0; i < frameLen; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frameLen - 1));

  const frames: Frame[] = [];
  for (let start = 0; start + frameLen <= x.length; start += hop) frames.push(analyseFrame(x, start, frameLen, fftLen, sampleRate, window));
  if (frames.length < 20) throw new Error('The recording is too short. Please say the whole phrase.');

  // Loudness floor: quiet frames are background noise.
  const sortedRms = frames.map((f) => f.rms).sort((a, b) => a - b);
  const noise = sortedRms[Math.floor(sortedRms.length * 0.2)];
  const gate = Math.max(noise * 3, 0.01);
  const voiced = frames.map((f) => f.rms > gate && f.f0 !== null);

  const firstV = voiced.indexOf(true);
  const lastV = voiced.lastIndexOf(true);
  const voicedFrames = frames.filter((_, i) => voiced[i]);
  const voicedSec = (voicedFrames.length * hop) / sampleRate;
  if (firstV < 0 || voicedSec < MIN_VOICED_SEC) {
    throw new Error('We could not hear enough clear speech. Hold the phone closer and say the phrase in your normal voice.');
  }

  // Pauses: runs of unvoiced frames longer than 250 ms inside the spoken stretch.
  const span = lastV - firstV + 1;
  const minPauseFrames = Math.round(0.25 / 0.01);
  let pauseFrames = 0;
  let run = 0;
  for (let i = firstV; i <= lastV; i++) {
    if (!voiced[i]) run++;
    else {
      if (run >= minPauseFrames) pauseFrames += run;
      run = 0;
    }
  }

  // Remove octave errors before the statistics: keep F0 values within ±40% of the median.
  const f0s = voicedFrames.map((f) => f.f0 as number);
  const med = [...f0s].sort((a, b) => a - b)[Math.floor(f0s.length / 2)];
  const keep = voicedFrames.filter((f) => Math.abs((f.f0 as number) - med) / med < 0.4);
  const f0Clean = keep.map((f) => f.f0 as number);
  const periods = f0Clean.map((f) => 1 / f);
  const amps = keep.map((f) => f.rms);
  const f1s = keep.map((f) => f.f1).filter((v): v is number => v !== null);

  const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  return {
    f0MeanHz: round(mean(f0Clean), 1),
    f0SdHz: round(sd(f0Clean), 1),
    jitterPct: round(localPerturbationPct(periods)),
    shimmerPct: round(localPerturbationPct(amps)),
    formantTremorPct: round(localPerturbationPct(f1s)),
    voicedRatio: round(voicedFrames.length / span, 3),
    pauseRatio: round(pauseFrames / span, 3),
    voicedSec: round(voicedSec, 2),
  };
}
