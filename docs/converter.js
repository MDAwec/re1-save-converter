"use strict";

const RE1 = (() => {
  const blockSize = 0x2000;
  const frameSize = 0x80;
  const cardSize = blockSize * 16;
  const pcSize = 0xa82;
  const psName = /^BASLUS-00551([0-4])$/;
  const modes = ["Standard", "Training", "Advanced", "Advanced*"];
  const areas = ["Mansion", "Mansion", "Courtyard", "Guardhouse", "Laboratory", "Garden", "Cave"];
  const sjis = new TextDecoder("shift-jis");
  const encoder = new TextEncoder();
  const itemOffsets = [0x206, 0x212, 0x213, 0x229, 0x22a];
  for (let offset = 0x2c4; offset < 0x33c; offset += 2) itemOffsets.push(offset);

  function view(bytes) {
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  function xorFrame(bytes) {
    return bytes.subarray(0, frameSize - 1).reduce((xor, byte) => xor ^ byte, 0);
  }

  function describe(bytes, slot) {
    const stage = bytes[0x200];
    const room = bytes[0x201];
    const mode = bytes[0x233];
    const character = bytes[0x22b];
    if (bytes[0] !== 0x53 || bytes[1] !== 0x43 || bytes[2] !== 0x13 ||
        bytes[3] !== 1 || stage > 13 || room > 31 || character > 7 || mode > 3 ||
        (stage > 6 && mode < 2)) {
      throw new Error("The save header or gameplay data does not match a supported RE1 format.");
    }
    const baseStage = stage % 7;
    let area = baseStage % 5;
    if (area === 0 && room === 6) area = 1;
    if (area === 0 && room === 0x18) area = 5;
    if (area === 2 && room === 7) area = 6;
    return {
      bytes, slot, stage, room, mode, character: (character & 1) ? "Jill" : "Chris",
      count: bytes[0x228], area: areas[area],
      title: sjis.decode(bytes.subarray(4, 68)).split("\0")[0].normalize("NFKC").trim(),
    };
  }

  function slotNumber(frame) {
    const name = sjis.decode(frame.subarray(10, 30)).split("\0")[0];
    const match = name.match(psName);
    return match ? Number(match[1]) : null;
  }

  function readBlock(frame, bytes, slot) {
    const header = view(frame);
    if (frame[0] !== 0x51 || header.getUint32(4, true) !== blockSize ||
        header.getUint16(8, true) !== 0xffff || frame[127] !== xorFrame(frame)) {
      throw new Error("A Director’s Cut entry has an invalid memory-card directory frame.");
    }
    return describe(bytes, slot);
  }

  function inspect(bytes) {
    if (bytes.length === cardSize && bytes[0] === 0x4d && bytes[1] === 0x43) {
      const saves = [];
      const slots = new Set();
      for (let block = 1; block <= 15; block++) {
        const frame = bytes.subarray(block * frameSize, (block + 1) * frameSize);
        const slot = slotNumber(frame);
        if (frame[0] !== 0x51 || slot === null) continue;
        if (slots.has(slot)) throw new Error("The memory card has duplicate Director’s Cut slot names.");
        slots.add(slot);
        saves.push(readBlock(frame, bytes.subarray(block * blockSize, (block + 1) * blockSize), slot));
      }
      if (!saves.length) throw new Error("This memory card has no US Director’s Cut (SLUS-00551) saves.");
      return { platform: "ps1", format: "PS1 memory card", saves: saves.sort((a, b) => a.slot - b.slot) };
    }
    if (bytes.length === blockSize + frameSize) {
      const frame = bytes.subarray(0, frameSize);
      const slot = slotNumber(frame);
      if (slot === null) throw new Error("This .mcs file is not a US Director’s Cut (SLUS-00551) save.");
      return { platform: "ps1", format: "PS1 single save", saves: [readBlock(frame, bytes.subarray(frameSize), slot)] };
    }
    if (bytes.length === pcSize || bytes.length === pcSize + 4) {
      return { platform: "pc", format: "PC .dat save", saves: [describe(bytes, null)] };
    }
    throw new Error("Unsupported file. Choose a raw PS1 memory card, a Director’s Cut .mcs save, or an RE1 PC .dat save.");
  }

  // Classic PC and Director's Cut reuse a few item IDs for different items.
  function translateItems(state, toPC) {
    const lockpick = toPC ? 0x0d : 0x31;
    const target = toPC ? 0x31 : 0x0d;
    const incompatible = toPC ? [0x04, 0x31, 0x32, 0x4c] : [0x04, 0x0d, 0x32, 0x4c, 0x6f, 0x70];
    for (const offset of itemOffsets) {
      const id = state[offset];
      if (id === lockpick) {
        state[offset] = target;
      } else if (incompatible.includes(id)) {
        // Transient item fields can outlive the last room. An inventory entry cannot be dropped.
        if (offset >= 0x2c4 || offset === 0x229) {
          throw new Error("An item in this save has no equivalent in the selected edition. Use the Director’s Cut PC format for matching content.");
        }
        state[offset] = 0;
      }
    }
  }

  function writeTitle(bytes, title) {
    const codes = { " ": 0x8140, ".": 0x8144, "-": 0x817c, "/": 0x815e, "*": 0x8196 };
    const data = view(bytes);
    for (const [index, letter] of [...title.padEnd(32).slice(0, 32)].entries()) {
      const ascii = letter.charCodeAt(0);
      let code = codes[letter];
      if (ascii >= 48 && ascii <= 57) code = 0x824f + ascii - 48;
      if (ascii >= 65 && ascii <= 90) code = 0x8260 + ascii - 65;
      if (ascii >= 97 && ascii <= 122) code = 0x8281 + ascii - 97;
      data.setUint16(4 + index * 2, code ?? codes[" "]);
    }
  }

  function saveHeader(bytes, title = "") {
    bytes.set([0x53, 0x43, 0x13, 1]);
    if (title) writeTitle(bytes, title);
    const data = view(bytes);
    [0, 0x14e7, 0x2973, 0x35d7, 0x14de, 0x253f].forEach((color, i) => {
      data.setUint16(0x60 + i * 2, color, true);
    });
    // Original artwork for the memory-card browser: a 16-by-16 floppy disk.
    const picture = [
      "0000000000000000", "0111111111111100", "0133333333332100", "0132555555232100",
      "0132555255232100", "0132555255232100", "0132222222232100", "0133333333332100",
      "0134444444432100", "0134555555432100", "0134544455432100", "0134555555432100",
      "0134544455432100", "0122222222222100", "0111111111111100", "0000000000000000",
    ].join("");
    for (let i = 0; i < 128; i++) {
      const pixelPair = Number(picture[2 * i]) | (Number(picture[2 * i + 1]) << 4);
      for (let frame = 1; frame <= 3; frame++) bytes[frame * frameSize + i] = pixelPair;
    }
  }

  function toPC(save, { edition = "classic", date = new Date() } = {}) {
    if (edition !== "dc" && save.mode !== 0) {
      throw new Error("Training and Advanced saves need the Director’s Cut PC format to retain their difficulty and room data.");
    }
    const bytes = new Uint8Array(pcSize);
    saveHeader(bytes);
    bytes.set(save.bytes.subarray(0x200, 0x43d), 0x200);
    if (edition === "classic") translateItems(bytes, true);
    bytes.set(bytes.subarray(0x33c, 0x41c), 0x920);
    const data = view(bytes);
    const keys = [0x1000, 0x4000, 0x8000, 0x2000, 0x20, 0x40, 2, 0x10];
    const joy = [4, 1, 8, 0x80, 0x100, 0x800];
    const backup = [0x80, 0x40, 2, 0x10, 0x20, 1, 4, 8, 0x100, 0x800];
    [[0x800, keys], [0x820, joy], [0x880, keys], [0x8a0, backup]].forEach(([offset, values]) => {
      values.forEach((value, i) => data.setUint32(offset + i * 4, value, true));
    });
    data.setUint32(0x86c, 0x900, true);
    [0x40, 0x80, 0x80, 0x40].forEach((value, i) => data.setUint32(0x870 + i * 4, value, true));

    const slot = (save.slot ?? 0) + 1;
    const stamp = date.toISOString().slice(0, 19).replace("T", " ").replace(":", "^").replace(":", ".");
    const count = String(save.count).padStart(2, "0");
    const filename = edition === "dc" ? "savedat" + slot + ".dat" : save.character + "_" + count + "_" + stamp + ".dat";
    return { bytes, filename };
  }

  function directoryFrame(slot) {
    const frame = new Uint8Array(frameSize);
    frame[0] = slot === null ? 0xa0 : 0x51;
    frame[8] = frame[9] = 0xff;
    if (slot !== null) {
      view(frame).setUint32(4, blockSize, true);
      frame.set(encoder.encode("BASLUS-00551" + slot), 10);
    }
    frame[127] = xorFrame(frame);
    return frame;
  }

  function toPS1(save, { edition = "classic", slot = 0, container = "mcd" } = {}) {
    if (!Number.isInteger(slot) || slot < 0 || slot > 4) throw new Error("PS1 slot must be between 1 and 5.");
    if (edition === "classic" && save.mode !== 0) {
      throw new Error("This file carries a Director’s Cut difficulty. Select Director’s Cut PC as the source edition.");
    }
    if (save.bytes[0xa01]) throw new Error("This save uses a PC-only costume variant. Change to a PS1-compatible costume in the game and save again.");
    const block = new Uint8Array(blockSize).fill(0xff);
    block.fill(0, 0, 0x800);
    const tag = ["  ", "Tr", "Ad", "AT"][save.mode];
    const count = String(save.count % 100).padStart(2, "0");
    saveHeader(block, "R.E-DC " + tag + " " + (slot + 1) + ". " + save.character.padEnd(5) + "/" + count + "/" + save.area);
    block.set(save.bytes.subarray(0x200, 0x43d), 0x200);
    block[0x200] %= 7;
    block.set(save.bytes.subarray(0x920, 0xa00), 0x33c);
    if (edition === "classic") translateItems(block, false);

    if (container === "mcs") {
      const bytes = new Uint8Array(frameSize + blockSize);
      bytes.set(directoryFrame(slot));
      bytes.set(block, frameSize);
      return { bytes, filename: "BASLUS-00551" + slot + ".mcs" };
    }
    const bytes = new Uint8Array(cardSize).fill(0xff);
    bytes.fill(0, 0, blockSize);
    bytes.set([0x4d, 0x43]);
    bytes[127] = 0x0e;
    bytes.set(bytes.subarray(0, frameSize), frameSize * 63);
    for (let index = 1; index <= 15; index++) bytes.set(directoryFrame(index === 1 ? slot : null), index * frameSize);
    for (let index = 16; index <= 35; index++) {
      const offset = index * frameSize;
      bytes.set([0xff, 0xff, 0xff, 0xff, 0, 0, 0, 0, 0xff, 0xff], offset);
    }
    bytes.set(block, blockSize);
    return { bytes, filename: "RE1-" + save.character + "-slot-" + (slot + 1) + ".mcd" };
  }

  return { inspect, toPC, toPS1, modes };
})();

if (typeof module !== "undefined") module.exports = RE1;
