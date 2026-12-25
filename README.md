# Atelier Wardrobe

Luxuriöse, einhändig bedienbare **iOS-Home-Screen-PWA** für Kleiderschrank, KI-Styling, Beauty- & Duft-Abstimmung und virtuelle Anprobe — komplett lauffähig zu **0 € Betriebskosten** (100 % TypeScript/WASM, kein Python, keine Gemini API).

## Highlights
- **Signature Burgundy & Gold Design System** (`src/styles/tokens.css`, WCAG-AA): Tiefes Burgund (`#3A0B14`), Satin-Burgund (`#4E1420`), warmes Lookbook-Creme (`#FAF6EE`) & Champagner-Gold (`#D4AF37`).
- **5 Apple-HIG Keep-Alive Tabs:** `Heute` (< 20-Sek.-Morgenroutine mit Live-Wetter & 1-Tap-Item-Swap), `Schrank` (`Kleidung | Schmuck | Parfums`, `.searchable`, Smart Foto-Scan, Kamera-Serienmodus, Shop-Link, Parfum-Seed-DB), `Stylist` (`Auswahl` mit Progressive Disclosure & `Freier Chat` mit Live-Wellenform-Spracheingabe), `Outfits` (Lookbook, Tragekalender mit 7-Tage-Cooldown, Slot- & Free-Canvas-Builder) und `Profil` (Digitaler Twin, Maße, Farbtyp, Wide-Fit-Schuhregel 40–41, Wunsch-Shops, Single-Token-Pairing).
- **4 Kontext-Module („Look vollenden“):** On-Demand Virtuelle Anprobe (Twin), ausschnitt-aware Frisuren, Make-up mit 1-Satz-Anwendungshilfe & Parfum-Match.
- **Local-First & Sofort-Erlebnis:** Funktioniert dank `Dexie.js` (IndexedDB + `navigator.storage.persist()`), `MiniSearch` und realistischen Seed-Daten sofort beim ersten Öffnen — auch ohne API-Keys.

---

## Lokaler Start

```bash
npm install
npm run dev
```

Die App startet unter `http://localhost:5173`. Für den lokalen Cloudflare Worker (optional in einem zweiten Terminal):

```bash
npm run db:migrate:local
npm run worker:dev
```

---

## Cloudflare Deploy (0 € Free Tier)

1. **D1 Datenbank & R2 Bucket anlegen:**
   ```bash
   npx wrangler d1 create atelier-wardrobe-db
   npx wrangler r2 bucket create atelier-wardrobe-media
   ```
   Die erzeugte `database_id` in `wrangler.toml` eintragen.

2. **SQL-Migration ausführen:**
   ```bash
   npm run db:migrate:remote
   ```

3. **Kostenlose API-Secrets setzen** (siehe `.env.example`):
   ```bash
   npx wrangler secret put GROQ_API_KEY
   npx wrangler secret put NVIDIA_NIM_API_KEY
   npx wrangler secret put TAVILY_API_KEY
   # Optional:
   npx wrangler secret put HF_TOKEN
   npx wrangler secret put VAPID_PUBLIC_KEY
   npx wrangler secret put VAPID_PRIVATE_KEY
   ```

4. **Worker & Frontend deployen:**
   ```bash
   npm run worker:deploy
   npm run build
   # dist/ z. B. auf Cloudflare Pages deployen
   ```

5. **Auf dem iPhone installieren:** URL in Safari öffnen → Teilen → **„Zum Home-Bildschirm“**.
