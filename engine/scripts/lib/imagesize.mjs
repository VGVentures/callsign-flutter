// Pixel dimensions from PNG, WebP, JPEG, GIF and SVG headers, with no image library.
// imageSize(buffer) → { width, height, format } | null

export function imageSize(buf) {
  if (!buf || buf.length < 12) return null;
  // PNG: 8-byte signature, IHDR width/height at 16/20 (big-endian)
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), format: 'png' };
  }
  // WebP: RIFF....WEBP then VP8 / VP8L / VP8X chunk
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
    const chunk = buf.toString('latin1', 12, 16);
    if (chunk === 'VP8X') {
      return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3), format: 'webp' };
    }
    if (chunk === 'VP8L') {
      const b = buf.subarray(21, 25);
      return {
        width: 1 + (b[0] | ((b[1] & 0x3f) << 8)),
        height: 1 + ((b[1] >> 6) | (b[2] << 2) | ((b[3] & 0x0f) << 10)),
        format: 'webp',
      };
    }
    if (chunk === 'VP8 ') {
      // frame header: 3-byte tag, 3-byte start code (9d 01 2a), then 14-bit width/height
      return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff, format: 'webp' };
    }
    return null;
  }
  // GIF
  if (buf.toString('latin1', 0, 3) === 'GIF') {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8), format: 'gif' };
  }
  // JPEG: walk segments to the first SOFn marker
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5), format: 'jpeg' };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return null;
  }
  // SVG: width/height attributes, else viewBox
  const head = buf.toString('utf8', 0, Math.min(buf.length, 4096));
  const svg = head.match(/<svg\b[^>]*>/i);
  if (svg) {
    const attr = (n) => svg[0].match(new RegExp(`\\s${n}\\s*=\\s*["']([^"']+)["']`, 'i'))?.[1];
    const w = parseFloat(attr('width'));
    const h = parseFloat(attr('height'));
    if (w > 0 && h > 0 && !/%/.test(attr('width') + attr('height'))) return { width: w, height: h, format: 'svg' };
    const vb = attr('viewBox')?.trim().split(/[\s,]+/).map(Number);
    if (vb?.length === 4 && vb[2] > 0 && vb[3] > 0) return { width: vb[2], height: vb[3], format: 'svg' };
    return { width: null, height: null, format: 'svg' };
  }
  return null;
}
