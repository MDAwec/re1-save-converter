"use strict";

// Standard ZIP records with stored (uncompressed) files. A memory card contributes at most five saves.
function createSaveZip(files) {
  const encoder = new TextEncoder();
  const entries = files.map(({ filename, bytes }) => ({
    name: encoder.encode(filename),
    bytes,
    crc: zipCrc32(bytes),
  }));
  const directoryOffset = entries.reduce((size, entry) => size + 30 + entry.name.length + entry.bytes.length, 0);
  const directorySize = entries.reduce((size, entry) => size + 46 + entry.name.length, 0);
  const zip = new Uint8Array(directoryOffset + directorySize + 22);
  const view = new DataView(zip.buffer);
  let local = 0;
  let directory = directoryOffset;
  for (const { name, bytes, crc } of entries) {
    view.setUint32(local, 0x04034b50, true);
    view.setUint16(local + 4, 20, true);
    view.setUint16(local + 6, 0x800, true); // UTF-8 filenames
    view.setUint16(local + 12, 0x21, true); // 1980-01-01
    view.setUint32(local + 14, crc, true);
    view.setUint32(local + 18, bytes.length, true);
    view.setUint32(local + 22, bytes.length, true);
    view.setUint16(local + 26, name.length, true);
    zip.set(name, local + 30);
    zip.set(bytes, local + 30 + name.length);

    view.setUint32(directory, 0x02014b50, true);
    view.setUint16(directory + 4, 20, true);
    view.setUint16(directory + 6, 20, true);
    view.setUint16(directory + 8, 0x800, true);
    view.setUint16(directory + 14, 0x21, true);
    view.setUint32(directory + 16, crc, true);
    view.setUint32(directory + 20, bytes.length, true);
    view.setUint32(directory + 24, bytes.length, true);
    view.setUint16(directory + 28, name.length, true);
    view.setUint32(directory + 42, local, true);
    zip.set(name, directory + 46);
    local += 30 + name.length + bytes.length;
    directory += 46 + name.length;
  }

  view.setUint32(directory, 0x06054b50, true);
  view.setUint16(directory + 8, entries.length, true);
  view.setUint16(directory + 10, entries.length, true);
  view.setUint32(directory + 12, directorySize, true);
  view.setUint32(directory + 16, directoryOffset, true);
  return zip;
}

function zipCrc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
