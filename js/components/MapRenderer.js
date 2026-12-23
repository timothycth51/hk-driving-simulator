/**
 * Dual-Engine Interactive Map Renderer:
 *   - Engine A: Google Maps JS API (when Google Maps API Key is active)
 *   - Engine B: Zero-dependency Slippy-Tile (CartoDB Voyager / OSM) + Offline HK Vector Coastline Canvas Map
 *
 * Supports mouse drag, wheel zoom, touch drag & pinch zoom, clickable route scrubbing,
 * speed/red-light camera pins, car park pins, live POV directional cone, and seamless fold/unfold resize.
 */

const TILE_SIZE = 256;

// Simplified Hong Kong landmass silhouettes for crisp offline vector rendering
const HK_VECTOR_POLYGONS = [
  // Hong Kong Island
  [
    [22.285, 114.118], [22.288, 114.155], [22.286, 114.192], [22.292, 114.215],
    [22.275, 114.252], [22.248, 114.255], [22.222, 114.230], [22.215, 114.195],
    [22.242, 114.165], [22.256, 114.132], [22.275, 114.115]
  ],
  // Kowloon + New Territories Peninsula
  [
    [22.305, 114.158], [22.293, 114.168], [22.295, 114.185], [22.305, 114.205],
    [22.300, 114.238], [22.288, 114.272], [22.318, 114.285], [22.370, 114.290],
    [22.445, 114.275], [22.515, 114.225], [22.535, 114.120], [22.495, 114.010],
    [22.425, 113.940], [22.365, 113.960], [22.362, 114.060], [22.350, 114.125],
    [22.320, 114.148]
  ],
  // Lantau Island
  [
    [22.318, 113.918], [22.338, 114.022], [22.295, 114.048], [22.245, 113.998],
    [22.215, 113.905], [22.238, 113.842], [22.295, 113.868]
  ],
  // Tsing Yi
  [
    [22.362, 114.088], [22.360, 114.110], [22.336, 114.112], [22.335, 114.088]
  ]
];

function latLngToWorld(lat, lng, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clamped = Math.max(-0.9999, Math.min(0.9999, sinLat));
  const y = (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldToLatLng(x, y, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

export class MapRenderer {
  constructor(containerEl, callbacks = {}) {
    this.container = containerEl;
    this.callbacks = callbacks;
    this.mode = 'canvas';
    this.googleMap = null;
    this.googleOverlays = [];
    this.googleCarMarker = null;

    // Canvas map state
    this.center = { lat: 22.328, lng: 114.175 };
    this.zoom = 12.2;
    this.tileCache = new Map();
    this.dragging = false;
    this.lastPointer = null;
    this.pinchStartDist = null;
    this.pinchStartZoom = null;
    this.movedDuringDrag = false;

    // Render data
    this.routes = [];
    this.activeRouteIndex = 0;
    this.cameras = [];
    this.carparks = [];
    this.stops = [];
    this.carPose = null; // { lat, lng, heading }

    this.initCanvasEngine();
    this.setupResizeObserver();
  }

  initCanvasEngine() {
    this.container.innerHTML = '';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'map-canvas';
    this.container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.mode = 'canvas';
    this.bindCanvasEvents();
    this.resize();
  }

  enableGoogleMaps() {
    if (typeof window === 'undefined' || !window.google?.maps) return false;
    if (this.mode === 'google' && this.googleMap) return true;

    this.container.innerHTML = '';
    const mapDiv = document.createElement('div');
    mapDiv.style.width = '100%';
    mapDiv.style.height = '100%';
    this.container.appendChild(mapDiv);

    this.googleMap = new window.google.maps.Map(mapDiv, {
      center: this.center,
      zoom: Math.round(this.zoom),
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      gestureHandling: 'greedy'
    });
    this.mode = 'google';
    this.syncGoogleOverlays();
    return true;
  }

  setupResizeObserver() {
    if (typeof ResizeObserver === 'undefined') return;
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(this.container);
  }

  resize() {
    if (this.mode === 'google' && this.googleMap && window.google?.maps) {
      window.google.maps.event.trigger(this.googleMap, 'resize');
      return;
    }
    if (!this.canvas) return;
    const rect = this.container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(100, Math.floor(rect.width));
    const h = Math.max(100, Math.floor(rect.height));
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this.viewW = w;
    this.viewH = h;
    this.renderCanvas();
  }

  setData({ routes = [], activeRouteIndex = 0, cameras = [], carparks = [], stops = [], carPose = null }) {
    this.routes = routes;
    this.activeRouteIndex = activeRouteIndex;
    this.cameras = cameras;
    this.carparks = carparks;
    this.stops = stops;
    this.carPose = carPose;

    if (this.mode === 'google') {
      this.syncGoogleOverlays();
    } else {
      this.renderCanvas();
    }
  }

  updateCarPose(pose, panIfNeeded = false) {
    this.carPose = pose;
    if (this.mode === 'google' && this.googleMap) {
      this.updateGoogleCarMarker();
      if (panIfNeeded && pose) this.googleMap.panTo({ lat: pose.lat, lng: pose.lng });
      return;
    }
    if (panIfNeeded && pose && this.viewW) {
      const pt = this.latLngToScreen(pose.lat, pose.lng);
      if (pt.x < 40 || pt.x > this.viewW - 40 || pt.y < 40 || pt.y > this.viewH - 40) {
        this.center = { lat: pose.lat, lng: pose.lng };
      }
    }
    this.renderCanvas();
  }

  fitToActiveRoute() {
    const active = this.routes[this.activeRouteIndex];
    const pts = active?.resampled || active?.path || [];
    if (!pts.length) return;

    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    for (const p of pts) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lng < minLng) minLng = p.lng;
      if (p.lng > maxLng) maxLng = p.lng;
    }
    for (const cp of this.carparks.slice(0, 4)) {
      if (cp.lat < minLat) minLat = cp.lat;
      if (cp.lat > maxLat) maxLat = cp.lat;
      if (cp.lng < minLng) minLng = cp.lng;
      if (cp.lng > maxLng) maxLng = cp.lng;
    }

    if (this.mode === 'google' && this.googleMap && window.google?.maps) {
      const bounds = new window.google.maps.LatLngBounds(
        { lat: minLat, lng: minLng },
        { lat: maxLat, lng: maxLng }
      );
      this.googleMap.fitBounds(bounds, 44);
      return;
    }

    this.center = { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 };
    const w = Math.max(200, (this.viewW || 500) - 70);
    const h = Math.max(160, (this.viewH || 360) - 70);
    for (let z = 16; z >= 10; z -= 0.25) {
      const nw = latLngToWorld(maxLat, minLng, z);
      const se = latLngToWorld(minLat, maxLng, z);
      if (Math.abs(se.x - nw.x) <= w && Math.abs(se.y - nw.y) <= h) {
        this.zoom = Math.min(15.5, z);
        break;
      }
    }
    this.renderCanvas();
  }

  zoomBy(delta) {
    if (this.mode === 'google' && this.googleMap) {
      this.googleMap.setZoom((this.googleMap.getZoom() || 13) + Math.sign(delta));
      return;
    }
    this.zoom = Math.max(10, Math.min(17.5, this.zoom + delta));
    this.renderCanvas();
  }

  focusPoint(lat, lng, targetZoom = 15.5) {
    if (this.mode === 'google' && this.googleMap) {
      this.googleMap.panTo({ lat, lng });
      this.googleMap.setZoom(Math.round(targetZoom));
      return;
    }
    this.center = { lat, lng };
    this.zoom = Math.max(this.zoom, targetZoom);
    this.renderCanvas();
  }

  // ---- Google Maps Overlays ----
  syncGoogleOverlays() {
    if (!this.googleMap || !window.google?.maps) return;
    this.googleOverlays.forEach((o) => o.setMap(null));
    this.googleOverlays = [];

    // Draw inactive routes first, active route on top
    this.routes.forEach((r, idx) => {
      if (idx === this.activeRouteIndex) return;
      const poly = new window.google.maps.Polyline({
        path: r.path,
        strokeColor: '#94a3b8',
        strokeOpacity: 0.75,
        strokeWeight: 5,
        zIndex: 1,
        map: this.googleMap
      });
      poly.addListener('click', () => this.callbacks.onSelectRoute?.(idx));
      this.googleOverlays.push(poly);
    });

    const active = this.routes[this.activeRouteIndex];
    if (active) {
      const poly = new window.google.maps.Polyline({
        path: active.path,
        strokeColor: '#047857',
        strokeOpacity: 0.95,
        strokeWeight: 6,
        zIndex: 3,
        map: this.googleMap
      });
      poly.addListener('click', (e) => {
        if (e.latLng) this.callbacks.onClickLatLng?.({ lat: e.latLng.lat(), lng: e.latLng.lng() });
      });
      this.googleOverlays.push(poly);
    }

    // Cameras
    this.cameras.forEach((cam) => {
      const marker = new window.google.maps.Marker({
        position: { lat: cam.lat, lng: cam.lng },
        map: this.googleMap,
        title: `${cam.type === 'speed' ? '偵速相機' : '衝紅燈相機'}：${cam.roadName}`,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: 7,
          fillColor: cam.type === 'speed' ? '#dc2626' : '#d97706',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2
        }
      });
      marker.addListener('click', () => this.callbacks.onClickCamera?.(cam));
      this.googleOverlays.push(marker);
    });

    // Carparks
    this.carparks.forEach((cp) => {
      const marker = new window.google.maps.Marker({
        position: { lat: cp.lat, lng: cp.lng },
        map: this.googleMap,
        label: { text: 'P', color: '#fff', fontWeight: '700', fontSize: '11px' },
        title: `${cp.name}（${cp.vacancy !== null ? `餘 ${cp.vacancy} 位` : '時租場'}）`,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: 10,
          fillColor: '#0284c7',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2
        }
      });
      marker.addListener('click', () => this.callbacks.onClickCarpark?.(cp));
      this.googleOverlays.push(marker);
    });

    this.updateGoogleCarMarker();
  }

  updateGoogleCarMarker() {
    if (!this.googleMap || !window.google?.maps || !this.carPose) return;
    if (this.googleCarMarker) this.googleCarMarker.setMap(null);
    this.googleCarMarker = new window.google.maps.Marker({
      position: { lat: this.carPose.lat, lng: this.carPose.lng },
      map: this.googleMap,
      zIndex: 20,
      icon: {
        path: window.google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
        scale: 6,
        rotation: this.carPose.heading || 0,
        fillColor: '#0f172a',
        fillOpacity: 1,
        strokeColor: '#34d399',
        strokeWeight: 2
      }
    });
  }

  // ---- Zero-Dependency Slippy Tile + Offline HK Vector Canvas Map ----
  latLngToScreen(lat, lng) {
    const cWorld = latLngToWorld(this.center.lat, this.center.lng, this.zoom);
    const pWorld = latLngToWorld(lat, lng, this.zoom);
    return {
      x: this.viewW / 2 + (pWorld.x - cWorld.x),
      y: this.viewH / 2 + (pWorld.y - cWorld.y)
    };
  }

  screenToLatLng(sx, sy) {
    const cWorld = latLngToWorld(this.center.lat, this.center.lng, this.zoom);
    const wx = cWorld.x + (sx - this.viewW / 2);
    const wy = cWorld.y + (sy - this.viewH / 2);
    return worldToLatLng(wx, wy, this.zoom);
  }

  getTile(z, x, y) {
    const maxTile = Math.pow(2, z);
    if (x < 0 || y < 0 || x >= maxTile || y >= maxTile) return null;
    const key = `${z}/${x}/${y}`;
    if (this.tileCache.has(key)) return this.tileCache.get(key);

    const entry = { img: null, status: 'loading' };
    this.tileCache.set(key, entry);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      entry.img = img;
      entry.status = 'loaded';
      this.renderCanvas();
    };
    img.onerror = () => {
      entry.status = 'error';
    };
    const sub = ['a', 'b', 'c'][(x + y) % 3];
    img.src = `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}.png`;
    return entry;
  }

  renderCanvas() {
    if (!this.ctx || !this.viewW || !this.viewH) return;
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;

    // 1. Water background
    ctx.fillStyle = '#d4e4f1';
    ctx.fillRect(0, 0, w, h);

    // 2. Crisp Offline HK Vector Coastline (drawn underneath so offline/loading always looks clean)
    ctx.fillStyle = '#eff3f6';
    ctx.strokeStyle = '#b9c9d8';
    ctx.lineWidth = 1.2;
    for (const poly of HK_VECTOR_POLYGONS) {
      ctx.beginPath();
      poly.forEach(([lat, lng], idx) => {
        const pt = this.latLngToScreen(lat, lng);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Subtle lat/lng grid lines for clean geographic reference when offline
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    for (let lat = 22.2; lat <= 22.55; lat += 0.05) {
      const a = this.latLngToScreen(lat, 113.8);
      const b = this.latLngToScreen(lat, 114.4);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // 3. Live Slippy Map Tiles (CartoDB Voyager) overlaid when online
    const tileZ = Math.max(10, Math.min(17, Math.floor(this.zoom)));
    const scaleRatio = Math.pow(2, this.zoom - tileZ);
    const drawnSize = TILE_SIZE * scaleRatio;
    const cWorldZ = latLngToWorld(this.center.lat, this.center.lng, tileZ);
    const minTileX = Math.floor((cWorldZ.x - w / (2 * scaleRatio)) / TILE_SIZE) - 1;
    const maxTileX = Math.floor((cWorldZ.x + w / (2 * scaleRatio)) / TILE_SIZE) + 1;
    const minTileY = Math.floor((cWorldZ.y - h / (2 * scaleRatio)) / TILE_SIZE) - 1;
    const maxTileY = Math.floor((cWorldZ.y + h / (2 * scaleRatio)) / TILE_SIZE) + 1;

    let anyTileLoaded = false;
    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        const tile = this.getTile(tileZ, tx, ty);
        if (tile && tile.status === 'loaded' && tile.img) {
          anyTileLoaded = true;
          const dx = w / 2 + (tx * TILE_SIZE - cWorldZ.x) * scaleRatio;
          const dy = h / 2 + (ty * TILE_SIZE - cWorldZ.y) * scaleRatio;
          ctx.drawImage(tile.img, dx, dy, drawnSize + 0.5, drawnSize + 0.5);
        }
      }
    }

    // District labels when offline (no tiles loaded)
    if (!anyTileLoaded) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 11px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      const labels = [
        ['中環', 22.283, 114.158],
        ['銅鑼灣', 22.280, 114.185],
        ['尖沙咀', 22.297, 114.172],
        ['旺角', 22.319, 114.169],
        ['沙田', 22.382, 114.189],
        ['觀塘', 22.312, 114.225],
        ['啟德', 22.331, 114.198],
        ['維多利亞港', 22.289, 114.169]
      ];
      labels.forEach(([txt, lat, lng]) => {
        const pt = this.latLngToScreen(lat, lng);
        ctx.fillText(txt, pt.x, pt.y);
      });
    }

    // 4. Draw Inactive Alternative Routes
    this.routes.forEach((route, idx) => {
      if (idx === this.activeRouteIndex) return;
      this.drawPolyline(ctx, route.path, '#64748b', 5, [7, 5], 0.65);
    });

    // 5. Draw Active Route with clean white casing + HK Highway Green stroke
    const active = this.routes[this.activeRouteIndex];
    if (active && active.path?.length > 1) {
      this.drawPolyline(ctx, active.path, '#ffffff', 9, [], 0.92);
      this.drawPolyline(ctx, active.path, '#047857', 5.5, [], 0.96);
    }

    // 6. Draw Car Park Pins
    this.carparks.forEach((cp) => {
      const pt = this.latLngToScreen(cp.lat, cp.lng);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0284c7';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', pt.x, pt.y + 0.5);
    });

    // 7. Draw Speed & Red-Light Camera Markers
    this.cameras.forEach((cam) => {
      const pt = this.latLngToScreen(cam.lat, cam.lng);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = cam.type === 'speed' ? '#dc2626' : '#d97706';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 8.5px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cam.type === 'speed' ? String(cam.speedLimit || 'S') : '紅', pt.x, pt.y + 0.5);
    });

    // 8. Draw Origin / Waypoints / Destination Markers
    this.stops.forEach((stop, idx) => {
      const pt = this.latLngToScreen(stop.lat, stop.lng);
      const isOrigin = idx === 0;
      const isDest = idx === this.stops.length - 1;
      const color = isOrigin ? '#047857' : isDest ? '#dc2626' : '#d97706';
      const label = isOrigin ? '起' : isDest ? '終' : String(idx);

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pt.x, pt.y + 0.5);
    });

    // 9. Draw Live Moving Vehicle + Directional Street View POV Cone
    if (this.carPose) {
      const pt = this.latLngToScreen(this.carPose.lat, this.carPose.lng);
      const rad = ((this.carPose.heading - 90) * Math.PI) / 180;

      // POV Cone
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(rad);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 34, -0.45, 0.45);
      ctx.closePath();
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
      grad.addColorStop(0, 'rgba(4, 120, 87, 0.52)');
      grad.addColorStop(1, 'rgba(4, 120, 87, 0.02)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Vehicle Arrow Puck
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#34d399';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-3, -4);
      ctx.lineTo(-3, 4);
      ctx.closePath();
      ctx.fillStyle = '#34d399';
      ctx.fill();
      ctx.restore();
    }
  }

  drawPolyline(ctx, pts, color, width, dash = [], alpha = 1) {
    if (!pts || pts.length < 2) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const s = this.latLngToScreen(p.lat, p.lng);
      if (idx === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  bindCanvasEvents() {
    const el = this.canvas;
    const onDown = (x, y) => {
      this.dragging = true;
      this.movedDuringDrag = false;
      this.lastPointer = { x, y };
    };
    const onMove = (x, y) => {
      if (!this.dragging || !this.lastPointer) return;
      const dx = x - this.lastPointer.x;
      const dy = y - this.lastPointer.y;
      if (Math.hypot(dx, dy) > 3) this.movedDuringDrag = true;
      const cWorld = latLngToWorld(this.center.lat, this.center.lng, this.zoom);
      this.center = worldToLatLng(cWorld.x - dx, cWorld.y - dy, this.zoom);
      this.lastPointer = { x, y };
      this.renderCanvas();
    };
    const onUp = (x, y) => {
      if (this.dragging && !this.movedDuringDrag) {
        this.handleCanvasTap(x, y);
      }
      this.dragging = false;
      this.lastPointer = null;
    };

    el.addEventListener('mousedown', (e) => onDown(e.offsetX, e.offsetY));
    window.addEventListener('mousemove', (e) => {
      if (!this.dragging) return;
      const r = el.getBoundingClientRect();
      onMove(e.clientX - r.left, e.clientY - r.top);
    });
    window.addEventListener('mouseup', (e) => {
      if (!this.dragging) return;
      const r = el.getBoundingClientRect();
      onUp(e.clientX - r.left, e.clientY - r.top);
    });

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomBy(e.deltaY < 0 ? 0.45 : -0.45);
      },
      { passive: false }
    );

    // Touch pan & pinch-to-zoom (smooth on OPPO Find N5)
    el.addEventListener(
      'touchstart',
      (e) => {
        const r = el.getBoundingClientRect();
        if (e.touches.length === 1) {
          onDown(e.touches[0].clientX - r.left, e.touches[0].clientY - r.top);
        } else if (e.touches.length === 2) {
          this.dragging = false;
          this.pinchStartDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          this.pinchStartZoom = this.zoom;
        }
      },
      { passive: true }
    );

    el.addEventListener(
      'touchmove',
      (e) => {
        const r = el.getBoundingClientRect();
        if (e.touches.length === 1 && this.dragging) {
          onMove(e.touches[0].clientX - r.left, e.touches[0].clientY - r.top);
        } else if (e.touches.length === 2 && this.pinchStartDist) {
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          const ratio = dist / this.pinchStartDist;
          this.zoom = Math.max(10, Math.min(17.5, this.pinchStartZoom + Math.log2(ratio)));
          this.renderCanvas();
        }
      },
      { passive: true }
    );

    el.addEventListener('touchend', (e) => {
      if (e.touches.length === 0 && this.dragging) {
        onUp(this.lastPointer.x, this.lastPointer.y);
      }
      if (e.touches.length < 2) this.pinchStartDist = null;
    });
  }

  handleCanvasTap(sx, sy) {
    // 1. Check Car Park pin hit
    for (const cp of this.carparks) {
      const pt = this.latLngToScreen(cp.lat, cp.lng);
      if (Math.hypot(pt.x - sx, pt.y - sy) <= 15) {
        this.callbacks.onClickCarpark?.(cp);
        return;
      }
    }
    // 2. Check Camera pin hit
    for (const cam of this.cameras) {
      const pt = this.latLngToScreen(cam.lat, cam.lng);
      if (Math.hypot(pt.x - sx, pt.y - sy) <= 14) {
        this.callbacks.onClickCamera?.(cam);
        return;
      }
    }
    // 3. Otherwise jump Street View to nearest point along active route
    const latLng = this.screenToLatLng(sx, sy);
    this.callbacks.onClickLatLng?.(latLng);
  }
}
