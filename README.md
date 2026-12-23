# HK DriveSim — 香港駕駛路線實景模擬器

專為香港駕駛者（右軚、靠左行車）打造的路線預演工具，支援桌面瀏覽器與 **OPPO Find N5** 摺疊／展開雙屏自適應體驗。

## 主要功能

1. **多路線規劃＋Google Maps 360° 真實街景模擬**
   - 支援輸入起點、多組分站點（新增／排序／刪除）及終點，並支援直接貼上 Google Maps 網址或經緯度定位。
   - 並列對比多條候選路線的預計車程、距離、收費隧道、偵速相機數、衝紅燈相機數及單／雙白線重點位。
   - 每個轉彎／分叉位自動生成 **`-150m`（提早選線）** 與 **`-40m`（睇單／雙白線）** 檢視點。
   - 支援 **Google Maps Embed API（無限免費互動 360° 街景）** 與 **Google Maps JavaScript API（動態 360° 實景＋即時交通＋Places 全港地址定位）**。
   - 每日自動同步香港運輸署官方偵速攝影機（`locations_of_sec.csv`）及衝紅燈攝影機（`junctions_with_rlc.csv`）。
2. **終點時租停車場實時空位＋YouTube 進出實拍影片**
   - 每次搜尋強制停用快取，即時查詢 **DATA.GOV.HK 空置車位資訊（整合版）API**，列出實時私家車空位、時租／日夜泊收費、**車輛限高（SUV 警示）**、免費泊車寬限期及步行時間。
   - 支援「睇入口街景」、「設為導航終點」及一鍵查閱 **YouTube 進出停車場實拍影片**（支援最相關與最新上傳排序；填入 YouTube API Key 可站內列出及播放）。

## 啟用站內「Google Maps 真實 360° 街景與全港定位」（可選，個人使用免費）

開啟網頁後點擊右上角 **「API 設定」**，貼上您的 Google Maps API Key（僅儲存在本機瀏覽器 `localStorage`）：

1. 前往 [Google Cloud Console](https://console.cloud.google.com/) 建立專案並啟用：
   - **Maps Embed API**（360° 互動街景：**無限免費**）
   - 若要同時啟用 Google 地圖、全港任何地址自動完成與即時交通，請一併啟用：**Maps JavaScript API**、**Places API**、**Directions API**、**Geocoding API**（個人每月各有 10,000 次免費額度）。
2. 如為 API Key 設定網站限制（HTTP Referrer），請加入：
   - `https://timothycth51.github.io/*`
3. （可選）填入 **Gemini API Key** 解鎖 AI 實景讀圖分析單／雙白線；填入 **YouTube Data API v3 Key** 解鎖站內進出影片列表。

## 本機執行與測試

```bash
npm test      # 執行自動化單元測試
npm start     # 啟動本地預覽伺服器 (http://127.0.0.1:3080)
```
