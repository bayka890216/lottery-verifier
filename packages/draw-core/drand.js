import { fetchBeacon, quicknetClient } from "drand-client";

export const DRAND_CHAIN_HASH = "52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971";
const client = quicknetClient();

export function isBeaconPendingError(error) {
  return error instanceof Error && /(?:^|\s)got 425$/.test(error.message);
}

export async function verifiedRound(round) {
  if (!Number.isSafeInteger(round) || round < 1) throw new Error("Invalid drand round");
  const beacon = await fetchBeacon(client, round);
  if (beacon.round !== round || !/^[0-9a-f]{64}$/i.test(beacon.randomness)) throw new Error("Invalid drand beacon");
  return beacon;
}
