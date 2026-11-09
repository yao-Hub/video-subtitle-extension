export interface FinalCaptionMergeCandidate {
  type: 'caption.partial' | 'caption.final';
  recognitionEpoch: number;
  videoStartMs: number;
  videoEndMs: number;
  text: string;
}

export function normalizeCaptionText(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

export function shouldMergeFinalCaption(
  existing: FinalCaptionMergeCandidate,
  incoming: FinalCaptionMergeCandidate
): boolean {
  if (
    existing.type !== 'caption.final'
    || existing.recognitionEpoch !== incoming.recognitionEpoch
    || (
      existing.videoStartMs > incoming.videoEndMs + 300
      || incoming.videoStartMs > existing.videoEndMs + 300
    )
  ) {
    return false;
  }
  const existingText = normalizeCaptionText(existing.text);
  const incomingText = normalizeCaptionText(incoming.text);
  return (
    existingText.length > 0
    && incomingText.length > 0
    && (
      existingText.includes(incomingText)
      || incomingText.includes(existingText)
    )
  );
}
