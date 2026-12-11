import { useEffect, useRef, useState } from 'react';
import { MapPin, ExternalLink, Info } from 'lucide-react';
import { Input } from '../ui/FormControls.jsx';
import { Button } from '../ui/Button.jsx';

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

export function MapPicker({
  latitude = null,
  longitude = null,
  landmark = '',
  onChange,
  onConfirm = null,
  readOnly = false,
}) {
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const mapObjRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const initialCoordsRef = useRef({ latitude, longitude });
  const [mapsReady, setMapsReady] = useState(false);
  const [mapType, setMapType] = useState('roadmap');
  const [latInput, setLatInput] = useState(latitude ?? '');
  const [lngInput, setLngInput] = useState(longitude ?? '');

  useEffect(() => {
    setLatInput(latitude ?? '');
    setLngInput(longitude ?? '');
  }, [latitude, longitude]);

  useEffect(() => {
    if (!MAPS_KEY) return;
    if (window.google?.maps) {
      setMapsReady(true);
      return;
    }
    const scriptId = 'rprg-google-maps-script';
    if (!document.getElementById(scriptId)) {
      const s = document.createElement('script');
      s.id = scriptId;
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_KEY)}&libraries=places`;
      s.async = true;
      s.onload = () => setMapsReady(true);
      document.head.appendChild(s);
    }
  }, []);

  useEffect(() => {
    if (!mapsReady || !mapRef.current || !window.google?.maps) return;
    const { latitude: initLat, longitude: initLng } = initialCoordsRef.current;
    const centerLat = Number(initLat) || 17.385;
    const centerLng = Number(initLng) || 78.4867;

    const map = new window.google.maps.Map(mapRef.current, {
      center: { lat: centerLat, lng: centerLng },
      zoom: initLat && initLng ? 16 : 11,
      mapTypeId: mapType,
    });
    mapObjRef.current = map;

    if (initLat && initLng) {
      const marker = new window.google.maps.Marker({
        position: { lat: Number(initLat), lng: Number(initLng) },
        map,
        draggable: !readOnly,
      });
      markerRef.current = marker;
      if (!readOnly) {
        marker.addListener('dragend', (ev) => {
          const nextLat = Number(ev.latLng.lat().toFixed(6));
          const nextLng = Number(ev.latLng.lng().toFixed(6));
          setLatInput(nextLat);
          setLngInput(nextLng);
          onChangeRef.current?.({ latitude: nextLat, longitude: nextLng });
        });
      }
    }

    if (!readOnly) {
      map.addListener('click', (ev) => {
        const nextLat = Number(ev.latLng.lat().toFixed(6));
        const nextLng = Number(ev.latLng.lng().toFixed(6));
        if (!markerRef.current) {
          markerRef.current = new window.google.maps.Marker({
            position: { lat: nextLat, lng: nextLng },
            map,
            draggable: true,
          });
        } else {
          markerRef.current.setPosition({ lat: nextLat, lng: nextLng });
        }
        setLatInput(nextLat);
        setLngInput(nextLng);
        onChangeRef.current?.({ latitude: nextLat, longitude: nextLng });
      });
    }
  }, [mapsReady, mapType, readOnly]);

  const applyManualCoordinates = () => {
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180 || (lat === 0 && lng === 0)) {
      return;
    }
    onChange?.({ latitude: lat, longitude: lng });
    if (onConfirm) {
      onConfirm({ latitude: lat, longitude: lng });
    }
  };

  const hasCoords =
    latitude !== null &&
    latitude !== undefined &&
    longitude !== null &&
    longitude !== undefined &&
    !(Number(latitude) === 0 && Number(longitude) === 0);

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
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-secondary">
              Click or drag the single property pin to set coordinates.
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
          <div ref={mapRef} className="w-full h-72 rounded-xl border border-line overflow-hidden" />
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
            if (!Number.isNaN(lat) && !Number.isNaN(lng) && e.target.value !== '' && lngInput !== '') {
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
            if (!Number.isNaN(lat) && !Number.isNaN(lng) && latInput !== '' && e.target.value !== '') {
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
            disabled={!latInput || !lngInput}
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
