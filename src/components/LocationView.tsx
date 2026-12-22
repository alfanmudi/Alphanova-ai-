import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  Check,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquare,
  Navigation,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Trash2,
} from 'lucide-react';
import type { Language, UserLocation } from '../types/chat';
import { LanguageSelector } from './LanguageSelector';
import { buildReadableLocationLabel } from './LocationPermissionModal';

interface LocationViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onSendToChat: (prompt: string) => void;
  onSetSessionLocation?: (location: UserLocation | null) => void;
}

interface Coordinates {
  lat: number;
  lng: number;
}

interface AddressDetails {
  formattedAddress: string;
  placeId: string | null;
  location: Coordinates;
  locationType: string | null;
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
}

interface FixMetadata {
  accuracyMeters: number | null;
  altitudeMeters: number | null;
  headingDeg: number | null;
  speedMps: number | null;
  timestamp: number;
  source: 'gps' | 'search' | 'pin';
}

const DEFAULT_WORLD_CENTER: Coordinates = { lat: 0, lng: 20 };

function haversineMeters(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function MapCameraController({
  target,
  zoom,
  panToken,
}: {
  target: Coordinates | null;
  zoom: number;
  panToken: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target);
    map.setZoom(zoom);
  }, [map, target?.lat, target?.lng, zoom, panToken]);

  return null;
}

function dispatchQuotaExceededIfApplicable(status: number, code?: string, payloadStatus?: string) {
  if (
    (status === 429 && code === 'OVER_QUERY_LIMIT') ||
    code === 'OVER_QUERY_LIMIT' ||
    payloadStatus === 'RESOURCE_EXHAUSTED'
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

export function LocationView({
  language,
  onLanguageChange,
  onSendToChat,
  onSetSessionLocation,
}: LocationViewProps) {
  const isSw = language === 'sw';
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();

  const [selectedCoords, setSelectedCoords] = useState<Coordinates | null>(null);
  const [targetZoom, setTargetZoom] = useState<number>(2);
  const [panToken, setPanToken] = useState<number>(0);
  const [fixMeta, setFixMeta] = useState<FixMetadata | null>(null);
  const [addressInfo, setAddressInfo] = useState<AddressDetails | null>(null);
  const [infoWindowOpen, setInfoWindowOpen] = useState<boolean>(false);

  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [isTracking, setIsTracking] = useState<boolean>(false);
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'coords' | 'address' | null>(null);
  const [canRetryReverse, setCanRetryReverse] = useState<boolean>(false);

  const watchIdRef = useRef<number | null>(null);
  const lastGeocodedCoordsRef = useRef<Coordinates | null>(null);
  const lastReverseAttemptRef = useRef<{
    coords: Coordinates;
    source: 'gps' | 'search' | 'pin';
    accuracyMeters: number | null;
  } | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const stopLiveTracking = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTracking(false);
  }, []);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const publishSessionLocation = useCallback(
    (
      coords: Coordinates,
      details: AddressDetails | null,
      source: 'gps' | 'search' | 'pin',
      accuracyMeters: number | null = null
    ) => {
      if (!onSetSessionLocation) return;
      const comps = details?.components;
      const label = buildReadableLocationLabel({
        neighborhood: comps?.neighborhood,
        district: comps?.district,
        city: comps?.city,
        region: comps?.region,
        country: comps?.country,
        fallback:
          details?.formattedAddress ||
          (isSw ? 'Eneo lililochaguliwa kwenye ramani' : 'Selected map location'),
      });
      onSetSessionLocation({
        source: source === 'gps' ? 'gps' : 'manual',
        label,
        formattedAddress: details?.formattedAddress || label,
        neighborhood: comps?.neighborhood ?? null,
        district: comps?.district ?? null,
        city: comps?.city ?? null,
        region: comps?.region ?? null,
        country: comps?.country ?? null,
        postalCode: comps?.postalCode ?? null,
        lat: coords.lat,
        lng: coords.lng,
        accuracyMeters,
        geocoder:
          details?.source === 'google_maps'
            ? 'google_maps'
            : details?.source === 'nominatim'
            ? 'nominatim'
            : 'manual',
        sharePreciseCoords: false,
        updatedAt: Date.now(),
      });
    },
    [isSw, onSetSessionLocation]
  );

  const reverseGeocode = useCallback(
    async (
      coords: Coordinates,
      force = false,
      meta: { source: 'gps' | 'search' | 'pin'; accuracyMeters?: number | null } = {
        source: 'pin',
        accuracyMeters: null,
      }
    ) => {
      if (
        !force &&
        lastGeocodedCoordsRef.current &&
        haversineMeters(lastGeocodedCoordsRef.current, coords) < 25
      ) {
        return;
      }

      lastReverseAttemptRef.current = {
        coords,
        source: meta.source,
        accuracyMeters: meta.accuracyMeters ?? null,
      };
      setIsGeocoding(true);
      setNoticeMsg(null);
      setErrorMsg(null);
      setCanRetryReverse(false);

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 11_000);

      try {
        const res = await fetch(
          `/api/location/reverse-geocode?lat=${encodeURIComponent(coords.lat)}&lng=${encodeURIComponent(
            coords.lng
          )}&language=${language}`,
          { signal: controller.signal }
        );
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          status?: string;
          code?: string;
          error?: string;
          result?: AddressDetails | null;
        } | null;

        if (!res.ok || !data?.ok) {
          dispatchQuotaExceededIfApplicable(res.status, data?.code);
          setCanRetryReverse(true);
          setErrorMsg(
            data?.error ||
              (isSw
                ? 'Imeshindwa kupata jina la eneo hili kwa sasa. Bonyeza "Jaribu Tena" au tafuta jina la mji.'
                : 'Could not retrieve a readable location name right now. Click Retry or search manually.')
          );
          return;
        }

        lastGeocodedCoordsRef.current = coords;
        if (data.result) {
          setAddressInfo(data.result);
          setInfoWindowOpen(true);
          publishSessionLocation(coords, data.result, meta.source, meta.accuracyMeters ?? null);
        } else {
          setAddressInfo(null);
          setNoticeMsg(
            isSw
              ? 'Hakuna jina la mtaa lililopatikana kwenye nukta hii. Jaribu kutafuta jina la mji au eneo hapa juu.'
              : 'No place name was found at this exact spot. Try searching a nearby city or area above.'
          );
        }
      } catch (err) {
        setCanRetryReverse(true);
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        setErrorMsg(
          isTimeout
            ? isSw
              ? 'Muda wa kutafuta jina la eneo umeisha. Bonyeza "Jaribu Tena" au tafuta kwa mkono.'
              : 'Location name lookup timed out. Click Retry or search manually.'
            : isSw
            ? 'Hitilafu ya mtandao wakati wa kutafuta jina la eneo. Bonyeza "Jaribu Tena".'
            : 'Network error while looking up the location name. Click Retry.'
        );
      } finally {
        window.clearTimeout(timeout);
        setIsGeocoding(false);
      }
    },
    [isSw, language, publishSessionLocation]
  );

  const mapGeoError = useCallback(
    (err: GeolocationPositionError): string => {
      switch (err.code) {
        case err.PERMISSION_DENIED:
          return isSw
            ? 'Ruhusa ya eneo (Location) imekataliwa. Washa ruhusa ya eneo kwenye kivinjari chako au tafuta jina la mahali hapa chini.'
            : 'Location permission was denied. Enable location access in your browser settings or search an address manually below.';
        case err.POSITION_UNAVAILABLE:
          return isSw
            ? 'Taarifa za GPS/eneo hazipatikani kwa sasa kwenye kifaa chako.'
            : 'GPS/location information is currently unavailable on this device.';
        case err.TIMEOUT:
          return isSw
            ? 'Muda wa kutafuta eneo la GPS umeisha. Jaribu tena au tafuta jina la mahali.'
            : 'Location lookup timed out. Please try again or search an address manually.';
        default:
          return isSw
            ? 'Imeshindwa kutambua eneo lako kwa sasa.'
            : 'Unable to determine your location right now.';
      }
    },
    [isSw]
  );

  const handleLocateOnce = useCallback(() => {
    setErrorMsg(null);
    setNoticeMsg(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg(
        isSw
          ? 'Kivinjari hiki hakiauni huduma ya GPS/Geolocation.'
          : 'Geolocation is not supported by this browser.'
      );
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: Coordinates = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setSelectedCoords(coords);
        setTargetZoom(15);
        setPanToken((n) => n + 1);
        const accuracyMeters = Number.isFinite(position.coords.accuracy)
          ? Math.round(position.coords.accuracy)
          : null;
        setFixMeta({
          accuracyMeters,
          altitudeMeters:
            typeof position.coords.altitude === 'number' && Number.isFinite(position.coords.altitude)
              ? Math.round(position.coords.altitude)
              : null,
          headingDeg:
            typeof position.coords.heading === 'number' && Number.isFinite(position.coords.heading)
              ? Math.round(position.coords.heading)
              : null,
          speedMps:
            typeof position.coords.speed === 'number' && Number.isFinite(position.coords.speed)
              ? Number(position.coords.speed.toFixed(1))
              : null,
          timestamp: position.timestamp || Date.now(),
          source: 'gps',
        });
        setIsLocating(false);
        void reverseGeocode(coords, true, { source: 'gps', accuracyMeters });
      },
      (err) => {
        setIsLocating(false);
        setErrorMsg(mapGeoError(err));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }, [isSw, mapGeoError, reverseGeocode]);

  const handleToggleTracking = useCallback(() => {
    if (isTracking) {
      stopLiveTracking();
      return;
    }

    setErrorMsg(null);
    setNoticeMsg(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg(
        isSw
          ? 'Kivinjari hiki hakiauni ufuatiliaji wa GPS.'
          : 'Geolocation tracking is not supported by this browser.'
      );
      return;
    }

    setIsTracking(true);
    const id = navigator.geolocation.watchPosition(
      (position) => {
        const coords: Coordinates = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setSelectedCoords(coords);
        setTargetZoom(15);
        setPanToken((n) => n + 1);
        const accuracyMeters = Number.isFinite(position.coords.accuracy)
          ? Math.round(position.coords.accuracy)
          : null;
        setFixMeta({
          accuracyMeters,
          altitudeMeters:
            typeof position.coords.altitude === 'number' && Number.isFinite(position.coords.altitude)
              ? Math.round(position.coords.altitude)
              : null,
          headingDeg:
            typeof position.coords.heading === 'number' && Number.isFinite(position.coords.heading)
              ? Math.round(position.coords.heading)
              : null,
          speedMps:
            typeof position.coords.speed === 'number' && Number.isFinite(position.coords.speed)
              ? Number(position.coords.speed.toFixed(1))
              : null,
          timestamp: position.timestamp || Date.now(),
          source: 'gps',
        });
        void reverseGeocode(coords, false, { source: 'gps', accuracyMeters });
      },
      (err) => {
        stopLiveTracking();
        setErrorMsg(mapGeoError(err));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
    watchIdRef.current = id;
  }, [isSw, isTracking, mapGeoError, reverseGeocode, stopLiveTracking]);

  const handleSearchAddress = async (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setErrorMsg(
        isSw
          ? 'Andika angalau herufi 2 za jina la mahali au anwani.'
          : 'Enter at least 2 characters for an address or place name.'
      );
      return;
    }

    stopLiveTracking();
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsGeocoding(true);

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 11_000);

    try {
      const res = await fetch(
        `/api/location/geocode?address=${encodeURIComponent(q)}&language=${language}`,
        { signal: controller.signal }
      );
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        status?: string;
        code?: string;
        error?: string;
        result?: AddressDetails | null;
      } | null;

      if (!res.ok || !data?.ok) {
        dispatchQuotaExceededIfApplicable(res.status, data?.code);
        setErrorMsg(
          data?.error ||
            (isSw ? 'Imeshindwa kutafuta anwani hii.' : 'Could not search for this address.')
        );
        return;
      }

      if (!data.result) {
        setNoticeMsg(
          isSw
            ? `Hakuna mahali palipopatikana kwa "${q}". Jaribu jina pana zaidi.`
            : `No matching location found for "${q}". Try adding a city or country.`
        );
        return;
      }

      const coords = data.result.location;
      lastGeocodedCoordsRef.current = coords;
      setSelectedCoords(coords);
      setAddressInfo(data.result);
      setInfoWindowOpen(true);
      setTargetZoom(14);
      setPanToken((n) => n + 1);
      setFixMeta({
        accuracyMeters: null,
        altitudeMeters: null,
        headingDeg: null,
        speedMps: null,
        timestamp: Date.now(),
        source: 'search',
      });
      publishSessionLocation(coords, data.result, 'search', null);
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      setErrorMsg(
        isTimeout
          ? isSw
            ? 'Muda wa kutafuta eneo umeisha. Tafadhali jaribu tena.'
            : 'Location search timed out. Please try again.'
          : isSw
          ? 'Hitilafu ya mtandao wakati wa kutafuta anwani.'
          : 'Network error while searching the address.'
      );
    } finally {
      window.clearTimeout(timeout);
      setIsGeocoding(false);
    }
  };

  const handleMapClick = useCallback(
    (event: MapMouseEvent) => {
      const latLng = event.detail.latLng;
      if (!latLng) return;
      stopLiveTracking();
      setErrorMsg(null);
      setNoticeMsg(null);
      const coords: Coordinates = { lat: latLng.lat, lng: latLng.lng };
      setSelectedCoords(coords);
      setTargetZoom((prev) => Math.max(prev, 13));
      setPanToken((n) => n + 1);
      setFixMeta({
        accuracyMeters: null,
        altitudeMeters: null,
        headingDeg: null,
        speedMps: null,
        timestamp: Date.now(),
        source: 'pin',
      });
      void reverseGeocode(coords, true, { source: 'pin', accuracyMeters: null });
    },
    [reverseGeocode, stopLiveTracking]
  );

  const handleClearLocation = () => {
    stopLiveTracking();
    setSelectedCoords(null);
    setAddressInfo(null);
    setFixMeta(null);
    setInfoWindowOpen(false);
    setErrorMsg(null);
    setNoticeMsg(null);
    setCanRetryReverse(false);
    lastGeocodedCoordsRef.current = null;
    lastReverseAttemptRef.current = null;
    setTargetZoom(2);
    onSetSessionLocation?.(null);
  };

  const handleRetryReverse = () => {
    if (lastReverseAttemptRef.current) {
      const { coords, source, accuracyMeters } = lastReverseAttemptRef.current;
      void reverseGeocode(coords, true, { source, accuracyMeters });
      return;
    }
    handleLocateOnce();
  };

  const handleCopy = async (field: 'coords' | 'address', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setErrorMsg(
        isSw
          ? 'Imeshindwa kunakili kwenye clipboard.'
          : 'Could not copy to clipboard.'
      );
    }
  };

  // Coordinates remain strictly internal for map pin, reverse geocoding, weather, and Maps link
  const internalCoordsQuery = selectedCoords
    ? `${selectedCoords.lat.toFixed(6)}, ${selectedCoords.lng.toFixed(6)}`
    : '';
  const externalMapsUrl = selectedCoords
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(internalCoordsQuery)}`
    : null;

  const displayHeadline = addressInfo
    ? buildReadableLocationLabel({
        neighborhood: addressInfo.components.neighborhood,
        district: addressInfo.components.district,
        city: addressInfo.components.city,
        region: addressInfo.components.region,
        country: addressInfo.components.country,
        fallback:
          addressInfo.formattedAddress ||
          (isSw ? 'Eneo lililochaguliwa' : 'Selected Location'),
      })
    : isGeocoding
    ? isSw
      ? 'Inatafuta jina la eneo...'
      : 'Finding place name...'
    : isSw
    ? 'Eneo limepatikana (jina halijapatikana)'
    : 'Location detected (place name unavailable)';

  const handleUseInChat = () => {
    if (!selectedCoords) return;
    publishSessionLocation(
      selectedCoords,
      addressInfo,
      fixMeta?.source ?? 'pin',
      fixMeta?.accuracyMeters ?? null
    );
    const readablePlace =
      buildReadableLocationLabel({
        neighborhood: addressInfo?.components.neighborhood,
        district: addressInfo?.components.district,
        city: addressInfo?.components.city,
        region: addressInfo?.components.region,
        country: addressInfo?.components.country,
        fallback:
          addressInfo?.formattedAddress ||
          (isSw ? 'eneo langu nililolichagua' : 'my selected location'),
      });
    const prompt = isSw
      ? `Nimechagua eneo langu: ${readablePlace}. Tafadhali nisaidie kwa huduma za karibu, hali ya hewa, au ushauri unaohusiana na eneo hili.`
      : `I have set my active location to ${readablePlace}. Please help me with nearby services, live weather, or recommendations for this area.`;
    onSendToChat(prompt);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/12 pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5 text-sky-300" aria-hidden="true" />
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
                {isSw ? 'Utambuzi wa Eneo' : 'Location Determination'}
              </h1>
            </div>
            <p className="text-sm text-slate-300 max-w-2xl">
              {isSw
                ? 'Tambua kuratibu zako za GPS kwa ridhaa yako, tafuta anwani yoyote duniani, au bofya ramani kupata anwani kamili.'
                : 'Determine your GPS coordinates with explicit permission, search any address worldwide, or click the map to resolve an exact address.'}
            </p>
          </div>
          <div className="shrink-0">
            <LanguageSelector language={language} onChange={onLanguageChange} compact />
          </div>
        </div>

        {/* Consent & Control Bar */}
        <div className="rounded-xl bg-[#0D1A36] border border-white/12 p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleLocateOnce}
              disabled={isLocating}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              {isLocating ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Crosshair className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {isLocating
                  ? isSw
                    ? 'Inapata ishara ya GPS...'
                    : 'Getting GPS signal...'
                  : isSw
                  ? 'Tambua Eneo Langu'
                  : 'Determine My Location'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleTracking}
              className={`min-h-[44px] px-4 py-2 rounded-lg border text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                isTracking
                  ? 'bg-emerald-600/25 border-emerald-400/50 text-emerald-200 hover:bg-emerald-600/35'
                  : 'bg-[#09142B] border-white/20 text-white hover:bg-white/10'
              }`}
            >
              {isTracking ? (
                <>
                  <Square className="w-4 h-4" aria-hidden="true" />
                  <span>{isSw ? 'Simamisha Ufuatiliaji' : 'Stop Live Tracking'}</span>
                </>
              ) : (
                <>
                  <Radio className="w-4 h-4 text-sky-300" aria-hidden="true" />
                  <span>{isSw ? 'Ufuatiliaji wa Moja kwa Moja' : 'Live Tracking'}</span>
                </>
              )}
            </button>

            {selectedCoords && (
              <button
                type="button"
                onClick={handleClearLocation}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-white/15 bg-transparent text-slate-300 hover:text-white hover:bg-white/10 text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>{isSw ? 'Futa Eneo' : 'Clear Location'}</span>
              </button>
            )}
          </div>

          {/* Manual Address Lookup */}
          <form onSubmit={handleSearchAddress} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isSw
                    ? 'Tafuta mji, mtaa, au anwani (mf. Dar es Salaam, Nairobi, London)...'
                    : 'Search a city, street, or address (e.g., Dar es Salaam, Nairobi, London)...'
                }
                aria-label={isSw ? 'Tafuta anwani' : 'Search address'}
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-sky-400/60"
              />
            </div>
            <button
              type="submit"
              disabled={isGeocoding}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-[#071024] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              {isGeocoding ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Navigation className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isSw ? 'Tafuta' : 'Lookup Address'}</span>
            </button>
          </form>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-400/40 bg-red-950/50 px-3.5 py-2.5 text-sm text-red-200 flex flex-wrap items-center justify-between gap-2.5"
            >
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={canRetryReverse ? handleRetryReverse : handleLocateOnce}
                disabled={isLocating || isGeocoding}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold shrink-0 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSw ? 'Jaribu Tena' : 'Retry'}</span>
              </button>
            </div>
          )}

          {noticeMsg && !errorMsg && (
            <div className="rounded-lg border border-sky-400/30 bg-sky-950/40 px-3.5 py-2.5 text-sm text-sky-200">
              {noticeMsg}
            </div>
          )}
        </div>

        {/* Main Grid: Interactive Map + Determined Location Details */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-xl overflow-hidden border border-white/12 bg-[#0D1A36]">
            {apiKey ? (
              <div className="h-[380px] sm:h-[460px] w-full relative">
                <APIProvider apiKey={apiKey} language={language}>
                  <GoogleMap
                    defaultCenter={DEFAULT_WORLD_CENTER}
                    defaultZoom={2}
                    mapId="DEMO_MAP_ID"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    gestureHandling="greedy"
                    disableDefaultUI={false}
                    streetViewControl={false}
                    onClick={handleMapClick}
                    className="w-full h-full"
                  >
                    <MapCameraController
                      target={selectedCoords}
                      zoom={targetZoom}
                      panToken={panToken}
                    />
                    {selectedCoords && (
                      <>
                        <AdvancedMarker
                          position={selectedCoords}
                          onClick={() => setInfoWindowOpen((prev) => !prev)}
                          title={displayHeadline}
                        >
                          <Pin background="#0EA5E9" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
                        </AdvancedMarker>
                        {infoWindowOpen && (
                          <InfoWindow
                            position={selectedCoords}
                            onCloseClick={() => setInfoWindowOpen(false)}
                          >
                            <div className="text-[#071024] max-w-[230px] space-y-0.5 p-0.5">
                              <p className="text-xs font-bold leading-snug">{displayHeadline}</p>
                              {(addressInfo?.components.neighborhood ||
                                addressInfo?.components.district ||
                                addressInfo?.components.region) && (
                                <p className="text-[11px] text-slate-600">
                                  {[
                                    addressInfo.components.neighborhood,
                                    addressInfo.components.district,
                                    addressInfo.components.region,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>
                          </InfoWindow>
                        )}
                      </>
                    )}
                  </GoogleMap>
                </APIProvider>
              </div>
            ) : (
              <div className="h-[380px] sm:h-[460px] w-full flex flex-col items-center justify-center p-6 text-center space-y-3">
                <MapPin className="w-10 h-10 text-slate-500" aria-hidden="true" />
                <p className="text-sm font-semibold text-white">
                  {isSw ? 'Ramani ya Google haijasanidiwa bado' : 'Google Maps is not configured yet'}
                </p>
                <p className="text-xs text-slate-400 max-w-sm">
                  {isSw
                    ? 'Bado unaweza kutumia kitufe cha "Tambua Eneo Langu" kupata kuratibu zako za GPS za kifaa chako.'
                    : 'You can still click "Determine My Location" to read your device GPS coordinates.'}
                </p>
              </div>
            )}
            <div className="px-4 py-2.5 border-t border-white/10 bg-[#09142B] flex items-center justify-between gap-3 text-xs text-slate-300">
              <span>
                {isSw
                  ? 'Bofya sehemu yoyote kwenye ramani kuweka pini na kutafuta anwani.'
                  : 'Click anywhere on the map to drop a pin and reverse-geocode its address.'}
              </span>
              {isGeocoding && (
                <span className="inline-flex items-center gap-1.5 text-sky-300 shrink-0">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>{isSw ? 'Inatafuta...' : 'Resolving...'}</span>
                </span>
              )}
            </div>
          </div>

          {/* Details Card */}
          <div className="rounded-xl bg-[#0D1A36] border border-white/12 p-5 flex flex-col justify-between gap-5">
            {selectedCoords ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                    {isSw ? 'Taarifa za Eneo' : 'Location Details'}
                  </h2>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/30">
                    {fixMeta?.source === 'gps'
                      ? isTracking
                        ? isSw
                          ? 'GPS Moja kwa Moja'
                          : 'Live GPS'
                        : 'GPS'
                      : fixMeta?.source === 'search'
                      ? isSw
                        ? 'Utafutaji'
                        : 'Search'
                      : isSw
                      ? 'Pini ya Ramani'
                      : 'Map Pin'}
                  </span>
                </div>

                {/* Readable Location Name Card */}
                <div className="rounded-lg bg-[#071024] border border-sky-400/25 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-[11px] text-sky-300 font-medium block">
                        {isSw ? 'Eneo Linalotambulika' : 'Detected Location'}
                      </span>
                      <p className="text-lg font-bold text-white leading-snug break-words">
                        {displayHeadline}
                      </p>
                    </div>
                    {addressInfo && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy('address', displayHeadline || addressInfo.formattedAddress)
                        }
                        className="text-xs text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 shrink-0"
                      >
                        {copiedField === 'address' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                            <span>{isSw ? 'Imenakiliwa' : 'Copied'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isSw ? 'Nakili' : 'Copy'}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {isGeocoding && (
                    <div className="flex items-center gap-2 text-xs text-sky-300 pt-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      <span>
                        {isSw
                          ? 'Inatafsiri eneo kuwa jina linalosomeka...'
                          : 'Converting GPS position to a readable name...'}
                      </span>
                    </div>
                  )}

                  {!isGeocoding && !addressInfo && (
                    <div className="pt-1 space-y-2">
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {isSw
                          ? 'Hatukuweza kupata jina la eneo kwa sasa. Bonyeza "Jaribu Tena" au tafuta jina la mji wako.'
                          : 'A readable place name could not be resolved yet. Click Retry or search your city manually.'}
                      </p>
                      <button
                        type="button"
                        onClick={handleRetryReverse}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:bg-sky-500/30 text-xs font-semibold transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isSw ? 'Jaribu Tena' : 'Retry Lookup'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Sensor Readings (when GPS available, no raw lat/lng numbers) */}
                {fixMeta && (fixMeta.altitudeMeters !== null || fixMeta.headingDeg !== null) && (
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    {fixMeta.altitudeMeters !== null && (
                      <div className="rounded-lg bg-[#071024] border border-white/10 p-2.5">
                        <span className="text-slate-400 block">{isSw ? 'Mwinuko' : 'Altitude'}</span>
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {fixMeta.altitudeMeters} m
                        </span>
                      </div>
                    )}
                    {fixMeta.headingDeg !== null && (
                      <div className="rounded-lg bg-[#071024] border border-white/10 p-2.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-slate-400">
                          <Compass className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                          <span>{isSw ? 'Mwelekeo' : 'Heading'}</span>
                        </span>
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {fixMeta.headingDeg}°
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Structured Place Details */}
                {addressInfo && (
                  <div className="rounded-lg bg-[#071024] border border-white/10 p-3.5 space-y-2.5">
                    <span className="text-xs font-medium text-slate-400 block">
                      {isSw ? 'Maelezo ya Eneo' : 'Place Breakdown'}
                    </span>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                      {addressInfo.components.country && (
                        <div>
                          <dt className="text-slate-500">{isSw ? 'Nchi' : 'Country'}</dt>
                          <dd className="text-slate-100 font-medium">{addressInfo.components.country}</dd>
                        </div>
                      )}
                      {addressInfo.components.region && (
                        <div>
                          <dt className="text-slate-500">{isSw ? 'Mkoa / Jimbo' : 'Region'}</dt>
                          <dd className="text-slate-100 font-medium">{addressInfo.components.region}</dd>
                        </div>
                      )}
                      {addressInfo.components.city && (
                        <div>
                          <dt className="text-slate-500">{isSw ? 'Mji' : 'City'}</dt>
                          <dd className="text-slate-100 font-medium">{addressInfo.components.city}</dd>
                        </div>
                      )}
                      {addressInfo.components.district && (
                        <div>
                          <dt className="text-slate-500">{isSw ? 'Wilaya' : 'District'}</dt>
                          <dd className="text-slate-100 font-medium">{addressInfo.components.district}</dd>
                        </div>
                      )}
                      {addressInfo.components.neighborhood && (
                        <div>
                          <dt className="text-slate-500">{isSw ? 'Eneo la Karibu' : 'Nearby area'}</dt>
                          <dd className="text-slate-100 font-medium">{addressInfo.components.neighborhood}</dd>
                        </div>
                      )}
                      {addressInfo.components.postalCode && (
                        <div>
                          <dt className="text-slate-500">{isSw ? 'Msimbo wa Posta' : 'Postal Code'}</dt>
                          <dd className="text-slate-200 font-mono">{addressInfo.components.postalCode}</dd>
                        </div>
                      )}
                    </dl>
                    {addressInfo.source === 'nominatim' && (
                      <p className="text-[10px] text-slate-400 pt-1">
                        {isSw ? 'Anwani imepatikana kupitia ' : 'Place name resolved via '}
                        <a
                          href="https://www.openstreetmap.org/copyright"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-slate-200"
                        >
                          © OpenStreetMap contributors
                        </a>
                      </p>
                    )}
                  </div>
                )}

                {/* Action Links */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={handleUseInChat}
                    className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-white text-[#071024] hover:bg-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                    <span>{isSw ? 'Tumia kwenye AI Chat' : 'Use in AI Chat'}</span>
                  </button>

                  {externalMapsUrl && (
                    <a
                      href={externalMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[44px] px-4 py-2 rounded-lg border border-white/20 bg-[#09142B] text-white hover:bg-white/10 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4 text-sky-300" aria-hidden="true" />
                      <span>{isSw ? 'Fungua kwenye Google Maps' : 'Open in Google Maps'}</span>
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-3">
                <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                  <Crosshair className="w-6 h-6 text-sky-300" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-white">
                    {isSw ? 'Hakuna eneo lililochaguliwa' : 'No location selected yet'}
                  </h2>
                  <p className="text-xs text-slate-400 max-w-[240px] leading-relaxed">
                    {isSw
                      ? 'Bonyeza "Tambua Eneo Langu" kuomba ruhusa ya GPS, tafuta anwani, au bofya ramani.'
                      : 'Click "Determine My Location" to request GPS access, search an address, or click the map.'}
                  </p>
                </div>
              </div>
            )}

            {/* Privacy & Consent Note */}
            <div className="pt-4 border-t border-white/10 flex items-start gap-2 text-[11px] text-slate-400 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isSw ? (
                  <>
                    Eneo linatumiwa tu unapobonyeza kitufe kwa ridhaa yako na halihifadhiwi kwa muda mrefu. Ramani zinatumia{' '}
                    <a
                      href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-slate-200 hover:text-white"
                    >
                      Masharti ya Google Maps
                    </a>
                    .
                  </>
                ) : (
                  <>
                    Location is only read upon your explicit action and is not stored long-term. Map features are subject to{' '}
                    <a
                      href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-slate-200 hover:text-white"
                    >
                      Google Maps End User Terms
                    </a>
                    .
                  </>
                )}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
