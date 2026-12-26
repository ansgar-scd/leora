import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './types';
import {
  generateEmbedding,
  generateGarmentFlatlay,
  generateMoodVisual,
  runBuilderFill,
  runDailyLooks,
  runHairRecommendations,
  runItemEnrichFromMeta,
  runJewelryTip,
  runMakeupRecommendations,
  runOutfitHarmony,
  runPerfumeEnrich,
  runPerfumeMatch,
  runSingleFlatlayClassify,
  runStylistReasoning,
  runWardrobeAnalyze,
  transcribeAudioGroq,
} from './aiRouter';
import { fetchOpenGraphMetadata, searchOnlineShops } from './shopSearch';
import { renderVirtualTryOn, type VtonRequest } from './vton';
import { createMediaStorage } from './storage';

const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', cors());

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    app: c.env.APP_NAME || 'Leora',
    aiPrimary: 'NVIDIA NIM (nemotron-3.5-super-vl-120b)',
    aiFallback: 'Groq (gpt-oss-120b / qwen3.8-27b)',
    tryOnEngine: 'Cloudflare Workers AI (flux-2-klein-9b, Bild+Text-zu-Bild)',
    imageFallback: 'Pollinations.ai',
    wardrobeImport: 'Manual single-product flatlays',
  })
);

/**
 * 1. STT via Groq Whisper (`whisper-large-v3-turbo`)
 */
app.post('/api/ai/transcribe', async (c) => {
  try {
    const form = await c.req.formData();
    const audio = form.get('audio');
    if (!audio || typeof audio === 'string') {
      return c.json({ error: 'Kein Audio-File übermittelt' }, 400);
    }
    const result = await transcribeAudioGroq(c.env, audio as File);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 2. Tages-Looks (Tab 1: Heute) — NVIDIA Primary -> Groq Fallback
 */
app.post('/api/ai/daily-looks', async (c) => {
  try {
    const body = (await c.req.json()) as {
      occasion: string;
      weather: Record<string, unknown>;
      profile: Record<string, unknown>;
      wardrobeSample: Array<Record<string, unknown>>;
      recentWornItemIds?: string[];
    };
    const result = await runDailyLooks(c.env, body);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 3. KI-Stylist Chat & Schnell-Wizard (NVIDIA Primary -> Groq Fallback)
 * Optional kombiniert mit echter Tavily/Google CSE Online-Shop-Suche & Vision-Fotoanalyse.
 */
app.post('/api/ai/stylist', async (c) => {
  try {
    const body = (await c.req.json()) as {
      message: string;
      occasion?: string;
      cuts?: string[];
      colorMood?: string;
      lockedItemId?: string;
      attachedPhoto?: string;
      onlineSearchEnabled?: boolean;
      shops?: string[];
      budgetMax?: number;
      profile: Record<string, unknown>;
      weather: Record<string, unknown>;
      wardrobeSample: Array<Record<string, unknown>>;
    };

    let onlineResults: Array<Record<string, unknown>> = [];
    if (body.onlineSearchEnabled && body.shops?.length) {
      const isShoeQuery = /schuh|stiefel|pump|slingback|loafer|wide/i.test(body.message);
      const hits = await searchOnlineShops(c.env, {
        query: body.message,
        shops: body.shops,
        isShoe: isShoeQuery,
        clothingSize: String(body.profile?.clothingSize || 'S'),
        budgetMax: body.budgetMax,
      });
      onlineResults = hits.map((h) => ({ ...h }));
    }

    const reasoning = await runStylistReasoning(c.env, {
      message: body.message,
      occasion: body.occasion,
      cuts: body.cuts,
      colorMood: body.colorMood,
      lockedItemId: body.lockedItemId,
      attachedPhoto: body.attachedPhoto,
      profile: body.profile,
      weather: body.weather,
      wardrobeSample: body.wardrobeSample,
      onlineResults,
    });

    return c.json({
      replyText: reasoning.replyText,
      outfit: {
        id: `outfit-ai-${Date.now()}`,
        title: reasoning.title,
        subtitle: reasoning.subtitle,
        occasion: reasoning.occasion,
        matchScore: reasoning.matchScore,
        stylingNote: reasoning.stylingNote,
        itemIds: reasoning.selectedItemIds,
        onlineTips: onlineResults.map((hit, idx) => ({
          id: `tip-live-${Date.now()}-${idx}`,
          name: String(hit.title || 'Shop-Treffer'),
          category: /schuh|stiefel|pump|slingback|loafer/i.test(String(hit.title || ''))
            ? 'Schuhe'
            : /tasche|clutch|bag/i.test(String(hit.title || ''))
              ? 'Taschen'
              : 'Oberteile',
          shop: String(hit.shop || 'Online-Shop'),
          price: body.budgetMax ? `bis ${body.budgetMax} €` : 'Live-Treffer',
          fitBadge: hit.fitBadge ? String(hit.fitBadge) : undefined,
          image: '',
          shopUrl: String(hit.url || ''),
          reason: String(hit.snippet || '').slice(0, 140),
        })),
        isFavorite: false,
        createdAt: new Date().toISOString().slice(0, 10),
      },
      provider: reasoning.provider,
    });
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 4. Reine KI-Kleiderschrank-Fotoanalyse (Multi-Item ohne Ausschneiden)
 */
app.post('/api/ai/wardrobe-analyze', async (c) => {
  try {
    const { imageDataUrl } = (await c.req.json()) as { imageDataUrl?: string };
    if (!imageDataUrl) return c.json({ error: 'imageDataUrl fehlt' }, 400);
    const result = await runWardrobeAnalyze(c.env, imageDataUrl);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 4b. Automatische Zuordnung eines einzelnen Flatlays (1 Produkt pro Bild, ohne Bildgenerierung)
 */
app.post('/api/ai/classify-flatlay', async (c) => {
  try {
    const { imageDataUrl, filenameHint } = (await c.req.json()) as {
      imageDataUrl?: string;
      filenameHint?: string;
    };
    if (!imageDataUrl) return c.json({ error: 'imageDataUrl fehlt' }, 400);
    const result = await runSingleFlatlayClassify(c.env, imageDataUrl, filenameHint);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 5. KI-Studio-Flatlay-Generator für ein erkanntes Kleidungsstück
 */
app.post('/api/ai/flatlay', async (c) => {
  try {
    const body = (await c.req.json()) as {
      flatlayPrompt?: string;
      imageDataUrl?: string;
      imageUrl?: string;
      itemName?: string;
      colorName?: string;
      material?: string;
    };
    if (!body.flatlayPrompt) return c.json({ error: 'flatlayPrompt fehlt' }, 400);
    const result = await generateGarmentFlatlay(c.env, {
      flatlayPrompt: body.flatlayPrompt,
      imageDataUrl: body.imageDataUrl,
      imageUrl: body.imageUrl,
      itemName: body.itemName,
      colorName: body.colorName,
      material: body.material,
    });
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 6. Modul B — KI-Frisuren
 */
app.post('/api/ai/hair', async (c) => {
  try {
    const body = (await c.req.json()) as {
      outfit: Record<string, unknown>;
      outfitItems: Array<Record<string, unknown>>;
      profile: Record<string, unknown>;
      weather: Record<string, unknown>;
    };
    const result = await runHairRecommendations(c.env, body);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 7. Modul C — KI-Make-up
 */
app.post('/api/ai/makeup', async (c) => {
  try {
    const body = (await c.req.json()) as {
      outfit: Record<string, unknown>;
      outfitItems: Array<Record<string, unknown>>;
      profile: Record<string, unknown>;
    };
    const result = await runMakeupRecommendations(c.env, body);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 8. Modul D — KI-Parfum-Match
 */
app.post('/api/ai/perfume-match', async (c) => {
  try {
    const body = (await c.req.json()) as {
      outfit: Record<string, unknown>;
      outfitItems: Array<Record<string, unknown>>;
      ownedPerfumes: Array<Record<string, unknown>>;
      discoveryPerfumes: Array<Record<string, unknown>>;
      weather: Record<string, unknown>;
      profile: Record<string, unknown>;
    };
    const result = await runPerfumeMatch(c.env, body);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 9. Outfit-Builder — KI-Harmoniebewertung
 */
app.post('/api/ai/harmony', async (c) => {
  try {
    const body = (await c.req.json()) as {
      occasion: string;
      selectedItems: Array<Record<string, unknown>>;
      profile: Record<string, unknown>;
      weather: Record<string, unknown>;
    };
    const result = await runOutfitHarmony(c.env, body);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 10. Outfit-Builder — KI ergänzt freie Slots
 */
app.post('/api/ai/builder-fill', async (c) => {
  try {
    const body = (await c.req.json()) as {
      occasion: string;
      lockedSlots: Record<string, string | null>;
      unlockedSlots: Array<{ key: string; label: string; candidateIds: string[] }>;
      wardrobeSample: Array<Record<string, unknown>>;
      profile: Record<string, unknown>;
      weather: Record<string, unknown>;
    };
    const result = await runBuilderFill(c.env, body);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 11. Schrank -> Schmuck — KI-Schmuck-Tipp
 */
app.post('/api/ai/jewelry-tip', async (c) => {
  try {
    const body = (await c.req.json()) as {
      jewelryItems: Array<Record<string, unknown>>;
      clothingColors: string[];
      profile: Record<string, unknown>;
      weather: Record<string, unknown>;
    };
    const result = await runJewelryTip(c.env, body);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 12. Parfum-Import — KI-Duftprofil-Anreicherung
 */
app.post('/api/ai/perfume-enrich', async (c) => {
  try {
    const { query } = (await c.req.json()) as { query?: string };
    if (!query?.trim()) return c.json({ error: 'Parfum-Name fehlt' }, 400);
    const result = await runPerfumeEnrich(c.env, query.trim());
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 13. Shop-Link-Import — KI-Klassifizierung aus Metadaten
 */
app.post('/api/ai/item-enrich', async (c) => {
  try {
    const body = (await c.req.json()) as { title: string; brand: string; url: string };
    const result = await runItemEnrichFromMeta(c.env, body);
    return c.json(result);
  } catch (err) {
    return c.json({ error: String(err) }, 503);
  }
});

/**
 * 14. Embeddings via Cloudflare Workers AI (`@cf/baai/bge-m3`)
 */
app.post('/api/ai/embed', async (c) => {
  const { text } = (await c.req.json()) as { text: string };
  const vector = await generateEmbedding(c.env, text || '');
  return c.json({ vector });
});

/**
 * 15. Frisuren- & Make-up-Mood-Visuals (FLUX-Klasse, 1x gecacht in D1 + R2)
 */
app.post('/api/mood/visual', async (c) => {
  const { cacheKey, category, prompt } = (await c.req.json()) as {
    cacheKey: string;
    category: 'hair' | 'makeup';
    prompt: string;
  };

  try {
    const existing = await c.env.DB.prepare(
      'SELECT image_url FROM mood_cache WHERE cache_key = ?'
    )
      .bind(cacheKey)
      .first<{ image_url: string }>();
    if (existing?.image_url) {
      return c.json({ imageUrl: existing.image_url, cached: true });
    }
  } catch {
    // weiter
  }

  const bytes = await generateMoodVisual(c.env, prompt);
  if (!bytes) return c.json({ ok: false, message: 'Mood-Visual aktuell nicht verfügbar' }, 503);

  const storage = createMediaStorage(c.env);
  const imageUrl = await storage.putObject(`mood/${category}/${cacheKey}.png`, bytes, 'image/png');

  try {
    await c.env.DB.prepare(
      'INSERT OR REPLACE INTO mood_cache (cache_key, category, image_url, prompt_summary) VALUES (?, ?, ?, ?)'
    )
      .bind(cacheKey, category, imageUrl, prompt.slice(0, 180))
      .run();
  } catch {
    // best-effort
  }

  return c.json({ imageUrl, cached: false });
});

/**
 * 16. On-Demand Virtuelle Anprobe (2D-VTON)
 */
app.post('/api/vton/render', async (c) => {
  const req = (await c.req.json()) as VtonRequest;
  const result = await renderVirtualTryOn(c.env, req);
  return c.json(result);
});

/**
 * 17. OpenGraph Shop-Link Import
 */
app.post('/api/import/opengraph', async (c) => {
  const { url } = (await c.req.json()) as { url: string };
  const meta = await fetchOpenGraphMetadata(url);
  return c.json(meta);
});

/**
 * 18. iOS Share-Sheet-Ersatz: Apple-Kurzbefehl Endpoint (URL oder Bild)
 */
app.post('/api/import/shortcut', async (c) => {
  const token = c.req.header('X-Pairing-Token');
  if (!token) {
    return c.json({ ok: false, error: 'X-Pairing-Token Header erforderlich' }, 401);
  }

  const contentType = c.req.header('content-type') || '';
  if (contentType.includes('application/json')) {
    const { url } = (await c.req.json()) as { url?: string };
    if (!url) return c.json({ ok: false, error: 'url fehlt' }, 400);
    const meta = await fetchOpenGraphMetadata(url);
    return c.json({ ok: true, mode: 'url', meta });
  }

  const form = await c.req.formData();
  const file = form.get('image');
  if (file && typeof file !== 'string') {
    const upload = file as File;
    const storage = createMediaStorage(c.env);
    const key = `shortcuts/${Date.now()}-${upload.name || 'upload.webp'}`;
    const storedUrl = await storage.putObject(
      key,
      await upload.arrayBuffer(),
      upload.type || 'image/webp'
    );
    return c.json({ ok: true, mode: 'image', storedUrl });
  }

  return c.json({ ok: false, error: 'Erwarte JSON {url} oder Multipart image' }, 400);
});

/**
 * 19. Scriptable Home-/Lock-Screen-Widget Endpoint
 */
app.get('/api/widget/today', async (c) => {
  const city = c.env.DEFAULT_CITY || 'Düsseldorf';
  let temperatureC = 10;
  let condition = 'Sonnig';

  try {
    const wRes = await fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=51.2277&longitude=6.7735&current=temperature_2m,weather_code&timezone=Europe%2FBerlin'
    );
    if (wRes.ok) {
      const wData = (await wRes.json()) as {
        current?: { temperature_2m?: number };
      };
      temperatureC = Math.round(wData.current?.temperature_2m ?? 10);
      condition = temperatureC <= 12 ? 'Kühl & klar' : 'Mild';
    }
  } catch {
    // Default behalten
  }

  return c.json({
    app: 'Leora',
    city,
    temperatureC,
    condition,
    todayLook: {
      title: 'Leora Tages-Look',
      summary: `${temperatureC} °C · ${condition} — öffne Leora für deine KI-Looks`,
      deepLink: 'https://leora.iphone-ansgar.workers.dev/?tab=today',
    },
    updatedAt: new Date().toISOString(),
  });
});

/**
 * 20. Media Auslieferung (R2 / Supabase Proxy)
 */
app.get('/api/media/:key{.+}', async (c) => {
  const key = decodeURIComponent(c.req.param('key'));
  const storage = createMediaStorage(c.env);
  const obj = await storage.getObject(key);
  if (!obj) return c.notFound();
  return new Response(obj.body, {
    headers: {
      'Content-Type': obj.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
});

/**
 * 21. SPA-Frontend-Fallback über Cloudflare Workers Static Assets
 */
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('Leora API active', 200);
});

/**
 * Cloudflare Worker Export inkl. Cron Trigger
 */
export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext) {
    try {
      const subs = await env.DB.prepare(
        'SELECT endpoint FROM push_subscriptions WHERE reminder_enabled = 1'
      ).all<{ endpoint: string }>();

      console.log(
        `[Leora Cron] Morgen-Erinnerung vorbereitet für ${subs.results?.length ?? 0} aktive Web-Push-Abos.`
      );
    } catch {
      console.log('[Leora Cron] Keine D1 push_subscriptions Tabelle initialisiert.');
    }
  },
};
