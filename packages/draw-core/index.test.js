import test from "node:test";
import assert from "node:assert/strict";
import { canonicalSeats, draw } from "./index.js";

test("same committed inputs always produce the same unique winners", () => {
  const input = { lotteryId: "lottery-1", seats: ["B-2", "A-1", "C-3"], prizes: [{ name: "Grand", quantity: 1 }, { name: "Small", quantity: 2 }], drandRound: 42, randomness: "ab".repeat(32) };
  const first = draw(input);
  assert.deepEqual(draw({ ...input, seats: [...input.seats].reverse() }), first);
  assert.equal(new Set(first.winners.map((w) => w.seatCode)).size, 3);
  assert.equal(first.commitment, "9d7d63f43f6b89cdb6271fcf49bb021f820a695cee6c0f8e8d786189da7be43a");
  assert.deepEqual(first.winners.map((w) => w.seatCode), ["B-2", "C-3", "A-1"]);
  assert.equal(first.resultHash, "9d4d532a52e63e2033082fb4a47dc1b52fcc9849f2e687664cc8dab50c048293");
});

test("duplicates and impossible prize counts fail", () => {
  assert.throws(() => canonicalSeats(["a-1", "A-1"]), /Duplicate/);
  assert.throws(() => draw({ lotteryId: "x", seats: ["1"], prizes: [{ name: "x", quantity: 2 }], drandRound: 42, randomness: "ab".repeat(32) }), /prize count/);
});
