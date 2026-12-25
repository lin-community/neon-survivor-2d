// Non-blocking stereo PCM ring buffer bridge to Web Audio API.
export class AudioRing {
  constructor(sampleRate = 44100, capacityFrames = 16384) {
    this.sampleRate = sampleRate;
    this.capacity = capacityFrames * 2;
    this.buffer = new Float32Array(this.capacity);
    this.readPos = 0;
    this.writePos = 0;
    this.ctx = null;
    this.node = null;
    this.enabled = false;
  }

  enable() {
    if (this.enabled) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx({ sampleRate: this.sampleRate });
    this.node = this.ctx.createScriptProcessor(1024, 0, 2);
    this.node.onaudioprocess = (ev) => {
      const left = ev.outputBuffer.getChannelData(0);
      const right = ev.outputBuffer.getChannelData(1);
      for (let i = 0; i < left.length; i++) {
        if (this.readPos !== this.writePos) {
          left[i] = this.buffer[this.readPos];
          right[i] = this.buffer[(this.readPos + 1) % this.capacity];
          this.readPos = (this.readPos + 2) % this.capacity;
        } else {
          left[i] = 0;
          right[i] = 0;
        }
      }
    };
    this.node.connect(this.ctx.destination);
    this.enabled = true;
  }

  pushInterleaved(samples) {
    if (!this.enabled) return;
    for (let i = 0; i < samples.length; i += 2) {
      const next = (this.writePos + 2) % this.capacity;
      if (next === this.readPos) break; // drop on overrun, never block
      this.buffer[this.writePos] = samples[i];
      this.buffer[(this.writePos + 1) % this.capacity] = samples[i + 1];
      this.writePos = next;
    }
  }
}
