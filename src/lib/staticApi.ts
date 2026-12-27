// Browser-only replacements for the API server, used by the static build (GitHub Pages).
// Everything here runs from the bundled public price snapshot plus CORS-open public
// services: Open Prices for local drops, Zippopotam + OpenStreetMap for nearby stores.
import type { NearbyResponse, PriceBookData, SharePayload, ShareRecord, SourcesStatus } from '../../shared/types';
import { isDealActive } from '../../shared/catalog';
import { lookupNearbyStores } from '../../shared/nearby';
import {
  DEALS_ATTRIBUTION,
  getDealsForStores,
  getSnapshotPriceBookData,
  getSnapshotPriceStatus,
} from '../../shared/priceService';
import { buildShareLink, decodeSharePayload, validateSharePayload } from '../../shared/shareCodec';
import type { DealsResponse, ShareCreated } from './api';

export async function staticGetStatus(): Promise<SourcesStatus> {
  return {
    ...getSnapshotPriceStatus(),
    krogerConfigured: false,
    aiConfigured: false,
    aiChefName: 'Tallyfork planner',
    lastCheckedAt: new Date().toISOString(),
  };
}

export async function staticGetNearby(zip: string): Promise<NearbyResponse> {
  return lookupNearbyStores(zip);
}

export async function staticGetPriceBook(storeIds: string[], zip: string): Promise<PriceBookData> {
  return getSnapshotPriceBookData(storeIds, zip);
}

export async function staticGetDeals(storeIds: string[], zip: string): Promise<DealsResponse> {
  const now = new Date();
  // The price book call also fills the local-deals cache, so the second call is free.
  const book = await getSnapshotPriceBookData(storeIds, zip);
  const { local } = await getDealsForStores(storeIds, zip);
  return {
    mode: 'observed',
    storeIds,
    zip: /^\d{5}$/.test(zip) ? zip : null,
    deals: local.deals.filter((deal) => isDealActive(deal, now)),
    trends: book.trends,
    local,
    lastCheckedAt: now.toISOString(),
    attribution: DEALS_ATTRIBUTION,
  };
}

/** Share links without a server: the list travels in the URL hash (#share=...), compressed. */
export async function staticCreateShare(payload: SharePayload): Promise<ShareCreated> {
  const link = await buildShareLink(validateSharePayload(payload), window.location.href);
  return { id: 'link', url: link.url, createdAt: new Date().toISOString() };
}

export async function staticDecodeShare(encoded: string): Promise<ShareRecord> {
  const payload = await decodeSharePayload(encoded);
  return { id: 'link', ...payload, createdAt: payload.sharedAt };
}
