import { STUDIO_ART } from '../data/studioArt';
import type {
  CutTag,
  OnlineTipItem,
  Outfit,
  PerfumeItem,
  UserProfile,
  WardrobeItem,
  WearLog,
  WeatherInfo,
} from '../types/wardrobe';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Prüft, ob ein Oberteil oder Kleid in den letzten 7 Tagen getragen wurde (Cooldown-Regel).
 */
export function isInSevenDayCooldown(item: WardrobeItem, wearLogs: WearLog[]): boolean {
  if (item.category !== 'Oberteile' && item.category !== 'Kleider') return false;
  const now = Date.now();
  return wearLogs.some((log) => {
    if (!log.itemIds.includes(item.id)) return false;
    const diff = now - new Date(log.wornDate).getTime();
    return diff >= 0 && diff < SEVEN_DAYS_MS;
  });
}

function pickBestItem(
  pool: WardrobeItem[],
  category: WardrobeItem['category'],
  occasion: string,
  wearLogs: WearLog[],
  excludeIds: Set<string>,
  preferredCuts: CutTag[] = []
): WardrobeItem | undefined {
  const candidates = pool
    .filter((i) => i.status === 'available' && i.category === category && !excludeIds.has(i.id))
    .map((item) => {
      let score = 0;
      if (item.occasions.some((o) => o.toLowerCase() === occasion.toLowerCase())) score += 25;
      if (!isInSevenDayCooldown(item, wearLogs)) score += 30;
      else score -= 40;
      for (const cut of preferredCuts) {
        if (item.cutTags.includes(cut)) score += 12;
      }
      // Positives Signal aus früheren Trage-Logs
      const positiveCount = wearLogs.filter(
        (l) => l.positiveSignal && l.itemIds.includes(item.id)
      ).length;
      score += Math.min(10, positiveCount * 3);
      return { item, score };
    })
    .sort((a, b) => b.score - a.score);

  return candidates[0]?.item;
}

/**
 * Berechnet sofort 3 abwechslungsreiche Tages-Look-Karten für Tab 1 (Heute)
 * basierend auf Anlass, Wetter, Profil & 7-Tage-Cooldown.
 */
export function buildDailyLooks(
  items: WardrobeItem[],
  occasion: string,
  weather: WeatherInfo,
  profile: UserProfile,
  wearLogs: WearLog[]
): Outfit[] {
  const available = items.filter((i) => i.status === 'available');
  if (available.length === 0) return [];

  const looks: Outfit[] = [];
  const usedPrimary = new Set<string>();
  const isEvening = ['Date Night', 'Geburtstag', 'Event'].includes(occasion);

  const variants = [
    {
      title: isEvening ? 'After-Dark Silhouette' : 'Leora Signature',
      preferDress: isEvening,
      note: weather.isCold
        ? `Tailliertes Layering für ${weather.temperatureC} °C in ${weather.city} — setzt deine ${profile.bodyType}-Silhouette mühelos in Szene.`
        : `Klar, leicht und warm getönt für ${weather.temperatureC} °C — bringt deine braunen Augen sofort zum Leuchten.`,
    },
    {
      title: isEvening ? 'Soft Satin & Gold' : 'Effortless Chic',
      preferDress: false,
      note: `Ausbalancierte Proportionen für ${profile.heightCm} cm, geerdet mit entspanntem Wide-Fit-Komfort.`,
    },
    {
      title: isEvening ? 'Midnight Velvet' : 'Clean & Tailliert',
      preferDress: isEvening,
      note: `Kontrast aus weichem Creme und tiefen Nuancen — angezogen in zwei Minuten, ohne nachzudenken.`,
    },
  ];

  variants.forEach((variant, idx) => {
    const selected: WardrobeItem[] = [];
    const localExclude = new Set<string>(usedPrimary);

    const coat = weather.isCold
      ? pickBestItem(available, 'Mäntel & Jacken', occasion, wearLogs, idx === 0 ? new Set() : localExclude)
      : undefined;
    if (coat) selected.push(coat);

    if (variant.preferDress) {
      const dress = pickBestItem(available, 'Kleider', occasion, wearLogs, localExclude, profile.preferredCuts);
      if (dress) {
        selected.push(dress);
        usedPrimary.add(dress.id);
      }
    }

    if (!selected.some((s) => s.category === 'Kleider')) {
      const top = pickBestItem(available, 'Oberteile', occasion, wearLogs, localExclude, profile.preferredCuts);
      const bottom = pickBestItem(available, 'Hosen & Röcke', occasion, wearLogs, new Set(), profile.preferredCuts);
      if (top) {
        selected.push(top);
        usedPrimary.add(top.id);
      }
      if (bottom) selected.push(bottom);
    }

    const shoes = pickBestItem(available, 'Schuhe', occasion, wearLogs, new Set());
    if (shoes) selected.push(shoes);

    const bag = pickBestItem(available, 'Taschen', occasion, wearLogs, new Set());
    if (bag) selected.push(bag);

    const jewelry =
      pickBestItem(available, 'Ohrringe', occasion, wearLogs, new Set()) ||
      pickBestItem(available, 'Ketten', occasion, wearLogs, new Set());
    if (jewelry) selected.push(jewelry);

    looks.push({
      id: `today-${occasion.toLowerCase().replace(/\s+/g, '-')}-${idx + 1}`,
      title: variant.title,
      subtitle: `${occasion} · ${weather.temperatureC} °C ${weather.condition}`,
      occasion,
      matchScore: 98 - idx * 2,
      stylingNote: variant.note,
      itemIds: selected.map((i) => i.id),
      onlineTips: [],
      isFavorite: false,
      createdAt: new Date().toISOString().slice(0, 10),
    });
  });

  return looks;
}

/**
 * Liefert passende Alternativen aus dem Schrank für 1-Tap-Item-Swap.
 */
export function getSwapAlternatives(
  targetItem: WardrobeItem,
  allItems: WardrobeItem[]
): WardrobeItem[] {
  return allItems.filter(
    (item) =>
      item.id !== targetItem.id &&
      item.status === 'available' &&
      item.category === targetItem.category
  );
}

/**
 * Generiert ein KI-Outfit (Wizard oder Chat) inkl. optionaler Online-Tipps mit
 * zwingendem Schuh-Passform-Badge (Wide Fit 40 / Schmaler Schnitt 41).
 */
export function composeStyledOutfitLocally(params: {
  occasion: string;
  cuts: CutTag[];
  colorMood?: string;
  onlineSearchEnabled: boolean;
  shops: string[];
  budgetMax?: number;
  items: WardrobeItem[];
  profile: UserProfile;
  weather: WeatherInfo;
  lockedItemId?: string;
}): Outfit {
  const available = params.items.filter((i) => i.status === 'available');
  const selectedIds: string[] = [];

  if (params.lockedItemId) {
    selectedIds.push(params.lockedItemId);
  }

  const hasCat = (cat: WardrobeItem['category']) =>
    selectedIds.some((id) => available.find((i) => i.id === id)?.category === cat);

  const wantsBackless = params.cuts.includes('Rückenfrei');
  const isEvening = ['Geburtstag', 'Date Night', 'Event'].some((o) =>
    params.occasion.toLowerCase().includes(o.toLowerCase())
  );

  if (!hasCat('Mäntel & Jacken') && (params.weather.isCold || params.cuts.includes('Warm / Layering'))) {
    const coat = available.find((i) => i.category === 'Mäntel & Jacken');
    if (coat) selectedIds.push(coat.id);
  }

  if (wantsBackless || isEvening) {
    if (!hasCat('Kleider') && !hasCat('Oberteile')) {
      const dress =
        available.find((i) => i.category === 'Kleider' && i.cutTags.includes('Rückenfrei')) ||
        available.find((i) => i.category === 'Kleider');
      if (dress) selectedIds.push(dress.id);
    }
  } else {
    if (!hasCat('Oberteile') && !hasCat('Kleider')) {
      const top = available.find((i) => i.category === 'Oberteile');
      if (top) selectedIds.push(top.id);
    }
    if (!hasCat('Hosen & Röcke') && !hasCat('Kleider')) {
      const bottom = available.find((i) => i.category === 'Hosen & Röcke');
      if (bottom) selectedIds.push(bottom.id);
    }
  }

  if (!hasCat('Ohrringe') && !hasCat('Ketten')) {
    const jewelry = available.find((i) => i.category === 'Ohrringe') || available.find((i) => i.category === 'Ketten');
    if (jewelry) selectedIds.push(jewelry.id);
  }

  const onlineTips: OnlineTipItem[] = [];
  if (params.onlineSearchEnabled) {
    const shopA = params.shops[0] || 'Zara';
    const shopB = params.shops[1] || 'Mango';
    const priceShoe = params.budgetMax && params.budgetMax < 50 ? '39,95 €' : '49,95 €';
    const priceBag = params.budgetMax && params.budgetMax < 40 ? '29,99 €' : '35,99 €';

    onlineTips.push(
      {
        id: `tip-shoe-${Date.now()}`,
        name: isEvening ? 'Slingback-Pumps Weinrot' : 'Loafer Glattleder Wide Fit',
        category: 'Schuhe',
        shop: shopA,
        price: priceShoe,
        fitBadge: isEvening ? 'Schmaler Schnitt · Gr. 41' : 'Wide Fit · Gr. 40',
        image: isEvening ? STUDIO_ART.slingbacksBurgundy : STUDIO_ART.loafersBlack,
        shopUrl: `https://www.zara.com/de/de/search?searchTerm=${encodeURIComponent(
          isEvening ? 'slingback weinrot' : 'loafer wide fit'
        )}`,
        reason: 'Abgestimmt auf deine Schuh-Regel (40–41 Wide Fit).',
      },
      {
        id: `tip-bag-${Date.now() + 1}`,
        name: 'Satin-Clutch Champagner-Gold',
        category: 'Taschen',
        shop: shopB,
        price: priceBag,
        image: STUDIO_ART.clutchGold,
        shopUrl: `https://shop.mango.com/de/search?kw=${encodeURIComponent('clutch gold')}`,
        reason: 'Greift deine Gold-Creolen auf und rundet den Abend-Look ab.',
      }
    );
  } else if (!hasCat('Schuhe')) {
    const shoe = available.find((i) => i.category === 'Schuhe');
    if (shoe) selectedIds.push(shoe.id);
  }

  const cutSummary = params.cuts.length > 0 ? params.cuts.slice(0, 2).join(' & ') : 'Tailliert';

  return {
    id: `outfit-ai-${Date.now()}`,
    title: wantsBackless ? 'Rückenfrei & Warm Gelayert' : `${params.occasion} Leora Look`,
    subtitle: `${params.occasion} · ${cutSummary}`,
    occasion: params.occasion,
    matchScore: 98,
    stylingNote: wantsBackless
      ? 'Draußen wärmt der weinrote Wollmantel, drinnen übernimmt der Rückenausschnitt und setzt deine Sanduhr-Silhouette in Szene.'
      : `Abgestimmt auf ${params.profile.heightCm} cm, Größe ${params.profile.clothingSize} und ${params.weather.temperatureC} °C.`,
    itemIds: selectedIds,
    onlineTips,
    isFavorite: false,
    createdAt: new Date().toISOString().slice(0, 10),
  };
}

/**
 * Modul B — Frisuren & Styling (wertet Ausschnitt wie rückenfrei, Anlass & Haarfarbe aus)
 */
export interface HairLookRecommendation {
  id: string;
  title: string;
  vibe: string;
  reason: string;
  stylingTip: string;
  tools: { name: string; priceHint: string; shopUrl: string }[];
}

export function getHairRecommendations(
  outfit: Outfit,
  items: WardrobeItem[],
  profile: UserProfile
): HairLookRecommendation[] {
  const outfitItems = items.filter((i) => outfit.itemIds.includes(i.id));
  const isBackless = outfitItems.some((i) => i.cutTags.includes('Rückenfrei'));

  if (isBackless) {
    return [
      {
        id: 'hair-sleek-bun',
        title: 'Sleek Low Chignon',
        vibe: 'Fokus auf den Rücken',
        reason: `Lässt den Rückenausschnitt komplett für sich sprechen und bringt dein ${profile.hairColor.toLowerCase()}es Haar zum Glänzen.`,
        stylingTip:
          'Sauberen Mittelscheitel ziehen, Längen mit einem Hauch Glanzserum bändigen und tief im Nacken zu einem festen Knoten drehen.',
        tools: [
          {
            name: 'Wildschweinborsten-Glättbürste',
            priceHint: 'ca. 16 €',
            shopUrl: 'https://www.douglas.de/de/search?q=gl%C3%A4ttb%C3%BCrste',
          },
          {
            name: 'Anti-Frizz Styling-Stick',
            priceHint: 'ca. 12 €',
            shopUrl: 'https://www.douglas.de/de/search?q=haar+wax+stick',
          },
          {
            name: 'Goldene Haarnadeln (Set)',
            priceHint: 'ca. 9 €',
            shopUrl: 'https://www.zalando.de/katalog/?q=goldene+haarnadeln',
          },
        ],
      },
      {
        id: 'hair-side-waves',
        title: 'Hollywood Side-Sweep Waves',
        vibe: 'Über eine Schulter',
        reason: 'Zeigt eine Schulter- und Rückenpartie und umrahmt deine ovale Gesichtsform weich.',
        stylingTip:
          'Große 32-mm-Wellen sanft ausbürsten, tiefen Seitenscheitel setzen und hinter einem Ohr mit einer feinen Goldklammer fixieren.',
        tools: [
          {
            name: 'Lockenstab 32 mm Keramik',
            priceHint: 'ca. 39 €',
            shopUrl: 'https://www.douglas.de/de/search?q=lockenstab+32mm',
          },
          {
            name: 'Hitzeschutz-Glanzspray',
            priceHint: 'ca. 18 €',
            shopUrl: 'https://www.douglas.de/de/search?q=hitzeschutz+glanzspray',
          },
        ],
      },
      {
        id: 'hair-french-twist',
        title: 'Modern French Twist',
        vibe: 'Mühelos & Elegant',
        reason: 'Streckt den Hals und gibt deinen 18k-Gold-Creolen die perfekte Bühne.',
        stylingTip:
          'Haare locker nach oben eindrehen, zwei feine Strähnen ums Gesicht lösen und mit einer minimalistischen Klammer sichern.',
        tools: [
          {
            name: 'Tortoiseshell / Gold Haarklammer',
            priceHint: 'ca. 14 €',
            shopUrl: 'https://www.zalando.de/katalog/?q=haarklammer+gold',
          },
          {
            name: 'Textur-Volumenspray',
            priceHint: 'ca. 15 €',
            shopUrl: 'https://www.douglas.de/de/search?q=texturspray',
          },
        ],
      },
    ];
  }

  return [
    {
      id: 'hair-blowout',
      title: 'Soft Atelier Blowout',
      vibe: 'Volumen & Glanz',
      reason: `Gibt ${profile.hairColor.toLowerCase()}em Haar weiche Bewegung und balanciert taillierte Schnitte wunderbar aus.`,
      stylingTip:
        'Über eine große Rundbürste föhnen, Spitzen leicht nach innen drehen und mit einem Tropfen leichtem Öl versiegeln.',
      tools: [
        {
          name: 'Thermorundbürste 45 mm',
          priceHint: 'ca. 22 €',
          shopUrl: 'https://www.douglas.de/de/search?q=rundb%C3%BCrste',
        },
        {
          name: 'Leichtes Argan-Haaröl',
          priceHint: 'ca. 24 €',
          shopUrl: 'https://www.douglas.de/de/search?q=haar%C3%B6l',
        },
      ],
    },
    {
      id: 'hair-half-up',
      title: 'Half-Up mit Satin-Schleife',
      vibe: 'Weich & Aufgeräumt',
      reason: 'Öffnet das Gesicht und lässt Ohrringe und Ausschnitt direkt wirken.',
      stylingTip:
        'Obere Partie locker am Hinterkopf zusammennehmen und mit einer feinen Klammer oder Satin-Schleife fixieren.',
      tools: [
        {
          name: 'Satin-Haarspange Weinrot',
          priceHint: 'ca. 11 €',
          shopUrl: 'https://www.zalando.de/katalog/?q=satin+haarspange',
        },
      ],
    },
    {
      id: 'hair-low-pony',
      title: 'Sleek Low Ponytail',
      vibe: 'Clean & Modern',
      reason: 'Wirkt zu Blazer oder Wollmantel sofort aufgeräumt, modern und editorial.',
      stylingTip:
        'Tief im Nacken binden und eine schmale Strähne ums Haargummi wickeln — fertig.',
      tools: [
        {
          name: 'Anti-Frizz Glanzserum',
          priceHint: 'ca. 15 €',
          shopUrl: 'https://www.douglas.de/de/search?q=glanzserum',
        },
      ],
    },
  ];
}

/**
 * Modul C — Make-up & Beauty (kombiniert Augenfarbe, Hautton, Outfit-Farben & Anlass)
 */
export interface MakeupProductItem {
  type: string;
  shade: string;
  priceHint: string;
  shopUrl: string;
  howToUse: string;
}

export interface MakeupLookRecommendation {
  id: string;
  title: string;
  subtitle: string;
  reason: string;
  products: MakeupProductItem[];
}

export function getMakeupRecommendations(
  outfit: Outfit,
  profile: UserProfile
): MakeupLookRecommendation[] {
  return [
    {
      id: 'makeup-soft-berry',
      title: 'Soft Berry Glam',
      subtitle: 'Zu Weinrot & braunen Augen',
      reason: `Heller Teint und ${profile.eyeColor.toLowerCase()}e Augen strahlen mit einem weichen Beeren-Ton auf den Lippen und warmem Schimmer auf dem Lid.`,
      products: [
        {
          type: 'Lip Oil / Satin Lipstick',
          shade: 'Sheer Berry Wine',
          priceHint: 'ca. 26 €',
          shopUrl: 'https://www.douglas.de/de/search?q=berry+lip+oil',
          howToUse:
            'In der Lippenmitte auftupfen und mit dem Finger sanft nach außen verblenden — ganz ohne Lipliner.',
        },
        {
          type: 'Creme-Lidschatten',
          shade: 'Champagner-Bronze',
          priceHint: 'ca. 22 €',
          shopUrl: 'https://www.douglas.de/de/search?q=creme+lidschatten+bronze',
          howToUse:
            'Mit dem Ringfinger aufs bewegliche Lid tupfen und die Kante weich ausstreichen.',
        },
        {
          type: 'Creme-Blush',
          shade: 'Warmes Rosenholz',
          priceHint: 'ca. 24 €',
          shopUrl: 'https://www.douglas.de/de/search?q=creme+blush+rosenholz',
          howToUse:
            'Zwei kleine Punkte hoch auf die Wangenknochen setzen und Richtung Schläfe einklopfen.',
        },
        {
          type: 'Tubing Mascara',
          shade: 'Espresso-Braun',
          priceHint: 'ca. 19 €',
          shopUrl: 'https://www.douglas.de/de/search?q=mascara+braun',
          howToUse:
            'Direkt am Ansatz ansetzen und in kleinen Zickzack-Zügen nach oben tuschen — definiert, ohne zu verkleben.',
        },
      ],
    },
    {
      id: 'makeup-warm-bronze',
      title: 'Warm Bronze & Nude',
      subtitle: 'Soft-Glam Klassiker',
      reason: 'Greift Goldschmuck, Camel und Schwarz auf — warm, weich und sofort angezogen.',
      products: [
        {
          type: 'Lippenstift Satin',
          shade: 'Warmes Karamell-Nude',
          priceHint: 'ca. 28 €',
          shopUrl: 'https://www.douglas.de/de/search?q=satin+lippenstift+nude',
          howToUse:
            'Direkt auftragen und einmal leicht abtupfen, damit die Farbe samtig sitzt und lange hält.',
        },
        {
          type: 'Kajal weich',
          shade: 'Dunkelbraun',
          priceHint: 'ca. 14 €',
          shopUrl: 'https://www.douglas.de/de/search?q=kajal+braun',
          howToUse:
            'Nur im äußeren Drittel am oberen Wimpernkranz ansetzen und mit einem Wattestäbchen rauchig verwischen.',
        },
        {
          type: 'Liquid Bronzer',
          shade: 'Soft Sunlit Honey',
          priceHint: 'ca. 29 €',
          shopUrl: 'https://www.douglas.de/de/search?q=liquid+bronzer+hell',
          howToUse:
            'Hauchdünn auf Wangenknochen und Stirnansatz verblenden — gibt sofort eine warme, sonnige Tiefe.',
        },
        {
          type: 'Brow Gel',
          shade: 'Mittelbraun',
          priceHint: 'ca. 16 €',
          shopUrl: 'https://www.douglas.de/de/search?q=augenbrauengel+mittelbraun',
          howToUse:
            'Brauen locker nach oben und außen bürsten, um den Blick klar einzurahmen.',
        },
      ],
    },
    {
      id: 'makeup-clean-dewy',
      title: 'Clean Dewy Glow',
      subtitle: 'Frisch in 5 Minuten',
      reason: `Passt mühelos zu ${outfit.occasion} — deine Haut bleibt sichtbar, nur mit frischem Glow an den richtigen Stellen.`,
      products: [
        {
          type: 'Getönte Tagespflege',
          shade: 'Light Neutral',
          priceHint: 'ca. 32 €',
          shopUrl: 'https://www.douglas.de/de/search?q=skin+tint+light',
          howToUse:
            'Einfach wie deine Tagescreme mit den Fingern von der Gesichtsmitte nach außen verteilen.',
        },
        {
          type: 'Highlighter-Balm',
          shade: 'Champagner-Perle',
          priceHint: 'ca. 21 €',
          shopUrl: 'https://www.douglas.de/de/search?q=highlighter+balm',
          howToUse:
            'Minimal auf den höchsten Punkt der Wangenknochen und in den inneren Augenwinkel tupfen.',
        },
        {
          type: 'Peptide Lip Gloss',
          shade: 'Soft Rose',
          priceHint: 'ca. 18 €',
          shopUrl: 'https://www.douglas.de/de/search?q=peptide+lip+gloss',
          howToUse:
            'Großzügig auftragen — pflegt wie ein Balm und schenkt sofort diesen Glass-Lip-Glanz.',
        },
        {
          type: 'Creme-Blush',
          shade: 'Pfirsich-Nude',
          priceHint: 'ca. 22 €',
          shopUrl: 'https://www.douglas.de/de/search?q=creme+blush+peach',
          howToUse:
            'Mit den Fingerspitzen sanft auf die Wangenmitte klopfen für einen frischen, wachen Teint.',
        },
      ],
    },
  ];
}

/**
 * Modul D — Parfum-Match (primär eigene Parfums nach Temperatur, Tageszeit & Anlass)
 */
export function matchPerfumesForLook(
  perfumes: PerfumeItem[],
  occasion: string,
  weather: WeatherInfo
): { ownedMatches: { perfume: PerfumeItem; reason: string }[]; discoveries: PerfumeItem[] } {
  const owned = perfumes.filter((p) => p.owned);
  const discoveries = perfumes.filter((p) => !p.owned);
  const isEvening = ['Date Night', 'Geburtstag', 'Event'].includes(occasion);

  const scored = owned
    .map((p) => {
      let score = 0;
      if (p.occasions.some((o) => o.toLowerCase() === occasion.toLowerCase())) score += 30;
      if (weather.isCold && p.intensity === 'Intensiv') score += 20;
      if (!isEvening && p.intensity === 'Mittel') score += 15;
      return { perfume: p, score };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ perfume }, idx) => ({
      perfume,
      reason:
        idx === 0
          ? `Dein Match für ${weather.temperatureC} °C und ${occasion}: ${perfume.baseNotes.slice(0, 2).join(' & ')} geben dem Look die richtige Tiefe.`
          : `Schöne Alternative aus deiner Sammlung mit ${perfume.heartNotes[0] || perfume.family}.`,
    }));

  return { ownedMatches: scored, discoveries };
}
