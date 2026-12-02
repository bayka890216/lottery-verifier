import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import { ALGORITHM_ID, canonicalSeats, participantHash } from "./index.js";
import { CURRENT_ALGORITHM } from "./algorithm.js";

export const LOTTERY_PROTOCOL_ID = "LOTTERY_LOCK_PROTOCOL";
export const DRAW_MODE = Object.freeze({ SCHEDULED: "SCHEDULED", MANUAL: "MANUAL" });
export const QUICKNET_CHAIN_HASH = "52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971";
export const QUICKNET_GENESIS = 1692803367;
export const QUICKNET_PERIOD_SECONDS = 3;
export const MANUAL_BEACON_DELAY_SECONDS = 30;

const hash = (value) => bytesToHex(sha256(utf8ToBytes(JSON.stringify(value))));

export function firstQuicknetRoundAtOrAfter(unixSeconds) {
  if (!Number.isSafeInteger(unixSeconds) || unixSeconds < QUICKNET_GENESIS) throw new Error("Invalid Quicknet time");
  return Math.ceil((unixSeconds - QUICKNET_GENESIS) / QUICKNET_PERIOD_SECONDS) + 1;
}

export function manualRoundFromStartBlock(startBlockTime) {
  if (!Number.isSafeInteger(startBlockTime)) throw new Error("Invalid Start block time");
  return firstQuicknetRoundAtOrAfter(startBlockTime + MANUAL_BEACON_DELAY_SECONDS);
}

export function replacementLotteryId(originalId) {
  if (typeof originalId !== "string" || !/^[a-z0-9_-]{1,80}$/.test(originalId)) throw new Error("Invalid original lottery ID");
  return `retry-${hash(["LOTTERY_REPLACEMENT", originalId])}`;
}

export function lockCommitment({ lotteryId, tickets, prizes, mode, drawScheduledAt, ticketSalesEndAt, replacesId }) {
  if (typeof lotteryId !== "string" || !lotteryId) throw new Error("Invalid lottery ID");
  if (replacesId !== undefined && (mode !== DRAW_MODE.SCHEDULED || lotteryId !== replacementLotteryId(replacesId))) throw new Error("Invalid replacement identity");
  if (lotteryId.startsWith("retry-") && replacesId === undefined) throw new Error("Replacement is missing its original lottery ID");
  const seats = canonicalSeats(tickets);
  if (!seats.length) throw new Error("At least one ticket is required");
  if (!Array.isArray(prizes) || !prizes.length) throw new Error("At least one prize is required");
  const normalizedPrizes = prizes.map(({ name, quantity }) => {
    if (typeof name !== "string" || !name.trim() || !Number.isSafeInteger(quantity) || quantity < 1) throw new Error("Invalid prize");
    return { name: name.trim(), quantity };
  });
  if (normalizedPrizes.reduce((total, prize) => total + prize.quantity, 0) > seats.length) throw new Error("More prizes than tickets");
  if (mode !== DRAW_MODE.SCHEDULED && mode !== DRAW_MODE.MANUAL) throw new Error("Invalid draw mode");
  if (mode === DRAW_MODE.SCHEDULED && (!Number.isSafeInteger(drawScheduledAt) || drawScheduledAt < QUICKNET_GENESIS)) throw new Error("Invalid scheduled time");
  if (mode === DRAW_MODE.MANUAL && drawScheduledAt !== undefined) throw new Error("Manual mode cannot have a scheduled time");
  if (ticketSalesEndAt !== undefined && (mode !== DRAW_MODE.SCHEDULED || !Number.isSafeInteger(ticketSalesEndAt) || ticketSalesEndAt < QUICKNET_GENESIS || ticketSalesEndAt >= drawScheduledAt)) throw new Error("Invalid sales close time");
  const drandRound = mode === DRAW_MODE.SCHEDULED ? firstQuicknetRoundAtOrAfter(drawScheduledAt) : null;
  const input = {
    protocol: LOTTERY_PROTOCOL_ID,
    winnerAlgorithm: ALGORITHM_ID,
    algorithm: CURRENT_ALGORITHM,
    lotteryId,
    ...(replacesId === undefined ? {} : { replacesId }),
    participantHash: participantHash(seats),
    prizes: normalizedPrizes,
    mode,
    drawScheduledAt: mode === DRAW_MODE.SCHEDULED ? drawScheduledAt : null,
    ...(ticketSalesEndAt === undefined ? {} : { ticketSalesEndAt }),
    drandChainHash: QUICKNET_CHAIN_HASH,
    drandRound,
    manualStartDelaySeconds: mode === DRAW_MODE.MANUAL ? MANUAL_BEACON_DELAY_SECONDS : null,
  };
  return { commitment: hash(input), drandRound, input };
}
