import { HttpClient, resolveFetch, type CreditsSource } from "./http.js";
import { CardsResource } from "./resources/cards.js";
import { SealedResource } from "./resources/sealed.js";
import { SetsResource } from "./resources/sets.js";
import type { Health, Quota, QuotaBody } from "./types.js";

// Request paths carry their own /v1 prefix, and /health has none, so this is the origin only.
const BASE_URL = "https://api.pkmnprices.com";
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_TIMEOUT_MS = 30_000;

export interface PkmnPricesOptions {
  apiKey?: string;
  // Retries on 429 rate limits and transient 5xx/network errors. Default 2.
  maxRetries?: number;
  // Per-request timeout in ms. Default 30000.
  timeoutMs?: number;
  // "allowance" keeps every request off prepaid credits: one the daily
  // allowance cannot cover throws CreditLimitError and costs nothing.
  // Default: the API's own, allowance first, then balance.
  creditsSource?: CreditsSource;
}

export class PkmnPrices {
  readonly sets: SetsResource;
  readonly cards: CardsResource;
  readonly sealed: SealedResource;

  private readonly http: HttpClient;

  constructor(options: PkmnPricesOptions = {}) {
    this.http = new HttpClient({
      baseUrl: BASE_URL,
      apiKey: options.apiKey,
      creditsSource: options.creditsSource,
      fetch: resolveFetch(),
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });

    this.sets = new SetsResource(this.http);
    this.cards = new CardsResource(this.http);
    this.sealed = new SealedResource(this.http);
  }

  // No auth required.
  health(): Promise<Health> {
    return this.http.request({ path: "/health" });
  }

  // What is left of the account's credits, plus the rate-limit headers.
  // Costs no credits and still answers once the allowance is spent. Counts
  // toward the per-minute rate limit.
  async quota(options: { signal?: AbortSignal } = {}): Promise<Quota> {
    const { body, rateLimit } = await this.http.requestWithRateLimit<QuotaBody>({
      path: "/v1/quota",
      auth: "apiKey",
      signal: options.signal,
    });
    return { ...body, rateLimit };
  }
}
