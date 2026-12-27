import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import { lookupNearbyStores, NearbyError } from '../shared/nearby';
import { isKrogerConfigured, KrogerApiError, searchKrogerLive } from './kroger';
import { createShare, getShare, ShareError } from './share';
import { aiChefName, generateChefNote, isAiConfigured } from './ai';
import { STORE_IDS, STORES } from '../shared/stores';
import { isDealActive, searchIngredients } from '../shared/catalog';
import { buildSnapshotPriceBook } from '../shared/priceEngine';
import { DEALS_ATTRIBUTION, getDealsForStores, getPriceBookData, getPriceStatus } from '../shared/priceService';
import { validateIngredientGroups } from '../shared/catalog';
import { validateRecipes } from '../shared/recipes';
import type { SourcesStatus } from '../shared/types';

// Load a local .env file when present (Node 20.12+). Real secrets belong in
// the host's environment or project secrets, never in committed files.
try {
  if (typeof process.loadEnvFile === 'function') process.loadEnvFile('.env');
} catch {
  // No .env file; environment variables may still be set by the host.
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '300kb' }));
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function queryString(value: unknown): string {
  return typeof value === 'string' ? value : Array.isArray(value) && typeof value[0] === 'string' ? value[0] : '';
}

// Small in-memory limiter for routes that cost upstream calls, AI credits, or disk writes.
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(name: string, max: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = `${name}:${req.ip ?? req.socket.remoteAddress ?? 'unknown'}`;
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (rateBuckets.size > 5000) {
        rateBuckets.forEach((value, bucketKey) => {
          if (value.resetAt <= now) rateBuckets.delete(bucketKey);
        });
      }
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      res.status(429).json({ error: 'Too many requests. Wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

function parseStoreIds(raw: string): string[] {
  const requested = raw
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const valid = requested.filter((id) => STORE_IDS.includes(id));
  return Array.from(new Set(valid));
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, stores: STORES.length, time: new Date().toISOString() });
});

app.get('/api/status', rateLimit('status', 60, 60_000), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const price = await getPriceStatus({ krogerConfigured: isKrogerConfigured() });
    const status: SourcesStatus = {
      ...price,
      krogerConfigured: isKrogerConfigured(),
      aiConfigured: isAiConfigured(),
      aiChefName: aiChefName(),
      lastCheckedAt: new Date().toISOString(),
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json(status);
  } catch (error) {
    next(error);
  }
});

app.get('/api/stores/nearby', rateLimit('nearby', 90, 10 * 60_000), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const zip = queryString(req.query.zip);
    const nearby = await lookupNearbyStores(zip);
    res.json(nearby);
  } catch (error) {
    next(error);
  }
});

app.get('/api/prices', rateLimit('prices', 90, 10 * 60_000), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const zip = queryString(req.query.zip);
    const parsed = parseStoreIds(queryString(req.query.stores));
    if (!parsed.length) {
      res.status(400).json({ error: 'Pick at least one store.' });
      return;
    }
    const book = await getPriceBookData(parsed, zip, { krogerConfigured: isKrogerConfigured() });
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
    res.json(book);
  } catch (error) {
    next(error);
  }
});

app.get('/api/deals', rateLimit('deals', 60, 10 * 60_000), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const zip = queryString(req.query.zip);
    const parsed = parseStoreIds(queryString(req.query.stores));
    const storeIds = parsed.length ? parsed : STORE_IDS;
    const now = new Date();
    const [{ deals, local }, book] = await Promise.all([
      getDealsForStores(storeIds, zip),
      getPriceBookData(storeIds, zip, { krogerConfigured: isKrogerConfigured() }),
    ]);
    const active = deals.filter((deal) => isDealActive(deal, now));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      mode: 'observed',
      storeIds,
      zip: /^\d{5}$/.test(zip) ? zip : null,
      deals: active,
      trends: book.trends,
      local,
      lastCheckedAt: now.toISOString(),
      attribution: DEALS_ATTRIBUTION,
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/catalog/search', (req: Request, res: Response) => {
  const query = queryString(req.query.q);
  const parsed = parseStoreIds(queryString(req.query.stores));
  const storeIds = parsed.length ? parsed : STORE_IDS;
  const now = new Date();
  const book = buildSnapshotPriceBook(storeIds, now);
  const matches = searchIngredients(query).slice(0, 24);
  const results = matches.map((ingredient) => {
    const offers = storeIds
      .map((storeId) => {
        const offer = book.offers[storeId]?.[ingredient.id];
        if (!offer) return null;
        const pack = offer.packs[0];
        return {
          storeId,
          packLabel: pack.label,
          regularPrice: pack.regularPrice,
          salePrice: pack.salePrice,
          savings: 0,
          savingsPct: 0,
          deal: null,
          evidence: offer.evidence,
        };
      })
      .filter((offer): offer is NonNullable<typeof offer> => Boolean(offer))
      .sort((a, b) => a.salePrice - b.salePrice);
    return {
      ingredient: {
        id: ingredient.id,
        name: ingredient.name,
        section: ingredient.section,
        unit: ingredient.unit,
      },
      best: offers[0] ?? null,
      offers,
    };
  });
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    mode: 'real',
    query,
    results,
    attribution:
      'Public price observations (BLS averages, Whole Foods/Wegmans medians) with labelled estimates. Local shelf prices can differ.',
  });
});

app.get('/api/live/kroger/search', rateLimit('kroger', 30, 60_000), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = queryString(req.query.q);
    const zip = queryString(req.query.zip) || '78701';
    const result = await searchKrogerLive(q, zip);
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/ai/note', rateLimit('ai', 12, 60_000), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isAiConfigured()) {
      res.json({ note: null, configured: false, chefName: aiChefName() });
      return;
    }
    const summary = typeof req.body?.summary === 'string' ? req.body.summary : '';
    if (!summary.trim()) {
      res.status(400).json({ error: 'A plan summary is required.' });
      return;
    }
    const result = await generateChefNote(summary);
    res.json({
      note: result.note,
      configured: true,
      chefName: aiChefName(),
      message: result.error,
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/share', rateLimit('share', 30, 10 * 60_000), (req: Request, res: Response, next: NextFunction) => {
  try {
    const record = createShare(req.body);
    res.status(201).json({
      id: record.id,
      url: `/share/${record.id}`,
      createdAt: record.createdAt,
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/share/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = queryString(req.params.id);
    const record = getShare(id);
    if (!record) {
      res.status(404).json({ error: 'That shared list was not found or has expired.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(record);
  } catch (error) {
    next(error);
  }
});

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Production: serve the built single-page app and support /share/:id links.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET') {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof NearbyError || error instanceof KrogerApiError || error instanceof ShareError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  // Body-parser and other middleware errors carry a 4xx status (bad JSON, body too large, etc.).
  const middlewareError = error as { status?: unknown; type?: unknown } | null;
  const middlewareStatus = middlewareError && typeof middlewareError.status === 'number' ? middlewareError.status : null;
  if (middlewareStatus !== null && middlewareStatus >= 400 && middlewareStatus < 500) {
    const detail =
      middlewareStatus === 413 || middlewareError?.type === 'entity.too.large'
        ? 'Request body is too large.'
        : middlewareStatus === 400
          ? 'Request body is not valid JSON.'
          : 'Bad request.';
    res.status(middlewareStatus).json({ error: detail });
    return;
  }
  const message = error instanceof Error ? error.message : 'Unexpected server error.';
  console.error('[server] Unhandled error:', message);
  res.status(500).json({ error: 'Unexpected server error.' });
});

const integrityProblems = [...validateIngredientGroups(), ...validateRecipes()];
if (integrityProblems.length) {
  console.warn('[catalog] Integrity problems:', integrityProblems.slice(0, 10));
}

const port = Number(process.env.PORT) || (process.env.NODE_ENV === 'production' ? 3000 : 3001);
app.listen(port, '0.0.0.0', () => {
  console.log(
    `[tallyfork] API on http://localhost:${port} · stores=${STORES.length} · krogerLive=${isKrogerConfigured()} · ai=${isAiConfigured()}`,
  );
});
