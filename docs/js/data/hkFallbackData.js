/**
 * Curated Hong Kong Reference & Offline Fallback Dataset.
 * Used ONLY when upstream live APIs (TD CSV, DATA.GOV.HK, OSRM, Nominatim) are unreachable,
 * and clearly labeled as offline fallback in the UI. Also supplies instant HK landmark suggestions
 * and preset multi-route corridors for 1-click testing.
 */

export const HK_LANDMARKS = [
  { id: 'shatin-ntp', name: '沙田新城市廣場', nameEn: 'New Town Plaza, Sha Tin', district: '沙田', lat: 22.3814, lng: 114.1886, address: '沙田正街18號' },
  { id: 'mk-langham', name: '旺角朗豪坊', nameEn: 'Langham Place, Mong Kok', district: '旺角', lat: 22.3186, lng: 114.1687, address: '旺角亞皆老街8號' },
  { id: 'tst-harbour', name: '尖沙咀海港城', nameEn: 'Harbour City, Tsim Sha Tsui', district: '尖沙咀', lat: 22.2954, lng: 114.1689, address: '尖沙咀廣東道3-27號' },
  { id: 'tst-k11', name: '尖沙咀 K11 MUSEA', nameEn: 'K11 MUSEA, Tsim Sha Tsui', district: '尖沙咀', lat: 22.2941, lng: 114.1743, address: '尖沙咀梳士巴利道18號' },
  { id: 'central-ifc', name: '中環國際金融中心 (IFC)', nameEn: 'IFC Mall, Central', district: '中環', lat: 22.2855, lng: 114.1583, address: '中環金融街8號' },
  { id: 'admiralty-pp', name: '金鐘太古廣場', nameEn: 'Pacific Place, Admiralty', district: '金鐘', lat: 22.2775, lng: 114.1653, address: '金鐘道88號' },
  { id: 'wanchai-hkcec', name: '灣仔香港會議展覽中心', nameEn: 'HKCEC, Wan Chai', district: '灣仔', lat: 22.2833, lng: 114.1731, address: '灣仔博覽道1號' },
  { id: 'cwb-times', name: '銅鑼灣時代廣場', nameEn: 'Times Square, Causeway Bay', district: '銅鑼灣', lat: 22.2783, lng: 114.1823, address: '銅鑼灣勿地臣街1號' },
  { id: 'cwb-hysan', name: '銅鑼灣希慎廣場', nameEn: 'Hysan Place, Causeway Bay', district: '銅鑼灣', lat: 22.2799, lng: 114.1838, address: '銅鑼灣軒尼詩道500號' },
  { id: 'taikoo-cityplaza', name: '太古城中心', nameEn: 'Cityplaza, Taikoo Shing', district: '太古', lat: 22.2862, lng: 114.2175, address: '太古城道18號' },
  { id: 'northpoint', name: '北角匯 Harbour North', nameEn: 'Harbour North, North Point', district: '北角', lat: 22.2923, lng: 114.1999, address: '北角渣華道123號' },
  { id: 'chaiwan', name: '柴灣新翠商場', nameEn: 'New Jade Shopping Arcade, Chai Wan', district: '柴灣', lat: 22.2646, lng: 114.2369, address: '柴灣道233號' },
  { id: 'aberdeen', name: '香港仔中心', nameEn: 'Aberdeen Centre', district: '香港仔', lat: 22.2484, lng: 114.1553, address: '香港仔南寧街' },
  { id: 'kaitak-airside', name: '啟德 AIRSIDE', nameEn: 'AIRSIDE, Kai Tak', district: '啟德', lat: 22.3312, lng: 114.1984, address: '九龍啟德協調道2號' },
  { id: 'kt-apm', name: '觀塘 apm（創紀之城五期）', nameEn: 'apm Millennium City 5, Kwun Tong', district: '觀塘', lat: 22.3123, lng: 114.2252, address: '觀塘道418號' },
  { id: 'wk-elements', name: '圓方 ELEMENTS（九龍站）', nameEn: 'ELEMENTS, West Kowloon', district: '西九龍', lat: 22.3048, lng: 114.1615, address: '尖沙咀柯士甸道西1號' },
  { id: 'klt-fw', name: '九龍塘又一城', nameEn: 'Festival Walk, Kowloon Tong', district: '九龍塘', lat: 22.3372, lng: 114.1743, address: '九龍塘達之路80號' },
  { id: 'ssp-vwalk', name: '深水埗／南昌 V Walk', nameEn: 'V Walk, Sham Shui Po', district: '深水埗', lat: 22.3271, lng: 114.1536, address: '深旺道28號' },
  { id: 'olympian', name: '奧海城二期', nameEn: 'Olympian City 2, Tai Kok Tsui', district: '大角咀', lat: 22.3168, lng: 114.1620, address: '海庭道18號' },
  { id: 'hunghom', name: '紅磡站／黃埔天地', nameEn: 'Hung Hom / Whampoa', district: '紅磡', lat: 22.3045, lng: 114.1889, address: '紅磡黃埔花園' },
  { id: 'wts', name: '黃大仙中心', nameEn: 'Temple Mall, Wong Tai Sin', district: '黃大仙', lat: 22.3419, lng: 114.1945, address: '龍翔道136號' },
  { id: 'kb-telford', name: '九龍灣德福廣場', nameEn: 'Telford Plaza, Kowloon Bay', district: '九龍灣', lat: 22.3228, lng: 114.2134, address: '九龍灣偉業街33號' },
  { id: 'tko-popcorn', name: '將軍澳 PopCorn', nameEn: 'PopCorn, Tseung Kwan O', district: '將軍澳', lat: 22.3078, lng: 114.2597, address: '將軍澳唐賢街9號' },
  { id: 'saikung', name: '西貢市中心', nameEn: 'Sai Kung Town Centre', district: '西貢', lat: 22.3816, lng: 114.2731, address: '西貢親民街' },
  { id: 'tw-nina', name: '荃灣如心廣場', nameEn: 'Nina Mall, Tsuen Wan', district: '荃灣', lat: 22.3688, lng: 114.1135, address: '荃灣楊屋道8號' },
  { id: 'kwai-metro', name: '葵芳新都會廣場', nameEn: 'Metroplaza, Kwai Fong', district: '葵青', lat: 22.3575, lng: 114.1264, address: '葵涌興芳路223號' },
  { id: 'tsingyi', name: '青衣城', nameEn: 'Maritime Square, Tsing Yi', district: '青衣', lat: 22.3586, lng: 114.1079, address: '青衣青敬路33號' },
  { id: 'taipo-mega', name: '大埔超級城', nameEn: 'Tai Po Mega Mall', district: '大埔', lat: 22.4517, lng: 114.1695, address: '大埔安邦路8-10號' },
  { id: 'taiwai-wai', name: '大圍圍方 The Wai', nameEn: 'The Wai, Tai Wai', district: '大圍', lat: 22.3728, lng: 114.1788, address: '大圍車公廟路18號' },
  { id: 'mos', name: '馬鞍山新港城中心', nameEn: 'MOSTown, Ma On Shan', district: '馬鞍山', lat: 22.4244, lng: 114.2314, address: '馬鞍山鞍祿街18號' },
  { id: 'yuenlong-yoho', name: '元朗形點 YOHO MALL', nameEn: 'YOHO MALL, Yuen Long', district: '元朗', lat: 22.4454, lng: 114.0358, address: '元朗朗日路9號' },
  { id: 'tm-townplaza', name: '屯門市廣場', nameEn: 'Tuen Mun Town Plaza', district: '屯門', lat: 22.3929, lng: 113.9765, address: '屯門屯順街1號' },
  { id: 'sheungshui', name: '上水廣場', nameEn: 'Landmark North, Sheung Shui', district: '北區', lat: 22.5025, lng: 114.1280, address: '上水龍琛路39號' },
  { id: 'tungchung', name: '東涌東薈城名店倉', nameEn: 'Citygate Outlets, Tung Chung', district: '東涌', lat: 22.2896, lng: 113.9408, address: '東涌達東路20號' },
  { id: 'hkia-t1', name: '香港國際機場（一號客運大樓）', nameEn: 'Hong Kong International Airport T1', district: '赤鱲角', lat: 22.3152, lng: 113.9365, address: '大嶼山暢達路1號' }
];

/**
 * Representative HK Transport Department Speed Enforcement Cameras (SEC) & Red Light Cameras (RLC)
 * used as offline fallback when www.td.gov.hk CSV is unreachable.
 */
export const HK_FALLBACK_CAMERAS = [
  // Speed Enforcement Cameras (偵速攝影機)
  { id: 'SEC-001', type: 'speed', roadName: '獅子山隧道公路（往九龍）', location: '近紅梅谷路', speedLimit: 70, lat: 22.3645, lng: 114.1795 },
  { id: 'SEC-002', type: 'speed', roadName: '窩打老道（往尖沙咀）', location: '近映月臺／九龍塘段', speedLimit: 50, lat: 22.3375, lng: 114.1782 },
  { id: 'SEC-003', type: 'speed', roadName: '窩打老道天橋（往南）', location: '近界限街天橋落斜位', speedLimit: 50, lat: 22.3264, lng: 114.1765 },
  { id: 'SEC-004', type: 'speed', roadName: '公主道（往紅隧）', location: '近培正道天橋底', speedLimit: 70, lat: 22.3176, lng: 114.1769 },
  { id: 'SEC-005', type: 'speed', roadName: '公主道（往尖沙咀／紅隧）', location: '近愛民邨落斜位（著名快相位）', speedLimit: 70, lat: 22.3105, lng: 114.1792 },
  { id: 'SEC-006', type: 'speed', roadName: '龍翔道（往觀塘）', location: '近畢架山花園', speedLimit: 70, lat: 22.3422, lng: 114.1714 },
  { id: 'SEC-007', type: 'speed', roadName: '龍翔道（往荃灣）', location: '近黃大仙中心', speedLimit: 70, lat: 22.3418, lng: 114.1942 },
  { id: 'SEC-008', type: 'speed', roadName: '大老山公路（往九龍）', location: '近石門迴旋處', speedLimit: 80, lat: 22.3868, lng: 114.2062 },
  { id: 'SEC-009', type: 'speed', roadName: '觀塘繞道（往將軍澳）', location: '近九龍灣國際展貿中心', speedLimit: 80, lat: 22.3221, lng: 114.2048 },
  { id: 'SEC-010', type: 'speed', roadName: '觀塘繞道（往大老山）', location: '近觀塘碼頭段', speedLimit: 80, lat: 22.3095, lng: 114.2194 },
  { id: 'SEC-011', type: 'speed', roadName: '西九龍公路（往尖沙咀／西隧）', location: '近南昌站段', speedLimit: 100, lat: 22.3268, lng: 114.1518 },
  { id: 'SEC-012', type: 'speed', roadName: '連翔道（往尖沙咀）', location: '近奧海城', speedLimit: 80, lat: 22.3172, lng: 114.1566 },
  { id: 'SEC-013', type: 'speed', roadName: '告士打道（往中環）', location: '近演藝學院／灣仔北', speedLimit: 70, lat: 22.2797, lng: 114.1705 },
  { id: 'SEC-014', type: 'speed', roadName: '夏慤道天橋（往中環）', location: '近海富中心', speedLimit: 70, lat: 22.2799, lng: 114.1652 },
  { id: 'SEC-015', type: 'speed', roadName: '東區走廊（往中環）', location: '近維園／銅鑼灣落斜位', speedLimit: 70, lat: 22.2852, lng: 114.1886 },
  { id: 'SEC-016', type: 'speed', roadName: '東區走廊（往柴灣）', location: '近北角碼頭', speedLimit: 70, lat: 22.2932, lng: 114.2008 },
  { id: 'SEC-017', type: 'speed', roadName: '東區走廊（往中環）', location: '近太古城段', speedLimit: 70, lat: 22.2882, lng: 114.2178 },
  { id: 'SEC-018', type: 'speed', roadName: '吐露港公路（往九龍）', location: '近科學園段', speedLimit: 100, lat: 22.4265, lng: 114.2112 },
  { id: 'SEC-019', type: 'speed', roadName: '大埔公路—沙田段（往九龍）', location: '近瀝源邨', speedLimit: 70, lat: 22.3855, lng: 114.1895 },
  { id: 'SEC-020', type: 'speed', roadName: '青沙公路（往九龍）', location: '尖山隧道南出口段', speedLimit: 80, lat: 22.3456, lng: 114.1544 },
  { id: 'SEC-021', type: 'speed', roadName: '干諾道中天橋（往西隧）', location: '近交易廣場', speedLimit: 70, lat: 22.2845, lng: 114.1578 },
  { id: 'SEC-022', type: 'speed', roadName: '漆咸道南（往尖沙咀）', location: '近香港理工大學', speedLimit: 50, lat: 22.3036, lng: 114.1795 },

  // Red Light Cameras (衝紅燈攝影機)
  { id: 'RLC-101', type: 'redlight', roadName: '彌敦道 × 亞皆老街', location: '旺角中心路口（往尖沙咀）', speedLimit: 50, lat: 22.3193, lng: 114.1694 },
  { id: 'RLC-102', type: 'redlight', roadName: '彌敦道 × 窩打老道', location: '油麻地段（南行）', speedLimit: 50, lat: 22.3130, lng: 114.1707 },
  { id: 'RLC-103', type: 'redlight', roadName: '彌敦道 × 佐敦道', location: '佐敦路口（南行）', speedLimit: 50, lat: 22.3052, lng: 114.1717 },
  { id: 'RLC-104', type: 'redlight', roadName: '廣東道 × 柯士甸道', location: '尖沙咀中港城對開', speedLimit: 50, lat: 22.3016, lng: 114.1682 },
  { id: 'RLC-105', type: 'redlight', roadName: '梳士巴利道 × 彌敦道', location: '半島酒店對開路口', speedLimit: 50, lat: 22.2950, lng: 114.1722 },
  { id: 'RLC-106', type: 'redlight', roadName: '軒尼詩道 × 波斯富街', location: '銅鑼灣廣場對開', speedLimit: 50, lat: 22.2801, lng: 114.1829 },
  { id: 'RLC-107', type: 'redlight', roadName: '告士打道 × 堅拿道天橋底', location: '灣仔往中環方向', speedLimit: 50, lat: 22.2798, lng: 114.1811 },
  { id: 'RLC-108', type: 'redlight', roadName: '民耀街 × 干諾道中', location: '中環 IFC 旁路口', speedLimit: 50, lat: 22.2849, lng: 114.1591 },
  { id: 'RLC-109', type: 'redlight', roadName: '沙田鄉事會路 × 源禾路', location: '沙田市中心路口', speedLimit: 50, lat: 22.3826, lng: 114.1904 },
  { id: 'RLC-110', type: 'redlight', roadName: '太子道東 × 協調道', location: '啟德 AIRSIDE 路口', speedLimit: 50, lat: 22.3321, lng: 114.1965 }
];

/**
 * Curated Hong Kong Hourly Car Parks fallback dataset
 * (used when api.data.gov.hk is unreachable; includes accurate entrance locations,
 * height limits, typical hourly charges, and YouTube entrance/exit search hints).
 */
export const HK_FALLBACK_CARPARKS = [
  // Tsim Sha Tsui
  {
    parkId: 'hk-tst-harbour-city',
    name: '海港城停車場（海洋中心／港威）',
    nameEn: 'Harbour City Car Park',
    district: '尖沙咀',
    address: '尖沙咀廣東道3-27號（入口位於廣東道北行）',
    lat: 22.2962,
    lng: 114.1684,
    hourlyRateNum: 34,
    hourlySummary: '平日 $34/小時｜星期六日及公眾假期 $38/小時',
    dayNightSummary: '消費滿 $200 免 1 小時（最高 5 小時優惠）',
    heightLimitM: 2.0,
    graceMinutes: 15,
    vacancy: 68,
    vacancyStatus: 'available',
    entranceTip: '由廣東道南行不可直接右轉入海港城，必須經九龍公園徑繞回廣東道北行靠左線入閘！',
    youtubeQuery: '海港城 停車場 進出 實測'
  },
  {
    parkId: 'hk-tst-k11-musea',
    name: 'K11 MUSEA 停車場',
    nameEn: 'K11 MUSEA Car Park',
    district: '尖沙咀',
    address: '尖沙咀梳士巴利道18號（入口於梳士巴利道東行）',
    lat: 22.2939,
    lng: 114.1746,
    hourlyRateNum: 36,
    hourlySummary: '全日 $36/小時｜週末 $40/小時',
    dayNightSummary: '設有 EV 充電車位，車道寬闊新手友善',
    heightLimitM: 2.1,
    graceMinutes: 15,
    vacancy: 42,
    vacancyStatus: 'available',
    entranceTip: '靠梳士巴利道最左線準備入斜路，入口斜坡微彎但車位闊落。',
    youtubeQuery: 'K11 MUSEA 停車場 進出 實測'
  },
  {
    parkId: 'hk-tst-china-hk-city',
    name: '中港城停車場',
    nameEn: 'China Hong Kong City Car Park',
    district: '尖沙咀',
    address: '尖沙咀廣東道33號',
    lat: 22.3002,
    lng: 114.1678,
    hourlyRateNum: 30,
    hourlySummary: '平日 $30/小時｜星期六日 $34/小時',
    dayNightSummary: '夜泊 $100（18:00–23:59）',
    heightLimitM: 1.9,
    graceMinutes: 15,
    vacancy: 24,
    vacancyStatus: 'limited',
    entranceTip: '注意車高 1.9m 限制，入口於廣東道近九龍公園，閘口位較急彎。',
    youtubeQuery: '中港城 停車場 進出 泊車'
  },
  {
    parkId: 'hk-tst-middle-road',
    name: '中間道多層停車場（H Zentre）',
    nameEn: 'H Zentre Car Park, Middle Road',
    district: '尖沙咀',
    address: '尖沙咀中間道15號',
    lat: 22.2956,
    lng: 114.1731,
    hourlyRateNum: 32,
    hourlySummary: '全日 $32/小時',
    dayNightSummary: '24 小時開放，近尖東站及半島酒店',
    heightLimitM: 2.0,
    graceMinutes: 10,
    vacancy: 19,
    vacancyStatus: 'limited',
    entranceTip: '中間道為單程西行，建議由梳士巴利道轉入彌敦道再左轉中間道。',
    youtubeQuery: 'H Zentre 中間道 停車場 進出'
  },

  // Central / Admiralty
  {
    parkId: 'hk-central-ifc',
    name: '國際金融中心（IFC）停車場',
    nameEn: 'IFC Mall Car Park',
    district: '中環',
    address: '中環金融街8號（由民祥街進入）',
    lat: 22.2856,
    lng: 114.1588,
    hourlyRateNum: 38,
    hourlySummary: '平日 $38/小時｜週末 $40/小時',
    dayNightSummary: '消費滿 $300 免 3 小時免費泊車',
    heightLimitM: 2.1,
    graceMinutes: 15,
    vacancy: 95,
    vacancyStatus: 'available',
    entranceTip: '切記由民耀街轉入民祥街靠左入地下車道，不要誤入的士落客區！',
    youtubeQuery: 'IFC 國際金融中心 停車場 進出 實測'
  },
  {
    parkId: 'hk-central-cityhall',
    name: '中環大會堂停車場（愛丁堡廣場）',
    nameEn: 'City Hall Car Park, Edinburgh Place',
    district: '中環',
    address: '中環愛丁堡廣場1號',
    lat: 22.2824,
    lng: 114.1618,
    hourlyRateNum: 28,
    hourlySummary: '日間 $28/小時｜夜間 $18/小時',
    dayNightSummary: '中環區性價比極高之選，日泊 $200',
    heightLimitM: 1.9,
    graceMinutes: 15,
    vacancy: 14,
    vacancyStatus: 'limited',
    entranceTip: '由干諾道中轉入愛丁堡廣場，入口彎位略窄，SUV 留意 1.9m 高度限制。',
    youtubeQuery: '中環 大會堂停車場 愛丁堡廣場 進出'
  },
  {
    parkId: 'hk-central-starferry',
    name: '天星碼頭多層停車場',
    nameEn: 'Star Ferry Multi-Storey Car Park',
    district: '中環',
    address: '中環愛丁堡廣場9號',
    lat: 22.2835,
    lng: 114.1612,
    hourlyRateNum: 30,
    hourlySummary: '全日 $30/小時',
    dayNightSummary: '緊鄰中環海濱及 IFC 行人天橋',
    heightLimitM: 1.85,
    graceMinutes: 15,
    vacancy: 31,
    vacancyStatus: 'available',
    entranceTip: '傳統多層螺旋斜路較窄且限高 1.85m，七人車或大車建議慢駛貼外彎。',
    youtubeQuery: '中環 天星碼頭 停車場 進出 實測'
  },

  // Causeway Bay
  {
    parkId: 'hk-cwb-times',
    name: '銅鑼灣時代廣場停車場',
    nameEn: 'Times Square Car Park',
    district: '銅鑼灣',
    address: '銅鑼灣勿地臣街1號（入口位於堅拿道東）',
    lat: 22.2781,
    lng: 114.1817,
    hourlyRateNum: 36,
    hourlySummary: '星期一至四 $36/小時｜五六日 $42/小時',
    dayNightSummary: 'B2–B4 層，週末排隊時間較長',
    heightLimitM: 2.0,
    graceMinutes: 15,
    vacancy: 26,
    vacancyStatus: 'limited',
    entranceTip: '入口位於堅拿道東（鵝頸橋底旁），留意切線時避免跨過橋底雙白線！',
    youtubeQuery: '銅鑼灣 時代廣場 停車場 進出 實測'
  },
  {
    parkId: 'hk-cwb-hysan',
    name: '希慎廣場停車場',
    nameEn: 'Hysan Place Car Park',
    district: '銅鑼灣',
    address: '銅鑼灣軒尼詩道500號（入口位於利園山道）',
    lat: 22.2795,
    lng: 114.1835,
    hourlyRateNum: 38,
    hourlySummary: '全日 $38/小時｜週末 $42/小時',
    dayNightSummary: '車位寬敞光猛，設有大量快充位',
    heightLimitM: 2.0,
    graceMinutes: 15,
    vacancy: 44,
    vacancyStatus: 'available',
    entranceTip: '須由軒尼詩道轉入白沙道再入利園山道排隊，留意行人極多。',
    youtubeQuery: '希慎廣場 停車場 進出 實測'
  },
  {
    parkId: 'hk-cwb-lee-garden',
    name: '利園一期／二期停車場',
    nameEn: 'Lee Garden One & Two Car Park',
    district: '銅鑼灣',
    address: '銅鑼灣希慎道33號',
    lat: 22.2783,
    lng: 114.1849,
    hourlyRateNum: 38,
    hourlySummary: '平日 $38/小時｜週末 $42/小時',
    dayNightSummary: '商場泊車優惠豐富，環境舒適',
    heightLimitM: 2.0,
    graceMinutes: 15,
    vacancy: 38,
    vacancyStatus: 'available',
    entranceTip: '由新寧道轉入希慎道靠左入閘，出閘時留意希慎道右方來車。',
    youtubeQuery: '利園 停車場 進出 實測 銅鑼灣'
  },

  // Mong Kok
  {
    parkId: 'hk-mk-langham',
    name: '旺角朗豪坊停車場',
    nameEn: 'Langham Place Car Park',
    district: '旺角',
    address: '旺角上海街555號（入口於上海街南行）',
    lat: 22.3183,
    lng: 114.1681,
    hourlyRateNum: 34,
    hourlySummary: '星期一至四 $34/小時｜五六日 $38/小時',
    dayNightSummary: '設有代客泊車及消費免費泊車優惠',
    heightLimitM: 2.0,
    graceMinutes: 15,
    vacancy: 33,
    vacancyStatus: 'available',
    entranceTip: '入口在上海街（近山東街），旺角區多單程路切勿行錯入彌敦道！',
    youtubeQuery: '朗豪坊 停車場 進出 實測 旺角'
  },
  {
    parkId: 'hk-mk-moko',
    name: 'MOKO 新世紀廣場停車場',
    nameEn: 'MOKO Grand Century Place Car Park',
    district: '旺角',
    address: '旺角太子道西193號',
    lat: 22.3227,
    lng: 114.1722,
    hourlyRateNum: 30,
    hourlySummary: '平日 $30/小時｜週末 $34/小時',
    dayNightSummary: '旺角區最寬敞易泊商場場之一',
    heightLimitM: 2.1,
    graceMinutes: 15,
    vacancy: 82,
    vacancyStatus: 'available',
    entranceTip: '經太子道西靠左直接轉入，車位闊落新手最推薦。',
    youtubeQuery: 'MOKO 新世紀廣場 停車場 進出 實測'
  },

  // Sha Tin
  {
    parkId: 'hk-st-ntp',
    name: '沙田新城市廣場第一期停車場',
    nameEn: 'New Town Plaza Phase 1 Car Park',
    district: '沙田',
    address: '沙田正街18號',
    lat: 22.3812,
    lng: 114.1881,
    hourlyRateNum: 26,
    hourlySummary: '平日 $26/小時｜星期六日 $30/小時',
    dayNightSummary: '設無觸式車牌識別入閘',
    heightLimitM: 2.0,
    graceMinutes: 15,
    vacancy: 112,
    vacancyStatus: 'available',
    entranceTip: '週末由沙田正街排隊較長，建議提早靠最左線避免臨尾跨單白線打尖。',
    youtubeQuery: '沙田 新城市廣場 停車場 進出 實測'
  },
  {
    parkId: 'hk-st-homesquare',
    name: 'HomeSquare 停車場',
    nameEn: 'HomeSquare Car Park, Sha Tin',
    district: '沙田',
    address: '沙田鄉事會路138號',
    lat: 22.3841,
    lng: 114.1869,
    hourlyRateNum: 24,
    hourlySummary: '平日 $24/小時｜星期六日 $28/小時',
    dayNightSummary: '步行 4 分鐘直達新城市廣場，較少排長龍',
    heightLimitM: 2.1,
    graceMinutes: 15,
    vacancy: 64,
    vacancyStatus: 'available',
    entranceTip: '入口位於排頭街，斜路寬敞易入。',
    youtubeQuery: 'HomeSquare 沙田 停車場 進出'
  },

  // Kai Tak / Kwun Tong / Tai Koo / West Kowloon
  {
    parkId: 'hk-kt-airside',
    name: '啟德 AIRSIDE 停車場',
    nameEn: 'AIRSIDE Car Park, Kai Tak',
    district: '啟德',
    address: '九龍啟德協調道2號',
    lat: 22.3309,
    lng: 114.1981,
    hourlyRateNum: 28,
    hourlySummary: '平日 $28/小時｜星期六日 $32/小時',
    dayNightSummary: '全新設計全場 100% EV 充電設施，車位極闊',
    heightLimitM: 2.1,
    graceMinutes: 15,
    vacancy: 145,
    vacancyStatus: 'available',
    entranceTip: '由協調道入閘非常清晰寬闊，注意出閘接駁太子道東方向分線。',
    youtubeQuery: '啟德 AIRSIDE 停車場 進出 實測'
  },
  {
    parkId: 'hk-kt-apm',
    name: '觀塘 apm（創紀之城五期）停車場',
    nameEn: 'apm Millennium City 5 Car Park',
    district: '觀塘',
    address: '觀塘道418號（入口位於巧明街）',
    lat: 22.3121,
    lng: 114.2248,
    hourlyRateNum: 28,
    hourlySummary: '平日 $28/小時｜週末 $30/小時',
    dayNightSummary: '24 小時營業，設夜泊優惠',
    heightLimitM: 2.0,
    graceMinutes: 15,
    vacancy: 52,
    vacancyStatus: 'available',
    entranceTip: '必須轉入巧明街進入停車場，觀塘道不可直接轉入。',
    youtubeQuery: '觀塘 apm 停車場 進出 實測'
  },
  {
    parkId: 'hk-taikoo-cityplaza',
    name: '太古城中心停車場',
    nameEn: 'Cityplaza Car Park, Taikoo Shing',
    district: '太古',
    address: '太古城道18號',
    lat: 22.2865,
    lng: 114.2179,
    hourlyRateNum: 28,
    hourlySummary: '平日 $28/小時｜週末 $32/小時',
    dayNightSummary: '東區最大型商場停車場，設多區出入口',
    heightLimitM: 2.0,
    graceMinutes: 15,
    vacancy: 138,
    vacancyStatus: 'available',
    entranceTip: '由東區走廊太古城出口落斜後靠左進入太古城道，留意南／北座入口分流。',
    youtubeQuery: '太古城中心 停車場 進出 實測'
  },
  {
    parkId: 'hk-wk-elements',
    name: '圓方 ELEMENTS 南／北停車場',
    nameEn: 'ELEMENTS Car Park, West Kowloon',
    district: '西九龍',
    address: '尖沙咀柯士甸道西1號',
    lat: 22.3046,
    lng: 114.1619,
    hourlyRateNum: 32,
    hourlySummary: '平日 $32/小時｜週末 $36/小時',
    dayNightSummary: '分南／北兩場，西九龍站及環球貿易廣場直達',
    heightLimitM: 2.1,
    graceMinutes: 15,
    vacancy: 164,
    vacancyStatus: 'available',
    entranceTip: '連翔道進入柯士甸道西時留意路牌分流「南場／北場」，地下迴旋處勿切雙白線。',
    youtubeQuery: '圓方 ELEMENTS 停車場 進出 實測'
  }
];

/**
 * Curated offline demo route builder so users can test full multi-route comparison,
 * waypoints, speed cameras, single/double white lines, and parking even without network access.
 */
export function buildOfflineDemoRoutes(origin, waypoints, destination) {
  const viaStr = waypoints.length > 0 ? `經 ${waypoints.map((w) => w.name).join(' → ')}` : '直達';

  // Interpolate smooth realistic road-like curve through origin -> waypoints -> destination
  const stops = [origin, ...waypoints, destination];

  function createCurvedPath(latBias, lngBias) {
    const pts = [];
    for (let s = 0; s < stops.length - 1; s++) {
      const a = stops[s];
      const b = stops[s + 1];
      const steps = 18;
      for (let i = 0; i <= steps; i++) {
        if (s > 0 && i === 0) continue;
        const t = i / steps;
        const bulge = Math.sin(t * Math.PI);
        pts.push({
          lat: a.lat + (b.lat - a.lat) * t + latBias * bulge,
          lng: a.lng + (b.lng - a.lng) * t + lngBias * bulge
        });
      }
    }
    return pts;
  }

  // Special high-detail real HK route for Sha Tin -> (Mong Kok) -> TST
  const isShatinToTst =
    origin.lat > 22.35 && destination.lat < 22.31 && destination.lng > 114.155 && destination.lng < 114.185;

  if (isShatinToTst) {
    const routeAPath = [
      { lat: 22.3814, lng: 114.1886 },
      { lat: 22.3826, lng: 114.1904 },
      { lat: 22.3765, lng: 114.1862 },
      { lat: 22.3698, lng: 114.1820 },
      { lat: 22.3645, lng: 114.1795 }, // SEC-001 獅隧公路
      { lat: 22.3532, lng: 114.1774 }, // 獅子山隧道
      { lat: 22.3428, lng: 114.1778 },
      { lat: 22.3375, lng: 114.1782 }, // SEC-002 窩打老道
      { lat: 22.3264, lng: 114.1765 }, // SEC-003 窩打老道天橋
      ...(waypoints.length > 0
        ? [
            { lat: 22.3210, lng: 114.1732 },
            { lat: 22.3193, lng: 114.1694 }, // RLC-101 彌敦道x亞皆老街
            { lat: 22.3186, lng: 114.1687 }, // 旺角朗豪坊
            { lat: 22.3130, lng: 114.1707 }, // RLC-102 油麻地
            { lat: 22.3052, lng: 114.1717 }, // RLC-103 佐敦
            { lat: 22.3016, lng: 114.1682 }, // RLC-104 廣東道
            { lat: 22.2954, lng: 114.1689 }
          ]
        : [
            { lat: 22.3176, lng: 114.1769 }, // SEC-004 公主道
            { lat: 22.3105, lng: 114.1792 }, // SEC-005 公主道愛民邨
            { lat: 22.3036, lng: 114.1795 }, // SEC-022 漆咸道南
            { lat: 22.2950, lng: 114.1722 }, // RLC-105 梳士巴利道
            { lat: 22.2954, lng: 114.1689 }
          ])
    ];

    const routeBPath = [
      { lat: 22.3814, lng: 114.1886 },
      { lat: 22.3855, lng: 114.1895 }, // SEC-019 大埔公路
      { lat: 22.3712, lng: 114.1730 },
      { lat: 22.3568, lng: 114.1620 },
      { lat: 22.3456, lng: 114.1544 }, // SEC-020 青沙公路尖山隧道
      { lat: 22.3324, lng: 114.1508 },
      { lat: 22.3268, lng: 114.1518 }, // SEC-011 西九龍公路
      ...(waypoints.length > 0
        ? [
            { lat: 22.3186, lng: 114.1687 },
            { lat: 22.3172, lng: 114.1566 }
          ]
        : [{ lat: 22.3172, lng: 114.1566 }]), // SEC-012 連翔道
      { lat: 22.3048, lng: 114.1615 },
      { lat: 22.3016, lng: 114.1682 },
      { lat: 22.2954, lng: 114.1689 }
    ];

    return [
      {
        id: 'route-a',
        name: '路線 A：獅子山隧道 → 窩打老道',
        summary: `經獅子山隧道（$8 易通行）${waypoints.length > 0 ? '・經旺角市區' : '・經公主道'}`,
        tollInfo: '獅子山隧道 $8',
        distanceM: waypoints.length > 0 ? 13800 : 12900,
        durationS: waypoints.length > 0 ? 1680 : 1440,
        path: routeAPath,
        steps: [
          {
            instruction: '由起點駛出沙田正街，靠左轉入獅子山隧道公路（南行）',
            roadName: '獅子山隧道公路',
            maneuver: 'turn-left',
            distanceM: 2200,
            startDistM: 0,
            lanes: 3,
            speedLimit: 70,
            whiteLineType: 'single_white',
            whiteLineNote: '入高速前左線接駁紅梅谷路支路，留意單白線提早切入中線'
          },
          {
            instruction: '靠左／中線進入獅子山隧道管道（全段雙白線嚴禁切線）',
            roadName: '獅子山隧道',
            maneuver: 'straight',
            distanceM: 2400,
            startDistM: 2200,
            lanes: 2,
            speedLimit: 70,
            whiteLineType: 'double_white',
            whiteLineNote: '隧道收費廣場匯合後即為雙白線，出九龍往旺角建議選用右線，往九龍塘選左線'
          },
          {
            instruction: '出隧道沿窩打老道南行，上天橋靠中線行駛（留意映月臺偵速位）',
            roadName: '窩打老道',
            maneuver: 'slight-left',
            distanceM: 3100,
            startDistM: 4600,
            lanes: 3,
            speedLimit: 50,
            whiteLineType: 'double_white',
            whiteLineNote: '映月臺對開限速驟降至 50 km/h 並設有偵速機，切勿落斜超速'
          },
          ...(waypoints.length > 0
            ? [
                {
                  instruction: '於界限街天橋落橋後靠右轉入亞皆老街，抵達分站點：旺角朗豪坊',
                  roadName: '亞皆老街',
                  maneuver: 'turn-right',
                  distanceM: 2100,
                  startDistM: 7700,
                  lanes: 3,
                  speedLimit: 50,
                  whiteLineType: 'single_white',
                  busLaneLeft: true,
                  whiteLineNote: '亞皆老街最左線有巴士專線及小巴上落客，建議行中線至上海街前再靠左'
                },
                {
                  instruction: '由旺角沿彌敦道南行，於柯士甸道靠右轉入廣東道往終點',
                  roadName: '彌敦道 → 廣東道',
                  maneuver: 'turn-right',
                  distanceM: 4000,
                  startDistM: 9800,
                  lanes: 3,
                  speedLimit: 50,
                  whiteLineType: 'single_white',
                  whiteLineNote: '彌敦道沿途多部衝紅燈相機，廣東道轉入海港城需由九龍公園徑掉頭靠左入閘'
                }
              ]
            : [
                {
                  instruction: '靠右線接駁公主道天橋往紅隧／尖沙咀方向（愛民邨落斜偵速位）',
                  roadName: '公主道',
                  maneuver: 'ramp-right',
                  distanceM: 2600,
                  startDistM: 7700,
                  lanes: 3,
                  speedLimit: 70,
                  whiteLineType: 'double_white',
                  whiteLineNote: '公主道分叉口（左往紅隧、右往尖沙咀漆咸道南）設有長雙白線，務必提早 200m 揀線！'
                },
                {
                  instruction: '沿漆咸道南靠右轉入梳士巴利道，再右轉廣東道抵達終點',
                  roadName: '漆咸道南 → 梳士巴利道',
                  maneuver: 'turn-right',
                  distanceM: 2600,
                  startDistM: 10300,
                  lanes: 3,
                  speedLimit: 50,
                  whiteLineType: 'single_white',
                  whiteLineNote: '半島酒店路口設有衝紅燈相機，右轉廣東道請預早佔據右二線'
                }
              ])
        ]
      },
      {
        id: 'route-b',
        name: '路線 B：青沙公路（尖山隧道）→ 西九龍公路',
        summary: `經青沙公路（$8 易通行）・較少燈位、路面較闊（${viaStr}）`,
        tollInfo: '青沙公路 $8',
        distanceM: 16400,
        durationS: 1500,
        path: routeBPath,
        steps: [
          {
            instruction: '由沙田正街靠右轉入大埔公路—沙田段，接駁青沙公路往九龍',
            roadName: '大埔公路 → 青沙公路',
            maneuver: 'ramp-left',
            distanceM: 4600,
            startDistM: 0,
            lanes: 3,
            speedLimit: 80,
            whiteLineType: 'double_white',
            whiteLineNote: '沙田嶺隧道入口前留意支路匯合雙白線，靠中線最穩陣'
          },
          {
            instruction: '駛出尖山隧道後靠左線接駁西九龍公路（往尖沙咀／西隧）',
            roadName: '青沙公路 → 西九龍公路',
            maneuver: 'ramp-left',
            distanceM: 5400,
            startDistM: 4600,
            lanes: 3,
            speedLimit: 100,
            whiteLineType: 'double_white',
            whiteLineNote: '尖山隧道南出口落斜即有偵速攝影機（80 km/h），接駁西九龍公路後升至 100 km/h'
          },
          {
            instruction: '於連翔道出口靠左駛出，經柯士甸道西轉入廣東道抵達終點',
            roadName: '連翔道 → 廣東道',
            maneuver: 'exit-left',
            distanceM: 6400,
            startDistM: 10000,
            lanes: 3,
            speedLimit: 80,
            whiteLineType: 'single_white',
            whiteLineNote: '西九龍公路往連翔道支路前 200 米請靠最左線，避開最右線直入西隧收費區！'
          }
        ]
      }
    ];
  }

  // Generic HK multi-route generator for any origin / waypoints / destination pair
  const pathA = createCurvedPath(0.0025, 0.002);
  const pathB = createCurvedPath(-0.0035, -0.0028);

  const roughDistA = estimatePathLength(pathA);
  const roughDistB = estimatePathLength(pathB);

  return [
    {
      id: 'route-a',
      name: `路線 A：主要幹道建議路線（${viaStr}）`,
      summary: `${origin.name} → ${destination.name}・最短車程`,
      tollInfo: origin.lat < 22.3 && destination.lat > 22.3 ? '需經海底隧道（易通行）' : '無隧道收費',
      distanceM: Math.round(roughDistA * 1.18),
      durationS: Math.round((roughDistA * 1.18) / 8.8),
      path: pathA,
      steps: buildGenericSteps(origin, waypoints, destination, roughDistA * 1.18, '幹道主線')
    },
    {
      id: 'route-b',
      name: `路線 B：替代路線（避開擠塞路段）`,
      summary: `較少紅綠燈・適合避開市區繁忙時段`,
      tollInfo: origin.lat < 22.3 && destination.lat > 22.3 ? '可選西區海底隧道' : '無隧道收費',
      distanceM: Math.round(roughDistB * 1.28),
      durationS: Math.round((roughDistB * 1.28) / 9.2),
      path: pathB,
      steps: buildGenericSteps(origin, waypoints, destination, roughDistB * 1.28, '外圍快速路')
    }
  ];
}

function estimatePathLength(pts) {
  let d = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dLat = (pts[i + 1].lat - pts[i].lat) * 111132;
    const dLng = (pts[i + 1].lng - pts[i].lng) * 102800;
    d += Math.hypot(dLat, dLng);
  }
  return Math.max(800, d);
}

function buildGenericSteps(origin, waypoints, destination, totalDist, corridorLabel) {
  const steps = [
    {
      instruction: `由「${origin.name}」出發，靠左線駛入主幹道`,
      roadName: `${origin.district || '起點'}路段`,
      maneuver: 'depart',
      distanceM: Math.round(totalDist * 0.2),
      startDistM: 0,
      lanes: 2,
      speedLimit: 50
    },
    {
      instruction: `靠中線切入${corridorLabel}，留意前方支路雙白線`,
      roadName: corridorLabel,
      maneuver: 'ramp-right',
      distanceM: Math.round(totalDist * 0.35),
      startDistM: Math.round(totalDist * 0.2),
      lanes: 3,
      speedLimit: 70,
      whiteLineType: 'double_white',
      whiteLineNote: '進入幹道分叉位前設有雙白線，請提早 150m 選定中線或目標出口線'
    }
  ];

  let cursor = Math.round(totalDist * 0.55);
  waypoints.forEach((wp, i) => {
    const seg = Math.round((totalDist * 0.22) / Math.max(1, waypoints.length));
    steps.push({
      instruction: `靠左轉出前往分站點 ${i + 1}：${wp.name}`,
      roadName: wp.address || wp.name,
      maneuver: 'turn-left',
      distanceM: seg,
      startDistM: cursor,
      lanes: 2,
      speedLimit: 50,
      whiteLineType: 'single_white',
      whiteLineNote: `抵達分站點「${wp.name}」前留意行人及單白線禁區上落客限制`
    });
    cursor += seg;
  });

  steps.push({
    instruction: `靠左線準備駛向終點「${destination.name}」及周邊停車場入口`,
    roadName: destination.address || destination.name,
    maneuver: 'turn-left',
    distanceM: Math.max(300, Math.round(totalDist - cursor)),
    startDistM: cursor,
    lanes: 3,
    speedLimit: 50,
    whiteLineType: 'single_white',
    whiteLineNote: '接近終點商場／大廈停車場入口，建議預早靠最左線慢駛排隊入閘'
  });

  return steps;
}
