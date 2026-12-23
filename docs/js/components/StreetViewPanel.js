/**
 * Interactive Street View & Hong Kong Lane/White-Line Simulator Panel.
 *   - Google Street View Mode: Live 360° google.maps.StreetViewPanorama + official imageDate HUD
 *   - Zero-Key Mode: Dynamic Perspective SVG Hong Kong Road Simulator (RHD keep-left lanes,
 *     single/double white lines, bus lanes, HK green overhead gantry sign, speed camera countdown)
 *     + 1-click deep link to exact Google Street View lat/lng/heading
 *   - Includes -150m (early lane selection) & -40m (white-line inspection) quick toggles,
 *     timeline scrubber with camera markers, playback (0.5x-3x), and Gemini AI white-line analyzer.
 */

import { formatDistance } from '../core/routeGeometry.js';
import { buildGoogleStreetViewUrl } from '../services/youtubeAndAiService.js';
import { openExternalUrl } from '../services/transportBridge.js';

export class StreetViewPanel {
  constructor(rootEl, callbacks = {}) {
    this.root = rootEl;
    this.callbacks = callbacks;

    this.route = null;
    this.sampleIdx = 0;
    this.isPlaying = false;
    this.speedMultiplier = 1;
    this.playTimer = null;
    this.dashPhase = 0;

    this.googlePano = null;
    this.googleSvService = null;
    this.svEngine = 'none'; // 'embed_free' | 'js_pano' | 'none'
    this.googleMapsKey = '';
    this.panoImageDate = null;
    this.externalFocus = null; // e.g., when previewing a car park entrance directly
    this.aiAnalysis = null;
    this.aiLoading = false;
    this.lastEmbedKey = '';

    this.renderShell();
  }

  renderShell() {
    this.root.innerHTML = `
      <div class="card-toolbar">
        <div class="toolbar-title">
          <span class="toolbar-dot"></span>
          <span id="svTitleText">Google 真實街景與白線模擬</span>
        </div>
        <div class="toolbar-controls">
          <button id="btnOffset150" class="btn btn-outline btn-xs" type="button" title="退後至轉彎前 150 米預早揀線">-150m</button>
          <button id="btnOffset40" class="btn btn-outline btn-xs" type="button" title="退後至轉彎前 40 米檢視單/雙白線">-40m 白線</button>
          <button id="btnAiAnalyze" class="btn btn-primary btn-xs" type="button">AI 分析</button>
        </div>
      </div>

      <div class="sim-viewport-wrap" id="simViewportWrap">
        <div id="gsvCanvas" class="gsv-canvas" hidden></div>
        <iframe id="gsvEmbedFrame" class="gsv-canvas" style="border:0" loading="eager" referrerpolicy="no-referrer-when-downgrade" allowfullscreen hidden title="Google Maps 360° 真實互動街景"></iframe>
        <svg id="svgRoadStage" class="svg-road-stage" viewBox="0 0 800 380" preserveAspectRatio="xMidYMid slice" aria-label="香港行車線示意參考圖"></svg>

        <!-- Clear No-Key Real Street View Prompt Overlay -->
        <div id="svKeyPrompt" class="sv-key-prompt">
          <div class="sv-key-card">
            <div class="sv-key-title">📍 啟用站內「Google Maps 真實 360° 街景」</div>
            <div class="sv-key-desc">
              目前僅顯示行車線參考示意圖。填入您的 <strong>Google Maps API Key</strong>（Maps Embed API 互動街景<strong>無限免費</strong>）即可在此直接查看真實香港路面、單／雙白線及路牌，或直接按下方跳轉開啟此角度的真實 Google 街景。
            </div>
            <div class="deck-group" style="justify-content:center;margin-top:6px;">
              <button id="btnPromptOpenSettings" class="btn btn-primary btn-xs" type="button">⚙ 填入 Google Maps Key（啟用站內實景）</button>
              <button id="btnPromptJumpGsv" class="btn btn-outline btn-xs" type="button">直接開啟此點 Google 實景 ↗</button>
            </div>
          </div>
        </div>

        <!-- Floating Top HUD (flex stack prevents overlap across all screen widths) -->
        <div class="sim-hud-top">
          <div class="hud-left-stack">
            <div class="hud-sign-card">
              <div class="hud-road-name" id="hudRoadName">請選擇路線開始實景模擬</div>
              <div class="hud-maneuver" id="hudManeuver">輸入起點、分站點與終點即可沿路檢視選線與單雙白線</div>
            </div>
            <div id="hudCameraAlert" class="hud-camera-alert" hidden></div>
          </div>
          <div class="hud-right-stack">
            <div class="hk-speed-sign" id="hudSpeedSign" title="路段參考限速 (km/h)">50</div>
          </div>
        </div>

        <!-- Floating Bottom Lane Diagram & External Real Street View Button -->
        <div class="sim-hud-bottom">
          <div id="hudLaneStrip" class="lane-strip"></div>
          <div class="hud-ext-actions">
            <span id="panoDatePill" class="pano-date-pill" hidden></span>
            <button id="btnOpenRealGsv" class="btn btn-primary btn-xs" type="button">
              開啟真實 Google 街景 ↗
            </button>
          </div>
        </div>
      </div>

      <!-- Playback & Scrubber Deck -->
      <div class="sim-controls-deck">
        <div class="scrubber-row">
          <div class="scrubber-wrap">
            <input id="routeScrubber" class="route-scrubber" type="range" min="0" max="100" value="0" />
            <div id="scrubberTicks" class="scrubber-ticks"></div>
          </div>
          <span id="scrubberReadout" class="scrubber-readout">0 m / 0 m</span>
        </div>

        <div class="deck-btn-row">
          <div class="deck-group">
            <button id="btnPrevKey" class="btn btn-outline btn-xs" type="button">⏮ 上一重點位</button>
            <button id="btnPlayToggle" class="btn btn-primary btn-xs" type="button">▶ 開始模擬駕駛</button>
            <button id="btnNextKey" class="btn btn-outline btn-xs" type="button">下一重點位 ⏭</button>
            <select id="simSpeedSelect" class="speed-select" aria-label="模擬倍速">
              <option value="0.5">0.5x 慢速睇線</option>
              <option value="1" selected>1x 正常</option>
              <option value="2">2x 快速</option>
              <option value="3">3x 極速</option>
            </select>
          </div>
          <div class="deck-group">
            <span id="whiteLineBadge" class="tag tag-safe">虛線可切線</span>
          </div>
        </div>

        <div id="aiResultContainer" hidden></div>
      </div>
    `;

    this.els = {
      svTitleText: this.root.querySelector('#svTitleText'),
      gsvCanvas: this.root.querySelector('#gsvCanvas'),
      gsvEmbedFrame: this.root.querySelector('#gsvEmbedFrame'),
      svgRoadStage: this.root.querySelector('#svgRoadStage'),
      svKeyPrompt: this.root.querySelector('#svKeyPrompt'),
      btnPromptOpenSettings: this.root.querySelector('#btnPromptOpenSettings'),
      btnPromptJumpGsv: this.root.querySelector('#btnPromptJumpGsv'),
      hudRoadName: this.root.querySelector('#hudRoadName'),
      hudManeuver: this.root.querySelector('#hudManeuver'),
      hudSpeedSign: this.root.querySelector('#hudSpeedSign'),
      hudCameraAlert: this.root.querySelector('#hudCameraAlert'),
      hudLaneStrip: this.root.querySelector('#hudLaneStrip'),
      panoDatePill: this.root.querySelector('#panoDatePill'),
      routeScrubber: this.root.querySelector('#routeScrubber'),
      scrubberTicks: this.root.querySelector('#scrubberTicks'),
      scrubberReadout: this.root.querySelector('#scrubberReadout'),
      btnPlayToggle: this.root.querySelector('#btnPlayToggle'),
      btnPrevKey: this.root.querySelector('#btnPrevKey'),
      btnNextKey: this.root.querySelector('#btnNextKey'),
      btnOffset150: this.root.querySelector('#btnOffset150'),
      btnOffset40: this.root.querySelector('#btnOffset40'),
      btnAiAnalyze: this.root.querySelector('#btnAiAnalyze'),
      btnOpenRealGsv: this.root.querySelector('#btnOpenRealGsv'),
      simSpeedSelect: this.root.querySelector('#simSpeedSelect'),
      whiteLineBadge: this.root.querySelector('#whiteLineBadge'),
      aiResultContainer: this.root.querySelector('#aiResultContainer')
    };

    this.bindEvents();
  }

  bindEvents() {
    this.els.btnPlayToggle.addEventListener('click', () => this.togglePlay());
    this.els.simSpeedSelect.addEventListener('change', (e) => {
      this.speedMultiplier = Number(e.target.value) || 1;
      if (this.isPlaying) {
        this.stopPlay();
        this.startPlay();
      }
    });

    this.els.routeScrubber.addEventListener('input', (e) => {
      this.externalFocus = null;
      this.stopPlay();
      this.jumpToSample(Number(e.target.value));
    });

    this.els.btnPrevKey.addEventListener('click', () => this.jumpRelativeInspection(-1));
    this.els.btnNextKey.addEventListener('click', () => this.jumpRelativeInspection(1));
    this.els.btnOffset150.addEventListener('click', () => this.applyPreManeuverOffset(-150));
    this.els.btnOffset40.addEventListener('click', () => this.applyPreManeuverOffset(-40));

    this.els.btnOpenRealGsv.addEventListener('click', () => {
      const pose = this.getCurrentPose();
      if (!pose) return;
      openExternalUrl(buildGoogleStreetViewUrl(pose.lat, pose.lng, pose.heading));
    });

    this.els.btnPromptJumpGsv.addEventListener('click', () => {
      const pose = this.getCurrentPose();
      if (!pose) return;
      openExternalUrl(buildGoogleStreetViewUrl(pose.lat, pose.lng, pose.heading));
    });

    this.els.btnPromptOpenSettings.addEventListener('click', () => {
      this.callbacks.onOpenSettings?.();
    });

    this.els.btnAiAnalyze.addEventListener('click', () => {
      const insp = this.getNearestInspectionPoint();
      if (insp) this.callbacks.onRequestAiAnalysis?.(insp);
    });
  }

  /**
   * Enable Unlimited Free Google Maps Embed API 360° Street View (iframe).
   */
  enableGoogleEmbedStreetView(apiKey) {
    if (!apiKey || !apiKey.trim()) return false;
    this.googleMapsKey = apiKey.trim();
    this.svEngine = 'embed_free';
    this.lastEmbedKey = '';
    this.els.gsvCanvas.hidden = true;
    this.els.gsvEmbedFrame.hidden = false;
    this.els.svgRoadStage.style.display = 'none';
    this.els.svKeyPrompt.hidden = true;
    this.els.svTitleText.textContent = 'Google 360° 真實街景（Embed 無限免費）';
    this.updateView();
    return true;
  }

  /**
   * Enable Smooth Dynamic Google Maps JS StreetViewPanorama (10,000 free/month).
   */
  enableGoogleStreetView() {
    if (typeof window === 'undefined' || !window.google?.maps) return false;
    if (!this.googlePano) {
      this.googleSvService = new window.google.maps.StreetViewService();
      this.googlePano = new window.google.maps.StreetViewPanorama(this.els.gsvCanvas, {
        pov: { heading: 0, pitch: -4 },
        zoom: 1,
        addressControl: false,
        fullscreenControl: false,
        motionTracking: false,
        showRoadLabels: true
      });
    }
    this.svEngine = 'js_pano';
    this.els.gsvEmbedFrame.hidden = true;
    this.els.gsvCanvas.hidden = false;
    this.els.svgRoadStage.style.display = 'none';
    this.els.svKeyPrompt.hidden = true;
    this.els.svTitleText.textContent = 'Google 360° 真實動態街景';
    this.updateView();
    return true;
  }

  disableGoogleStreetView() {
    this.svEngine = 'none';
    this.googleMapsKey = '';
    this.els.gsvCanvas.hidden = true;
    this.els.gsvEmbedFrame.hidden = true;
    this.els.gsvEmbedFrame.src = 'about:blank';
    this.els.svgRoadStage.style.display = 'block';
    this.els.svKeyPrompt.hidden = false;
    this.els.svTitleText.textContent = '行車線示意圖（待啟用 Google 真實街景）';
    this.updateView();
  }

  resize() {
    if (this.svEngine === 'js_pano' && this.googlePano && window.google?.maps) {
      window.google.maps.event.trigger(this.googlePano, 'resize');
    }
  }

  setRoute(route) {
    this.stopPlay();
    this.route = route;
    this.sampleIdx = 0;
    this.externalFocus = null;
    this.aiAnalysis = null;
    this.els.aiResultContainer.hidden = true;

    const maxIdx = Math.max(0, (route?.resampled?.length || 1) - 1);
    this.els.routeScrubber.max = String(maxIdx);
    this.els.routeScrubber.value = '0';

    this.renderCameraTicks();
    this.updateView();
  }

  renderCameraTicks() {
    const el = this.els.scrubberTicks;
    el.innerHTML = '';
    if (!this.route || !this.route.resampled?.length) return;
    const totalDist = Math.max(1, this.route.resampled[this.route.resampled.length - 1].distM);
    (this.route.matchedCameras || []).forEach((cam) => {
      const pct = Math.max(1, Math.min(99, (cam.routeDistM / totalDist) * 100));
      const dot = document.createElement('span');
      dot.className = `scrubber-tick ${cam.type === 'speed' ? 'tick-speed' : 'tick-redlight'}`;
      dot.style.left = `${pct}%`;
      dot.title = `${cam.type === 'speed' ? '偵速相機' : '衝紅燈相機'} (${formatDistance(cam.routeDistM)})`;
      el.appendChild(dot);
    });
  }

  jumpToSample(idx) {
    if (!this.route?.resampled?.length) return;
    this.externalFocus = null;
    this.els.aiResultContainer.hidden = true;
    this.sampleIdx = Math.max(0, Math.min(this.route.resampled.length - 1, idx));
    this.els.routeScrubber.value = String(this.sampleIdx);
    this.updateView();
  }

  focusCustomLocation({ lat, lng, heading = 0, title, subtitle }) {
    this.stopPlay();
    this.els.aiResultContainer.hidden = true;
    this.externalFocus = { lat, lng, heading, title, subtitle };
    this.updateView();
  }

  getCurrentPose() {
    if (this.externalFocus) return this.externalFocus;
    if (!this.route?.resampled?.length) return null;
    return this.route.resampled[this.sampleIdx] || this.route.resampled[0];
  }

  getNearestInspectionPoint() {
    if (!this.route?.inspectionPoints?.length) return null;
    const curDist = this.route.resampled[this.sampleIdx]?.distM || 0;
    let best = this.route.inspectionPoints[0];
    let bestDelta = Infinity;
    for (const pt of this.route.inspectionPoints) {
      const d = Math.abs(pt.stepDistM - curDist);
      if (d < bestDelta) {
        bestDelta = d;
        best = pt;
      }
    }
    return best;
  }

  jumpRelativeInspection(dir) {
    if (!this.route?.inspectionPoints?.length) return;
    this.stopPlay();
    const curDist = this.route.resampled[this.sampleIdx]?.distM || 0;
    const pts = this.route.inspectionPoints;
    let target = null;
    if (dir > 0) {
      target = pts.find((p) => (p.views.close40m?.distM ?? p.stepDistM) > curDist + 25) || pts[pts.length - 1];
    } else {
      for (let i = pts.length - 1; i >= 0; i--) {
        if ((pts[i].views.close40m?.distM ?? pts[i].stepDistM) < curDist - 25) {
          target = pts[i];
          break;
        }
      }
      target = target || pts[0];
    }
    if (target) {
      const view = target.views.close40m || target.views.junction0m;
      this.jumpToSample(view.sampleIndex);
    }
  }

  applyPreManeuverOffset(offsetM) {
    const insp = this.getNearestInspectionPoint();
    if (!insp) return;
    this.stopPlay();
    const view = offsetM <= -100 ? insp.views.early150m : insp.views.close40m;
    if (view) this.jumpToSample(view.sampleIndex);
  }

  togglePlay() {
    if (this.isPlaying) this.stopPlay();
    else this.startPlay();
  }

  startPlay() {
    if (!this.route?.resampled?.length) return;
    this.externalFocus = null;
    if (this.sampleIdx >= this.route.resampled.length - 1) this.sampleIdx = 0;
    this.isPlaying = true;
    this.els.btnPlayToggle.textContent = '⏸ 暫停模擬';
    const baseMs = this.svEngine === 'embed_free' ? 2200 : this.svEngine === 'js_pano' ? 850 : 280;
    const intervalMs = Math.max(120, Math.round(baseMs / this.speedMultiplier));
    const stepJump = this.svEngine === 'embed_free' ? 4 : this.svEngine === 'js_pano' ? 2 : 1;

    this.playTimer = setInterval(() => {
      this.dashPhase = (this.dashPhase + 18) % 60;
      if (this.sampleIdx + stepJump >= this.route.resampled.length) {
        this.jumpToSample(this.route.resampled.length - 1);
        this.stopPlay();
        return;
      }
      this.jumpToSample(this.sampleIdx + stepJump);
    }, intervalMs);
  }

  stopPlay() {
    this.isPlaying = false;
    if (this.playTimer) {
      clearInterval(this.playTimer);
      this.playTimer = null;
    }
    if (this.els?.btnPlayToggle) {
      this.els.btnPlayToggle.textContent = '▶ 開始模擬駕駛';
    }
  }

  setAiAnalysisState({ loading = false, result = null }) {
    this.aiLoading = loading;
    this.aiAnalysis = result;
    const box = this.els.aiResultContainer;
    if (loading) {
      box.hidden = false;
      box.innerHTML = `<div class="ai-result-box"><strong>正在分析當前路口實景單／雙白線與行車線…</strong></div>`;
      return;
    }
    if (!result) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const modeLabel = result.mode === 'gemini_vision' ? 'Gemini 視覺實景讀圖' : '香港道路規則＋OSM 結構化分析';
    box.innerHTML = `
      <div class="ai-result-box">
        <div class="ai-result-header">
          <span>🧭 路口白線與選線戰術建議（${modeLabel}）</span>
          <button type="button" class="btn btn-outline btn-xs" id="btnDismissAi">收合</button>
        </div>
        <div><strong>建議行車線：</strong>${escapeHtml(result.recommendedLane)}（共 ${result.laneCount} 線）</div>
        <div><strong>標線提醒：</strong>${escapeHtml(result.markingDetails)}</div>
        <div><strong>切線建議：</strong>${escapeHtml(result.actionTip)}</div>
        <div><strong>相機／車速：</strong>${escapeHtml(result.cameraNote)}</div>
      </div>
    `;
    box.querySelector('#btnDismissAi')?.addEventListener('click', () => {
      box.hidden = true;
    });
  }

  updateView() {
    const pose = this.getCurrentPose();
    if (!pose) return;

    // Car Park Entrance Preview Override
    if (this.externalFocus) {
      this.els.hudRoadName.textContent = `🅿️ ${this.externalFocus.title}`;
      this.els.hudManeuver.textContent = this.externalFocus.subtitle || '停車場入口位置實景預覽';
      this.els.hudSpeedSign.textContent = '30';
      this.els.hudCameraAlert.hidden = true;
      this.els.whiteLineBadge.className = 'tag tag-info';
      this.els.whiteLineBadge.textContent = '停車場入口檢視';
      this.els.hudLaneStrip.innerHTML = `
        <div class="lane-box is-recommended"><span class="lane-arrow">↙</span><span class="lane-name">靠左入閘</span></div>
        <div class="lane-divider lane-divider-single"></div>
        <div class="lane-box"><span class="lane-arrow">↑</span><span class="lane-name">直行主線</span></div>
      `;
      this.renderSvgRoad({
        roadName: this.externalFocus.title,
        instruction: '靠左慢駛進入停車場閘口',
        speedLimit: 30,
        guidance: {
          laneCount: 2,
          lanes: [
            { label: '慢線（入閘）', arrows: ['left'], recommended: true },
            { label: '直行線', arrows: ['through'], recommended: false }
          ],
          dividers: ['single_white']
        },
        upcomingCamera: null
      });
      this.syncRealStreetView(pose.lat, pose.lng, pose.heading);
      this.callbacks.onPoseChange?.(pose, false);
      return;
    }

    const totalDist = this.route.resampled[this.route.resampled.length - 1].distM;
    this.els.scrubberReadout.textContent = `${formatDistance(pose.distM)} / ${formatDistance(totalDist)}`;

    // Find current/upcoming inspection point & camera
    const upcomingInsp =
      this.route.inspectionPoints.find((p) => p.stepDistM >= pose.distM - 30) ||
      this.route.inspectionPoints[this.route.inspectionPoints.length - 1];

    const distToTurn = upcomingInsp ? Math.max(0, upcomingInsp.stepDistM - pose.distM) : 0;
    const guidance = upcomingInsp?.guidance || {
      laneCount: 2,
      lanes: [
        { label: '慢線（左）', arrows: ['through'], recommended: true },
        { label: '快線（右）', arrows: ['through'], recommended: false }
      ],
      dividers: ['dashed'],
      whiteLineAlert: { level: 'safe', badge: '虛線可切線', detail: '靠左行駛，保持安全車距。' }
    };

    const upcomingCamera = (this.route.matchedCameras || []).find(
      (c) => c.routeDistM >= pose.distM - 15 && c.routeDistM - pose.distM <= 350
    );

    // Update Top HUD
    const roadLabel = upcomingInsp?.roadName || this.route.summary || '香港行車路段';
    this.els.hudRoadName.textContent = roadLabel;
    this.els.hudManeuver.textContent = upcomingInsp
      ? `${distToTurn > 15 ? `前方 ${formatDistance(distToTurn)}：` : ''}${upcomingInsp.title}`
      : '沿主線前行前往目的地';
    this.els.hudSpeedSign.textContent = String(upcomingCamera?.speedLimit || upcomingInsp?.speedLimit || 50);

    // Camera Warning Banner
    if (upcomingCamera) {
      const camDist = Math.max(0, upcomingCamera.routeDistM - pose.distM);
      const camTypeTxt =
        upcomingCamera.type === 'speed'
          ? `📸 前方 ${camDist}m 偵速攝影機（限速 ${upcomingCamera.speedLimit} km/h）`
          : `🚦 前方 ${camDist}m 衝紅燈攝影機路口`;
      this.els.hudCameraAlert.textContent = `${camTypeTxt}・${upcomingCamera.roadName}`;
      this.els.hudCameraAlert.hidden = false;
    } else {
      this.els.hudCameraAlert.hidden = true;
    }

    // White-Line Alert Tag
    const wl = guidance.whiteLineAlert;
    this.els.whiteLineBadge.className = `tag tag-${wl.level}`;
    this.els.whiteLineBadge.textContent = wl.badge;
    this.els.whiteLineBadge.title = wl.detail;

    // Lane Guidance Strip HUD
    this.renderLaneStripHud(guidance);

    // Update Visual Stage (Real Google Street View Embed / JS Pano OR Schematic Reference)
    if (this.svEngine !== 'none') {
      this.syncRealStreetView(pose.lat, pose.lng, pose.heading);
    } else {
      this.renderSvgRoad({
        roadName: roadLabel,
        instruction: upcomingInsp?.title || '沿主線靠左行駛',
        distToTurn,
        speedLimit: upcomingCamera?.speedLimit || upcomingInsp?.speedLimit || 50,
        guidance,
        upcomingCamera,
        curDistM: pose.distM
      });
    }

    this.callbacks.onPoseChange?.(pose, this.isPlaying);
  }

  syncRealStreetView(lat, lng, heading) {
    if (this.svEngine === 'embed_free' && this.googleMapsKey) {
      const embedKey = `${lat.toFixed(5)},${lng.toFixed(5)},${Math.round((heading || 0) / 5) * 5}`;
      if (embedKey !== this.lastEmbedKey) {
        this.lastEmbedKey = embedKey;
        this.els.gsvEmbedFrame.src =
          `https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(this.googleMapsKey)}` +
          `&location=${lat.toFixed(6)},${lng.toFixed(6)}&heading=${Math.round(heading || 0)}&pitch=-4&fov=90`;
      }
      return;
    }
    if (this.svEngine === 'js_pano') {
      this.syncGooglePanorama(lat, lng, heading);
    }
  }

  renderLaneStripHud(guidance) {
    const parts = [];
    guidance.lanes.forEach((lane, idx) => {
      const arrowSym = formatArrowSymbol(lane.arrows);
      const cls = ['lane-box'];
      if (lane.recommended) cls.push('is-recommended');
      if (lane.isBusLane) cls.push('is-bus');
      parts.push(`
        <div class="${cls.join(' ')}" title="${escapeHtml(lane.label)}">
          <span class="lane-arrow">${arrowSym}</span>
          <span class="lane-name">${escapeHtml(lane.isBusLane ? '巴士線' : lane.label)}</span>
        </div>
      `);
      if (idx < guidance.dividers.length) {
        const dType = guidance.dividers[idx];
        const dCls =
          dType === 'double_white'
            ? 'lane-divider-double'
            : dType === 'single_white'
              ? 'lane-divider-single'
              : 'lane-divider-dashed';
        parts.push(`<div class="lane-divider ${dCls}" title="${dType === 'double_white' ? '雙白線禁切線' : dType === 'single_white' ? '單白實線' : '虛線'}"></div>`);
      }
    });
    this.els.hudLaneStrip.innerHTML = parts.join('');
  }

  syncGooglePanorama(lat, lng, heading) {
    if (!this.googlePano || !this.googleSvService) return;
    const loc = { lat, lng };
    this.googleSvService.getPanorama({ location: loc, radius: 65, preference: 'nearest' }, (data, status) => {
      if (status === 'OK' && data?.location?.pano) {
        this.googlePano.setPano(data.location.pano);
        this.googlePano.setPov({ heading: heading || 0, pitch: -4 });
        if (data.imageDate) {
          this.els.panoDatePill.textContent = `Google 實景拍攝：${data.imageDate}`;
          this.els.panoDatePill.hidden = false;
        }
      } else {
        this.googlePano.setPosition(loc);
        this.googlePano.setPov({ heading: heading || 0, pitch: -4 });
      }
    });
  }

  /**
   * Render high-clarity First-Person Hong Kong Perspective Road & White-Line SVG Simulator.
   * Accurately visualizes lane count, single/double white lines, bus lane, recommended corridor,
   * HK green highway overhead gantry sign, and approaching speed/red-light camera.
   */
  renderSvgRoad({ roadName, instruction, distToTurn = 0, guidance, upcomingCamera, curDistM = 0 }) {
    const svg = this.els.svgRoadStage;
    const n = Math.max(2, guidance.laneCount || 3);
    const horizonY = 148;
    const roadBottomY = 380;
    const topLeftX = 335;
    const topRightX = 465;
    const botLeftX = 48;
    const botRightX = 752;

    const topSpan = topRightX - topLeftX;
    const botSpan = botRightX - botLeftX;

    // Build recommended lane highlights
    const lanePolys = guidance.lanes
      .map((lane, i) => {
        const tl = topLeftX + (topSpan * i) / n;
        const tr = topLeftX + (topSpan * (i + 1)) / n;
        const bl = botLeftX + (botSpan * i) / n;
        const br = botLeftX + (botSpan * (i + 1)) / n;
        const midBotX = (bl + br) / 2;
        const midTopX = (tl + tr) / 2;
        const arrowX = midTopX + (midBotX - midTopX) * 0.62;
        const arrowY = horizonY + (roadBottomY - horizonY) * 0.62;

        let fill = 'transparent';
        if (lane.recommended) fill = 'rgba(16, 185, 129, 0.28)';
        else if (lane.isBusLane) fill = 'rgba(245, 158, 11, 0.22)';

        const arrowChar = formatArrowSymbol(lane.arrows);
        return `
          <polygon points="${tl},${horizonY} ${tr},${horizonY} ${br},${roadBottomY} ${bl},${roadBottomY}" fill="${fill}" />
          <text x="${arrowX}" y="${arrowY}" text-anchor="middle" fill="${lane.recommended ? '#6ee7b7' : 'rgba(255,255,255,0.72)'}" font-size="30" font-weight="800" font-family="Inter, sans-serif">${arrowChar}</text>
          ${lane.isBusLane ? `<text x="${arrowX}" y="${arrowY + 26}" text-anchor="middle" fill="#fde68a" font-size="11" font-weight="700">BUS 巴士線</text>` : ''}
        `;
      })
      .join('');

    // Build lane dividers (dashed / single solid white / double solid white!)
    const dividerEls = (guidance.dividers || [])
      .map((type, dIdx) => {
        const frac = (dIdx + 1) / n;
        const tx = topLeftX + topSpan * frac;
        const bx = botLeftX + botSpan * frac;
        if (type === 'double_white') {
          return `
            <line x1="${tx - 2.2}" y1="${horizonY}" x2="${bx - 5.5}" y2="${roadBottomY}" stroke="#ffffff" stroke-width="3.2" />
            <line x1="${tx + 2.2}" y1="${horizonY}" x2="${bx + 5.5}" y2="${roadBottomY}" stroke="#ffffff" stroke-width="3.2" />
            <line x1="${tx}" y1="${horizonY}" x2="${bx}" y2="${roadBottomY}" stroke="#ef4444" stroke-width="1.4" stroke-dasharray="6,6" opacity="0.7" />
          `;
        }
        if (type === 'single_white') {
          return `
            <line x1="${tx}" y1="${horizonY}" x2="${bx}" y2="${roadBottomY}" stroke="#ffffff" stroke-width="4" />
            <line x1="${tx}" y1="${horizonY}" x2="${bx}" y2="${roadBottomY}" stroke="#f59e0b" stroke-width="1.4" opacity="0.55" />
          `;
        }
        return `
          <line x1="${tx}" y1="${horizonY}" x2="${bx}" y2="${roadBottomY}" stroke="rgba(255,255,255,0.88)" stroke-width="3" stroke-dasharray="18,16" stroke-dashoffset="-${this.dashPhase}" />
        `;
      })
      .join('');

    // Approaching Camera Roadside Pole Graphic
    let cameraSvg = '';
    if (upcomingCamera) {
      const dist = Math.max(0, upcomingCamera.routeDistM - curDistM);
      const proximity = Math.max(0.15, Math.min(1, 1 - dist / 350));
      const cx = topRightX + 18 + (botRightX - topRightX) * proximity * 0.48;
      const cy = horizonY + (roadBottomY - horizonY) * proximity * 0.42;
      const hPole = 38 + proximity * 45;
      const boxColor = upcomingCamera.type === 'speed' ? '#f97316' : '#dc2626';
      cameraSvg = `
        <g>
          <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - hPole}" stroke="#475569" stroke-width="4" />
          <rect x="${cx - 14}" y="${cy - hPole - 18}" width="28" height="22" rx="3" fill="${boxColor}" stroke="#ffffff" stroke-width="2" />
          <circle cx="${cx}" cy="${cy - hPole - 7}" r="5" fill="#0f172a" stroke="#fff" stroke-width="1.5" />
        </g>
      `;
    }

    const shortTitle = escapeHtml((roadName || '香港幹道').slice(0, 22));
    const shortSub = escapeHtml((distToTurn > 10 ? `${formatDistance(distToTurn)} ・ ` : '') + (instruction || '').slice(0, 26));

    svg.innerHTML = `
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#93c5fd" />
          <stop offset="65%" stop-color="#dbeafe" />
          <stop offset="100%" stop-color="#e2e8f0" />
        </linearGradient>
        <linearGradient id="asphaltGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#334155" />
          <stop offset="100%" stop-color="#1e293b" />
        </linearGradient>
      </defs>

      <!-- Sky & Hong Kong Skyline Silhouette -->
      <rect x="0" y="0" width="800" height="${horizonY}" fill="url(#skyGrad)" />
      <path d="M0,${horizonY} L0,118 Q90,90 190,112 Q280,82 370,118 L440,108 Q560,72 670,105 L800,98 L800,${horizonY} Z" fill="#cbd5e1" opacity="0.65" />
      <rect x="70" y="96" width="24" height="52" fill="#94a3b8" opacity="0.5" />
      <rect x="102" y="80" width="20" height="68" fill="#64748b" opacity="0.45" />
      <rect x="640" y="88" width="26" height="60" fill="#64748b" opacity="0.45" />
      <rect x="674" y="102" width="32" height="46" fill="#94a3b8" opacity="0.5" />

      <!-- Ground Shoulders -->
      <rect x="0" y="${horizonY}" width="800" height="${roadBottomY - horizonY}" fill="#64748b" />

      <!-- Asphalt Roadway -->
      <polygon points="${topLeftX},${horizonY} ${topRightX},${horizonY} ${botRightX},${roadBottomY} ${botLeftX},${roadBottomY}" fill="url(#asphaltGrad)" />

      <!-- Road Outer Edge Lines (HK Yellow/White Kerb Edges) -->
      <line x1="${topLeftX}" y1="${horizonY}" x2="${botLeftX}" y2="${roadBottomY}" stroke="#fbbf24" stroke-width="4" />
      <line x1="${topRightX}" y1="${horizonY}" x2="${botRightX}" y2="${roadBottomY}" stroke="#ffffff" stroke-width="4" />

      <!-- Lanes & Arrows -->
      ${lanePolys}

      <!-- Lane Dividers (Single / Double White Lines & Dashed Lines) -->
      ${dividerEls}

      <!-- Hong Kong Green Highway Overhead Gantry Sign -->
      <g opacity="0.96">
        <line x1="210" y1="${horizonY + 12}" x2="210" y2="96" stroke="#475569" stroke-width="5" />
        <line x1="590" y1="${horizonY + 12}" x2="590" y2="96" stroke="#475569" stroke-width="5" />
        <line x1="205" y1="106" x2="595" y2="106" stroke="#64748b" stroke-width="4" />
        <rect x="260" y="84" width="280" height="48" rx="6" fill="#047857" stroke="#ffffff" stroke-width="2.5" />
        <text x="400" y="104" text-anchor="middle" fill="#ffffff" font-size="13.5" font-weight="700" font-family="Noto Sans TC, Inter, sans-serif">${shortTitle}</text>
        <text x="400" y="122" text-anchor="middle" fill="#d1fae5" font-size="10.5" font-weight="500" font-family="Noto Sans TC, Inter, sans-serif">${shortSub}</text>
      </g>

      ${cameraSvg}
    `;
  }
}

function formatArrowSymbol(arrows) {
  if (!Array.isArray(arrows) || arrows.length === 0) return '↑';
  const map = {
    left: '↰',
    slight_left: '↖',
    through: '↑',
    slight_right: '↗',
    right: '↱',
    reverse: '↶'
  };
  return arrows.map((a) => map[a] || '↑').slice(0, 2).join('');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
