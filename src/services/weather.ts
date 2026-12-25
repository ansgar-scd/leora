import type { WeatherInfo } from '../types/wardrobe';

const DUESSELDORF_COORDS = { lat: 51.2277, lon: 6.7735, city: 'Düsseldorf' };

function mapWmoCodeToGerman(code: number): { label: string; isRainy: boolean } {
  if (code === 0) return { label: 'Sonnig', isRainy: false };
  if (code <= 2) return { label: 'Leicht bewölkt', isRainy: false };
  if (code === 3) return { label: 'Bedeckt', isRainy: false };
  if (code === 45 || code === 48) return { label: 'Neblig', isRainy: false };
  if (code >= 51 && code <= 67) return { label: 'Regen', isRainy: true };
  if (code >= 71 && code <= 77) return { label: 'Schnee', isRainy: true };
  if (code >= 80 && code <= 82) return { label: 'Schauer', isRainy: true };
  if (code >= 95) return { label: 'Gewitter', isRainy: true };
  return { label: 'Klar', isRainy: false };
}

export function formatGermanTodayDate(date = new Date()): string {
  return new Intl.DateTimeFormat('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export async function fetchLiveWeather(preferredCity = 'Düsseldorf'): Promise<WeatherInfo> {
  let lat = DUESSELDORF_COORDS.lat;
  let lon = DUESSELDORF_COORDS.lon;
  let city = preferredCity || DUESSELDORF_COORDS.city;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=Europe%2FBerlin`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) throw new Error('Open-Meteo unavailable');
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = Math.round(data.current?.temperature_2m ?? 9);
    const code = data.current?.weather_code ?? 1;
    const mapped = mapWmoCodeToGerman(code);

    return {
      city,
      temperatureC: temp,
      condition: mapped.label,
      weatherCode: code,
      isRainy: mapped.isRainy,
      isCold: temp <= 13,
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return {
      city,
      temperatureC: 10,
      condition: 'Sonnig',
      weatherCode: 0,
      isRainy: false,
      isCold: true,
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function fetchWeatherByGeolocation(): Promise<WeatherInfo> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return fetchLiveWeather();
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&timezone=auto`;
          const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
          const data = (await res.json()) as {
            current?: { temperature_2m?: number; weather_code?: number };
          };
          const temp = Math.round(data.current?.temperature_2m ?? 10);
          const code = data.current?.weather_code ?? 1;
          const mapped = mapWmoCodeToGerman(code);
          resolve({
            city: 'Aktueller Ort',
            temperatureC: temp,
            condition: mapped.label,
            weatherCode: code,
            isRainy: mapped.isRainy,
            isCold: temp <= 13,
            updatedAt: new Date().toISOString(),
          });
        } catch {
          resolve(await fetchLiveWeather());
        }
      },
      async () => {
        resolve(await fetchLiveWeather());
      },
      { timeout: 3500 }
    );
  });
}
