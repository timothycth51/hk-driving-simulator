/**
 * Hong Kong 1980 Grid (EPSG:2326) <-> WGS84 (EPSG:4326) coordinate converter.
 * Based on Hong Kong Lands Department Geodetic Survey Section official formulas
 * (International 1924 / Hayford ellipsoid + HK80 datum shift to WGS84).
 * Typical accuracy: < 1 meter across Hong Kong SAR.
 */

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

// International 1924 (Hayford) Ellipsoid parameters used by HK1980 Grid
const A = 6378388.0;
const F = 1 / 297.0;
const E2 = 2 * F - F * F;
const E4 = E2 * E2;
const E6 = E4 * E2;

// HK1980 Grid Projection Origin
const N0 = 819069.80;
const E0 = 836694.05;
const PHI0 = (22 + 18 / 60 + 43.68 / 3600) * DEG_TO_RAD;
const LAMBDA0 = (114 + 10 / 60 + 42.80 / 3600) * DEG_TO_RAD;
const M0 = 1.0;

// Meridian arc coefficients
const A0 = 1 - E2 / 4 - (3 * E4) / 64 - (5 * E6) / 256;
const A2 = (3 / 8) * (E2 + E4 / 4 + (15 * E6) / 128);
const A4 = (15 / 256) * (E4 + (3 * E6) / 4);
const A6 = (35 / 3072) * E6;

function meridianArc(phi) {
  return A * (A0 * phi - A2 * Math.sin(2 * phi) + A4 * Math.sin(4 * phi) - A6 * Math.sin(6 * phi));
}

const M_ORIGIN = meridianArc(PHI0);

// HK80 -> WGS84 empirical datum shift (LandsD official simplified shift: dLat = -5.5", dLng = +8.8")
const HK80_TO_WGS84_DLAT = -5.5 / 3600;
const HK80_TO_WGS84_DLNG = 8.8 / 3600;

/**
 * Convert HK1980 Grid (Easting, Northing in meters) to WGS84 { lat, lng }.
 * @param {number} easting  HK1980 Easting (typically 800000 - 865000)
 * @param {number} northing HK1980 Northing (typically 800000 - 850000)
 * @returns {{ lat: number, lng: number }}
 */
export function hk1980ToWgs84(easting, northing) {
  const e = Number(easting);
  const n = Number(northing);
  if (!Number.isFinite(e) || !Number.isFinite(n)) {
    throw new Error(`Invalid HK1980 coordinates: E=${easting}, N=${northing}`);
  }

  const dN = n - N0;
  const dE = e - E0;
  const targetM = M_ORIGIN + dN / M0;

  // Iterative Newton-Raphson solution for footprint latitude phi_p
  let phiP = PHI0 + dN / (A * M0);
  for (let i = 0; i < 8; i++) {
    const mVal = meridianArc(phiP);
    const dMdPhi =
      A *
      (A0 - 2 * A2 * Math.cos(2 * phiP) + 4 * A4 * Math.cos(4 * phiP) - 6 * A6 * Math.cos(6 * phiP));
    const delta = (targetM - mVal) / dMdPhi;
    phiP += delta;
    if (Math.abs(delta) < 1e-12) break;
  }

  const sinP = Math.sin(phiP);
  const cosP = Math.cos(phiP);
  const tanP = Math.tan(phiP);
  const tan2 = tanP * tanP;
  const tan4 = tan2 * tan2;

  const nuP = A / Math.sqrt(1 - E2 * sinP * sinP);
  const rhoP = (A * (1 - E2)) / Math.pow(1 - E2 * sinP * sinP, 1.5);
  const psiP = nuP / rhoP;

  const x = dE / (M0 * nuP);
  const x2 = x * x;
  const x3 = x2 * x;
  const x4 = x2 * x2;
  const x5 = x4 * x;

  const phiHk80 =
    phiP -
    (tanP / (M0 * rhoP)) * (dE * x / 2) +
    (tanP / (M0 * rhoP)) * (dE * x3 / 24) * (-4 * psiP * psiP + 9 * psiP * (1 - tan2) + 12 * tan2);

  const lambdaHk80 =
    LAMBDA0 +
    (x / cosP) -
    (x3 / (6 * cosP)) * (psiP + 2 * tan2) +
    (x5 / (120 * cosP)) * (-4 * psiP * psiP * (1 - 6 * tan2) + psiP * (9 - 68 * tan2) + 72 * tan2 + 24 * tan4);

  const lat = phiHk80 * RAD_TO_DEG + HK80_TO_WGS84_DLAT;
  const lng = lambdaHk80 * RAD_TO_DEG + HK80_TO_WGS84_DLNG;

  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6))
  };
}

/**
 * Detect whether a coordinate pair is WGS84 (lat/lng) or HK1980 Grid (Easting/Northing)
 * and return normalized WGS84 { lat, lng } if inside Hong Kong bounds, else null.
 */
export function normalizeHkCoordinate(valA, valB, isGridHint = false) {
  const a = Number(valA);
  const b = Number(valB);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;

  // Check WGS84 (lat ~22.1-22.6, lng ~113.8-114.5)
  if (!isGridHint) {
    if (a >= 22.1 && a <= 22.6 && b >= 113.8 && b <= 114.5) {
      return { lat: a, lng: b };
    }
    if (b >= 22.1 && b <= 22.6 && a >= 113.8 && a <= 114.5) {
      return { lat: b, lng: a };
    }
  }

  // Check HK1980 Grid (Easting ~800000-865000, Northing ~798000-852000)
  if (a >= 795000 && a <= 870000 && b >= 795000 && b <= 860000) {
    return hk1980ToWgs84(a, b);
  }

  return null;
}

/**
 * Validate whether a WGS84 point falls within Greater Hong Kong bounds.
 */
export function isWithinHongKong(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 22.12 && lat <= 22.58 && lng >= 113.82 && lng <= 114.46;
}
