export async function runRecoveryBatch(
  step,
  {
    maxSteps = 6,
    maxDurationMs = 20000,
    clock = Date.now
  } = {}
) {
  const startedAt = clock();
  let processed = 0;

  while (
    processed < maxSteps &&
    clock() - startedAt < maxDurationMs
  ) {
    const result = await step();

    if (result !== true) break;

    processed++;
  }

  return processed;
}
