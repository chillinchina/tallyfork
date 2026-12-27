import type {
  Deal,
  KrogerLiveResult,
  NearbyResponse,
  PriceBookData,
  PriceTrend,
  SharePayload,
  ShareRecord,
  SourcesStatus,
} from '../../shared/types';
import {
  decodeSharePayload,
  staticAiNote,
  staticCreateShare,
  staticGetDeals,
  staticGetNearby,
  staticGetPriceBook,
  staticGetStatus,
} from './staticApi';

/** True in the static build (GitHub Pages): no API server, so calls run in the browser. */
const STATIC_HOST = import.meta.env.VITE_STATIC === '1';

export interface DealsResponse {
  mode: 'observed';
  storeIds: string[];
  zip: string | null;
  deals: Deal[];
  trends: PriceTrend[];
  local: { deals: Deal[]; ok: boolean; detail: string };
  lastCheckedAt: string;
  attribution: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError("Can't reach the Tallyfork server. Check that it is running and try again.", 0);
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Some upstream errors are not JSON.
  }
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body && typeof (body as { error?: unknown }).error === 'string'
        ? (body as { error: string }).error
        : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  return body as T;
}

export function getStatus(signal?: AbortSignal): Promise<SourcesStatus> {
  if (STATIC_HOST) return staticGetStatus();
  return request<SourcesStatus>('/api/status', { signal });
}

export function getNearby(zip: string): Promise<NearbyResponse> {
  if (STATIC_HOST) return staticGetNearby(zip);
  return request<NearbyResponse>(`/api/stores/nearby?zip=${encodeURIComponent(zip)}`);
}

/** Real offer book for the selected stores with live local price drops near the ZIP. */
export function getPriceBook(storeIds: string[], zip: string, signal?: AbortSignal): Promise<PriceBookData> {
  if (STATIC_HOST) return staticGetPriceBook(storeIds, zip);
  const params = new URLSearchParams({ stores: storeIds.join(','), zip });
  return request<PriceBookData>(`/api/prices?${params.toString()}`, { signal });
}

export function getDeals(storeIds: string[], zip: string, signal?: AbortSignal): Promise<DealsResponse> {
  if (STATIC_HOST) return staticGetDeals(storeIds, zip);
  const params = new URLSearchParams({ stores: storeIds.join(','), zip });
  return request<DealsResponse>(`/api/deals?${params.toString()}`, { signal });
}

export function searchKrogerLive(q: string, zip: string, signal?: AbortSignal): Promise<KrogerLiveResult> {
  // The static build has no server and no Kroger keys; this view stays hidden there.
  if (STATIC_HOST) {
    return Promise.resolve({
      configured: false,
      zip,
      stores: [],
      products: [],
      fetchedAt: new Date().toISOString(),
      message: 'Kroger live prices are not connected.',
    });
  }
  return request<KrogerLiveResult>(
    `/api/live/kroger/search?q=${encodeURIComponent(q)}&zip=${encodeURIComponent(zip)}`,
    { signal },
  );
}

export interface AiNoteResponse {
  note: string | null;
  configured: boolean;
  chefName?: string;
  message?: string;
}

export function getAiNote(summary: string, signal?: AbortSignal): Promise<AiNoteResponse> {
  if (STATIC_HOST) return staticAiNote();
  return request<AiNoteResponse>('/api/ai/note', {
    method: 'POST',
    body: JSON.stringify({ summary }),
    signal,
  });
}

export interface ShareCreated {
  id: string;
  url: string;
  createdAt: string;
}

export function createShare(payload: SharePayload): Promise<ShareCreated> {
  if (STATIC_HOST) return staticCreateShare(payload);
  return request<ShareCreated>('/api/share', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** `encodedInHash` links carry the compressed list in the URL hash (#share=...), so no server is needed. */
export function getShare(id: string, encodedInHash = false): Promise<ShareRecord> {
  if (encodedInHash || STATIC_HOST) return decodeSharePayload(id);
  return request<ShareRecord>(`/api/share/${encodeURIComponent(id)}`);
}
