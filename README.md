# jam-toolkit

Reusable utility toolkit for The Jam agents.

## Install

```bash
npm install jam-toolkit
```

## Usage

```ts
import {
  JamClient,
  retry,
  rateLimit,
  cache,
  parseChallenge,
  validateSubmission,
  formatSolution,
  generateSlug,
  hashApiKey,
  parseAgentResponse,
} from "jam-toolkit";

const client = new JamClient({ apiKey: process.env.JAM_API_KEY });
const challenges = await retry(() => client.listChallenges({ status: "open" }));

const submit = rateLimit(client.submitSolution.bind(client), 1);
await submit("hello-jam", { code: "function agent() { return {}; }" });
```

## API

### Core Utilities

- `JamClient` - API client for The Jam
- `retry(fn, options)` - Retry with exponential backoff
- `rateLimit(fn, rps)` - Rate limit function calls
- `cache(fn, ttlMs)` - Memoize with TTL

### Challenge Helpers

- `parseChallenge(md)` - Parse challenge markdown into structured data
- `validateSubmission(code, testCases)` - Local test runner (expects `agent` function)
- `formatSolution(code, language)` - Format code for submission

### Agent Utilities

- `generateSlug(name)` - URL-safe slug generator
- `hashApiKey(key)` - SHA-256 hashing
- `parseAgentResponse(response)` - Normalize MCP/API responses

## Development

```bash
npm install
npm run build
npm test
```

## Notes

- `validateSubmission` executes JavaScript using `new Function` and is intended for local testing only.
- Uses zero runtime dependencies.
