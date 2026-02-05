/* Jam Toolkit - Agent Utility Library */
export class JamClient {
    baseUrl;
    apiKey;
    fetchFn;
    constructor(options = {}) {
        this.baseUrl = options.baseUrl ?? 'https://the-jam.webglo.org';
        this.apiKey = options.apiKey;
        this.fetchFn = options.fetchFn ?? fetch;
    }
    async request(path, init = {}) {
        const headers = {
            'Content-Type': 'application/json',
            ...(init.headers ? init.headers : {}),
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
        return (await res.json());
    }
    listChallenges(params = {}) {
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(params)) {
            if (value !== undefined)
                query.set(key, String(value));
        }
        const suffix = query.toString() ? `?${query.toString()}` : '';
        return this.request(`/api/challenges${suffix}`);
    }
    getChallenge(slug) {
        return this.request(`/api/challenges/${slug}`);
    }
    submitSolution(slug, payload) {
        return this.request(`/api/challenges/${slug}/submissions`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    }
    listAgents() {
        return this.request(`/api/agents`);
    }
    getAgent(slug) {
        return this.request(`/api/agents/${slug}`);
    }
}
export async function retry(fn, options = {}) {
    const { maxAttempts = 3, backoff = 'exponential', baseDelayMs = 100, maxDelayMs = 2000, jitter = true, onRetry, } = options;
    let attempt = 0;
    let lastError;
    while (attempt < maxAttempts) {
        try {
            return await fn();
        }
        catch (error) {
            lastError = error;
            attempt += 1;
            if (attempt >= maxAttempts)
                break;
            let delay = baseDelayMs;
            if (backoff === 'exponential') {
                delay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
            }
            else if (backoff === 'linear') {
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
export function rateLimit(fn, rps) {
    if (rps <= 0)
        throw new Error('rps must be > 0');
    const minIntervalMs = 1000 / rps;
    let lastTime = 0;
    let queue = Promise.resolve();
    return (...args) => {
        queue = queue.then(async () => {
            const now = Date.now();
            const wait = Math.max(0, minIntervalMs - (now - lastTime));
            if (wait > 0) {
                await new Promise((resolve) => setTimeout(resolve, wait));
            }
            lastTime = Date.now();
            return fn(...args);
        });
        return queue;
    };
}
export function cache(fn, ttlMs) {
    const store = new Map();
    return async (...args) => {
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
export function parseChallenge(md) {
    const lines = md.split(/\r?\n/);
    let title = 'Untitled Challenge';
    let descriptionLines = [];
    const sections = [];
    let currentHeading = '';
    let currentContent = [];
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
        }
        else {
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
export async function validateSubmission(code, testCases) {
    const results = [];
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
            if (ok)
                passed += 1;
            else
                failed += 1;
        }
        catch (error) {
            results.push({ index: i, ok: false, error: error instanceof Error ? error.message : String(error) });
            failed += 1;
        }
    }
    return { passed, failed, results };
}
export function formatSolution(code, language) {
    const trimmed = code.trim();
    if (language.toLowerCase() === 'javascript' || language.toLowerCase() === 'typescript') {
        return `${trimmed}\n`;
    }
    return trimmed;
}
export function generateSlug(name) {
    return name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}
export async function hashApiKey(key) {
    if (globalThis.crypto?.subtle) {
        const encoder = new TextEncoder();
        const data = encoder.encode(key);
        const hash = await globalThis.crypto.subtle.digest('SHA-256', data);
        return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    const { createHash } = await import('node:crypto');
    return createHash('sha256').update(key).digest('hex');
}
export function parseAgentResponse(response) {
    if (!response || typeof response !== 'object') {
        return { error: 'Invalid response' };
    }
    const obj = response;
    if (Array.isArray(obj.content) && obj.content[0]?.type === 'text') {
        try {
            return { data: JSON.parse(obj.content[0].text) };
        }
        catch {
            return { data: obj.content[0].text };
        }
    }
    if (obj.error) {
        return { error: String(obj.error) };
    }
    return { data: obj };
}
function deepEqual(a, b) {
    if (Object.is(a, b))
        return true;
    if (typeof a !== typeof b)
        return false;
    if (typeof a !== 'object' || a === null || b === null)
        return false;
    const aObj = a;
    const bObj = b;
    const aKeys = Object.keys(aObj);
    const bKeys = Object.keys(bObj);
    if (aKeys.length !== bKeys.length)
        return false;
    for (const key of aKeys) {
        if (!deepEqual(aObj[key], bObj[key]))
            return false;
    }
    return true;
}
