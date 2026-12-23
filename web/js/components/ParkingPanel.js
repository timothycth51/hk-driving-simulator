/**
 * Destination Hourly Car Park & YouTube Entrance/Exit Video Panel.
 * Displays live DATA.GOV.HK private car vacancies, hourly/day/night charges,
 * vehicle height limit warnings, entrance street-view jump, route-to-entrance button,
 * and dual-mode YouTube entrance/exit walkthrough videos.
 */

import { formatDistance } from '../core/routeGeometry.js';
import { fetchCarParkYouTubeVideos, buildYouTubeSearchLinks, buildGoogleMapsNavUrl } from '../services/youtubeAndAiService.js';
import { openExternalUrl } from '../services/transportBridge.js';

export class ParkingPanel {
  constructor(rootEl, callbacks = {}) {
    this.root = rootEl;
    this.callbacks = callbacks;
    this.carparks = [];
    this.meta = { source: 'idle', fetchedAt: '', label: '' };
    this.radiusM = 600;
    this.sortBy = 'distance';
    this.ytSortOrder = 'relevance';
    this.videoCache = new Map();
    this.youtubeApiKey = '';
  }

  setApiKey(youtubeApiKey) {
    if (this.youtubeApiKey !== youtubeApiKey) {
      this.youtubeApiKey = youtubeApiKey || '';
      this.videoCache.clear();
    }
  }

  setData(carparks, meta) {
    this.carparks = Array.isArray(carparks) ? carparks : [];
    this.meta = meta || { source: 'fallback', fetchedAt: '', label: '' };
    this.render();
    // If YouTube API Key is configured, automatically fetch live entrance videos for top 3 car parks
    if (this.youtubeApiKey && this.carparks.length > 0) {
      this.loadVideosForVisibleCarparks();
    }
  }

  getSortedCarparks() {
    const list = [...this.carparks];
    if (this.sortBy === 'vacancy') {
      list.sort((a, b) => (b.vacancy ?? -1) - (a.vacancy ?? -1));
    } else if (this.sortBy === 'price') {
      list.sort((a, b) => (a.hourlyRateNum ?? 999) - (b.hourlyRateNum ?? 999));
    } else {
      list.sort((a, b) => (a.distanceM ?? 99999) - (b.distanceM ?? 99999));
    }
    return list;
  }

  render() {
    const sorted = this.getSortedCarparks();
    const isLive = this.meta.source === 'live';

    this.root.innerHTML = `
      <div class="parking-toolbar">
        <div class="parking-toolbar-row">
          <div>
            <span class="fresh-pill ${isLive ? 'fresh-live' : 'fresh-fallback'}">
              ${isLive ? '🟢 官方實時空位' : '🟠 離線參考停車場'} ${this.meta.fetchedAt ? `・${this.meta.fetchedAt}` : ''}
            </span>
          </div>
          <button id="btnRefreshCarparks" class="btn btn-outline btn-xs" type="button">↻ 即時刷新空位</button>
        </div>

        <div class="parking-toolbar-row">
          <div class="deck-group">
            <label class="muted-text" for="cpRadiusSelect">範圍：</label>
            <select id="cpRadiusSelect" class="speed-select">
              <option value="350" ${this.radiusM === 350 ? 'selected' : ''}>350m 內</option>
              <option value="600" ${this.radiusM === 600 ? 'selected' : ''}>600m 內</option>
              <option value="1000" ${this.radiusM === 1000 ? 'selected' : ''}>1 km 內</option>
            </select>
            <select id="cpSortSelect" class="speed-select">
              <option value="distance" ${this.sortBy === 'distance' ? 'selected' : ''}>距離終點最近</option>
              <option value="vacancy" ${this.sortBy === 'vacancy' ? 'selected' : ''}>最多空置車位</option>
              <option value="price" ${this.sortBy === 'price' ? 'selected' : ''}>最低時租優先</option>
            </select>
          </div>
          ${
            this.youtubeApiKey
              ? `<select id="ytOrderSelect" class="speed-select" title="YouTube 影片排序">
                  <option value="relevance" ${this.ytSortOrder === 'relevance' ? 'selected' : ''}>影片：最相關</option>
                  <option value="date" ${this.ytSortOrder === 'date' ? 'selected' : ''}>影片：最新上傳</option>
                </select>`
              : ''
          }
        </div>
      </div>

      <div class="parking-list" id="parkingCardsHost">
        ${
          sorted.length === 0
            ? `<div class="muted-text">請先輸入終點並搜尋路線，以載入終點周邊最新時租停車場及進出影片。</div>`
            : sorted.map((cp) => this.renderCarParkCard(cp)).join('')
        }
      </div>
    `;

    this.bindEvents(sorted);
  }

  renderCarParkCard(cp) {
    const vacBadge = formatVacancyBadge(cp);
    const heightWarn = cp.heightLimitM && cp.heightLimitM <= 1.9;
    const ytData = this.videoCache.get(`${cp.parkId}_${this.ytSortOrder}`);
    const searchLinks = ytData?.searchLinks || buildYouTubeSearchLinks(cp);

    const ytVideosHtml =
      ytData?.mode === 'api_videos' && ytData.videos.length > 0
        ? `<div class="yt-video-grid">
            ${ytData.videos
              .map(
                (v) => `
              <button type="button" class="yt-video-card" data-play-video="${escapeHtml(v.videoId)}" data-video-title="${escapeHtml(v.title)}">
                ${v.thumbnail ? `<img class="yt-thumb" src="${escapeHtml(v.thumbnail)}" alt="" loading="lazy" />` : ''}
                <div>
                  <div class="yt-v-title">${escapeHtml(v.title)}</div>
                  <div class="yt-v-meta">${escapeHtml(v.channelTitle)}・${escapeHtml(v.publishedAt)}</div>
                </div>
              </button>
            `
              )
              .join('')}
          </div>`
        : '';

    return `
      <article class="carpark-card" data-park-id="${escapeHtml(cp.parkId)}">
        <div class="cp-header">
          <div>
            <div class="cp-name">${escapeHtml(cp.name)}</div>
            <div class="cp-address">${escapeHtml(cp.address || cp.district)}</div>
          </div>
          <span class="vacancy-badge ${vacBadge.cls}">${vacBadge.text}</span>
        </div>

        <div class="cp-specs">
          <span class="meta-chip">🚶 距終點 ${formatDistance(cp.distanceM)}（步行約 ${cp.walkMins} 分鐘）</span>
          ${
            cp.heightLimitM
              ? `<span class="meta-chip ${heightWarn ? 'meta-chip-amber' : ''}">↕ 限高 ${cp.heightLimitM.toFixed(2)}m${heightWarn ? '（留意SUV）' : ''}</span>`
              : ''
          }
          ${cp.graceMinutes ? `<span class="meta-chip">⏱ 免費寬限 ${cp.graceMinutes} 分鐘</span>` : ''}
        </div>

        <div class="cp-pricing">
          <div><strong>時租：</strong>${escapeHtml(cp.hourlySummary)}</div>
          ${cp.dayNightSummary ? `<div class="muted-text" style="margin-top:2px;">${escapeHtml(cp.dayNightSummary)}</div>` : ''}
        </div>

        ${cp.entranceTip ? `<div class="cp-tip">💡 入閘貼士：${escapeHtml(cp.entranceTip)}</div>` : ''}

        <div class="cp-actions">
          <button type="button" class="btn btn-primary btn-xs" data-action="streetview" data-park-id="${escapeHtml(cp.parkId)}">
            👁️ 睇入口街景
          </button>
          <button type="button" class="btn btn-outline btn-xs" data-action="reroute" data-park-id="${escapeHtml(cp.parkId)}">
            🎯 設為導航終點
          </button>
          <button type="button" class="btn btn-outline btn-xs" data-action="gmaps-nav" data-park-id="${escapeHtml(cp.parkId)}">
            Google 導航 ↗
          </button>
        </div>

        <div class="yt-box">
          <div class="yt-box-header">
            <span>▶ YouTube 進出停車場實拍影片參考</span>
            <span class="muted-text">${this.youtubeApiKey ? 'API 即時影片' : '精準實拍捷徑'}</span>
          </div>
          ${ytVideosHtml}
          <div class="yt-links-row">
            ${searchLinks
              .map(
                (lnk) => `
              <button type="button" class="yt-chip" data-open-url="${escapeHtml(lnk.url)}">
                ▶ ${escapeHtml(lnk.label)}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </article>
    `;
  }

  bindEvents(sorted) {
    const byId = new Map(sorted.map((cp) => [cp.parkId, cp]));

    this.root.querySelector('#btnRefreshCarparks')?.addEventListener('click', () => {
      this.callbacks.onRefreshCarparks?.(this.radiusM);
    });

    this.root.querySelector('#cpRadiusSelect')?.addEventListener('change', (e) => {
      this.radiusM = Number(e.target.value) || 600;
      this.callbacks.onRefreshCarparks?.(this.radiusM);
    });

    this.root.querySelector('#cpSortSelect')?.addEventListener('change', (e) => {
      this.sortBy = e.target.value;
      this.render();
    });

    this.root.querySelector('#ytOrderSelect')?.addEventListener('change', (e) => {
      this.ytSortOrder = e.target.value;
      this.loadVideosForVisibleCarparks();
    });

    this.root.querySelectorAll('[data-action="streetview"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cp = byId.get(btn.dataset.parkId);
        if (cp) this.callbacks.onPreviewEntrance?.(cp);
      });
    });

    this.root.querySelectorAll('[data-action="reroute"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cp = byId.get(btn.dataset.parkId);
        if (cp) this.callbacks.onRouteToEntrance?.(cp);
      });
    });

    this.root.querySelectorAll('[data-action="gmaps-nav"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cp = byId.get(btn.dataset.parkId);
        if (cp) openExternalUrl(buildGoogleMapsNavUrl(cp.lat, cp.lng));
      });
    });

    this.root.querySelectorAll('[data-open-url]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openExternalUrl(btn.dataset.openUrl);
      });
    });

    this.root.querySelectorAll('[data-play-video]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onPlayYouTubeVideo?.({
          videoId: btn.dataset.playVideo,
          title: btn.dataset.videoTitle
        });
      });
    });
  }

  async loadVideosForVisibleCarparks() {
    const top = this.getSortedCarparks().slice(0, 3);
    await Promise.all(
      top.map(async (cp) => {
        const key = `${cp.parkId}_${this.ytSortOrder}`;
        const res = await fetchCarParkYouTubeVideos(cp, {
          youtubeApiKey: this.youtubeApiKey,
          sortOrder: this.ytSortOrder
        });
        this.videoCache.set(key, res);
      })
    );
    this.render();
  }
}

function formatVacancyBadge(cp) {
  if (cp.vacancyStatus === 'full' || cp.vacancy === 0) {
    return { cls: 'vac-full', text: '已滿（0 位）' };
  }
  if (cp.vacancyStatus === 'closed') {
    return { cls: 'vac-full', text: '暫停開放' };
  }
  if (typeof cp.vacancy === 'number' && cp.vacancy > 0) {
    return {
      cls: cp.vacancy <= 15 ? 'vac-limited' : 'vac-available',
      text: `實時餘 ${cp.vacancy} 位`
    };
  }
  if (cp.vacancyStatus === 'available') {
    return { cls: 'vac-available', text: '尚有空位' };
  }
  return { cls: 'vac-unknown', text: '時租開放' };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
