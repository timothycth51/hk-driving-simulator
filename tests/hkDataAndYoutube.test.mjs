import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCameraCsv, mergeGovCarParkData } from '../web/js/services/hkDataService.js';
import { buildYouTubeSearchLinks } from '../web/js/services/youtubeAndAiService.js';
import { withCacheBuster } from '../web/js/services/transportBridge.js';
import { parseGoogleMapsUrlOrCoords } from '../web/js/services/routeService.js';

test('parseGoogleMapsUrlOrCoords extracts Hong Kong coordinates from Google Maps URLs and raw lat,lng', () => {
  const fromPin = parseGoogleMapsUrlOrCoords('https://www.google.com/maps/place/Festival+Walk/@22.3372,114.1743,17z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d22.33725!4d114.17431');
  assert.ok(fromPin);
  assert.equal(fromPin.lat, 22.33725);
  assert.equal(fromPin.lng, 114.17431);

  const fromRaw = parseGoogleMapsUrlOrCoords('22.3688, 114.1135');
  assert.ok(fromRaw);
  assert.equal(fromRaw.lat, 22.3688);
  assert.equal(fromRaw.lng, 114.1135);

  assert.equal(parseGoogleMapsUrlOrCoords('九龍塘又一城'), null);
});

test('parseCameraCsv parses both WGS84 and HK1980 Grid TD camera CSV files cleanly', () => {
  const sampleWgsCsv = `\uFEFFRoad_TC,Road_EN,Direction_TC,Speed_Limit,Latitude,Longitude\n"龍翔道","Lung Cheung Road","往觀塘",70,22.3422,114.1714\n`;
  const parsedWgs = parseCameraCsv(sampleWgsCsv, 'speed');
  assert.equal(parsedWgs.length, 1);
  assert.equal(parsedWgs[0].speedLimit, 70);
  assert.match(parsedWgs[0].roadName, /龍翔道/);

  const sampleGridCsv = `Junction_TC,Junction_EN,Easting,Northing\n"彌敦道 x 亞皆老街","Nathan Rd / Argyle St",835350,820050\n`;
  const parsedGrid = parseCameraCsv(sampleGridCsv, 'redlight');
  assert.equal(parsedGrid.length, 1);
  assert.equal(parsedGrid[0].type, 'redlight');
  assert.ok(parsedGrid[0].lat > 22.30 && parsedGrid[0].lat < 22.34);
});

test('mergeGovCarParkData merges DATA.GOV.HK info + vacancy JSON and calculates walking distance & height', () => {
  const info = {
    results: [
      {
        park_Id: 'tdc001',
        name: '海港城停車場',
        displayAddress: '尖沙咀廣東道3-27號',
        latitude: 22.2962,
        longitude: 114.1684,
        heightLimits: [{ height: 2.0 }],
        gracePeriods: [{ minutes: 15 }],
        privateCar: {
          hourlyCharges: [{ price: 34, remark: '平日' }],
          dayNightParks: [{ type: 'night-park', price: 120 }]
        }
      }
    ]
  };
  const vac = {
    results: [
      {
        park_Id: 'tdc001',
        privateCar: [{ vacancy_type: 'A', vacancy: 52, lastupdate: '2026-12-22 09:30:00' }]
      }
    ]
  };

  const merged = mergeGovCarParkData(info, vac, 22.2954, 114.1689, 500);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].vacancy, 52);
  assert.equal(merged[0].vacancyStatus, 'available');
  assert.equal(merged[0].hourlyRateNum, 34);
  assert.equal(merged[0].heightLimitM, 2.0);
  assert.equal(merged[0].graceMinutes, 15);
  assert.ok(merged[0].distanceM < 150);
});

test('buildYouTubeSearchLinks creates relevance + latest-upload HK entrance search URLs', () => {
  const links = buildYouTubeSearchLinks({ name: '海港城停車場（海洋中心）', nameEn: 'Harbour City Car Park' });
  assert.equal(links.length, 3);
  assert.match(links[0].url, /youtube\.com\/results\?search_query=/);
  assert.match(links[1].url, /sp=CAI%253D/); // Sort by upload date (latest first!)
});

test('withCacheBuster always appends _ts timestamp cleanly', () => {
  assert.match(withCacheBuster('https://api.data.gov.hk/v1/carpark-info-vacancy?data=vacancy'), /&_ts=\d+$/);
  assert.match(withCacheBuster('https://www.td.gov.hk/test.csv'), /\?_ts=\d+$/);
});
