import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { draw } from "../packages/draw-core/index.js";
import { DRAW_MODE, manualRoundFromStartBlock } from "../packages/draw-core/protocol.js";
import { DRAND_CHAIN_HASH, isBeaconPendingError, verifiedRound } from "../packages/draw-core/drand.js";
import { quicknetRoundTime } from "../packages/chain/index.js";
import { readDraw, readFinalizedDraw } from "../packages/chain/contract.js";
import { resultReport } from "./result-report.mjs";
import { assertPlatformSigner } from "../packages/chain/platform.js";
import { parseManifest } from "../packages/manifest/index.js";
import { verifyAlgorithmFile } from "../packages/draw-core/algorithm.js";

const CHAIN_ID = 84532;
const CONTRACT = "0x583da2d66887a04a8ca4955ebb2e7ae5532c4f23";
const { values, positionals: [source, ...extra] } = parseArgs({ options: { lottery: { type: "string" }, original: { type: "string" }, "incident-review": { type: "boolean" } }, allowPositionals: true });
const expectedLotteryId = values.lottery;
const expectedOriginalId = values.original;
if (!expectedLotteryId) throw new Error("Enter the announced lottery ID with --lottery <lottery-id>.");
if (!source || extra.length || [expectedLotteryId, expectedOriginalId].some(value => value !== undefined && !/^[a-z0-9_-]{1,80}$/.test(value))) throw new Error("Usage: npm run verify:manifest -- <manifest path, URL, or -> --lottery <lottery-id> [--original <lottery-id>] [--incident-review]");

const bytes = source === "-"
  ? new Uint8Array(Buffer.concat(await Array.fromAsync(process.stdin)))
  : /^https:\/\//.test(source)
    ? new Uint8Array(await (async () => { const response = await fetch(source); if (!response.ok) throw new Error(`Manifest download failed: ${response.status}`); return response.arrayBuffer(); })())
    : new Uint8Array(await readFile(source));
const { manifest, sha256Hex, lock } = parseManifest(bytes);
assert.equal(manifest.lotteryId, expectedLotteryId, "Manifest lottery ID differs from the announced lottery ID");
verifyAlgorithmFile(manifest.algorithm, await readFile(new URL("../packages/draw-core/lottery-draw-v1.mjs", import.meta.url)));
if (expectedOriginalId) assert.equal(manifest.replacesId, expectedOriginalId, "Manifest does not replace the expected original lottery");
if (/^https:\/\//.test(source)) assert.ok(source.endsWith(`/lotteries/${manifest.lotteryId}/manifest-${sha256Hex}.json`), "Manifest URL does not match its content hash");
assert.equal(manifest.baseChainId, CHAIN_ID, "Unexpected chain ID");
assert.equal(manifest.anchorContract, CONTRACT, "Unexpected contract address");
assert.equal(manifest.drandChainHash, DRAND_CHAIN_HASH, "Unexpected drand network");
assert.equal(manifest.commitmentHash, lock.commitment, "Manifest commitment is invalid");

const chainArgs = { chainId: CHAIN_ID, rpcUrl: process.env.BASE_RPC_URL, contractAddress: CONTRACT, lotteryId: manifest.lotteryId };
const chain = await readDraw(chainArgs);
assertPlatformSigner(chain.organizer);
if (manifest.replacesId) {
  const original = await readDraw({ chainId: CHAIN_ID, rpcUrl: process.env.BASE_RPC_URL, contractAddress: CONTRACT, lotteryId: manifest.replacesId });
  assert.match(original.organizer, /^0x0{40}$/i, "Original lottery already has a Base lock");
}
const identity = { lotteryId: manifest.lotteryId, announcedLotteryIdMatched: true, algorithm: manifest.algorithm, algorithmFileVerified: true, ...(manifest.replacesId ? { replacesId: manifest.replacesId, replacementLinkVerified: true } : {}) };
assert.equal(chain.commitment.toLowerCase(), `0x${lock.commitment}`, "Base commitment differs from manifest");
assert.equal(chain.mode, manifest.mode === DRAW_MODE.SCHEDULED ? 1 : 2, "Base draw mode differs");
assert.equal(chain.drawScheduledAt, manifest.drawScheduledAt ?? 0, "Base scheduled time differs");
if (manifest.mode === DRAW_MODE.SCHEDULED) {
  assert.equal(chain.drandRound, lock.drandRound, "Base round differs from scheduled round");
  assert.ok(chain.lockedAt + 120 <= quicknetRoundTime(chain.drandRound), "Base lock was too late");
} else if (chain.drandRound) {
  assert.ok(chain.startedAt > 0, "Manual Start was not recorded on Base");
  assert.equal(chain.drandRound, manualRoundFromStartBlock(chain.startedAt), "Manual round was not determined by Start");
}

if (!chain.drandRound) {
  console.log(JSON.stringify({ ...identity, status: "AWAITING_START", manifestSha256: sha256Hex, commitmentVerified: true }, null, 2));
  process.exit(0);
}
function waitingForBeacon() {
  console.log(JSON.stringify({ ...identity, status: "WAITING_BEACON", drandRound: chain.drandRound, manifestSha256: sha256Hex, commitmentVerified: true }, null, 2));
  process.exit(0);
}
if (quicknetRoundTime(chain.drandRound) > Date.now() / 1000) waitingForBeacon();

const beacon = await verifiedRound(chain.drandRound).catch(error => {
  if (isBeaconPendingError(error)) waitingForBeacon();
  throw error;
});
const outcome = draw({ lotteryId: manifest.lotteryId, seats: manifest.tickets, prizes: manifest.prizes, drandRound: chain.drandRound, randomness: beacon.randomness });
const { report, exitCode } = await resultReport({ chain, outcome, readFinalized: () => readFinalizedDraw(chainArgs), incidentReview: values["incident-review"] });
console.log(JSON.stringify({ ...identity, ...report, drandRound: chain.drandRound, manifestSha256: sha256Hex, commitmentVerified: true, drandSignatureVerified: true }, null, 2));
process.exitCode = exitCode;
