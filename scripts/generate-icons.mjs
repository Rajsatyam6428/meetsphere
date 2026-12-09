import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawMeetSphereRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const radius = size * 0.24;
  const cx = size / 2;
  const cy = size / 2;

  const setPx = (x, y, r, g, b, a = 255) => {
    const idx = (y * size + x) * 4;
    const alpha = a / 255;
    const inv = 1 - alpha;
    buf[idx] = Math.round(r * alpha + buf[idx] * inv);
    buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * inv);
    buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * inv);
    buf[idx + 3] = Math.min(255, Math.round(a + buf[idx + 3] * inv));
  };

  const distRoundedRect = (x, y) => {
    const half = size / 2 - size * 0.03;
    const qx = Math.abs(x - cx) - (half - radius);
    const qy = Math.abs(y - cy) - (half - radius);
    const ox = Math.max(qx, 0);
    const oy = Math.max(qy, 0);
    return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - radius;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const d = distRoundedRect(px, py);
      if (d <= 0.8) {
        const aa = Math.max(0, Math.min(1, 0.8 - d));
        // Primary blue #1A73E8 -> (26, 115, 232)
        setPx(x, y, 26, 115, 232, Math.round(aa * 255));
      } else {
        continue;
      }

      const dx = (px - cx) / size;
      const dy = (py - cy) / size;
      const rGlobe = Math.hypot(dx, dy);

      // Outer white globe circle (r = 0.257, stroke = 0.058)
      const dCircle = Math.abs(rGlobe - 0.257) - 0.029;
      // Inner vertical ellipse (rx = 0.12, ry = 0.257)
      const eDist = Math.hypot(dx / 0.12, dy / 0.257);
      const dEllipse = Math.abs(eDist - 1) * 0.12 - 0.024;
      // Horizontal equator line (|dx| <= 0.257, |dy| <= 0.024)
      const dLine =
        Math.abs(dx) <= 0.257 ? Math.abs(dy) - 0.024 : 1;

      const minStroke = Math.min(dCircle, dEllipse, dLine);
      if (minStroke < 0.012) {
        const strokeAlpha = Math.max(0, Math.min(1, (0.012 - minStroke) / 0.012));
        setPx(x, y, 255, 255, 255, Math.round(strokeAlpha * 255));
      }

      // Accent orbital dot top-right
      const dotDist = Math.hypot(px / size - 0.736, py / size - 0.264);
      if (dotDist < 0.095) {
        if (dotDist > 0.062) {
          const aa = Math.max(0, Math.min(1, (0.095 - dotDist) / 0.012));
          setPx(x, y, 255, 255, 255, Math.round(aa * 255));
        } else {
          setPx(x, y, 66, 133, 244, 255);
        }
      }
    }
  }
  return buf;
}

function encodeIco(pngBuffers) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, png } of pngBuffers) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffers.map((p) => p.png)]);
}

fs.mkdirSync('build', { recursive: true });
fs.mkdirSync('public', { recursive: true });

const png512 = encodePng(512, 512, drawMeetSphereRgba(512));
const png256 = encodePng(256, 256, drawMeetSphereRgba(256));
const png192 = encodePng(192, 192, drawMeetSphereRgba(192));
const png48 = encodePng(48, 48, drawMeetSphereRgba(48));
const png32 = encodePng(32, 32, drawMeetSphereRgba(32));
const png16 = encodePng(16, 16, drawMeetSphereRgba(16));

fs.writeFileSync(path.join('build', 'icon.png'), png512);
fs.writeFileSync(
  path.join('build', 'icon.ico'),
  encodeIco([
    { size: 256, png: png256 },
    { size: 48, png: png48 },
    { size: 32, png: png32 },
    { size: 16, png: png16 },
  ])
);
fs.writeFileSync(path.join('public', 'icon-192.png'), png192);
fs.writeFileSync(path.join('public', 'icon-512.png'), png512);

console.log('Generated MeetSphere PNG and ICO app icons.');
