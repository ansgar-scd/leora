import type { Env } from './types';

/**
 * Sauber abstrahiertes Media-Storage-Interface (Standard: Cloudflare R2,
 * alternativ nahtlos umschaltbar auf Supabase Free Tier).
 */
export interface MediaStorage {
  putObject(key: string, body: ArrayBuffer | Uint8Array | string, contentType: string): Promise<string>;
  getObject(key: string): Promise<{ body: ReadableStream; contentType: string } | null>;
}

class R2MediaStorage implements MediaStorage {
  constructor(private bucket: R2Bucket) {}

  async putObject(
    key: string,
    body: ArrayBuffer | Uint8Array | string,
    contentType: string
  ): Promise<string> {
    await this.bucket.put(key, body, { httpMetadata: { contentType } });
    return `/api/media/${encodeURIComponent(key)}`;
  }

  async getObject(key: string): Promise<{ body: ReadableStream; contentType: string } | null> {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return {
      body: obj.body,
      contentType: obj.httpMetadata?.contentType || 'application/octet-stream',
    };
  }
}

class SupabaseMediaStorage implements MediaStorage {
  constructor(
    private url: string,
    private serviceKey: string,
    private bucket: string
  ) {}

  async putObject(
    key: string,
    body: ArrayBuffer | Uint8Array | string,
    contentType: string
  ): Promise<string> {
    const endpoint = `${this.url}/storage/v1/object/${this.bucket}/${key}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.serviceKey}`,
        'Content-Type': contentType,
        'x-upsert': 'true',
      },
      body: body as BodyInit,
    });
    if (!res.ok) throw new Error(`Supabase upload failed: ${res.status}`);
    return `${this.url}/storage/v1/object/public/${this.bucket}/${key}`;
  }

  async getObject(key: string): Promise<{ body: ReadableStream; contentType: string } | null> {
    const res = await fetch(`${this.url}/storage/v1/object/public/${this.bucket}/${key}`);
    if (!res.ok || !res.body) return null;
    return {
      body: res.body,
      contentType: res.headers.get('content-type') || 'application/octet-stream',
    };
  }
}

class InlineDataUrlStorage implements MediaStorage {
  async putObject(
    _key: string,
    body: ArrayBuffer | Uint8Array | string,
    contentType: string
  ): Promise<string> {
    if (typeof body === 'string') return body;
    const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return `data:${contentType};base64,${btoa(bin)}`;
  }

  async getObject(_key: string): Promise<{ body: ReadableStream; contentType: string } | null> {
    return null;
  }
}

export function createMediaStorage(env: Env): MediaStorage {
  if (env.STORAGE_PROVIDER === 'supabase' && env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY) {
    return new SupabaseMediaStorage(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_KEY,
      env.SUPABASE_BUCKET || 'atelier-media'
    );
  }
  if (env.MEDIA_BUCKET) {
    return new R2MediaStorage(env.MEDIA_BUCKET);
  }
  return new InlineDataUrlStorage();
}
