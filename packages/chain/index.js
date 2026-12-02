import { base, baseSepolia } from "viem/chains";

export const QUICKNET_GENESIS = 1692803367;
export const quicknetRoundTime = (round) => QUICKNET_GENESIS + (round - 1) * 3;
export const chainFor = (id) => {
  if (Number(id) === 8453) return base;
  if (Number(id) === 84532) return baseSepolia;
  throw new Error("Only Base and Base Sepolia are supported");
};
