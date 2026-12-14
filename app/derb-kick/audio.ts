import type { Impact } from "@/games/derb-kick/physics";

let context: AudioContext | undefined;
export function unlock() {
  try {
    const Audio = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Audio && !context) context = new Audio();
    if (context?.state === "suspended") void context.resume().catch(() => {});
  } catch { /* Sound is optional on embedded browsers. */ }
}

function note(hz: number, to: number, duration: number, volume: number, delay = 0, wave: OscillatorType = "sine") {
  if (!context || context.state !== "running") return;
  const t = context.currentTime + delay;
  const source = context.createOscillator();
  const gain = context.createGain();
  source.type = wave;
  source.frequency.setValueAtTime(hz,t);
  source.frequency.exponentialRampToValueAtTime(to,t+duration);
  gain.gain.setValueAtTime(.001,t);
  gain.gain.linearRampToValueAtTime(volume,t+.005);
  gain.gain.exponentialRampToValueAtTime(.001,t+duration);
  source.connect(gain); gain.connect(context.destination);
  source.start(t); source.stop(t+duration+.02);
}

export function tap() { note(490,810,.085,.065); }
export function launch(turbo: boolean) {
  note(288,63,.145,.22,0,"triangle");
  if (turbo) note(125,930,.31,.075,.015,"triangle");
}
export function contact({kind,speed}: Impact) {
  const v = Math.min(1,speed/620);
  if (kind === "kick") {
    note(174,47,.19,.39*v);
    note(910,160,.053,.16*v,0,"triangle");
  } else if (kind === "post") note(1230,1090,.32,.13*v);
  else note(kind === "rail" ? 440 : 610,118,.089,.135*v,0,"triangle");
}
export function cheer() {
  [392,494,587,784,988,1175,1568].forEach((f,i) => {
    note(f,f*1.005,.36,.105,i*.073,"triangle");
    note(f/2,f/2,.32,.075,i*.073);
  });
  if (context?.state !== "running") return;
  const buf = context.createBuffer(1,context.sampleRate,context.sampleRate);
  const noise = buf.getChannelData(0);
  for (let i=0;i<noise.length;i++) noise[i] = (Math.random()*2-1)*Math.sin(Math.PI*(i/noise.length)**.55);
  const crowd = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  crowd.buffer = buf; filter.type = "bandpass"; filter.frequency.value = 810; gain.gain.value = .17;
  crowd.connect(filter); filter.connect(gain); gain.connect(context.destination); crowd.start();
}
