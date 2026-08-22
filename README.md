# cacheprobe-cli

A small command line probe for HTTP cache headers. It reads a list of URLs, sends a HEAD request to each one, and prints one JSON object per URL with max-age, s-maxage, ETag, and Last-Modified so you can see what a CDN or origin is actually sending.

```sh
node --experimental-strip-types src/cacheprobe.ts urls.txt --method HEAD
```

Each line of `urls.txt` is a full URL; blank lines and lines starting with `#` are skipped. Output is JSONL, so redirecting to a file keeps one record per probe.

Tests: `node --experimental-strip-types --test tests/*.test.ts`

Source: https://github.com/pbajanov/cacheprobe-cli
