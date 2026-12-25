/**
 * Hochwertige, freigestellte Studio-Illustrationen als SVG-Data-URIs.
 * Sorgt dafür, dass jedes Teil auf dem #FAF6EE Creme-Canvas sofort wie ein
 * sauberes Boutique-Produktfoto wirkt — komplett offline und ohne externe Bildfehler.
 */

function toDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export const STUDIO_ART = {
  coatBurgundy: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 280">
      <defs>
        <linearGradient id="cb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#6B1426"/>
          <stop offset="100%" stop-color="#3E0914"/>
        </linearGradient>
      </defs>
      <path d="M88 32 L120 52 L152 32 L182 48 L206 168 L178 176 L166 106 L172 252 L68 252 L74 106 L62 176 L34 168 L58 48 Z" fill="url(#cb)"/>
      <path d="M94 34 L120 96 L146 34 L132 28 L120 46 L108 28 Z" fill="#2A050D"/>
      <path d="M88 32 L106 104 L120 96 L94 34 Z" fill="#7D1B2F"/>
      <path d="M152 32 L134 104 L120 96 L146 34 Z" fill="#7D1B2F"/>
      <line x1="120" y1="96" x2="120" y2="252" stroke="#28050C" stroke-width="2"/>
      <circle cx="110" cy="126" r="4" fill="#22040A" stroke="#D4AF37" stroke-width="1"/>
      <circle cx="130" cy="126" r="4" fill="#22040A" stroke="#D4AF37" stroke-width="1"/>
      <circle cx="110" cy="154" r="4" fill="#22040A" stroke="#D4AF37" stroke-width="1"/>
      <circle cx="130" cy="154" r="4" fill="#22040A" stroke="#D4AF37" stroke-width="1"/>
      <rect x="82" y="170" width="24" height="5" rx="2" fill="#2B060E" opacity="0.7"/>
      <rect x="134" y="170" width="24" height="5" rx="2" fill="#2B060E" opacity="0.7"/>
    </svg>
  `),

  blazerBlack: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 280">
      <defs>
        <linearGradient id="bb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#2D2A2E"/>
          <stop offset="100%" stop-color="#141215"/>
        </linearGradient>
      </defs>
      <path d="M86 38 L120 60 L154 38 L184 54 L204 172 L176 178 L164 110 L168 228 L72 228 L76 110 L64 178 L36 172 L56 54 Z" fill="url(#bb)"/>
      <path d="M90 40 L120 116 L150 40 L132 34 L120 52 L108 34 Z" fill="#0B0A0C"/>
      <path d="M86 38 L108 122 L120 116 L94 40 Z" fill="#3B373D"/>
      <path d="M154 38 L132 122 L120 116 L146 40 Z" fill="#3B373D"/>
      <circle cx="120" cy="144" r="4.5" fill="#D4AF37"/>
      <circle cx="120" cy="168" r="4.5" fill="#D4AF37"/>
    </svg>
  `),

  trenchCamel: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 280">
      <defs>
        <linearGradient id="tc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#D4B28C"/>
          <stop offset="100%" stop-color="#A8845E"/>
        </linearGradient>
      </defs>
      <path d="M86 30 L120 50 L154 30 L184 48 L206 168 L178 175 L166 106 L176 254 L64 254 L74 106 L62 175 L34 168 L56 48 Z" fill="url(#tc)"/>
      <path d="M92 32 L120 92 L148 32" fill="#8C6A47"/>
      <rect x="70" y="138" width="100" height="12" rx="4" fill="#9A7652"/>
      <rect x="112" y="136" width="16" height="16" rx="3" fill="none" stroke="#5C4026" stroke-width="3"/>
    </svg>
  `),

  knitCream: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 260">
      <defs>
        <linearGradient id="kc" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F5EFE4"/>
          <stop offset="100%" stop-color="#E2D5C1"/>
        </linearGradient>
      </defs>
      <path d="M88 38 C100 54 140 54 152 38 L182 56 L204 178 L174 184 L162 114 L164 222 L76 222 L78 114 L66 184 L36 178 L58 56 Z" fill="url(#kc)" stroke="#C8B79E" stroke-width="2"/>
      <path d="M90 40 C102 58 138 58 150 40" fill="none" stroke="#C8B79E" stroke-width="5" stroke-linecap="round"/>
      <g stroke="#D1C1AA" stroke-width="1.5" opacity="0.65">
        <line x1="94" y1="68" x2="94" y2="212"/>
        <line x1="108" y1="68" x2="108" y2="212"/>
        <line x1="120" y1="68" x2="120" y2="212"/>
        <line x1="132" y1="68" x2="132" y2="212"/>
        <line x1="146" y1="68" x2="146" y2="212"/>
      </g>
      <rect x="76" y="208" width="88" height="14" rx="3" fill="#DACAB2"/>
    </svg>
  `),

  silkBlouseIvory: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 260">
      <path d="M90 36 L120 76 L150 36 L180 54 L200 176 L174 182 L162 110 L164 220 L76 220 L78 110 L66 182 L40 176 L60 54 Z" fill="#FBF8F2" stroke="#D5C8B5" stroke-width="2"/>
      <path d="M90 36 L120 82 L150 36" fill="none" stroke="#C9B9A3" stroke-width="2"/>
      <line x1="120" y1="82" x2="120" y2="220" stroke="#DDD1BF" stroke-width="2"/>
      <circle cx="120" cy="108" r="2.5" fill="#C9B9A3"/>
      <circle cx="120" cy="136" r="2.5" fill="#C9B9A3"/>
      <circle cx="120" cy="164" r="2.5" fill="#C9B9A3"/>
    </svg>
  `),

  topBlackOffShoulder: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 250">
      <defs>
        <linearGradient id="tb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#2A262B"/>
          <stop offset="100%" stop-color="#110F12"/>
        </linearGradient>
      </defs>
      <path d="M56 76 C86 64 154 64 184 76 L196 168 L170 172 L162 114 L156 214 L84 214 L78 114 L70 172 L44 168 Z" fill="url(#tb)"/>
      <path d="M62 84 C92 74 148 74 178 84" fill="none" stroke="#453F47" stroke-width="3"/>
    </svg>
  `),

  dressBlackBackless: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 290">
      <defs>
        <linearGradient id="db" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#29252A"/>
          <stop offset="100%" stop-color="#0E0C0F"/>
        </linearGradient>
      </defs>
      <line x1="94" y1="30" x2="94" y2="74" stroke="#18151A" stroke-width="4" stroke-linecap="round"/>
      <line x1="146" y1="30" x2="146" y2="74" stroke="#18151A" stroke-width="4" stroke-linecap="round"/>
      <path d="M88 70 C104 80 136 80 152 70 L158 128 C164 154 168 188 164 256 L76 256 C72 188 76 154 82 128 Z" fill="url(#db)"/>
      <path d="M96 122 C112 130 128 130 144 122" fill="none" stroke="#3E3940" stroke-width="2" opacity="0.6"/>
    </svg>
  `),

  dressSatinBurgundy: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 290">
      <defs>
        <linearGradient id="dsb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#8A1C33"/>
          <stop offset="50%" stop-color="#5E0E20"/>
          <stop offset="100%" stop-color="#3B0712"/>
        </linearGradient>
      </defs>
      <line x1="96" y1="28" x2="96" y2="70" stroke="#5E0E20" stroke-width="3.5"/>
      <line x1="144" y1="28" x2="144" y2="70" stroke="#5E0E20" stroke-width="3.5"/>
      <path d="M88 68 Q120 90 152 68 L156 126 Q172 186 176 260 L64 260 Q68 186 84 126 Z" fill="url(#dsb)"/>
      <path d="M104 110 Q120 175 110 250" fill="none" stroke="#A6324B" stroke-width="3" opacity="0.35"/>
    </svg>
  `),

  trousersCamel: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 290">
      <defs>
        <linearGradient id="trc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#CFA97E"/>
          <stop offset="100%" stop-color="#A88055"/>
        </linearGradient>
      </defs>
      <path d="M72 30 L148 30 L158 262 L120 262 L110 118 L100 262 L62 262 Z" fill="url(#trc)"/>
      <rect x="72" y="28" width="76" height="14" rx="2" fill="#9A7248"/>
      <line x1="92" y1="44" x2="86" y2="256" stroke="#8F6941" stroke-width="1.5" opacity="0.5"/>
      <line x1="128" y1="44" x2="134" y2="256" stroke="#8F6941" stroke-width="1.5" opacity="0.5"/>
    </svg>
  `),

  trousersBlackTailored: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 290">
      <path d="M72 30 L148 30 L156 262 L119 262 L110 116 L101 262 L64 262 Z" fill="#1F1C20"/>
      <rect x="72" y="28" width="76" height="14" rx="2" fill="#110F12"/>
      <line x1="92" y1="46" x2="86" y2="256" stroke="#3B363D" stroke-width="1.5" opacity="0.6"/>
      <line x1="128" y1="46" x2="134" y2="256" stroke="#3B363D" stroke-width="1.5" opacity="0.6"/>
    </svg>
  `),

  skirtSatinChampagne: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 270">
      <defs>
        <linearGradient id="ssc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#F1E4CD"/>
          <stop offset="55%" stop-color="#DFC8A2"/>
          <stop offset="100%" stop-color="#C9AE82"/>
        </linearGradient>
      </defs>
      <path d="M80 34 L140 34 Q158 135 170 238 Q110 248 50 238 Q62 135 80 34 Z" fill="url(#ssc)" stroke="#C4A97E" stroke-width="1.5"/>
      <rect x="79" y="30" width="62" height="10" rx="2" fill="#C4A97E"/>
    </svg>
  `),

  bootsBurgundy: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 220">
      <defs>
        <linearGradient id="btb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#6F1729"/>
          <stop offset="100%" stop-color="#3B0812"/>
        </linearGradient>
      </defs>
      <path d="M68 42 L116 42 L120 124 C138 144 176 152 194 162 C202 167 200 178 186 180 L114 180 L102 164 L96 184 L74 184 L72 136 Z" fill="url(#btb)"/>
      <path d="M68 180 L194 180" stroke="#1E0409" stroke-width="5" stroke-linecap="round"/>
      <path d="M82 54 L84 128" stroke="#9B2C42" stroke-width="3" opacity="0.45" stroke-linecap="round"/>
    </svg>
  `),

  slingbacksBurgundy: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200">
      <defs>
        <linearGradient id="slb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#7A182C"/>
          <stop offset="100%" stop-color="#3E0813"/>
        </linearGradient>
      </defs>
      <path d="M54 96 C62 128 84 146 116 148 L196 156 C206 157 204 166 190 168 L112 168 C94 168 82 152 74 142 L68 178 L58 178 L60 128 C52 114 50 102 54 96 Z" fill="url(#slb)"/>
      <path d="M56 100 C74 86 106 88 124 126" fill="none" stroke="#5C1020" stroke-width="5" stroke-linecap="round"/>
    </svg>
  `),

  loafersBlack: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 190">
      <path d="M46 118 C46 92 78 82 104 84 C124 86 138 106 164 114 C186 120 198 128 198 142 C198 152 186 156 166 156 L58 156 C48 156 46 144 46 118 Z" fill="#1C191D"/>
      <rect x="114" y="100" width="28" height="10" rx="4" fill="#D4AF37"/>
      <path d="M46 156 L196 156" stroke="#0C0A0D" stroke-width="6" stroke-linecap="round"/>
    </svg>
  `),

  bagBurgundyGold: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 220">
      <defs>
        <linearGradient id="bgg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#76172B"/>
          <stop offset="100%" stop-color="#420915"/>
        </linearGradient>
      </defs>
      <path d="M84 82 C84 42 156 42 156 82" fill="none" stroke="#5A1020" stroke-width="9" stroke-linecap="round"/>
      <rect x="48" y="80" width="144" height="104" rx="18" fill="url(#bgg)"/>
      <path d="M48 106 Q120 132 192 106 L192 92 Q192 80 176 80 L64 80 Q48 80 48 92 Z" fill="#8B1E35"/>
      <rect x="108" y="112" width="24" height="18" rx="4" fill="#D4AF37"/>
      <circle cx="120" cy="121" r="3" fill="#420915"/>
    </svg>
  `),

  clutchGold: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 190">
      <defs>
        <linearGradient id="clg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#EAD28B"/>
          <stop offset="50%" stop-color="#D4AF37"/>
          <stop offset="100%" stop-color="#A68222"/>
        </linearGradient>
      </defs>
      <rect x="44" y="68" width="152" height="84" rx="14" fill="url(#clg)"/>
      <path d="M44 82 L120 116 L196 82" fill="none" stroke="#8C6B18" stroke-width="2.5"/>
      <circle cx="120" cy="116" r="6" fill="#FAF6EE" stroke="#8C6B18" stroke-width="2"/>
    </svg>
  `),

  hoopsGold: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200">
      <defs>
        <linearGradient id="hg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#F2DC94"/>
          <stop offset="50%" stop-color="#D4AF37"/>
          <stop offset="100%" stop-color="#9A761A"/>
        </linearGradient>
      </defs>
      <ellipse cx="86" cy="104" rx="34" ry="44" fill="none" stroke="url(#hg)" stroke-width="14"/>
      <ellipse cx="154" cy="104" rx="34" ry="44" fill="none" stroke="url(#hg)" stroke-width="14"/>
    </svg>
  `),

  necklaceGoldLayered: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 220">
      <defs>
        <linearGradient id="ng" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#F5E19E"/>
          <stop offset="50%" stop-color="#D4AF37"/>
          <stop offset="100%" stop-color="#9C771B"/>
        </linearGradient>
      </defs>
      <path d="M64 38 C74 128 166 128 176 38" fill="none" stroke="url(#ng)" stroke-width="7" stroke-linecap="round"/>
      <path d="M54 38 C66 172 174 172 186 38" fill="none" stroke="url(#ng)" stroke-width="4.5" stroke-dasharray="7 4" stroke-linecap="round"/>
      <circle cx="120" cy="158" r="12" fill="url(#ng)"/>
    </svg>
  `),

  watchGold: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 240">
      <rect x="92" y="24" width="36" height="58" rx="6" fill="#C9A232"/>
      <rect x="92" y="158" width="36" height="58" rx="6" fill="#C9A232"/>
      <rect x="78" y="76" width="64" height="88" rx="14" fill="#D4AF37" stroke="#9A761A" stroke-width="3"/>
      <rect x="86" y="86" width="48" height="68" rx="8" fill="#FAF6EE"/>
      <line x1="110" y1="120" x2="110" y2="100" stroke="#2B080F" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="110" y1="120" x2="124" y2="126" stroke="#2B080F" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
  `),

  beltBlackGold: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160">
      <rect x="28" y="64" width="184" height="32" rx="10" fill="#1D1A1E"/>
      <rect x="100" y="58" width="40" height="44" rx="8" fill="none" stroke="#D4AF37" stroke-width="7"/>
      <line x1="120" y1="58" x2="120" y2="102" stroke="#D4AF37" stroke-width="4"/>
    </svg>
  `),

  perfumeYslLibre: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260">
      <defs>
        <linearGradient id="ysl" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#D99B4E"/>
          <stop offset="100%" stop-color="#9A531E"/>
        </linearGradient>
      </defs>
      <path d="M80 34 L120 26 L120 68 L80 68 Z" fill="#161417"/>
      <rect x="84" y="68" width="32" height="16" fill="#D4AF37"/>
      <rect x="52" y="84" width="96" height="142" rx="10" fill="url(#ysl)" stroke="#E3C170" stroke-width="2"/>
      <rect x="60" y="96" width="80" height="114" rx="6" fill="#B56A28" opacity="0.45"/>
      <text x="100" y="156" text-anchor="middle" fill="#FAF6EE" font-family="Georgia, serif" font-size="22" font-weight="bold" letter-spacing="2">LIBRE</text>
      <text x="100" y="176" text-anchor="middle" fill="#FAF6EE" font-family="sans-serif" font-size="10" letter-spacing="3">INTENSE</text>
    </svg>
  `),

  perfumeChloe: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260">
      <defs>
        <linearGradient id="chl" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#F2D2C4"/>
          <stop offset="100%" stop-color="#D7A18E"/>
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="48" rx="22" ry="18" fill="#E5D8C5"/>
      <rect x="78" y="64" width="44" height="18" rx="4" fill="#D4AF37"/>
      <path d="M72 74 Q100 92 128 74 L142 98 Q100 88 58 98 Z" fill="#7D182B"/>
      <rect x="48" y="88" width="104" height="134" rx="14" fill="url(#chl)" stroke="#C99B89" stroke-width="2"/>
      <rect x="66" y="128" width="68" height="44" rx="4" fill="#FAF6EE"/>
      <text x="100" y="152" text-anchor="middle" fill="#2B080F" font-family="Georgia, serif" font-size="16">Chloé</text>
      <text x="100" y="165" text-anchor="middle" fill="#6E4F0E" font-family="sans-serif" font-size="8" letter-spacing="2">INTENSE</text>
    </svg>
  `),

  perfumePrada: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260">
      <defs>
        <linearGradient id="prd" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#F4B6C2"/>
          <stop offset="100%" stop-color="#D47488"/>
        </linearGradient>
      </defs>
      <rect x="86" y="34" width="28" height="32" rx="4" fill="#181519"/>
      <path d="M100 66 L166 218 L34 218 Z" fill="url(#prd)" stroke="#C4667A" stroke-width="2"/>
      <text x="100" y="176" text-anchor="middle" fill="#2B080F" font-family="Georgia, serif" font-size="15" font-weight="bold" letter-spacing="2">PRADA</text>
      <text x="100" y="192" text-anchor="middle" fill="#2B080F" font-family="sans-serif" font-size="8" letter-spacing="2">PARADOXE</text>
    </svg>
  `),

  perfumeMaison: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260">
      <rect x="82" y="36" width="36" height="36" rx="4" fill="#D4AF37"/>
      <rect x="52" y="76" width="96" height="146" rx="12" fill="#E8D8B8" stroke="#C5A358" stroke-width="2"/>
      <rect x="64" y="114" width="72" height="66" rx="4" fill="#FAF6EE"/>
      <text x="100" y="142" text-anchor="middle" fill="#2B080F" font-family="Georgia, serif" font-size="12" font-weight="bold">ATELIER</text>
      <text x="100" y="160" text-anchor="middle" fill="#6E4F0E" font-family="sans-serif" font-size="9" letter-spacing="1.5">EAU DE PARFUM</text>
    </svg>
  `),

  twinSilhouetteFront: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400">
      <defs>
        <linearGradient id="bgf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F6F1E7"/>
          <stop offset="100%" stop-color="#EAE0CE"/>
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill="url(#bgf)"/>
      <ellipse cx="150" cy="368" rx="68" ry="10" fill="#2B080F" opacity="0.1"/>
      <circle cx="150" cy="64" r="24" fill="#DFC0AD"/>
      <path d="M124 62 C124 34 176 34 176 62 C180 86 174 108 168 118 L132 118 C126 108 120 86 124 62 Z" fill="#6E4735"/>
      <circle cx="150" cy="66" r="20" fill="#EAD0BE"/>
      <path d="M120 112 L180 112 L192 240 L108 240 Z" fill="#1E1A1E"/>
      <path d="M110 110 L132 110 L134 290 L104 290 Z" fill="#5A0F1F"/>
      <path d="M168 110 L190 110 L196 290 L166 290 Z" fill="#5A0F1F"/>
      <rect x="128" y="240" width="18" height="114" rx="8" fill="#E3C3AE"/>
      <rect x="154" y="240" width="18" height="114" rx="8" fill="#E3C3AE"/>
      <path d="M126 350 L148 350 L150 364 L124 364 Z" fill="#5A0F1F"/>
      <path d="M152 350 L174 350 L176 364 L150 364 Z" fill="#5A0F1F"/>
    </svg>
  `),

  twinSilhouetteBack: toDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400">
      <defs>
        <linearGradient id="bgb" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F6F1E7"/>
          <stop offset="100%" stop-color="#EAE0CE"/>
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill="url(#bgb)"/>
      <ellipse cx="150" cy="368" rx="68" ry="10" fill="#2B080F" opacity="0.1"/>
      <circle cx="150" cy="62" r="26" fill="#6E4735"/>
      <circle cx="150" cy="52" r="14" fill="#5B3929"/>
      <path d="M120 112 L180 112 L188 242 L112 242 Z" fill="#1E1A1E"/>
      <path d="M132 112 Q150 176 168 112 Z" fill="#EAD0BE"/>
      <rect x="128" y="242" width="18" height="112" rx="8" fill="#E3C3AE"/>
      <rect x="154" y="242" width="18" height="112" rx="8" fill="#E3C3AE"/>
      <path d="M126 350 L148 350 L150 364 L124 364 Z" fill="#5A0F1F"/>
      <path d="M152 350 L174 350 L176 364 L150 364 Z" fill="#5A0F1F"/>
    </svg>
  `),
} as const;
