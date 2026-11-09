import assert from 'node:assert/strict';
import test from 'node:test';

async function capturePcm(sourceRate, channelCount, sampleCount) {
  const registrations = new Map();
  const frames = [];

  globalThis.sampleRate = sourceRate;
  globalThis.AudioWorkletProcessor = class {
    constructor() {
      this.port = {
        postMessage: (buffer) => frames.push(new Int16Array(buffer))
      };
    }
  };
  globalThis.registerProcessor = (name, Processor) => {
    registrations.set(name, Processor);
  };

  await import(
    `../apps/extension/src/audio-capture-processor.ts`
    + `?rate=${sourceRate}&nonce=${Math.random()}`
  );
  const Processor = registrations.get('pcm-capture-processor');
  assert.ok(Processor);
  const processor = new Processor();
  const inputs = Array.from(
    { length: channelCount },
    () => new Float32Array(sampleCount)
  );
  inputs[0]?.fill(0.25);
  if (inputs[1]) {
    inputs[1].fill(0.75);
  }

  for (let offset = 0; offset < sampleCount; offset += 128) {
    processor.process([inputs.map((channel) => (
      channel.slice(offset, Math.min(sampleCount, offset + 128))
    ))]);
  }

  return frames;
}

test('resamples one second of 48 kHz mono to 16000 samples', async () => {
  const frames = await capturePcm(48_000, 1, 48_000);
  const samples = frames.flatMap((frame) => Array.from(frame));

  assert.equal(frames.length, 50);
  assert.ok(frames.every((frame) => frame.length === 320));
  assert.equal(samples.length, 16_000);
  assert.ok(samples.every((sample) => sample === 8192));
});

test('mixes stereo and resamples one second of 44.1 kHz audio', async () => {
  const frames = await capturePcm(44_100, 2, 44_100);
  const samples = frames.flatMap((frame) => Array.from(frame));

  assert.equal(frames.length, 50);
  assert.equal(samples.length, 16_000);
  assert.ok(samples.every((sample) => sample === 16_384));
});
