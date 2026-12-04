"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const converter = require("../docs/converter.js");

const root = path.resolve(__dirname, "../../RE1 Saves");
const files = (folder, extension) => fs.readdirSync(path.join(root, folder))
  .filter((name) => name.endsWith(extension)).sort();
const read = (folder, filename) => fs.readFileSync(path.join(root, folder, filename));
const cardBytes = read("ps1", files("ps1", ".mcd")[0]);
const card = converter.inspect(cardBytes);
const pc = converter.inspect(read("pc", files("pc", ".dat")[0]));
const date = new Date("2026-12-04T04:03:52Z");

assert.equal(card.platform, "ps1");
assert.deepEqual(card.saves.map((save) => save.slot), [0, 1, 2, 3, 4]);
assert.equal(pc.platform, "pc");
assert.equal(pc.saves[0].character, "Jill");
assert.equal(pc.saves[0].count, 1);

const outputDirectory = process.argv[2];
if (outputDirectory) fs.mkdirSync(outputDirectory, { recursive: true });

for (const filename of files("ps1", ".mcs")) {
  const extracted = converter.inspect(read("ps1", filename)).saves[0];
  const raw = card.saves.find((save) => save.slot === extracted.slot);
  assert.deepEqual(extracted.bytes, raw.bytes);
  const options = { date: new Date(date.getTime() + raw.slot * 1000) };
  const expected = converter.toPC(extracted, options);
  const actual = converter.toPC(raw, options);
  assert.deepEqual(actual, expected);
  const converted = converter.inspect(actual.bytes).saves[0];
  assert.equal(converted.count, raw.count);
  assert.equal(converted.stage, raw.stage);
  assert.equal(converted.room, raw.room);
  assert.deepEqual(extendedState(actual.bytes), extendedState(raw.bytes));
  assert.deepEqual(actual.bytes.slice(0x33c, 0x41c), actual.bytes.slice(0x920, 0xa00));

  const reverse = converter.toPS1(converted, { slot: extracted.slot, container: "mcs" });
  const restored = converter.inspect(reverse.bytes).saves[0];
  assert.deepEqual(extendedState(restored.bytes), extendedState(raw.bytes));
  assert.equal(restored.title, raw.title);
  if (outputDirectory) fs.writeFileSync(path.join(outputDirectory, actual.filename), actual.bytes);
}

function extendedState(bytes) {
  return Uint8Array.from(bytes.subarray(0x200, 0x43d));
}

const freshCard = converter.toPS1(pc.saves[0], { slot: 4 });
const restoredPC = converter.inspect(freshCard.bytes);
assert.equal(restoredPC.saves[0].slot, 4);
assert.equal(restoredPC.saves[0].character, "Jill");
assert.deepEqual(extendedState(restoredPC.saves[0].bytes), extendedState(pc.saves[0].bytes));
for (let frame = 0; frame < 16; frame++) {
  const bytes = freshCard.bytes.slice(frame * 128, (frame + 1) * 128);
  assert.equal(bytes.reduce((xor, byte) => xor ^ byte, 0), 0);
}

const badCard = Uint8Array.from(cardBytes);
badCard[255] ^= 1;
assert.throws(() => converter.inspect(badCard), /invalid memory-card directory frame/);
assert.throws(() => converter.inspect(new Uint8Array(2690)), /save header/);
assert.throws(() => converter.inspect(cardBytes.subarray(0, 1024)), /Unsupported file/);

const advanced = Uint8Array.from(card.saves[0].bytes);
advanced[0x233] = 2;
const advancedSave = { ...card.saves[0], bytes: advanced, mode: 2 };
assert.throws(() => converter.toPC(advancedSave), /need the Director/);
const advancedPC = converter.toPC(advancedSave, { edition: "dc", date });
assert.equal(advancedPC.filename, "savedat1.dat");
const advancedRoundTrip = converter.toPS1(converter.inspect(advancedPC.bytes).saves[0], { edition: "dc" });
assert.equal(converter.inspect(advancedRoundTrip.bytes).saves[0].mode, 2);

const lockpick = Uint8Array.from(card.saves[0].bytes);
lockpick[0x324] = 0x0d;
const translated = converter.toPC({ ...card.saves[0], bytes: lockpick }, { date });
assert.equal(translated.bytes[0x324], 0x31);
const reverseLockpick = converter.toPS1(converter.inspect(translated.bytes).saves[0], { container: "mcs" });
assert.equal(converter.inspect(reverseLockpick.bytes).saves[0].bytes[0x324], 0x0d);
lockpick[0x324] = 0x31;
assert.throws(() => converter.toPC({ ...card.saves[0], bytes: lockpick }, { date }), /no equivalent/);

console.log("Passed: five card/export matches and round trips, PC import, card checksums, invalid files, difficulty, and item mapping.");
