const zeroHash = "0x" + "0".repeat(64);

export class FinalizedResultMismatch extends Error {
  constructor(expectedHash, actualHash) {
    super("Finalized Base result differs from calculated winners");
    this.expectedHash = expectedHash;
    this.actualHash = actualHash;
  }
}

// The caller has independently verified the manifest, round, beacon and winner.
export async function classifyDrawResult(latest, resultHash, readFinalized) {
  const expected = "0x" + resultHash;
  if (latest.resultHash.toLowerCase() === zeroHash) return "CALCULATED";
  const latestMatches = latest.resultHash.toLowerCase() === expected;
  const pending = latestMatches ? "PUBLISHED_PENDING_FINALITY" : "MISMATCH_PENDING_FINALITY";
  let finalized;
  try { finalized = await readFinalized(); }
  catch { return pending; }
  const actual = finalized.resultHash.toLowerCase();
  if (actual === zeroHash) return pending;
  if (finalized.commitment.toLowerCase() !== latest.commitment.toLowerCase() ||
      finalized.organizer.toLowerCase() !== latest.organizer.toLowerCase() ||
      ["mode", "drandRound", "drawScheduledAt", "lockedAt", "startedAt"].some(key => finalized[key] !== latest[key])) {
    throw new Error("Finalized Base draw differs from the verified result");
  }
  if (actual !== expected) throw new FinalizedResultMismatch(expected, actual);
  return latestMatches ? "PUBLISHED" : pending;
}
