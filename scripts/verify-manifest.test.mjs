import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createManifest } from "../packages/manifest/index.js";
import { resultReport } from "./result-report.mjs";

const cli = fileURLToPath(new URL("./verify-manifest.mjs", import.meta.url));

test("standalone CLI requires the announced lottery ID and rejects a different ID", () => {
  const missing = spawnSync(process.execPath, [cli, "/not-a-manifest.json"], { encoding: "utf8", timeout: 5000 });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Enter the announced lottery ID with --lottery/);
  const { bytes } = createManifest({ lotteryId: "lottery-a", tickets: ["A"], prizes: [{ name: "Prize", quantity: 1 }], mode: "MANUAL", baseChainId: 84532, anchorContract: "0x583da2d66887a04a8ca4955ebb2e7ae5532c4f23" });
  const mismatch = spawnSync(process.execPath, [cli, "-", "--lottery", "lottery-b", "--incident-review"], { input: bytes, encoding: "utf8", timeout: 5000 });
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /Manifest lottery ID differs from the announced lottery ID/);
});

const outcome = { resultHash: "a".repeat(64), winners: [{ rank: 0, prize: "Prize", seatCode: "A" }] };
const published = {
  resultHash: "0x" + outcome.resultHash,
  commitment: "0x" + "bb".repeat(32),
  organizer: "0x" + "cc".repeat(20),
  mode: 2, drandRound: 42, drawScheduledAt: 0, lockedAt: 100, startedAt: 200,
};
const empty = { ...published, resultHash: "0x" + "00".repeat(32) };
const wrong = { ...published, resultHash: "0x" + "dd".repeat(32) };
const verify = (chain, finalized, incidentReview = false) =>
  resultReport({ chain, outcome, readFinalized: async () => finalized, incidentReview });

test("official winners appear only when the exact round and result hash are finalized", async () => {
  const pending = [[empty, empty, "CALCULATED"], [published, empty, "PUBLISHED_PENDING_FINALITY"], [wrong, empty, "MISMATCH_PENDING_FINALITY"]];
  for (const [latest, finalized, status] of pending) {
    const { report, exitCode } = await verify(latest, finalized, true);
    assert.equal(report.status, status);
    assert.equal(exitCode, 0);
    assert.equal(report.finalized, false);
    assert.equal("winners" in report || "recomputedWinners" in report, false);
  }
  const { report, exitCode } = await verify(published, published);
  assert.equal(exitCode, 0);
  assert.equal(report.status, "PUBLISHED");
  assert.equal(report.finalized, true);
  assert.deepEqual(report.winners, outcome.winners);
});

test("a finalized result mismatch fails verification; only explicit review reveals recomputed winners", async () => {
  for (const incidentReview of [false, true]) {
    const { report, exitCode } = await verify(wrong, wrong, incidentReview);
    assert.equal(exitCode, 1);
    assert.equal(report.status, "FINALIZED_RESULT_MISMATCH");
    assert.equal(report.finalized, false);
    assert.equal(report.expectedHash, published.resultHash);
    assert.equal(report.actualHash, wrong.resultHash);
    assert.equal("winners" in report, false);
    assert.deepEqual(report.recomputedWinners, incidentReview ? outcome.winners : undefined);
  }
});

test("an anchor mismatch is not a result-only incident, even in review mode", async () => {
  await assert.rejects(verify(wrong, { ...wrong, drandRound: 43 }, true), /Finalized Base draw differs/);
});
