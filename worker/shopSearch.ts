import type { Env } from './types';

export interface ShopSearchHit {
  title: string;
  shop: string;
  url: string;
  snippet: string;
  fitBadge?: string;
}

const SHOP_DOMAIN_MAP: Record<string, string> = {
  zara: 'zara.com',
  mango: 'shop.mango.com',
  zalando: 'zalando.de',
  'massimo dutti': 'massimodutti.com',
  douglas: 'douglas.de',
  asos: 'asos.com',
};

function mapShopToDomain(shop: string): string {
  const key = shop.trim().toLowerCase();
  return SHOP_DOMAIN_MAP[key] || (key.includes('.') ? key : `${key}.com`);
}

/**
 * Online-Shop-Suche via Tavily Search API (oder Google Programmable Search als Fallback).
 * Niemals direktes HTML-Scraping. Automatische Query-Erweiterung auf Wunsch-Domains,
 * Größe S, "Wide Fit" bei Schuhen und optionales Preis-Cap.
 */
export async function searchOnlineShops(
  env: Env,
  params: {
    query: string;
    shops: string[];
    isShoe?: boolean;
    clothingSize?: string;
    budgetMax?: number;
  }
): Promise<ShopSearchHit[]> {
  const domains = params.shops.map(mapShopToDomain);
  const siteFilter = domains.map((d) => `site:${d}`).join(' OR ');
  const sizePart = params.isShoe
    ? '"Wide Fit" OR "Größe 40" OR "Größe 41"'
    : `Größe ${params.clothingSize || 'S'}`;
  const budgetPart = params.budgetMax ? `unter ${params.budgetMax} Euro` : '';
  const fullQuery = `${params.query} ${sizePart} ${budgetPart} (${siteFilter})`.trim();

  // 1. Tavily Search API (Free Tier: 1.000/Monat)
  if (env.TAVILY_API_KEY) {
    try {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: env.TAVILY_API_KEY,
          query: fullQuery,
          max_results: 4,
          include_domains: domains,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ title: string; url: string; content: string }>;
        };
        return (data.results ?? []).map((r) => ({
          title: r.title,
          shop: new URL(r.url).hostname.replace(/^www\./, ''),
          url: r.url,
          snippet: r.content,
          fitBadge: params.isShoe
            ? /wide\s*fit/i.test(`${r.title} ${r.content}`)
              ? 'Wide Fit · Gr. 40'
              : 'Schmaler Schnitt · Gr. 41 empfohlen'
            : undefined,
        }));
      }
    } catch {
      // Fallback zu Google CSE
    }
  }

  // 2. Google Programmable Search Fallback
  if (env.GOOGLE_CSE_API_KEY && env.GOOGLE_CSE_CX) {
    try {
      const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(
        env.GOOGLE_CSE_API_KEY
      )}&cx=${encodeURIComponent(env.GOOGLE_CSE_CX)}&q=${encodeURIComponent(fullQuery)}&num=4`;
      const res = await fetch(url);
      if (res.ok) {
        const data = (await res.json()) as {
          items?: Array<{ title: string; link: string; snippet: string }>;
        };
        return (data.items ?? []).map((r) => ({
          title: r.title,
          shop: new URL(r.link).hostname.replace(/^www\./, ''),
          url: r.link,
          snippet: r.snippet,
          fitBadge: params.isShoe
            ? /wide\s*fit/i.test(`${r.title} ${r.snippet}`)
              ? 'Wide Fit · Gr. 40'
              : 'Schmaler Schnitt · Gr. 41 empfohlen'
            : undefined,
        }));
      }
    } catch {
      // Leere Liste zurückgeben
    }
  }

  return [];
}

/**
 * OpenGraph-Metadaten-Import (ohne generatives Cleanup).
 * Gibt bei Bot-Block einen direkten, ehrlichen Hinweis für den Screenshot-Fallback zurück.
 */
export async function fetchOpenGraphMetadata(targetUrl: string): Promise<{
  ok: boolean;
  blocked?: boolean;
  title?: string;
  brand?: string;
  image?: string;
  message?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return { ok: false, message: 'Ungültige URL.' };
  }

  try {
    const res = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'AtelierWardrobe-OpenGraphBot/1.0',
        Accept: 'text/html',
      },
      redirect: 'follow',
    });

    if (res.status === 403 || res.status === 429) {
      return {
        ok: false,
        blocked: true,
        brand: parsed.hostname.replace(/^www\./, ''),
        message:
          'Dieser Shop blockiert automatische Link-Abrufe (Bot-Schutz). Mach einfach einen kurzen Screenshot der Produktseite und importiere ihn per „Smart Foto-Scan“.',
      };
    }

    const html = await res.text();
    const ogTitle = matchMeta(html, 'og:title') || matchTitle(html);
    const ogImage = matchMeta(html, 'og:image');
    const ogSite = matchMeta(html, 'og:site_name') || parsed.hostname.replace(/^www\./, '');

    if (!ogTitle && !ogImage) {
      return {
        ok: false,
        blocked: true,
        brand: ogSite,
        message:
          'Es konnten keine OpenGraph-Produktdaten gelesen werden. Nutze bitte kurz den Screenshot-Import im Smart Foto-Scan.',
      };
    }

    return {
      ok: true,
      title: ogTitle || 'Shop-Artikel',
      brand: ogSite,
      image: ogImage || undefined,
    };
  } catch {
    return {
      ok: false,
      blocked: true,
      message:
        'Shop-Seite aktuell nicht direkt erreichbar. Nutze bitte den Screenshot-Import im Smart Foto-Scan.',
    };
  }
}

function matchMeta(html: string, property: string): string | null {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  return html.match(re)?.[1] ?? null;
}

function matchTitle(html: string): string | null {
  return html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ?? null;
}
