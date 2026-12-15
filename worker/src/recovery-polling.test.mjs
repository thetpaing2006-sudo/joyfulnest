import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const source = readFileSync(
  new URL("../../assets/js/registration.js", import.meta.url),
  "utf8"
);

const start = source.indexOf("function active(){",
  source.indexOf("function openRecoveryReview("));
const end = source.indexOf("function renderProgress(){", start);

assert.ok(start >= 0 && end > start);

function fixture(options = {}) {
  const calls = [];
  const context = vm.createContext({
    job: {state:"verifying", ...options.job},
    d: {open:options.open ?? true},
    document: {hidden:options.hidden ?? false},
    busy: options.busy ?? false,
    polls: options.polls ?? 0,
    timer: null,
    clearTimeout() {},
    setTimeout(fn, delay) {
      calls.push({fn, delay});
      return calls.length;
    },
    act(action) {
      calls.push({action});
    }
  });

  vm.runInContext(
    source.slice(start, end) + "\nschedule();",
    context
  );

  return {calls, context};
}

test("initial polling interval is 30 seconds", () => {
  assert.equal(fixture().calls[0].delay, 30000);
});

test("polling backs off to 60 seconds", () => {
  assert.equal(fixture({polls:10}).calls[0].delay, 60000);
});

test("polling continues after previous 20-poll limit", () => {
  assert.equal(fixture({polls:20}).calls[0].delay, 120000);
});

test("closed dialog does not poll", () => {
  assert.equal(fixture({open:false}).calls.length, 0);
});

test("completed backup and readback stop polling", () => {
  assert.equal(fixture({
    job:{
      state:"verified",
      backupCompletedAt:"done",
      readbackCompletedAt:"done"
    }
  }).calls.length, 0);
});

test("cancelled recovery does not poll", () => {
  assert.equal(fixture({
    job:{state:"cancelled"}
  }).calls.length, 0);
});

test("switched family does not poll", () => {
  assert.equal(fixture({
    job:{switchedAt:"done"}
  }).calls.length, 0);
});

test("hidden browser makes no status request", () => {
  const {calls} = fixture({hidden:true});
  calls[0].fn();
  assert.equal(calls.some(x => x.action), false);
});

test("busy dialog makes no duplicate request", () => {
  const {calls} = fixture({busy:true});
  calls[0].fn();
  assert.equal(calls.some(x => x.action), false);
});

test("active dialog requests recovery status", () => {
  const {calls} = fixture();
  calls[0].fn();
  assert.equal(calls[1].action, "recovery-status");
});
