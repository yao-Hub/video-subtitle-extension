import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeCaptionText,
  shouldMergeFinalCaption
} from '../apps/extension/src/caption-text.ts';

test('normalizes punctuation and spacing for caption comparison', () => {
  assert.equal(normalizeCaptionText(' Apple， 苹果！ '), 'apple苹果');
});

test('merges overlapping final captions from the same recognition epoch', () => {
  assert.equal(shouldMergeFinalCaption({
    type: 'caption.final',
    recognitionEpoch: 4,
    videoStartMs: 1_000,
    videoEndMs: 4_000,
    text: '但是苹果真的不应该把触摸屏作为宣传点'
  }, {
    type: 'caption.final',
    recognitionEpoch: 4,
    videoStartMs: 2_000,
    videoEndMs: 5_000,
    text: '苹果真的不应该把触摸屏作为宣传点。'
  }), true);
});

test('does not merge captions from different recognition epochs', () => {
  assert.equal(shouldMergeFinalCaption({
    type: 'caption.final',
    recognitionEpoch: 4,
    videoStartMs: 1_000,
    videoEndMs: 4_000,
    text: '但是苹果真的不应该把触摸屏作为宣传点'
  }, {
    type: 'caption.final',
    recognitionEpoch: 5,
    videoStartMs: 2_000,
    videoEndMs: 5_000,
    text: '苹果真的不应该把触摸屏作为宣传点。'
  }), false);
});

test('keeps captions separate when both contain unique text', () => {
  assert.equal(shouldMergeFinalCaption({
    type: 'caption.final',
    recognitionEpoch: 4,
    videoStartMs: 1_000,
    videoEndMs: 4_000,
    text: '共同内容六个字，甲方独有内容'
  }, {
    type: 'caption.final',
    recognitionEpoch: 4,
    videoStartMs: 2_000,
    videoEndMs: 5_000,
    text: '共同内容六个字，乙方独有内容'
  }), false);
});
