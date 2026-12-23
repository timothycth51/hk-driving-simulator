/**
 * Dual-Engine Routing & Geocoding Service:
 *   - Engine A (Google Maps Platform): Places Autocomplete HK + DirectionsService with live traffic & alternatives
 *   - Engine B (Zero-Key Free Mode): HK Landmarks + Live Nominatim HK + Live OSRM multi-route
 *   - Resilient Offline Fallback: Curated HK real corridors so simulation always works even offline
 */

import { hk1980ToWgs84, isWithinHongKong } from '../core/hkCoords.js';
import { HK_LANDMARKS, buildOfflineDemoRoutes } from '../data/hkFallbackData.js';
import { liveHttpRequest, formatTimeStamp } from './transportBridge.js';

let loadedGoogleKey = null;
let googleSdkPromise = null;

/**
 * Parse a pasted Google Maps link (e.g. @22.312,114.225 / q=22.312,114.225 / !3d22.312!4d114.225)
 * or raw latitude,longitude coordinates (e.g. "22.3372, 114.1743").
 */
export function parseGoogleMapsUrlOrCoords(text) {
  const s = (text || '').trim();
  if (!s) return null;

  // Match !3dLAT!4dLNG (exact Google Maps pin coordinates)
  let m = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (!m) {
    // Match @LAT,LNG or q=LAT,LNG or plain "LAT, LNG"
    m = s.match(/(?:@|[?&]q=|^\s*)(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{2,3}\.\d{3,})/);
  }
  if (!m) return null;

  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!isWithinHongKong(lat, lng)) return null;

  return {
    id: `coord-${lat.toFixed(5)}-${lng.toFixed(5)}`,
    name: `Google Maps 定位 (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    address: `WGS84 ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
    district: '香港',
    lat,
    lng,
    source: 'coords'
  };
}

/**
 * Dynamically load Google Maps JavaScript SDK (with places & geometry libraries).
 */
export function ensureGoogleMapsSdk(apiKey) {
  if (!apiKey || !apiKey.trim()) return Promise.resolve(false);
  const key = apiKey.trim();

  if (typeof window !== 'undefined' && window.google?.maps && loadedGoogleKey === key) {
    return Promise.resolve(true);
  }
  if (googleSdkPromise && loadedGoogleKey === key) return googleSdkPromise;

  loadedGoogleKey = key;
  googleSdkPromise = new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(false);
      return;
    }

    const oldScript = document.getElementById('hk-gmaps-sdk');
    if (oldScript) oldScript.remove();

    window.gm_authFailure = () => {
      loadedGoogleKey = null;
      resolve(false);
    };

    const script = document.createElement('script');
    script.id = 'hk-gmaps-sdk';
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places,geometry&language=zh-HK&region=HK`;
    script.onload = () => resolve(Boolean(window.google?.maps));
    script.onerror = () => {
      loadedGoogleKey = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return googleSdkPromise;
}

/**
 * Query Hong Kong Lands Department Official Location Search API (free, covers nearly every HK building/street).
 */
async function searchHkGeodata(q) {
  try {
    const url = `https://geodata.gov.hk/gs/api/v1.0.0/locationSearch?q=${encodeURIComponent(q)}`;
    const res = await liveHttpRequest(url, { useProxy: true, timeoutMs: 4500 });
    if (!res.ok) return [];
    const list = JSON.parse(res.text);
    if (!Array.isArray(list)) return [];
    return list
      .slice(0, 5)
      .map((item, idx) => {
        const wgs = hk1980ToWgs84(item.x, item.y);
        if (!isWithinHongKong(wgs.lat, wgs.lng)) return null;
        const name = item.nameZH || item.nameEN || q;
        const addr = item.addressZH || item.addressEN || item.districtZH || '香港';
        return {
          id: `hkgeo-${idx}-${item.x}-${item.y}`,
          name,
          address: addr,
          district: item.districtZH || '香港',
          lat: wgs.lat,
          lng: wgs.lng,
          source: 'hk_geodata'
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Search Hong Kong addresses / landmarks using:
 *   1. Direct Google Maps URL / coordinates
 *   2. Google Maps Places Autocomplete (when Google Maps API Key is active)
 *   3. Hong Kong LandsD Official Geodata API + Live Nominatim HK
 *   4. Built-in 18-district Hong Kong landmarks
 */
export async function searchHkAddress(query) {
  const q = (query || '').trim();
  if (!q) return HK_LANDMARKS.slice(0, 10);

  const directCoord = parseGoogleMapsUrlOrCoords(q);
  if (directCoord) return [directCoord];

  const lower = q.toLowerCase();
  const localHits = HK_LANDMARKS.filter(
    (lm) =>
      lm.name.toLowerCase().includes(lower) ||
      lm.nameEn.toLowerCase().includes(lower) ||
      lm.district.toLowerCase().includes(lower) ||
      lm.address.toLowerCase().includes(lower)
  );

  // 1. Live Google Places AutocompleteService (when Google Maps SDK is loaded)
  if (typeof window !== 'undefined' && window.google?.maps?.places) {
    try {
      const preds = await new Promise((resolve) => {
        const svc = new window.google.maps.places.AutocompleteService();
        svc.getPlacePredictions(
          { input: q, componentRestrictions: { country: 'hk' }, language: 'zh-HK' },
          (results, status) => {
            if (status === 'OK' && Array.isArray(results)) resolve(results.slice(0, 6));
            else resolve([]);
          }
        );
      });
      if (preds.length > 0) {
        return preds.map((p) => ({
          id: `gp-${p.place_id}`,
          placeId: p.place_id,
          name: p.structured_formatting?.main_text || p.description,
          address: p.structured_formatting?.secondary_text || p.description,
          district: '香港',
          needsGeocode: true,
          source: 'google'
        }));
      }
    } catch {
      // fall through
    }
  }

  // 2. Parallel HK LandsD Geodata (official HK buildings) + Live Nominatim HK
  const [geoHits, nomHits] = await Promise.all([
    searchHkGeodata(q),
    (async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=hk&accept-language=zh-HK&limit=5&q=${encodeURIComponent(q)}`;
        const res = await liveHttpRequest(url, { timeoutMs: 4500, cacheBust: false });
        if (!res.ok) return [];
        const list = JSON.parse(res.text);
        if (!Array.isArray(list)) return [];
        return list.map((item, idx) => ({
          id: `osm-${idx}-${item.place_id}`,
          name: item.display_name.split(',')[0],
          address: item.display_name,
          district: '香港',
          lat: Number(item.lat),
          lng: Number(item.lon),
          source: 'nominatim'
        }));
      } catch {
        return [];
      }
    })()
  ]);

  const merged = [...geoHits, ...nomHits, ...localHits];
  if (merged.length > 0) return merged.slice(0, 8);
  return [];
}

/**
 * Resolve any free-text Hong Kong address, Google Maps URL, coordinates, or Google Place ID
 * to { name, address, lat, lng }. Returns null if genuinely unresolvable (NEVER silently resets!).
 */
export async function resolvePlace(placeOrText) {
  if (!placeOrText) return null;
  if (typeof placeOrText === 'object' && Number.isFinite(placeOrText.lat) && Number.isFinite(placeOrText.lng)) {
    return placeOrText;
  }

  // 1. Direct Google Maps URL or lat,lng paste
  const queryText = typeof placeOrText === 'string' ? placeOrText.trim() : (placeOrText.name || '').trim();
  const parsedCoord = parseGoogleMapsUrlOrCoords(queryText);
  if (parsedCoord) return parsedCoord;

  // 2. Google Maps Geocoder (by placeId OR free-text HK address!)
  if (typeof window !== 'undefined' && window.google?.maps) {
    try {
      const req =
        typeof placeOrText === 'object' && placeOrText.placeId
          ? { placeId: placeOrText.placeId }
          : { address: queryText, region: 'HK', componentRestrictions: { country: 'HK' } };
      const loc = await new Promise((resolve) => {
        const geocoder = new window.google.maps.Geocoder();
        geocoder.geocode(req, (results, status) => {
          if (status === 'OK' && results[0]) {
            const g = results[0].geometry.location;
            resolve({
              id: `gm-${results[0].place_id}`,
              placeId: results[0].place_id,
              name: typeof placeOrText === 'object' && placeOrText.name ? placeOrText.name : queryText,
              address: results[0].formatted_address,
              district: '香港',
              lat: g.lat(),
              lng: g.lng(),
              source: 'google'
            });
          } else {
            resolve(null);
          }
        });
      });
      if (loc) return loc;
    } catch {
      // continue to free HK geocoders
    }
  }

  // 3. Free live HK geocoders (LandsD Geodata + Nominatim HK + built-in 18-district landmarks)
  const hits = await searchHkAddress(queryText);
  const resolved = hits.find((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng));
  return resolved || null;
}

/**
 * Compute multiple alternative driving routes between origin, waypoints[], and destination.
 * Strictly Live-First: uses Google Maps Live Traffic (if key active) -> Live OSRM -> HK Offline Demo fallback.
 */
export async function computeDrivingRoutes(origin, waypoints, destination, opts = {}) {
  const fetchedAt = formatTimeStamp();
  const { googleMapsKey = '' } = opts;

  // 1. Try Google Maps DirectionsService (Live HK Traffic + Multi-route + Waypoints)
  if (googleMapsKey && (await ensureGoogleMapsSdk(googleMapsKey))) {
    try {
      const gmRoutes = await computeViaGoogleDirections(origin, waypoints, destination);
      if (gmRoutes.length > 0) {
        return {
          routes: gmRoutes,
          engine: 'google',
          source: 'live',
          fetchedAt,
          label: `Google 即時路況 (${gmRoutes.length} 條路線)`
        };
      }
    } catch (err) {
      console.warn('Google Directions fallback to OSRM:', err);
    }
  }

  // 2. Try Live OSRM Multi-route API (Free, zero-key, supports waypoints & alternatives)
  try {
    const osrmRoutes = await computeViaOsrm(origin, waypoints, destination);
    if (osrmRoutes.length > 0) {
      return {
        routes: osrmRoutes,
        engine: 'osrm',
        source: 'live',
        fetchedAt,
        label: `OSRM 線上即時路線 (${osrmRoutes.length} 條路線)`
      };
    }
  } catch {
    // Fall through to transparent offline HK demo routes
  }

  // 3. Resilient HK Offline Demo Routes
  const fallbackRoutes = buildOfflineDemoRoutes(origin, waypoints, destination);
  return {
    routes: fallbackRoutes,
    engine: 'offline',
    source: 'fallback',
    fetchedAt,
    label: `離線示範路線 (${fallbackRoutes.length} 條路線)`
  };
}

function computeViaGoogleDirections(origin, waypoints, destination) {
  return new Promise((resolve, reject) => {
    const ds = new window.google.maps.DirectionsService();
    ds.route(
      {
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: destination.lat, lng: destination.lng },
        waypoints: waypoints.map((w) => ({ location: { lat: w.lat, lng: w.lng }, stopover: true })),
        travelMode: window.google.maps.TravelMode.DRIVING,
        provideRouteAlternatives: true,
        drivingOptions: {
          departureTime: new Date(),
          trafficModel: 'bestguess'
        },
        region: 'HK'
      },
      (result, status) => {
        if (status !== 'OK' || !result?.routes?.length) {
          reject(new Error(`Google Directions status: ${status}`));
          return;
        }
        const labels = ['A', 'B', 'C', 'D'];
        const normalized = result.routes.slice(0, 3).map((r, rIdx) => {
          const path = (r.overview_path || []).map((pt) => ({ lat: pt.lat(), lng: pt.lng() }));
          let distanceM = 0;
          let durationS = 0;
          let runningDist = 0;
          const steps = [];

          (r.legs || []).forEach((leg) => {
            distanceM += leg.distance?.value || 0;
            durationS += leg.duration_in_traffic?.value || leg.duration?.value || 0;
            (leg.steps || []).forEach((s) => {
              const cleanHtml = (s.instructions || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
              steps.push({
                instruction: cleanHtml || '沿主路前行',
                roadName: extractRoadName(cleanHtml),
                maneuver: s.maneuver || 'straight',
                distanceM: s.distance?.value || 0,
                startDistM: runningDist,
                speedLimit: /公路|繞道|走廊|Expressway|Highway/i.test(cleanHtml) ? 70 : 50
              });
              runningDist += s.distance?.value || 0;
            });
          });

          const hasToll = (r.warnings || []).some((w) => /收費|toll/i.test(w)) || /隧道|Tunnel/i.test(r.summary || '');
          return {
            id: `gm-route-${rIdx}`,
            name: `路線 ${labels[rIdx] || rIdx + 1}：${r.summary || '建議路線'}`,
            summary: r.summary || 'Google 即時交通建議路線',
            tollInfo: hasToll ? '含收費隧道／路段' : '無收費隧道',
            distanceM,
            durationS,
            path,
            steps
          };
        });
        resolve(normalized);
      }
    );
  });
}

async function computeViaOsrm(origin, waypoints, destination) {
  const stops = [origin, ...waypoints, destination];
  const coordsStr = stops.map((s) => `${s.lng.toFixed(6)},${s.lat.toFixed(6)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordsStr}?alternatives=true&steps=true&geometries=geojson&overview=full`;

  const res = await liveHttpRequest(url, { timeoutMs: 6500 });
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  const data = JSON.parse(res.text);
  if (data.code !== 'Ok' || !Array.isArray(data.routes)) {
    throw new Error('OSRM returned no routes');
  }

  const labels = ['A', 'B', 'C'];
  return data.routes.slice(0, 3).map((r, idx) => {
    const path = (r.geometry?.coordinates || []).map(([lng, lat]) => ({ lat, lng }));
    const steps = [];
    let runningDist = 0;

    (r.legs || []).forEach((leg) => {
      (leg.steps || []).forEach((st) => {
        const roadName = st.name || st.ref || '未命名路段';
        const maneuver = mapOsrmManeuver(st.maneuver);
        const instruction = formatOsrmInstructionZh(st.maneuver, roadName);
        steps.push({
          instruction,
          roadName,
          maneuver,
          distanceM: Math.round(st.distance || 0),
          startDistM: Math.round(runningDist),
          speedLimit: /公路|繞道|走廊|Expressway|Highway/i.test(roadName) ? 70 : 50
        });
        runningDist += st.distance || 0;
      });
    });

    const mainRoads = [...new Set(steps.map((s) => s.roadName).filter((n) => n && n !== '未命名路段'))].slice(0, 2);
    const summaryText = mainRoads.join(' → ') || 'OSRM 建議路線';
    const hasTunnel = steps.some((s) => /隧道|Tunnel/i.test(s.roadName));

    return {
      id: `osrm-route-${idx}`,
      name: `路線 ${labels[idx] || idx + 1}：${summaryText}`,
      summary: idx === 0 ? `最快捷路線・${summaryText}` : `替代路線・${summaryText}`,
      tollInfo: hasTunnel ? '可能途經收費隧道' : '一般道路',
      distanceM: Math.round(r.distance || 0),
      durationS: Math.round(r.duration || 0),
      path,
      steps
    };
  });
}

function mapOsrmManeuver(m) {
  if (!m) return 'straight';
  const type = m.type || '';
  const mod = m.modifier || '';
  if (type === 'depart') return 'depart';
  if (type === 'arrive') return 'arrive';
  if (type === 'roundabout' || type === 'rotary') return 'roundabout';
  if (type === 'on ramp' || type === 'off ramp' || type === 'fork') {
    return mod.includes('left') ? 'ramp-left' : 'ramp-right';
  }
  if (mod.includes('uturn')) return 'uturn';
  if (mod.includes('slight left')) return 'slight-left';
  if (mod.includes('slight right')) return 'slight-right';
  if (mod.includes('left')) return 'turn-left';
  if (mod.includes('right')) return 'turn-right';
  return 'straight';
}

function formatOsrmInstructionZh(m, roadName) {
  const modMap = {
    'sharp left': '急左轉',
    left: '左轉',
    'slight left': '靠左微轉',
    'sharp right': '急右轉',
    right: '右轉',
    'slight right': '靠右微轉',
    uturn: '掉頭',
    straight: '直行'
  };
  const act = modMap[m?.modifier] || '沿路行駛';
  if (m?.type === 'depart') return `由起點出發，駛入 ${roadName}`;
  if (m?.type === 'arrive') return `抵達目的地附近（${roadName}）`;
  if (m?.type === 'roundabout' || m?.type === 'rotary') return `進入迴旋處並駛出 ${roadName}`;
  if (m?.type === 'off ramp') return `靠邊駛出支路往 ${roadName}`;
  if (m?.type === 'fork') return `前方分叉口${act}進入 ${roadName}`;
  return `${act}進入 ${roadName}`;
}

function extractRoadName(text) {
  const m = text.match(/(?:進入|沿|往|轉入|on|onto)\s*([^\s,，。]+)/i);
  return m ? m[1] : text.slice(0, 18);
}
