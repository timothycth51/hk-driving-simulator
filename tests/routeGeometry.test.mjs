import test from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineMeters,
  calculateBearing,
  resamplePolyline,
  matchCamerasAlongRoute,
  inferLaneGuidance,
  generateInspectionPoints
} from '../web/js/core/routeGeometry.js';
import { HK_FALLBACK_CAMERAS, HK_LANDMARKS, buildOfflineDemoRoutes } from '../web/js/data/hkFallbackData.js';

test('resamplePolyline generates evenly spaced points with accurate distance and bearing', () => {
  const pts = [
    { lat: 22.3000, lng: 114.1700 },
    { lat: 22.3027, lng: 114.1700 } // ~300m due North
  ];
  const resampled = resamplePolyline(pts, 15);
  assert.ok(resampled.length >= 20, `Expected >=20 samples, got ${resampled.length}`);
  assert.equal(resampled[0].distM, 0);
  const total = resampled[resampled.length - 1].distM;
  assert.ok(total >= 290 && total <= 310, `Expected ~300m total, got ${total}m`);
  assert.ok(resampled[0].heading < 2 || resampled[0].heading > 358, `Expected North bearing ~0, got ${resampled[0].heading}`);
});

test('matchCamerasAlongRoute accurately snaps HK speed & red-light cameras along Sha Tin -> Mong Kok -> TST', () => {
  const origin = HK_LANDMARKS.find((l) => l.id === 'shatin-ntp');
  const wp = HK_LANDMARKS.find((l) => l.id === 'mk-langham');
  const dest = HK_LANDMARKS.find((l) => l.id === 'tst-harbour');

  const routes = buildOfflineDemoRoutes(origin, [wp], dest);
  assert.equal(routes.length, 2);

  const resampledA = resamplePolyline(routes[0].path, 15);
  const camsA = matchCamerasAlongRoute(resampledA, HK_FALLBACK_CAMERAS, 55);
  assert.ok(camsA.length >= 5, `Expected >=5 matched cameras on Route A, got ${camsA.length}`);

  // Verify chronological ordering by route distance
  for (let i = 1; i < camsA.length; i++) {
    assert.ok(camsA[i].routeDistM >= camsA[i - 1].routeDistM);
  }
});

test('inferLaneGuidance parses OSM turn:lanes & change:lanes to detect double/single white lines', () => {
  const guidance = inferLaneGuidance(
    { maneuver: 'turn-left', roadName: '公主道', speedLimit: 70 },
    {
      lanes: 3,
      turnLanes: 'left|through|through;right',
      changeLanes: 'no|no|yes'
    }
  );
  assert.equal(guidance.laneCount, 3);
  assert.equal(guidance.lanes[0].recommended, true);
  assert.equal(guidance.dividers[0], 'double_white');
  assert.equal(guidance.whiteLineAlert.level, 'danger');
  assert.match(guidance.whiteLineAlert.badge, /雙白線/);
});

test('generateInspectionPoints creates -150m early lane selection and -40m white-line views', () => {
  const origin = HK_LANDMARKS.find((l) => l.id === 'shatin-ntp');
  const dest = HK_LANDMARKS.find((l) => l.id === 'tst-harbour');
  const routes = buildOfflineDemoRoutes(origin, [], dest);
  const resampled = resamplePolyline(routes[0].path, 15);
  const points = generateInspectionPoints(routes[0].steps, resampled);

  assert.ok(points.length >= 3);
  const p = points[1];
  assert.ok(p.views.early150m.distM <= p.views.close40m.distM);
  assert.ok(p.views.close40m.distM <= p.views.junction0m.distM);
  assert.ok(haversineMeters(p.views.early150m, p.views.junction0m) > 50);
  assert.ok(calculateBearing(p.views.early150m, p.views.junction0m) >= 0);
});
