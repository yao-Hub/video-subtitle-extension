import assert from 'node:assert/strict';
import test from 'node:test';

function createHarness({ hasVideo = true, sendThrows = false } = {}) {
  const videoListeners = new Map();
  const runtimeListeners = new Set();
  const sentMessages = [];

  class Video {
    constructor() {
      this.paused = false;
      this.ended = false;
      this.currentTime = 12.5;
      this.playbackRate = 1.25;
    }

    getBoundingClientRect() {
      return { width: 800, height: 450 };
    }

    play() {
      this.paused = false;
      return Promise.resolve();
    }
  }

  const video = new Video();
  globalThis.HTMLVideoElement = Video;
  globalThis.document = {
    querySelectorAll: () => hasVideo ? [video] : [],
    addEventListener: (name, listener) => {
      if (!videoListeners.has(name)) {
        videoListeners.set(name, new Set());
      }
      videoListeners.get(name).add(listener);
    },
    removeEventListener: (name, listener) => {
      videoListeners.get(name)?.delete(listener);
    }
  };
  globalThis.window = { setTimeout, clearTimeout };
  globalThis.chrome = {
    runtime: {
      id: 'page-bridge-test',
      sendMessage: (message) => {
        if (sendThrows) {
          throw new Error('Extension context invalidated');
        }
        sentMessages.push(message);
        return Promise.resolve();
      },
      onMessage: {
        addListener: (listener) => runtimeListeners.add(listener),
        removeListener: (listener) => runtimeListeners.delete(listener)
      }
    }
  };

  return {
    documentListenerCount: () => (
      [...videoListeners.values()].reduce(
        (count, listeners) => count + listeners.size,
        0
      )
    ),
    emitVideoEvent: (name) => {
      const event = { target: video };
      for (const listener of videoListeners.get(name) || []) {
        listener(event);
      }
    },
    runtimeListeners,
    sentMessages,
    video
  };
}

test('returns video state and jumps without duplicate listeners', async () => {
  const harness = createHarness();
  await import('../apps/extension/src/page-bridge.ts?case=basic');

  assert.equal(harness.runtimeListeners.size, 1);
  assert.equal(harness.documentListenerCount(), 9);

  const stateListener = [...harness.runtimeListeners][0];
  let state;
  stateListener({ type: 'page.get-video-state' }, null, (value) => {
    state = value;
  });
  assert.equal(state.hasVideo, true);
  assert.equal(state.currentTime, 12.5);
  assert.equal(state.paused, false);
  assert.equal(state.playbackRate, 1.25);

  let jumpResponse;
  stateListener({ type: 'page.jump-to-time', seconds: 42 }, null, (value) => {
    jumpResponse = value;
  });
  assert.deepEqual(jumpResponse, { ok: true });
  assert.equal(harness.video.currentTime, 42);

  let invalidJumpResponse;
  stateListener(
    { type: 'page.jump-to-time', seconds: -1 },
    null,
    (value) => {
      invalidJumpResponse = value;
    }
  );
  assert.equal(invalidJumpResponse.ok, false);

  let boundaryResponse;
  stateListener(
    {
      type: 'page.schedule-boundary',
      videoId: state.videoId,
      boundaryVideoTimeMs: 5_000
    },
    null,
    (value) => {
      boundaryResponse = value;
    }
  );
  await Promise.resolve();
  assert.deepEqual(boundaryResponse, { ok: true });
  assert.equal(harness.sentMessages.length, 1);

  await import('../apps/extension/src/page-bridge.ts?case=reinject');
  await Promise.resolve();
  assert.equal(harness.runtimeListeners.size, 1);
  assert.equal(harness.documentListenerCount(), 9);

  harness.emitVideoEvent('play');
  await Promise.resolve();
  assert.equal(harness.sentMessages.length, 2);
});

test('does not emit an unhandled rejection after extension invalidation', async () => {
  const harness = createHarness({ sendThrows: true });
  let unhandled = false;
  const onUnhandled = () => {
    unhandled = true;
  };
  process.on('unhandledRejection', onUnhandled);

  await import('../apps/extension/src/page-bridge.ts?case=invalid-context');
  harness.emitVideoEvent('play');
  await new Promise((resolve) => setTimeout(resolve, 0));
  process.off('unhandledRejection', onUnhandled);

  assert.equal(unhandled, false);
  assert.equal(harness.sentMessages.length, 0);
});

test('reports when the page has no video', async () => {
  const harness = createHarness({ hasVideo: false });
  await import('../apps/extension/src/page-bridge.ts?case=no-video');
  const listener = [...harness.runtimeListeners][0];

  let state;
  listener({ type: 'page.get-video-state' }, null, (value) => {
    state = value;
  });
  assert.equal(state.hasVideo, false);
  assert.equal(state.videoId, '');

  let jumpResponse;
  listener({ type: 'page.jump-to-time', seconds: 5 }, null, (value) => {
    jumpResponse = value;
  });
  assert.equal(jumpResponse.ok, false);
});
