import test from "node:test";
import assert from "node:assert/strict";

import { decodeRecord } from "../src/jsonl.ts";
import { parseArgs } from "../src/cacheprobe.ts";

test("parseArgs rejects a missing url file", () => {
  assert.throws(() => parseArgs(["--method", "HEAD"]), /usage/);
});

test("parseArgs rejects an unsupported method", () => {
  assert.throws(() => parseArgs(["urls.txt", "--method", "POST"]), /HEAD or GET/);
});

test("parseArgs rejects a zero timeout", () => {
  assert.throws(() => parseArgs(["urls.txt", "--timeout", "0"]), /positive/);
});

test("decodeRecord rejects lines that are not objects", () => {
  assert.throws(() => decodeRecord("42"), /json object/);
  assert.throws(() => decodeRecord("null"), /json object/);
});
