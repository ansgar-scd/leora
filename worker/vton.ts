import { Client } from '@gradio/client';
import type { Env } from './types';

export interface VtonRequest {
  outfitId: string;
  view: 'front' | 'back';
  includeCoat: boolean;
  includeJewelry: boolean;
  twinImage: string;
  garmentImages: string[];
  comfyuiEndpoint?: string;
}

/**
 * 2D-VTON On-Demand Adapter:
 * 1. Optionaler eigener lokaler ComfyUI-Endpoint aus den Profil-Einstellungen
 * 2. Fallback-Kette auf öffentliche Hugging-Face-VTON-Spaces via @gradio/client (IDM-VTON -> CatVTON)
 * Ergebnisse werden strikt nach outfit_id + view + layers in D1 gecacht.
 */
export async function renderVirtualTryOn(
  env: Env,
  req: VtonRequest
): Promise<{ ok: boolean; imageUrl?: string; provider?: string; fallbackReason?: string }> {
  const layersKey = `coat-${req.includeCoat ? '1' : '0'}_jew-${req.includeJewelry ? '1' : '0'}`;
  const cacheKey = `${req.outfitId}_${req.view}_${layersKey}`;

  // 0. D1 Cache prüfen
  try {
    const cached = await env.DB.prepare(
      'SELECT result_image_url, provider FROM vton_cache WHERE cache_key = ?'
    )
      .bind(cacheKey)
      .first<{ result_image_url: string; provider: string }>();

    if (cached?.result_image_url) {
      return { ok: true, imageUrl: cached.result_image_url, provider: `${cached.provider}-cache` };
    }
  } catch {
    // D1 optional lokal noch nicht migriert
  }

  // 1. Optionaler eigener ComfyUI-Endpoint
  if (req.comfyuiEndpoint && /^https?:\/\//i.test(req.comfyuiEndpoint)) {
    try {
      const res = await fetch(`${req.comfyuiEndpoint.replace(/\/$/, '')}/api/vton`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          twinImage: req.twinImage,
          garmentImage: req.garmentImages[0],
          view: req.view,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { imageUrl?: string };
        if (data.imageUrl) {
          await cacheVtonResult(env, cacheKey, req.outfitId, req.view, layersKey, data.imageUrl, 'comfyui');
          return { ok: true, imageUrl: data.imageUrl, provider: 'comfyui' };
        }
      }
    } catch {
      // Weiter zur HF-Fallback-Kette
    }
  }

  // 2. Hugging Face Spaces Fallback-Kette: IDM-VTON -> CatVTON
  const spaces = ['yisol/IDM-VTON', 'zhengchong/CatVTON'];
  for (const spaceId of spaces) {
    try {
      const client = await Client.connect(
        spaceId,
        env.HF_TOKEN ? { hf_token: env.HF_TOKEN as `hf_${string}` } : undefined
      );
      const result = await client.predict('/tryon', [
        req.twinImage,
        req.garmentImages[0] || '',
        'Atelier Wardrobe Look',
        true,
        false,
        24,
        42,
      ]);
      const data = result.data as Array<{ url?: string } | string> | undefined;
      const first = data?.[0];
      const imageUrl = typeof first === 'string' ? first : first?.url;
      if (imageUrl) {
        await cacheVtonResult(env, cacheKey, req.outfitId, req.view, layersKey, imageUrl, spaceId);
        return { ok: true, imageUrl, provider: spaceId };
      }
    } catch {
      // Nächsten Space probieren
    }
  }

  return {
    ok: false,
    fallbackReason:
      'Die kostenlose Hugging-Face-VTON-Queue (IDM-VTON / CatVTON) ist aktuell überlastet oder im Standby. Du siehst stattdessen deine hochauflösende Studio-Collage.',
  };
}

async function cacheVtonResult(
  env: Env,
  cacheKey: string,
  outfitId: string,
  view: string,
  layersKey: string,
  imageUrl: string,
  provider: string
): Promise<void> {
  try {
    await env.DB.prepare(
      `INSERT OR REPLACE INTO vton_cache (cache_key, workspace_id, outfit_id, view_mode, layers_key, result_image_url, provider)
       VALUES (?, 'default', ?, ?, ?, ?, ?)`
    )
      .bind(cacheKey, outfitId, view, layersKey, imageUrl, provider)
      .run();
  } catch {
    // Cache-Write ist best-effort
  }
}
