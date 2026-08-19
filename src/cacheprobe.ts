import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  classify,
  parseCacheControl,
  readMaxAge,
  readSMaxAge,
  readValidators,
} from "./headers.ts";
import { encodeAll, splitLines } from "./jsonl.ts";

export type Options = {
  file: string;
  method: string;
  timeoutMs: number;
  concurrency: number;
};

export type ProbeRecord = {
  url: string;
  ok: boolean;
  status: number;
  cacheControl: string | null;
  maxAge: number | null;
  sMaxAge: number | null;
  etag: string | null;
  lastModified: string | null;
  verdict: string;
  error: string | null;
};

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export const USAGE = [
  "usage: cacheprobe <urls.txt> [--method HEAD|GET] [--timeout 5000] [--concurrency 4]",
  "",
  "Reads one URL per line and writes one JSON object per probe to stdout.",
].join("\n");

export function parseArgs(argv: string[]): Options {
  const options: Options = {
    file: "",
    method: "HEAD",
    timeoutMs: 5000,
    concurrency: 4,
  };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--method") {
      options.method = (argv[index + 1] ?? "").toUpperCase();
      index += 1;
    } else if (arg === "--timeout") {
      options.timeoutMs = Number.parseInt(argv[index + 1] ?? "", 10);
      index += 1;
    } else if (arg === "--concurrency") {
      options.concurrency = Number.parseInt(argv[index + 1] ?? "", 10);
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      throw new Error(USAGE);
    } else if (arg.startsWith("-")) {
      throw new Error(`unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional.length !== 1) {
    throw new Error(USAGE);
  }
  options.file = positional[0];
  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new Error("timeout must be a positive number of milliseconds");
  }
  if (!Number.isFinite(options.concurrency) || options.concurrency <= 0) {
    throw new Error("concurrency must be a positive integer");
  }
  if (options.method !== "HEAD" && options.method !== "GET") {
    throw new Error("method must be HEAD or GET");
  }
  return options;
}

export async function probe(
  url: string,
  options: Options,
  fetchImpl: FetchLike = fetch,
): Promise<ProbeRecord> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: options.method,
      redirect: "follow",
      signal: controller.signal,
    });
    const cacheControl = response.headers.get("cache-control");
    const parsed = parseCacheControl(cacheControl);
    const pair = readValidators(response.headers);
    const hasValidator = pair.etag !== null || pair.lastModified !== null;
    return {
      url,
      ok: response.ok,
      status: response.status,
      cacheControl,
      maxAge: readMaxAge(parsed),
      sMaxAge: readSMaxAge(parsed),
      etag: pair.etag,
      lastModified: pair.lastModified,
      verdict: classify(parsed, hasValidator),
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      url,
      ok: false,
      status: 0,
      cacheControl: null,
      maxAge: null,
      sMaxAge: null,
      etag: null,
      lastModified: null,
      verdict: "unknown",
      error: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runProbes(
  urls: string[],
  options: Options,
  fetchImpl: FetchLike = fetch,
): Promise<ProbeRecord[]> {
  const results: ProbeRecord[] = new Array(urls.length);
  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < urls.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await probe(urls[index], options, fetchImpl);
    }
  }
  const workers: Promise<void>[] = [];
  const size = Math.min(options.concurrency, urls.length);
  for (let index = 0; index < size; index += 1) {
    workers.push(worker());
  }
  await Promise.all(workers);
  return results;
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    return 2;
  }
  const urls = splitLines(readFileSync(options.file, "utf8"));
  if (urls.length === 0) {
    process.stderr.write("no urls found\n");
    return 1;
  }
  const records = await runProbes(urls, options);
  process.stdout.write(encodeAll(records));
  const failures = records.filter((record) => !record.ok).length;
  return failures > 0 ? 1 : 0;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main().then((code) => {
    process.exitCode = code;
  });
}
