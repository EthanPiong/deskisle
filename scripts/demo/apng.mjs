// An animated PNG from screenshots. Each frame stores only the rectangle that changed.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

export function decode(png) {
  const parts = [];
  let width = 0;
  let channels = 0;
  let height = 0;
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    const type = png.toString('latin1', at + 4, at + 8);
    const data = png.subarray(at + 8, at + 8 + png.readUInt32BE(at));
    if (type === 'IHDR') [width, height, channels] = [data.readUInt32BE(0), data.readUInt32BE(4), data[9] === 6 ? 4 : 3];
    if (type === 'IDAT') parts.push(data);
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let row = 0; row < height; row++) {
    const filter = raw[row * (stride + 1)];
    for (let column = 0; column < stride; column++) {
      const at = row * stride + column;
      const left = column >= channels ? pixels[at - channels] : 0;
      const up = row ? pixels[at - stride] : 0;
      const corner = row && column >= channels ? pixels[at - stride - channels] : 0;
      const estimate = left + up - corner;
      const [a, b, c] = [Math.abs(estimate - left), Math.abs(estimate - up), Math.abs(estimate - corner)];
      const predicted = [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][filter];
      pixels[at] = (raw[row * (stride + 1) + 1 + column] + predicted) & 255;
    }
  }
  return { width, height, channels, pixels };
}

function changedArea(before, after, width, height, channels) {
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let row = 0; row < height; row++) {
    const from = row * width * channels;
    if (before.subarray(from, from + width * channels).equals(after.subarray(from, from + width * channels))) continue;
    top = Math.min(top, row);
    bottom = row + 1;
    for (let column = 0; column < width; column++) {
      const at = from + column * channels;
      if (before.compare(after, at, at + channels, at, at + channels) === 0) continue;
      left = Math.min(left, column);
      right = Math.max(right, column + 1);
    }
  }
  return right ? { left, top, width: right - left, height: bottom - top } : null;
}

// Each row is written as the difference from the row above, which packs flat interfaces well.
function pack(pixels, stride, area, channels) {
  const rowLength = area.width * channels;
  const out = Buffer.alloc((rowLength + 1) * area.height);
  for (let row = 0; row < area.height; row++) {
    const from = (area.top + row) * stride + area.left * channels;
    out[row * (rowLength + 1)] = 2;
    for (let column = 0; column < rowLength; column++) {
      out[row * (rowLength + 1) + 1 + column] = (pixels[from + column] - (row ? pixels[from - stride + column] : 0)) & 255;
    }
  }
  return deflateSync(out, { level: 9 });
}

// frames: decoded pictures of one size, shown at `rate` per second. They are cut to the given height.
export function animate(frames, height, rate) {
  const { width, channels } = frames[0];
  const stride = width * channels;
  const shown = [];
  let before = null;
  for (const frame of frames) {
    const pixels = frame.pixels.subarray(0, stride * height);
    const area = before ? changedArea(before, pixels, width, height, channels) : { left: 0, top: 0, width, height };
    if (area) shown.push({ area, data: pack(pixels, stride, area, channels), count: 1 });
    else shown.at(-1).count++;
    before = pixels;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, channels === 4 ? 6 : 2, 0, 0, 0], 8);
  const total = Buffer.alloc(8);
  total.writeUInt32BE(shown.length);
  const parts = [SIGNATURE, chunk('IHDR', header), chunk('acTL', total)];
  let sequence = 0;
  shown.forEach(({ area, data, count }, index) => {
    const control = Buffer.alloc(26);
    [sequence++, area.width, area.height, area.left, area.top].forEach((value, place) => control.writeUInt32BE(value, place * 4));
    control.writeUInt16BE(count, 20);
    control.writeUInt16BE(rate, 22);
    parts.push(chunk('fcTL', control));
    if (index === 0) return parts.push(chunk('IDAT', data));
    const number = Buffer.alloc(4);
    number.writeUInt32BE(sequence++);
    parts.push(chunk('fdAT', Buffer.concat([number, data])));
  });
  return Buffer.concat([...parts, chunk('IEND', Buffer.alloc(0))]);
}
