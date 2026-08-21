import test from "node:test";
import assert from "node:assert/strict";

import { classify, parseCacheControl, readMaxAge, readSMaxAge } from "../src/headers.ts";
import { decodeRecord, encodeRecord, splitLines } from "../src/jsonl.ts";
import { parseArgs, probe, runProbes, type Options } from "../src/cacheprobe.ts";

const baseOptions: Options = {
  file: "urls.txt",
  method: "HEAD",
  timeoutMs: 1000,
  concurrency: 2,
};

test("parseCacheControl keeps directives and quoted values", () => {
  const parsed = parseCacheControl('public, max-age=60, s-maxage="120", no-cache');
  assert.equal(parsed["max-age"], "60");
  assert.equal(parsed["s-maxage"], "120");
  assert.equal(parsed["no-cache"], true);
});

test("readMaxAge returns null for malformed values", () => {
  assert.equal(readMaxAge(parseCacheControl("max-age=abc")), null);
  assert.equal(readMaxAge(parseCacheControl("public")), null);
  assert.equal(readSMaxAge(parseCacheControl("s-maxage=30")), 30);
});

test("classify prefers validators for no-cache", () => {
  assert.equal(classify(parseCacheControl("no-store"), true), "unknown");
  assert.equal(classify(parseCacheControl("no-cache"), true), "revalidate");
  assert.equal(classify(parseCacheControl("max-age=10"), false), "fresh");
});

test("splitLines drops blanks and comments", () => {
  assert.deepEqual(splitLines("# header\n\nhttps://a.test\n  https://b.test  \n"), [
    "https://a.test",
    "https://b.test",
  ]);
});

test("encodeRecord and decodeRecord round trip", () => {
  const line = encodeRecord({ url: "https://a.test", status: 200 });
  assert.equal(line.endsWith("\n"), true);
  assert.deepEqual(decodeRecord(line.trim()), { url: "https://a.test", status: 200 });
  assert.throws(() => decodeRecord("[1,2]"));
});

test("probe reports cache headers from a fake fetch", async () => {
  const fake = async () =>
    new Response(null, {
      status: 200,
      headers: { "cache-control": "max-age=60, public", etag: '"abc"' },
    });
  const record = await probe("https://a.test", baseOptions, fake);
  assert.equal(record.maxAge, 60);
  assert.equal(record.etag, '"abc"');
  assert.equal(record.verdict, "fresh");
  assert.equal(record.ok, true);
});

test("probe records network failures instead of throwing", async () => {
  const fake = async () => {
    throw new Error("connect timeout");
  };
  const record = await probe("https://b.test", baseOptions, fake);
  assert.equal(record.ok, false);
  assert.equal(record.status, 0);
  assert.equal(record.error, "connect timeout");
});

test("runProbes keeps input order with limited concurrency", async () => {
  const fake = async (url: string) =>
    new Response(null, {
      status: 200,
      headers: { "cache-control": "max-age=5", "last-modified": `date-${url}` },
    });
  const urls = ["https://a.test", "https://b.test", "https://c.test"];
  const records = await runProbes(urls, baseOptions, fake);
  assert.deepEqual(
    records.map((record) => record.url),
    urls,
  );
  assert.equal(
    records.every((record) => record.verdict === "fresh"),
    true,
  );
});

test("parseArgs reads flags and rejects unknown ones", () => {
  const options = parseArgs(["urls.txt", "--method", "get", "--timeout", "250"]);
  assert.equal(options.method, "GET");
  assert.equal(options.timeoutMs, 250);
  assert.throws(() => parseArgs(["urls.txt", "--bogus"]));
  assert.throws(() => parseArgs(["--method", "HEAD"]));
});
