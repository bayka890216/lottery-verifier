const zeroHash = "0x" + "0".repeat(64);

// The caller has independently verified the manifest, round, beacon and winner.
export async function classifyDrawResult(latest, resultHash, readFinalized) {
  const expected = "0x" + resultHash;
  if (latest.resultHash.toLowerCase() === zeroHash) return "CALCULATED";
  if (latest.resultHash.toLowerCase() !== expected) throw new Error("Base result differs from calculated winners");
  let finalized;
  try { finalized = await readFinalized(); }
  catch { return "PUBLISHED_PENDING_FINALITY"; }
  if (finalized.resultHash.toLowerCase() === zeroHash) return "PUBLISHED_PENDING_FINALITY";
  if (finalized.resultHash.toLowerCase() !== expected ||
      finalized.commitment.toLowerCase() !== latest.commitment.toLowerCase() ||
      finalized.organizer.toLowerCase() !== latest.organizer.toLowerCase() ||
      ["mode", "drandRound", "drawScheduledAt", "lockedAt", "startedAt"].some(key => finalized[key] !== latest[key])) {
    throw new Error("Finalized Base draw differs from the verified result");
  }
  return "PUBLISHED";
}
