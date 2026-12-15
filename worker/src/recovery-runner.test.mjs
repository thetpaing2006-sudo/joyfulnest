import test from "node:test";
import assert from "node:assert/strict";
import {runRecoveryBatch} from "./recovery-runner.js";

test("idle recovery stops immediately", async () => {
  let calls = 0;
  const result = await runRecoveryBatch(async () => {
    calls++;
    return false;
  });
  assert.equal(calls, 1);
  assert.equal(result, 0);
});

test("batch respects maximum steps", async () => {
  const result = await runRecoveryBatch(
    async () => true,
    {maxSteps: 6}
  );
  assert.equal(result, 6);
});

test("batch stops when work is exhausted", async () => {
  let remaining = 3;
  const result = await runRecoveryBatch(
    async () => remaining-- > 0
  );
  assert.equal(result, 3);
});

test("batch respects time budget", async () => {
  let now = 0;
  const result = await runRecoveryBatch(
    async () => {
      now += 1000;
      return true;
    },
    {
      maxSteps: 10,
      maxDurationMs: 2000,
      clock: () => now
    }
  );
  assert.equal(result, 2);
});

test("unexpected errors propagate", async () => {
  await assert.rejects(
    runRecoveryBatch(async () => {
      throw new Error("recovery failure");
    }),
    /recovery failure/
  );
});
