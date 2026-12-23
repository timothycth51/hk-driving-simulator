/**
 * Route geometry, polyline resampling, pre-maneuver inspection point generation,
 * HK speed/red-light camera snapping, and HK RHD (keep-left) lane & white-line inference.
 */

const EARTH_RADIUS_M = 6371000;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Great-circle distance in meters between two WGS84 points.
 */
export function haversineMeters(a, b) {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Compass bearing in degrees [0, 360) from point a to point b.
 */
export function calculateBearing(a, b) {
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * RAD_TO_DEG) + 360) % 360;
}

/**
 * Smallest signed angular difference in degrees [-180, 180].
 */
export function angleDiffDeg(a, b) {
  let diff = ((b - a + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

/**
 * Resample a raw polyline into evenly spaced points (default every 15m),
 * enriching each point with cumulative distance (m) and forward bearing (deg).
 * @param {Array<{lat:number, lng:number}>} points
 * @param {number} stepMeters
 */
export function resamplePolyline(points, stepMeters = 15) {
  if (!Array.isArray(points) || points.length === 0) return [];
  if (points.length === 1) {
    return [{ lat: points[0].lat, lng: points[0].lng, distM: 0, heading: 0 }];
  }

  const result = [];
  let accumM = 0;
  let nextSampleM = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const segLen = haversineMeters(p1, p2);
    if (segLen < 0.01) continue;
    const bearing = calculateBearing(p1, p2);

    while (nextSampleM <= accumM + segLen) {
      const ratio = (nextSampleM - accumM) / segLen;
      result.push({
        lat: p1.lat + (p2.lat - p1.lat) * ratio,
        lng: p1.lng + (p2.lng - p1.lng) * ratio,
        distM: Math.round(nextSampleM),
        heading: Number(bearing.toFixed(1))
      });
      nextSampleM += stepMeters;
    }
    accumM += segLen;
  }

  const last = points[points.length - 1];
  const prevHeading = result.length > 0 ? result[result.length - 1].heading : 0;
  if (result.length === 0 || haversineMeters(result[result.length - 1], last) > 2) {
    result.push({
      lat: last.lat,
      lng: last.lng,
      distM: Math.round(accumM),
      heading: prevHeading
    });
  }

  return result;
}

/**
 * Find the resampled point closest to a given distance along the route.
 */
export function sampleAtDistance(resampled, targetDistM) {
  if (!resampled.length) return null;
  const clamped = Math.max(0, Math.min(targetDistM, resampled[resampled.length - 1].distM));
  let lo = 0;
  let hi = resampled.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (resampled[mid].distM < clamped) lo = mid + 1;
    else hi = mid;
  }
  return { index: lo, point: resampled[lo] };
}

/**
 * Project a point P onto segment AB in local flat-earth meters (accurate for <5km),
 * returning perpendicular distance in meters and interpolation fraction t in [0,1].
 */
export function pointToSegmentDistanceM(p, a, b) {
  const cosLat = Math.cos(p.lat * DEG_TO_RAD);
  const mPerDegLat = 111132.95;
  const mPerDegLng = 111412.84 * cosLat;

  const ax = (a.lng - p.lng) * mPerDegLng;
  const ay = (a.lat - p.lat) * mPerDegLat;
  const bx = (b.lng - p.lng) * mPerDegLng;
  const by = (b.lat - p.lat) * mPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  }
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return {
    distanceM: Math.hypot(projX, projY),
    t
  };
}

/**
 * Match Hong Kong Speed Enforcement Cameras (SEC) and Red Light Cameras (RLC)
 * located within thresholdMeters of the route polyline, sorted by route distance.
 */
export function matchCamerasAlongRoute(resampled, cameras, thresholdMeters = 48) {
  if (!resampled || resampled.length < 2 || !Array.isArray(cameras)) return [];

  // Quick bounding box filter first for high speed on mobile
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const pt of resampled) {
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
    if (pt.lng < minLng) minLng = pt.lng;
    if (pt.lng > maxLng) maxLng = pt.lng;
  }
  const pad = 0.002; // ~220m

  const matches = [];
  for (const cam of cameras) {
    if (
      cam.lat < minLat - pad ||
      cam.lat > maxLat + pad ||
      cam.lng < minLng - pad ||
      cam.lng > maxLng + pad
    ) {
      continue;
    }

    let bestDist = Infinity;
    let bestRouteDistM = 0;
    let bestSampleIdx = 0;
    let bestHeading = 0;

    for (let i = 0; i < resampled.length - 1; i++) {
      const a = resampled[i];
      const b = resampled[i + 1];
      const { distanceM, t } = pointToSegmentDistanceM(cam, a, b);
      if (distanceM < bestDist) {
        bestDist = distanceM;
        bestRouteDistM = Math.round(a.distM + (b.distM - a.distM) * t);
        bestSampleIdx = i;
        bestHeading = a.heading;
      }
    }

    if (bestDist <= thresholdMeters) {
      // Optional direction check if camera specifies a numeric bearing
      let directionMatch = true;
      if (Number.isFinite(cam.bearing)) {
        const diff = Math.abs(angleDiffDeg(bestHeading, cam.bearing));
        directionMatch = diff <= 75;
      }
      if (directionMatch) {
        matches.push({
          ...cam,
          routeDistM: bestRouteDistM,
          offsetM: Math.round(bestDist),
          sampleIndex: bestSampleIdx,
          approachHeading: bestHeading
        });
      }
    }
  }

  return matches.sort((a, b) => a.routeDistM - b.routeDistM);
}

/**
 * Parse OSM turn:lanes / change:lanes tags or infer HK RHD (keep-left) lane guidance
 * and single/double white line warnings for a maneuver step.
 */
export function inferLaneGuidance(step, osmMeta = null) {
  const maneuver = (step.maneuver || 'straight').toLowerCase();
  const roadName = step.roadName || '';
  const isHighway =
    /公路|繞道|走廊|幹道|隧道|大橋|Highway|Expressway|Bypass|Corridor|Tunnel|Bridge/i.test(roadName) ||
    (step.speedLimit && step.speedLimit >= 70);

  // 1. Parse OSM structured lane metadata if available
  if (osmMeta && osmMeta.turnLanes) {
    const turnTokens = osmMeta.turnLanes.split('|').map((s) => s.trim() || 'through');
    const changeTokens = osmMeta.changeLanes
      ? osmMeta.changeLanes.split('|').map((s) => s.trim())
      : [];
    const laneCount = turnTokens.length;
    const lanes = turnTokens.map((tok, idx) => {
      const dirs = tok.split(';');
      const recommended = isDirectionMatchingManeuver(dirs, maneuver);
      const changeRule = changeTokens[idx] || 'yes';
      return {
        index: idx,
        label: getHkLaneName(idx, laneCount),
        arrows: dirs,
        recommended,
        changeRule,
        isBusLane: Boolean(osmMeta.busLanes && osmMeta.busLanes.split('|')[idx] === 'designated')
      };
    });

    // Ensure at least one lane is recommended
    if (!lanes.some((l) => l.recommended)) {
      const fallbackIdx = pickDefaultHkLaneIndex(maneuver, laneCount);
      if (lanes[fallbackIdx]) lanes[fallbackIdx].recommended = true;
    }

    const dividers = buildDividersFromChangeLanes(changeTokens, laneCount, step.whiteLineType);
    return {
      source: 'OSM 即時行車線數據',
      laneCount,
      lanes,
      dividers,
      whiteLineAlert: buildWhiteLineAlert(dividers, maneuver, step.whiteLineNote),
      advice: buildAdviceText(lanes, maneuver, roadName, step.whiteLineNote)
    };
  }

  // 2. Fallback / Rule-based Hong Kong RHD (Keep-Left) Lane Layout
  const laneCount = step.lanes || (isHighway ? 3 : 2);
  const lanes = [];
  const recommendedIdx = pickDefaultHkLaneIndex(maneuver, laneCount);

  for (let i = 0; i < laneCount; i++) {
    let arrows = ['through'];
    if (laneCount === 2) {
      if (i === 0) arrows = maneuver.includes('left') ? ['left', 'through'] : ['through'];
      if (i === 1) arrows = maneuver.includes('right') ? ['right'] : ['through', 'right'];
    } else if (laneCount >= 3) {
      if (i === 0) arrows = maneuver.includes('left') ? ['left'] : ['left', 'through'];
      else if (i === laneCount - 1) arrows = maneuver.includes('right') ? ['right'] : ['through', 'right'];
      else arrows = ['through'];
    }
    lanes.push({
      index: i,
      label: getHkLaneName(i, laneCount),
      arrows,
      recommended: i === recommendedIdx,
      changeRule: 'yes',
      isBusLane: Boolean(step.busLaneLeft && i === 0)
    });
  }

  // Determine white line dividers (between lane i and i+1)
  const dividers = [];
  for (let d = 0; d < laneCount - 1; d++) {
    let type = 'dashed';
    if (step.whiteLineType === 'double_white') {
      type = 'double_white';
    } else if (step.whiteLineType === 'single_white') {
      type = 'single_white';
    } else if (
      /隧道|Tunnel|橋|Bridge|支路|出口|Exit|分叉/i.test(step.instruction || roadName)
    ) {
      type = 'double_white';
    } else if (maneuver.includes('left') || maneuver.includes('right') || maneuver.includes('ramp')) {
      type = 'single_white';
    }
    dividers.push(type);
  }

  return {
    source: step.whiteLineNote ? '香港道路實戰標註＋右軚規則' : '香港右軚行車規則推斷',
    laneCount,
    lanes,
    dividers,
    whiteLineAlert: buildWhiteLineAlert(dividers, maneuver, step.whiteLineNote),
    advice: buildAdviceText(lanes, maneuver, roadName, step.whiteLineNote)
  };
}

function getHkLaneName(idx, total) {
  if (total === 1) return '單線';
  if (total === 2) return idx === 0 ? '慢線（左）' : '快線（右）';
  if (total === 3) return idx === 0 ? '慢線（左）' : idx === 1 ? '中線' : '快線（右）';
  if (idx === 0) return '最左線（慢線）';
  if (idx === total - 1) return '最右線（快線）';
  return `中${idx}線`;
}

function pickDefaultHkLaneIndex(maneuver, laneCount) {
  if (maneuver.includes('left') || maneuver.includes('exit') || maneuver.includes('ramp-left')) {
    return 0;
  }
  if (maneuver.includes('right') || maneuver.includes('uturn')) {
    return laneCount - 1;
  }
  // HK keep-left rule: straight driving uses left or middle lane (not right overtaking lane)
  return laneCount >= 3 ? 1 : 0;
}

function isDirectionMatchingManeuver(dirs, maneuver) {
  if (maneuver.includes('left')) return dirs.some((d) => d.includes('left'));
  if (maneuver.includes('right')) return dirs.some((d) => d.includes('right'));
  if (maneuver.includes('uturn')) return dirs.some((d) => d.includes('reverse'));
  return dirs.some((d) => d === 'through' || d === 'none' || d === 'slight_left' || d === 'slight_right');
}

function buildDividersFromChangeLanes(changeTokens, laneCount, overrideType) {
  const dividers = [];
  for (let i = 0; i < laneCount - 1; i++) {
    const leftTok = changeTokens[i] || 'yes';
    const rightTok = changeTokens[i + 1] || 'yes';
    const blocksRight = leftTok === 'no' || leftTok === 'not_right';
    const blocksLeft = rightTok === 'no' || rightTok === 'not_left';
    if (overrideType === 'double_white' || (blocksRight && blocksLeft)) {
      dividers.push('double_white');
    } else if (overrideType === 'single_white' || blocksRight || blocksLeft) {
      dividers.push('single_white');
    } else {
      dividers.push('dashed');
    }
  }
  return dividers;
}

function buildWhiteLineAlert(dividers, maneuver, customNote) {
  const hasDouble = dividers.includes('double_white');
  const hasSingle = dividers.includes('single_white');

  if (hasDouble) {
    return {
      level: 'danger',
      badge: '雙白線禁切線',
      detail:
        customNote ||
        '前方接近路口／隧道／分叉位設有雙白線（不可跨越），務必提早 150 米選定正確行車線！'
    };
  }
  if (hasSingle) {
    return {
      level: 'warning',
      badge: '單白實線注意',
      detail:
        customNote ||
        '路口前轉入單白實線區，原則上不可隨意切線，請於虛線段及早靠向目標行車線。'
    };
  }
  if (maneuver.includes('roundabout')) {
    return {
      level: 'warning',
      badge: '迴旋處選線',
      detail: customNote || '進入香港迴旋處前請讓右方來車；左轉或直出選左線，右轉選右線並留意螺旋線位。'
    };
  }
  return {
    level: 'safe',
    badge: '虛線可安全切線',
    detail: customNote || '此段為行車虛線，切線前請打燈並檢查盲點。'
  };
}

function buildAdviceText(lanes, maneuver, roadName, customNote) {
  const rec = lanes.filter((l) => l.recommended).map((l) => l.label).join('／') || '慢線（左）';
  const base = customNote
    ? `建議選用「${rec}」— ${customNote}`
    : `建議提早選用「${rec}」準備前方路段${roadName ? `（${roadName}）` : ''}。`;
  return base;
}

/**
 * Generate pre-maneuver inspection points (-150m early lane selection & -40m white-line inspection)
 * for every significant turn/merge/exit step along the route.
 */
export function generateInspectionPoints(steps, resampled) {
  if (!Array.isArray(steps) || !resampled || resampled.length === 0) return [];
  const totalDist = resampled[resampled.length - 1].distM;
  const points = [];
  let runningDist = 0;

  steps.forEach((step, idx) => {
    const stepStartDist = typeof step.startDistM === 'number' ? step.startDistM : runningDist;
    const isKeyManeuver =
      idx > 0 &&
      (step.maneuver !== 'depart' &&
        (step.maneuver !== 'straight' || Boolean(step.whiteLineType) || Boolean(step.whiteLineNote)));

    if (isKeyManeuver) {
      const guidance = inferLaneGuidance(step, step.osmMeta || null);
      const earlyDist = Math.max(0, stepStartDist - 150);
      const closeDist = Math.max(0, stepStartDist - 40);
      const earlySample = sampleAtDistance(resampled, earlyDist);
      const closeSample = sampleAtDistance(resampled, closeDist);
      const exactSample = sampleAtDistance(resampled, Math.min(totalDist, stepStartDist));

      if (exactSample) {
        points.push({
          id: `insp-${idx}`,
          stepIndex: idx,
          title: step.instruction || `前方路段 ${idx + 1}`,
          roadName: step.roadName || '',
          maneuver: step.maneuver || 'straight',
          speedLimit: step.speedLimit || 50,
          stepDistM: Math.round(stepStartDist),
          guidance,
          views: {
            early150m: earlySample
              ? { ...earlySample.point, sampleIndex: earlySample.index, label: '-150m 提早選線' }
              : null,
            close40m: closeSample
              ? { ...closeSample.point, sampleIndex: closeSample.index, label: '-40m 睇白線/箭嘴' }
              : null,
            junction0m: { ...exactSample.point, sampleIndex: exactSample.index, label: '路口位置' }
          }
        });
      }
    }

    runningDist += step.distanceM || 0;
  });

  return points;
}

/**
 * Format meters to Hong Kong friendly distance label (e.g., "350m" or "12.4 km").
 */
export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Format seconds to Hong Kong friendly duration label (e.g., "24 分鐘").
 */
export function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} 分鐘`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} 小時 ${m} 分鐘` : `${h} 小時`;
}
