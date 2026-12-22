import type { Express, Request, Response } from 'express';

// Server-side geocoding and live weather helpers for ALPHANOVA AI Location Awareness.
// Primary geocoder: Google Maps Platform Geocoding HTTP REST API (when configured & authorized).
// Automatic free fallback: OpenStreetMap Nominatim (only when Google Geocoding key is missing or denied,
// never masking quota errors). Never logs or persists precise user coordinates.

interface GeocodeAddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface GeocodeApiResult {
  formatted_address?: string;
  place_id?: string;
  geometry?: {
    location?: { lat: number; lng: number };
    location_type?: string;
  };
  address_components?: GeocodeAddressComponent[];
  types?: string[];
}

interface GeocodeApiResponse {
  status: string;
  error_message?: string;
  results?: GeocodeApiResult[];
}

interface NominatimAddress {
  road?: string;
  house_number?: string;
  neighbourhood?: string;
  suburb?: string;
  subward?: string;
  residential?: string;
  hamlet?: string;
  quarter?: string;
  city_district?: string;
  district?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state_district?: string;
  state?: string;
  region?: string;
  country?: string;
  postcode?: string;
}

interface NominatimResult {
  display_name?: string;
  lat?: string;
  lon?: string;
  place_id?: number;
  address?: NominatimAddress;
}

export interface NormalizedLocationResult {
  formattedAddress: string;
  placeId: string | null;
  location: { lat: number; lng: number };
  locationType: string | null;
  source: 'google_maps' | 'nominatim';
  components: {
    street: string | null;
    neighborhood: string | null;
    district: string | null;
    city: string | null;
    region: string | null;
    country: string | null;
    postalCode: string | null;
  };
}

export interface LiveWeatherSnapshot {
  temperatureC: number;
  feelsLikeC: number | null;
  humidityPercent: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  conditionEn: string;
  conditionSw: string;
  timezone: string | null;
  observedAt: string | null;
}

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const ipBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(req: Request): boolean {
  const ip =
    String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      .trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const now = Date.now();
  const bucket = ipBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    ipBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function getMapsServerApiKey(): string {
  return (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
}

function parseLanguage(raw: unknown): 'en' | 'sw' {
  return raw === 'sw' ? 'sw' : 'en';
}

function pickComponent(
  components: GeocodeAddressComponent[] | undefined,
  types: string[]
): string | null {
  if (!Array.isArray(components)) return null;
  for (const t of types) {
    const match = components.find((c) => Array.isArray(c.types) && c.types.includes(t));
    if (match?.long_name) return match.long_name;
  }
  return null;
}

function normalizeGoogleResult(item: GeocodeApiResult): NormalizedLocationResult | null {
  const lat = item.geometry?.location?.lat;
  const lng = item.geometry?.location?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  const comps = item.address_components;
  const streetNumber = pickComponent(comps, ['street_number']);
  const route = pickComponent(comps, ['route']);
  const street = [streetNumber, route].filter(Boolean).join(' ').trim() || route || null;

  const city = pickComponent(comps, ['locality', 'postal_town', 'administrative_area_level_2']);
  const admin2 = pickComponent(comps, ['administrative_area_level_2']);
  const admin3 = pickComponent(comps, ['administrative_area_level_3', 'sublocality_level_2']);
  const rawDistrict =
    admin3 ||
    (admin2 && (!city || admin2.toLowerCase() !== city.toLowerCase()) ? admin2 : null);

  return {
    formattedAddress: item.formatted_address ?? '',
    placeId: typeof item.place_id === 'string' ? item.place_id : null,
    location: { lat, lng },
    locationType: typeof item.geometry?.location_type === 'string' ? item.geometry.location_type : null,
    source: 'google_maps',
    components: {
      street,
      neighborhood: pickComponent(comps, ['neighborhood', 'sublocality_level_1', 'sublocality']),
      district: rawDistrict,
      city,
      region: pickComponent(comps, ['administrative_area_level_1']),
      country: pickComponent(comps, ['country']),
      postalCode: pickComponent(comps, ['postal_code']),
    },
  };
}

function normalizeNominatimResult(item: NominatimResult): NormalizedLocationResult | null {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const addr = item.address ?? {};
  const street = [addr.house_number, addr.road].filter(Boolean).join(' ').trim() || addr.road || null;
  const neighborhood =
    addr.neighbourhood ||
    addr.suburb ||
    addr.subward ||
    addr.residential ||
    addr.quarter ||
    addr.hamlet ||
    null;
  const city = addr.city || addr.town || addr.village || addr.municipality || null;
  const candidateDistrict =
    addr.state_district || addr.city_district || addr.district || addr.county || null;
  const district =
    candidateDistrict && (!city || candidateDistrict.toLowerCase() !== city.toLowerCase())
      ? candidateDistrict
      : addr.county && (!city || addr.county.toLowerCase() !== city.toLowerCase())
      ? addr.county
      : candidateDistrict;
  const region = addr.state || addr.region || null;
  const country = addr.country || null;
  const postalCode = addr.postcode || null;

  const fallbackLabel = [neighborhood, district, city, region, country]
    .filter((v, i, arr): v is string => Boolean(v) && arr.indexOf(v) === i)
    .join(', ');
  const formattedAddress = (item.display_name || fallbackLabel).trim();

  return {
    formattedAddress,
    placeId: item.place_id ? `osm:${item.place_id}` : null,
    location: { lat, lng },
    locationType: 'APPROXIMATE',
    source: 'nominatim',
    components: {
      street,
      neighborhood,
      district: district ?? null,
      city,
      region,
      country,
      postalCode,
    },
  };
}

async function fetchNominatimReverse(
  lat: number,
  lng: number,
  language: 'en' | 'sw'
): Promise<{ result: NormalizedLocationResult | null; timedOut: boolean }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_500);
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
    lat.toFixed(5)
  )}&lon=${encodeURIComponent(lng.toFixed(5))}&zoom=16&addressdetails=1&accept-language=${language}`;

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ALPHANOVA-AI/1.0 (LocationAwareness)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return { result: null, timedOut: false };
    const data = (await res.json()) as NominatimResult & { error?: string };
    if (data.error) return { result: null, timedOut: false };
    return { result: normalizeNominatimResult(data), timedOut: false };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return { result: null, timedOut: isAbort };
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchNominatimForward(
  address: string,
  language: 'en' | 'sw'
): Promise<{ result: NormalizedLocationResult | null; timedOut: boolean }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_500);
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=${language}&q=${encodeURIComponent(
    address
  )}`;

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ALPHANOVA-AI/1.0 (LocationAwareness)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return { result: null, timedOut: false };
    const list = (await res.json()) as NominatimResult[];
    if (!Array.isArray(list) || list.length === 0) return { result: null, timedOut: false };
    return { result: normalizeNominatimResult(list[0]), timedOut: false };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return { result: null, timedOut: isAbort };
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchGoogleGeocode(
  params: URLSearchParams,
  language: 'en' | 'sw'
): Promise<{
  kind: 'ok' | 'zero' | 'quota' | 'fallback' | 'error';
  result?: NormalizedLocationResult;
  httpStatus?: number;
  code?: string;
  error?: string;
}> {
  const apiKey = getMapsServerApiKey();
  if (!apiKey) {
    return { kind: 'fallback', code: 'KEY_MISSING' };
  }

  params.set('language', language);
  params.set('key', apiKey);

  const url = `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  const referer = (process.env.APP_URL || '').trim();

  try {
    const upstream = await fetch(url, {
      signal: controller.signal,
      headers: referer ? { Referer: referer } : undefined,
    });
    if (upstream.status === 429) {
      return {
        kind: 'quota',
        httpStatus: 429,
        code: 'OVER_QUERY_LIMIT',
        error:
          language === 'sw'
            ? 'Kiwango cha maombi ya Google Maps kimefikiwa.'
            : 'Google Maps Platform quota reached.',
      };
    }

    const data = (await upstream.json()) as GeocodeApiResponse;
    if (!upstream.ok) {
      return { kind: 'fallback', code: 'UPSTREAM_ERROR' };
    }

    if (data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') {
      return {
        kind: 'quota',
        httpStatus: 429,
        code: 'OVER_QUERY_LIMIT',
        error:
          language === 'sw'
            ? 'Kiwango cha maombi ya Google Maps kimefikiwa.'
            : 'Google Maps Platform quota reached.',
      };
    }

    if (data.status === 'REQUEST_DENIED') {
      return { kind: 'fallback', code: 'REQUEST_DENIED' };
    }

    if (data.status === 'ZERO_RESULTS') {
      return { kind: 'zero' };
    }

    if (data.status !== 'OK') {
      return { kind: 'fallback', code: data.status || 'UNKNOWN_ERROR' };
    }

    const first = Array.isArray(data.results) ? data.results[0] : undefined;
    const normalized = first ? normalizeGoogleResult(first) : null;
    if (!normalized) return { kind: 'zero' };

    return { kind: 'ok', result: normalized };
  } catch {
    return { kind: 'fallback', code: 'TIMEOUT' };
  } finally {
    clearTimeout(timeout);
  }
}

function describeWeatherCode(code: number | null): { en: string; sw: string } {
  if (code === null) return { en: 'Unknown', sw: 'Haijulikani' };
  if (code === 0) return { en: 'Clear sky', sw: 'Anga safi' };
  if (code === 1 || code === 2) return { en: 'Partly cloudy', sw: 'Mawingu kiasi' };
  if (code === 3) return { en: 'Overcast', sw: 'Mawingu mengi' };
  if (code === 45 || code === 48) return { en: 'Foggy', sw: 'Ukungu' };
  if (code >= 51 && code <= 57) return { en: 'Drizzle', sw: 'Manyunyu' };
  if (code >= 61 && code <= 67) return { en: 'Rain', sw: 'Mvua' };
  if (code >= 71 && code <= 77) return { en: 'Snow', sw: 'Theluji' };
  if (code >= 80 && code <= 82) return { en: 'Rain showers', sw: 'Mvua ya rasharasha' };
  if (code >= 85 && code <= 86) return { en: 'Snow showers', sw: 'Theluji ya rasharasha' };
  if (code >= 95) return { en: 'Thunderstorm', sw: 'Radi na mvua' };
  return { en: 'Variable', sw: 'Hali inayobadilika' };
}

export async function fetchCurrentWeather(
  lat: number,
  lng: number
): Promise<LiveWeatherSnapshot | null> {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_500);
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    lat.toFixed(3)
  )}&longitude=${encodeURIComponent(
    lng.toFixed(3)
  )}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`;

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      timezone?: string;
      current?: {
        time?: string;
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
    };
    const current = data.current;
    if (!current || typeof current.temperature_2m !== 'number') return null;
    const wCode = typeof current.weather_code === 'number' ? current.weather_code : null;
    const desc = describeWeatherCode(wCode);

    return {
      temperatureC: Math.round(current.temperature_2m * 10) / 10,
      feelsLikeC:
        typeof current.apparent_temperature === 'number'
          ? Math.round(current.apparent_temperature * 10) / 10
          : null,
      humidityPercent:
        typeof current.relative_humidity_2m === 'number'
          ? Math.round(current.relative_humidity_2m)
          : null,
      windSpeedKmh:
        typeof current.wind_speed_10m === 'number'
          ? Math.round(current.wind_speed_10m * 10) / 10
          : null,
      weatherCode: wCode,
      conditionEn: desc.en,
      conditionSw: desc.sw,
      timezone: typeof data.timezone === 'string' ? data.timezone : null,
      observedAt: typeof current.time === 'string' ? current.time : null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function registerLocationRoutes(app: Express): void {
  app.get('/api/location/reverse-geocode', async (req: Request, res: Response) => {
    const language = parseLanguage(req.query.language);
    if (!checkRateLimit(req)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error:
          language === 'sw'
            ? 'Maombi mengi mno kwa muda mfupi. Tafadhali subiri kidogo.'
            : 'Too many location requests. Please wait a moment and try again.',
      });
      return;
    }

    const rawLat = typeof req.query.lat === 'string' ? Number(req.query.lat) : NaN;
    const rawLng = typeof req.query.lng === 'string' ? Number(req.query.lng) : NaN;

    if (
      !Number.isFinite(rawLat) ||
      !Number.isFinite(rawLng) ||
      rawLat < -90 ||
      rawLat > 90 ||
      rawLng < -180 ||
      rawLng > 180
    ) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_COORDS',
        error:
          language === 'sw'
            ? 'Kuratibu si sahihi. Latitudo lazima iwe -90..90 na longitudo -180..180.'
            : 'Invalid coordinates. Latitude must be between -90 and 90, longitude between -180 and 180.',
      });
      return;
    }

    const params = new URLSearchParams({
      latlng: `${rawLat.toFixed(6)},${rawLng.toFixed(6)}`,
    });
    const google = await fetchGoogleGeocode(params, language);
    if (google.kind === 'quota') {
      res.status(429).json({ ok: false, code: google.code, error: google.error });
      return;
    }
    if (google.kind === 'ok' && google.result) {
      res.status(200).json({ ok: true, status: 'OK', result: google.result });
      return;
    }
    if (google.kind === 'zero') {
      res.status(200).json({ ok: true, status: 'ZERO_RESULTS', result: null });
      return;
    }

    // Free OpenStreetMap Nominatim fallback when Google Geocoding key is denied or unconfigured
    const fallback = await fetchNominatimReverse(rawLat, rawLng, language);
    if (fallback.result) {
      res.status(200).json({ ok: true, status: 'OK', result: fallback.result });
      return;
    }

    if (fallback.timedOut) {
      res.status(504).json({
        ok: false,
        code: 'GEOCODE_TIMEOUT',
        error:
          language === 'sw'
            ? 'Muda wa kutafuta jina la eneo umeisha. Tafadhali jaribu tena au andika eneo lako kwa mkono.'
            : 'Location name lookup timed out. Please retry or enter your location manually.',
      });
      return;
    }

    res.status(502).json({
      ok: false,
      code: 'GEOCODE_UNAVAILABLE',
      error:
        language === 'sw'
          ? 'Imeshindwa kupata jina la eneo kwa sasa. Jaribu tena au andika eneo lako kwa mkono.'
          : 'Unable to retrieve the readable location name right now. Please retry or enter your location manually.',
    });
  });

  app.get('/api/location/geocode', async (req: Request, res: Response) => {
    const language = parseLanguage(req.query.language);
    if (!checkRateLimit(req)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error:
          language === 'sw'
            ? 'Maombi mengi mno kwa muda mfupi. Tafadhali subiri kidogo.'
            : 'Too many location requests. Please wait a moment and try again.',
      });
      return;
    }

    const address = typeof req.query.address === 'string' ? req.query.address.trim() : '';
    if (address.length < 2 || address.length > 200) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_ADDRESS',
        error:
          language === 'sw'
            ? 'Tafadhali andika jina la mahali au anwani (herufi 2 hadi 200).'
            : 'Please enter an address or place name (2 to 200 characters).',
      });
      return;
    }

    const params = new URLSearchParams({ address });
    const google = await fetchGoogleGeocode(params, language);
    if (google.kind === 'quota') {
      res.status(429).json({ ok: false, code: google.code, error: google.error });
      return;
    }
    if (google.kind === 'ok' && google.result) {
      res.status(200).json({ ok: true, status: 'OK', result: google.result });
      return;
    }
    if (google.kind === 'zero') {
      res.status(200).json({ ok: true, status: 'ZERO_RESULTS', result: null });
      return;
    }

    // Free OpenStreetMap Nominatim fallback when Google Geocoding key is denied or unconfigured
    const fallback = await fetchNominatimForward(address, language);
    if (fallback.result) {
      res.status(200).json({ ok: true, status: 'OK', result: fallback.result });
      return;
    }

    if (fallback.timedOut) {
      res.status(504).json({
        ok: false,
        code: 'GEOCODE_TIMEOUT',
        error:
          language === 'sw'
            ? 'Muda wa kutafuta eneo umeisha. Tafadhali jaribu tena.'
            : 'Address lookup timed out. Please try again.',
      });
      return;
    }

    res.status(200).json({ ok: true, status: 'ZERO_RESULTS', result: null });
  });

  app.get('/api/location/weather', async (req: Request, res: Response) => {
    const language = parseLanguage(req.query.language);
    if (!checkRateLimit(req)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error:
          language === 'sw'
            ? 'Maombi mengi mno kwa muda mfupi.'
            : 'Too many requests. Please try again shortly.',
      });
      return;
    }

    const rawLat = typeof req.query.lat === 'string' ? Number(req.query.lat) : NaN;
    const rawLng = typeof req.query.lng === 'string' ? Number(req.query.lng) : NaN;
    if (
      !Number.isFinite(rawLat) ||
      !Number.isFinite(rawLng) ||
      rawLat < -90 ||
      rawLat > 90 ||
      rawLng < -180 ||
      rawLng > 180
    ) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_COORDS',
        error:
          language === 'sw'
            ? 'Kuratibu za hali ya hewa si sahihi.'
            : 'Invalid coordinates for weather lookup.',
      });
      return;
    }

    const weather = await fetchCurrentWeather(rawLat, rawLng);
    if (!weather) {
      res.status(502).json({
        ok: false,
        code: 'WEATHER_UNAVAILABLE',
        error:
          language === 'sw'
            ? 'Hali ya hewa haipatikani kwa sasa.'
            : 'Live weather data is currently unavailable.',
      });
      return;
    }

    res.status(200).json({ ok: true, weather });
  });
}
