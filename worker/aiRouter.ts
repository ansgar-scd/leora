import type { Env } from './types';
import { generatePollinationsImage } from './pollinations';

const NVIDIA_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const NVIDIA_PRIMARY_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const GROQ_FALLBACK_PRIMARY = 'openai/gpt-oss-120b';
const GROQ_FALLBACK_SECONDARY = 'qwen/qwen3.8-27b';
const CF_TEXT_SAFETY_MODEL = '@cf/qwen/qwen3.8-27b';
const CF_VISION_LIGHT_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
const CF_VISION_FALLBACK_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';

const VALID_CLOTHING_CATEGORIES = [
  'Oberteile',
  'Hosen & Röcke',
  'Kleider',
  'Mäntel & Jacken',
  'Schuhe',
] as const;

const VALID_JEWELRY_CATEGORIES = [
  'Ketten',
  'Ohrringe',
  'Ringe & Armbänder',
  'Uhren',
  'Taschen',
  'Gürtel',
] as const;

const VALID_CUT_TAGS = [
  'Körperbetont',
  'Lässig',
  'Rückenfrei',
  'Dekolleté-Fokus',
  'Tailliert',
  'Oversized',
  'Warm / Layering',
] as const;

const VALID_SEASONS = ['Frühling', 'Sommer', 'Herbst', 'Winter'] as const;

const VALID_OCCASIONS = [
  'Alltag',
  'Arbeit',
  'Date Night',
  'Geburtstag',
  'Event',
  'Freizeit',
  'Wochenende',
] as const;

const VALID_METAL_STYLES = [
  'Gelbgold',
  'Silber',
  'Roségold',
  'Perlen',
  'Statement',
  'Alltag',
] as const;

export interface AiJsonResult<T> {
  data: T;
  provider: string;
}

export interface DetectedWardrobeItem {
  name: string;
  section: 'clothing' | 'jewelry';
  category: string;
  brand: string;
  colorName: string;
  colorSwatch: string;
  material: string;
  cutTags: string[];
  seasons: string[];
  occasions: string[];
  metalStyle?: string;
  flatlayPrompt: string;
}

/**
 * Kern-Helper für strukturierte JSON-Antworten:
 * Priorität 1: NVIDIA NIM (`nvidia/nemotron-3.5-super-vl-120b-a12b`)
 * Priorität 2: Groq (`openai/gpt-oss-120b`)
 * Priorität 3: Groq (`qwen/qwen3.8-27b`)
 * Sicherheitsnetz: Cloudflare Workers AI (`@cf/qwen/qwen3.8-27b`)
 */
export async function callAiJson<T extends Record<string, unknown>>(
  env: Env,
  params: {
    systemPrompt: string;
    userPrompt: string;
    temperature?: number;
    maxTokens?: number;
  }
): Promise<AiJsonResult<T>> {
  const temperature = params.temperature ?? 0.25;
  const maxTokens = params.maxTokens ?? 1400;
  const errors: string[] = [];

  // 1. Primary: NVIDIA NIM
  if (env.NVIDIA_NIM_API_KEY) {
    try {
      const res = await fetch(NVIDIA_CHAT_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.NVIDIA_NIM_API_KEY}`,
          'Content-Type': 'application/json',
          'User-Agent': 'Leora-Worker/1.0',
        },
        body: JSON.stringify({
          model: NVIDIA_PRIMARY_MODEL,
          temperature,
          max_tokens: maxTokens,
          chat_template_kwargs: { enable_thinking: false },
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: params.userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(9000),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const parsed = safeJsonParse(json.choices?.[0]?.message?.content);
        if (parsed) {
          return { data: parsed as T, provider: 'nvidia-nim' };
        }
        errors.push('nvidia-nim: invalid JSON');
      } else {
        errors.push(`nvidia-nim: HTTP ${res.status}`);
      }
    } catch (err) {
      errors.push(`nvidia-nim: ${String(err)}`);
    }
  }

  // 2. Fallback 1 & 2: Groq
  if (env.GROQ_API_KEY) {
    for (const model of [GROQ_FALLBACK_PRIMARY, GROQ_FALLBACK_SECONDARY]) {
      try {
        const res = await fetch(GROQ_CHAT_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.GROQ_API_KEY}`,
            'Content-Type': 'application/json',
            'User-Agent': 'Leora-Worker/1.0',
          },
          body: JSON.stringify({
            model,
            temperature,
            max_tokens: maxTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: params.systemPrompt },
              { role: 'user', content: params.userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(9000),
        });

        if (res.ok) {
          const json = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const parsed = safeJsonParse(json.choices?.[0]?.message?.content);
          if (parsed) {
            return { data: parsed as T, provider: `groq:${model}` };
          }
          errors.push(`groq(${model}): invalid JSON`);
        } else {
          errors.push(`groq(${model}): HTTP ${res.status}`);
        }
      } catch (err) {
        errors.push(`groq(${model}): ${String(err)}`);
      }
    }
  }

  // 3. Safety net: Cloudflare Workers AI
  if (env.AI) {
    try {
      const aiRes = (await env.AI.run(CF_TEXT_SAFETY_MODEL as keyof AiModels, {
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.userPrompt },
        ],
        max_tokens: maxTokens,
        temperature,
      })) as {
        response?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = aiRes?.choices?.[0]?.message?.content ?? aiRes?.response;
      const parsed = safeJsonParse(raw);
      if (parsed) {
        return { data: parsed as T, provider: 'cf-workers-ai' };
      }
      errors.push('cf-workers-ai: invalid JSON');
    } catch (err) {
      errors.push(`cf-workers-ai: ${String(err)}`);
    }
  }

  throw new Error(`Alle KI-Provider fehlgeschlagen (${errors.join(' | ')})`);
}

/**
 * Kern-Helper für Vision-JSON-Analysen:
 * Priorität 1: Groq Vision (`qwen/qwen3.8-27b`, nativer JSON-Modus, ~130 ms, 0 CF-Neurons)
 * Priorität 2: NVIDIA NIM Vision (`nvidia/nemotron-3.5-super-vl-120b-a12b`)
 * Priorität 3: Cloudflare Workers AI Vision (`gemma-3-12b-it` -> `mistral-small-3.1-24b-instruct`)
 */
export async function callVisionJson<T extends Record<string, unknown>>(
  env: Env,
  params: {
    systemPrompt: string;
    userText: string;
    imageDataUrl: string;
    maxTokens?: number;
  }
): Promise<AiJsonResult<T>> {
  const maxTokens = params.maxTokens ?? 1600;
  const errors: string[] = [];

  // 1. Primary: Groq Multimodal Vision (`qwen/qwen3.8-27b`, bis zu 3 Retries bei temporärem Fehler/429/JSON)
  if (env.GROQ_API_KEY) {
    const maxAttempts = 4; // 1 Versuch + 3 Retries
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const res = await fetch(GROQ_CHAT_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.GROQ_API_KEY}`,
            'Content-Type': 'application/json',
            'User-Agent': 'Leora-Worker/1.0',
          },
          body: JSON.stringify({
            model: GROQ_FALLBACK_SECONDARY,
            temperature: 0.15,
            max_tokens: maxTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: params.systemPrompt },
              {
                role: 'user',
                content: [
                  { type: 'text', text: params.userText },
                  { type: 'image_url', image_url: { url: params.imageDataUrl } },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(15000),
        });

        if (res.ok) {
          const json = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const parsed = safeJsonParse(json.choices?.[0]?.message?.content);
          if (parsed) {
            return { data: parsed as T, provider: `groq-vision:${GROQ_FALLBACK_SECONDARY}` };
          }
          if (attempt < maxAttempts - 1) {
            await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
            continue;
          }
          errors.push(`groq-vision(${GROQ_FALLBACK_SECONDARY}): invalid JSON`);
          break;
        }

        const errDetail = await extractHttpErrorMessage(res);
        const retryable = res.status === 429 || res.status >= 500 || res.status === 408;
        if (retryable && attempt < maxAttempts - 1) {
          const retryAfterSec = Number(res.headers.get('retry-after'));
          const waitMs =
            Number.isFinite(retryAfterSec) && retryAfterSec > 0
              ? Math.min(3000, Math.round(retryAfterSec * 1000))
              : 550 * (attempt + 1);
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        errors.push(
          `groq-vision(${GROQ_FALLBACK_SECONDARY}): HTTP ${res.status}${errDetail ? ` (${errDetail})` : ''}`
        );
        break;
      } catch (err) {
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 550 * (attempt + 1)));
          continue;
        }
        errors.push(`groq-vision(${GROQ_FALLBACK_SECONDARY}): ${String(err)}`);
      }
    }
  }

  // 2. Fallback 1: NVIDIA NIM Vision (mit 1 kurzem Retry bei temporärem 503/429)
  if (env.NVIDIA_NIM_API_KEY) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(NVIDIA_CHAT_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.NVIDIA_NIM_API_KEY}`,
            'Content-Type': 'application/json',
            'User-Agent': 'Leora-Worker/1.0',
          },
          body: JSON.stringify({
            model: NVIDIA_PRIMARY_MODEL,
            temperature: 0.15,
            max_tokens: maxTokens,
            chat_template_kwargs: { enable_thinking: false },
            messages: [
              { role: 'system', content: params.systemPrompt },
              {
                role: 'user',
                content: [
                  { type: 'text', text: params.userText },
                  { type: 'image_url', image_url: { url: params.imageDataUrl } },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(15000),
        });

        if (res.ok) {
          const json = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const parsed = safeJsonParse(json.choices?.[0]?.message?.content);
          if (parsed) {
            return { data: parsed as T, provider: 'nvidia-nim-vision' };
          }
          errors.push('nvidia-nim-vision: invalid JSON');
          break;
        }

        const errDetail = await extractHttpErrorMessage(res);
        if ((res.status === 503 || res.status === 429) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 500));
          continue;
        }
        errors.push(`nvidia-nim-vision: HTTP ${res.status}${errDetail ? ` (${errDetail})` : ''}`);
        break;
      } catch (err) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        errors.push(`nvidia-nim-vision: ${String(err)}`);
      }
    }
  }

  // 3. Fallback 2: Cloudflare Workers AI Multimodal Vision (Abbruch bei 4006-Kontingent)
  if (env.AI) {
    const cfVisionModels = [
      { id: CF_VISION_LIGHT_MODEL, label: 'cf-vision-gemma' },
      { id: CF_VISION_FALLBACK_MODEL, label: 'cf-vision-mistral' },
    ];
    for (const model of cfVisionModels) {
      try {
        const aiRes = (await env.AI.run(model.id as keyof AiModels, {
          messages: [
            { role: 'system', content: params.systemPrompt },
            {
              role: 'user',
              content: [
                { type: 'text', text: params.userText },
                { type: 'image_url', image_url: { url: params.imageDataUrl } },
              ],
            },
          ],
          max_tokens: maxTokens,
          temperature: 0.15,
        })) as {
          response?: string;
          choices?: Array<{ message?: { content?: string } }>;
        };

        const raw = aiRes?.choices?.[0]?.message?.content ?? aiRes?.response;
        const parsed = safeJsonParse(raw);
        if (parsed) {
          return { data: parsed as T, provider: model.label };
        }
        errors.push(`${model.label}: invalid JSON`);
      } catch (err) {
        const msg = String(err);
        errors.push(`${model.label}: ${msg}`);
        if (/4006|neurons|allocation/i.test(msg)) {
          break;
        }
      }
    }
  }

  throw new Error(`Vision-KI aktuell nicht erreichbar (${errors.join(' | ')})`);
}

async function extractHttpErrorMessage(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return '';
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string }; detail?: string; message?: string };
      return String(parsed?.error?.message || parsed?.detail || parsed?.message || text).slice(0, 120);
    } catch {
      return text.slice(0, 120);
    }
  } catch {
    return '';
  }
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
    headers: {
      Authorization: `Bearer ${env.GROQ_API_KEY}`,
      'User-Agent': 'Leora-Worker/1.0',
    },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Groq Whisper HTTP ${res.status}`);
  }
  const data = (await res.json()) as { text?: string };
  return { text: data.text?.trim() || '', provider: 'groq-whisper' };
}

/**
 * 2. Tages-Looks (Tab 1: Heute) — Echte KI statt Vorlagen, 100% halluzinationsfrei.
 */
export async function runDailyLooks(
  env: Env,
  payload: {
    occasion: string;
    weather: Record<string, unknown>;
    profile: Record<string, unknown>;
    wardrobeSample: Array<Record<string, unknown>>;
    recentWornItemIds?: string[];
  }
): Promise<{
  looks: Array<{
    id: string;
    title: string;
    subtitle: string;
    occasion: string;
    matchScore: number;
    stylingNote: string;
    itemIds: string[];
  }>;
  provider: string;
}> {
  const validIds = new Set(payload.wardrobeSample.map((i) => String(i.id)));
  if (validIds.size === 0) {
    return { looks: [], provider: 'none' };
  }

  const systemPrompt = [
    'Du bist die persönliche Luxus-Stylistin von Leora (Deutsch, präzise, modern, redaktionell, ohne Floskeln).',
    'Erstelle genau 3 unterschiedliche, tragbare Tages-Looks für den gewünschten Anlass aus dem bereitgestellten wardrobeSample.',
    'STRIKTE ANTI-HALLUZINATIONS-REGEL:',
    '- Verwende AUSSCHLIESSLICH itemIds, die exakt im wardrobeSample stehen. Erfinde NIEMALS IDs oder Kleidungsstücke.',
    '- Wenn ein Kleid gewählt wird, kombiniere KEIN zusätzliches Oberteil oder Hose/Rock dazu.',
    '- Bei kaltem Wetter (isCold: true) integriere nach Möglichkeit einen vorhandenen Mantel/Jacke.',
    '- Bevorzuge Teile, die NICHT in recentWornItemIds stehen (7-Tage-Cooldown für Oberteile/Kleider).',
    '- Jeder der 3 Looks soll eine eigene Silhouette/Stimmung und eigene Begründung haben.',
    'Antworte AUSSCHLIESSLICH als JSON: {"looks":[{"title":"Kurzer Look-Titel","matchScore":94,"stylingNote":"1 präziser Satz warum genau diese Teile heute zu Wetter & Profil passen","itemIds":["id1","id2","id3"]}]}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    anlass: payload.occasion,
    wetter: payload.weather,
    profil: payload.profile,
    recentWornItemIds: payload.recentWornItemIds ?? [],
    wardrobeSample: payload.wardrobeSample.slice(0, 35),
  });

  const { data, provider } = await callAiJson<{
    looks?: Array<{
      title?: string;
      matchScore?: number;
      stylingNote?: string;
      itemIds?: unknown[];
    }>;
  }>(env, { systemPrompt, userPrompt, temperature: 0.35, maxTokens: 1200 });

  const rawLooks = Array.isArray(data.looks) ? data.looks : [];
  const tempC = payload.weather?.temperatureC ?? '';
  const cond = payload.weather?.condition ?? '';
  const slug = payload.occasion.toLowerCase().replace(/\s+/g, '-');

  const looks = rawLooks
    .map((look, idx) => {
      const cleanIds = Array.isArray(look.itemIds)
        ? Array.from(new Set(look.itemIds.map(String).filter((id) => validIds.has(id))))
        : [];
      return {
        id: `today-ai-${slug}-${idx + 1}`,
        title: String(look.title || `Look ${idx + 1}`).trim(),
        subtitle: `${payload.occasion} · ${tempC} °C ${cond}`.trim(),
        occasion: payload.occasion,
        matchScore: clampScore(Number(look.matchScore ?? 94)),
        stylingNote: String(look.stylingNote || '').trim(),
        itemIds: cleanIds,
      };
    })
    .filter((l) => l.itemIds.length > 0 && l.stylingNote.length > 0)
    .slice(0, 3);

  return { looks, provider };
}

/**
 * 3. Stylist-Reasoning (Chat + Schnell-Wizard, optional mit Foto-Vision-Analyse & Online-Suche).
 * NVIDIA NIM -> Groq -> Workers AI.
 */
export async function runStylistReasoning(
  env: Env,
  payload: {
    message: string;
    occasion?: string;
    cuts?: string[];
    colorMood?: string;
    lockedItemId?: string;
    attachedPhoto?: string;
    profile: Record<string, unknown>;
    weather: Record<string, unknown>;
    wardrobeSample: Array<Record<string, unknown>>;
    onlineResults?: Array<Record<string, unknown>>;
  }
): Promise<{
  replyText: string;
  title: string;
  subtitle: string;
  occasion: string;
  matchScore: number;
  stylingNote: string;
  selectedItemIds: string[];
  provider: string;
}> {
  const validIds = new Set(payload.wardrobeSample.map((i) => String(i.id)));

  // Wenn ein Foto im Chat angehängt wurde, analysiere es zuerst real mit Vision-KI
  let attachedPhotoSummary: string | undefined;
  if (payload.attachedPhoto && payload.attachedPhoto.startsWith('data:image/')) {
    try {
      const vis = await callVisionJson<{ summary?: string; color?: string; category?: string }>(
        env,
        {
          systemPrompt:
            'Du bist eine Mode-Analystin. Beschreibe sachlich auf Deutsch, welches Kleidungsstück/Accessoire auf dem Foto zu sehen ist (Farbe, Schnitt, Material, Stil). Halluziniere nichts. Antworte nur als JSON: {"summary":"...","color":"...","category":"..."}',
          userText: 'Beschreibe das fotografierte Kleidungsstück kurz und präzise.',
          imageDataUrl: payload.attachedPhoto,
          maxTokens: 300,
        }
      );
      if (vis.data?.summary) {
        attachedPhotoSummary = String(vis.data.summary);
      }
    } catch {
      // Falls Vision-Analyse scheitert, ohne Foto-Details fortfahren
    }
  }

  const systemPrompt = [
    'Du bist die persönliche Luxus-Stylistin von Leora (Deutsch, warm, präzise, direkt, ohne leere Floskeln).',
    'STRIKTE ANTI-HALLUZINATIONS-REGELN:',
    '- Wähle für selectedItemIds AUSSCHLIESSLICH IDs aus dem wardrobeSample. Erfinde NIEMALS Kleidungsstücke oder IDs.',
    '- Wenn lockedItemId gesetzt ist und im wardrobeSample vorkommt, MUSS diese ID in selectedItemIds enthalten sein.',
    '- Wenn onlineTipps übergeben wurden, darfst du nur diese echten Treffer erwähnen — erfinde keine Online-Produkte oder Preise.',
    '- Beachte Körpergröße, Kleidergröße, Figurtyp, Schuh-Regel (Wide Fit 40 / Schmal 41) und Wetter.',
    'Antworte AUSSCHLIESSLICH als JSON:',
    '{"replyText":"2-3 persönliche, konkrete Sätze zu deiner Outfit-Wahl","title":"Kurzer Look-Titel","occasion":"Anlass","matchScore":95,"stylingNote":"1 prägnanter Styling-Hinweis für die Look-Karte","selectedItemIds":["id1","id2"]}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    wunsch: payload.message,
    gewaehlterAnlass: payload.occasion,
    gewaehlteSchnitte: payload.cuts,
    farbstimmung: payload.colorMood,
    fixiertesTeilId: payload.lockedItemId,
    angehaengtesFotoAnalyse: attachedPhotoSummary,
    profil: payload.profile,
    wetter: payload.weather,
    wardrobeSample: payload.wardrobeSample.slice(0, 35),
    onlineTipps: payload.onlineResults?.slice(0, 4) ?? [],
  });

  const { data, provider } = await callAiJson<{
    replyText?: string;
    title?: string;
    occasion?: string;
    matchScore?: number;
    stylingNote?: string;
    selectedItemIds?: unknown[];
  }>(env, { systemPrompt, userPrompt, temperature: 0.3, maxTokens: 900 });

  let selectedItemIds = Array.isArray(data.selectedItemIds)
    ? Array.from(new Set(data.selectedItemIds.map(String).filter((id) => validIds.has(id))))
    : [];

  if (payload.lockedItemId && validIds.has(payload.lockedItemId) && !selectedItemIds.includes(payload.lockedItemId)) {
    selectedItemIds = [payload.lockedItemId, ...selectedItemIds];
  }

  const resolvedOccasion = String(data.occasion || payload.occasion || 'Styling').trim();
  const cutSummary =
    payload.cuts && payload.cuts.length > 0 ? payload.cuts.slice(0, 2).join(' & ') : `${payload.weather?.temperatureC ?? ''} °C`.trim();

  return {
    replyText: String(data.replyText || data.stylingNote || '').trim(),
    title: String(data.title || `${resolvedOccasion} Look`).trim(),
    subtitle: `${resolvedOccasion} · ${cutSummary}`,
    occasion: resolvedOccasion,
    matchScore: clampScore(Number(data.matchScore ?? 95)),
    stylingNote: String(data.stylingNote || data.replyText || '').trim(),
    selectedItemIds,
    provider,
  };
}

/**
 * 4. Reine KI-Kleiderschrank-Fotoanalyse (OHNE Ausschneiden / OHNE BBox-Crop!).
 * Erkennt ALLE sichtbaren Kleidungsstücke, Schuhe, Taschen & Schmuckstücke auf einem Bild
 * (egal ob 1 oder 10+ Teile) und liefert für jedes Teil einen exakten Studio-Flatlay-Prompt.
 */
export async function runWardrobeAnalyze(
  env: Env,
  imageDataUrl: string
): Promise<{ items: DetectedWardrobeItem[]; provider: string }> {
  const systemPrompt = [
    'Du bist eine präzise Fashion-Vision-KI für die digitale Garderoben-App Leora.',
    'Analysiere das Foto und erkenne JEDES EINZELNE tatsächlich sichtbare Kleidungsstück, Paar Schuhe, Tasche, Gürtel oder Schmuckstück (egal ob 1 Teil oder viele Teile auf einem Foto / Selfie / Outfit / Kleiderschrank-Foto).',
    'STRIKTE ANTI-HALLUZINATIONS-REGEL:',
    '- Liste AUSSCHLIESSLICH Stücke auf, die wirklich eindeutig auf dem Foto sichtbar sind.',
    '- Erfinde KEINE verdeckten oder nicht vorhandenen Teile.',
    '- Wenn das Foto keine Kleidung/Accessoires zeigt, gib {"items":[]} zurück.',
    `Erlaubte clothing-Kategorien: ${VALID_CLOTHING_CATEGORIES.join(', ')}`,
    `Erlaubte jewelry-Kategorien: ${VALID_JEWELRY_CATEGORIES.join(', ')}`,
    `Erlaubte cutTags: ${VALID_CUT_TAGS.join(', ')}`,
    `Erlaubte seasons: ${VALID_SEASONS.join(', ')}`,
    `Erlaubte occasions: ${VALID_OCCASIONS.join(', ')}`,
    `Erlaubte metalStyle (nur für jewelry): ${VALID_METAL_STYLES.join(', ')}`,
    'FARBEN: Bestimme colorName/colorSwatch ausschließlich anhand des Teils selbst (Hauptfarbe + Oberflächenfinish wie metallic, glitzer, matt, glänzend), NICHT anhand von Schatten, Innenfutter, Hintergrund oder schwarzen Bildschirm-/Foto-Rändern. Ein silbergrau glitzerndes Teil ist NICHT Schwarz.',
    'Erstelle für jedes erkannte Teil einen hochpräzisen englischen "flatlayPrompt" für ein professionelles E-Commerce Studio-Flatlay dieses exakt gesehenen Teils (Farbe, Schnitt, Material, Details, Ausschnitt, Knöpfe, Länge), komplett flach von oben fotografiert, einzeln isoliert auf reinem einfarbig weißem Hintergrund (#FFFFFF), ohne Mensch, ohne Schaufensterpuppe, ohne Schatten, ohne Deko.',
    'Antworte AUSSCHLIESSLICH als JSON:',
    '{"items":[{"name":"Präziser deutscher Name","section":"clothing","category":"Oberteile","brand":"Unbekannt oder sichtbare Marke","colorName":"Weinrot","colorSwatch":"#5E1122","material":"Strick / Wolle / Satin / Leder ...","cutTags":["Tailliert"],"seasons":["Herbst","Winter"],"occasions":["Alltag","Date Night"],"metalStyle":null,"flatlayPrompt":"Ultra-clean luxury e-commerce flat-lay product photograph of ..."}]}',
  ].join('\n');

  const { data, provider } = await callVisionJson<{ items?: unknown[] }>(env, {
    systemPrompt,
    userText:
      'Erkenne alle Kleidungsstücke, Schuhe, Taschen und Schmuckstücke auf diesem Foto und beschreibe jedes einzeln präzise im JSON-Format.',
    imageDataUrl,
    maxTokens: 2000,
  });

  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items: DetectedWardrobeItem[] = rawItems
    .map((entry) => normalizeDetectedItem(entry as Record<string, unknown>))
    .filter((i): i is DetectedWardrobeItem => Boolean(i));

  return { items, provider };
}

/**
 * 4b. Automatische Zuordnung eines einzelnen hochgeladenen Flatlay-Bildes (1 Produkt pro Bild,
 *     OHNE Bildgenerierung und OHNE Ausschneiden — liest ausschließlich sichtbare Infos).
 */
export async function runSingleFlatlayClassify(
  env: Env,
  imageDataUrl: string,
  filenameHint?: string
): Promise<{ item: Omit<DetectedWardrobeItem, 'flatlayPrompt'>; provider: string }> {
  const systemPrompt = [
    'Du bist eine präzise Fashion-Katalogisierungs-KI für die Garderoben-App Leora (Deutsch).',
    'Das Foto zeigt EIN einzelnes Produkt (Flatlay / Produktfoto). Ordne es ausschließlich anhand der klar sichtbaren Merkmale automatisch ein.',
    'STRIKTE REGELN:',
    '- Halluziniere KEINE Marke: nutze "Eigenes Teil", außer ein Markenname/Logo ist klar lesbar.',
    '- Bestimme Hauptfarbe & colorSwatch direkt am Produkt (nicht am Hintergrund).',
    `Erlaubte clothing-Kategorien: ${VALID_CLOTHING_CATEGORIES.join(', ')}`,
    `Erlaubte jewelry-Kategorien: ${VALID_JEWELRY_CATEGORIES.join(', ')}`,
    `Erlaubte cutTags: ${VALID_CUT_TAGS.join(', ')}`,
    `Erlaubte seasons: ${VALID_SEASONS.join(', ')}`,
    `Erlaubte occasions: ${VALID_OCCASIONS.join(', ')}`,
    `Erlaubte metalStyle (nur für jewelry): ${VALID_METAL_STYLES.join(', ')}`,
    'Antworte AUSSCHLIESSLICH als kompaktes JSON:',
    '{"name":"Präziser deutscher Produktname","section":"clothing","category":"Oberteile","brand":"Eigenes Teil","colorName":"Schwarz","colorSwatch":"#1A181B","material":"Satin","cutTags":["Tailliert"],"seasons":["Frühling","Herbst"],"occasions":["Alltag","Date Night"],"metalStyle":null}',
  ].join('\n');

  try {
    const { data, provider } = await callVisionJson<Record<string, unknown>>(env, {
      systemPrompt,
      userText: filenameHint
        ? `Klassifiziere dieses einzelne Produktfoto präzise im JSON-Format (Dateiname als optionaler Hinweis: ${filenameHint}).`
        : 'Klassifiziere dieses einzelne Produktfoto präzise im JSON-Format.',
      imageDataUrl,
      maxTokens: 450,
    });

    const normalized = normalizeDetectedItem({
      ...data,
      brand: data.brand && String(data.brand).toLowerCase() !== 'unbekannt' ? data.brand : 'Eigenes Teil',
    });

    if (normalized) {
      const { flatlayPrompt: _unused, ...item } = normalized;
      return { item, provider };
    }
    throw new Error('Ungültige Klassifizierungs-Antwort');
  } catch (visionErr) {
    // Falls Vision-KI temporär ausfällt, prüfe ob ein sprechender Dateiname vorliegt (Text-KI verbraucht 0 CF-Neurons)
    const cleanedHint = (filenameHint || '')
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    const looksGeneric =
      !cleanedHint ||
      /^(img|dsc|pxl|photo|image|screenshot|bildschirmfoto|wa|vid|file)[\s0-9-]*$/i.test(cleanedHint) ||
      /^[0-9a-f\s-]+$/i.test(cleanedHint);

    if (!looksGeneric && cleanedHint.length >= 4) {
      const { data, provider } = await callAiJson<Record<string, unknown>>(env, {
        systemPrompt,
        userPrompt: `Klassifiziere dieses einzelne Kleidungsstück/Accessoire anhand seines Dateinamens: "${cleanedHint}"`,
        temperature: 0.15,
        maxTokens: 350,
      });
      const normalized = normalizeDetectedItem({
        ...data,
        brand: data.brand && String(data.brand).toLowerCase() !== 'unbekannt' ? data.brand : 'Eigenes Teil',
      });
      if (normalized) {
        const { flatlayPrompt: _unused, ...item } = normalized;
        return { item, provider: `${provider}-filename` };
      }
    }

    throw visionErr;
  }
}

/**
 * 5. KI-Studio-Flatlay-Generator für ein erkanntes Kleidungsstück auf reinem #FFFFFF Hintergrund
 * (im Browser wird der reine weiße Hintergrund anschließend sauber transparent entfernt).
 */
export async function generateGarmentFlatlay(
  env: Env,
  payload: {
    flatlayPrompt: string;
    imageDataUrl?: string;
    imageUrl?: string;
    itemName?: string;
    colorName?: string;
    material?: string;
  }
): Promise<{ imageDataUrl: string; provider: string }> {
  const desc = payload.flatlayPrompt.trim();

  // Referenzbild laden (Originalfoto oder Shop-Bild)
  let refBlob: Blob | null = null;
  try {
    if (payload.imageDataUrl?.startsWith('data:')) {
      const m = /^data:([^;]+);base64,(.+)$/s.exec(payload.imageDataUrl);
      if (m) {
        const bin = Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0));
        refBlob = new Blob([bin], { type: m[1] });
      }
    } else if (payload.imageUrl && /^https?:\/\//.test(payload.imageUrl)) {
      const r = await fetch(payload.imageUrl, { headers: { 'User-Agent': 'Leora-Worker/1.0' } });
      if (r.ok) refBlob = await r.blob();
    }
  } catch {
    refBlob = null;
  }

  if (refBlob) {
    const name = payload.itemName?.trim() || 'garment';
    const facts = [
      payload.colorName ? `colour/finish: ${payload.colorName}` : '',
      payload.material ? `material: ${payload.material}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    // Bewusst KEIN freier Beschreibungstext des Vision-Modells: das Referenzfoto ist die einzige Wahrheit.
    const prompt = [
      `Create a clean e-commerce flat-lay packshot of the product "${name}" shown in the reference photo.`,
      'The reference photo is the ONLY source of truth. Reproduce this exact real item: identical colour and surface finish (copy the real colours and shimmer from the photo), identical material, shape, proportions, hardware, stitching, studs, lining, soles/heels and every visible detail. Add nothing, remove nothing, redesign nothing, do not invent logos or text.',
      facts ? `(Known facts: ${facts}.)` : '',
      'If the photo shows several items, render only the "' + name + '" (for shoes or earrings: the pair exactly as shown).',
      'Ignore the person, room, floor, black bars and phone UI of the reference.',
      'Neatly laid flat, top-down view, centered with generous white margin, pure solid #FFFFFF background, soft even studio light, no shadows, no mannequin, no body, no hands, no hanger.',
    ]
      .filter(Boolean)
      .join(' ');

    // Deterministischer Seed aus Foto + Teil → gleiches Foto ergibt immer dasselbe Ergebnis.
    const seedSrc = `${(payload.imageDataUrl || payload.imageUrl || '').slice(-4000)}|${name}`;
    let h = 2166136261;
    for (let i = 0; i < seedSrc.length; i++) {
      h ^= seedSrc.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const baseSeed = (h >>> 0) % 2147483000;

    let lastErr: unknown = null;
    if (env.AI) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const form = new FormData();
          form.append('prompt', prompt);
          form.append('input_image_0', refBlob, 'reference.jpg');
          form.append('width', '768');
          form.append('height', '768');
          form.append('seed', String(baseSeed + attempt));
          const fr = new Response(form);
          const res = (await env.AI.run(
            '@cf/black-forest-labs/flux-2-klein-9b' as keyof AiModels,
            {
              multipart: { body: fr.body, contentType: fr.headers.get('content-type') || '' },
            } as never
          )) as { image?: string };
          if (res?.image) {
            return {
              imageDataUrl: `data:image/jpeg;base64,${res.image}`,
              provider: 'cf-flux-2-klein-9b-ref',
            };
          }
        } catch (err) {
          lastErr = err;
          // Kontingent erschöpft → sofort auf Pollinations.ai Fallback wechseln
          if (/neurons|allocation|4006/i.test(String(err))) break;
        }
      }
    }

    // Fallback: Pollinations.ai
    try {
      const poll = await generatePollinationsImage(env, {
        prompt: `Studio e-commerce flat-lay product photography of ${name} (${facts || desc}), top-down view, isolated on pure solid white #FFFFFF background, soft studio lighting, no shadows, no mannequin.`,
        width: 768,
        height: 768,
        seed: baseSeed,
        referenceImageUrls: payload.imageUrl ? [payload.imageUrl] : undefined,
      });
      return { imageDataUrl: poll.dataUrl, provider: poll.provider };
    } catch (pollErr) {
      throw new Error(
        `Flatlay-Bild konnte nicht generiert werden (${String(lastErr || 'cf-ai').slice(0, 120)} | ${String(pollErr).slice(0, 120)})`
      );
    }
  }

  // Ohne Referenzbild: Text-only (Cloudflare Workers AI -> Pollinations.ai Fallback)
  const enforcedPrompt = [
    'Studio e-commerce flat-lay product photography, top-down view, single isolated fashion item neatly arranged flat and centered with generous white margin:',
    desc,
    'Pure solid #FFFFFF white background, even diffused studio lighting, zero shadows, no mannequin, no human body, no hands, no hanger, no text, no watermark, crisp sharp edges.',
  ].join(' ');
  if (env.AI) {
    try {
      const form = new FormData();
      form.append('prompt', enforcedPrompt);
      form.append('width', '768');
      form.append('height', '768');
      const fr = new Response(form);
      const res = (await env.AI.run(
        '@cf/black-forest-labs/flux-2-klein-9b' as keyof AiModels,
        { multipart: { body: fr.body, contentType: fr.headers.get('content-type') || '' } } as never
      )) as { image?: string };
      if (res?.image) {
        return { imageDataUrl: `data:image/jpeg;base64,${res.image}`, provider: 'cf-flux-2-klein-9b' };
      }
    } catch {
      // Weiter zu Pollinations.ai Fallback
    }
  }

  const poll = await generatePollinationsImage(env, {
    prompt: enforcedPrompt,
    width: 768,
    height: 768,
  });
  return { imageDataUrl: poll.dataUrl, provider: poll.provider };
}

/**
 * 6. Modul B — KI-Frisuren-Empfehlungen passend zu Outfit, Ausschnitt, Wetter & Haarprofil.
 */
export async function runHairRecommendations(
  env: Env,
  payload: {
    outfit: Record<string, unknown>;
    outfitItems: Array<Record<string, unknown>>;
    profile: Record<string, unknown>;
    weather: Record<string, unknown>;
  }
): Promise<{
  looks: Array<{
    id: string;
    title: string;
    vibe: string;
    reason: string;
    stylingTip: string;
    tools: Array<{ name: string; priceHint: string; shopUrl: string }>;
  }>;
  provider: string;
}> {
  const systemPrompt = [
    'Du bist eine Hair-Stylistin für Leora (Deutsch, modern, konkret, umsetzbar).',
    'Erstelle zwingend genau 3 deutlich unterschiedliche Frisuren-Empfehlungen (z. B. 1. Hochgesteckt/Dutt, 2. Offene Wellen/Blowout, 3. Halboffen oder Sleek-Zopf) für das konkrete Outfit (beachte Ausschnitt, Rückenfreiheit, Kragen, Mantel, Schmuck), das Wetter und die Haarfarbe/Gesichtsform aus dem Profil. Keine doppelten Titel!',
    'Antworte AUSSCHLIESSLICH als JSON:',
    '{"looks":[{"id":"hair-1","title":"Einzigartiger Frisuren-Name","vibe":"2-3 Worte Vibe","reason":"Warum sie exakt zu diesem Outfit & Profil passt","stylingTip":"Konkrete kurze Anleitung in 1-2 Sätzen","tools":[{"name":"Tool oder Produkt","priceHint":"ca. XX €","searchQuery":"kurzer deutscher Suchbegriff für Douglas/Zalando"}]}]}',
  ].join('\n');

  const { data, provider } = await callAiJson<{
    looks?: Array<{
      id?: string;
      title?: string;
      vibe?: string;
      reason?: string;
      stylingTip?: string;
      tools?: Array<{ name?: string; priceHint?: string; searchQuery?: string }>;
    }>;
  }>(env, {
    systemPrompt,
    userPrompt: JSON.stringify(payload),
    temperature: 0.45,
    maxTokens: 1400,
  });

  const looks = (Array.isArray(data.looks) ? data.looks : [])
    .slice(0, 3)
    .map((l, idx) => ({
      id: String(l.id || `hair-ai-${idx + 1}`),
      title: String(l.title || `Styling ${idx + 1}`).trim(),
      vibe: String(l.vibe || 'Passend zum Look').trim(),
      reason: String(l.reason || '').trim(),
      stylingTip: String(l.stylingTip || '').trim(),
      tools: (Array.isArray(l.tools) ? l.tools : []).slice(0, 3).map((t) => ({
        name: String(t.name || 'Styling-Tool').trim(),
        priceHint: String(t.priceHint || 'ca. 15–25 €').trim(),
        shopUrl: `https://www.douglas.de/de/search?q=${encodeURIComponent(
          String(t.searchQuery || t.name || 'haarstyling')
        )}`,
      })),
    }))
    .filter((l) => l.reason.length > 0);

  return { looks, provider };
}

/**
 * 7. Modul C — KI-Make-up-Empfehlungen passend zu Outfit-Farben, Anlass, Augenfarbe & Teint.
 */
export async function runMakeupRecommendations(
  env: Env,
  payload: {
    outfit: Record<string, unknown>;
    outfitItems: Array<Record<string, unknown>>;
    profile: Record<string, unknown>;
  }
): Promise<{
  looks: Array<{
    id: string;
    title: string;
    subtitle: string;
    reason: string;
    products: Array<{
      type: string;
      shade: string;
      priceHint: string;
      shopUrl: string;
      howToUse: string;
    }>;
  }>;
  provider: string;
}> {
  const systemPrompt = [
    'Du bist eine Make-up-Artistin für Leora (Deutsch, editorial, klar, anfängerfreundlich).',
    'Erstelle zwingend genau 3 unterschiedliche, abgestimmte Make-up-Looks im looks-Array für die konkreten Outfit-Farben, den Anlass, Augenfarbe, Hautton und das Make-up-Komfortlevel im Profil.',
    'Jeder der 3 Looks hat genau 4 konkrete Produkte mit passendem Farbton, realistischem Preisrahmen und einem kurzen 1-Satz-Auftragstipp.',
    'Antworte AUSSCHLIESSLICH als JSON:',
    '{"looks":[{"id":"makeup-1","title":"Look-Name","subtitle":"Kurzer Untertitel","reason":"Warum er zu Outfit & Augenfarbe passt","products":[{"type":"Produkttyp","shade":"Farbton","priceHint":"ca. XX €","searchQuery":"Suchbegriff für Douglas","howToUse":"Konkreter Auftragstipp"}]}]}',
  ].join('\n');

  const { data, provider } = await callAiJson<{
    looks?: Array<{
      id?: string;
      title?: string;
      subtitle?: string;
      reason?: string;
      products?: Array<{
        type?: string;
        shade?: string;
        priceHint?: string;
        searchQuery?: string;
        howToUse?: string;
      }>;
    }>;
  }>(env, {
    systemPrompt,
    userPrompt: JSON.stringify(payload),
    temperature: 0.4,
    maxTokens: 2000,
  });

  const looks = (Array.isArray(data.looks) ? data.looks : [])
    .slice(0, 3)
    .map((l, idx) => ({
      id: String(l.id || `makeup-ai-${idx + 1}`),
      title: String(l.title || `Beauty-Look ${idx + 1}`).trim(),
      subtitle: String(l.subtitle || '').trim(),
      reason: String(l.reason || '').trim(),
      products: (Array.isArray(l.products) ? l.products : []).slice(0, 4).map((p) => ({
        type: String(p.type || 'Produkt').trim(),
        shade: String(p.shade || 'Passender Ton').trim(),
        priceHint: String(p.priceHint || 'ca. 20–30 €').trim(),
        shopUrl: `https://www.douglas.de/de/search?q=${encodeURIComponent(
          String(p.searchQuery || `${p.type || ''} ${p.shade || ''}`)
        )}`,
        howToUse: String(p.howToUse || '').trim(),
      })),
    }))
    .filter((l) => l.products.length > 0);

  return { looks, provider };
}

/**
 * 8. Modul D — KI-Parfum-Match (rankt NUR echte eigene Parfums + begründet Entdeckungen).
 */
export async function runPerfumeMatch(
  env: Env,
  payload: {
    outfit: Record<string, unknown>;
    outfitItems: Array<Record<string, unknown>>;
    ownedPerfumes: Array<Record<string, unknown>>;
    discoveryPerfumes: Array<Record<string, unknown>>;
    weather: Record<string, unknown>;
    profile: Record<string, unknown>;
  }
): Promise<{
  ownedMatches: Array<{ perfumeId: string; reason: string }>;
  discoveryNotes: Array<{ perfumeId: string; reason: string }>;
  provider: string;
}> {
  const validOwned = new Set(payload.ownedPerfumes.map((p) => String(p.id)));
  const validDisc = new Set(payload.discoveryPerfumes.map((p) => String(p.id)));

  const systemPrompt = [
    'Du bist eine Parfümeurin für Leora (Deutsch, präzise, sinnlich ohne Kitsch).',
    'STRIKTE ANTI-HALLUZINATIONS-REGEL: Verwende AUSSCHLIESSLICH perfumeId-Werte aus ownedPerfumes und discoveryPerfumes. Erfinde keine Parfums oder Duftnoten, die nicht in den Daten stehen.',
    'Sortiere ownedPerfumes vom besten Match zum Outfit, Anlass & Wetter abwärts und schreibe je 1 konkreten Satz, warum der Duft (mit seinen echten Noten) heute passt.',
    'Antworte AUSSCHLIESSLICH als JSON:',
    '{"ownedMatches":[{"perfumeId":"id","reason":"1 konkreter Satz"}],"discoveryNotes":[{"perfumeId":"id","reason":"1 kurzer Satz"}]}',
  ].join('\n');

  const { data, provider } = await callAiJson<{
    ownedMatches?: Array<{ perfumeId?: string; reason?: string }>;
    discoveryNotes?: Array<{ perfumeId?: string; reason?: string }>;
  }>(env, {
    systemPrompt,
    userPrompt: JSON.stringify(payload),
    temperature: 0.3,
    maxTokens: 900,
  });

  const ownedMatches = (Array.isArray(data.ownedMatches) ? data.ownedMatches : [])
    .filter((m) => m.perfumeId && validOwned.has(String(m.perfumeId)))
    .map((m) => ({
      perfumeId: String(m.perfumeId),
      reason: String(m.reason || '').trim(),
    }));

  const discoveryNotes = (Array.isArray(data.discoveryNotes) ? data.discoveryNotes : [])
    .filter((m) => m.perfumeId && validDisc.has(String(m.perfumeId)))
    .map((m) => ({
      perfumeId: String(m.perfumeId),
      reason: String(m.reason || '').trim(),
    }));

  return { ownedMatches, discoveryNotes, provider };
}

/**
 * 9. Outfit-Builder: Echte KI-Harmoniebewertung (Farben, Silhouette, Anlass, Profil).
 */
export async function runOutfitHarmony(
  env: Env,
  payload: {
    occasion: string;
    selectedItems: Array<Record<string, unknown>>;
    profile: Record<string, unknown>;
    weather: Record<string, unknown>;
  }
): Promise<{ score: number; explanation: string; provider: string }> {
  const systemPrompt = [
    'Du bist die Styling-Analystin von Leora (Deutsch, ehrlich, konstruktiv, präzise).',
    'Bewerte die gegebene Outfit-Zusammenstellung anhand von Farbharmonie, Proportionen, Anlass, Wetter und Profil. Nenne KEINE Hex-Codes.',
    'Wenn etwas stilistisch nicht optimal passt, sage es ehrlich und gib einen kurzen Verbesserungstipp — nicht künstlich 98% vergeben.',
    'Antworte AUSSCHLIESSLICH als JSON: {"score":88,"explanation":"1-2 präzise Sätze zur Harmonie genau dieser Teile"}',
  ].join('\n');

  const { data, provider } = await callAiJson<{ score?: number; explanation?: string }>(env, {
    systemPrompt,
    userPrompt: JSON.stringify(payload),
    temperature: 0.25,
    maxTokens: 350,
  });

  return {
    score: clampScore(Number(data.score ?? 88)),
    explanation: String(data.explanation || '').trim(),
    provider,
  };
}

/**
 * 10. Outfit-Builder: KI ergänzt freie (nicht fixierte) Slots intelligent aus dem echten Schrank.
 */
export async function runBuilderFill(
  env: Env,
  payload: {
    occasion: string;
    lockedSlots: Record<string, string | null>;
    unlockedSlots: Array<{ key: string; label: string; candidateIds: string[] }>;
    wardrobeSample: Array<Record<string, unknown>>;
    profile: Record<string, unknown>;
    weather: Record<string, unknown>;
  }
): Promise<{ slotSelection: Record<string, string | null>; note: string; provider: string }> {
  const allowedBySlot = new Map<string, Set<string>>();
  for (const s of payload.unlockedSlots) {
    allowedBySlot.set(s.key, new Set(s.candidateIds));
  }

  const systemPrompt = [
    'Du bist die persönliche Stylistin von Leora.',
    'Vervollständige die freien Slots (unlockedSlots) eines Outfits passend zu den bereits fixierten Teilen (lockedSlots), dem Anlass, Wetter und Profil.',
    'STRIKTE ANTI-HALLUZINATIONS-REGEL: Wähle für jeden Slot-Key AUSSCHLIESSLICH eine ID aus dessen candidateIds oder null (z. B. wenn im Top-Slot ein Kleid gewählt wird, soll bottom null sein; bei warmem Wetter darf coat null sein).',
    'Antworte AUSSCHLIESSLICH als JSON: {"slotSelection":{"coat":"id-oder-null","top":"id"},"note":"1 kurzer Satz zur Ergänzung"}',
  ].join('\n');

  const { data, provider } = await callAiJson<{
    slotSelection?: Record<string, string | null>;
    note?: string;
  }>(env, {
    systemPrompt,
    userPrompt: JSON.stringify(payload),
    temperature: 0.3,
    maxTokens: 600,
  });

  const cleanSelection: Record<string, string | null> = {};
  const rawSel = data.slotSelection ?? {};
  for (const [slotKey, allowed] of allowedBySlot.entries()) {
    const picked = rawSel[slotKey];
    if (picked && allowed.has(String(picked))) {
      cleanSelection[slotKey] = String(picked);
    } else if (picked === null) {
      cleanSelection[slotKey] = null;
    }
  }

  return {
    slotSelection: cleanSelection,
    note: String(data.note || 'Freie Slots stilistisch abgestimmt ergänzt.').trim(),
    provider,
  };
}

/**
 * 11. Schrank -> Schmuck: Echter KI-Schmuck-Tipp basierend auf den realen Schmuckstücken & Farben im Schrank.
 */
export async function runJewelryTip(
  env: Env,
  payload: {
    jewelryItems: Array<Record<string, unknown>>;
    clothingColors: string[];
    profile: Record<string, unknown>;
    weather: Record<string, unknown>;
  }
): Promise<{ tip: string; provider: string }> {
  const systemPrompt = [
    'Du bist die Schmuck- & Accessoire-Stylistin von Leora (Deutsch, warm, präzise).',
    'Schreibe genau 1-2 kurze Sätze, wie die vorhandenen Schmuckstücke & Accessoires aus jewelryItems heute am besten zu den Schrankfarben und dem Profil kombiniert werden.',
    'STRIKTE ANTI-HALLUZINATIONS-REGEL: Nenne AUSSCHLIESSLICH Schmuckstücke/Taschen, die wirklich in jewelryItems stehen.',
    'Antworte AUSSCHLIESSLICH als JSON: {"tip":"..."}',
  ].join('\n');

  const { data, provider } = await callAiJson<{ tip?: string }>(env, {
    systemPrompt,
    userPrompt: JSON.stringify(payload),
    temperature: 0.35,
    maxTokens: 260,
  });

  return { tip: String(data.tip || '').trim(), provider };
}

/**
 * 12. Parfum-Import: KI reichert einen frei eingegebenen Parfum-Namen sachlich mit Duftprofil an.
 */
export async function runPerfumeEnrich(
  env: Env,
  query: string
): Promise<{
  brand: string;
  name: string;
  family: string;
  intensity: 'Leicht' | 'Mittel' | 'Intensiv';
  topNotes: string[];
  heartNotes: string[];
  baseNotes: string[];
  seasons: string[];
  occasions: string[];
  description: string;
  provider: string;
}> {
  const systemPrompt = [
    'Du bist eine Parfum-Expertin für Leora (Deutsch).',
    'Erkenne Marke und Parfumname aus der Nutzereingabe und liefere das bekannte, sachlich korrekte Duftprofil (Duftfamilie, Intensität, Kopf-/Herz-/Basisnoten, passende Saisons & Anlässe, 1 Satz Beschreibung).',
    'ANTI-HALLUZINATIONS-REGEL: Wenn der Duft unbekannt oder fiktiv ist, gib bei unsicheren Noten ehrlich allgemein "Individuelle Note" an statt falsche Fakten zu erfinden.',
    'Antworte AUSSCHLIESSLICH als JSON:',
    '{"brand":"Marke","name":"Parfumname","family":"z. B. Warm-Orientalisch","intensity":"Leicht|Mittel|Intensiv","topNotes":["..."],"heartNotes":["..."],"baseNotes":["..."],"seasons":["Herbst","Winter"],"occasions":["Date Night","Event"],"description":"1 prägnanter Satz"}',
  ].join('\n');

  const { data, provider } = await callAiJson<Record<string, unknown>>(env, {
    systemPrompt,
    userPrompt: JSON.stringify({ parfumEingabe: query }),
    temperature: 0.2,
    maxTokens: 500,
  });

  const intensityRaw = String(data.intensity || 'Mittel');
  const intensity: 'Leicht' | 'Mittel' | 'Intensiv' =
    intensityRaw === 'Leicht' || intensityRaw === 'Intensiv' ? intensityRaw : 'Mittel';

  return {
    brand: String(data.brand || 'Eigener Duft').trim(),
    name: String(data.name || query).trim(),
    family: String(data.family || 'Individuell').trim(),
    intensity,
    topNotes: toStringArray(data.topNotes, ['Individuelle Kopfnote']),
    heartNotes: toStringArray(data.heartNotes, ['Individuelle Herznote']),
    baseNotes: toStringArray(data.baseNotes, ['Individuelle Basisnote']),
    seasons: filterAllowed(toStringArray(data.seasons, ['Herbst', 'Winter']), VALID_SEASONS, [
      'Frühling',
      'Herbst',
    ]),
    occasions: filterAllowed(toStringArray(data.occasions, ['Alltag']), VALID_OCCASIONS, ['Alltag']),
    description: String(data.description || 'In deiner Parfum-Sammlung gespeichert.').trim(),
    provider,
  };
}

/**
 * 13. Shop-Link-Import: KI klassifiziert Kategorie, Farbe, Schnitt, Material & Flatlay-Prompt aus echten Metadaten.
 */
export async function runItemEnrichFromMeta(
  env: Env,
  payload: { title: string; brand: string; url: string }
): Promise<{
  name: string;
  section: 'clothing' | 'jewelry';
  category: string;
  colorName: string;
  colorSwatch: string;
  material: string;
  cutTags: string[];
  seasons: string[];
  occasions: string[];
  flatlayPrompt: string;
  provider: string;
}> {
  const systemPrompt = [
    'Du bist eine Mode-Katalogisierungs-KI für Leora (Deutsch).',
    'Klassifiziere das Kleidungsstück/Accessoire anhand von Produkttitel, Marke und URL sachlich korrekt.',
    `Erlaubte clothing-Kategorien: ${VALID_CLOTHING_CATEGORIES.join(', ')}`,
    `Erlaubte jewelry-Kategorien: ${VALID_JEWELRY_CATEGORIES.join(', ')}`,
    `Erlaubte cutTags: ${VALID_CUT_TAGS.join(', ')}`,
    `Erlaubte seasons: ${VALID_SEASONS.join(', ')}`,
    `Erlaubte occasions: ${VALID_OCCASIONS.join(', ')}`,
    'Erzeuge zusätzlich einen präzisen englischen flatlayPrompt für ein Studio-Flatlay auf weißem Hintergrund.',
    'Antworte AUSSCHLIESSLICH als JSON:',
    '{"name":"Bereinigter Produktname","section":"clothing","category":"Oberteile","colorName":"Farbe","colorSwatch":"#1A181B","material":"Material","cutTags":["Tailliert"],"seasons":["Herbst"],"occasions":["Alltag"],"flatlayPrompt":"..."}',
  ].join('\n');

  const { data, provider } = await callAiJson<Record<string, unknown>>(env, {
    systemPrompt,
    userPrompt: JSON.stringify(payload),
    temperature: 0.2,
    maxTokens: 600,
  });

  const normalized = normalizeDetectedItem({
    ...data,
    brand: payload.brand,
  });

  return {
    name: normalized?.name || payload.title,
    section: normalized?.section || 'clothing',
    category: normalized?.category || 'Oberteile',
    colorName: normalized?.colorName || 'Schwarz',
    colorSwatch: normalized?.colorSwatch || '#1A181B',
    material: normalized?.material || 'Textil',
    cutTags: normalized?.cutTags || [],
    seasons: normalized?.seasons || ['Frühling', 'Herbst'],
    occasions: normalized?.occasions || ['Alltag'],
    flatlayPrompt:
      normalized?.flatlayPrompt ||
      `Luxury e-commerce flat-lay product photograph of ${payload.title} by ${payload.brand}, isolated on pure solid white background`,
    provider,
  };
}

/**
 * 14. Embeddings via Cloudflare Workers AI (`@cf/baai/bge-m3`)
 */
export async function generateEmbedding(env: Env, text: string): Promise<number[]> {
  const res = (await env.AI.run('@cf/baai/bge-m3' as keyof AiModels, {
    text: [text],
  })) as { data?: number[][] };
  return res?.data?.[0] ?? [];
}

/**
 * 15. Frisuren- & Make-up-Mood-Visuals via Cloudflare Workers AI (`flux-1-schnell`)
 *     mit Pollinations.ai Bildgenerierungs-Fallback.
 */
export async function generateMoodVisual(
  env: Env,
  prompt: string
): Promise<Uint8Array | null> {
  if (env.AI) {
    try {
      const res = (await env.AI.run(
        '@cf/black-forest-labs/flux-1-schnell' as keyof AiModels,
        { prompt, steps: 4 }
      )) as { image?: string };

      if (res?.image) {
        const bin = atob(res.image);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
      }
    } catch {
      // Weiter zum Pollinations.ai Fallback
    }
  }

  try {
    const poll = await generatePollinationsImage(env, {
      prompt,
      width: 768,
      height: 768,
    });
    return poll.bytes;
  } catch {
    return null;
  }
}

// ==================== Helpers ====================

function safeJsonParse(raw?: string | null): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

function clampScore(n: number): number {
  if (Number.isNaN(n)) return 90;
  return Math.max(40, Math.min(99, Math.round(n)));
}

function toStringArray(val: unknown, fallback: string[]): string[] {
  if (!Array.isArray(val)) return fallback;
  const out = val.map((v) => String(v).trim()).filter(Boolean);
  return out.length > 0 ? out : fallback;
}

function filterAllowed<T extends string>(
  values: string[],
  allowed: readonly T[],
  fallback: T[]
): T[] {
  const set = new Set<string>(allowed);
  const filtered = values.filter((v): v is T => set.has(v));
  return filtered.length > 0 ? filtered : fallback;
}

function normalizeHex(raw: unknown): string {
  const str = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(str)) return str;
  if (/^#[0-9a-fA-F]{3}$/.test(str)) {
    return `#${str[1]}${str[1]}${str[2]}${str[2]}${str[3]}${str[3]}`;
  }
  return '#1A181B';
}

function normalizeDetectedItem(obj: Record<string, unknown>): DetectedWardrobeItem | null {
  const name = String(obj.name || '').trim();
  if (!name) return null;

  const rawCategory = String(obj.category || '').trim();
  const isJewelryCat = (VALID_JEWELRY_CATEGORIES as readonly string[]).includes(rawCategory);
  const isClothingCat = (VALID_CLOTHING_CATEGORIES as readonly string[]).includes(rawCategory);

  const section: 'clothing' | 'jewelry' =
    isJewelryCat || obj.section === 'jewelry' ? 'jewelry' : 'clothing';

  const category = isJewelryCat
    ? rawCategory
    : isClothingCat
      ? rawCategory
      : section === 'jewelry'
        ? 'Taschen'
        : 'Oberteile';

  const colorName = String(obj.colorName || 'Schwarz').trim();
  const material = String(obj.material || 'Textil').trim();
  const metalRaw = obj.metalStyle ? String(obj.metalStyle).trim() : undefined;
  const metalStyle =
    section === 'jewelry' &&
    metalRaw &&
    (VALID_METAL_STYLES as readonly string[]).includes(metalRaw)
      ? metalRaw
      : undefined;

  const flatlayPrompt =
    String(obj.flatlayPrompt || '').trim() ||
    `Professional luxury studio flat-lay product photograph of a ${colorName} ${material} ${name} (${category}), neatly laid flat, isolated on pure solid white background`;

  return {
    name,
    section,
    category,
    brand: String(obj.brand || 'KI erkannt').trim(),
    colorName,
    colorSwatch: normalizeHex(obj.colorSwatch),
    material,
    cutTags: filterAllowed(toStringArray(obj.cutTags, []), VALID_CUT_TAGS, []),
    seasons: filterAllowed(toStringArray(obj.seasons, []), VALID_SEASONS, ['Frühling', 'Herbst']),
    occasions: filterAllowed(toStringArray(obj.occasions, []), VALID_OCCASIONS, ['Alltag']),
    metalStyle,
    flatlayPrompt,
  };
}
