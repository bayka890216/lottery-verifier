import { classifyDrawResult, FinalizedResultMismatch } from "../packages/chain/result-status.js";

export async function resultReport({ chain, outcome, readFinalized, incidentReview = false }) {
  try {
    const status = await classifyDrawResult(chain, outcome.resultHash, readFinalized);
    return {
      exitCode: 0,
      report: { status, finalized: status === "PUBLISHED", resultHash: outcome.resultHash, ...(status === "PUBLISHED" ? { winners: outcome.winners } : {}) },
    };
  } catch (error) {
    if (!(error instanceof FinalizedResultMismatch)) throw error;
    return {
      exitCode: 1,
      report: {
        status: "FINALIZED_RESULT_MISMATCH",
        finalized: false,
        expectedHash: error.expectedHash,
        actualHash: error.actualHash,
        ...(incidentReview ? { recomputedWinners: outcome.winners } : {}),
      },
    };
  }
}
