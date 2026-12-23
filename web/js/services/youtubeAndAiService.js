/**
 * Dual-Mode YouTube Car Park Entrance/Exit Video Service
 * & Optional Gemini 2.5 Flash Street View Lane/White-Line Vision Analyzer.
 */

import { liveHttpRequest, formatTimeStamp } from './transportBridge.js';

/**
 * Build targeted Hong Kong YouTube search links (always works without API Key,
 * includes both "Most Relevant" and "Latest Uploads" sort to avoid outdated car park layouts).
 */
export function buildYouTubeSearchLinks(carpark) {
  const zhName = (carpark.name || '').replace(/（.*?）|\(.*?\)/g, '').trim();
  const enName = (carpark.nameEn || '').trim();
  const primaryQuery = carpark.youtubeQuery || `${zhName} 停車場 進出 實測`;
  const entranceQuery = `${zhName} 停車場 入口 泊車`;
  const englishQuery = enName ? `${enName} car park entrance exit Hong Kong` : `${zhName} car park entrance`;

  return [
    {
      label: '最相關進出實測',
      badge: '熱門實拍',
      query: primaryQuery,
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(primaryQuery)}`
    },
    {
      label: '最新上傳實拍',
      badge: '最新優先',
      query: primaryQuery,
      // YouTube sp=CAI%253D sorts strictly by Upload Date (newest first)
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(primaryQuery)}&sp=CAI%253D`
    },
    {
      label: '入口路線／英文影片',
      badge: '多角度',
      query: englishQuery,
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(enName ? englishQuery : entranceQuery)}`
    }
  ];
}

/**
 * Fetch real YouTube entrance/exit walkthrough videos for a specific Hong Kong car park.
 * - With YouTube Data API v3 Key: fetches live top 3 videos (supports relevance / date sorting).
 * - Without Key (or quota exceeded): returns smart zero-key YouTube search shortcuts.
 */
export async function fetchCarParkYouTubeVideos(carpark, opts = {}) {
  const { youtubeApiKey = '', sortOrder = 'relevance' } = opts;
  const fetchedAt = formatTimeStamp();
  const searchLinks = buildYouTubeSearchLinks(carpark);

  if (!youtubeApiKey || !youtubeApiKey.trim()) {
    return {
      mode: 'search_links',
      videos: [],
      searchLinks,
      fetchedAt
    };
  }

  const query = carpark.youtubeQuery || `${carpark.name} 停車場 進出`;
  const url =
    `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=3` +
    `&relevanceLanguage=zh-Hant&regionCode=HK&order=${encodeURIComponent(sortOrder)}` +
    `&q=${encodeURIComponent(query)}&key=${encodeURIComponent(youtubeApiKey.trim())}`;

  try {
    const res = await liveHttpRequest(url, { timeoutMs: 6500 });
    if (res.ok) {
      const json = JSON.parse(res.text);
      const items = Array.isArray(json.items) ? json.items : [];
      const videos = items
        .filter((it) => it.id?.videoId)
        .map((it) => ({
          videoId: it.id.videoId,
          title: decodeHtmlEntities(it.snippet?.title || '停車場進出影片'),
          channelTitle: it.snippet?.channelTitle || 'YouTube 頻道',
          publishedAt: (it.snippet?.publishedAt || '').slice(0, 10),
          thumbnail: it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url || '',
          watchUrl: `https://www.youtube.com/watch?v=${it.id.videoId}`,
          embedUrl: `https://www.youtube.com/embed/${it.id.videoId}?autoplay=1`
        }));

      if (videos.length > 0) {
        return {
          mode: 'api_videos',
          videos,
          searchLinks,
          fetchedAt
        };
      }
    }
  } catch {
    // Graceful fallback to search links
  }

  return {
    mode: 'search_links',
    videos: [],
    searchLinks,
    fetchedAt,
    note: 'YouTube API 暫時未能回應或配額已滿，已自動切換為即時搜尋捷徑。'
  };
}

/**
 * Analyze a key route junction's lane markings (single/double white lines, recommended lane)
 * using Gemini 2.5 Flash Vision (when Gemini + Google Maps keys are configured) or structured rule analysis.
 */
export async function analyzeJunctionWithAi(inspectionPoint, opts = {}) {
  const { geminiApiKey = '', googleMapsKey = '', nearestCamera = null } = opts;
  const fetchedAt = formatTimeStamp();

  const viewPt = inspectionPoint.views.close40m || inspectionPoint.views.junction0m;
  const guidance = inspectionPoint.guidance;
  const recLanes = guidance.lanes.filter((l) => l.recommended).map((l) => l.label).join('／');

  // If both keys exist, call Gemini 2.5 Flash with real Street View Static image
  if (geminiApiKey?.trim() && googleMapsKey?.trim()) {
    try {
      const svUrl =
        `https://maps.googleapis.com/maps/api/streetview?size=640x400` +
        `&location=${viewPt.lat.toFixed(6)},${viewPt.lng.toFixed(6)}` +
        `&heading=${Math.round(viewPt.heading)}&pitch=-8&fov=95&key=${encodeURIComponent(googleMapsKey.trim())}`;

      const imgRes = await fetch(svUrl, { cache: 'no-store' });
      if (imgRes.ok) {
        const blob = await imgRes.blob();
        const base64 = await blobToBase64(blob);

        const prompt =
          `你是一位熟悉香港道路交通條例（右軚、靠左行駛）的資深駕駛導師。` +
          `這張是香港實景街景相片，位於「${inspectionPoint.roadName || '香港道路'}」，` +
          `駕駛者下一步動作為「${inspectionPoint.title}」。` +
          `請仔細觀察相片中的路面標線、箭嘴、路牌與行車線，以繁體中文嚴格輸出以下 JSON（不要附加 Markdown 符號）：\n` +
          `{"laneCount":數字,"recommendedLane":"建議選用哪條行車線（由左至右說明）","whiteLineType":"double_white 或 single_white 或 dashed","markingDetails":"詳細描述所見的單白線/雙白線/影線區/巴士專線位置","actionTip":"具體切線時機與注意事項（約40-70字）"}`;

        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey.trim())}`;
        const gRes = await liveHttpRequest(geminiUrl, {
          method: 'POST',
          timeoutMs: 12000,
          cacheBust: false,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: 'image/jpeg', data: base64 } }
                ]
              }
            ],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
          })
        });

        if (gRes.ok) {
          const payload = JSON.parse(gRes.text);
          const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const parsed = JSON.parse(rawText.replace(/```json|```/g, '').trim());
          return {
            mode: 'gemini_vision',
            fetchedAt,
            streetViewImgUrl: svUrl,
            laneCount: parsed.laneCount || guidance.laneCount,
            recommendedLane: parsed.recommendedLane || recLanes,
            whiteLineType: parsed.whiteLineType || 'single_white',
            markingDetails: parsed.markingDetails || guidance.whiteLineAlert.detail,
            actionTip: parsed.actionTip || guidance.advice,
            cameraNote: nearestCamera
              ? `附近 ${nearestCamera.distToPointM}m 設有${nearestCamera.type === 'speed' ? `偵速攝影機（限速 ${nearestCamera.speedLimit} km/h）` : '衝紅燈攝影機'}`
              : '此路口周邊暫無官方固定相機記錄，仍請遵守限速。'
          };
        }
      }
    } catch {
      // Graceful fallback to structured local analysis
    }
  }

  // Structured Rule + OSM Analysis (works with zero API keys!)
  const hasDouble = guidance.dividers.includes('double_white');
  const hasSingle = guidance.dividers.includes('single_white');

  return {
    mode: 'rule_based',
    fetchedAt,
    streetViewImgUrl: null,
    laneCount: guidance.laneCount,
    recommendedLane: recLanes || '慢線（左線）',
    whiteLineType: hasDouble ? 'double_white' : hasSingle ? 'single_white' : 'dashed',
    markingDetails: guidance.whiteLineAlert.detail,
    actionTip:
      `${guidance.advice} 請切換上方「-150m 提早選線」與「-40m 睇白線」角度核對真實路面箭嘴。` +
      `（於「API 設定」填入 Google Maps + Gemini API Key 即可啟用 AI 自動讀圖識別白線）`,
    cameraNote: nearestCamera
      ? `前方約 ${nearestCamera.distToPointM}m 有${nearestCamera.type === 'speed' ? `偵速攝影機（限速 ${nearestCamera.speedLimit} km/h）` : '衝紅燈攝影機'}：${nearestCamera.roadName}`
      : `建議車速保持於 ${inspectionPoint.speedLimit || 50} km/h 以內。`
  };
}

/**
 * Build an exact external Google Street View deep link oriented along the car's heading.
 */
export function buildGoogleStreetViewUrl(lat, lng, heading = 0) {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}&heading=${Math.round(heading)}&pitch=-4&fov=90`;
}

/**
 * Build a direct Google Maps turn-by-turn navigation deep link to a car park entrance.
 */
export function buildGoogleMapsNavUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}&travelmode=driving`;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const str = String(reader.result || '');
      resolve(str.includes(',') ? str.split(',')[1] : str);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}
