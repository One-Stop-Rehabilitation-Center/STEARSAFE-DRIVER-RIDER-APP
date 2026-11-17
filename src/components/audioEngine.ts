// Web Audio API Sound Synthesizer for TEA Radio Digital Network
// Generates relaxing ambient broadcast grooves offline and without broken external URLs

class TeaAudioEngine {
  private ctx: AudioContext | null = null;
  private isPlaying: boolean = false;
  private timer: number | null = null;
  private masterGain: GainNode | null = null;
  private currentStation: string = 'motown';
  private currentVolume: number = 0.4;

  private initContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.currentVolume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Smooth warm tone note generator
  private playNote(freq: number, startTime: number, duration: number, type: OscillatorType = 'sine', gainPeak: number = 0.15) {
    if (!this.ctx || !this.masterGain) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);

      // Warm ADSR Envelope
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.08);
      gain.gain.exponentialRampToValueAtTime(gainPeak * 0.6, startTime + duration * 0.4);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(startTime);
      osc.stop(startTime + duration + 0.1);
    } catch (e) {
      // Audio node cleanup
    }
  }

  // Percussive soft kick/shaker
  private playKick(startTime: number) {
    if (!this.ctx || !this.masterGain) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.frequency.setValueAtTime(110, startTime);
      osc.frequency.exponentialRampToValueAtTime(40, startTime + 0.15);
      gain.gain.setValueAtTime(0.2, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.2);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(startTime);
      osc.stop(startTime + 0.25);
    } catch (e) {}
  }

  public setStation(station: string) {
    this.currentStation = station;
  }

  public setVolume(vol: number) {
    this.currentVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.currentVolume, this.ctx.currentTime);
    }
  }

  public start() {
    this.initContext();
    if (this.isPlaying) return;
    this.isPlaying = true;

    let step = 0;
    // Chords: Dm9 -> G13 -> Cmaj9 -> A7 (Classic Detroit Soul / Motown Jazz)
    const chords: Record<string, number[][]> = {
      motown: [
        [293.66, 349.23, 440.0, 523.25], // Dm9
        [246.94, 329.63, 392.0, 493.88], // G13
        [261.63, 329.63, 392.0, 493.88], // Cmaj9
        [220.0, 277.18, 329.63, 440.0]   // A7
      ],
      jazz: [
        [261.63, 311.13, 392.0, 466.16], // Ebmaj7
        [293.66, 369.99, 440.0, 554.37], // D7#9
        [220.0, 261.63, 329.63, 392.0],   // Am7
        [196.0, 246.94, 293.66, 369.99]   // Gmaj7
      ],
      gospel: [
        [261.63, 329.63, 392.0, 523.25], // C
        [220.0, 261.63, 329.63, 440.0],   // Am
        [174.61, 220.0, 261.63, 349.23], // F
        [196.0, 246.94, 293.66, 392.0]   // G
      ],
      talk: [
        [220.0, 261.63, 329.63],
        [261.63, 329.63, 392.0]
      ]
    };

    const scheduleLoop = () => {
      if (!this.isPlaying || !this.ctx) return;
      const now = this.ctx.currentTime;
      const chordList = chords[this.currentStation] || chords.motown;
      const chord = chordList[step % chordList.length];

      // Play soft jazz/soul chord
      chord.forEach((freq, idx) => {
        this.playNote(freq, now + idx * 0.04, 1.8, 'triangle', 0.08);
      });

      // Play mellow rhythm kick on beat 1
      if (this.currentStation !== 'talk') {
        this.playKick(now);
      }

      step++;
      this.timer = window.setTimeout(scheduleLoop, 1600);
    };

    scheduleLoop();
  }

  public stop() {
    this.isPlaying = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

export const teaAudioEngine = new TeaAudioEngine();
