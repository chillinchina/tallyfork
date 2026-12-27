import test from 'node:test';
import assert from 'node:assert/strict';
import type { SharePayload } from '../shared/types';
import {
  SharePayloadError,
  buildShareLink,
  decodeSharePayload,
  encodeSharePayload,
  validateSharePayload,
} from '../shared/shareCodec';
import { getDealsForStores, getSnapshotPriceBookData, getSnapshotPriceStatus } from '../shared/priceService';
import { INGREDIENTS } from '../shared/catalog';

function samplePayload(): SharePayload {
  return {
    title: 'Tallyfork grocery list',
    subtitle: '2 people · 7 days · 3 meals a day · ZIP 78701',
    total: 123.45,
    saved: 4.2,
    budgetText: 'Under the $175.00 weekly budget by $51.55.',
    dataMode: 'mixed',
    checkedCount: 1,
    itemCount: 4,
    stores: [
      {
        storeId: 'heb',
        name: 'H-E-B',
        monogram: 'HEB',
        color: '#c8102e',
        total: 123.45,
        sections: [
          {
            name: 'Produce',
            items: [
              { name: 'Bananas', packageText: '1 bunch', needText: 'Need 6', total: 2.1, regularTotal: 2.1, checked: true },
              { name: 'Apples', packageText: '3 lb bag', needText: 'Need 2', total: 4.5, regularTotal: 4.5, checked: false },
              {
                name: 'Spinach',
                packageText: '5 oz',
                needText: 'Need 5 oz',
                total: 3.2,
                regularTotal: 3.2,
                dealText: 'Price drop',
                checked: false,
              },
            ],
          },
          {
            name: 'Dairy',
            items: [{ name: 'Milk', packageText: '1 gal', needText: 'Need 8 cups', total: 113.65, regularTotal: 113.65, checked: false }],
          },
        ],
      },
    ],
    safetyNote: 'Always check labels.',
    sharedAt: '2026-12-27T05:00:00.000Z',
  };
}

test('share codec: compressed roundtrip keeps every field and shrinks the list', async () => {
  const safe = validateSharePayload(samplePayload());
  const encoded = await encodeSharePayload(safe);
  assert.match(encoded, /^[zj][A-Za-z0-9_-]+$/);
  assert.ok(encoded.startsWith('z'), 'a typical list should use the compressed form');
  const decoded = await decodeSharePayload(encoded);
  assert.deepEqual(decoded.stores, safe.stores);
  assert.equal(decoded.total, 123.45);
  assert.equal(decoded.itemCount, 4);
  assert.equal(decoded.checkedCount, 1);
  assert.equal(decoded.dataMode, 'mixed');
  assert.ok(encoded.length < JSON.stringify(safe).length * 0.8, 'the link data should be smaller than the raw JSON');
});

test('share codec: plain (uncompressed) links decode too', async () => {
  const safe = validateSharePayload(samplePayload());
  const plain = 'j' + Buffer.from(JSON.stringify(safe), 'utf8').toString('base64url');
  const decoded = await decodeSharePayload(plain);
  assert.equal(decoded.title, safe.title);
  assert.deepEqual(decoded.stores, safe.stores);
});

test('share codec: damaged or tampered links are rejected', async () => {
  const safe = validateSharePayload(samplePayload());
  const encoded = await encodeSharePayload(safe);
  await assert.rejects(decodeSharePayload(encoded.slice(0, 12)), /damaged/);
  await assert.rejects(decodeSharePayload('z' + 'A'.repeat(40)), /damaged/);
  await assert.rejects(decodeSharePayload('x' + encoded.slice(1)), /damaged/);
  const emptyJson = 'j' + Buffer.from('{"title":"x","total":1,"stores":[]}', 'utf8').toString('base64url');
  await assert.rejects(decodeSharePayload(emptyJson), /damaged/);
  const notJson = 'j' + Buffer.from('not json at all', 'utf8').toString('base64url');
  await assert.rejects(decodeSharePayload(notJson), /damaged/);
});

test('share codec: buildShareLink makes a self-contained hash URL', async () => {
  const link = await buildShareLink(validateSharePayload(samplePayload()), 'https://example.test/tallyfork/#share=old');
  assert.equal(link.url, `https://example.test/tallyfork/#share=${link.encoded}`);
  assert.ok(link.url.length < 2500);
});

test('share payload validation: same rules for the server and the static site', () => {
  assert.throws(() => validateSharePayload(null), /must be an object/);
  assert.throws(() => validateSharePayload({ total: 1, stores: [] }), /list title/);
  assert.throws(() => validateSharePayload({ title: 'x', total: -1, stores: [] }), /valid total/);
  assert.throws(() => validateSharePayload({ title: 'x', total: 1, stores: [] }), /between 1 and 400 items/);

  const long = samplePayload();
  long.title = '  ' + 'A'.repeat(300) + '  ';
  long.total = Number.NaN;
  assert.throws(() => validateSharePayload(long), /valid total/, 'NaN totals are rejected');
  long.total = 12;
  long.stores[0].sections[0].items[0].name = 'B'.repeat(300);
  const safe = validateSharePayload(long);
  assert.equal(safe.title.length, 120);
  assert.equal(safe.title.startsWith('A'), true);
  assert.equal(safe.stores[0].sections[0].items[0].name.length, 120);

  let error: unknown;
  try {
    validateSharePayload(null);
  } catch (caught) {
    error = caught;
  }
  assert.ok(error instanceof SharePayloadError);
  assert.equal((error as SharePayloadError).status, 400);
});

test('static snapshot helpers: price book, status, and deals work without a server', async () => {
  const stores = ['heb', 'whole_foods'];
  const book = await getSnapshotPriceBookData(stores, '');
  assert.ok(Object.keys(book.offers.heb ?? {}).length > 40, 'H-E-B gets baseline offers from the snapshot');
  assert.ok(book.offers.whole_foods?.eggs, 'Whole Foods gets its own chain offers');
  assert.equal(book.deals.length, 0, 'no ZIP means no local deals');
  assert.ok(book.trends.length >= 10, 'BLS price trends come from the snapshot');
  const openPrices = book.sources.find((source) => source.id === 'openprices');
  assert.ok(openPrices);
  assert.equal(openPrices?.ok, false);
  assert.match(openPrices?.detail ?? '', /ZIP/);
  const kroger = book.sources.find((source) => source.id === 'kroger');
  if (kroger) assert.equal(kroger.ok, false, 'Kroger live stays off in the static snapshot book');

  const status = getSnapshotPriceStatus();
  assert.equal(status.priceCoverage.totalIngredients, INGREDIENTS.length);
  assert.equal(status.priceCoverage.realIngredients + status.priceCoverage.estimatedIngredients, INGREDIENTS.length);
  assert.ok(status.priceCoverage.realIngredients > 0);
  assert.equal(status.priceGeneratedAt, status.priceUpdatedAt);
  const ids = status.priceSources.map((source) => source.id);
  for (const id of ['bls', 'wholefoods', 'wegmans', 'openprices']) {
    assert.ok(ids.includes(id as (typeof ids)[number]), `missing source ${id}`);
  }
  assert.match(status.priceSources.find((source) => source.id === 'openprices')?.detail ?? '', /Community shelf-price/);

  const deals = await getDealsForStores(stores, '');
  assert.deepEqual(deals.deals, []);
  assert.match(deals.local.detail, /ZIP/);
});
