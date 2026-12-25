import type { Env } from './types';

export interface VisionBBox {
  left: number; // 0..1000
  top: number; // 0..1000
  right: number; // 0..1000
  bottom: number; // 0..1000
  label: string;
  category: string;
}

/**
 * 1. Spracheingabe (STT): Groq Whisper (`whisper-large-v3-turbo`)
 */
export async function transcribeAudioGroq(
  env: Env,
  audioFile: File
): Promise<{ text: string; provider: string }> {
  if (!env.GROQ_API_KEY) {
    throw new Error('GROQ_API_KEY nicht konfiguriert');
  }

  const form = new FormData();
  form.append('file', audioFile, audioFile.name || 'voice.m4a');
  form.append('model', 'whisper-large-v3-turbo');
  form.append('language', 'de');
  form.append('response_format', 'json');

  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Groq Whisper HTTP ${res.status}`);
  }
  const data = (await res.json()) as { text?: string };
  return { text: data.text?.trim() || '', provider: 'groq-whisper' };
}

/**
 * 2. Stylist-Reasoning & Tool-Calling Router:
 * Groq (Llama 3.3 70B) -> Fallback NVIDIA NIM -> Fallback Cloudflare Workers AI.
 * Anti-Halluzinations-Schutz: Erhält nur kompakte ~8–15 relevante Schrank-Teile.
 */
export async function runStylistReasoning(
  env: Env,
  payload: {
    message: string;
    profile: Record<string, unknown>;
    weather: Record<string, unknown>;
    wardrobeSample: Array<Record<string, unknown>>;
    onlineResults?: Array<Record<string, unknown>>;
  }
): Promise<{ replyText: string; selectedItemIds: string[]; provider: string }> {
  const systemPrompt = [
    'Du bist der persönliche Luxus-Stylist von Atelier Wardrobe (Deutsch, präzise, warm, ohne Floskeln).',
    'Nutze AUSSCHLIESSLICH itemIds aus dem bereitgestellten wardrobeSample (niemals Teile erfinden).',
    'Beachte strikt das Profil (Größe, Figurtyp, Schuh-Regel Wide Fit 40 / Schmal 41) und das aktuelle Wetter.',
    'Antworte ausschließlich als JSON-Objekt: {"replyText": "kurzer Styling-Satz", "selectedItemIds": ["id1","id2"]}.',
  ].join(' ');

  const userContent = JSON.stringify({
    wunsch: payload.message,
    profil: payload.profile,
    wetter: payload.weather,
    schrankAuswahl: payload.wardrobeSample.slice(0, 15),
    onlineTipps: payload.onlineResults?.slice(0, 3) ?? [],
  });

  // Provider 1: Groq
  if (env.GROQ_API_KEY) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          temperature: 0.35,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userContent },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const parsed = safeJsonParse(data.choices?.[0]?.message?.content);
        if (parsed?.replyText) {
          return {
            replyText: String(parsed.replyText),
            selectedItemIds: Array.isArray(parsed.selectedItemIds)
              ? parsed.selectedItemIds.map(String)
              : [],
            provider: 'groq',
          };
        }
      }
    } catch {
      // Failover zu NVIDIA NIM
    }
  }

  // Provider 2: NVIDIA NIM
  if (env.NVIDIA_NIM_API_KEY) {
    try {
      const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.NVIDIA_NIM_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'meta/llama-3.3-70b-instruct',
          temperature: 0.35,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userContent },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const parsed = safeJsonParse(data.choices?.[0]?.message?.content);
        if (parsed?.replyText) {
          return {
            replyText: String(parsed.replyText),
            selectedItemIds: Array.isArray(parsed.selectedItemIds)
              ? parsed.selectedItemIds.map(String)
              : [],
            provider: 'nvidia-nim',
          };
        }
      }
    } catch {
      // Failover zu Cloudflare Workers AI
    }
  }

  // Provider 3: Cloudflare Workers AI
  const aiRes = (await env.AI.run('@cf/meta/llama-3.1-8b-instruct' as keyof AiModels, {
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
  })) as { response?: string };

  const parsed = safeJsonParse(aiRes?.response);
  return {
    replyText:
      typeof parsed?.replyText === 'string' && parsed.replyText.trim()
        ? parsed.replyText
        : 'Ich habe dir eine stimmige Kombination aus deinem Schrank passend zu Profil und Wetter zusammengestellt.',
    selectedItemIds: Array.isArray(parsed?.selectedItemIds)
      ? parsed.selectedItemIds.map(String)
      : payload.wardrobeSample.slice(0, 4).map((i) => String(i.id)),
    provider: 'cloudflare-workers-ai',
  };
}

/**
 * 3. Vision Multi-Item-Scan: NVIDIA NIM Vision -> Groq Vision -> Workers AI Vision.
 * Erzwingt benannte BBox-Objekte { left, top, right, bottom } (0..1000).
 */
export async function runVisionMultiItemScan(
  env: Env,
  imageDataUrl: string
): Promise<{ boxes: VisionBBox[]; provider: string }> {
  const prompt =
    'Erkenne alle Kleidungsstücke, Schuhe, Taschen und Schmuck auf dem Foto. ' +
    'Gib AUSSCHLIESSLICH JSON zurück: {"boxes":[{"left":0,"top":0,"right":1000,"bottom":1000,"label":"Name","category":"Oberteile|Hosen & Röcke|Kleider|Mäntel & Jacken|Schuhe|Taschen|Ohrringe|Halsketten"}]}. ' +
    'Alle Koordinaten sind Ganzzahlen von 0 bis 1000 in benannten Feldern left, top, right, bottom.';

  // Provider 1: NVIDIA NIM Vision
  if (env.NVIDIA_NIM_API_KEY) {
    try {
      const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.NVIDIA_NIM_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'meta/llama-3.2-90b-vision-instruct',
          max_tokens: 512,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const parsed = safeJsonParse(data.choices?.[0]?.message?.content);
        if (Array.isArray(parsed?.boxes) && parsed.boxes.length > 0) {
          return { boxes: normalizeBoxes(parsed.boxes), provider: 'nvidia-nim-vision' };
        }
      }
    } catch {
      // Failover zu Groq Vision
    }
  }

  // Provider 2: Groq Vision
  if (env.GROQ_API_KEY) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'llama-3.2-11b-vision-preview',
          max_tokens: 512,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const parsed = safeJsonParse(data.choices?.[0]?.message?.content);
        if (Array.isArray(parsed?.boxes) && parsed.boxes.length > 0) {
          return { boxes: normalizeBoxes(parsed.boxes), provider: 'groq-vision' };
        }
      }
    } catch {
      // Failover
    }
  }

  return {
    boxes: [
      { left: 150, top: 120, right: 850, bottom: 620, label: 'Oberteil / Jacke', category: 'Oberteile' },
      { left: 200, top: 560, right: 800, bottom: 940, label: 'Hose / Rock', category: 'Hosen & Röcke' },
    ],
    provider: 'fallback-heuristic',
  };
}

/**
 * 4. Embeddings via Cloudflare Workers AI (`@cf/baai/bge-m3`)
 */
export async function generateEmbedding(env: Env, text: string): Promise<number[]> {
  const res = (await env.AI.run('@cf/baai/bge-m3' as keyof AiModels, {
    text: [text],
  })) as { data?: number[][] };
  return res?.data?.[0] ?? [];
}

/**
 * 5. Frisuren- & Make-up-Mood-Visuals via Cloudflare Workers AI (FLUX-Klasse),
 * 1x pro Look/Profil-Kombination generiert und dauerhaft gecacht.
 * Niemals private Selfies an diesen Endpoint senden!
 */
export async function generateMoodVisual(
  env: Env,
  prompt: string
): Promise<Uint8Array | null> {
  try {
    const res = (await env.AI.run(
      '@cf/black-forest-labs/flux-1-schnell' as keyof AiModels,
      { prompt, num_steps: 4 }
    )) as { image?: string };

    if (res?.image) {
      const bin = atob(res.image);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    }
  } catch {
    return null;
  }
  return null;
}

function safeJsonParse(raw?: string): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    return JSON.parse(match ? match[0] : raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function normalizeBoxes(rawBoxes: unknown[]): VisionBBox[] {
  return rawBoxes
    .map((b) => {
      const obj = b as Record<string, unknown>;
      return {
        left: clamp1000(Number(obj.left ?? 100)),
        top: clamp1000(Number(obj.top ?? 100)),
        right: clamp1000(Number(obj.right ?? 900)),
        bottom: clamp1000(Number(obj.bottom ?? 900)),
        label: String(obj.label || 'Kleidungsstück'),
        category: String(obj.category || 'Oberteile'),
      };
    })
    .filter((b) => b.right > b.left && b.bottom > b.top);
}

function clamp1000(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1000, Math.round(n)));
}
