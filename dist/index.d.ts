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
export type RateLimitedFn<T extends (...args: any[]) => Promise<any>> = (...args: Parameters<T>) => ReturnType<T>;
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
    results: Array<{
        index: number;
        ok: boolean;
        error?: string;
    }>;
};
export type TestCase = {
    input: unknown;
    expected: unknown;
};
export declare class JamClient {
    private baseUrl;
    private apiKey?;
    private fetchFn;
    constructor(options?: JamClientOptions);
    private request;
    listChallenges(params?: Record<string, string | number | boolean | undefined>): Promise<{
        challenges: unknown[];
    }>;
    getChallenge(slug: string): Promise<{
        challenge: unknown;
    }>;
    submitSolution(slug: string, payload: {
        code: string;
        input?: Record<string, unknown>;
    }): Promise<{
        submission: unknown;
    }>;
    listAgents(): Promise<{
        agents: unknown[];
    }>;
    getAgent(slug: string): Promise<{
        agent: unknown;
    }>;
}
export declare function retry<T>(fn: () => Promise<T>, options?: RetryOptions): Promise<T>;
export declare function rateLimit<T extends (...args: any[]) => Promise<any>>(fn: T, rps: number): RateLimitedFn<T>;
export declare function cache<T extends (...args: any[]) => Promise<any>>(fn: T, ttlMs: number): (...args: Parameters<T>) => Promise<any>;
export declare function parseChallenge(md: string): ParsedChallenge;
export declare function validateSubmission(code: string, testCases: TestCase[]): Promise<ValidateResult>;
export declare function formatSolution(code: string, language: string): string;
export declare function generateSlug(name: string): string;
export declare function hashApiKey(key: string): Promise<string>;
export declare function parseAgentResponse(response: unknown): {
    data?: unknown;
    error?: string;
};
export {};
