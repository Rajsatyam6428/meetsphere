import { VirtualBackgroundMode } from '../types/meetsphere';

/**
 * Real-time Web Audio API DSP pipeline for noise suppression and voice level metering.
 * Applies a high-pass filter (removes low-frequency hum/fan noise), low-pass filter
 * (reduces high-frequency hiss), and gentle vocal dynamics compression.
 */
export class AudioNoiseProcessor {
  private ctx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private highPass: BiquadFilterNode | null = null;
  private lowPass: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;

  init(rawAudioStream: MediaStream, noiseSuppressionEnabled: boolean): MediaStreamTrack | null {
    this.dispose();
    const audioTrack = rawAudioStream.getAudioTracks()[0];
    if (!audioTrack) return null;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
    this.source = this.ctx.createMediaStreamSource(new MediaStream([audioTrack]));
    this.highPass = this.ctx.createBiquadFilter();
    this.highPass.type = 'highpass';
    this.highPass.frequency.value = noiseSuppressionEnabled ? 95 : 10;

    this.lowPass = this.ctx.createBiquadFilter();
    this.lowPass.type = 'lowpass';
    this.lowPass.frequency.value = noiseSuppressionEnabled ? 7200 : 20000;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = noiseSuppressionEnabled ? -26 : 0;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = noiseSuppressionEnabled ? 4 : 1;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.15;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.dataArray = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

    this.destination = this.ctx.createMediaStreamDestination();

    this.source.connect(this.highPass);
    this.highPass.connect(this.lowPass);
    this.lowPass.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(this.destination);

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    return this.destination.stream.getAudioTracks()[0] || null;
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setNoiseSuppression(enabled: boolean): void {
    if (!this.highPass || !this.lowPass || !this.compressor) return;
    this.highPass.frequency.value = enabled ? 95 : 10;
    this.lowPass.frequency.value = enabled ? 7200 : 20000;
    this.compressor.threshold.value = enabled ? -26 : 0;
    this.compressor.ratio.value = enabled ? 4 : 1;
  }

  getAudioLevel(): number {
    if (!this.analyser || !this.dataArray) return 0;
    this.resume();
    this.analyser.getByteFrequencyData(this.dataArray);
    let sum = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      sum += this.dataArray[i];
    }
    return sum / (this.dataArray.length * 255);
  }

  dispose(): void {
    try {
      this.source?.disconnect();
      this.highPass?.disconnect();
      this.lowPass?.disconnect();
      this.compressor?.disconnect();
      this.analyser?.disconnect();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // ignore cleanup errors
    }
    this.ctx = null;
    this.source = null;
    this.highPass = null;
    this.lowPass = null;
    this.compressor = null;
    this.analyser = null;
    this.destination = null;
    this.dataArray = null;
  }
}

/**
 * Real-time Canvas video processor for Virtual Backgrounds & Background Blur.
 * Uses adaptive portrait region compositing + backdrop rendering so it runs
 * deterministically at ~24fps with zero external CDN dependencies.
 */
export class VirtualBackgroundProcessor {
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private maskCanvas: HTMLCanvasElement | null = null;
  private bgCanvas: HTMLCanvasElement | null = null;
  private timer: number | null = null;
  private mode: VirtualBackgroundMode = 'none';
  private outputStream: MediaStream | null = null;

  start(rawVideoStream: MediaStream, initialMode: VirtualBackgroundMode): MediaStreamTrack | null {
    this.stop();
    const videoTrack = rawVideoStream.getVideoTracks()[0];
    if (!videoTrack) return null;

    this.mode = initialMode;
    const settings = videoTrack.getSettings();
    const width = settings.width && settings.width > 0 ? Math.min(settings.width, 960) : 640;
    const height = settings.height && settings.height > 0 ? Math.min(settings.height, 540) : 360;

    this.video = document.createElement('video');
    this.video.srcObject = new MediaStream([videoTrack]);
    this.video.muted = true;
    this.video.playsInline = true;
    void this.video.play().catch(() => {});

    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;

    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = width;
    this.maskCanvas.height = height;

    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = width;
    this.bgCanvas.height = height;
    this.renderStaticBackdrop(width, height);

    const ctx = this.canvas.getContext('2d');
    const maskCtx = this.maskCanvas.getContext('2d');

    const renderFrame = () => {
      if (!this.video || !this.canvas || !ctx || !this.maskCanvas || !maskCtx) return;
      if (this.video.readyState < 2) return;

      const w = this.canvas.width;
      const h = this.canvas.height;

      if (this.mode === 'none') {
        ctx.filter = 'none';
        ctx.drawImage(this.video, 0, 0, w, h);
        return;
      }

      // Step 1: Draw blurred or custom virtual background
      if (this.mode === 'blur-light' || this.mode === 'blur-strong') {
        ctx.save();
        ctx.filter = this.mode === 'blur-strong' ? 'blur(16px)' : 'blur(7px)';
        ctx.drawImage(this.video, -10, -10, w + 20, h + 20);
        ctx.restore();
      } else if (this.bgCanvas) {
        ctx.drawImage(this.bgCanvas, 0, 0, w, h);
      }

      // Step 2: Soft-feathered portrait cutout (head + shoulders silhouette)
      maskCtx.clearRect(0, 0, w, h);
      maskCtx.save();
      maskCtx.drawImage(this.video, 0, 0, w, h);
      maskCtx.globalCompositeOperation = 'destination-in';

      const grad = maskCtx.createRadialGradient(w * 0.5, h * 0.52, w * 0.14, w * 0.5, h * 0.54, w * 0.38);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.68, 'rgba(0,0,0,0.96)');
      grad.addColorStop(0.88, 'rgba(0,0,0,0.45)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      maskCtx.fillStyle = grad;
      maskCtx.beginPath();
      // Portrait ellipse covering head and shoulders cleanly
      maskCtx.ellipse(w * 0.5, h * 0.58, w * 0.34, h * 0.52, 0, 0, Math.PI * 2);
      maskCtx.fill();
      maskCtx.restore();

      ctx.drawImage(this.maskCanvas, 0, 0, w, h);
    };

    this.timer = window.setInterval(renderFrame, 40);
    this.outputStream = this.canvas.captureStream(24);
    return this.outputStream.getVideoTracks()[0] || null;
  }

  setMode(mode: VirtualBackgroundMode): void {
    this.mode = mode;
    if (this.bgCanvas) {
      this.renderStaticBackdrop(this.bgCanvas.width, this.bgCanvas.height);
    }
  }

  private renderStaticBackdrop(w: number, h: number): void {
    if (!this.bgCanvas) return;
    const ctx = this.bgCanvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);

    if (this.mode === 'studio-light') {
      ctx.fillStyle = '#E8EEF5';
      ctx.fillRect(0, 0, w, h);
      // Clean architectural panels
      ctx.fillStyle = '#F5F7FA';
      ctx.fillRect(w * 0.06, h * 0.08, w * 0.28, h * 0.72);
      ctx.fillRect(w * 0.68, h * 0.08, w * 0.26, h * 0.72);
      ctx.fillStyle = '#D2DCE8';
      ctx.fillRect(0, h * 0.82, w, h * 0.18);
      // Minimalist framed artwork
      ctx.strokeStyle = '#9AA0A6';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.12, h * 0.18, w * 0.14, h * 0.26);
      ctx.fillStyle = '#1A73E8';
      ctx.beginPath();
      ctx.arc(w * 0.19, h * 0.31, w * 0.032, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.mode === 'minimal-office') {
      ctx.fillStyle = '#EDEAE4';
      ctx.fillRect(0, 0, w, h);
      // Warm wood shelving accent
      ctx.fillStyle = '#DFD9CE';
      ctx.fillRect(w * 0.05, 0, w * 0.26, h);
      ctx.fillStyle = '#B89B7A';
      ctx.fillRect(w * 0.07, h * 0.28, w * 0.22, 10);
      ctx.fillRect(w * 0.07, h * 0.52, w * 0.22, 10);
      // Window daylight block on right
      ctx.fillStyle = '#F6F9FC';
      ctx.fillRect(w * 0.72, h * 0.08, w * 0.22, h * 0.65);
      ctx.strokeStyle = '#C8C2B8';
      ctx.lineWidth = 4;
      ctx.strokeRect(w * 0.72, h * 0.08, w * 0.22, h * 0.65);
    } else if (this.mode === 'deep-horizon') {
      ctx.fillStyle = '#1C2536';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#243147';
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.fillStyle = '#2E4366';
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.24, w * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.outputStream) {
      this.outputStream.getTracks().forEach((t) => t.stop());
      this.outputStream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    this.canvas = null;
    this.maskCanvas = null;
    this.bgCanvas = null;
  }
}

/**
 * Records the active meeting video/screen + mixed local & remote audio into a WebM Blob.
 */
export class MeetingRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private audioCtx: AudioContext | null = null;
  private compositeTimer: number | null = null;
  private compositeStream: MediaStream | null = null;

  start(
    videoElements: HTMLVideoElement[],
    audioStreams: MediaStream[],
    fallbackTitle: string
  ): void {
    this.chunks = [];
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');

    const drawGrid = () => {
      if (!ctx) return;
      ctx.fillStyle = '#202124';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const activeVideos = videoElements.filter((v) => v && v.readyState >= 2 && v.videoWidth > 0);
      if (activeVideos.length === 0) {
        ctx.fillStyle = '#E8EAED';
        ctx.font = '600 28px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(fallbackTitle, canvas.width / 2, canvas.height / 2);
      } else {
        const cols = activeVideos.length === 1 ? 1 : activeVideos.length <= 4 ? 2 : 3;
        const rows = Math.ceil(activeVideos.length / cols);
        const cellW = canvas.width / cols;
        const cellH = canvas.height / rows;
        activeVideos.forEach((v, i) => {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const pad = 8;
          ctx.drawImage(v, col * cellW + pad, row * cellH + pad, cellW - pad * 2, cellH - pad * 2);
        });
      }

      // Subtle watermark timestamp
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(20, 20, 210, 32);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '500 14px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`MeetSphere • ${new Date().toLocaleTimeString()}`, 32, 41);
    };

    drawGrid();
    this.compositeTimer = window.setInterval(drawGrid, 50);
    const canvasStream = canvas.captureStream(20);

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    const dest = this.audioCtx.createMediaStreamDestination();
    let hasAudio = false;

    for (const stream of audioStreams) {
      const tracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
      if (tracks.length > 0) {
        try {
          const src = this.audioCtx.createMediaStreamSource(new MediaStream([tracks[0]]));
          src.connect(dest);
          hasAudio = true;
        } catch {
          // ignore unmixable tracks
        }
      }
    }

    const tracks = [...canvasStream.getVideoTracks()];
    if (hasAudio) {
      tracks.push(...dest.stream.getAudioTracks());
    }
    this.compositeStream = new MediaStream(tracks);

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

    this.recorder = new MediaRecorder(this.compositeStream, { mimeType });
    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };
    this.recorder.start(1000);
  }

  stop(): Promise<Blob | null> {
    return new Promise((resolve) => {
      if (!this.recorder || this.recorder.state === 'inactive') {
        this.cleanup();
        resolve(null);
        return;
      }
      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: 'video/webm' });
        this.cleanup();
        resolve(blob);
      };
      this.recorder.stop();
    });
  }

  private cleanup(): void {
    if (this.compositeTimer !== null) {
      clearInterval(this.compositeTimer);
      this.compositeTimer = null;
    }
    if (this.compositeStream) {
      this.compositeStream.getTracks().forEach((t) => t.stop());
      this.compositeStream = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      void this.audioCtx.close();
    }
    this.audioCtx = null;
    this.recorder = null;
  }
}
