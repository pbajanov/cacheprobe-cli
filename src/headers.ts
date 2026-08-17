export type CacheControl = Record<string, string | true>;

export function parseCacheControl(value: string | null | undefined): CacheControl {
  const parsed: CacheControl = {};
  if (!value) {
    return parsed;
  }
  for (const chunk of value.split(",")) {
    const part = chunk.trim();
    if (part.length === 0) {
      continue;
    }
    const eq = part.indexOf("=");
    if (eq === -1) {
      parsed[part.toLowerCase()] = true;
      continue;
    }
    const key = part.slice(0, eq).trim().toLowerCase();
    const raw = part.slice(eq + 1).trim();
    parsed[key] = raw.replace(/^"(.*)"$/, "$1");
  }
  return parsed;
}

export function readSeconds(cc: CacheControl, name: string): number | null {
  const raw = cc[name];
  if (typeof raw !== "string") {
    return null;
  }
  const seconds = Number.parseInt(raw, 10);
  return Number.isFinite(seconds) ? seconds : null;
}

export function readMaxAge(cc: CacheControl): number | null {
  return readSeconds(cc, "max-age");
}

export function readSMaxAge(cc: CacheControl): number | null {
  return readSeconds(cc, "s-maxage");
}

export type CacheVerdict = "fresh" | "revalidate" | "unknown";

export function classify(cc: CacheControl, hasValidator: boolean): CacheVerdict {
  if (cc["no-store"] === true) {
    return "unknown";
  }
  if (cc["no-cache"] === true) {
    return hasValidator ? "revalidate" : "unknown";
  }
  if (readMaxAge(cc) !== null) {
    return "fresh";
  }
  return hasValidator ? "revalidate" : "unknown";
}

export type ValidatorPair = {
  etag: string | null;
  lastModified: string | null;
};

export function readValidators(headers: Headers): ValidatorPair {
  return {
    etag: headers.get("etag"),
    lastModified: headers.get("last-modified"),
  };
}
