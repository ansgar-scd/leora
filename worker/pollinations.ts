import type { Env } from './types';

export interface PollinationsImageResult {
  bytes: Uint8Array;
  contentType: string;
  dataUrl: string;
  provider: string;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Bildgenerierungs-Fallback über Pollinations.ai.
 * - Mit optionalem `POLLINATIONS_API_KEY`: nutzt `https://gen.pollinations.ai/image/...`
 *   (unterstützt auch optionale HTTP-Referenzbilder via `image` Parameter).
 * - Ohne API-Key (0 € Stack): nutzt den freien Endpoint `https://image.pollinations.ai/prompt/...`.
 */
export async function generatePollinationsImage(
  env: Env,
  params: {
    prompt: string;
    width?: number;
    height?: number;
    seed?: number;
    model?: string;
    referenceImageUrls?: string[];
    timeoutMs?: number;
  }
): Promise<PollinationsImageResult> {
  const width = params.width ?? 768;
  const height = params.height ?? 1024;
  const seed = params.seed ?? Math.floor(Math.random() * 1_000_000);
  const timeoutMs = params.timeoutMs ?? 25000;
  // Prompt-Länge für GET-URL sicher begrenzen
  const cleanPrompt = params.prompt.replace(/\s+/g, ' ').trim().slice(0, 900);
  const encodedPrompt = encodeURIComponent(cleanPrompt);

  const errors: string[] = [];

  // 1. Authentifizierter Pollinations-Gateway (falls POLLINATIONS_API_KEY gesetzt)
  if (env.POLLINATIONS_API_KEY) {
    try {
      const qs = new URLSearchParams({
        width: String(width),
        height: String(height),
        seed: String(seed),
        nologo: 'true',
      });
      if (params.model) {
        qs.set('model', params.model);
      }
      const httpRefs = (params.referenceImageUrls ?? []).filter((u) => /^https?:\/\//i.test(u));
      if (httpRefs.length > 0) {
        qs.set('image', httpRefs.join(','));
      }

      const url = `https://gen.pollinations.ai/image/${encodedPrompt}?${qs.toString()}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${env.POLLINATIONS_API_KEY}`,
          'User-Agent': 'Leora-Worker/1.0',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.ok) {
        const contentType = res.headers.get('content-type') || 'image/jpeg';
        if (contentType.startsWith('image/')) {
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (bytes.byteLength > 1000) {
            return {
              bytes,
              contentType,
              dataUrl: `data:${contentType.split(';')[0]};base64,${uint8ToBase64(bytes)}`,
              provider: 'pollinations-gen',
            };
          }
        }
        errors.push(`pollinations-gen: unerwarteter Content-Type (${contentType})`);
      } else {
        const errText = (await res.text().catch(() => '')).slice(0, 140);
        errors.push(`pollinations-gen: HTTP ${res.status}${errText ? ` (${errText})` : ''}`);
      }
    } catch (err) {
      errors.push(`pollinations-gen: ${String(err)}`);
    }
  }

  // 2. Freier Pollinations.ai Classic Endpoint (ohne API-Key)
  try {
    const qs = new URLSearchParams({
      width: String(width),
      height: String(height),
      seed: String(seed),
      nologo: 'true',
    });
    const url = `https://image.pollinations.ai/prompt/${encodedPrompt}?${qs.toString()}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Leora-Worker/1.0' },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.ok) {
      const contentType = res.headers.get('content-type') || 'image/jpeg';
      if (contentType.startsWith('image/')) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.byteLength > 1000) {
          return {
            bytes,
            contentType,
            dataUrl: `data:${contentType.split(';')[0]};base64,${uint8ToBase64(bytes)}`,
            provider: 'pollinations-free',
          };
        }
      }
      errors.push(`pollinations-free: unerwarteter Content-Type (${contentType})`);
    } else {
      const errText = (await res.text().catch(() => '')).slice(0, 140);
      errors.push(`pollinations-free: HTTP ${res.status}${errText ? ` (${errText})` : ''}`);
    }
  } catch (err) {
    errors.push(`pollinations-free: ${String(err)}`);
  }

  throw new Error(`Pollinations.ai Fallback fehlgeschlagen (${errors.join(' | ')})`);
}
