/**
 * HK DriveSim — Main Application Controller.
 * Coordinates:
 *   - Origin, dynamic Waypoints (add/remove/reorder), Destination with HK autocomplete
 *   - Strict Live-First data fetching (zero stale cache) with transparent Freshness Bar
 *   - Multi-route comparison, Speed/Red-Light Camera snapping, Single/Double White Line Briefing
 *   - Interactive Map + Interactive Street View / HK Lane Simulator sync
 *   - Destination Hourly Car Parks + YouTube Entrance/Exit Videos
 *   - Seamless OPPO Find N5 Fold / Unfold / Desktop adaptive continuity
 */

import {
  resamplePolyline,
  matchCamerasAlongRoute,
  generateInspectionPoints,
  formatDistance,
  formatDuration,
  haversineMeters
} from './core/routeGeometry.js';
import { HK_LANDMARKS } from './data/hkFallbackData.js';
import { fetchLatestCameras, fetchLatestCarparks, fetchOsmLaneData } from './services/hkDataService.js';
import { ensureGoogleMapsSdk, searchHkAddress, resolvePlace, computeDrivingRoutes } from './services/routeService.js';
import { analyzeJunctionWithAi } from './services/youtubeAndAiService.js';
import { MapRenderer } from './components/MapRenderer.js';
import { StreetViewPanel } from './components/StreetViewPanel.js';
import { ParkingPanel } from './components/ParkingPanel.js';

const STORAGE_KEYS_ID = 'hk_drivesim_api_keys_v1';

const PRESETS = {
  'shatin-mk-tst': {
    origin: HK_LANDMARKS.find((l) => l.id === 'shatin-ntp'),
    waypoints: [HK_LANDMARKS.find((l) => l.id === 'mk-langham')],
    destination: HK_LANDMARKS.find((l) => l.id === 'tst-harbour')
  },
  'cwb-ifc': {
    origin: HK_LANDMARKS.find((l) => l.id === 'cwb-times'),
    waypoints: [],
    destination: HK_LANDMARKS.find((l) => l.id === 'central-ifc')
  },
  'kaitak-apm': {
    origin: HK_LANDMARKS.find((l) => l.id === 'kaitak-airside'),
    waypoints: [],
    destination: HK_LANDMARKS.find((l) => l.id === 'kt-apm')
  }
};

class HkDriveSimApp {
  constructor() {
    this.apiKeys = this.loadApiKeys();
    this.originPlace = PRESETS['shatin-mk-tst'].origin;
    this.waypoints = [...PRESETS['shatin-mk-tst'].waypoints];
    this.destPlace = PRESETS['shatin-mk-tst'].destination;

    this.enrichedRoutes = [];
    this.activeRouteIdx = 0;
    this.briefingFilter = 'all';
    this.activeBriefId = null;
    this.carparks = [];
    this.freshness = { route: null, cameras: null, carparks: null, osm: null };
    this.mobileView = 'route';
    this.isSearching = false;

    this.cacheDom();
    this.initComponents();
    this.bindUiEvents();
    this.updatePostureBadge();
    this.renderWaypoints();
    this.syncInputsFromPlaces();
    this.applyApiKeyBadges();

    // Auto-run initial live route simulation on startup
    this.runFullLiveSearch();
  }

  cacheDom() {
    this.dom = {
      workspace: document.getElementById('workspace'),
      postureBadge: document.getElementById('postureBadge'),
      engineBadge: document.getElementById('engineBadge'),
      freshnessItems: document.getElementById('freshnessItems'),
      originInput: document.getElementById('originInput'),
      originMenu: document.getElementById('originMenu'),
      destInput: document.getElementById('destInput'),
      destMenu: document.getElementById('destMenu'),
      waypointsContainer: document.getElementById('waypointsContainer'),
      routeForm: document.getElementById('routeForm'),
      btnSearchRoute: document.getElementById('btnSearchRoute'),
      btnAddWaypoint: document.getElementById('btnAddWaypoint'),
      btnSwapEndpoints: document.getElementById('btnSwapEndpoints'),
      btnUseGps: document.getElementById('btnUseGps'),
      btnRefreshLive: document.getElementById('btnRefreshLive'),
      routeCards: document.getElementById('routeCards'),
      routeCountHint: document.getElementById('routeCountHint'),
      briefingList: document.getElementById('briefingList'),
      briefingFilters: document.getElementById('briefingFilters'),
      parkingCountBadge: document.getElementById('parkingCountBadge'),
      tabRouteContent: document.getElementById('tabRouteContent'),
      tabParkingContent: document.getElementById('tabParkingContent'),
      mapViewport: document.getElementById('mapViewport'),
      mapModeLabel: document.getElementById('mapModeLabel'),
      streetViewPanelRoot: document.getElementById('streetViewPanelRoot'),
      parkingPanelRoot: document.getElementById('parkingPanelRoot'),
      settingsModal: document.getElementById('settingsModal'),
      keyGoogleMaps: document.getElementById('keyGoogleMaps'),
      keyGemini: document.getElementById('keyGemini'),
      keyYoutube: document.getElementById('keyYoutube'),
      videoModal: document.getElementById('videoModal'),
      videoModalTitle: document.getElementById('videoModalTitle'),
      videoModalBody: document.getElementById('videoModalBody')
    };
  }

  initComponents() {
    this.mapRenderer = new MapRenderer(this.dom.mapViewport, {
      onSelectRoute: (idx) => this.selectRoute(idx),
      onClickCamera: (cam) => this.jumpToCamera(cam),
      onClickCarpark: (cp) => this.previewCarparkEntrance(cp),
      onClickLatLng: (latLng) => this.jumpStreetViewToNearestLatLng(latLng)
    });

    this.streetViewPanel = new StreetViewPanel(this.dom.streetViewPanelRoot, {
      onPoseChange: (pose, shouldPan) => this.mapRenderer.updateCarPose(pose, shouldPan),
      onRequestAiAnalysis: (insp) => this.handleAiLaneAnalysis(insp),
      onOpenSettings: () => this.openSettingsModal()
    });

    this.parkingPanel = new ParkingPanel(this.dom.parkingPanelRoot, {
      onRefreshCarparks: (radiusM) => this.refreshCarparksOnly(radiusM),
      onPreviewEntrance: (cp) => this.previewCarparkEntrance(cp),
      onRouteToEntrance: (cp) => this.rerouteToCarparkEntrance(cp),
      onPlayYouTubeVideo: (video) => this.openVideoModal(video)
    });
    this.parkingPanel.setApiKey(this.apiKeys.youtube);

    // Expose OPPO Find N5 fold/unfold continuity hook for Android MainActivity
    window.__onFoldStateChange = () => {
      this.updatePostureBadge();
      requestAnimationFrame(() => {
        this.mapRenderer.resize();
        this.streetViewPanel.resize();
      });
    };
    window.addEventListener('resize', window.__onFoldStateChange);
  }

  bindUiEvents() {
    // Route form submit
    this.dom.routeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.runFullLiveSearch();
    });

    // Global live refresh button
    this.dom.btnRefreshLive.addEventListener('click', () => this.runFullLiveSearch());

    // Preset routes
    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const preset = PRESETS[chip.dataset.preset];
        if (!preset) return;
        this.originPlace = preset.origin;
        this.waypoints = [...preset.waypoints];
        this.destPlace = preset.destination;
        this.syncInputsFromPlaces();
        this.renderWaypoints();
        this.runFullLiveSearch();
      });
    });

    // Autocomplete on Origin & Destination
    this.bindAutocomplete(this.dom.originInput, this.dom.originMenu, (place) => {
      this.originPlace = place;
      this.dom.originInput.value = place.name;
    });
    this.bindAutocomplete(this.dom.destInput, this.dom.destMenu, (place) => {
      this.destPlace = place;
      this.dom.destInput.value = place.name;
    });

    // Add waypoint & swap endpoints & collapse top input bar
    this.dom.btnAddWaypoint.addEventListener('click', () => {
      const body = document.getElementById('routeInputsBody');
      if (body?.hidden) {
        body.hidden = false;
        const btn = document.getElementById('btnToggleInputBar');
        if (btn) btn.textContent = '▲ 收合';
      }
      this.waypoints.push({ name: '', address: '', lat: null, lng: null });
      this.renderWaypoints();
      const inputs = this.dom.waypointsContainer.querySelectorAll('input');
      inputs[inputs.length - 1]?.focus();
    });

    document.getElementById('btnToggleInputBar')?.addEventListener('click', (e) => {
      const body = document.getElementById('routeInputsBody');
      if (!body) return;
      body.hidden = !body.hidden;
      e.currentTarget.textContent = body.hidden ? '▼ 展開輸入' : '▲ 收合';
      requestAnimationFrame(() => {
        this.mapRenderer.resize();
        this.streetViewPanel.resize();
      });
    });

    this.dom.btnSwapEndpoints.addEventListener('click', () => {
      const tmp = this.originPlace;
      this.originPlace = this.destPlace;
      this.destPlace = tmp;
      this.syncInputsFromPlaces();
      this.runFullLiveSearch();
    });

    // GPS current location button
    this.dom.btnUseGps.addEventListener('click', () => {
      if (!navigator.geolocation) {
        alert('此瀏覽器不支援 GPS 定位，請直接輸入香港起點地址。');
        return;
      }
      this.dom.btnUseGps.disabled = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          this.dom.btnUseGps.disabled = false;
          this.originPlace = {
            name: '我的目前位置',
            address: `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          };
          this.dom.originInput.value = this.originPlace.name;
        },
        () => {
          this.dom.btnUseGps.disabled = false;
          alert('未能取得 GPS 位置，請確認已開啟定位權限或手動輸入起點。');
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    });

    // Desktop & Unfolded Pane Tabs
    document.querySelectorAll('[data-pane-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => this.switchControlTab(tabBtn.dataset.paneTab));
    });

    // Folded Mobile Bottom Nav
    document.querySelectorAll('[data-mobile-view]').forEach((btn) => {
      btn.addEventListener('click', () => this.setMobileView(btn.dataset.mobileView));
    });

    // Briefing Filters
    this.dom.briefingFilters.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        this.briefingFilter = pill.dataset.filter;
        this.dom.briefingFilters.querySelectorAll('.filter-pill').forEach((p) =>
          p.classList.toggle('is-active', p === pill)
        );
        this.renderBriefingList();
      });
    });

    // Map Zoom & Fit
    document.getElementById('btnMapZoomIn').addEventListener('click', () => this.mapRenderer.zoomBy(0.8));
    document.getElementById('btnMapZoomOut').addEventListener('click', () => this.mapRenderer.zoomBy(-0.8));
    document.getElementById('btnMapFit').addEventListener('click', () => this.mapRenderer.fitToActiveRoute());

    // Settings Modal
    document.getElementById('btnOpenSettings').addEventListener('click', () => this.openSettingsModal());
    document.getElementById('btnCloseSettings').addEventListener('click', () => this.closeModals());
    document.getElementById('btnSaveKeys').addEventListener('click', () => this.saveApiKeysFromModal());
    document.getElementById('btnClearKeys').addEventListener('click', () => this.clearApiKeys());
    this.dom.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.dom.settingsModal) this.closeModals();
    });

    // Video Modal
    document.getElementById('btnCloseVideo').addEventListener('click', () => this.closeModals());
    this.dom.videoModal.addEventListener('click', (e) => {
      if (e.target === this.dom.videoModal) this.closeModals();
    });

    // Android hardware back key support
    window.__handleAndroidBack = () => {
      if (!this.dom.settingsModal.hidden || !this.dom.videoModal.hidden) {
        this.closeModals();
        return true;
      }
      if (window.innerWidth < 680 && this.mobileView !== 'route') {
        this.setMobileView('route');
        return true;
      }
      return false;
    };
  }

  bindAutocomplete(inputEl, menuEl, onSelect) {
    let debounceTimer = null;

    const showMatches = async (query) => {
      const results = await searchHkAddress(query);
      if (!results.length) {
        menuEl.classList.remove('is-open');
        return;
      }
      menuEl.innerHTML = results
        .map(
          (item, i) => `
        <div class="ac-item" data-idx="${i}">
          <div class="ac-name">${escapeHtml(item.name)}</div>
          <div class="ac-sub">${escapeHtml(item.address || item.district || '香港')}</div>
        </div>
      `
        )
        .join('');
      menuEl.classList.add('is-open');

      menuEl.querySelectorAll('.ac-item').forEach((row) => {
        row.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const chosen = results[Number(row.dataset.idx)];
          menuEl.classList.remove('is-open');
          onSelect(chosen);
        });
      });
    };

    inputEl.addEventListener('focus', () => showMatches(inputEl.value));
    inputEl.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => showMatches(inputEl.value), 180);
    });
    inputEl.addEventListener('blur', () => setTimeout(() => menuEl.classList.remove('is-open'), 150));
  }

  renderWaypoints() {
    const host = this.dom.waypointsContainer;
    host.innerHTML = '';
    this.waypoints.forEach((wp, idx) => {
      const row = document.createElement('div');
      row.className = 'waypoint-row';
      row.innerHTML = `
        <div class="waypoint-header">
          <label class="field-label"><span class="dot dot-waypoint"></span>分站點 ${idx + 1}</label>
          <div class="waypoint-btns">
            <button type="button" class="btn btn-outline btn-xs" data-wp-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn btn-outline btn-xs" data-wp-down="${idx}" ${idx === this.waypoints.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn btn-danger-soft btn-xs" data-wp-del="${idx}">✕</button>
          </div>
        </div>
        <input type="text" class="text-input" placeholder="輸入分站點地址（如：旺角朗豪坊）" value="${escapeHtml(wp.name || '')}" />
        <div class="autocomplete-menu"></div>
      `;
      const input = row.querySelector('input');
      const menu = row.querySelector('.autocomplete-menu');
      this.bindAutocomplete(input, menu, (place) => {
        this.waypoints[idx] = place;
        input.value = place.name;
      });
      input.addEventListener('change', () => {
        if (this.waypoints[idx] && input.value !== this.waypoints[idx].name) {
          this.waypoints[idx] = { name: input.value, lat: null, lng: null };
        }
      });

      row.querySelector(`[data-wp-up="${idx}"]`)?.addEventListener('click', () => {
        if (idx === 0) return;
        [this.waypoints[idx - 1], this.waypoints[idx]] = [this.waypoints[idx], this.waypoints[idx - 1]];
        this.renderWaypoints();
      });
      row.querySelector(`[data-wp-down="${idx}"]`)?.addEventListener('click', () => {
        if (idx >= this.waypoints.length - 1) return;
        [this.waypoints[idx + 1], this.waypoints[idx]] = [this.waypoints[idx], this.waypoints[idx + 1]];
        this.renderWaypoints();
      });
      row.querySelector(`[data-wp-del="${idx}"]`)?.addEventListener('click', () => {
        this.waypoints.splice(idx, 1);
        this.renderWaypoints();
      });

      host.appendChild(row);
    });
  }

  syncInputsFromPlaces() {
    this.dom.originInput.value = this.originPlace?.name || '';
    this.dom.destInput.value = this.destPlace?.name || '';
  }

  /**
   * Execute a full Live-First search:
   *   1. Resolve latest addresses (origin, waypoints, destination)
   *   2. Fetch latest routes + latest HK TD cameras + latest DATA.GOV.HK car parks IN PARALLEL (no-cache)
   *   3. Resample routes, snap cameras, generate -150m/-40m white-line inspection points, enrich OSM lanes
   */
  async runFullLiveSearch() {
    if (this.isSearching) return;
    this.isSearching = true;
    this.dom.btnSearchRoute.disabled = true;
    this.dom.btnSearchRoute.querySelector('span').textContent = '正在即時抓取最新路線、相機與空位…';

    try {
      // Activate real Google Maps Street View (Embed Unlimited Free OR JS Dynamic Pano)
      if (this.apiKeys.googleMaps) {
        const mode = this.apiKeys.svEngineMode || 'embed_free';
        if (mode === 'embed_free') {
          this.streetViewPanel.enableGoogleEmbedStreetView(this.apiKeys.googleMaps);
        }
        const sdkOk = await ensureGoogleMapsSdk(this.apiKeys.googleMaps);
        if (sdkOk) {
          this.mapRenderer.enableGoogleMaps();
          this.dom.mapModeLabel.textContent = 'Google 即時互動地圖與相機位';
          if (mode === 'js_pano') {
            this.streetViewPanel.enableGoogleStreetView();
          }
        }
      } else {
        this.streetViewPanel.disableGoogleStreetView();
      }

      // Resolve manually typed text inputs (supports Google Maps Geocoder, HK Geodata, Nominatim, Google Maps URL/coords)
      const originText = this.dom.originInput.value.trim();
      const destText = this.dom.destInput.value.trim();
      let geocodeNotice = '';

      if (!this.originPlace || this.originPlace.name !== originText) {
        const resolvedOrigin = await resolvePlace(originText);
        if (resolvedOrigin) {
          this.originPlace = resolvedOrigin;
        } else {
          geocodeNotice = `找不到起點「${originText}」的定位。請從下拉選單選取香港地點、貼上 Google Maps 坐標（如 22.3372, 114.1743），或於正式瀏覽器／APK 填入 Google Maps Key 以搜尋全港任何地址。`;
        }
      }
      if (!this.destPlace || this.destPlace.name !== destText) {
        const resolvedDest = await resolvePlace(destText);
        if (resolvedDest) {
          this.destPlace = resolvedDest;
        } else {
          geocodeNotice = `找不到終點「${destText}」的定位。請從下拉選單選取香港地點、貼上 Google Maps 坐標（如 22.3372, 114.1743），或於正式瀏覽器／APK 填入 Google Maps Key 以搜尋全港任何地址。`;
        }
      }

      if (geocodeNotice) {
        this.dom.freshnessItems.innerHTML = `<span class="fresh-pill fresh-fallback">⚠️ ${escapeHtml(geocodeNotice)}</span>`;
        return;
      }

      const resolvedWaypoints = [];
      const wpInputs = this.dom.waypointsContainer.querySelectorAll('input');
      for (let i = 0; i < this.waypoints.length; i++) {
        const txt = wpInputs[i]?.value?.trim() || this.waypoints[i]?.name || '';
        if (!txt) continue;
        const resolved =
          Number.isFinite(this.waypoints[i]?.lat) && this.waypoints[i]?.name === txt
            ? this.waypoints[i]
            : await resolvePlace(txt);
        if (resolved) resolvedWaypoints.push(resolved);
      }
      this.waypoints = resolvedWaypoints;
      this.syncInputsFromPlaces();
      this.renderWaypoints();

      // Parallel Live-First Fetches (zero stale cache!)
      const [routeRes, camRes, cpRes] = await Promise.all([
        computeDrivingRoutes(this.originPlace, this.waypoints, this.destPlace, {
          googleMapsKey: this.apiKeys.googleMaps
        }),
        fetchLatestCameras(),
        fetchLatestCarparks(this.destPlace.lat, this.destPlace.lng, this.parkingPanel.radiusM)
      ]);

      this.freshness = {
        route: { source: routeRes.source, fetchedAt: routeRes.fetchedAt, label: routeRes.label },
        cameras: { source: camRes.source, fetchedAt: camRes.fetchedAt, label: camRes.label },
        carparks: { source: cpRes.source, fetchedAt: cpRes.fetchedAt, label: cpRes.label }
      };
      this.renderFreshnessBar();

      // Enrich every candidate route with 15m resampling, camera matching, and pre-maneuver inspection points
      this.enrichedRoutes = routeRes.routes.map((r) => {
        const resampled = resamplePolyline(r.path, 15);
        const matchedCameras = matchCamerasAlongRoute(resampled, camRes.cameras, 55);
        const inspectionPoints = generateInspectionPoints(r.steps, resampled);
        return { ...r, resampled, matchedCameras, inspectionPoints };
      });

      this.carparks = cpRes.carparks;
      this.dom.parkingCountBadge.textContent = String(this.carparks.length);
      this.parkingPanel.setData(this.carparks, {
        source: cpRes.source,
        fetchedAt: cpRes.fetchedAt,
        label: cpRes.label
      });

      this.activeRouteIdx = 0;
      this.renderRouteCards();
      this.selectRoute(0);

      // Non-blocking OSM Overpass live lane tag enrichment for active route
      this.enrichActiveRouteWithOsmLanes();
    } finally {
      this.isSearching = false;
      this.dom.btnSearchRoute.disabled = false;
      this.dom.btnSearchRoute.querySelector('span').textContent = '搜尋最新路線、實景與終點停車場';
    }
  }

  async enrichActiveRouteWithOsmLanes() {
    const active = this.enrichedRoutes[this.activeRouteIdx];
    if (!active || !active.inspectionPoints?.length) return;
    const osmRes = await fetchOsmLaneData(active.inspectionPoints);
    if (osmRes.source === 'live' && osmRes.laneMap.size > 0) {
      active.steps.forEach((s) => {
        if (s.roadName && osmRes.laneMap.has(s.roadName)) {
          s.osmMeta = osmRes.laneMap.get(s.roadName);
        }
      });
      active.inspectionPoints = generateInspectionPoints(active.steps, active.resampled);
      this.renderBriefingList();
      this.streetViewPanel.updateView();
    }
  }

  async refreshCarparksOnly(radiusM) {
    if (!this.destPlace) return;
    const cpRes = await fetchLatestCarparks(this.destPlace.lat, this.destPlace.lng, radiusM);
    this.carparks = cpRes.carparks;
    this.freshness.carparks = { source: cpRes.source, fetchedAt: cpRes.fetchedAt, label: cpRes.label };
    this.renderFreshnessBar();
    this.dom.parkingCountBadge.textContent = String(this.carparks.length);
    this.parkingPanel.setData(this.carparks, cpRes);
    this.syncMapWithActiveRoute(false);
  }

  selectRoute(idx) {
    if (!this.enrichedRoutes[idx]) return;
    this.activeRouteIdx = idx;
    this.renderRouteCards();
    this.renderBriefingList();
    const active = this.enrichedRoutes[idx];
    this.streetViewPanel.setRoute(active);
    this.syncMapWithActiveRoute(true);
  }

  syncMapWithActiveRoute(shouldFit = true) {
    const active = this.enrichedRoutes[this.activeRouteIdx];
    const stops = [this.originPlace, ...this.waypoints, this.destPlace].filter(Boolean);
    this.mapRenderer.setData({
      routes: this.enrichedRoutes,
      activeRouteIndex: this.activeRouteIdx,
      cameras: active?.matchedCameras || [],
      carparks: this.carparks,
      stops,
      carPose: this.streetViewPanel.getCurrentPose()
    });
    if (shouldFit) this.mapRenderer.fitToActiveRoute();
  }

  renderFreshnessBar() {
    const items = [
      { key: '路線', data: this.freshness.route },
      { key: '相機', data: this.freshness.cameras },
      { key: '停車場', data: this.freshness.carparks }
    ].filter((x) => x.data);

    this.dom.freshnessItems.innerHTML = items
      .map(({ key, data }) => {
        const isLive = data.source === 'live';
        return `<span class="fresh-pill ${isLive ? 'fresh-live' : 'fresh-fallback'}">
          ${isLive ? '🟢' : '🟠'} ${key}：${escapeHtml(data.label)}（${data.fetchedAt}）
        </span>`;
      })
      .join('');
  }

  renderRouteCards() {
    this.dom.routeCountHint.textContent = `找到 ${this.enrichedRoutes.length} 條路線`;
    this.dom.routeCards.innerHTML = this.enrichedRoutes
      .map((r, idx) => {
        const secCount = r.matchedCameras.filter((c) => c.type === 'speed').length;
        const rlcCount = r.matchedCameras.filter((c) => c.type === 'redlight').length;
        const wlCount = r.inspectionPoints.filter((p) => p.guidance.whiteLineAlert.level !== 'safe').length;
        return `
          <div class="route-card ${idx === this.activeRouteIdx ? 'is-selected' : ''}" data-route-idx="${idx}">
            <div class="route-card-top">
              <div class="route-card-title">${escapeHtml(r.name)}</div>
              <div class="route-eta">${formatDuration(r.durationS)}</div>
            </div>
            <div class="muted-text" style="margin-top:2px;">${escapeHtml(r.summary)}</div>
            <div class="route-meta">
              <span class="meta-chip">${formatDistance(r.distanceM)}</span>
              <span class="meta-chip">${escapeHtml(r.tollInfo)}</span>
              <span class="meta-chip ${secCount > 0 ? 'meta-chip-red' : ''}">📸 ${secCount} 偵速機</span>
              <span class="meta-chip ${rlcCount > 0 ? 'meta-chip-amber' : ''}">🚦 ${rlcCount} 紅燈機</span>
              <span class="meta-chip">⚠️ ${wlCount} 白線位</span>
            </div>
          </div>
        `;
      })
      .join('');

    this.dom.routeCards.querySelectorAll('.route-card').forEach((card) => {
      card.addEventListener('click', () => this.selectRoute(Number(card.dataset.routeIdx)));
    });
  }

  renderBriefingList() {
    const active = this.enrichedRoutes[this.activeRouteIdx];
    if (!active) {
      this.dom.briefingList.innerHTML = '';
      return;
    }

    // Merge cameras & inspection points into one chronological driving timeline
    const items = [];
    active.inspectionPoints.forEach((pt) => {
      items.push({
        id: pt.id,
        kind: 'whiteline',
        distM: pt.stepDistM,
        level: pt.guidance.whiteLineAlert.level,
        badge: pt.guidance.whiteLineAlert.badge,
        title: pt.title,
        desc: `${pt.guidance.advice}`,
        inspection: pt
      });
    });

    active.matchedCameras.forEach((cam) => {
      items.push({
        id: `cam-${cam.id}`,
        kind: 'camera',
        distM: cam.routeDistM,
        level: cam.type === 'speed' ? 'danger' : 'warning',
        badge: cam.type === 'speed' ? `偵速 ${cam.speedLimit} km/h` : '衝紅燈相機',
        title: cam.roadName,
        desc: cam.location || '香港運輸署官方相機點位，請注意車速與燈號。',
        camera: cam
      });
    });

    items.sort((a, b) => a.distM - b.distM);

    const filtered = items.filter((it) => {
      if (this.briefingFilter === 'camera') return it.kind === 'camera';
      if (this.briefingFilter === 'whiteline') return it.kind === 'whiteline' && it.level !== 'safe';
      return true;
    });

    if (filtered.length === 0) {
      this.dom.briefingList.innerHTML = `<div class="muted-text">此篩選條件下暫無項目。</div>`;
      return;
    }

    this.dom.briefingList.innerHTML = filtered
      .map(
        (it) => `
      <div class="brief-item ${this.activeBriefId === it.id ? 'is-active' : ''}" data-brief-id="${escapeHtml(it.id)}">
        <div class="brief-top">
          <span class="tag tag-${it.level}">${escapeHtml(it.badge)}</span>
          <span class="brief-dist">起點後 ${formatDistance(it.distM)}</span>
        </div>
        <div class="brief-title">${escapeHtml(it.title)}</div>
        <div class="brief-desc">${escapeHtml(it.desc)}</div>
        ${
          it.inspection
            ? `<div class="brief-quick-btns">
                <button type="button" class="btn btn-outline btn-xs" data-jump-offset="150" data-insp-id="${escapeHtml(it.inspection.id)}">-150m 睇選線</button>
                <button type="button" class="btn btn-outline btn-xs" data-jump-offset="40" data-insp-id="${escapeHtml(it.inspection.id)}">-40m 睇白線</button>
              </div>`
            : ''
        }
      </div>
    `
      )
      .join('');

    const itemMap = new Map(filtered.map((it) => [it.id, it]));
    this.dom.briefingList.querySelectorAll('.brief-item').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const item = itemMap.get(card.dataset.briefId);
        if (!item) return;
        this.activeBriefId = item.id;
        if (item.camera) this.jumpToCamera(item.camera);
        else if (item.inspection) {
          const view = item.inspection.views.close40m || item.inspection.views.junction0m;
          this.streetViewPanel.jumpToSample(view.sampleIndex);
          this.mapRenderer.focusPoint(view.lat, view.lng, 15.5);
        }
        if (window.innerWidth < 680) this.setMobileView('sim');
        this.renderBriefingList();
      });
    });

    this.dom.briefingList.querySelectorAll('[data-jump-offset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const insp = active.inspectionPoints.find((p) => p.id === btn.dataset.inspId);
        if (!insp) return;
        const view = btn.dataset.jumpOffset === '150' ? insp.views.early150m : insp.views.close40m;
        if (view) {
          this.streetViewPanel.jumpToSample(view.sampleIndex);
          this.mapRenderer.focusPoint(view.lat, view.lng, 15.8);
          if (window.innerWidth < 680) this.setMobileView('sim');
        }
      });
    });
  }

  jumpToCamera(cam) {
    this.streetViewPanel.jumpToSample(Math.max(0, (cam.sampleIndex || 0) - 4));
    this.mapRenderer.focusPoint(cam.lat, cam.lng, 15.8);
    if (window.innerWidth < 680) this.setMobileView('sim');
  }

  jumpStreetViewToNearestLatLng(latLng) {
    const active = this.enrichedRoutes[this.activeRouteIdx];
    if (!active?.resampled?.length) return;
    let bestIdx = 0;
    let bestD = Infinity;
    active.resampled.forEach((pt, idx) => {
      const d = haversineMeters(pt, latLng);
      if (d < bestD) {
        bestD = d;
        bestIdx = idx;
      }
    });
    if (bestD <= 1200) {
      this.streetViewPanel.jumpToSample(bestIdx);
    }
  }

  previewCarparkEntrance(cp) {
    this.streetViewPanel.focusCustomLocation({
      lat: cp.lat,
      lng: cp.lng,
      heading: 0,
      title: `${cp.name}（入口實景）`,
      subtitle: cp.entranceTip || cp.address
    });
    this.mapRenderer.focusPoint(cp.lat, cp.lng, 16.2);
    if (window.innerWidth < 680) this.setMobileView('sim');
  }

  rerouteToCarparkEntrance(cp) {
    this.destPlace = {
      name: `${cp.name}（入口）`,
      address: cp.address,
      district: cp.district,
      lat: cp.lat,
      lng: cp.lng
    };
    this.syncInputsFromPlaces();
    this.switchControlTab('route');
    if (window.innerWidth < 680) this.setMobileView('route');
    this.runFullLiveSearch();
  }

  async handleAiLaneAnalysis(insp) {
    this.streetViewPanel.setAiAnalysisState({ loading: true });
    const active = this.enrichedRoutes[this.activeRouteIdx];
    const nearestCamera = (active?.matchedCameras || [])
      .map((c) => ({ ...c, distToPointM: Math.abs(c.routeDistM - insp.stepDistM) }))
      .sort((a, b) => a.distToPointM - b.distToPointM)
      .find((c) => c.distToPointM <= 400);

    const result = await analyzeJunctionWithAi(insp, {
      geminiApiKey: this.apiKeys.gemini,
      googleMapsKey: this.apiKeys.googleMaps,
      nearestCamera
    });
    this.streetViewPanel.setAiAnalysisState({ loading: false, result });
  }

  switchControlTab(tabName) {
    document.querySelectorAll('[data-pane-tab]').forEach((b) => {
      const active = b.dataset.paneTab === tabName;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    this.dom.tabRouteContent.classList.toggle('is-visible', tabName === 'route');
    this.dom.tabParkingContent.classList.toggle('is-visible', tabName === 'parking');
  }

  setMobileView(view) {
    this.mobileView = view;
    this.dom.workspace.setAttribute('data-mobile-active', view);
    document.querySelectorAll('[data-mobile-view]').forEach((b) =>
      b.classList.toggle('is-active', b.dataset.mobileView === view)
    );
    if (view === 'route') this.switchControlTab('route');
    else if (view === 'parking') this.switchControlTab('parking');
    else {
      requestAnimationFrame(() => {
        this.mapRenderer.resize();
        this.streetViewPanel.resize();
      });
    }
  }

  updatePostureBadge() {
    const w = window.innerWidth;
    if (w < 680) {
      this.dom.postureBadge.textContent = '摺疊外屏模式';
      this.dom.workspace.setAttribute('data-mobile-active', this.mobileView);
    } else if (w <= 1120) {
      this.dom.postureBadge.textContent = '展開雙屏座艙 (Find N5)';
      this.dom.workspace.removeAttribute('data-mobile-active');
    } else {
      this.dom.postureBadge.textContent = '桌面寬屏模式';
      this.dom.workspace.removeAttribute('data-mobile-active');
    }
  }

  // ---- API Settings & Modals ----
  loadApiKeys() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS_ID);
      if (raw) return { googleMaps: '', gemini: '', youtube: '', svEngineMode: 'embed_free', ...JSON.parse(raw) };
    } catch {
      // ignore storage errors
    }
    return { googleMaps: '', gemini: '', youtube: '', svEngineMode: 'embed_free' };
  }

  applyApiKeyBadges() {
    if (this.apiKeys.googleMaps) {
      this.dom.engineBadge.textContent =
        this.apiKeys.svEngineMode === 'js_pano' ? 'Google 360° 動態實景' : 'Google 360° 免費實景';
      this.dom.engineBadge.className = 'engine-badge engine-google';
    } else {
      this.dom.engineBadge.textContent = '免 Key 示意模式';
      this.dom.engineBadge.className = 'engine-badge engine-free';
    }
  }

  openSettingsModal() {
    this.dom.keyGoogleMaps.value = this.apiKeys.googleMaps || '';
    this.dom.keyGemini.value = this.apiKeys.gemini || '';
    this.dom.keyYoutube.value = this.apiKeys.youtube || '';
    const modeSel = document.getElementById('svEngineMode');
    if (modeSel) modeSel.value = this.apiKeys.svEngineMode || 'embed_free';
    this.dom.settingsModal.hidden = false;
  }

  saveApiKeysFromModal() {
    const modeSel = document.getElementById('svEngineMode');
    this.apiKeys = {
      googleMaps: this.dom.keyGoogleMaps.value.trim(),
      gemini: this.dom.keyGemini.value.trim(),
      youtube: this.dom.keyYoutube.value.trim(),
      svEngineMode: modeSel ? modeSel.value : 'embed_free'
    };
    try {
      localStorage.setItem(STORAGE_KEYS_ID, JSON.stringify(this.apiKeys));
    } catch {
      // ignore
    }
    this.parkingPanel.setApiKey(this.apiKeys.youtube);
    this.applyApiKeyBadges();
    this.closeModals();
    this.runFullLiveSearch();
  }

  clearApiKeys() {
    this.apiKeys = { googleMaps: '', gemini: '', youtube: '', svEngineMode: 'embed_free' };
    try {
      localStorage.removeItem(STORAGE_KEYS_ID);
    } catch {
      // ignore
    }
    this.dom.keyGoogleMaps.value = '';
    this.dom.keyGemini.value = '';
    this.dom.keyYoutube.value = '';
    this.parkingPanel.setApiKey('');
    this.streetViewPanel.disableGoogleStreetView();
    this.applyApiKeyBadges();
  }

  openVideoModal({ videoId, title }) {
    this.dom.videoModalTitle.textContent = title || '進出停車場實拍影片';
    this.dom.videoModalBody.innerHTML = `
      <div class="video-iframe-wrap">
        <iframe
          src="https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1"
          title="${escapeHtml(title || 'YouTube')}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        ></iframe>
      </div>
    `;
    this.dom.videoModal.hidden = false;
  }

  closeModals() {
    this.dom.settingsModal.hidden = true;
    this.dom.videoModal.hidden = true;
    this.dom.videoModalBody.innerHTML = '';
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Boot application when DOM is ready
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.__hkDriveSim = new HkDriveSimApp();
    });
  } else {
    window.__hkDriveSim = new HkDriveSimApp();
  }
}
