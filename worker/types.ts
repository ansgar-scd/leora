export interface Env {
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  AI: Ai;
  ASSETS?: Fetcher;
  APP_NAME: string;
  DEFAULT_CITY: string;
  STORAGE_PROVIDER?: 'r2' | 'supabase';

  // Secrets (via `wrangler secret put`)
  GROQ_API_KEY?: string;
  NVIDIA_NIM_API_KEY?: string;
  TAVILY_API_KEY?: string;
  GOOGLE_CSE_API_KEY?: string;
  GOOGLE_CSE_CX?: string;
  HF_TOKEN?: string;
  POLLINATIONS_API_KEY?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_KEY?: string;
  SUPABASE_BUCKET?: string;
}
