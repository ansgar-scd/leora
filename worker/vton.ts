import type { Env } from './types';
import { generatePollinationsImage } from './pollinations';

export interface VtonGarmentInput {
  image: string;
  name: string;
  category: string;
  colorName?: string;
  material?: string;
}

export interface VtonRequest {
  outfitId: string;
  view: 'front' | 'back';
  includeCoat: boolean;
  includeJewelry: boolean;
  twinImage: string;
  garmentImages: string[];
  garments?: VtonGarmentInput[];
  profileSummary?: {
    heightCm?: number;
    clothingSize?: string;
    bodyType?: string;
    hairColor?: string;
    skinTone?: string;
  };
  forceRefresh?: boolean;
  comfyuiEndpoint?: string;
}

const CATEGORY_PRIORITY: Record<string, number> = {
  Kleider: 1,
  Oberteile: 2,
  'Hosen & Röcke': 3,
  'Mäntel & Jacken': 4,
  Schuhe: 5,
  Taschen: 6,
  Gürtel: 7,
  Ketten: 8,
  Ohrringe: 9,
  'Ringe & Armbänder': 10,
  Uhren: 11,
};

async function imageInputToBlob(src?: string): Promise<Blob | null> {
  if (!src) return null;
  try {
    if (src.startsWith('data:')) {
      const m = /^data:([^;]+);base64,(.+)$/s.exec(src);
      if (!m) return null;
      const mime = m[1];
      // SVG muss im Browser gerastert werden; FLUX akzeptiert nur Rasterbilder (JPEG/PNG/WebP)
      if (mime.includes('svg')) return null;
      const bin = Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0));
      return new Blob([bin], { type: mime });
    }
    if (/^https?:\/\//i.test(src)) {
      const r = await fetch(src, {
        headers: { 'User-Agent': 'Leora-Worker/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) return null;
      const ct = r.headers.get('content-type') || 'image/jpeg';
      if (!ct.startsWith('image/') || ct.includes('svg')) return null;
      return await r.blob();
    }
  } catch {
    return null;
  }
  return null;
}

function deterministicSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483000;
}

/**
 * 2D-VTON On-Demand Adapter (echtes Bild+Text-zu-Bild Modell):
 * 1. Optionaler eigener lokaler ComfyUI-Endpoint aus den Profil-Einstellungen
 * 2. Primary: Cloudflare Workers AI `@cf/black-forest-labs/flux-2-klein-9b`
 *    (Multi-Reference Image+Text-to-Image: `input_image_0` = Person/Twin, `input_image_1..3` = Kleidungs-Flatlays
 *    als strikte Single Source of Truth)
 * 3. Bildgenerierungs-Fallback: Pollinations.ai
 * Ergebnisse werden nach outfit_id + view + layers in D1 gecacht.
 */
export async function renderVirtualTryOn(
  env: Env,
  req: VtonRequest
): Promise<{
  ok: boolean;
  imageUrl?: string;
  provider?: string;
  fallbackReason?: string;
}> {
  const layersKey = `coat-${req.includeCoat ? '1' : '0'}_jew-${req.includeJewelry ? '1' : '0'}`;
  const cacheKey = `${req.outfitId}_${req.view}_${layersKey}`;

  // 0. D1 Cache prüfen (außer bei manuellem Neu-Rendern)
  if (!req.forceRefresh) {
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
  }

  // Normalisierte Garment-Liste mit Priorität (bis zu 3 Referenz-Flatlays für FLUX.2 klein-9b)
  const normalizedGarments: VtonGarmentInput[] =
    Array.isArray(req.garments) && req.garments.length > 0
      ? [...req.garments].sort(
          (a, b) => (CATEGORY_PRIORITY[a.category] ?? 99) - (CATEGORY_PRIORITY[b.category] ?? 99)
        )
      : (req.garmentImages ?? []).map((image, idx) => ({
          image,
          name: `Garment ${idx + 1}`,
          category: 'Kleidungsstück',
        }));

  // 1. Optionaler eigener ComfyUI-Endpoint
  if (req.comfyuiEndpoint && /^https?:\/\//i.test(req.comfyuiEndpoint)) {
    try {
      const res = await fetch(`${req.comfyuiEndpoint.replace(/\/$/, '')}/api/vton`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          twinImage: req.twinImage,
          garmentImage: normalizedGarments[0]?.image || req.garmentImages[0],
          garmentImages: normalizedGarments.map((g) => g.image),
          view: req.view,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (res.ok) {
        const data = (await res.json()) as { imageUrl?: string };
        if (data.imageUrl) {
          await cacheVtonResult(env, cacheKey, req.outfitId, req.view, layersKey, data.imageUrl, 'comfyui');
          return { ok: true, imageUrl: data.imageUrl, provider: 'comfyui' };
        }
      }
    } catch {
      // Weiter zu FLUX.2 Image+Text-to-Image
    }
  }

  const errors: string[] = [];
  const seed = deterministicSeed(`${cacheKey}_${req.forceRefresh ? Date.now() : 'v1'}`);
  const viewPhrase = req.view === 'back' ? 'rear back-view' : 'front-facing full-body';

  // 2. Primary: Cloudflare Workers AI `@cf/black-forest-labs/flux-2-klein-9b` (Bild+Text-zu-Bild)
  if (env.AI) {
    try {
      const personBlob = await imageInputToBlob(req.twinImage);
      const garmentBlobs: Array<{ blob: Blob; garment: VtonGarmentInput }> = [];

      for (const garment of normalizedGarments.slice(0, 3)) {
        const blob = await imageInputToBlob(garment.image);
        if (blob) {
          garmentBlobs.push({ blob, garment });
        }
      }

      if (personBlob && garmentBlobs.length > 0) {
        const imageBindings = garmentBlobs.map(({ garment }, idx) => {
          const imgIndex = idx + 1;
          const details = [garment.colorName, garment.material].filter(Boolean).join(', ');
          return `- image ${imgIndex}: exact ${garment.category} ("${garment.name}"${details ? `, ${details}` : ''}). Dress the person from image 0 in this exact item from image ${imgIndex}, keeping identical color, fabric texture, silhouette, cut, hardware, and proportions.`;
        });

        const extraGarments = normalizedGarments.slice(3);
        const extraNote =
          extraGarments.length > 0
            ? `Additional subtle styling accents: ${extraGarments.map((g) => `${g.name}${g.colorName ? ` (${g.colorName})` : ''}`).join(', ')}.`
            : '';

        const prompt = [
          `Photorealistic luxury virtual try-on fashion studio photograph, ${viewPhrase}.`,
          'STRICT SINGLE SOURCE OF TRUTH:',
          '- image 0 is the exact person. Preserve the exact identity, face, hair, skin tone, body proportions, posture, and framing from image 0. Do not change the person.',
          ...imageBindings,
          extraNote,
          'Copy every garment strictly from its attached flat-lay reference image. Do NOT recolor, redesign, invent logos, add unrequested garments, or alter fabric textures.',
          'Natural realistic tailoring fit, natural fabric folds and lighting, clean minimal warm-cream studio background, full-body framing, high-resolution editorial photography.',
        ]
          .filter(Boolean)
          .join(' ');

        const form = new FormData();
        form.append('prompt', prompt);
        form.append('input_image_0', personBlob, 'person.jpg');
        garmentBlobs.forEach(({ blob }, idx) => {
          form.append(`input_image_${idx + 1}`, blob, `garment_${idx + 1}.jpg`);
        });
        form.append('width', '768');
        form.append('height', '1024');
        form.append('seed', String(seed));

        const fr = new Response(form);
        const res = (await env.AI.run(
          '@cf/black-forest-labs/flux-2-klein-9b' as keyof AiModels,
          {
            multipart: {
              body: fr.body,
              contentType: fr.headers.get('content-type') || '',
            },
          } as never
        )) as { image?: string };

        if (res?.image) {
          const imageUrl = `data:image/jpeg;base64,${res.image}`;
          await cacheVtonResult(
            env,
            cacheKey,
            req.outfitId,
            req.view,
            layersKey,
            imageUrl,
            'cf-flux-2-klein-9b-vton'
          );
          return { ok: true, imageUrl, provider: 'cf-flux-2-klein-9b-vton' };
        }
        errors.push('cf-flux-2-klein-9b: leere Bildantwort');
      } else {
        errors.push('cf-flux-2-klein-9b: Personen- oder Kleidungs-Referenzbild fehlt');
      }
    } catch (err) {
      errors.push(`cf-flux-2-klein-9b: ${String(err).slice(0, 140)}`);
    }
  }

  // 3. Bildgenerierungs-Fallback: Pollinations.ai
  try {
    const garmentDesc = normalizedGarments
      .map((g) => {
        const attrs = [g.colorName, g.material, g.name].filter(Boolean).join(' ');
        return `${g.category}: ${attrs}`;
      })
      .join('; ');

    const prof = req.profileSummary;
    const personDesc = prof
      ? `young woman, ${prof.heightCm ? `${prof.heightCm} cm` : ''} ${prof.bodyType || ''}, ${prof.hairColor ? `${prof.hairColor} hair` : ''}, ${prof.skinTone ? `${prof.skinTone} skin tone` : ''}`
          .replace(/\s+/g, ' ')
          .trim()
      : 'fashion model';

    const httpRefs = [req.twinImage, ...normalizedGarments.slice(0, 3).map((g) => g.image)].filter(
      (u) => /^https?:\/\//i.test(u)
    );

    const pollPrompt = [
      `Photorealistic full-body luxury fashion studio lookbook photograph (${viewPhrase}) of ${personDesc}`,
      garmentDesc ? `wearing: ${garmentDesc}.` : '',
      'Clean soft neutral warm-cream studio background, soft editorial studio lighting, natural fabric drape and tailored fit, sharp focus, no text, no watermark.',
    ]
      .filter(Boolean)
      .join(' ');

    const poll = await generatePollinationsImage(env, {
      prompt: pollPrompt,
      width: 768,
      height: 1024,
      seed,
      referenceImageUrls: httpRefs.length > 0 ? httpRefs : undefined,
    });

    await cacheVtonResult(
      env,
      cacheKey,
      req.outfitId,
      req.view,
      layersKey,
      poll.dataUrl,
      `${poll.provider}-vton`
    );
    return {
      ok: true,
      imageUrl: poll.dataUrl,
      provider: `${poll.provider}-vton`,
    };
  } catch (pollErr) {
    errors.push(String(pollErr).slice(0, 140));
  }

  return {
    ok: false,
    fallbackReason: `Die Live-Anprobe ist aktuell überlastet (${errors.join(' | ')}). Du siehst solange deine Studio-Collage.`,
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
