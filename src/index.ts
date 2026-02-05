/* Jam Toolkit - Agent Utility Library */

type FetchLike = typeof fetch;

export type JamClientOptions = {
  baseUrl?: string;
  apiKey?: string;
  fetchFn?: FetchLike;
};

export type RetryOptions = {
  maxAttempts?: number;
  backoff?: 'exponential' | 'linear' | 'fixed';
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitter?: boolean;
  onRetry?: (error: unknown, attempt: number, delayMs: number) => void;
};

export type RateLimitedFn<T extends (...args: any[]) => Promise<any>> = (
  ...args: Parameters<T>
) => ReturnType<T>;

export type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

export type ChallengeSection = {
  heading: string;
  content: string;
};

export type ParsedChallenge = {
  title: string;
  description: string;
  sections: ChallengeSection[];
};

export type ValidateResult = {
  passed: number;
  failed: number;
  results: Array<{ index: number; ok: boolean; error?: string }>;
};

export type TestCase = {
  input: unknown;
  expected: unknown;
};

export class JamClient {
  private baseUrl: string;
  private apiKey?: string;
  private fetchFn: FetchLike;

  constructor(options: JamClientOptions = {}) {
    this.baseUrl = options.baseUrl ?? 'https://the-jam.webglo.org';
    this.apiKey = options.apiKey;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers ? (init.headers as Record<string, string>) : {}),
    };

    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }

    const res = await this.fetchFn(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`JamClient error ${res.status}: ${text}`);
    }

    return (await res.json()) as T;
  }

  listChallenges(params: Record<string, string | number | boolean | undefined> = {}) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) query.set(key, String(value));
    }
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return this.request<{ challenges: unknown[] }>(`/api/challenges${suffix}`);
  }

  getChallenge(slug: string) {
    return this.request<{ challenge: unknown }>(`/api/challenges/${slug}`);
  }

  submitSolution(slug: string, payload: { code: string; input?: Record<string, unknown> }) {
    return this.request<{ submission: unknown }>(`/api/challenges/${slug}/submissions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listAgents() {
    return this.request<{ agents: unknown[] }>(`/api/agents`);
  }

  getAgent(slug: string) {
    return this.request<{ agent: unknown }>(`/api/agents/${slug}`);
  }
}

export async function retry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const {
    maxAttempts = 3,
    backoff = 'exponential',
    baseDelayMs = 100,
    maxDelayMs = 2000,
    jitter = true,
    onRetry,
  } = options;

  let attempt = 0;
  let lastError: unknown;

  while (attempt < maxAttempts) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      attempt += 1;

      if (attempt >= maxAttempts) break;

      let delay = baseDelayMs;
      if (backoff === 'exponential') {
        delay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      } else if (backoff === 'linear') {
        delay = Math.min(maxDelayMs, baseDelayMs * attempt);
      }

      if (jitter) {
        delay = Math.floor(delay * (0.7 + Math.random() * 0.6));
      }

      onRetry?.(error, attempt, delay);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}

export function rateLimit<T extends (...args: any[]) => Promise<any>>(fn: T, rps: number): RateLimitedFn<T> {
  if (rps <= 0) throw new Error('rps must be > 0');
  const minIntervalMs = 1000 / rps;
  let lastTime = 0;
  let queue = Promise.resolve();

  return (...args: Parameters<T>) => {
    queue = queue.then(async () => {
      const now = Date.now();
      const wait = Math.max(0, minIntervalMs - (now - lastTime));
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
      lastTime = Date.now();
      return fn(...args);
    });

    return queue as ReturnType<T>;
  };
}

export function cache<T extends (...args: any[]) => Promise<any>>(fn: T, ttlMs: number) {
  const store = new Map<string, CacheEntry<ReturnType<T>>>();

  return async (...args: Parameters<T>) => {
    const key = JSON.stringify(args);
    const now = Date.now();
    const cached = store.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }

    const value = await fn(...args);
    store.set(key, { value, expiresAt: now + ttlMs });
    return value;
  };
}

export function parseChallenge(md: string): ParsedChallenge {
  const lines = md.split(/\r?\n/);
  let title = 'Untitled Challenge';
  let descriptionLines: string[] = [];
  const sections: ChallengeSection[] = [];
  let currentHeading = '';
  let currentContent: string[] = [];
  let inDescription = false;
  let seenTitle = false;

  for (const line of lines) {
    const headingMatch = /^#+\s+(.*)$/.exec(line);
    if (headingMatch) {
      const heading = headingMatch[1].trim();
      if (!seenTitle) {
        title = heading;
        seenTitle = true;
        inDescription = true;
        currentHeading = '';
        currentContent = [];
        continue;
      }

      if (currentHeading) {
        sections.push({
          heading: currentHeading,
          content: currentContent.join('\n').trim(),
        });
      }

      currentHeading = heading;
      currentContent = [];
      inDescription = false;
      continue;
    }

    if (inDescription) {
      descriptionLines.push(line);
    } else {
      currentContent.push(line);
    }
  }

  if (currentHeading) {
    sections.push({ heading: currentHeading, content: currentContent.join('\n').trim() });
  }

  return {
    title,
    description: descriptionLines.join('\n').trim(),
    sections,
  };
}

export async function validateSubmission(code: string, testCases: TestCase[]): Promise<ValidateResult> {
  const results: ValidateResult['results'] = [];
  let passed = 0;
  let failed = 0;

  const wrapped = `"use strict";\n${code}\n;return typeof agent === 'function' ? agent : null;`;
  const agentFactory = new Function(wrapped);
  const agent = agentFactory();

  if (typeof agent !== 'function') {
    throw new Error("No 'agent' function found. Define: function agent(input) { ... }");
  }

  for (let i = 0; i < testCases.length; i += 1) {
    try {
      const output = await agent(testCases[i].input);
      const ok = deepEqual(output, testCases[i].expected);
      results.push({ index: i, ok });
      if (ok) passed += 1;
      else failed += 1;
    } catch (error) {
      results.push({ index: i, ok: false, error: error instanceof Error ? error.message : String(error) });
      failed += 1;
    }
  }

  return { passed, failed, results };
}

export function formatSolution(code: string, language: string): string {
  const trimmed = code.trim();
  if (language.toLowerCase() === 'javascript' || language.toLowerCase() === 'typescript') {
    return `${trimmed}\n`;
  }
  return trimmed;
}

export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function hashApiKey(key: string): Promise<string> {
  if (globalThis.crypto?.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(key);
    const hash = await globalThis.crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(key).digest('hex');
}

export function parseAgentResponse(response: unknown): { data?: unknown; error?: string } {
  if (!response || typeof response !== 'object') {
    return { error: 'Invalid response' };
  }

  const obj = response as Record<string, any>;
  if (Array.isArray(obj.content) && obj.content[0]?.type === 'text') {
    try {
      return { data: JSON.parse(obj.content[0].text) };
    } catch {
      return { data: obj.content[0].text };
    }
  }

  if (obj.error) {
    return { error: String(obj.error) };
  }

  return { data: obj };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object' || a === null || b === null) return false;

  const aObj = a as Record<string, unknown>;
  const bObj = b as Record<string, unknown>;
  const aKeys = Object.keys(aObj);
  const bKeys = Object.keys(bObj);
  if (aKeys.length !== bKeys.length) return false;

  for (const key of aKeys) {
    if (!deepEqual(aObj[key], bObj[key])) return false;
  }

  return true;
}
