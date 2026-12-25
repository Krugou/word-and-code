export type Sound = 'key' | 'step' | 'error' | 'hint' | 'win' | 'lose';

/** [frequency in Hz, start in s, length in s] */
const NOTES: Record<Sound, [number, number, number][]> = {
  key: [[520, 0, 0.04]],
  step: [[392, 0, 0.09], [523, 0.07, 0.12]],
  error: [[165, 0, 0.14]],
  hint: [[659, 0, 0.1], [587, 0.09, 0.14]],
  win: [[392, 0, 0.14], [494, 0.1, 0.14], [587, 0.2, 0.14], [784, 0.3, 0.36]],
  lose: [[330, 0, 0.18], [262, 0.15, 0.32]],
};

let context: AudioContext | null = null;

/** Call only from a user gesture, so that browsers allow the audio to start. */
export function play(sound: Sound): void {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    const peak = sound === 'key' ? 0.025 : 0.06;
    for (const [frequency, offset, length] of NOTES[sound]) {
      const start = context.currentTime + offset;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'triangle';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
      osc.connect(gain).connect(context.destination);
      osc.start(start);
      osc.stop(start + length + 0.02);
    }
  } catch {
    // No audio available: play on in silence.
  }
}
