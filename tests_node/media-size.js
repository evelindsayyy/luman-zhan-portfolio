// Reads the pixel size of the two file types the site ships as demo media,
// WebP pictures and H.264 MP4 clips, straight from their headers, so the test
// needs no image tools on the CI machine.

function webpSize(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") {
    throw new Error("not a WebP file");
  }
  const chunk = buf.toString("ascii", 12, 16);
  if (chunk === "VP8 ") {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  }
  throw new Error(`unknown WebP chunk ${chunk}`);
}

const MP4_CONTAINERS = new Set(["moov", "trak"]);

// Walks the MP4 boxes down to each track header; the video track is the one
// with a non-zero size, stored as 16.16 fixed point in the header's last 8 bytes.
function mp4Size(buf, start = 0, end = buf.length) {
  for (let at = start; at + 8 <= end; ) {
    let size = buf.readUInt32BE(at);
    const type = buf.toString("ascii", at + 4, at + 8);
    let header = 8;
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header) throw new Error(`bad MP4 box ${type}`);
    if (MP4_CONTAINERS.has(type)) {
      const found = mp4Size(buf, at + header, at + size);
      if (found) return found;
    } else if (type === "tkhd") {
      const width = buf.readUInt32BE(at + size - 8) >>> 16;
      const height = buf.readUInt32BE(at + size - 4) >>> 16;
      if (width && height) return { width, height };
    }
    at += size;
  }
  return null;
}

/** Pixel size of a .webp or .mp4 file's contents. */
export function mediaSize(buf, name) {
  if (name.endsWith(".webp")) return webpSize(buf);
  if (name.endsWith(".mp4")) {
    const size = mp4Size(buf);
    if (!size) throw new Error(`${name}: no video track`);
    return size;
  }
  throw new Error(`${name}: unsupported media type`);
}
