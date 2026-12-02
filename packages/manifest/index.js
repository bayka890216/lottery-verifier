import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import { canonicalSeats } from "../draw-core/index.js";
import { lockCommitment } from "../draw-core/protocol.js";
import { assertAlgorithm } from "../draw-core/algorithm.js";

export const MANIFEST_KIND = "lottery-lock-manifest";

export function manifestKey(lotteryId, sha256Hex) {
  if (!/^[a-z0-9_-]{1,80}$/.test(lotteryId) || !/^[0-9a-f]{64}$/.test(sha256Hex)) throw new Error("Invalid manifest identity");
  return `lotteries/${lotteryId}/manifest-${sha256Hex}.json`;
}

export function createManifest({ lotteryId, tickets, prizes, mode, drawScheduledAt, ticketSalesEndAt, baseChainId, anchorContract, replacesId }) {
  if (!Number.isSafeInteger(baseChainId) || baseChainId < 1 || !/^0x[0-9a-f]{40}$/i.test(anchorContract)) throw new Error("Invalid Base anchor");
  const lock = lockCommitment({ lotteryId, tickets, prizes, mode, drawScheduledAt, ticketSalesEndAt, replacesId });
  const manifest = {
    kind: MANIFEST_KIND,
    lotteryId,
    ...(replacesId === undefined ? {} : { replacesId }),
    algorithm: lock.input.algorithm,
    tickets: canonicalSeats(tickets),
    prizes: lock.input.prizes,
    mode,
    drawScheduledAt: lock.input.drawScheduledAt,
    ticketSalesEndAt: lock.input.ticketSalesEndAt ?? null,
    baseChainId,
    anchorContract: anchorContract.toLowerCase(),
    drandChainHash: lock.input.drandChainHash,
    drandRound: lock.drandRound,
    commitmentHash: lock.commitment,
  };
  const bytes = utf8ToBytes(`${JSON.stringify(manifest)}\n`);
  const sha256Hex = bytesToHex(sha256(bytes));
  return { manifest, bytes, sha256Hex, key: manifestKey(lotteryId, sha256Hex), lock };
}

export function parseManifest(bytes) {
  const content = typeof bytes === "string" ? bytes : new TextDecoder().decode(bytes);
  const parsed = JSON.parse(content);
  if (!parsed || parsed.kind !== MANIFEST_KIND) throw new Error("Invalid manifest kind");
  assertAlgorithm(parsed.algorithm);
  const reconstructed = createManifest({
    lotteryId: parsed.lotteryId,
    replacesId: parsed.replacesId,
    tickets: parsed.tickets,
    prizes: parsed.prizes,
    mode: parsed.mode,
    drawScheduledAt: parsed.drawScheduledAt ?? undefined,
    ticketSalesEndAt: parsed.ticketSalesEndAt ?? undefined,
    baseChainId: parsed.baseChainId,
    anchorContract: parsed.anchorContract,
  });
  if (content !== new TextDecoder().decode(reconstructed.bytes)) throw new Error("Manifest is not canonical");
  return reconstructed;
}
