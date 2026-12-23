/**
 * Hong Kong Official Open Data Service (Live-First, Zero Stale Cache).
 * Fetches:
 *   1. TD Speed Enforcement Cameras CSV (locations_of_sec.csv)
 *   2. TD Red Light Cameras CSV (junctions_with_rlc.csv)
 *   3. DATA.GOV.HK One-Stop Car Park Info & Real-Time Vacancy API (carpark-info-vacancy)
 *   4. OSM Overpass API for lanes / turn:lanes / change:lanes / maxspeed
 */

import { normalizeHkCoordinate } from '../core/hkCoords.js';
import { haversineMeters } from '../core/routeGeometry.js';
import { HK_FALLBACK_CAMERAS, HK_FALLBACK_CARPARKS } from '../data/hkFallbackData.js';
import { liveHttpRequest, formatTimeStamp } from './transportBridge.js';

export const TD_SEC_CSV_URL =
  'https://www.td.gov.hk/datagovhk_td/locations-of-sec/resources/locations_of_sec.csv';
export const TD_RLC_CSV_URL =
  'https://www.td.gov.hk/datagovhk_td/junctions-with-rlc/resources/junctions_with_rlc.csv';
export const DATAGOV_CARPARK_BASE = 'https://api.data.gov.hk/v1/carpark-info-vacancy';

/**
 * RFC-4180 compliant CSV parser handling quoted commas, newlines, and UTF-8 BOM.
 */
export function parseCsvRows(csvText) {
  if (!csvText || typeof csvText !== 'string') return [];
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && cleaned[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

/**
 * Parse Hong Kong Transport Department Speed / Red Light Camera CSV dynamically,
 * handling both WGS84 (Latitude/Longitude) and HK1980 Grid (Easting/Northing).
 */
export function parseCameraCsv(csvText, cameraType = 'speed') {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().replace(/\s+/g, ''));
  const findCol = (patterns) =>
    headers.findIndex((h) => patterns.some((p) => h.includes(p)));

  const latIdx = findCol(['latitude', 'wgs84_lat', 'lat']);
  const lngIdx = findCol(['longitude', 'wgs84_lng', 'long', 'lng']);
  const eastIdx = findCol(['easting', 'hk80_e', 'x_coord', 'grid_e']);
  const northIdx = findCol(['northing', 'hk80_n', 'y_coord', 'grid_n']);
  const roadTcIdx = findCol(['road_tc', 'street_tc', 'location_tc', 'junction_tc', '道路', '地點', '路口']);
  const roadEnIdx = findCol(['road_en', 'street_en', 'location_en', 'junction_en', 'road', 'location', 'junction']);
  const dirIdx = findCol(['bound_tc', 'direction_tc', 'bound', 'direction', '行車方向']);
  const speedIdx = findCol(['speed', 'limit', '車速']);

  const cameras = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    let coord = null;
    if (latIdx >= 0 && lngIdx >= 0) {
      coord = normalizeHkCoordinate(r[latIdx], r[lngIdx], false);
    }
    if (!coord && eastIdx >= 0 && northIdx >= 0) {
      coord = normalizeHkCoordinate(r[eastIdx], r[northIdx], true);
    }
    if (!coord) continue;

    const roadName =
      (roadTcIdx >= 0 && r[roadTcIdx]) ||
      (roadEnIdx >= 0 && r[roadEnIdx]) ||
      (cameraType === 'speed' ? '香港偵速攝影機位' : '香港衝紅燈攝影機路口');
    const dir = dirIdx >= 0 && r[dirIdx] ? `（${r[dirIdx]}）` : '';
    const parsedSpeed = speedIdx >= 0 ? parseInt(r[speedIdx], 10) : NaN;

    cameras.push({
      id: `${cameraType === 'speed' ? 'TD-SEC' : 'TD-RLC'}-${i}`,
      type: cameraType,
      roadName: `${roadName}${dir}`,
      location: (roadEnIdx >= 0 && r[roadEnIdx] !== roadName ? r[roadEnIdx] : '') || '香港運輸署官方點位',
      speedLimit: Number.isFinite(parsedSpeed) && parsedSpeed >= 30 && parsedSpeed <= 120 ? parsedSpeed : cameraType === 'speed' ? 70 : 50,
      lat: coord.lat,
      lng: coord.lng
    });
  }
  return cameras;
}

/**
 * Fetch latest Hong Kong Transport Department Speed & Red Light Cameras.
 * Always tries live official CSV first (no cache). Falls back transparently if unreachable.
 */
export async function fetchLatestCameras() {
  const fetchedAt = formatTimeStamp();

  // 1. Try direct live www.td.gov.hk CSV (works in Android APK & local Node proxy)
  try {
    const [secRes, rlcRes] = await Promise.all([
      liveHttpRequest(TD_SEC_CSV_URL, { useProxy: true, timeoutMs: 6000 }),
      liveHttpRequest(TD_RLC_CSV_URL, { useProxy: true, timeoutMs: 6000 })
    ]);

    const secList = secRes.ok ? parseCameraCsv(secRes.text, 'speed') : [];
    const rlcList = rlcRes.ok ? parseCameraCsv(rlcRes.text, 'redlight') : [];

    if (secList.length + rlcList.length >= 20) {
      return {
        cameras: [...secList, ...rlcList],
        source: 'live',
        fetchedAt,
        counts: { speed: secList.length, redlight: rlcList.length },
        label: `運輸署即時官方 (${secList.length} 偵速 / ${rlcList.length} 紅燈)`
      };
    }
  } catch {
    // Try GitHub Pages daily-synced official TD mirror next
  }

  // 2. Try same-origin GitHub Actions synced official TD CSVs (CORS-free on GitHub Pages)
  if (typeof window !== 'undefined' && /^https?:$/.test(window.location?.protocol || '')) {
    try {
      const [secRes, rlcRes, metaRes] = await Promise.all([
        liveHttpRequest('./data/locations_of_sec.csv', { useProxy: false, timeoutMs: 5000 }),
        liveHttpRequest('./data/junctions_with_rlc.csv', { useProxy: false, timeoutMs: 5000 }),
        liveHttpRequest('./data/sync_meta.json', { useProxy: false, timeoutMs: 3000 }).catch(() => ({ ok: false }))
      ]);

      const secList = secRes.ok ? parseCameraCsv(secRes.text, 'speed') : [];
      const rlcList = rlcRes.ok ? parseCameraCsv(rlcRes.text, 'redlight') : [];

      if (secList.length + rlcList.length >= 20) {
        let syncDate = '';
        if (metaRes.ok) {
          try {
            syncDate = JSON.parse(metaRes.text).syncedDateHKT || '';
          } catch {}
        }
        return {
          cameras: [...secList, ...rlcList],
          source: 'live',
          fetchedAt,
          counts: { speed: secList.length, redlight: rlcList.length },
          label: `運輸署官方數據${syncDate ? ` ${syncDate}` : ''} (${secList.length} 偵速 / ${rlcList.length} 紅燈)`
        };
      }
    } catch {
      // Fall through to built-in offline fallback
    }
  }

  const speedCount = HK_FALLBACK_CAMERAS.filter((c) => c.type === 'speed').length;
  const rlcCount = HK_FALLBACK_CAMERAS.filter((c) => c.type === 'redlight').length;
  return {
    cameras: HK_FALLBACK_CAMERAS,
    source: 'fallback',
    fetchedAt,
    counts: { speed: speedCount, redlight: rlcCount },
    label: `離線參考點位 (${speedCount} 偵速 / ${rlcCount} 紅燈)`
  };
}

/**
 * Parse DATA.GOV.HK One-Stop Car Park Info & Vacancy JSON payloads into unified HK carpark objects.
 */
export function mergeGovCarParkData(infoJson, vacancyJson, destLat, destLng, radiusM = 600) {
  const infoList = Array.isArray(infoJson?.results) ? infoJson.results : [];
  const vacList = Array.isArray(vacancyJson?.results) ? vacancyJson.results : [];

  const vacMap = new Map();
  for (const item of vacList) {
    if (item && item.park_Id) {
      vacMap.set(item.park_Id, item);
    }
  }

  const parsed = [];
  for (const cp of infoList) {
    const lat = Number(cp.latitude);
    const lng = Number(cp.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const distM = Math.round(haversineMeters({ lat: destLat, lng: destLng }, { lat, lng }));
    if (distM > radiusM) continue;

    // Extract vacancy for privateCar
    const vacRec = vacMap.get(cp.park_Id);
    const pcVacList = Array.isArray(vacRec?.privateCar) ? vacRec.privateCar : [];
    const pcVac = pcVacList[0] || null;
    let vacancy = null;
    let vacancyStatus = 'unknown';
    let lastUpdate = pcVac?.lastupdate || null;

    if (pcVac) {
      if (pcVac.vacancy_type === 'A' && typeof pcVac.vacancy === 'number' && pcVac.vacancy >= 0) {
        vacancy = pcVac.vacancy;
        vacancyStatus = vacancy === 0 ? 'full' : vacancy <= 15 ? 'limited' : 'available';
      } else if (pcVac.vacancy_type === 'B') {
        vacancyStatus = pcVac.vacancy === 1 ? 'available' : pcVac.vacancy === 0 ? 'full' : 'unknown';
      } else if (pcVac.vacancy_type === 'C' || pcVac.vacancy === -1) {
        vacancyStatus = 'closed';
      }
    }

    // Extract hourly charges & day/night parks
    const pcInfo = cp.privateCar || {};
    const hourlyCharges = Array.isArray(pcInfo.hourlyCharges) ? pcInfo.hourlyCharges : [];
    let minHourlyRate = null;
    const hourlyParts = [];
    for (const ch of hourlyCharges.slice(0, 3)) {
      const price = Number(ch.price);
      if (Number.isFinite(price) && price > 0) {
        if (minHourlyRate === null || price < minHourlyRate) minHourlyRate = price;
        const period = ch.periodStart && ch.periodEnd ? ` (${ch.periodStart}–${ch.periodEnd})` : '';
        const remark = ch.remark ? ` ${ch.remark}` : '';
        hourlyParts.push(`$${price}/小時${period}${remark}`.trim());
      }
    }

    const dayNightList = Array.isArray(pcInfo.dayNightParks) ? pcInfo.dayNightParks : [];
    const dayNightSummary =
      dayNightList
        .slice(0, 2)
        .map((d) => `${d.type === 'night-park' ? '夜泊' : '日泊'} $${d.price}${d.validUntil ? ` (${d.validUntil})` : ''}`)
        .join('｜') ||
      (Array.isArray(pcInfo.privileges) && pcInfo.privileges[0]?.description) ||
      '請留意場內最新泊車優惠';

    // Height limits
    const heightLimits = Array.isArray(cp.heightLimits) ? cp.heightLimits : [];
    const heightLimitM =
      heightLimits.length > 0 && Number.isFinite(Number(heightLimits[0].height))
        ? Number(heightLimits[0].height)
        : null;

    // Grace period
    const graceList = Array.isArray(cp.gracePeriods) ? cp.gracePeriods : [];
    const graceMinutes =
      graceList.length > 0 && Number.isFinite(Number(graceList[0].minutes))
        ? Number(graceList[0].minutes)
        : null;

    parsed.push({
      parkId: cp.park_Id,
      name: cp.name || '時租停車場',
      nameEn: cp.nameEn || cp.name || '',
      district: cp.district || '',
      address: cp.displayAddress || '',
      lat,
      lng,
      distanceM: distM,
      walkMins: Math.max(1, Math.round(distM / 75)),
      hourlyRateNum: minHourlyRate,
      hourlySummary: hourlyParts.length > 0 ? hourlyParts.join('｜') : '時租收費以現場為準',
      dayNightSummary,
      heightLimitM,
      graceMinutes,
      vacancy,
      vacancyStatus,
      lastUpdate,
      openingStatus: cp.opening_status || 'OPEN',
      entranceTip: heightLimitM && heightLimitM <= 1.9
        ? `留意車輛限高 ${heightLimitM.toFixed(2)} 米（SUV／七人車請格外小心）。`
        : '建議出發前點按下方「睇入口街景」及 YouTube 實拍預先熟習入閘彎位。',
      youtubeQuery: `${cp.name} 停車場 進出 實測`,
      isLiveOfficial: true
    });
  }

  return parsed.sort((a, b) => a.distanceM - b.distanceM);
}

/**
 * Fetch latest hourly car parks around destination from DATA.GOV.HK One-Stop API.
 * Strictly no-cache so parking vacancy counts are always real-time.
 */
export async function fetchLatestCarparks(destLat, destLng, radiusM = 600) {
  const fetchedAt = formatTimeStamp();

  // Compute bounding box extent (~radiusM + 200m margin)
  const padLat = (radiusM + 250) / 111132;
  const padLng = (radiusM + 250) / (111412 * Math.cos((destLat * Math.PI) / 180));
  const extent = [
    (destLng - padLng).toFixed(5),
    (destLat - padLat).toFixed(5),
    (destLng + padLng).toFixed(5),
    (destLat + padLat).toFixed(5)
  ].join(',');

  const infoUrl = `${DATAGOV_CARPARK_BASE}?data=info&lang=zh_TW&vehicleTypes=privateCar&extent=${extent}`;
  const vacUrl = `${DATAGOV_CARPARK_BASE}?data=vacancy&vehicleTypes=privateCar`;

  try {
    const [infoRes, vacRes] = await Promise.all([
      liveHttpRequest(infoUrl, { useProxy: false, timeoutMs: 6500 }),
      liveHttpRequest(vacUrl, { useProxy: false, timeoutMs: 6500 })
    ]);

    if (infoRes.ok) {
      const infoJson = JSON.parse(infoRes.text);
      const vacJson = vacRes.ok ? JSON.parse(vacRes.text) : { results: [] };
      const merged = mergeGovCarParkData(infoJson, vacJson, destLat, destLng, radiusM);
      if (merged.length > 0) {
        return {
          carparks: merged,
          source: 'live',
          fetchedAt,
          label: `政府實時空位 API (${merged.length} 個場)`
        };
      }
    }
  } catch {
    // Fall through to transparent offline fallback
  }

  // Fallback: filter curated HK carparks within radius (or nearest 4 if destination is remote)
  const scored = HK_FALLBACK_CARPARKS.map((cp) => {
    const distanceM = Math.round(haversineMeters({ lat: destLat, lng: destLng }, { lat: cp.lat, lng: cp.lng }));
    return {
      ...cp,
      distanceM,
      walkMins: Math.max(1, Math.round(distanceM / 75)),
      lastUpdate: '離線參考數據',
      isLiveOfficial: false
    };
  }).sort((a, b) => a.distanceM - b.distanceM);

  const withinRadius = scored.filter((cp) => cp.distanceM <= Math.max(radiusM, 1200));
  const selected = withinRadius.length > 0 ? withinRadius : scored.slice(0, 4);

  return {
    carparks: selected,
    source: 'fallback',
    fetchedAt,
    label: `離線參考停車場 (${selected.length} 個場)`
  };
}

/**
 * Query OpenStreetMap Overpass API for live lane markings (turn:lanes, change:lanes, lanes, maxspeed)
 * near key inspection points along the route.
 */
export async function fetchOsmLaneData(inspectionPoints) {
  const fetchedAt = formatTimeStamp();
  if (!Array.isArray(inspectionPoints) || inspectionPoints.length === 0) {
    return { laneMap: new Map(), source: 'skipped', fetchedAt };
  }

  const subset = inspectionPoints.slice(0, 6);
  const unionClauses = subset
    .map((pt) => {
      const p = pt.views.close40m || pt.views.junction0m;
      return `way(around:45,${p.lat.toFixed(5)},${p.lng.toFixed(5)})["highway"]["lanes"];`;
    })
    .join('\n');

  const query = `[out:json][timeout:6];(${unionClauses});out body;`;
  try {
    const res = await liveHttpRequest('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      timeoutMs: 6500,
      cacheBust: false
    });
    if (res.ok) {
      const json = JSON.parse(res.text);
      const elements = Array.isArray(json.elements) ? json.elements : [];
      const laneMap = new Map();
      elements.forEach((el) => {
        if (el.tags) {
          const name = el.tags['name:zh'] || el.tags.name || el.tags.ref;
          if (name) {
            laneMap.set(name, {
              lanes: parseInt(el.tags.lanes, 10) || undefined,
              turnLanes: el.tags['turn:lanes'] || el.tags['turn:lanes:forward'] || null,
              changeLanes: el.tags['change:lanes'] || el.tags['change:lanes:forward'] || null,
              busLanes: el.tags['bus:lanes'] || el.tags['bus:lanes:forward'] || null,
              maxspeed: parseInt(el.tags.maxspeed, 10) || undefined
            });
          }
        }
      });
      return { laneMap, source: 'live', fetchedAt };
    }
  } catch {
    // Graceful fallback to rule-based HK guidance
  }

  return { laneMap: new Map(), source: 'fallback', fetchedAt };
}
