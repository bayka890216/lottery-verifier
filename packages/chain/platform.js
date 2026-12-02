// Public identity for the Base Sepolia deployment; never derived from a manifest or API response.
export const PLATFORM_SIGNER = "0x79cf4a19cfd7dea9c09e4b0ff7109caaee397335";
export function assertPlatformSigner(address) {
  if (address?.toLowerCase() !== PLATFORM_SIGNER) throw new Error("Unexpected platform signer");
}
