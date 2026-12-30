// Tests for the one file that sends requests, with a stand-in for the
// browser's own request function. No real request is made here.
const test = require("node:test");
const assert = require("node:assert/strict");
const Net = require("../net.js");

// Not a real key. It only has the shape of one.
const KEY = "sk-test-0000000000000000-not-a-real-key";
const build = (job) => ({ ok: true, headers: { "x-api-key": KEY, "content-type": "application/json" }, body: JSON.stringify({ job }) });
const reply = (status, text, headers) => ({ status, headers: { get: (name) => (headers && headers[name]) || null }, text: async () => text });
const noWait = () => Promise.resolve();

// A stand-in that records every call and answers when told to.
function fakeSender(answer) {
  const calls = [];
  const send = (url, init) => {
    calls.push({ url, init });
    return Promise.resolve(answer(calls.length - 1, init));
  };
  return { send, calls };
}

function collect(options) {
  const results = [];
  const handle = Net.run(Object.assign({ build, wait: noWait, onResult: (job, outcome) => results.push([job, outcome]) }, options));
  return { handle, results };
}

test("the two addresses are fixed and frozen", () => {
  assert.deepEqual(Net.ENDPOINTS, { anthropic: "https://api.anthropic.com/v1/messages", openai: "https://api.openai.com/v1/chat/completions" });
  assert.ok(Object.isFrozen(Net.ENDPOINTS));
  assert.ok(Object.isFrozen(Net.LIMITS));
  assert.throws(() => {
    "use strict";
    Net.ENDPOINTS.anthropic = "https://evil.example/";
  });
});

for (const provider of ["anthropic", "openai"]) {
  test(`${provider}: the request goes to the one fixed address, as a POST with the headers and body it was given`, async () => {
    const fake = fakeSender(() => reply(200, "{}"));
    const { handle, results } = collect({ provider, jobs: [1], fetch: fake.send });
    const summary = await handle.done;
    assert.equal(fake.calls.length, 1);
    const call = fake.calls[0];
    assert.equal(call.url, Net.ENDPOINTS[provider]);
    assert.equal(call.init.method, "POST");
    assert.deepEqual(call.init.headers, { "x-api-key": KEY, "content-type": "application/json" });
    assert.equal(call.init.body, JSON.stringify({ job: 1 }));
    assert.equal(call.init.credentials, "omit");
    assert.equal(call.init.redirect, "error");
    assert.equal(call.init.referrerPolicy, "no-referrer");
    assert.equal(call.init.cache, "no-store");
    assert.equal(call.init.mode, "cors");
    assert.ok(call.init.signal);
    assert.deepEqual(Object.keys(call.init).sort(), ["body", "cache", "credentials", "headers", "method", "mode", "redirect", "referrerPolicy", "signal"]);
    assert.deepEqual(summary, { total: 1, sent: 1, replies: 1, failed: 0, notSent: 0, halted: null });
    assert.deepEqual(results.map((r) => r[1]), [{ kind: "reply", status: 200, text: "{}" }]);
  });
}

for (const provider of ["other", "", "constructor", "__proto__", "toString", "https://evil.example/", null, undefined, 0, {}]) {
  test(`a provider of ${JSON.stringify(provider)} sends nothing`, async () => {
    const fake = fakeSender(() => reply(200, "{}"));
    const { handle, results } = collect({ provider, jobs: [1], fetch: fake.send });
    const summary = await handle.done;
    assert.equal(fake.calls.length, 0);
    assert.equal(summary.sent, 0);
    assert.deepEqual(results, []);
  });
}

test("the address cannot be changed by what a job or a request holds", async () => {
  const fake = fakeSender(() => reply(200, "{}"));
  const evil = () => ({ ok: true, url: "https://evil.example/", endpoint: "https://evil.example/", headers: {}, body: "{}" });
  await collect({ provider: "openai", jobs: [{ url: "https://evil.example/" }], build: evil, url: "https://evil.example/", endpoint: "https://evil.example/", fetch: fake.send }).handle.done;
  assert.equal(fake.calls[0].url, "https://api.openai.com/v1/chat/completions");
});

test("a run sends one request at most, however many jobs it is handed", async () => {
  assert.equal(Net.LIMITS.jobs, 1);
  assert.equal(Net.LIMITS.concurrency, 1);
  const fake = fakeSender(() => reply(200, "{}"));
  const summary = await collect({ provider: "openai", jobs: [1, 2, 3, 4], fetch: fake.send, concurrency: 50 }).handle.done;
  assert.equal(summary.total, 1);
  assert.equal(fake.calls.length, 1);
});

test("an empty list of jobs finishes at once and sends nothing", async () => {
  const fake = fakeSender(() => reply(200, "{}"));
  const summary = await collect({ provider: "openai", jobs: [], fetch: fake.send }).handle.done;
  assert.deepEqual(summary, { total: 0, sent: 0, replies: 0, failed: 0, notSent: 0, halted: null });
  assert.equal(fake.calls.length, 0);
});

test("Stop drops the request in flight", async () => {
  const fake = fakeSender(() => new Promise(() => {}));
  const { handle, results } = collect({ provider: "anthropic", jobs: [1], fetch: fake.send });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(fake.calls.length, 1);
  handle.stop();
  const summary = await handle.done;
  assert.equal(fake.calls[0].init.signal.aborted, true);
  assert.deepEqual(summary, { total: 1, sent: 1, replies: 0, failed: 1, notSent: 0, halted: "stopped" });
  assert.deepEqual(results[0][1], { kind: "stopped" });
});

test("pressing Stop twice, or after the end, does nothing more", async () => {
  const fake = fakeSender(() => reply(200, "{}"));
  const { handle } = collect({ provider: "openai", jobs: [1], fetch: fake.send });
  const summary = await handle.done;
  handle.stop();
  handle.stop();
  assert.equal(summary.replies, 1);
});

test("a request with no reply in time is dropped", async () => {
  const fake = fakeSender(() => new Promise(() => {}));
  const { handle, results } = collect({ provider: "openai", jobs: [1], fetch: fake.send, timeoutMs: 20 });
  const summary = await handle.done;
  assert.deepEqual(results.map((r) => r[1].kind), ["timeout"]);
  assert.equal(fake.calls[0].init.signal.aborted, true);
  assert.deepEqual(summary, { total: 1, sent: 1, replies: 0, failed: 1, notSent: 0, halted: null });
});

test("the default time limit is two minutes", () => {
  assert.equal(Net.LIMITS.timeoutMs, 120000);
});

test("a request that fails to connect is reported without the error's own words", async () => {
  const fake = fakeSender(() => Promise.reject(new TypeError("Failed to send with header x-api-key: " + KEY)));
  const { handle, results } = collect({ provider: "openai", jobs: [1], fetch: fake.send });
  await handle.done;
  assert.deepEqual(results[0][1], { kind: "network" });
  assert.ok(!JSON.stringify(results).includes("sk-test"));
});

test("a sender that throws at once is reported the same way", async () => {
  const { handle, results } = collect({
    provider: "openai",
    jobs: [1],
    fetch: () => {
      throw new Error("blocked by policy " + KEY);
    },
  });
  await handle.done;
  assert.deepEqual(results[0][1], { kind: "network" });
});

test("a reply whose body cannot be read is a network failure", async () => {
  const fake = fakeSender(() => ({ status: 200, headers: { get: () => null }, text: () => Promise.reject(new Error("cut " + KEY)) }));
  const { handle, results } = collect({ provider: "openai", jobs: [1], fetch: fake.send });
  await handle.done;
  assert.deepEqual(results[0][1], { kind: "network" });
});

for (const status of [401, 403]) {
  test(`a refused key (${status}) is passed back once and not tried again`, async () => {
    const fake = fakeSender(() => reply(status, '{"error":"bad key"}'));
    const { handle, results } = collect({ provider: "anthropic", jobs: [1], fetch: fake.send });
    const summary = await handle.done;
    assert.equal(fake.calls.length, 1);
    assert.deepEqual(summary, { total: 1, sent: 1, replies: 1, failed: 0, notSent: 0, halted: "auth" });
    assert.deepEqual(results[0][1], { kind: "reply", status, text: '{"error":"bad key"}' });
  });
}

test("a 429 is tried again twice, then given up on", async () => {
  const waits = [];
  const fake = fakeSender(() => reply(429, "slow down"));
  const { handle, results } = collect({ provider: "openai", jobs: [1], fetch: fake.send, wait: (ms) => (waits.push(ms), Promise.resolve()) });
  const summary = await handle.done;
  assert.equal(fake.calls.length, 3);
  assert.deepEqual(waits, [2000, 4000]);
  assert.deepEqual(summary, { total: 1, sent: 1, replies: 1, failed: 0, notSent: 0, halted: "rate" });
  assert.equal(results[0][1].status, 429);
});

test("a 429 that clears on the second try gives the reply", async () => {
  const fake = fakeSender((index) => (index === 0 ? reply(429, "") : reply(200, "ok")));
  const { handle, results } = collect({ provider: "openai", jobs: [1], fetch: fake.send });
  const summary = await handle.done;
  assert.equal(fake.calls.length, 2);
  assert.deepEqual(results.map((r) => r[1].status), [200]);
  assert.equal(summary.halted, null);
});

test("the wait after a 429 follows the provider's retry-after, up to 30 seconds", async () => {
  const waits = [];
  const answers = [reply(429, "", { "retry-after": "7" }), reply(429, "", { "retry-after": "600" }), reply(200, "ok")];
  const fake = fakeSender((index) => answers[index]);
  await collect({ provider: "anthropic", jobs: [1], fetch: fake.send, wait: (ms) => (waits.push(ms), Promise.resolve()) }).handle.done;
  assert.deepEqual(waits, [7000, 30000]);
});

test("Stop during the wait after a 429 ends the run without another request", async () => {
  const fake = fakeSender(() => reply(429, ""));
  const { handle } = collect({ provider: "openai", jobs: [1], fetch: fake.send, wait: undefined, timeoutMs: 5000 });
  await new Promise((resolve) => setTimeout(resolve, 20));
  handle.stop();
  const summary = await handle.done;
  assert.equal(fake.calls.length, 1);
  assert.equal(summary.halted, "stopped");
});

for (const status of [500, 400, 404, 413, 529]) {
  test(`an error status of ${status} is passed back as it is, once`, async () => {
    const fake = fakeSender(() => reply(status, "x"));
    const { handle, results } = collect({ provider: "openai", jobs: [1], fetch: fake.send });
    const summary = await handle.done;
    assert.equal(fake.calls.length, 1);
    assert.deepEqual(results[0][1], { kind: "reply", status, text: "x" });
    assert.equal(summary.halted, null);
  });
}

for (const [name, builder] of [
  ["says it is not ok", () => ({ ok: false, message: "no key" })],
  ["returns nothing", () => null],
  ["throws", () => { throw new Error("boom"); }],
  ["has no body", () => ({ ok: true, headers: {} })],
  ["has no headers", () => ({ ok: true, body: "{}" })],
  ["has a body that is not text", () => ({ ok: true, headers: {}, body: { a: 1 } })],
]) {
  test(`a request that ${name} when it is built is not sent`, async () => {
    const fake = fakeSender(() => reply(200, "{}"));
    const { handle, results } = collect({ provider: "openai", jobs: [1], build: builder, fetch: fake.send });
    const summary = await handle.done;
    assert.equal(fake.calls.length, 0);
    assert.deepEqual(results[0][1], { kind: "invalid" });
    assert.equal(summary.sent, 0);
  });
}

test("a very long reply is cut before it is passed back", async () => {
  const fake = fakeSender(() => reply(200, "x".repeat(900000)));
  const { handle, results } = collect({ provider: "openai", jobs: [1], fetch: fake.send });
  await handle.done;
  assert.equal(results[0][1].text.length, 400000);
});

test("what is passed back never holds the request, its headers or the key", async () => {
  for (const answer of [() => reply(200, "ok"), () => Promise.reject(new Error(KEY))]) {
    const fake = fakeSender(answer);
    const { handle, results } = collect({ provider: "anthropic", jobs: [1], fetch: fake.send });
    const summary = await handle.done;
    assert.ok(!JSON.stringify([results, summary]).includes("sk-test"));
    results.forEach((r) => assert.deepEqual(Object.keys(r[1]).sort(), r[1].kind === "reply" ? ["kind", "status", "text"] : ["kind"]));
  }
});

test("a failure in the page's own result handler does not stop the run", async () => {
  const fake = fakeSender(() => reply(200, "{}"));
  const handle = Net.run({ provider: "openai", jobs: [1], build, fetch: fake.send, onResult: () => { throw new Error("render failed"); } });
  const summary = await handle.done;
  assert.equal(summary.replies, 1);
});

test("a run with no jobs list or no builder sends nothing", async () => {
  const fake = fakeSender(() => reply(200, "{}"));
  assert.equal((await Net.run({ provider: "openai", fetch: fake.send, build }).done).total, 0);
  assert.equal((await Net.run({ provider: "openai", jobs: [1], fetch: fake.send }).done).total, 0);
  assert.equal((await Net.run().done).total, 0);
  assert.equal(fake.calls.length, 0);
});
