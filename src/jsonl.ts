export function splitLines(text: string): string[] {
  const lines: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.length === 0 || line.startsWith("#")) {
      continue;
    }
    lines.push(line);
  }
  return lines;
}

export function encodeRecord(record: Record<string, unknown>): string {
  return `${JSON.stringify(record)}\n`;
}

export function encodeAll(records: Iterable<Record<string, unknown>>): string {
  let buffer = "";
  for (const record of records) {
    buffer += encodeRecord(record);
  }
  return buffer;
}

export function decodeRecord(line: string): Record<string, unknown> {
  const value: unknown = JSON.parse(line);
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("expected a json object per line");
  }
  return value as Record<string, unknown>;
}
