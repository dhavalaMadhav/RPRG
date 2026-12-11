import { useCallback, useEffect, useRef, useState } from 'react';
import { MapPin, ExternalLink, Info, AlertTriangle, Search } from 'lucide-react';
import { Input } from '../ui/FormControls.jsx';
import { Button } from '../ui/Button.jsx';

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const SCRIPT_ID = 'rprg-google-maps-script';

let mapsLoadPromise = null;
const authFailureListeners = new Set();

function notifyAuthFailure() {
  for (const listener of authFailureListeners) {
    listener();
  }
}

function loadGoogleMapsScript(apiKey) {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser window'));
  if (!apiKey) return Promise.reject(new Error('Google Maps API key is missing'));
  if (window.google?.maps) return Promise.resolve(window.google.maps);

  if (typeof window.gm_authFailure !== 'function' || !window.gm_authFailure.__rprgWrapped) {
    const prevHandler = typeof window.gm_authFailure === 'function' ? window.gm_authFailure : null;
    const wrapped = () => {
      notifyAuthFailure();
      if (prevHandler) prevHandler();
    };
    wrapped.__rprgWrapped = true;
    window.gm_authFailure = wrapped;
  }

  if (mapsLoadPromise) return mapsLoadPromise;

  mapsLoadPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google?.maps), { once: true });
      existing.addEventListener('error', () => {
        mapsLoadPromise = null;
        reject(new Error('Failed to load Google Maps JavaScript API script.'));
      }, { once: true });
      return;
    }

    const s = document.createElement('script');
    s.id = SCRIPT_ID;
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    s.async = true;
    s.defer = true;
    s.onload = () => {
      if (window.google?.maps) {
        resolve(window.google.maps);
      } else {
        mapsLoadPromise = null;
        reject(new Error('Google Maps script loaded without initializing google.maps.'));
      }
    };
    s.onerror = () => {
      mapsLoadPromise = null;
      reject(new Error('Network error while loading Google Maps JavaScript API.'));
    };
    document.head.appendChild(s);
  });

  return mapsLoadPromise;
}

function isValidCoordPair(lat, lng) {
  return (
    lat !== null &&
    lat !== undefined &&
    lng !== null &&
    lng !== undefined &&
    lat !== '' &&
    lng !== '' &&
    !Number.isNaN(Number(lat)) &&
    !Number.isNaN(Number(lng)) &&
    Number(lat) >= -90 &&
    Number(lat) <= 90 &&
    Number(lng) >= -180 &&
    Number(lng) <= 180 &&
    !(Number(lat) === 0 && Number(lng) === 0)
  );
}

export function MapPicker({
  latitude = null,
  longitude = null,
  landmark = '',
  onChange,
  onConfirm = null,
  readOnly = false,
}) {
  const mapRef = useRef(null);
  const searchInputRef = useRef(null);
  const markerRef = useRef(null);
  const mapObjRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const initialCoordsRef = useRef({ latitude, longitude });

  const [mapsReady, setMapsReady] = useState(false);
  const [mapsError, setMapsError] = useState('');
  const [mapType, setMapType] = useState('roadmap');
  const mapTypeRef = useRef(mapType);
  mapTypeRef.current = mapType;
  const [latInput, setLatInput] = useState(latitude ?? '');
  const [lngInput, setLngInput] = useState(longitude ?? '');

  useEffect(() => {
    setLatInput(latitude ?? '');
    setLngInput(longitude ?? '');
  }, [latitude, longitude]);

  useEffect(() => {
    if (!MAPS_KEY) return undefined;

    let cancelled = false;
    const handleAuthFailure = () => {
      if (!cancelled) {
        setMapsReady(false);
        setMapsError(
          'Google Maps rejected the configured API key. Verify that this key is a Google Maps API key with Maps JavaScript API (and Places API) enabled, billing active, and allowed HTTP referrers.'
        );
      }
    };
    authFailureListeners.add(handleAuthFailure);

    loadGoogleMapsScript(MAPS_KEY)
      .then(() => {
        if (!cancelled) {
          setMapsError('');
          setMapsReady(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setMapsReady(false);
          setMapsError(err.message || 'Unable to load Google Maps.');
        }
      });

    return () => {
      cancelled = true;
      authFailureListeners.delete(handleAuthFailure);
    };
  }, []);

  const placeOrMoveMarker = useCallback(
    (lat, lng, shouldPan = false) => {
      const map = mapObjRef.current;
      if (!map || !window.google?.maps) return;
      const pos = { lat: Number(lat), lng: Number(lng) };
      if (!markerRef.current) {
        const marker = new window.google.maps.Marker({
          position: pos,
          map,
          draggable: !readOnly,
        });
        if (!readOnly) {
          marker.addListener('dragend', (ev) => {
            const nextLat = Number(ev.latLng.lat().toFixed(6));
            const nextLng = Number(ev.latLng.lng().toFixed(6));
            setLatInput(nextLat);
            setLngInput(nextLng);
            onChangeRef.current?.({ latitude: nextLat, longitude: nextLng });
          });
        }
        markerRef.current = marker;
      } else {
        markerRef.current.setPosition(pos);
      }
      if (shouldPan) {
        map.panTo(pos);
        if ((map.getZoom() || 11) < 15) {
          map.setZoom(16);
        }
      }
    },
    [readOnly]
  );

  useEffect(() => {
    if (!mapsReady || !mapRef.current || !window.google?.maps) return undefined;

    const { latitude: initLat, longitude: initLng } = initialCoordsRef.current;
    const hasInitial = isValidCoordPair(initLat, initLng);
    const centerLat = hasInitial ? Number(initLat) : 17.385;
    const centerLng = hasInitial ? Number(initLng) : 78.4867;

    const map = new window.google.maps.Map(mapRef.current, {
      center: { lat: centerLat, lng: centerLng },
      zoom: hasInitial ? 16 : 11,
      mapTypeId: mapTypeRef.current,
    });
    mapObjRef.current = map;
    markerRef.current = null;

    if (hasInitial) {
      placeOrMoveMarker(initLat, initLng, false);
    }

    let clickListener = null;
    if (!readOnly) {
      clickListener = map.addListener('click', (ev) => {
        const nextLat = Number(ev.latLng.lat().toFixed(6));
        const nextLng = Number(ev.latLng.lng().toFixed(6));
        placeOrMoveMarker(nextLat, nextLng, false);
        setLatInput(nextLat);
        setLngInput(nextLng);
        onChangeRef.current?.({ latitude: nextLat, longitude: nextLng });
      });
    }

    let autocompleteListener = null;
    if (!readOnly && searchInputRef.current && window.google.maps.places?.Autocomplete) {
      try {
        const autocomplete = new window.google.maps.places.Autocomplete(searchInputRef.current, {
          fields: ['geometry', 'formatted_address', 'name'],
        });
        autocompleteListener = autocomplete.addListener('place_changed', () => {
          const place = autocomplete.getPlace();
          const loc = place?.geometry?.location;
          if (!loc) return;
          const nextLat = Number(loc.lat().toFixed(6));
          const nextLng = Number(loc.lng().toFixed(6));
          placeOrMoveMarker(nextLat, nextLng, true);
          setLatInput(nextLat);
          setLngInput(nextLng);
          onChangeRef.current?.({ latitude: nextLat, longitude: nextLng });
        });
      } catch {
        // Places API optional; map click and coordinate entry continue working
      }
    }

    return () => {
      if (clickListener) window.google?.maps?.event?.removeListener(clickListener);
      if (autocompleteListener) window.google?.maps?.event?.removeListener(autocompleteListener);
      markerRef.current = null;
      mapObjRef.current = null;
    };
  }, [mapsReady, readOnly, placeOrMoveMarker]);

  useEffect(() => {
    if (mapObjRef.current) {
      mapObjRef.current.setMapTypeId(mapType);
    }
  }, [mapType]);

  useEffect(() => {
    if (!mapsReady || !mapObjRef.current) return;
    if (isValidCoordPair(latitude, longitude)) {
      placeOrMoveMarker(latitude, longitude, false);
    }
  }, [latitude, longitude, mapsReady, placeOrMoveMarker]);

  const applyManualCoordinates = () => {
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (!isValidCoordPair(lat, lng)) {
      return;
    }
    if (mapObjRef.current) {
      placeOrMoveMarker(lat, lng, true);
    }
    onChange?.({ latitude: lat, longitude: lng });
    if (onConfirm) {
      onConfirm({ latitude: lat, longitude: lng });
    }
  };

  const hasCoords = isValidCoordPair(latitude, longitude);

  const googleMapsUrl = hasCoords
    ? `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
    : landmark
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(landmark)}`
      : null;

  return (
    <div className="space-y-4">
      {!MAPS_KEY ? (
        <div className="p-4 rounded-xl bg-surface-secondary border border-line flex items-start gap-3">
          <Info className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <div className="text-xs text-ink-secondary space-y-1">
            <p className="font-medium text-ink-primary">
              Embedded Interactive Map Requires Google Maps API Key Configuration
            </p>
            <p>
              Set <code className="px-1 py-0.5 bg-surface border border-line rounded">VITE_GOOGLE_MAPS_API_KEY</code>{' '}
              in <code className="px-1 py-0.5 bg-surface border border-line rounded">frontend/.env</code> to enable
              the interactive map pin picker. You can still record exact latitude/longitude coordinates and open the
              location directly in Google Maps below.
            </p>
          </div>
        </div>
      ) : mapsError ? (
        <div className="p-4 rounded-xl bg-warning-bg border border-line flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div className="text-xs text-ink-secondary space-y-1">
            <p className="font-medium text-ink-primary">Interactive Google Map Unavailable</p>
            <p>{mapsError}</p>
            <p>You can still enter latitude/longitude manually or open the location in Google Maps below.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {!readOnly && (
            <div className="relative">
              <label
                htmlFor="rprg-map-location-search"
                className="block text-[14px] font-bold text-ink-primary mb-2"
              >
                Location Search
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="rprg-map-location-search"
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search village, mandal, landmark, or address..."
                  className="w-full h-11 pl-9 pr-3 text-[15px] bg-input-bg border border-input-border rounded-[6px] text-ink-primary placeholder:text-input-placeholder focus:outline-none focus:border-accent transition-colors duration-[180ms] ease-swiss-out"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs text-ink-secondary">
              {readOnly
                ? 'Recorded property location marker.'
                : 'Search a place or click/drag the single property pin to set coordinates.'}
            </span>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant={mapType === 'roadmap' ? 'primary' : 'secondary'}
                onClick={() => setMapType('roadmap')}
              >
                Map View
              </Button>
              <Button
                size="sm"
                variant={mapType === 'satellite' ? 'primary' : 'secondary'}
                onClick={() => setMapType('satellite')}
              >
                Satellite View
              </Button>
            </div>
          </div>
          <div ref={mapRef} className="w-full h-72 rounded-xl border border-line overflow-hidden bg-surface-secondary" />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Latitude"
          disabled={readOnly}
          value={latInput}
          onChange={(e) => {
            setLatInput(e.target.value);
            const lat = Number(e.target.value);
            const lng = Number(lngInput);
            if (isValidCoordPair(lat, lng) && e.target.value !== '' && lngInput !== '') {
              if (mapObjRef.current) placeOrMoveMarker(lat, lng, true);
              onChange?.({ latitude: lat, longitude: lng });
            }
          }}
          placeholder="e.g. 17.385044"
        />
        <Input
          label="Longitude"
          disabled={readOnly}
          value={lngInput}
          onChange={(e) => {
            setLngInput(e.target.value);
            const lat = Number(latInput);
            const lng = Number(e.target.value);
            if (isValidCoordPair(lat, lng) && latInput !== '' && e.target.value !== '') {
              if (mapObjRef.current) placeOrMoveMarker(lat, lng, true);
              onChange?.({ latitude: lat, longitude: lng });
            }
          }}
          placeholder="e.g. 78.486671"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {!readOnly && onConfirm && (
          <Button
            size="sm"
            onClick={applyManualCoordinates}
            disabled={!isValidCoordPair(latInput, lngInput)}
          >
            <MapPin className="w-4 h-4" />
            Confirm Location
          </Button>
        )}
        {googleMapsUrl && (
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
          >
            Open in Google Maps
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
