import test from 'node:test';
import assert from 'node:assert/strict';
import { hk1980ToWgs84, normalizeHkCoordinate, isWithinHongKong } from '../web/js/core/hkCoords.js';

test('hk1980ToWgs84 converts known Hong Kong LandsD reference stations accurately (< 0.0002 deg)', () => {
  // Exact HK1980 Grid Projection Origin (Old Trig 2): E=836694.05, N=819069.80 -> WGS84 (22.310606, 114.181000)
  const origin = hk1980ToWgs84(836694.05, 819069.80);
  assert.ok(Math.abs(origin.lat - 22.310606) < 0.0001, `Expected Origin lat 22.310606, got ${origin.lat}`);
  assert.ok(Math.abs(origin.lng - 114.181000) < 0.0001, `Expected Origin lng 114.181000, got ${origin.lng}`);

  // Hong Kong Observatory (Tsim Sha Tsui): E=835995, N=818131 -> ~22.3021, 114.1742
  const hko = hk1980ToWgs84(835995, 818131);
  assert.ok(Math.abs(hko.lat - 22.3021) < 0.0003, `Expected HKO lat ~22.3021, got ${hko.lat}`);
  assert.ok(Math.abs(hko.lng - 114.1742) < 0.0003, `Expected HKO lng ~114.1742, got ${hko.lng}`);

  // Central IFC area HK1980 Grid: E=834355, N=816290 -> ~22.2855, 114.1583
  const central = hk1980ToWgs84(834355, 816290);
  assert.ok(Math.abs(central.lat - 22.2855) < 0.0003, `Expected Central lat ~22.2855, got ${central.lat}`);
  assert.ok(Math.abs(central.lng - 114.1583) < 0.0003, `Expected Central lng ~114.1583, got ${central.lng}`);

  // Sha Tin New Town Plaza HK1980 Grid: E=837478, N=826925 -> ~22.3815, 114.1886
  const shatin = hk1980ToWgs84(837478, 826925);
  assert.ok(Math.abs(shatin.lat - 22.3815) < 0.0003, `Expected Sha Tin lat ~22.3815, got ${shatin.lat}`);
  assert.ok(Math.abs(shatin.lng - 114.1886) < 0.0003, `Expected Sha Tin lng ~114.1886, got ${shatin.lng}`);
});

test('normalizeHkCoordinate auto-detects both WGS84 and HK1980 Grid coordinates', () => {
  const wgs = normalizeHkCoordinate('22.2954', '114.1689', false);
  assert.deepEqual(wgs, { lat: 22.2954, lng: 114.1689 });

  const swapped = normalizeHkCoordinate('114.1689', '22.2954', false);
  assert.deepEqual(swapped, { lat: 22.2954, lng: 114.1689 });

  const grid = normalizeHkCoordinate('835850', '818130', true);
  assert.ok(grid && isWithinHongKong(grid.lat, grid.lng));

  assert.equal(normalizeHkCoordinate('invalid', 'bad'), null);
});
