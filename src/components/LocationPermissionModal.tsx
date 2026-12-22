import { useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, UserLocation } from '../types/chat';

interface LocationPermissionModalProps {
  open: boolean;
  language: Language;
  currentLocation: UserLocation | null;
  onClose: () => void;
  onSetLocation: (location: UserLocation | null) => void;
  onOpenFullMap?: () => void;
}

interface GeocodeApiPayload {
  ok?: boolean;
  status?: string;
  code?: string;
  error?: string;
  result?: {
    formattedAddress: string;
    location: { lat: number; lng: number };
    source?: 'google_maps' | 'nominatim';
    components: {
      street: string | null;
      neighborhood: string | null;
      district: string | null;
      city: string | null;
      region: string | null;
      country: string | null;
      postalCode: string | null;
    };
  } | null;
}

const REQUEST_TIMEOUT_MS = 11_000;

/**
 * Produces a concise, readable place name such as "Mwanza, Tanzania"
 * rather than raw GPS coordinates or overly long street strings.
 */
export function buildReadableLocationLabel(parts: {
  neighborhood?: string | null;
  district?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  fallback?: string;
}): string {
  const clean = (v?: string | null) => (v && v.trim() ? v.trim() : null);
  const city = clean(parts.city);
  const region = clean(parts.region);
  const district = clean(parts.district);
  const neighborhood = clean(parts.neighborhood);
  const country = clean(parts.country);

  const primary = city || district || neighborhood || region;
  if (primary && country && primary.toLowerCase() !== country.toLowerCase()) {
    return `${primary}, ${country}`;
  }
  if (primary && region && primary.toLowerCase() !== region.toLowerCase()) {
    return `${primary}, ${region}`;
  }
  const unique: string[] = [];
  for (const val of [neighborhood, district, city, region, country]) {
    if (val && !unique.some((u) => u.toLowerCase() === val.toLowerCase())) {
      unique.push(val);
    }
  }
  return unique.join(', ') || clean(parts.fallback) || '';
}

async function fetchWithTimeout(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export function LocationPermissionModal({
  open,
  language,
  currentLocation,
  onClose,
  onSetLocation,
  onOpenFullMap,
}: LocationPermissionModalProps) {
  const isSw = language === 'sw';
  const [manualInput, setManualInput] = useState('');
  const [sharePrecise, setSharePrecise] = useState<boolean>(
    currentLocation?.sharePreciseCoords ?? false
  );
  const [loadingStage, setLoadingStage] = useState<'gps' | 'geocoding' | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [canRetryReverse, setCanRetryReverse] = useState(false);
  const [canRetryGps, setCanRetryGps] = useState(false);

  // Kept strictly in memory so Retry can re-run reverse geocoding without exposing raw numbers
  const pendingCoordsRef = useRef<{ lat: number; lng: number; accuracyMeters: number | null } | null>(
    null
  );

  if (!open) return null;

  const isLocating = loadingStage !== null;

  const handleTogglePrecise = (nextVal: boolean) => {
    setSharePrecise(nextVal);
    if (currentLocation) {
      onSetLocation({ ...currentLocation, sharePreciseCoords: nextVal });
    }
  };

  const runReverseGeocode = async (lat: number, lng: number, accuracyMeters: number | null) => {
    setLoadingStage('geocoding');
    setErrorMsg(null);
    setInfoMsg(null);
    setCanRetryReverse(false);
    setCanRetryGps(false);

    try {
      const res = await fetchWithTimeout(
        `/api/location/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(
          lng
        )}&language=${language}`
      );
      const data = (await res.json().catch(() => null)) as GeocodeApiPayload | null;

      if (res.status === 429 && data?.code === 'OVER_QUERY_LIMIT') {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }

      if (res.ok && data?.ok && data.result) {
        const c = data.result.components;
        const label = buildReadableLocationLabel({
          neighborhood: c.neighborhood,
          district: c.district,
          city: c.city,
          region: c.region,
          country: c.country,
          fallback:
            data.result.formattedAddress ||
            (isSw ? 'Eneo lililotambuliwa' : 'Detected location'),
        });
        const loc: UserLocation = {
          source: 'gps',
          label,
          formattedAddress: data.result.formattedAddress || label,
          neighborhood: c.neighborhood ?? null,
          district: c.district ?? null,
          city: c.city ?? null,
          region: c.region ?? null,
          country: c.country ?? null,
          postalCode: c.postalCode ?? null,
          lat,
          lng,
          accuracyMeters,
          geocoder: data.result.source === 'google_maps' ? 'google_maps' : 'nominatim',
          sharePreciseCoords: sharePrecise,
          updatedAt: Date.now(),
        };
        pendingCoordsRef.current = { lat, lng, accuracyMeters };
        onSetLocation(loc);
        setInfoMsg(isSw ? `Eneo limepatikana: ${label}` : `Location detected: ${label}`);
      } else {
        // Keep coordinates internally for retry and weather, never show raw numbers as the label
        pendingCoordsRef.current = { lat, lng, accuracyMeters };
        setCanRetryReverse(true);
        setErrorMsg(
          data?.error ||
            (isSw
              ? 'GPS imepata ishara yako, lakini hatukuweza kutafsiri jina la eneo kwa sasa. Bonyeza "Jaribu Tena" au andika jina la mji/eneo hapa chini.'
              : 'GPS detected your position, but the readable location name could not be resolved right now. Tap Retry or enter your city/area manually below.')
        );
      }
    } catch (err) {
      pendingCoordsRef.current = { lat, lng, accuracyMeters };
      setCanRetryReverse(true);
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      setErrorMsg(
        isTimeout
          ? isSw
            ? 'Muda wa kutafuta jina la eneo umeisha. Bonyeza "Jaribu Tena" au andika mji wako kwa mkono.'
            : 'Looking up the place name timed out. Please tap Retry or enter your location manually.'
          : isSw
          ? 'Hitilafu ya mtandao wakati wa kutafuta jina la eneo. Bonyeza "Jaribu Tena" au andika eneo lako kwa mkono.'
          : 'Network error while resolving your location name. Tap Retry or enter your location manually.'
      );
    } finally {
      setLoadingStage(null);
    }
  };

  const handleRequestGps = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setCanRetryReverse(false);
    setCanRetryGps(false);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg(
        isSw
          ? 'Kivinjari chako hakiauni GPS. Tafadhali andika mji au eneo lako kwa mkono hapa chini.'
          : 'Your browser does not support GPS geolocation. Please enter your city or area manually below.'
      );
      return;
    }

    setLoadingStage('gps');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const accuracyMeters = Number.isFinite(position.coords.accuracy)
          ? Math.round(position.coords.accuracy)
          : null;
        pendingCoordsRef.current = { lat, lng, accuracyMeters };
        void runReverseGeocode(lat, lng, accuracyMeters);
      },
      (err) => {
        setLoadingStage(null);
        setCanRetryGps(err.code !== err.PERMISSION_DENIED);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setErrorMsg(
              isSw
                ? 'Ruhusa ya eneo (Location) imekataliwa. Washa ruhusa ya GPS kwenye simu au kivinjari chako, au andika mji/eneo lako hapa chini.'
                : 'Location permission was denied. Enable location access in your device or browser settings, or enter your city/area manually below.'
            );
            break;
          case err.POSITION_UNAVAILABLE:
            setErrorMsg(
              isSw
                ? 'Ishara ya GPS haipatikani kwa sasa. Jaribu tena au andika eneo lako kwa mkono.'
                : 'GPS position is currently unavailable. Please retry or enter your location manually.'
            );
            break;
          case err.TIMEOUT:
            setErrorMsg(
              isSw
                ? 'Muda wa kutafuta GPS umeisha. Bonyeza "Jaribu Tena" au andika mji wako hapa chini.'
                : 'GPS lookup timed out. Please tap Retry or enter your location manually.'
            );
            break;
          default:
            setErrorMsg(
              isSw
                ? 'Imeshindwa kutambua eneo la GPS. Jaribu tena au andika eneo lako kwa mkono hapa chini.'
                : 'Unable to determine GPS location. Please retry or enter your location manually below.'
            );
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  const handleRetry = () => {
    if (canRetryReverse && pendingCoordsRef.current) {
      const { lat, lng, accuracyMeters } = pendingCoordsRef.current;
      void runReverseGeocode(lat, lng, accuracyMeters);
      return;
    }
    handleRequestGps();
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const q = manualInput.trim();
    if (q.length < 2) {
      setErrorMsg(
        isSw
          ? 'Andika angalau herufi 2 za mji, mkoa, wilaya, au eneo.'
          : 'Please enter at least 2 characters for a city, region, district, or area.'
      );
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    setCanRetryReverse(false);
    setCanRetryGps(false);
    setIsSearching(true);

    try {
      const res = await fetchWithTimeout(
        `/api/location/geocode?address=${encodeURIComponent(q)}&language=${language}`
      );
      const data = (await res.json().catch(() => null)) as GeocodeApiPayload | null;

      if (res.status === 429 && data?.code === 'OVER_QUERY_LIMIT') {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }

      if (res.ok && data?.ok && data.result) {
        const c = data.result.components;
        const label = buildReadableLocationLabel({
          neighborhood: c.neighborhood,
          district: c.district,
          city: c.city,
          region: c.region,
          country: c.country,
          fallback: data.result.formattedAddress || q,
        });
        onSetLocation({
          source: 'manual',
          label,
          formattedAddress: data.result.formattedAddress || label,
          neighborhood: c.neighborhood ?? null,
          district: c.district ?? null,
          city: c.city ?? null,
          region: c.region ?? null,
          country: c.country ?? null,
          postalCode: c.postalCode ?? null,
          lat: data.result.location.lat,
          lng: data.result.location.lng,
          accuracyMeters: null,
          geocoder: data.result.source === 'google_maps' ? 'google_maps' : 'nominatim',
          sharePreciseCoords: sharePrecise,
          updatedAt: Date.now(),
        });
        setManualInput('');
        setInfoMsg(isSw ? `Eneo limewekwa: ${label}` : `Location set: ${label}`);
      } else {
        onSetLocation({
          source: 'manual',
          label: q,
          formattedAddress: q,
          neighborhood: null,
          district: null,
          city: null,
          region: null,
          country: null,
          postalCode: null,
          lat: null,
          lng: null,
          accuracyMeters: null,
          geocoder: 'manual',
          sharePreciseCoords: false,
          updatedAt: Date.now(),
        });
        setManualInput('');
        setInfoMsg(isSw ? `Eneo limewekwa: ${q}` : `Location set: ${q}`);
      }
    } catch {
      onSetLocation({
        source: 'manual',
        label: q,
        formattedAddress: q,
        neighborhood: null,
        district: null,
        city: null,
        region: null,
        country: null,
        postalCode: null,
        lat: null,
        lng: null,
        accuracyMeters: null,
        geocoder: 'manual',
        sharePreciseCoords: false,
        updatedAt: Date.now(),
      });
      setManualInput('');
      setInfoMsg(isSw ? `Eneo limewekwa: ${q}` : `Location set: ${q}`);
    } finally {
      setIsSearching(false);
    }
  };

  const hasStructuredDetails =
    currentLocation &&
    Boolean(
      currentLocation.country ||
        currentLocation.region ||
        currentLocation.city ||
        currentLocation.district ||
        currentLocation.neighborhood
    );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#040914]/80 backdrop-blur-xs"
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] rounded-t-2xl sm:rounded-2xl bg-[#0B1730] border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/12 bg-[#09142B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
            <h2 id="location-modal-title" className="font-display text-base font-bold">
              {isSw ? 'Ruhusa ya Eneo' : 'Location Awareness'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isSw ? 'Funga' : 'Close'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <p className="text-xs text-slate-300 leading-relaxed">
            {isSw
              ? 'ALPHANOVA AI inaomba ruhusa yako kabla ya kusoma GPS ili ikusaidie na huduma za karibu, biashara, hali ya hewa na maeneo. Tunaonyesha jina la eneo pekee, si namba za GPS.'
              : 'ALPHANOVA AI asks for your permission before accessing GPS so it can help with nearby services, businesses, live weather, and local places. Only readable place names are shown.'}
          </p>

          {/* Current Detected Location */}
          {currentLocation && (
            <div className="rounded-xl bg-[#071024] border border-sky-400/35 p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {currentLocation.source === 'gps'
                        ? isSw
                          ? 'Eneo la GPS'
                          : 'Detected via GPS'
                        : isSw
                        ? 'Eneo la Mkono'
                        : 'Entered Manually'}
                    </span>
                  </p>
                  <p className="text-base font-bold text-white leading-snug">
                    {currentLocation.label}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    pendingCoordsRef.current = null;
                    setCanRetryReverse(false);
                    setCanRetryGps(false);
                    onSetLocation(null);
                    setInfoMsg(null);
                    setErrorMsg(null);
                  }}
                  aria-label={isSw ? 'Futa eneo' : 'Remove location'}
                  className="min-h-[34px] px-2.5 rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white hover:bg-red-500/20 hover:border-red-400/40 inline-flex items-center gap-1 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Futa' : 'Clear'}</span>
                </button>
              </div>

              {hasStructuredDetails && (
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2.5 border-t border-white/10 text-xs">
                  {currentLocation.neighborhood && (
                    <div>
                      <dt className="text-slate-400">{isSw ? 'Eneo la Karibu' : 'Nearby area'}</dt>
                      <dd className="text-slate-100 font-medium">{currentLocation.neighborhood}</dd>
                    </div>
                  )}
                  {currentLocation.district && (
                    <div>
                      <dt className="text-slate-400">{isSw ? 'Wilaya' : 'District'}</dt>
                      <dd className="text-slate-100 font-medium">{currentLocation.district}</dd>
                    </div>
                  )}
                  {currentLocation.city && (
                    <div>
                      <dt className="text-slate-400">{isSw ? 'Mji' : 'City'}</dt>
                      <dd className="text-slate-100 font-medium">{currentLocation.city}</dd>
                    </div>
                  )}
                  {currentLocation.region && (
                    <div>
                      <dt className="text-slate-400">{isSw ? 'Mkoa' : 'Region'}</dt>
                      <dd className="text-slate-100 font-medium">{currentLocation.region}</dd>
                    </div>
                  )}
                  {currentLocation.country && (
                    <div>
                      <dt className="text-slate-400">{isSw ? 'Nchi' : 'Country'}</dt>
                      <dd className="text-slate-100 font-medium">{currentLocation.country}</dd>
                    </div>
                  )}
                </dl>
              )}

              {currentLocation.geocoder === 'nominatim' && (
                <p className="text-[10px] text-slate-500">
                  {isSw ? 'Jina la eneo kupitia ' : 'Place name via '}
                  <a
                    href="https://www.openstreetmap.org/copyright"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-slate-300"
                  >
                    © OpenStreetMap contributors
                  </a>
                </p>
              )}
            </div>
          )}

          {/* Primary GPS Consent Button */}
          <button
            type="button"
            onClick={handleRequestGps}
            disabled={isLocating}
            className="w-full min-h-[46px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-70 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            {isLocating ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Crosshair className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {loadingStage === 'gps'
                ? isSw
                  ? 'Inapata ishara ya GPS...'
                  : 'Getting GPS signal...'
                : loadingStage === 'geocoding'
                ? isSw
                  ? 'Inatafuta jina la eneo...'
                  : 'Finding readable place name...'
                : isSw
                ? 'Ruhusu GPS Kutambua Eneo'
                : 'Allow GPS Location'}
            </span>
          </button>

          {/* Manual Entry Divider */}
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="h-px flex-1 bg-white/10" />
            <span>{isSw ? 'AU WEKA KWA MKONO' : 'OR ENTER MANUALLY'}</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={(e) => void handleManualSubmit(e)} className="flex gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder={
                isSw
                  ? 'Mf. Mwanza, Tanzania au Kariakoo'
                  : 'e.g. Mwanza, Tanzania or London, UK'
              }
              aria-label={isSw ? 'Andika eneo lako' : 'Enter your location'}
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-400/60"
            />
            <button
              type="submit"
              disabled={isSearching}
              className="min-h-[44px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-[#071024] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              {isSearching ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isSw ? 'Weka' : 'Set'}</span>
            </button>
          </form>

          {/* Privacy Toggle */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#071024] border border-white/10 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={sharePrecise}
              onChange={(e) => handleTogglePrecise(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-sky-400 shrink-0"
            />
            <span className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-white block">
                {isSw
                  ? 'Shiriki kuratibu kamili za ndani na AI'
                  : 'Share precise internal coordinates with AI'}
              </strong>
              {isSw
                ? 'Ikizimwa (chaguo-msingi), AI inaona tu nchi, mkoa, mji, wilaya na eneo la karibu.'
                : 'When off (default), the AI only receives your country, region, city, district, and nearby area.'}
            </span>
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-400/40 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100 space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
              {(canRetryReverse || canRetryGps) && (
                <button
                  type="button"
                  onClick={handleRetry}
                  disabled={isLocating}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold text-xs transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Jaribu Tena' : 'Retry'}</span>
                </button>
              )}
            </div>
          )}

          {infoMsg && !errorMsg && (
            <div
              role="status"
              className="rounded-xl border border-emerald-400/40 bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-100 flex items-start gap-2"
            >
              <Check className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{infoMsg}</span>
            </div>
          )}

          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>
                {isSw ? 'Faragha kwanza — haihifadhiwi.' : 'Privacy-first — session only.'}
              </span>
            </span>
            {onOpenFullMap && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullMap();
                }}
                className="text-sky-300 hover:text-sky-200 font-semibold whitespace-nowrap"
              >
                {isSw ? 'Fungua Ramani →' : 'Open Map →'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
