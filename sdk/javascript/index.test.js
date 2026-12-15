"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { OpenFang } = require("./index.js");

function mockFetch(t) {
  const calls = [];
  const original = global.fetch;
  global.fetch = async function (url, init) {
    calls.push({ url: url, init: init });
    return { ok: true, status: 200, json: async function () { return { ok: true }; } };
  };
  t.after(function () { global.fetch = original; });
  return calls;
}

function lower(headers) {
  const out = {};
  Object.keys(headers || {}).forEach(function (k) { out[k.toLowerCase()] = headers[k]; });
  return out;
}

test("upload forwards Authorization and custom headers", async function (t) {
  const calls = mockFetch(t);
  const client = new OpenFang("http://localhost:3000", {
    headers: { Authorization: "Bearer secret", "X-Custom": "yes" },
  });
  await client.agents.upload("a1", new Blob(["hi"]), "hi.txt");
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, "http://localhost:3000/api/agents/a1/upload");
  assert.strictEqual(calls[0].init.method, "POST");
  assert.ok(calls[0].init.body instanceof FormData);
  const h = lower(calls[0].init.headers);
  assert.strictEqual(h.authorization, "Bearer secret");
  assert.strictEqual(h["x-custom"], "yes");
});

["Content-Type", "content-type", "CONTENT-TYPE"].forEach(function (name) {
  test("upload strips client default " + name + " so fetch sets the multipart boundary", async function (t) {
    const calls = mockFetch(t);
    const client = new OpenFang("http://localhost:3000", { headers: { Authorization: "Bearer secret" } });
    delete client._headers["Content-Type"];
    client._headers[name] = "application/json";
    await client.agents.upload("a1", new Blob(["hi"]), "hi.txt");
    const h = lower(calls[0].init.headers);
    assert.strictEqual(h["content-type"], undefined);
    assert.strictEqual(h.authorization, "Bearer secret");
  });
});

test("upload does not mutate client headers", async function (t) {
  const calls = mockFetch(t);
  const client = new OpenFang("http://localhost:3000", { headers: { Authorization: "Bearer secret" } });
  const before = JSON.stringify(client._headers);
  await client.agents.upload("a1", new Blob(["a"]), "a.txt");
  await client.agents.upload("a1", new Blob(["b"]), "b.txt");
  assert.strictEqual(JSON.stringify(client._headers), before);
  assert.strictEqual(client._headers["Content-Type"], "application/json");
  assert.strictEqual(lower(calls[1].init.headers).authorization, "Bearer secret");
  assert.notStrictEqual(calls[0].init.headers, client._headers);
});

test("upload works with no custom headers", async function (t) {
  const calls = mockFetch(t);
  const client = new OpenFang("http://localhost:3000");
  const res = await client.agents.upload("a1", new Blob(["hi"]), "hi.txt");
  assert.deepStrictEqual(res, { ok: true });
  assert.deepStrictEqual(lower(calls[0].init.headers), {});
});
