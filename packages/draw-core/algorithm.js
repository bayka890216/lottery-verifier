import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
import { ALGORITHM_ID } from "./index.js";

export const CURRENT_ALGORITHM = Object.freeze({
  version: ALGORITHM_ID,
  sha256: "7484a27ff43ad84e43dff74954068521364839029b73ba6f2fca0241ea0e8631",
});

export function assertAlgorithm(algorithm) {
  if (algorithm?.version !== CURRENT_ALGORITHM.version || algorithm.sha256 !== CURRENT_ALGORITHM.sha256) throw new Error("Missing, unsupported or modified draw algorithm");
}

export function verifyAlgorithmFile(algorithm, bytes) {
  assertAlgorithm(algorithm);
  if (bytesToHex(sha256(bytes)) !== algorithm.sha256) throw new Error("Draw algorithm file SHA-256 does not match the lock");
}
