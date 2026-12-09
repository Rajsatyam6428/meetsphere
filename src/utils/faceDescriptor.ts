/**
 * Extracts a normalized 8x8 center-portrait luminance/contrast descriptor from a video element
 * for privacy-preserving browser-native Face Recognition Login.
 */
export function captureFaceDescriptor(video: HTMLVideoElement): number[] | null {
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  const size = 8;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Focus on center 50% portrait region
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const cropW = vw * 0.5;
  const cropH = vh * 0.6;
  const sx = (vw - cropW) / 2;
  const sy = (vh - cropH) / 2.2;

  ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size).data;

  const raw: number[] = [];
  let sum = 0;
  for (let i = 0; i < img.length; i += 4) {
    const lum = 0.299 * img[i] + 0.587 * img[i + 1] + 0.114 * img[i + 2];
    raw.push(lum);
    sum += lum;
  }

  const mean = sum / raw.length;
  const centered = raw.map((v) => v - mean);
  const norm = Math.sqrt(centered.reduce((acc, v) => acc + v * v, 0)) || 1;
  return centered.map((v) => Number((v / norm).toFixed(5)));
}
