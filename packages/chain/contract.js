import { createPublicClient, createWalletClient, getAddress, isAddress, keccak256, parseAbi, stringToHex, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { chainFor } from "./index.js";

export const ANCHOR_ABI = parseAbi([
  "function lotteries(bytes32 lotteryKey) view returns (bytes32 commitment, bytes32 resultHash, address organizer, uint64 drandRound, uint64 drawScheduledAt, uint64 lockedAt, uint64 startedAt, uint8 mode)",
  "function lock(bytes32 lotteryKey, bytes32 commitment, uint8 mode, uint64 drawScheduledAt)",
  "function start(bytes32 lotteryKey)",
  "function publish(bytes32 lotteryKey, bytes32 resultHash)",
]);

export const lotteryKey = (lotteryId) => {
  if (typeof lotteryId !== "string" || !lotteryId) throw new Error("Invalid lottery ID");
  return keccak256(stringToHex(lotteryId));
};

const validBytes32 = (value) => /^0x[0-9a-f]{64}$/i.test(value || "");
const addressFor = (value) => {
  if (!isAddress(value || "") || /^0x0{40}$/i.test(value)) throw new Error("Invalid anchor contract address");
  return getAddress(value);
};
const clientFor = (chainId, rpcUrl) => {
  const chain = chainFor(chainId);
  return { chain, publicClient: createPublicClient({ chain, transport: http(rpcUrl || chain.rpcUrls.default.http[0]) }) };
};

export function readDraw(args, finalizedAfter = 0) {
  return readDrawAt(args, finalizedAfter ? finalizedAfter : null);
}

export function readFinalizedDraw(args) {
  return readDrawAt(args, 0);
}

async function readDrawAt({ chainId, rpcUrl, contractAddress, lotteryId }, finalizedAfter) {
  const { chain, publicClient } = clientFor(chainId, rpcUrl);
  const address = addressFor(contractAddress);
  if (await publicClient.getChainId() !== chain.id) throw new Error("RPC chain does not match configured Base chain");
  const finalized = finalizedAfter === null ? null : await publicClient.getBlock({ blockTag: "finalized" });
  if (finalizedAfter !== null && (finalized?.number == null || finalized.timestamp < BigInt(finalizedAfter))) throw new Error("Base finality is not available for this draw");
  const code = await publicClient.getCode({ address, blockNumber: finalized?.number ?? undefined });
  if (!code || code === "0x") throw new Error("Anchor contract is not deployed on this chain");
  const [commitment, resultHash, organizer, drandRound, drawScheduledAt, lockedAt, startedAt, mode] = await publicClient.readContract({ address, abi: ANCHOR_ABI, functionName: "lotteries", args: [lotteryKey(lotteryId)], blockNumber: finalized?.number ?? undefined });
  return { commitment, resultHash, organizer, drandRound: Number(drandRound), drawScheduledAt: Number(drawScheduledAt), lockedAt: Number(lockedAt), startedAt: Number(startedAt), mode: Number(mode) };
}

/** @param {{ chainId: number, rpcUrl?: string, contractAddress: string, privateKey: string, lotteryId: string, action: "lock" | "start" | "publish", commitment?: string, mode?: number, drawScheduledAt?: number, resultHash?: string }} options */
export async function writeDraw({ chainId, rpcUrl, contractAddress, privateKey, lotteryId, action, commitment, mode, drawScheduledAt, resultHash }) {
  if (!validBytes32(privateKey)) throw new Error("BASE_PRIVATE_KEY is not configured");
  const address = addressFor(contractAddress);
  const { chain, publicClient } = clientFor(chainId, rpcUrl);
  if (await publicClient.getChainId() !== chain.id) throw new Error("RPC chain does not match configured Base chain");
  const code = await publicClient.getCode({ address });
  if (!code || code === "0x") throw new Error("Anchor contract is not deployed on this chain");
  const account = privateKeyToAccount(privateKey);
  const wallet = createWalletClient({ account, chain, transport: http(rpcUrl || chain.rpcUrls.default.http[0]) });
  const key = lotteryKey(lotteryId);
  let functionName;
  let args;
  if (action === "lock") {
    if (!validBytes32(commitment) || ![1, 2].includes(mode) || !Number.isSafeInteger(drawScheduledAt) || drawScheduledAt < 0) throw new Error("Invalid lock arguments");
    functionName = "lock";
    args = [key, commitment, mode, BigInt(drawScheduledAt)];
  } else if (action === "start") {
    functionName = "start";
    args = [key];
  } else if (action === "publish") {
    if (!validBytes32(resultHash)) throw new Error("Invalid result hash");
    functionName = "publish";
    args = [key, resultHash];
  } else {
    throw new Error("Invalid contract action");
  }
  const txHash = await wallet.writeContract({ address, abi: ANCHOR_ABI, functionName, args });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash, confirmations: 2, timeout: 120_000 });
  if (receipt.status !== "success") throw new Error(`Base ${action} transaction failed: ${txHash}`);
  const block = await publicClient.getBlock({ blockNumber: receipt.blockNumber });
  return { txHash, signer: account.address, blockTime: Number(block.timestamp) };
}
