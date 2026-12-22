import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWordVisemeTimeline,
  computeLipSyncFromMetrics,
  createLipSyncSmootherState,
  getStreamingWordHint,
  sampleWordVisemeAt,
  stripMarkdownForLipSync,
} from './lipSync';

test('stripMarkdownForLipSync removes formatting tokens cleanly', () => {
  const cleaned = stripMarkdownForLipSync('**Habari** `Alfan` — [link](https://example.com)!');
  assert.equal(cleaned, 'Habari Alfan — link!');
});

test('word-viseme timeline maps bilabials, open vowels, and rounded vowels accurately', () => {
  const timeline = buildWordVisemeTimeline('mambo');
  assert.ok(timeline.length >= 5);

  const mHint = sampleWordVisemeAt(timeline, 0.02);
  const aHint = sampleWordVisemeAt(timeline, 0.25);
  const oHint = sampleWordVisemeAt(timeline, 0.92);

  assert.equal(mHint?.isClosure, true);
  assert.ok((mHint?.openTarget ?? 1) < 0.2);

  assert.equal(aHint?.viseme, 'open');
  assert.ok((aHint?.openTarget ?? 0) > 0.7);

  assert.equal(oHint?.viseme, 'round');
  assert.ok((oHint?.roundTarget ?? 0) > 0.6);
});

test('streaming word hint catches rounded Swahili digraphs and closures', () => {
  const ooHint = getStreamingWordHint('Kariboo');
  assert.equal(ooHint?.viseme, 'round');
  const mHint = getStreamingWordHint('M');
  assert.equal(mHint?.isClosure, true);
});

test('computeLipSyncFromMetrics closes cleanly in silence and normalizes weights', () => {
  const state = createLipSyncSmootherState();
  // Speak loudly first
  const speaking = computeLipSyncFromMetrics(
    { rawRms: 0.28, rawLow: 0.25, rawMid: 0.75, rawHigh: 0.25 },
    state,
    100
  );
  assert.ok(speaking.jawOpen > 0.3);
  const sumSpeak =
    speaking.weights.rest + speaking.weights.mid + speaking.weights.open + speaking.weights.round;
  assert.ok(Math.abs(sumSpeak - 1) < 0.001);

  // Drop to silence across multiple frames
  let frame = speaking;
  for (let i = 1; i <= 15; i++) {
    frame = computeLipSyncFromMetrics(
      { rawRms: 0, rawLow: 0, rawMid: 0, rawHigh: 0 },
      state,
      100 + i * 16.7
    );
  }
  assert.equal(frame.viseme, 'rest');
  assert.equal(frame.jawOpen, 0);
  assert.equal(frame.weights.rest, 1);
});

test('syllable trough detection lowers jaw during dips between words', () => {
  const state = createLipSyncSmootherState();
  // Loud syllable peak (vowel 'a')
  let peak = computeLipSyncFromMetrics(
    { rawRms: 0.25, rawLow: 0.2, rawMid: 0.85, rawHigh: 0.2 },
    state,
    100
  );
  for (let i = 1; i <= 5; i++) {
    peak = computeLipSyncFromMetrics(
      { rawRms: 0.25, rawLow: 0.2, rawMid: 0.85, rawHigh: 0.2 },
      state,
      100 + i * 16.7
    );
  }

  // Dip into a consonant/syllable trough (still audible above silence gate!)
  let trough = peak;
  for (let i = 1; i <= 4; i++) {
    trough = computeLipSyncFromMetrics(
      {
        rawRms: 0.09,
        rawLow: 0.15,
        rawMid: 0.2,
        rawHigh: 0.3,
        wordHint: { viseme: 'rest', openTarget: 0.04, roundTarget: 0.05, confidence: 0.78, isClosure: true },
      },
      state,
      184 + i * 16.7
    );
  }

  assert.ok(
    trough.jawOpen < peak.jawOpen * 0.6,
    `expected trough jawOpen (${trough.jawOpen.toFixed(2)}) < 60% of peak (${peak.jawOpen.toFixed(2)})`
  );
});

test('rounded vowel formants activate round frame weight', () => {
  const state = createLipSyncSmootherState();
  let frame = computeLipSyncFromMetrics(
    { rawRms: 0.16, rawLow: 0.82, rawMid: 0.22, rawHigh: 0.08 },
    state,
    100
  );
  for (let i = 1; i <= 4; i++) {
    frame = computeLipSyncFromMetrics(
      { rawRms: 0.16, rawLow: 0.82, rawMid: 0.22, rawHigh: 0.08 },
      state,
      100 + i * 16.7
    );
  }
  assert.ok(frame.roundness > 0.35);
  assert.ok(frame.weights.round > 0.25);
});
