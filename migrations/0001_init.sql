-- Atelier Wardrobe — Cloudflare D1 Initial Schema
-- Migration 0001_init.sql

PRAGMA foreign_keys = ON;

-- 1. Single-Token Pairing & Nutzer-Kontext (kein E-Mail/Passwort-Zwang)
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  pairing_token_hash TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Profil, Körperanalyse, Schuhe, Beauty & Einstellungen
CREATE TABLE IF NOT EXISTS profiles (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Leora',
  height_cm INTEGER NOT NULL DEFAULT 170,
  clothing_size TEXT NOT NULL DEFAULT 'S / 36',
  body_type TEXT NOT NULL DEFAULT 'Sanduhr',
  optional_measurements_json TEXT,
  face_shape TEXT NOT NULL DEFAULT 'Oval',
  hair_color TEXT NOT NULL DEFAULT 'Mittelbraun',
  eye_color TEXT NOT NULL DEFAULT 'Braun',
  skin_tone TEXT NOT NULL DEFAULT 'Hell',
  recommended_palette_json TEXT NOT NULL DEFAULT '[]',
  shoe_size_range TEXT NOT NULL DEFAULT '40–41',
  shoe_width_note TEXT NOT NULL DEFAULT 'Breite Füße · Wide Fit bevorzugt',
  shoe_fit_rule TEXT NOT NULL DEFAULT 'Wide Fit → Gr. 40 | Schmal geschnitten → Gr. 41',
  preferred_shoe_lines_json TEXT NOT NULL DEFAULT '["ASOS Wide Fit","Zara Wide Fit","Mango"]',
  preferred_cuts_json TEXT NOT NULL DEFAULT '["Tailliert","Körperbetont","Rückenbetont"]',
  wishlist_shops_json TEXT NOT NULL DEFAULT '["Zara","Mango","Zalando","Massimo Dutti"]',
  fragrance_direction TEXT NOT NULL DEFAULT 'Warm-floral, intensiv',
  makeup_comfort TEXT NOT NULL DEFAULT 'Soft Glam',
  twin_front_url TEXT,
  twin_back_url TEXT,
  comfyui_endpoint TEXT,
  morning_reminder_time TEXT DEFAULT '06:30',
  city TEXT NOT NULL DEFAULT 'Düsseldorf',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Schrank-Teile (Kleidung & Schmuck/Accessoires)
CREATE TABLE IF NOT EXISTS wardrobe_items (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  section TEXT NOT NULL CHECK (section IN ('clothing', 'jewelry')),
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  brand TEXT,
  size TEXT,
  color_name TEXT NOT NULL,
  color_swatch TEXT NOT NULL,
  metal_style TEXT,
  cut_tags_json TEXT NOT NULL DEFAULT '[]',
  material TEXT,
  seasons_json TEXT NOT NULL DEFAULT '[]',
  occasions_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'laundry', 'archived')),
  studio_image_url TEXT NOT NULL,
  original_image_url TEXT,
  source_url TEXT,
  wear_count INTEGER NOT NULL DEFAULT 0,
  last_worn_at TEXT,
  embedding_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_wardrobe_workspace_section ON wardrobe_items(workspace_id, section, status);

-- 4. Parfums (Eigene Sammlung & Wunsch-/Online-Tipps)
CREATE TABLE IF NOT EXISTS perfumes (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand TEXT NOT NULL,
  owned INTEGER NOT NULL DEFAULT 1,
  family TEXT NOT NULL,
  intensity TEXT NOT NULL,
  top_notes_json TEXT NOT NULL DEFAULT '[]',
  heart_notes_json TEXT NOT NULL DEFAULT '[]',
  base_notes_json TEXT NOT NULL DEFAULT '[]',
  seasons_json TEXT NOT NULL DEFAULT '[]',
  occasions_json TEXT NOT NULL DEFAULT '[]',
  image_url TEXT,
  price_hint TEXT,
  shop_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Gespeicherte Outfits & Lookbook
CREATE TABLE IF NOT EXISTS outfits (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subtitle TEXT,
  occasion TEXT NOT NULL,
  match_score INTEGER NOT NULL DEFAULT 95,
  styling_note TEXT,
  item_ids_json TEXT NOT NULL DEFAULT '[]',
  online_tips_json TEXT NOT NULL DEFAULT '[]',
  is_favorite INTEGER NOT NULL DEFAULT 0,
  canvas_layout_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Tragekalender & 7-Tage-Cooldown-Signale
CREATE TABLE IF NOT EXISTS wear_logs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  outfit_id TEXT,
  outfit_title TEXT NOT NULL,
  occasion TEXT NOT NULL,
  item_ids_json TEXT NOT NULL DEFAULT '[]',
  worn_date TEXT NOT NULL,
  positive_signal INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_wear_logs_date ON wear_logs(workspace_id, worn_date DESC);

-- 7. VTON Cache (strikt nach outfit_id + view + layers)
CREATE TABLE IF NOT EXISTS vton_cache (
  cache_key TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  outfit_id TEXT NOT NULL,
  view_mode TEXT NOT NULL,
  layers_key TEXT NOT NULL,
  result_image_url TEXT NOT NULL,
  provider TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 8. Frisuren- & Make-up-Mood-Visual Cache (1x pro Look/Profil-Kombination)
CREATE TABLE IF NOT EXISTS mood_cache (
  cache_key TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('hair', 'makeup')),
  image_url TEXT NOT NULL,
  prompt_summary TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9. Web Push Subscriptions (Morgen-Erinnerung & VTON-Fertigstellung)
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  reminder_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
