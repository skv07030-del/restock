// 주식마당 — 60대+ 시니어 맞춤 주식 연습 컨트롤러
// - 처음 사용법: 설명을 읽고 버튼을 한 개씩 눌러 보는 단계별 연습
// - 배워보기(5개 시나리오 · 각 25종목) / 실전(블라인드 50종목 · 18개 업종)
// - 경제 브리핑 음성 안내(TTS) · 큰 사건 호외 신문 · 차트 보조지표 · 실전 습관 리포트

const STORAGE_KEY = "senior_invest_practice_v3";
const _memFallback = {};

function loadStore() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!parsed.savedStage1) parsed.savedStage1 = {};
      if (typeof parsed.savedStage2 === "undefined") parsed.savedStage2 = null;
      if (typeof parsed.lastSavedRef === "undefined") parsed.lastSavedRef = null;
      if (parsed.fontSize === "large") parsed.fontSize = "xlarge";
      if (parsed.fontSize !== "normal" && parsed.fontSize !== "xlarge") parsed.fontSize = "normal";
      if (parsed.themeMode !== "system" && parsed.themeMode !== "light" && parsed.themeMode !== "dark") parsed.themeMode = "system";
      if (typeof parsed.welcomeSeen !== "boolean") parsed.welcomeSeen = !!parsed.tutorialDone;
      if (typeof parsed.voiceChoiceDone !== "boolean") parsed.voiceChoiceDone = !!parsed.user;
      if (typeof parsed.realGuideSeen !== "boolean") parsed.realGuideSeen = false;
      if (typeof parsed.sidebarCollapsed !== "boolean") parsed.sidebarCollapsed = false;
      return parsed;
    }
  } catch (e) {
    if (_memFallback[STORAGE_KEY]) return JSON.parse(_memFallback[STORAGE_KEY]);
  }
  return {
    user: null,
    welcomeSeen: false,
    voiceChoiceDone: false, // 회원가입 직후 자동/수동 음성 선택 완료 여부
    realGuideSeen: false,   // 실전 설정 최초 1회 스포트라이트 완료 여부
    sidebarCollapsed: false, // PC 왼쪽 사이드바 접힘 여부
    tutorialDone: false,
    autoVoice: false, // 처음 로그인할 때 자동 재생 여부를 직접 선택한다.
    fontSize: "normal",     // 'normal' (기본) | 'xlarge' (크게)
    themeMode: "system",    // 'system' (기본) | 'light' | 'dark'
    completedScenarios: [], // [1, 2, 3, 4, 5]
    realHistory: [],        // 저장된 2단계 실전 리포트 배열
    savedStage1: {},        // 배워보기별 1판씩 자동 저장
    savedStage2: null,      // 실전: 1판 자동 저장
    lastSavedRef: null,     // 가장 최근 진행 중인 판 { kind, scenarioNum }
    realSetup: { days: 20, stockCount: 50, cash: INITIAL_CASH },
  };
}

function saveStore() {
  const payload = JSON.stringify(appData);
  try { window.localStorage.setItem(STORAGE_KEY, payload); }
  catch (e) { _memFallback[STORAGE_KEY] = payload; }
}

function resolveThemeMode() {
  const mode = appData.themeMode || "system";
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  try {
    if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch (e) {}
  return "light";
}

function applyThemeMode() {
  if (typeof document === "undefined" || !document.documentElement) return;
  const resolved = resolveThemeMode();
  if (document.documentElement.dataset) document.documentElement.dataset.theme = resolved;
  if (document.documentElement.style) document.documentElement.style.colorScheme = resolved;
  const meta = document.getElementById("meta-theme-color");
  if (meta && typeof meta.setAttribute === "function") {
    meta.setAttribute("content", resolved === "dark" ? "#17171c" : "#f2f4f6");
  }
  if (typeof session !== "undefined" && session.active && (session.playSubView === "detail" || session.playSubView === "kospi") && document.getElementById("screen-play")?.classList?.contains("active")) {
    renderPlayScreen();
  }
  if (document.getElementById("screen-deep")?.classList?.contains("active") && typeof renderDeepLearnScreen === "function") {
    renderDeepLearnScreen();
  }
}

// 18개 KRX 공식 업종 분류별 아이콘 매핑
const SECTOR_ICON_LIST = [
  { key: "일반서비스", file: "images/sectors/sector_01_service.png" },
  { key: "화학", file: "images/sectors/sector_02_chem.png" },
  { key: "유통", file: "images/sectors/sector_03_retail.png" },
  { key: "운송장비·부품", file: "images/sectors/sector_04_transport_eq.png" },
  { key: "음식료·담배", file: "images/sectors/sector_05_food.png" },
  { key: "전기·전자", file: "images/sectors/sector_06_elec.png" },
  { key: "보험", file: "images/sectors/sector_07_insurance.png" },
  { key: "기타금융", file: "images/sectors/sector_08_finance.png" },
  { key: "제약", file: "images/sectors/sector_09_pharma.png" },
  { key: "운송·창고", file: "images/sectors/sector_10_logistics.png" },
  { key: "증권", file: "images/sectors/sector_11_securities.png" },
  { key: "금속", file: "images/sectors/sector_12_metal.png" },
  { key: "기계·장비", file: "images/sectors/sector_13_machinery.png" },
  { key: "건설", file: "images/sectors/sector_14_construction.png" },
  { key: "비금속", file: "images/sectors/sector_15_nonmetal.png" },
  { key: "섬유·의류", file: "images/sectors/sector_16_textile.png" },
  { key: "전기·가스", file: "images/sectors/sector_17_utility.png" },
  { key: "기타제조", file: "images/sectors/sector_18_other_mfg.png" },
];
const SECTOR_ICON_BY_KEY = Object.fromEntries(SECTOR_ICON_LIST.map((x) => [x.key, x]));

function resolveSectorIcon(name = "", sector = "") {
  const n = String(name || "").trim();
  const sec = String(sector || "").trim();
  const normSec = sec.replace(/[,·\s]/g, "");

  // 1) 공식 18개 업종명 직접 일치 (실제 데이터 연동 시 100% 직매칭)
  for (const item of SECTOR_ICON_LIST) {
    if (normSec === item.key.replace(/[,·\s]/g, "")) return item;
  }

  // 2) 종목명 · 블라인드명 · 업종 키워드 기준 정확한 KRX 18개 업종 매핑
  const combo = `${n} ${sec}`;
  if (/보험|삼성화재|DB손해보험|화재|생명/.test(combo)) return SECTOR_ICON_BY_KEY["보험"];
  if (/증권/.test(combo)) return SECTOR_ICON_BY_KEY["증권"];
  if (/은행|금융|KB|신한|하나|우리/.test(combo)) return SECTOR_ICON_BY_KEY["기타금융"];
  if (/제약|바이오|한미약품|유한양행|셀트리온|헬스/.test(combo)) return SECTOR_ICON_BY_KEY["제약"];
  if (/대한항공|항공|해운|물류|창고/.test(combo)) return SECTOR_ICON_BY_KEY["운송·창고"];
  if (/건설|인프라/.test(combo)) return SECTOR_ICON_BY_KEY["건설"];
  if (/한국전력|전력|가스|에너지전력/.test(combo)) return SECTOR_ICON_BY_KEY["전기·가스"];
  if (/롯데쇼핑|유통|백화점|마트|리테일/.test(combo)) return SECTOR_ICON_BY_KEY["유통"];
  if (/KT&G|CJ제일제당|농심|식품|음식료|담배|음료/.test(combo)) return SECTOR_ICON_BY_KEY["음식료·담배"];
  if (/현대차|기아|자동차|조선|중공업|한화에어로|방산|운송장비/.test(combo)) return SECTOR_ICON_BY_KEY["운송장비·부품"];
  if (/기계|장비/.test(combo)) return SECTOR_ICON_BY_KEY["기계·장비"];
  if (/LG화학|S-Oil|정유|화학|이차전지소재/.test(combo)) return SECTOR_ICON_BY_KEY["화학"];
  if (/POSCO|포스코|현대제철|철강|금속|제련/.test(combo)) return SECTOR_ICON_BY_KEY["금속"];
  if (/비금속|시멘트|유리/.test(combo)) return SECTOR_ICON_BY_KEY["비금속"];
  if (/섬유|의류|패션|의복/.test(combo)) return SECTOR_ICON_BY_KEY["섬유·의류"];
  if (/삼성전자|LG디스플레이|삼성SDI|LG에너지솔루션|SK하이닉스|반도체|배터리|가전|전자|디스플레이/.test(combo)) return SECTOR_ICON_BY_KEY["전기·전자"];
  if (/NAVER|네이버|카카오|SK텔레콤|KT|플랫폼|통신|인터넷|게임|서비스/.test(combo)) return SECTOR_ICON_BY_KEY["일반서비스"];
  return SECTOR_ICON_BY_KEY["기타제조"];
}

function renderStockAvatar(name = "", sector = "", size = "") {
  const icon = resolveSectorIcon(name, sector);
  const cls = size === "lg" ? "stock-avatar lg" : "stock-avatar";
  return `<span class="${cls}" title="${icon.key}"><img src="${icon.file}" alt="" loading="lazy" decoding="async" /></span>`;
}

let _themeMqlBound = false;
function bindSystemThemeWatcher() {
  if (_themeMqlBound || typeof window === "undefined" || !window.matchMedia) return;
  try {
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if ((appData.themeMode || "system") === "system") {
        applyThemeMode();
        if (document.getElementById("screen-mypage")?.classList?.contains("active")) renderMyPage();
      }
    };
    if (mql.addEventListener) mql.addEventListener("change", onChange);
    else if (mql.addListener) mql.addListener(onChange);
    _themeMqlBound = true;
  } catch (e) {}
}

function setThemeMode(mode) {
  appData.themeMode = (mode === "light" || mode === "dark") ? mode : "system";
  saveStore();
  applyThemeMode();
  playSfx("tick");
  renderMyPage();
  document.querySelector?.("#mypage-host [onclick^=setThemeMode][aria-pressed=true]")?.focus?.({preventScroll:true});
}

function applySidebarState() {
  if (typeof document === "undefined" || !document.body) return;
  const collapsed = !!(appData && appData.sidebarCollapsed);
  document.body.classList.toggle("sidebar-collapsed", collapsed);
  const btn = document.getElementById("btn-sidebar-toggle");
  const lbl = document.getElementById("sidebar-toggle-label");
  if (btn) {
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    btn.classList.toggle("is-collapsed", collapsed);
  }
  if (lbl) lbl.textContent = collapsed ? "메뉴 열기" : "메뉴 접기";
}

function toggleDesktopSidebar() {
  appData.sidebarCollapsed = !appData.sidebarCollapsed;
  saveStore();
  playSfx("tick");
  applySidebarState();
  // 사이드바 열림/닫힘 애니메이션(220ms) 후 차트 폭·스포트라이트 위치를 새 화면 크기에 맞게 자동 갱신
  setTimeout(() => {
    if (session.active && (session.playSubView === "detail" || session.playSubView === "kospi") && (session.playSubView === "kospi" || session.detailMainTab === "chart") && _chartDrag.stock) {
      renderPlayChartSVG(_chartDrag.stock);
    }
    if (typeof window !== "undefined" && typeof Event === "function") {
      window.dispatchEvent(new Event("resize"));
    }
  }, 240);
}

function applyFontSize() {
  if (typeof document === "undefined" || !document.body) return;
  document.body.classList.remove("font-normal", "font-large", "font-xlarge");
  document.body.classList.add("font-" + (appData.fontSize || "normal"));
  applyThemeMode();
  applySidebarState();
  bindSystemThemeWatcher();
}

// [임시 테스트용] 로그인·사용법·시나리오·실전 기록·심화학습 전부 삭제하고 최초 접속 상태로 복귀
function resetAllTestData() {
  stopTTS();
  if (typeof dcState !== "undefined") { dcState.topic = null; dcState.ch = null; dcState.back = null; }
  try { window.localStorage.removeItem(STORAGE_KEY); window.localStorage.removeItem(IND_STORE); } catch (e) {}
  Object.assign(playInd,{ma:false,maSet:[5,20],vp:false,bb:false,obv:false,rsi:false});
  delete _memFallback[STORAGE_KEY];
  appData = loadStore();
  applyFontSize();
  session.active = false;
  session.draftOrder = null;
  _pendingNav = null;
  realGuideStep = 0;
  resetTutPractice();
  document.querySelectorAll(".modal-backdrop.open").forEach((m) => closeModal(m.id));
  updateHeaderAndHome();
  showScreen("home", "home");
}

let appData = loadStore();
if (typeof appData.autoVoice !== "boolean") appData.autoVoice = false;
if (!appData.savedStage1) appData.savedStage1 = {};
if (typeof appData.savedStage2 === "undefined") appData.savedStage2 = null;

const tutState = {step:0, action:false};

// 현재 진행 중인 매매 세션 상태
const session = {
  kind: null,          // 'stage1' | 'stage2'
  scenarioNum: 1,
  roundIdx: 0,
  day: 1,
  maxDays: 3,
  stocks: [],
  briefings: [],
  selectedId: null,
  playSubView: "main", // main | browse | orders | detail
  playListTab: "all",  // 'all' (전체 종목) | 'fav' (관심종목) | 'my' (내 주식)
  favorites: [],       // 현재 판 관심종목 ID 목록
  stocksExpanded: false, // 10개 초과 종목 [더보기] 펼침 여부 (턴마다 초기화)
  detailMainTab: "chart", // chart | news | mine | fin | disc
  sc1GuideStep: 0,     // 배워보기 1단계 2-step 스포트라이트 (1:목표 → 2:브리핑 → 0:종료)
  sectorFilter: "ALL",
  stockSearchQuery: "",
  openInfoAccId: null,   // 펼쳐진 뉴스/공시 아코디언 ID
  selectedFinQIdx: null, // 종목정보 분기별 재무 차트 선택 인덱스 (null이면 최신 분기)
  chartType: "candle",
  chartZoom: 20,       // 화면에 표시할 일수 (7~120, 기본 20=1개월)
  chartOffset: 0,      // 과거로 드래그한 일수
  orderSide: "buy",
  orderAlerts: [],     // 건너뛰기·사건 자동 멈춤 안내 배너
  lastDayDelta: null,  // 직전 이동 기준 변동 { fromDay, deltaWon }
  skipNextDayConfirm: false, // 이번 판 동안 [다음 날로] 확인 창 건너뛰기 여부
  cash: INITIAL_CASH,
  initialCash: INITIAL_CASH,
  active: false,
  holdings: {},
  tradeLog: [],
  dailySnapshots: [],
  feeTaxTotal: 0,
  maxWeightSeenPct: 0,
  panicSellCount: 0,
  finTabCheckedCount: 0,
  indUsedCount: 0,
  unlockedPapers: [],
  unreadPaperIds: new Set(),
  activePaperId: null,
  draftOrder: null,
  activeReportIdx: 0,
  openReportNums: new Set(),
  openHabitEvidence: {},
};

let _actionConfirmFn = null;
function openActionConfirm({ eyebrow = "한 번 더 확인해 주세요", title, desc, okLabel = "확인", okClass = "btn-up", onConfirm }) {
  _actionConfirmFn = onConfirm || null;
  const eb = document.getElementById("ac-eyebrow");
  const tt = document.getElementById("ac-title");
  const ds = document.getElementById("ac-desc");
  const ok = document.getElementById("ac-ok-btn");
  if (eb) eb.textContent = eyebrow;
  if (tt) tt.textContent = title;
  if (ds) ds.innerHTML = desc;
  if (ok) { ok.className = "btn " + okClass; ok.textContent = okLabel; }
  openModal("modal-action-confirm");
}
function runActionConfirm() {
  const fn = _actionConfirmFn;
  _actionConfirmFn = null;
  closeModal("modal-action-confirm");
  if (typeof fn === "function") fn();
}

let _pendingNav = null;
let _ttsSpeakingId = null;
let _ttsAudio = null;
const _ttsTexts = {};
const _ttsAudioKeys = {};

/* ==================== UTILITIES, GENTLE SOUND, CONFETTI & TTS ==================== */
const fmt = (n) => Math.round(n).toLocaleString("ko-KR");
// IEEE-754 소수점 오차(예: 3180000 * 0.00015 = 476.99999999999994) 방지를 위한 정수 연산
const calcFee = (gross) => Math.floor((Math.round(gross) * 15) / 100000);  // 0.015% (원 미만 절사)
const calcTax = (gross) => Math.floor((Math.round(gross) * 20) / 10000);   // 0.20% (원 미만 절사)
const isStage2Unlocked = () => !!appData.user;
const isAllPracticeDone = () => appData.completedScenarios.length >= STAGE1_SCENARIOS.length;

function renderTutRecommendBannerHtml() {
  if (!appData.user || appData.tutorialDone) return "";
  return `
    <div class="card tut-rec-banner">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div class="tut-rec-banner-txt">
          <strong>주식이 처음이시라면 처음 사용법부터 눌러보세요!</strong><br/>전체 종목·내 주식 보기와 구매·판매 확인 창까지 천천히 익힐 수 있어요.
        </div>
        <button type="button" class="btn btn-sage btn-sm" onclick="openTutorialEntry(true)">처음 사용법 →</button>
      </div>
    </div>`;
}
const getNextScenarioNum = () => {
  for (let i = 1; i <= STAGE1_SCENARIOS.length; i++) {
    if (!appData.completedScenarios.includes(i)) return i;
  }
  return STAGE1_SCENARIOS.length;
};

let _audioCtx = null;
function playSfx(type) {
  if (!appData.autoVoice) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!_audioCtx) _audioCtx = new AC();
    if (_audioCtx.state === "suspended") _audioCtx.resume();
    const now = _audioCtx.currentTime;
    const tone = (freq, start, dur, vol = 0.06) => {
      const osc = _audioCtx.createOscillator();
      const g = _audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + start);
      g.gain.setValueAtTime(0.001, now + start);
      g.gain.exponentialRampToValueAtTime(vol, now + start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(g); g.connect(_audioCtx.destination);
      osc.start(now + start); osc.stop(now + start + dur + 0.02);
    };
    if (type === "win") { tone(523.25, 0, 0.14); tone(659.25, 0.1, 0.16); tone(783.99, 0.2, 0.24); }
    else if (type === "lose") { tone(300, 0, 0.15, 0.05); }
    else { tone(620, 0, 0.06, 0.04); }
  } catch (e) {}
}

function launchConfetti(count = 45) {
  if(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
  const canvas = document.getElementById("confetti-canvas");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth || 480;
  canvas.height = window.innerHeight || 800;
  const colors = ["#3182f6", "#60a5fa", "#f04452", "#fbbf24", "#10b981"];
  const parts = Array.from({ length: count }, () => ({
    x: canvas.width * (0.25 + Math.random() * 0.5),
    y: canvas.height * 0.32,
    vx: (Math.random() - 0.5) * 9,
    vy: -4 - Math.random() * 7,
    size: 5 + Math.random() * 5,
    rot: Math.random() * 360,
    vr: (Math.random() - 0.5) * 9,
    color: colors[Math.floor(Math.random() * colors.length)],
    life: 65 + Math.random() * 25,
  }));
  let frame = 0;
  function step() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    parts.forEach((p) => {
      if (p.life <= 0) return;
      alive = true; p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.rot += p.vr; p.life -= 1;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate((p.rot * Math.PI) / 180);
      ctx.globalAlpha = Math.max(0, p.life / 80); ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6); ctx.restore();
    });
    if (alive && frame++ < 100) requestAnimationFrame(step);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(step);
}

// 주문 카드 내 인라인 안내 문구
function setPlayInlineNotice(msg) {
  const el = document.getElementById("play-inline-notice");
  if (!el) return;
  el.setAttribute("role","alert");
  if (!msg) { el.style.display = "none"; el.textContent = ""; return; }
  el.style.display = "block";
  el.textContent = msg;
}

function syncModalBodyLock() {
  const hasModal = document.querySelectorAll(".modal-backdrop.open").length > 0;
  const hasSpot = document.querySelectorAll("#screen-play.active .sc1-spot-mask, #screen-real.active .sc1-spot-mask").length > 0;
  const hasFlip = !!document.getElementById("day-flip-overlay")?.classList?.contains("open");
  const locked = hasModal || hasSpot || hasFlip;
  document.documentElement?.classList?.toggle("modal-open", locked);
  document.body?.classList?.toggle("modal-open", locked);
}
function openModal(id) {
  document.getElementById(id)?.classList.add("open");
  syncModalBodyLock();
  if(window.history) modalOpened(id);
}
function closeModal(id) {
  document.getElementById(id)?.classList.remove("open");
  syncModalBodyLock();
  if(window.history) modalClosed(id);
}

function toggleAutoVoice() {
  appData.autoVoice = !appData.autoVoice;
  saveStore();
  if (!appData.autoVoice) stopTTS();
}

function stopTTS() {
  if (_ttsAudio) {
    try { _ttsAudio.pause(); _ttsAudio.currentTime = 0; } catch (e) {}
    _ttsAudio = null;
  }
  try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
  if (_ttsSpeakingId) {
    const oldBtn = document.getElementById(_ttsSpeakingId);
    if (oldBtn) {
      oldBtn.classList.remove("speaking");
      oldBtn.textContent = oldBtn.dataset.idleLabel || "음성으로 듣기";
    }
    _ttsSpeakingId = null;
  }
}

function _markSpeakingBtn(btnId) {
  if (!btnId) return;
  _ttsSpeakingId = btnId;
  const btn = document.getElementById(btnId);
  if (btn) {
    if (!btn.dataset.idleLabel) btn.dataset.idleLabel = btn.textContent;
    btn.classList.add("speaking");
    btn.textContent = "읽기 멈추기";
  }
}

function playAnnouncerAudio(slotKey, btnId = null, silentFail = false) {
  stopTTS();
  const audioKey = _ttsAudioKeys[slotKey];
  const fallbackText = _ttsTexts[slotKey] || "";

  // 크롬에서도 방송 아나운서급 한국어 AI 여성 음성(ko-KR-SunHiNeural MP3)을 최우선 재생!
  if (audioKey && typeof Audio !== "undefined") {
    try {
      const audio = new Audio(`audio/${audioKey}.mp3`);
      _ttsAudio = audio;
      _markSpeakingBtn(btnId);
      audio.onended = () => { if (_ttsAudio === audio) stopTTS(); };
      audio.onerror = () => {
        if (_ttsAudio === audio) {
          _ttsAudio = null;
          if (!silentFail && fallbackText) speakTextNow(fallbackText, btnId, false);
          else stopTTS();
        }
      };
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          if (_ttsAudio === audio) {
            _ttsAudio = null;
            if (!silentFail && fallbackText) speakTextNow(fallbackText, btnId, false);
            else stopTTS();
          }
        });
      }
      return;
    } catch (e) {}
  }

  if (fallbackText) speakTextNow(fallbackText, btnId, silentFail);
}

let _cachedKoFemaleVoice = null;
function pickBestKoreanFemaleVoice() {
  if (typeof window.speechSynthesis === "undefined" || typeof window.speechSynthesis.getVoices !== "function") return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const ko = voices.filter((v) => /ko/i.test(v.lang || "") || /korean|한국|sunhi|seohyeon|jimin|yuna|sora|heami/i.test(v.name || ""));
  if (!ko.length) return null;

  // 남자 목소리 제외 우선 필터링
  const notMale = ko.filter((v) => !/injoon|bongjin|gookmin|hyunsu|male|남성/i.test(v.name || ""));
  const pool = notMale.length ? notMale : ko;

  // 1순위: Edge 아나운서급 Neural 여성 음성 (SunHi / SeoHyeon / JiMin Online Natural)
  const neural = pool.find((v) => /sunhi|seohyeon|jimin/i.test(v.name) && /online|natural|neural/i.test(v.name));
  if (neural) return neural;
  // 2순위: Chrome Google 한국어 여성 음성
  const googleKo = pool.find((v) => /google/i.test(v.name));
  if (googleKo) return googleKo;
  // 3순위: macOS Yuna/Sora 또는 기타 여성 한국어 음성
  const femaleNamed = pool.find((v) => /sunhi|yuna|sora|seohyeon|jimin|heami|female|여성/i.test(v.name));
  return femaleNamed || pool[0];
}
if (typeof window !== "undefined" && window.speechSynthesis) {
  _cachedKoFemaleVoice = pickBestKoreanFemaleVoice();
  try {
    window.speechSynthesis.onvoiceschanged = () => { _cachedKoFemaleVoice = pickBestKoreanFemaleVoice(); };
  } catch (e) {}
}

function cleanSpeechText(raw) {
  return String(raw || "")
    .replace(/\[([^\]]+)\]/g, "$1")
    .replace(/[•·]/g, ", ")
    .replace(/→/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

function speakTextNow(text, btnId = null, silentFail = false) {
  stopTTS();
  if (typeof window.speechSynthesis === "undefined") {
    const btn=document.getElementById(btnId);
    if(!silentFail && btn) btn.textContent="이 기기에서 음성을 사용할 수 없어요";
    return;
  }
  try {
    const clean = cleanSpeechText(text);
    const utter = new SpeechSynthesisUtterance(clean);
    const voice = _cachedKoFemaleVoice || pickBestKoreanFemaleVoice();
    if (voice) {
      _cachedKoFemaleVoice = voice;
      utter.voice = voice;
      utter.lang = voice.lang || "ko-KR";
    } else {
      utter.lang = "ko-KR";
    }
    // 뉴스 아나운서처럼 또렷하고 자연스러운 여성 톤
    utter.rate = voice && /online|natural|neural/i.test(voice.name) ? 0.98 : 0.96;
    utter.pitch = voice && /online|natural|neural/i.test(voice.name) ? 1.0 : 1.04;
    utter.onend = () => stopTTS();
    utter.onerror = () => stopTTS();
    _markSpeakingBtn(btnId);
    window.speechSynthesis.speak(utter);
  } catch (e) {}
}

function speakStoredTTS(key, btnId) {
  if (_ttsSpeakingId === btnId) { stopTTS(); return; }
  playAnnouncerAudio(key, btnId, false);
}

/* ==================== AUTH (카카오톡 단일 간편 로그인 · 안심안내 · 마이페이지) ==================== */
function updateHeaderAndHome() {
  applyFontSize();
  const hdrBtn = document.getElementById("btn-auth-hdr");
  const lockIds = ["nav-practice-lock", "nav-real-lock", "nav-result-lock", "nav-deep-lock"];
  const homeCta = document.getElementById("home-main-cta");
  const homeCard = document.getElementById("home-user-card");
  const homeRecBtn = document.getElementById("home-rec-btn");
  const homeTutSubBtn = document.getElementById("home-tut-sub-btn");
  const homeTutPromo = document.getElementById("home-tut-promo-card");
  const loggedIn = !!appData.user;
  const allPracticeDone = isAllPracticeDone();
  const firstTradeDone = typeof dcFirstDone === "function" ? dcFirstDone() : true;

  lockIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = loggedIn ? "none" : "inline-block";
  });

  if (homeTutPromo) {
    homeTutPromo.style.display = loggedIn ? "none" : "block";
  }

  if (appData.user) {
    hdrBtn.textContent = `${appData.user.name}님 · 설정`;
    hdrBtn.setAttribute("aria-label", "내 설정(마이페이지) 열기");
    hdrBtn.classList.add("user-on");
    let recLabel = `배워보기 ${getNextScenarioNum()} 시작하기 →`;
    if (!appData.tutorialDone) recLabel = "처음 사용법 먼저 해보기 →";
    else if (appData.savedStage2) recLabel = `하던 실전 이어하기 (${appData.savedStage2.day>appData.savedStage2.maxDays?"최종 확인일":appData.savedStage2.day+"일차"}) →`;
    else if (allPracticeDone && !appData.realHistory.length) recLabel = "블라인드 실전 도전하기 →";
    else if (allPracticeDone && !firstTradeDone) recLabel = "첫 거래 준비 해 보기 →";
    else if (allPracticeDone) recLabel = "새 실전으로 습관 다지기 →";

    if (homeCta) {
      homeCta.classList.remove("btn-kakao-hero-pulse");
      homeCta.textContent = recLabel.replace(/\s*→$/, "");
    }
    if (homeRecBtn) homeRecBtn.textContent = recLabel;
    if (homeTutSubBtn) homeTutSubBtn.style.display = appData.tutorialDone ? "inline-flex" : "none";
    if (homeCard) {
      homeCard.style.display = "block";
      document.getElementById("home-user-greeting").textContent = `${appData.user.name}님, 편안하게 연습해 보세요`;
      document.getElementById("home-user-progress-text").textContent = !appData.tutorialDone
        ? "주식이 처음이면 처음 사용법부터 익히고, 해본 적이 있으면 건너뛰고 바로 시작하실 수 있어요."
        : appData.savedStage2
          ? `진행 중인 실전(${appData.savedStage2.day>appData.savedStage2.maxDays?"최종 확인일":appData.savedStage2.day+"일차"})이 자동 저장되어 있어요.`
        : "배워보기는 원하는 시장만 골라 체험해도 돼요.";
    }
  } else {
    hdrBtn.textContent = "로그인";
    hdrBtn.setAttribute("aria-label", "로그인 열기");
    hdrBtn.classList.remove("user-on");
    if (homeCta) {
      homeCta.textContent = "카카오톡으로 무료 시작하기";
      homeCta.classList.add("btn-kakao-hero-pulse");
    }
    if (homeCard) homeCard.style.display = "none";
  }
}

function handleHeaderAuthClick() {
  if (appData.user) {
    if (session.active) saveActivePlay();
    renderMyPage();
    showScreen("mypage", null);
  } else {
    openLoginModal("");
  }
}

function setFontSize(size) {
  appData.fontSize = size;
  saveStore();
  applyFontSize();
  renderMyPage();
  document.querySelector?.("#mypage-host [onclick^=setFontSize][aria-pressed=true]")?.focus?.({preventScroll:true});
}

function logoutUser() {
  if (session.active) saveActivePlay();
  session.active = false;
  appData.user = null;
  saveStore();
  updateHeaderAndHome();
  goNav("home");
}

function withdrawUser() {
  openActionConfirm({
    eyebrow: "회원 탈퇴 확인",
    title: "정말 탈퇴하고 기록을 지우시겠어요?",
    desc: "지금까지 저장된 배워보기 진행도와 실전 리포트가 모두 삭제됩니다.",
    okLabel: "탈퇴하고 초기화",
    okClass: "btn-up",
    onConfirm: () => resetAllTestData(),
  });
}

function renderMyPage() {
  const host = document.getElementById("mypage-host");
  if (!host) return;
  const fs = appData.fontSize || "normal";
  const tm = appData.themeMode || "system";
  const resolvedDark = resolveThemeMode() === "dark";
  const isLoggedIn = !!appData.user;
  const chip = (on, label, onclick) => `<button aria-pressed="${on}" class="setup-chip ${on ? "on" : ""}" style="flex:1;text-align:center" onclick="${onclick}">${label}</button>`;
  host.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span class="eyebrow" style="margin:0">마이페이지 · 화면 설정</span>
        <button class="btn btn-soft btn-sm" onclick="if(window.history.state?.entry>1) window.history.back();else goNav('home')">닫기</button>
      </div>
      <h2 class="sec-title">${isLoggedIn ? `${appData.user.name}님 설정` : "화면 모드 · 글씨 · 음성 설정"}</h2>
      <p class="sec-sub" style="margin-bottom:16px">눈이 편한 화면 모드와 글씨 크기, 음성 안내를 자유롭게 바꾸실 수 있어요.</p>

      <div class="setup-label">화면 색상</div>
      <div class="setup-chips">
        ${chip(tm === "system", "시스템 설정", "setThemeMode('system')")}
        ${chip(tm === "light", `<span class="theme-chip-inner">밝은 화면<svg class="theme-ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="#F59E0B" stroke="#F59E0B"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" stroke="#F59E0B"/></svg></span>`, "setThemeMode('light')")}
        ${chip(tm === "dark", `<span class="theme-chip-inner">어두운 화면<svg class="theme-ico-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" fill="#FBBF24" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`, "setThemeMode('dark')")}
      </div>
      <div style="font-size:13.5px;color:var(--text-muted);margin-top:6px;line-height:1.45">
        ${tm === "system"
          ? `현재 기기 설정에 맞춰 <strong>${resolvedDark ? "어두운 화면" : "밝은 화면"}</strong>로 표시 중이에요.`
          : tm === "dark"
            ? "어두운 곳에서도 눈부심이 적은 편안한 어두운 화면예요."
            : "밝고 따뜻한 종이 느낌의 밝은 화면예요."}
      </div>

      <div class="setup-label" style="margin-top:18px">글씨 크기</div>
      <div class="setup-chips">
        ${chip(fs !== "xlarge", "기본", "setFontSize('normal')")}
        ${chip(fs === "xlarge", "크게", "setFontSize('xlarge')")}
      </div>

      <div class="setup-label" style="margin-top:20px">음성 안내 (매일 브리핑 · 리포트)</div>
      <button aria-pressed="${appData.autoVoice}" class="btn btn-outline btn-full hub-voice-btn ${appData.autoVoice ? "voice-on" : "voice-off"}" style="margin-top:4px" onclick="toggleAutoVoice();renderMyPage();document.querySelector(\'.hub-voice-btn\').focus()">
        음성 안내 ${appData.autoVoice ? '켜짐' : '꺼짐'}
        <svg aria-hidden="true" viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="${appData.autoVoice ? 'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6m0-6-6 6'}"/></svg>
      </button>

      <div style="margin-top:22px;padding-top:16px;border-top:1px solid var(--border-light);display:flex;flex-direction:column;gap:8px">
        ${isLoggedIn
          ? `
            <button class="btn btn-outline btn-full" onclick="goNav('home')">홈으로 돌아가기</button>
            <button class="btn btn-soft btn-full" onclick="logoutUser()">로그아웃</button>
            <button class="btn btn-full btn-withdraw-danger" onclick="withdrawUser()">회원 탈퇴</button>
          `
          : `
            <button class="btn btn-kakao" onclick="openLoginModal('')">카카오톡으로 시작하기</button>
            <button class="btn btn-outline btn-full" onclick="goNav('home')">홈으로 돌아가기</button>
          `}
      </div>
    </div>`;
}

// 상단 [사용법] 버튼 클릭 시 확인 팝업 후 처음 사용법으로 진입
function confirmOpenTutorialFromHeader() {
  if (document.getElementById("screen-tutorial")?.classList?.contains("active")) {
    openActionConfirm({
      eyebrow: "처음 사용법 다시 보기",
      title: "처음 사용법을 처음부터 다시 배우겠습니까?",
      desc: "현재 보던 단계를 초기화하고 1단계부터 다시 안내해 드려요.",
      okLabel: "처음부터 다시 하기",
      okClass: "btn-sage",
      onConfirm: () => {
        resetTutPractice();
        renderBasicTutorial();
        window.scrollTo({ top: 0, behavior: "smooth" });
      },
    });
    return;
  }
  openActionConfirm({
    eyebrow: "처음 사용법 안내",
    title: "처음 사용법을 배우겠습니까?",
    desc: "전체 종목·내 주식 보는 법부터 수량 조절(+/−), 구매·판매 확인 창까지 천천히 직접 눌러보며 익힐 수 있어요." +
      (session.active ? "<br/>(지금 진행 중인 연습은 자동 저장됩니다.)" : ""),
    okLabel: "네, 배워볼게요 →",
    okClass: "btn-sage",
    onConfirm: () => {
      if (session.active) saveActivePlay();
      appData.welcomeSeen = true;
      saveStore();
      resetTutPractice();
      renderBasicTutorial();
      showScreen("tutorial", null);
    },
  });
}

// 홈 [처음 사용법 시작하기] 클릭 시 안심 안내 페이지 먼저 표시!
function openTutorialEntry(alwaysShowSafe = false) {
  if (session.active) saveActivePlay();
  if (alwaysShowSafe || !appData.tutorialDone) {
    showScreen("welcome-safe", null);
    return;
  }
  goNav("tutorial");
}

function handleHomeResumeClick() {
  if (!appData.user) { openLoginModal("카카오톡 로그인 후 이어서 진행하실 수 있어요."); return; }
  if (!appData.tutorialDone) { openTutorialEntry(false); return; }
  if (appData.savedStage2) { resumeSavedPlay("stage2"); return; }
  if (appData.lastSavedRef && appData.lastSavedRef.kind === "stage1" && appData.savedStage1[appData.lastSavedRef.scenarioNum]) {
    resumeSavedPlay("stage1", appData.lastSavedRef.scenarioNum);
    return;
  }
  const s1Keys = Object.keys(appData.savedStage1 || {});
  if (s1Keys.length) {
    resumeSavedPlay("stage1", Number(s1Keys[s1Keys.length - 1]));
    return;
  }
  if (isAllPracticeDone()) {
    if (!appData.realHistory.length) { goNav("real"); return; }
    if (typeof dcFirstDone === "function" && !dcFirstDone()) { openFirstTrade(); return; }
    goNav("real");
    return;
  }
  goNav("practice");
}

function handleHomeStartClick() {
  if (!appData.user) {
    openLoginModal("");
    return;
  }
  if (!appData.welcomeSeen && !appData.tutorialDone) {
    showScreen("welcome-safe", null);
    return;
  }
  handleHomeResumeClick();
}

function resetWelcomeChoiceView() {
  const mainBox = document.getElementById("welcome-exp-choice-main");
  const destBox = document.getElementById("welcome-exp-dest-box");
  if (mainBox) mainBox.style.display = "block";
  if (destBox) destBox.style.display = "none";
}

function openExperiencedStartChoice() {
  playSfx("tick");
  const mainBox = document.getElementById("welcome-exp-choice-main");
  const destBox = document.getElementById("welcome-exp-dest-box");
  if (mainBox) mainBox.style.display = "none";
  if (destBox) destBox.style.display = "block";
  ensureVisibleAboveBottomBar("#welcome-exp-dest-box");
}

function startFromExperiencedChoice(target = "practice") {
  const dest = target === "real" ? "real" : "practice";
  appData.welcomeSeen = true;
  appData.tutorialDone = true;
  saveStore();
  updateHeaderAndHome();
  resetWelcomeChoiceView();
  if (!appData.user) {
    _pendingNav = dest;
    openLoginModal("로그인하시면 배워보기 · 실전 · 결과 · 심화학습을 무료로 이용하실 수 있어요.");
    return;
  }
  goNav(dest);
}

function startTutorialFromWelcome() {
  appData.welcomeSeen = true;
  saveStore();
  resetWelcomeChoiceView();
  resetTutPractice();
  renderBasicTutorial();
  showScreen("tutorial", null);
}

function openLoginModal(notice) {
  const sub = document.getElementById("login-modal-sub");
  if (sub) {
    sub.textContent = notice || "아이디·비밀번호 없이 연습 기록이 자동 저장돼요.";
  }
  openModal("modal-login");
}

let _postVoiceFirstVisit = false;
function proceedAfterLoginFlow() {
  const isFirstVisit = _postVoiceFirstVisit;
  _postVoiceFirstVisit = false;
  if (isFirstVisit && !_pendingNav) {
    showScreen("welcome-safe", null);
  } else if (_pendingNav === "start_sc1") {
    _pendingNav = null;
    startStage1Scenario(1);
  } else if (_pendingNav) {
    const target = _pendingNav;
    _pendingNav = null;
    goNav(target);
  } else {
    goNav("home");
  }
}

function chooseInitialVoiceMode(isAuto) {
  appData.autoVoice = !!isAuto;
  appData.voiceChoiceDone = true;
  saveStore();
  closeModal("modal-voice-choice");
  playSfx("tick");
  proceedAfterLoginFlow();
}

function socialLogin(provider) {
  const isFirstVisit = !appData.welcomeSeen && !appData.tutorialDone;
  const needVoiceChoice = !appData.voiceChoiceDone;
  appData.user = { provider: "kakao", name: "김영수" };
  saveStore();
  closeModal("modal-login");
  updateHeaderAndHome();
  playSfx("win");

  _postVoiceFirstVisit = isFirstVisit;
  if (needVoiceChoice) {
    openModal("modal-voice-choice");
    return;
  }
  proceedAfterLoginFlow();
}


// 설명과 조작을 분리하고 연습 회차와 별개로 시연한다.
const TUT_STEPS = [
  ["연습용 돈으로 시작해요","은행 계좌와 연결되지 않아요. 화면 위 ‘전체종목’ 탭을 누르면 사고팔 수 있는 회사들이 나와요.","전체종목","오늘 아침 경제 한 줄 · 연습용 돈 10,000,000원"],
  ["세 가지 탭을 살펴봐요","‘첫 화면’은 내 자산과 내 주식, ‘전체종목’은 모든 회사, ‘관심종목’은 하트를 누른 회사예요. ‘전체종목’을 눌러 회사들을 볼게요.","전체종목","첫 화면 · 전체종목 · 관심종목"],
  ["가격 옆의 숫자를 읽어 봐요","빨간 ▲는 올랐고 파란 ▼는 내렸다는 뜻이에요. 같은 3,000원이라도 10만 원에서 오르면 3%, 20만 원에서 오르면 1.5%예요. 오른 비율이 더 큰 삼성전자를 눌러 보세요.","삼성전자 100,000원 ▲ +3,000원 (+3.0%)","현대차 200,000원 ▲ +3,000원 (+1.5%)<br>KB금융 49,000원 ▼ −1,000원 (−2.0%)"],
  ["주문 화면을 열어 봐요","‘구매하기’를 눌러도 바로 사지지 않아요. 몇 주를 살지 정하는 화면부터 열려요.","구매하기","삼성전자 · 한 주 100,000원","up"],
  ["한 주 더해 볼까요?","주식 한 개를 한 주라고 해요. 연습으로 10주를 적어 두었어요. 오른쪽 더하기를 눌러 11주로 바꿔 보세요.","+","10주","plus"],
  ["한 주 빼 보세요","11주가 됐어요. 수량을 잘못 적었다면 왼쪽 빼기를 눌러요. 10주로 돌아가 볼게요.","−","11주","minus"],
  ["주문할 금액을 확인해요","한 주 10만 원에 10주면 100만 원이에요. 수수료 150원이 더 들어요. ‘10주 구매하기’를 눌러 확인 창으로 가세요.","10주 구매하기","삼성전자 10주 · 최종 금액 1,000,150원","up"],
  ["회사 이름과 수량이 맞나요?","삼성전자 10주가 맞는지 살펴보세요. 매수는 구매한다는 뜻이에요. 틀렸다면 취소하고 다시 입력하세요.","10주 매수 확정","삼성전자 10주 · 수수료 포함 1,000,150원","up"],
  ["구매한 기록을 찾아봐요","주문내역을 누르면 언제 몇 주를 얼마에 샀는지 보여요.","→ 주문내역","구매 완료 · 남은 돈 8,999,850원"],
  ["주문 한 건을 눌러 보세요","한 주 가격과 최종 금액은 달라요. 거래를 눌러 수수료까지 확인해요.","1일차 삼성전자 10주 구매 완료 · 주당 100,000원","주문내역"],
  ["거래 비용도 내 돈이에요","100만 원어치를 사고 수수료 150원까지 냈어요. 창을 닫아 보세요.","닫기","주문 상세 정보 · 최종 금액 1,000,150원"],
  ["매매 화면으로 돌아가요","왼쪽 위의 뒤로 버튼을 누르면 전에 보던 화면으로 돌아가요. 이미 산 주식도 그대로 있어요.","← 뒤로","주문내역"],
  ["다음 거래일로 가요","내 주식에서 가진 수량을 볼 수 있어요. ‘다음 날로’를 누르고 확인하면 다음 아침으로 넘어가요. 지난날의 주문은 바꿀 수 없어요.","다음 날로 (2일차) →","내 주식 · 삼성전자 10주 · 내 평균 100,000원"],
  ["내 주식에서 변화를 살펴요","오늘은 한 주에 104,000원이에요. 한 주에 4,000원씩, 10주면 4만 원 올랐어요. 아직 팔기 전이라 다시 내릴 수도 있어요. 삼성전자를 눌러 보세요.","삼성전자 10주 · 내 수익 +40,000원","내 주식 · 2일차"],
  ["이번에는 팔아 봐요","판매는 가진 주식을 파는 거예요. 매도라고도 해요. 파란 판매하기를 눌러 보세요.","판매하기","삼성전자 · 10주 보유","down"],
  ["팔 수량을 확인해요","10주를 가지고 있으니 10주까지만 팔 수 있어요. 이번에는 가진 10주를 모두 파는 연습이에요.","10주 판매하기","한 주 104,000원 × 10주","down"],
  ["최종 금액을 확인해요","104만 원에서 수수료 156원과 세금 2,080원을 빼요. 실제로 들어오는 연습용 돈은 1,037,764원이에요.","10주 매도 확정","삼성전자 10주 · 최종 금액 1,037,764원","down"]
];
function resetTutPractice(){Object.assign(tutState,{step:0,action:false});}
function tutPrevStep(){
  if(tutState.action) tutState.action=false;
  else if(tutState.step>0){tutState.step--;tutState.action=true;}
  renderBasicTutorial();
}
function tutNextStep(){
  if(tutState.action || tutState.step>=TUT_STEPS.length) return;
  tutState.action=true;
  renderBasicTutorial();
}
function tutAction(step){
  if(step!==tutState.step || !tutState.action) return;
  tutState.action=false;
  if(++tutState.step===TUT_STEPS.length){
    const gain=40000-calcFee(1000000)-calcFee(1040000)-calcTax(1040000);
    Object.assign(tutState,{cash:INITIAL_CASH+gain,lastPnl:gain,inputQty:10});
    appData.tutorialDone=appData.welcomeSeen=true;
    saveStore();
    updateHeaderAndHome();
  }
  renderBasicTutorial();
}

// 하단 고정 바에 버튼·확인 카드가 가릴 때만 딱 필요한 만큼만 부드럽게 올려줌
function ensureVisibleAboveBottomBar(selector, bottomMargin = 82) {
  setTimeout(() => {
    const target = document.querySelector(selector);
    if (!target || typeof target.getBoundingClientRect !== "function") return;
    const rect = target.getBoundingClientRect();
    const viewH = window.innerHeight || 740;
    const safeBottom = viewH - bottomMargin;
    if (rect.bottom > safeBottom) {
      const overflow = rect.bottom - safeBottom + 10;
      window.scrollTo({ top: Math.max(0, (window.scrollY || 0) + overflow), behavior: "smooth" });
    }
  }, 60);
}

function renderBasicTutorial() {
  const host = document.getElementById("tutorial-host");
  if (!host) return;
  stopTTS();
  const s = tutState.step;

  // 처음 사용법 완료 축하 화면
  if (s >= TUT_STEPS.length) {
    const tutInvested = Math.max(1, (tutState.inputQty || 10) * 100000);
    const tutPnlPct = ((tutState.lastPnl / tutInvested) * 100).toFixed(1);
    host.innerHTML = `
      <div class="card" style="text-align:center;padding:22px 18px">
        <span class="eyebrow">처음 사용법 완료!</span>
<h2 class="sec-title">구매와 판매를 해 보셨어요!</h2><p>이번에는 값이 오른 예시예요. 실제로는 손실도 날 수 있어요. 실제 시장가 주문은 화면에서 본 가격과 다른 가격에 거래될 수도 있어요.</p>
        <div class="asset-grid num" style="text-align:left;margin-bottom:14px">
          <div class="asset-cell"><label>연습 최종 현금</label><strong style="color:var(--sage)">${fmt(tutState.cash)}원</strong></div>
          <div class="asset-cell"><label>이번 연습 수익</label><strong class="up">▲ +${fmt(tutState.lastPnl)}원 (+${tutPnlPct}%)</strong></div>
        </div>
        <div class="goal-strip" style="text-align:left;margin-bottom:14px;line-height:1.7">
          <strong style="font-size:17px">딱 3가지만 기억하세요</strong><br/>
          • <strong>빨강(▲)</strong>은 오른 것, <strong>파랑(▼)</strong>은 내린 것이에요<br/>
          • 종목 아래 고정된 <strong>[구매하기 · 판매하기]</strong>로 바로 주문해요<br/>
          • 헷갈릴 땐 맨 위 <strong>[? 도움말]</strong>을 언제든 눌러보세요
        </div>
        <div class="safe-confirm-box" style="text-align:left;margin-bottom:14px;font-size:14.5px">
          <strong>어디서부터 시작할까요?</strong><br/>
          먼저 <strong>[배워보기]</strong>를 추천드려요. 사용법을 한 번 더 연습하시거나 <strong>[실전]</strong>으로 바로 가실 수도 있어요!
        </div>
        <div style="display:flex;flex-direction:column;gap:10px">
          <button class="btn btn-full btn-stage1-cta" onclick="completeBasicTutorial('start_sc1')">
            [배워보기] 시작하기 (권장) →
          </button>
          <button class="btn btn-soft btn-full" style="min-height:50px" onclick="resetTutPractice();renderBasicTutorial()">
            처음 사용법 한 번 더 연습하기
          </button>
          <button class="btn btn-outline btn-full" style="min-height:50px" onclick="completeBasicTutorial('real')">
            [실전] 바로 도전하기 →
          </button>
        </div>
      </div>`;
    focusPage(host); return;
  }


  const [title,desc,label,context,kind]=TUT_STEPS[s], active=tutState.action;
  _ttsTexts.tut=title+". "+desc;
  const adjust=kind==="plus" || kind==="minus";
  const target=`<button ${active?"":"disabled"} class="btn btn-${adjust||[1,2,8,9,11,13].includes(s)?"soft":kind||"sage"} ${active?"lesson-focus":""}"
    ${adjust?`aria-label="${s===4?"한 주 더하기":"한 주 빼기"}"`:""} onclick="tutAction(${s})">${s===2?`<span>삼성전자</span><span class="up">100,000원 ▲ +3.0%</span>`:label}</button>`;
  const example=adjust?`<div class="demo-row">${s===4?'<button disabled>−</button>':target}<b>${context}</b>${s===5?'<button disabled>+</button>':target}</div>`
    :s===1?`<div class="demo-row"><span>첫 화면</span>${target}<span>관심종목</span></div>`
    :s===0?`<p>${context}</p><p>→ 주문내역</p>${target}`
    :s===2?`${target}<p>${context}</p>`
    :s===11?`${target} ${context}`:`<p>${context}</p>${target}`;
  host.innerHTML=`<section class="card lesson">
    <div class="row-kv"><b>처음 사용법 · ${s+1} / ${TUT_STEPS.length}</b><button class="tts-btn" id="btn-tts-tut" data-idle-label="소리 듣기" onclick="speakStoredTTS('tut','btn-tts-tut')">소리 듣기</button></div>
    <div class="lesson-copy ${active?"":"lesson-focus"}" tabindex="-1" role="group" aria-label="${title}. ${desc}">
      <h2>${title}</h2><p>${desc}</p>
      ${active?"":'<button class="btn btn-sage btn-full" onclick="tutNextStep()">다음 →</button>'}
    </div>
    <div class="demo demo-${s}" ${active?"":"inert"}>${example}</div>
    <div class="row-kv"><button class="cost-link" ${s||active?"":"disabled"} onclick="tutPrevStep()">← 이전</button>
    <button class="cost-link" onclick="completeBasicTutorial('practice')">건너뛰기</button></div></section>`;
  focusPage(host);
}

function completeBasicTutorial(dest = "start_sc1") {
  const target = dest === true ? "start_sc1" : dest === false ? "practice" : (dest || "start_sc1");
  appData.tutorialDone = true;
  appData.welcomeSeen = true;
  saveStore();
  updateHeaderAndHome();
  if (!appData.user) {
    _pendingNav = target;
    openLoginModal("로그인하시면 배워보기 · 실전 · 결과 · 심화학습을 무료로 이용하실 수 있어요.");
    return;
  }
  if (target === "start_sc1") startStage1Scenario(1);
  else goNav(target);
}

/* ==================== 도움말 39개 초간단 용어 사전 (1단어 = 1설명 · 검색 · 자세히 · 아나운서 음성 · [?] 연동) ==================== */
function termLink(termId, displayLabel) {
  return `<button type="button" class="term-link" aria-label="${displayLabel} 뜻 보기" onclick="event.stopPropagation();event.preventDefault();openTermDetail('${termId}')">${displayLabel}<span class="term-bang" aria-hidden="true">?</span></button>`;
}

function linkifyTermsInText(rawText) {
  let out = String(rawText || "");
  const rules = [
    ["인플레이션(물가 상승)", "inflation"],
    ["인플레이션", "inflation"],
    ["배당수익률", "dividend"],
    ["배당기준일", "exdiv_record"],
    ["배당락일", "exdiv_drop"],
    ["배당락", "exdiv_drop"],
    ["이동평균선", "ind_ma"],
    ["볼린저밴드", "ind_bb"],
    ["매물대", "ind_vp"],
    ["신용·미수", "margin_credit"],
    ["D+2", "dplus2"],
    ["호가창", "orderbook"],
    ["예수금", "deposit_cash"],
    ["기준금리", "baserate"],
    ["부채비율", "debtratio"],
    ["영업이익", "opprofit"],
    ["시가총액", "marketcap"],
    ["유상증자", "rightsissue"],
    ["거래정지", "halt"],
    ["분산투자", "diversify"],
    ["손실 한도", "stoploss"],
    ["수수료", "fee"],
    ["세금", "tax"],
    ["시장가", "market_order"],
    ["지정가", "limit_order"],
    ["전일 대비", "dayret"],
    ["거래량", "volume"],
    ["코스피", "kospi"],
  ["빨간 20일선", "ma20"],
    ["환율", "fx"],
    ["채권", "bond"],
    ["금리", "interest"],
    ["공시", "disclosure"],
    ["시가", "price_open"],
    ["고가", "price_high"],
    ["저가", "price_low"],
    ["종가", "price_close"],
    ["PER", "per"],
    ["ROE", "roe"],
    ["OBV", "ind_obv"],
    ["RSI", "ind_rsi"],
  ];
  const tokens = [];
  rules.forEach(([word, id]) => {
    const idx = out.indexOf(word);
    if (idx !== -1) {
      const placeholder = `@@TERM_${tokens.length}@@`;
      tokens.push({ placeholder, html: termLink(id, word) });
      out = out.slice(0, idx) + placeholder + out.slice(idx + word.length);
    }
  });
  tokens.forEach((t) => { out = out.replace(t.placeholder, t.html); });
  return out;
}

// 어르신 실전 자주 묻는 질문 10가지 (쉬운 우리말 · 원화 예시 · 열면 바로 해결 버튼!)
const COST_TEXT = "주식마당의 2027년 연습 기준이에요. 주식을 사고팔 때마다 증권사에 거래 금액의 0.015%를 수수료로 내요. 팔 때만 판매 금액의 0.20%를 세금으로 더 내요. 손해를 보고 팔아도 내요. 각각 1원 미만은 버려요.";
const HELP_FAQS = [
  {group:"주문과 비용",items:[
    {id:"fees2027", q:"수수료와 세금은 왜 내나요?", a:COST_TEXT + "<br>100만 원어치를 사면 150원을 더 내고, 100만 원어치를 팔면 2,150원을 뺀 997,850원을 받아요. 실제 비용은 증권사와 계좌, 상품, 거래 시점에 따라 달라져요."},
    {id:"review", q:"마지막 날에도 사고팔 수 있나요?", a:"네. 마지막 거래를 마치면 다음 거래일 오전 9시 가격으로 최종 자산을 계산해요. 그때는 종목과 주문내역만 살펴볼 수 있어요."},
    {id:"reader", q:"휴대전화가 읽어 주는 소리와 겹쳐요.", a:"오른쪽 위 설정에서 음성 안내를 꺼 주세요. 휴대전화의 화면 읽기 기능은 계속 쓸 수 있어요. 차트 아래에서 날짜별 가격을 글로도 확인할 수 있어요."}
  ]},
  {
    group: "안심 · 이용 순서",
    items: [
      {
        id: "faq_money",
        q: "진짜 제 은행 통장에서 돈이 빠져나가나요?",
        a: "절대 아니에요! 실제 은행·증권 계좌와 전혀 연결되지 않아요. 주식마당이 드리는 <strong>연습용 돈 1,000만 원</strong>으로만 연습하니, 마이너스가 나도 실제 돈은 0원입니다.",
        actions: [],
      },
      {
        id: "faq_order",
        q: "어떤 순서대로 이용하면 되나요?",
        a: "처음 사용법에서 버튼을 익히고, 배워보기에서는 궁금한 시장만 골라 보세요. 로그인 후 실전이나 심화학습부터 시작해도 돼요.",
        actions: [
          { label: "배워보기 목록으로 이동 →", action: "practice", primary: true },
          { label: "처음 사용법 해보기", action: "tutorial" },
        ],
      },
      {
        id: "faq_blind",
        q: "실전에서는 회사 이름이 왜 '반도체 A'처럼 가려져 있나요?",
        a: "배워보기에서는 회사 이름을 공개해요. 실전에서는 이름만 보고 판단하지 않도록 업종과 알파벳으로 표시해요. 시범판에는 모의 기업도 포함돼요.",
        actions: [
          { label: "지난 결과 기록 보기 →", action: "result" },
        ],
      },
    ],
  },
  {
    group: "쓰다가 막혔을 때",
    items: [
      {
        id: "faq_nextday",
        q: "시간이 왜 안 지나가요? 다음 날로 어떻게 넘어가요?",
        a: "천천히 생각하실 수 있게 시간이 저절로 지나가지 않아요. 화면 맨 아래 <strong>[다음 날로]</strong> 버튼을 직접 눌러야 하루가 넘어갑니다.",
        actions: [],
      },
      {
        id: "faq_chartcolor",
        q: "가격 옆의 빨강·파랑과 차트의 빨간 선은 무엇인가요?",
        a: "가격 옆 ▲는 올랐다는 뜻이고 ▼는 내렸다는 뜻이에요. 차트의 보조지표에서 이동평균선을 켜면 5일선은 초록, 20일선은 빨강, 60일선은 주황, 120일선은 보라로 표시돼요. 20일선은 최근 20거래일의 평균 가격을 이은 선이에요.",
        actions: [
          { label: "빨강 듣기 ›", action: "term_red" },
          { label: "파랑 듣기 ›", action: "term_blue" },
          { label: "20일선 듣기 ›", action: "term_ma20" },
        ],
      },
      {
        id: "faq_pct_vs_won",
        q: "20만 원짜리 +3,000원 vs 10만 원짜리 +3,000원, 뭐가 더 번 건가요?",
        a: "같은 <strong>100만 원</strong>을 투자했다면 <strong>10만 원짜리(+3.0% = +3만 원)</strong>가 <strong>20만 원짜리(+1.5% = +1.5만 원)</strong>보다 2배 더 벌어요! 1주 가격(원)보다 <strong>오른 비율(%)</strong>이 내 수익을 결정합니다.",
        actions: [
          { label: "처음 사용법에서 직접 비교해 보기 →", action: "tutorial", primary: true },
        ],
      },
      {
        id: "faq_howto",
        q: "버튼 누르는 법을 까먹었거나, 주문 버튼이 안 눌려요",
        a: "• 버튼이 헷갈릴 땐 <strong>처음 사용법</strong>으로 빛나는 버튼만 다시 따라 해보세요.<br/>• 구매·판매 버튼이 흐릴 땐 오늘 <strong>거래정지</strong> 날이거나 팔 주식이 없을 때예요. [다음 날로]를 누르면 풀립니다.",
        actions: [
          { label: "처음 사용법 바로 시작하기 →", action: "tutorial", primary: true },
          { label: "거래정지 설명 듣기 ›", action: "term_halt" },
        ],
      },
      {
        id: "faq_feetax",
        q: "주식을 팔았는데 왜 금액이 조금 덜 들어왔나요?",
        a: "주식마당에서는 100만 원어치를 팔면 수수료 150원과 세금 2,000원을 빼고 997,850원을 받아요.",
        actions: [
          { label: "수수료 설명 듣기 ›", action: "term_fee" },
          { label: "세금 설명 듣기 ›", action: "term_tax" },
        ],
      },
    ],
  },
  {
    group: "글씨 · 소리 · 저장 · 실제 앱",
    items: [
      {
        id: "faq_fontsize",
        q: "글씨 크기, 어두운 화면, 아나운서 음성을 바꾸고 싶어요",
        a: "<strong>내 설정(오른쪽 위 이름 버튼)</strong>에서 <strong>화면 모드(시스템 설정 · 밝은 화면 · 어두운 화면)</strong>, 글씨 크기(<strong>기본 · 크게</strong>), 매일 경제 브리핑 자동 음성을 자유롭게 바꿀 수 있어요.",
        actions: [
          { label: "내 설정(화면·글씨·음성)으로 이동 →", action: "mypage", primary: true },
        ],
      },
      {
        id: "faq_save",
        q: "중간에 화면을 닫거나 [포기]를 누르면 어떻게 되나요?",
        a: "• 화면을 닫아도 주식을 사고팔거나 [다음 날로]를 누를 때마다 <strong>자동 저장</strong>돼요.<br/>• <strong>[포기]</strong>를 누르면 진행 중인 배워보기·실전 판이 취소되며, 실전 포기 시에는 결과 리포트가 저장되지 않고 언제든 새로 시작할 수 있어요.",
        actions: [
          { label: "홈으로 이동 →", action: "home" },
        ],
      },
      {
        id: "faq_realapp",
        q: "연습 끝내고 실제 주식 앱은 어떻게 써요?",
        a: "실제 주식 앱에선 평일 <strong>오전 9시~오후 3시 30분</strong> 실시간 변동, <strong>호가창·지정가</strong>, <strong>이틀 뒤(D+2) 출금</strong>, <strong>커뮤니티 소문 구별</strong>을 아시면 훨씬 편해요. <strong>심화학습</strong>의 <strong>깊이 배우기</strong>와 <strong>첫 거래 준비</strong>로 차근차근 익혀보세요!",
        actions: [
          { label: "심화학습 보러가기 →", action: "deep", primary: true },
        ],
      },
    ],
  },
];

let _openHelpFaqId = "faq_money";

function openHelpPopup() {
  _openHelpFaqId = null;
  renderHelpFaqList();
  openModal("modal-help");
}

function toggleHelpFaq(id) {
  _openHelpFaqId = _openHelpFaqId === id ? null : id;
  playSfx("tick");
  renderHelpFaqList();
}

function renderHelpFaqList() {
  const host = document.getElementById("help-faq-list");
  if (!host) return;
  host.innerHTML = HELP_FAQS.map((sec) => `
    <div class="help-faq-group">
      <div class="help-faq-group-title">${sec.group}</div>
      <div class="help-faq-items">
        ${sec.items.map((item) => {
          const isOpen = _openHelpFaqId === item.id;
          return `
            <div class="help-faq-item ${isOpen ? "open" : ""}">
              <button type="button" class="help-faq-q" aria-expanded="${isOpen}" onclick="toggleHelpFaq('${item.id}')">
                <span class="help-faq-q-txt">Q. ${item.q}</span>
                <span class="help-faq-chev">${isOpen ? "▲" : "▼"}</span>
              </button>
              ${isOpen ? `
                <div class="help-faq-a">
                  <p>${item.a}</p>
                  ${item.actions && item.actions.length ? `
                    <div class="help-faq-actions">
                      ${item.actions.map((act) => `
                        <button type="button" class="help-faq-act-btn ${act.primary ? "primary" : ""}" onclick="runHelpAction('${act.action}')">${act.label}</button>
                      `).join("")}
                    </div>` : ""}
                </div>` : ""}
            </div>`;
        }).join("")}
      </div>
    </div>`).join("");
}

function runHelpAction(action) {
  playSfx("tick");
  if (action === "term_fee") { openTermDetail("fee"); return; }
  if (action === "term_tax") { openTermDetail("tax"); return; }
  if (action === "term_halt") { openTermDetail("halt"); return; }
  if (action === "term_red") { openTermDetail("red_up"); return; }
  if (action === "term_blue") { openTermDetail("blue_down"); return; }
  if (action === "term_ma20") { openTermDetail("ma20"); return; }
  closeModal("modal-help");
  stopTTS();
  if (action === "mypage") {
    if (session.active) saveActivePlay();
    renderMyPage();
    showScreen("mypage", null);
  } else if (action === "tutorial") {
    openTutorialEntry(false);
  } else if (action === "practice") {
    goNav("practice");
  } else if (action === "home") {
    goNav("home");
  } else if (action === "deep") {
    goNav("deep");
  } else if (action === "result") {
    goNav("result");
  }
}

function openTermDetail(termId) {
  const g = HELP_GLOSSARY.find((x) => x.id === termId);
  if (!g) return;
  const body = document.getElementById("term-detail-body");
  if (!body) return;
  stopTTS();
  _ttsTexts.termDetail = `${g.term}. ${g.shortDesc} ${g.detailDesc}`;
  _ttsAudioKeys.termDetail = ["ma20","fee","tax"].includes(termId) ? null : `gl_${g.id}`;

  const relChips = (g.relatedIds || [])
    .map((rid) => HELP_GLOSSARY.find((x) => x.id === rid))
    .filter(Boolean)
    .map((rg) => `<button type="button" class="term-related-btn" onclick="openTermDetail('${rg.id}')">${rg.term} ›</button>`)
    .join("");

  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <h3 style="margin:0;font-size:21px;color:var(--sage)">${g.term}</h3>
      <button id="btn-tts-term-detail" class="tts-btn" data-idle-label="음성으로 듣기" onclick="speakStoredTTS('termDetail', 'btn-tts-term-detail')">음성으로 듣기</button>
    </div>
    <div class="goal-strip" style="margin-bottom:12px">
      <strong>쉽게 한 줄:</strong> ${g.shortDesc}
    </div>
    <p style="font-size:16.5px;line-height:1.75;color:var(--text);word-break:keep-all">${g.detailDesc}</p>
    ${relChips ? `
      <div class="term-related-wrap">
        <span class="term-related-lbl">함께 보면 좋은 단어</span>
        ${relChips}
      </div>` : ""}
  `;
  openModal("modal-term-detail");
}

function getVisibleStockNews(st, day = session.day) {
  return (st.news || [])
    .filter((n) => n.day <= day && n.day >= day - 3)
    .sort((a, b) => b.day - a.day);
}

function getVisibleStockDisclosures(st, day = session.day) {
  return (st.disclosures || [])
    .filter((d) => d.day <= day)
    .sort((a, b) => b.day - a.day);
}

function fmtRelativeBizDay(itemDay, curDay = session.day) {
  const diff = curDay - itemDay;
  if (diff <= 0) return "오늘 09시 전";
  return `${diff}일 전`;
}

function fmtEokWon(val) {
  if (val === null || val === undefined || isNaN(val)) return "-";
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(val);
  if (abs >= 10000) {
    const jo = (abs / 10000).toFixed(1).replace(/\.0$/, "");
    return `${sign}${jo}조원`;
  }
  if (abs >= 100) {
    return `${sign}${Math.round(abs).toLocaleString("ko-KR")}억원`;
  }
  const dec = Number(abs.toFixed(1)).toString();
  return `${sign}${dec}억원`;
}

function renderQuarterlyFinChart(st) {
  const rows = (typeof QUARTERLY_FINANCIALS !== "undefined" && QUARTERLY_FINANCIALS[st.id]) || st.quarters || [];
  if (!rows.length) return "";

  const isBlind = session.kind === "stage2";
  const blindLabels = ["4분기 전", "3분기 전", "2분기 전", "직전", "최근"];
  const rawIdx = session.selectedFinQIdx;
  const selIdx = (typeof rawIdx === "number" && rawIdx >= 0 && rawIdx < rows.length) ? rawIdx : rows.length - 1;
  const cur = rows[selIdx];

  const W = 360;
  const plotTop = 18;
  const plotBottom = 166;
  const plotH = plotBottom - plotTop;
  const padX = 12;
  const colW = (W - padX * 2) / rows.length;
  const barW = 13;
  const barGap = 3;
  const groupW = barW * 3 + barGap * 2;

  const allVals = [];
  rows.forEach((q) => { allVals.push(q.rev, q.op, q.ni); });
  const maxPos = Math.max(1, ...allVals);
  const minNeg = Math.min(0, ...allVals);

  let zeroY = plotBottom;
  let posSpan = plotH;
  let negSpan = 0;
  if (minNeg < 0) {
    const rawNegRatio = Math.abs(minNeg) / (maxPos + Math.abs(minNeg));
    const negRatio = Math.max(0.16, Math.min(0.42, rawNegRatio));
    negSpan = Math.round(plotH * negRatio);
    posSpan = plotH - negSpan;
    zeroY = plotTop + posSpan;
  }

  const gridYs = [
    plotTop,
    Math.round(plotTop + posSpan / 3),
    Math.round(plotTop + (posSpan * 2) / 3),
  ];
  const gridSvg = gridYs
    .map((y) => `<line x1="6" y1="${y}" x2="${W - 6}" y2="${y}" stroke="var(--fq-grid)" stroke-width="1" />`)
    .join("")
    + `<line x1="6" y1="${zeroY}" x2="${W - 6}" y2="${zeroY}" stroke="var(--fq-zero)" stroke-width="1.2" />`
    + (minNeg < 0 ? `<line x1="6" y1="${plotBottom}" x2="${W - 6}" y2="${plotBottom}" stroke="var(--fq-grid)" stroke-width="1" />` : "");

  function barPath(x, y0, h, isNeg) {
    const r = Math.min(3.5, h / 2, barW / 2);
    if (!isNeg) {
      const top = y0 - h;
      return `M${x},${y0} L${x},${top + r} Q${x},${top} ${x + r},${top} L${x + barW - r},${top} Q${x + barW},${top} ${x + barW},${top + r} L${x + barW},${y0} Z`;
    }
    const bot = y0 + h;
    return `M${x},${y0} L${x},${bot - r} Q${x},${bot} ${x + r},${bot} L${x + barW - r},${bot} Q${x + barW},${bot} ${x + barW},${bot - r} L${x + barW},${y0} Z`;
  }

  const colsSvg = rows.map((q, idx) => {
    const isSel = idx === selIdx;
    const cx = padX + colW * idx + colW / 2;
    const gx = cx - groupW / 2;
    const vals = [q.rev, q.op, q.ni];
    const fills = isSel
      ? ["var(--fq-rev)", "var(--fq-op)", "var(--fq-ni)"]
      : ["var(--fq-dim-1)", "var(--fq-dim-2)", "var(--fq-dim-3)"];

    const bars = vals.map((v, bi) => {
      const bx = +(gx + bi * (barW + barGap)).toFixed(1);
      if (v === 0) {
        return `<rect x="${bx}" y="${zeroY - 1.5}" width="${barW}" height="3" rx="1.5" fill="${fills[bi]}" />`;
      }
      const isNeg = v < 0;
      const rawH = isNeg
        ? (Math.abs(v) / Math.abs(minNeg)) * (negSpan - 4)
        : (v / maxPos) * (posSpan - 4);
      const h = Math.max(4.5, Math.round(rawH * 10) / 10);
      return `<path d="${barPath(bx, zeroY, h, isNeg)}" fill="${fills[bi]}" />`;
    }).join("");

    const lbl = isBlind
      ? (blindLabels[idx + (blindLabels.length - rows.length)] || `${idx + 1}분기`)
      : q.l;

    return `
      <g class="fq-col ${isSel ? "selected" : ""}" onclick="selectFinQuarter(${idx})" role="button" aria-pressed="${isSel}" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();selectFinQuarter(${idx})}" tabindex="0" aria-label="${lbl} 실적 보기">
        <rect x="${(padX + colW * idx).toFixed(1)}" y="4" width="${colW.toFixed(1)}" height="196" fill="transparent" />
        ${bars}
        <text x="${cx.toFixed(1)}" y="191" text-anchor="middle" font-size="11.5" font-weight="${isSel ? "800" : "600"}" fill="${isSel ? "var(--fq-lbl-on)" : "var(--fq-lbl)"}">${lbl}</text>
      </g>`;
  }).join("");

  const activeLabel = isBlind
    ? (blindLabels[selIdx + (blindLabels.length - rows.length)] || "")
    : cur.l;

  return `
    <div class="fin-qchart-card">
      <div class="fin-qchart-head">
        <div>
          <div class="fin-qchart-title">재무</div>
          <div class="fin-qchart-sub">${isBlind ? "모의 5분기 실적 · 분기를 눌러 확인해요" : "최근 5분기 실적 (공시 기준) · 분기를 눌러 확인해요"}</div>
        </div>
        <span class="fin-qchart-pill">분기</span>
      </div>
      <div class="fin-qchart-svg-wrap">
        <svg viewBox="0 0 ${W} 212" class="fin-qchart-svg" aria-label="분기별 매출 영업이익 순이익 막대그래프">
          ${gridSvg}
          ${colsSvg}
        </svg>
      </div>
      <div class="fin-qchart-metrics" aria-live="polite">
        <div class="fq-metric">
          <div class="fq-metric-lbl"><span class="fq-dot rev"></span>매출</div>
          <div class="fq-metric-val num">${fmtEokWon(cur.rev)}</div>
        </div>
        <div class="fq-metric">
          <div class="fq-metric-lbl"><span class="fq-dot op"></span>영업이익</div>
          <div class="fq-metric-val num ${cur.op < 0 ? "neg" : ""}">${fmtEokWon(cur.op)}</div>
        </div>
        <div class="fq-metric">
          <div class="fq-metric-lbl"><span class="fq-dot ni"></span>순이익</div>
          <div class="fq-metric-val num ${cur.ni < 0 ? "neg" : ""}">${fmtEokWon(cur.ni)}</div>
        </div>
      </div>
      <div class="fin-qchart-foot">선택된 분기: <strong>${activeLabel}</strong> · 기준선(0) 아래 막대는 적자를 뜻해요.</div>
    </div>`;
}

function selectFinQuarter(idx) {
  session.selectedFinQIdx = idx;
  playSfx("tick");
  const st = session.stocks.find((x) => x.id === session.selectedId);
  const box = document.getElementById("detail-tab-body");
  if (st && box && session.detailMainTab === "fin") {
    box.innerHTML = renderDetailTabBody(st, "fin");
    box.querySelector?.(".fq-col.selected")?.focus?.({preventScroll:true});
  }
}

function renderDetailTabBody(st, tab) {
  if (tab === "mine") return orderHistory(st.id);
  const newsList = getVisibleStockNews(st, session.day);
  const discList = getVisibleStockDisclosures(st, session.day);
  const r = st.ratios || {};

  if (tab === "news") {
    if (!newsList.length) {
      return `<div class="info-empty-box">최근 3영업일 동안 새로 나온 기업 뉴스가 없어요.</div>`;
    }
    return `
      <div class="info-acc-list">
        ${newsList.map((n) => {
          const isOpen = session.openInfoAccId === n.id;
          return `
            <div class="info-acc-item ${isOpen ? "open" : ""}">
              <button type="button" class="info-acc-head" onclick="toggleInfoAccordion('${n.id}')">
                <div class="info-acc-main">
                  <div class="info-acc-meta">
                    <span class="info-acc-date">${fmtRelativeBizDay(n.day)}</span>
                  </div>
                  <div class="info-acc-title">${n.title}</div>
                  <div class="info-acc-sum">${n.summary}</div>
                </div>
                <span class="info-acc-chev">${isOpen ? "▲" : "▼"}</span>
              </button>
              ${isOpen ? `<div class="info-acc-body">${linkifyTermsInText(n.body)}</div>` : ""}
            </div>`;
        }).join("")}
      </div>`;
  }

  if (tab === "fin") {
    return `
      <div class="info-fin-hint">궁금한 용어는 <strong>[?]</strong>를 눌러 쉽게 확인하고, 아래 그래프에서 분기별 실적 흐름을 보세요.</div>
      <div class="fin-detail-grid">
        <table class="fin-table num">
          <tbody>
            <tr><th>${termLink("opprofit", "영업이익")}</th><td>${r.opProfit || "-"}</td></tr>
            <tr><th>${termLink("debtratio", "부채비율")}</th><td>${r.debtRatio || "-"}</td></tr>
            <tr><th>${termLink("dividend", "배당수익률")}</th><td>${r.div || "-"}</td></tr>
            <tr><th>${termLink("per", "PER (본전 기간)")}</th><td>${r.per || "-"}</td></tr>
            <tr><th>${termLink("roe", "ROE (돈 버는 힘)")}</th><td>${r.roe || "-"}</td></tr>
            <tr><th>${termLink("marketcap", "시가총액")}</th><td>${r.marketCap || "-"}</td></tr>
          </tbody>
        </table>
        ${renderQuarterlyFinChart(st)}
      </div>`;
  }

  if (!discList.length) {
    return `<div class="info-empty-box">등록된 주요 공시가 없어요.</div>`;
  }
  return `
    <div class="info-acc-list">
      ${discList.map((d) => {
        const isOpen = session.openInfoAccId === d.id;
        return `
          <div class="info-acc-item ${isOpen ? "open" : ""}">
            <button type="button" class="info-acc-head" onclick="toggleInfoAccordion('${d.id}')">
              <div class="info-acc-main">
                <div class="info-acc-meta">
                  <span class="info-acc-date">${d.day}일차</span>
                  <span class="info-acc-tag">${d.tag || "공시"}</span>
                </div>
                <div class="info-acc-title">${d.title}</div>
                <div class="info-acc-sum">${d.summary}</div>
              </div>
              <span class="info-acc-chev">${isOpen ? "▲" : "▼"}</span>
            </button>
            ${isOpen ? `<div class="info-acc-body">${linkifyTermsInText(d.body)}</div>` : ""}
          </div>`;
      }).join("")}
    </div>`;
}

function setDetailMainTab(tab) {
  session.detailMainTab = tab;
  session.openInfoAccId = null;
  if (tab === "fin") {
    session.finTabCheckedCount = (session.finTabCheckedCount || 0) + 1;
  }
  playSfx("tick");
  renderPlayScreen();
  focusChoice(".toss-detail-tab");
}


function toggleInfoAccordion(itemId) {
  session.openInfoAccId = session.openInfoAccId === itemId ? null : itemId;
  playSfx("tick");
  const st = session.stocks.find((x) => x.id === session.selectedId);
  const box = document.getElementById("detail-tab-body");
  if (st && box && session.detailMainTab !== "chart") {
    box.innerHTML = renderDetailTabBody(st, session.detailMainTab);
  }
}

/* ==================== NAVIGATION (TOP: 사용법 · BOTTOM 5 TABS: 홈·배워보기·실전·결과·심화학습) ==================== */
function updateHeaderKospiBar(show) {
  const bar = document.getElementById("header-kospi-bar");
  if (!bar) return;
  if (!show || !session.active || session.playSubView==="orders" || session.playSubView==="kospi") {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }
  const kospi = getCurrentKospiInfo();
  const dRet = kospi.dayRetPct;
  const cls = dRet > 0 ? "up" : dRet < 0 ? "down" : "flat";
  const tri = dRet > 0 ? "▲" : dRet < 0 ? "▼" : "─";
  bar.style.display = "flex";
  bar.onclick = (e) => { if (!e?.target?.closest?.("button")) openKospiChartPage(); };
  bar.innerHTML = `
    <span class="header-kospi-left">${reviewDay()?"오전 9시 모의":"전일 마감"} ${termLink("kospi", "코스피")}</span>
    <button type="button" class="header-kospi-val-btn" onclick="openKospiChartPage()" aria-label="코스피 차트 보기">
      <span class="header-kospi-val ${cls}">${tri} ${kospi.val.toFixed(1)} (${dRet >= 0 ? "+" : ""}${dRet.toFixed(2)}%)</span>
      <span class="header-kospi-cta">차트 ›</span>
    </button>
  `;
}

function updatePlayDetailHeader(isPlayScreen) {
  const defBar = document.getElementById("header-default-bar");
  const detBar = document.getElementById("header-detail-bar");
  const btmNav = document.getElementById("bottom-nav");
  const tradeBar = document.getElementById("detail-trade-bar");
  if (!defBar || !detBar) return;
  const detail = session.playSubView === "detail", kospiView = session.playSubView === "kospi", orders = session.playSubView === "orders";
  const showDetail = !!(isPlayScreen && session.active && (detail || kospiView || orders));
  detBar.classList.toggle("orders-header", orders && showDetail);
  const quit = detBar.querySelector?.(".btn-forfeit-mini");
  if (quit) quit.hidden = orders || reviewDay();
  defBar.style.display = showDetail ? "none" : "flex";
  detBar.style.display = showDetail ? "flex" : "none";
  if (btmNav) btmNav.style.display = showDetail ? "none" : "grid";
  if (tradeBar) tradeBar.style.display = showDetail && detail && !reviewDay() ? "flex" : "none";
  if (showDetail) {
    const st = (session.stocks || []).find((x) => x.id === session.selectedId) || (session.stocks && session.stocks[0]);
    const nmEl = document.getElementById("hdr-detail-name");
    const dayEl = document.getElementById("hdr-detail-day");
    if (nmEl) nmEl.textContent = orders ? "주문내역" : kospiView ? "코스피 (KOSPI)" : st ? st.name : "";
    if (dayEl) dayEl.textContent = orders ? "" : reviewDay() ? "확인일" : `${session.day}/${session.maxDays}일`;
    if (tradeBar && st && detail) {
      const halted = isHalted(st);
      const heldQty = (session.holdings[st.id] && session.holdings[st.id].qty) || 0;
      if (reviewDay()) {
        tradeBar.innerHTML = "";
      } else if (halted) {
        tradeBar.innerHTML = `<button type="button" class="btn btn-soft" disabled>오늘은 거래정지 (거래할 수 없어요)</button>`;
      } else if (heldQty > 0) {
        tradeBar.innerHTML = `
          <button type="button" class="btn btn-down" onclick="openOrderSheet('sell')">판매하기</button>
          <button type="button" class="btn btn-up" onclick="openOrderSheet('buy')">구매하기</button>`;
      } else {
        tradeBar.innerHTML = `<button type="button" class="btn btn-up" onclick="openOrderSheet('buy')">구매하기</button>`;
      }
    }
  }
}

function showScreen(screenId, activeTab) {
  if (screenId !== "play") indPanelOpen=false;
  stopTTS();
  if (screenId === "welcome-safe") resetWelcomeChoiceView();
  if (screenId !== "play") closeModal("modal-order-sheet");
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById("screen-" + screenId)?.classList.add("active");
  document.querySelectorAll(".nav-tab").forEach((t) => t.classList.remove("active"));
  if (activeTab) document.getElementById("nav-" + activeTab)?.classList.add("active");
  const tutHdr = document.getElementById("btn-tut-hdr");
  if (tutHdr) tutHdr.classList.toggle("active", screenId === "tutorial");
  // 종목 상세 상단 헤더 & 코스피 바는 오직 주식 플레이 화면(#screen-play)에서만 표시!
  updatePlayDetailHeader(screenId === "play");
  updateHeaderKospiBar(screenId === "play");
  window.scrollTo({ top: 0, behavior: "instant" });
  syncModalBodyLock();
  syncRoute();
}

/* ==================== 중단 · 이어하기 (배워보기 · 실전 자동 저장) ==================== */
let _realForceSetup = false;

function saveActivePlay() {
  if (!session.active) return;
  const snap = {
    kind: session.kind, scenarioNum: session.scenarioNum, roundIdx: session.roundIdx,
    maxDays: session.maxDays, initialCash: session.initialCash,
    stockCount: session.stocks.length,
    selection: session.stocks[0]?.sampleNo ? session.stocks.map(x=>x.sampleNo) : null,
    day: session.day, cash: session.cash, holdings: JSON.parse(JSON.stringify(session.holdings)),
    tradeLog: JSON.parse(JSON.stringify(session.tradeLog)),
    dailySnapshots: JSON.parse(JSON.stringify(session.dailySnapshots || [])),
    feeTaxTotal: session.feeTaxTotal, maxWeightSeenPct: session.maxWeightSeenPct,
    panicSellCount: session.panicSellCount,
    finTabCheckedCount: session.finTabCheckedCount || 0,
    indUsedCount: session.indUsedCount || 0,
    unlockedPapers: JSON.parse(JSON.stringify(session.unlockedPapers)),
    unreadPaperIds: [...session.unreadPaperIds],
    activePaperId: session.activePaperId, selectedId: session.selectedId,
    chartType: session.chartType, chartZoom: session.chartZoom, chartOffset: session.chartOffset,
    orderSide: session.orderSide,
    orderAlerts: JSON.parse(JSON.stringify(session.orderAlerts || [])),
    lastDayDelta: session.lastDayDelta ? { ...session.lastDayDelta } : null,
    skipNextDayConfirm: !!session.skipNextDayConfirm,
    sectorFilter: session.sectorFilter,
    playListTab:session.playListTab,stockSearchQuery:session.stockSearchQuery,stocksExpanded:session.stocksExpanded,
    favorites: Array.isArray(session.favorites) ? [...session.favorites] : [],
    sc1GuideStep: 0,
  };
  if (session.kind === "stage1") {
    if (!appData.savedStage1) appData.savedStage1 = {};
    appData.savedStage1[String(session.scenarioNum)] = snap;
    appData.lastSavedRef = { kind: "stage1", scenarioNum: session.scenarioNum };
  } else if (session.kind === "stage2") {
    appData.savedStage2 = snap;
    appData.lastSavedRef = { kind: "stage2" };
  }
  saveStore();
  updateHeaderAndHome();
}

function clearSavedSlot(kind, scenarioNum = null) {
  if (kind === "stage1" && scenarioNum != null && appData.savedStage1) {
    delete appData.savedStage1[String(scenarioNum)];
    if (appData.lastSavedRef && appData.lastSavedRef.kind === "stage1" && appData.lastSavedRef.scenarioNum === scenarioNum) {
      appData.lastSavedRef = appData.savedStage2 ? { kind: "stage2" } : null;
    }
  } else if (kind === "stage2") {
    appData.savedStage2 = null;
    if (appData.lastSavedRef && appData.lastSavedRef.kind === "stage2") {
      const k = Object.keys(appData.savedStage1 || {});
      appData.lastSavedRef = k.length ? { kind: "stage1", scenarioNum: Number(k[0]) } : null;
    }
  }
  saveStore();
  updateHeaderAndHome();
}

function resumeSavedPlay(kind = null, scenarioNum = null) {
  let snap = null;
  if (kind === "stage2") snap = appData.savedStage2;
  else if (kind === "stage1" && scenarioNum != null) snap = appData.savedStage1 && appData.savedStage1[String(scenarioNum)];
  else if (appData.savedStage2) snap = appData.savedStage2;
  else {
    const keys = Object.keys(appData.savedStage1 || {});
    if (keys.length) snap = appData.savedStage1[keys[keys.length - 1]];
  }
  if (!snap) return;

  let stocks, briefings, kospiReturns = null;
  if (snap.kind === "stage1") {
    const sc = STAGE1_SCENARIOS[snap.scenarioNum - 1];
    stocks = buildStage1Stocks(sc); briefings = sc.briefings;
  } else {
    const rd = STAGE2_ROUNDS[snap.roundIdx];
    const cfg = buildStage2PlayConfig(rd, snap.maxDays, snap.stockCount, snap.selection || "legacy");
    stocks = cfg.stocks; briefings = cfg.briefings; kospiReturns = cfg.kospiReturns;
  }
  initSession({
    kind: snap.kind, scenarioNum: snap.scenarioNum, roundIdx: snap.roundIdx,
    maxDays: snap.maxDays, stocks, briefings, kospiReturns,
    initialCash: snap.initialCash,
    skipInitialSave: true,
  });
  Object.assign(session, {
    day: snap.day, cash: snap.cash, holdings: JSON.parse(JSON.stringify(snap.holdings)),
    tradeLog: JSON.parse(JSON.stringify(snap.tradeLog)),
    dailySnapshots: JSON.parse(JSON.stringify(snap.dailySnapshots || [])),
    feeTaxTotal: snap.feeTaxTotal, maxWeightSeenPct: snap.maxWeightSeenPct,
    panicSellCount: snap.panicSellCount,
    finTabCheckedCount: snap.finTabCheckedCount || 0,
    indUsedCount: snap.indUsedCount || 0,
    unlockedPapers: JSON.parse(JSON.stringify(snap.unlockedPapers)),
    unreadPaperIds: new Set(snap.unreadPaperIds || []),
    activePaperId: snap.activePaperId, selectedId: snap.selectedId,
    chartType: snap.chartType || "candle", chartZoom: snap.chartZoom || 20, chartOffset: snap.chartOffset || 0,
    orderSide: snap.orderSide || "buy",
    orderAlerts: JSON.parse(JSON.stringify(snap.orderAlerts || [])),
    lastDayDelta: snap.lastDayDelta ? { ...snap.lastDayDelta } : null,
    skipNextDayConfirm: !!snap.skipNextDayConfirm,
    sectorFilter: snap.sectorFilter || "ALL",
    favorites: Array.isArray(snap.favorites) ? [...snap.favorites] : [],
    playListTab:snap.playListTab||"all",stockSearchQuery:snap.stockSearchQuery||"",stocksExpanded:!!snap.stocksExpanded,
    playSubView: "main",
    sc1GuideStep: 0,
  });
  saveActivePlay();
  renderPlayScreen();
  showScreen("play", snap.kind === "stage1" ? "practice" : "real");
}

function requestStartStage1(num, forceNew = false) {
  const saved = appData.savedStage1 && appData.savedStage1[String(num)];
  if (saved && forceNew) {
    openActionConfirm({
      eyebrow: "새로 시작 확인",
      title: `배워보기 ${num}을 새로 시작할까요?`,
      desc: `진행 중인 판(${saved.day}일차/${saved.maxDays}일)이 사라집니다. 처음부터 다시 시작하시겠어요?`,
      okLabel: "새로 시작하기",
      okClass: "btn-up",
      onConfirm: () => {
        clearSavedSlot("stage1", num);
        startStage1Scenario(num);
      },
    });
    return;
  }
  if (saved && !forceNew) {
    resumeSavedPlay("stage1", num);
    return;
  }
  startStage1Scenario(num);
}

function requestNewRealSetup() {
  if (appData.savedStage2) {
    openActionConfirm({
      eyebrow: "새 실전 확인",
      title: "진행 중인 실전을 지우고 새로 시작할까요?",
      desc: `진행 중인 실전(${appData.savedStage2.day}일차/${appData.savedStage2.maxDays}일)이 사라집니다.`,
      okLabel: "새 실전 설정하기",
      okClass: "btn-up",
      onConfirm: () => {
        if(session.kind==="stage2") session.active=false;
        clearSavedSlot("stage2");
        _realForceSetup = true;
        renderRealPrepScreen();
      },
    });
    return;
  }
  _realForceSetup = true;
  renderRealPrepScreen();
}

const REAL_SETUP_DEFAULT = { days: 20, stockCount: 50, cash: INITIAL_CASH };
function getRealSetup() {
  const raw = { ...REAL_SETUP_DEFAULT, ...(appData.realSetup || {}) };
  return {
    days: Math.max(20, Math.min(250, Math.round(Number(raw.days) || 20))),
    stockCount: 50,
    cash: INITIAL_CASH,
  };
}
function setRealSetup(key, value) {
  const cur = getRealSetup();
  let v = Math.round(Number(value));
  if (key === "days") v = Math.max(20, Math.min(250, Number.isFinite(v) ? v : 20));
    if (key !== "days") return;
  appData.realSetup = { ...cur, [key]: v, cash: INITIAL_CASH };
  saveStore();
  renderRealPrepScreen();
}
function onRealSetupDirectInput(key, rawVal, commit) {
  const num = parseInt(String(rawVal || "").replace(/[^\d]/g, ""), 10);
  const minV = 20, maxV = 250;
  if (!Number.isFinite(num)) {
    if (commit) setRealSetup(key, minV);
    return;
  }
  if (commit) {
    setRealSetup(key, Math.max(minV, Math.min(maxV, num)));
    return;
  }
  if (num >= minV && num <= maxV) {
    appData.realSetup = { ...getRealSetup(), [key]: num, cash: INITIAL_CASH };
    saveStore();
    const sumEl = document.getElementById("real-setup-summary");
    if (sumEl) {
      const s = getRealSetup();
      sumEl.innerHTML = `과거 시장을 바탕으로 만든 모의 시세(연도·기업명 비공개)에서 연습용 돈 <strong>${fmt(s.cash)}원</strong>으로 <strong>${s.days}거래일</strong>간 <strong>${s.stockCount}개 종목</strong>을 매매합니다.`;
    }
    const hintEl = document.getElementById("setup-days-hint");
    if (hintEl) hintEl.textContent = `약 ${(num / 20).toFixed(1)}개월 분량이에요`;
  }
}

function goNav(tab) {
  if (session.active) saveActivePlay();
  _realForceSetup = false;
  realGuideStep = 0;
  syncModalBodyLock();
  if (tab === "home") {
    updateHeaderAndHome();
    showScreen("home", "home");
    return;
  }
  if (tab === "tutorial") {
    if (tutState.step >= TUT_STEPS.length) resetTutPractice();
    renderBasicTutorial();
    showScreen("tutorial", null);
    return;
  }
  if (!appData.user) {
    _pendingNav = tab;
    const names = { practice: "배워보기", real: "실전", result: "결과", deep: "심화학습" };
    openLoginModal(`[${names[tab] || tab}] 메뉴는 카카오톡 로그인 후 이용하실 수 있어요.`);
    return;
  }
  if (tab === "practice") { renderPracticeList(); showScreen("practice", "practice"); }
  else if (tab === "real") { renderRealPrepScreen(); showScreen("real", "real"); }
  else if (tab === "result") { renderResultScreen(); showScreen("result", "result"); }
  else if (tab === "deep") {
    if (typeof dcState !== "undefined") { dcState.topic = DC_FIRST; dcState.ch = null; dcState.back = null; }
    renderDeepLearnScreen();
    showScreen("deep", "deep");
  }
}

/* ==================== 4. 배워보기 5개 과정 목록 (전부 자유 선택 가능 · 실제 기업명 표시 · 유형만 종료 후 공개) ==================== */
function renderPracticeList() {
  const tutBannerHost = document.getElementById("practice-tut-banner");
  if (tutBannerHost) tutBannerHost.innerHTML = renderTutRecommendBannerHtml();

  document.getElementById("scenario-list-host").innerHTML = STAGE1_SCENARIOS.map((sc) => {
    const isDone = appData.completedScenarios.includes(sc.num);
    const saved = appData.savedStage1 && appData.savedStage1[String(sc.num)];
    const cls = isDone ? "done" : "current";

    let statusBtn = "";
    if (saved) {
      statusBtn = `
        <div style="display:flex;flex-direction:column;gap:5px;flex-shrink:0">
          <button class="btn btn-up btn-sm" onclick="resumeSavedPlay('stage1', ${sc.num})">이어하기 (${saved.day>saved.maxDays?"최종 확인일":saved.day+"일차"})</button>
          <button class="btn btn-outline btn-sm" style="min-height:36px;font-size:13px" onclick="requestStartStage1(${sc.num}, true)">새로 시작</button>
        </div>`;
    } else if (isDone) {
      statusBtn = `<button class="btn btn-outline btn-sm" onclick="startStage1Scenario(${sc.num})">다시하기</button>`;
    } else {
      statusBtn = `<button class="btn btn-sage btn-sm" onclick="startStage1Scenario(${sc.num})">시작</button>`;
    }

    return `
      <div class="sc-card ${cls}">
        <div class="sc-num num">${isDone ? "✓" : sc.num}</div>
        <div class="sc-info">
          <strong>${isDone ? `배워보기 ${sc.num}. ${sc.blindTitle} · ${sc.title}` : `배워보기 ${sc.num}. ${sc.blindTitle}`}</strong>
          <div class="sc-sub">${sc.periodLabel}</div>
          <span class="sc-unlock-tag">${saved ? `${isDone ? "체험 완료 · " : ""}진행 중 (${saved.day>saved.maxDays?"최종 확인일":saved.day+"일차"} 자동 저장됨)` : isDone ? `체험 완료` : "원할 때 바로 시작 가능"}</span>
        </div>
        ${statusBtn}
      </div>`;
  }).join("");
}

/* ==================== 5. 배워보기 · 실전 공용 매매 엔진 ==================== */
// 스포트라이트 중 강조 대상이 하단 고정 배너에 가리면 즉시 1회만 맞춘 뒤 화면 스크롤을 고정
function lockSpotlightView(selector, bottomMargin = 190) {
  document.documentElement?.classList?.remove("modal-open");
  document.body?.classList?.remove("modal-open");
  const target = document.querySelector(selector);
  if (target && typeof target.getBoundingClientRect === "function") {
    const rect = target.getBoundingClientRect();
    const viewH = window.innerHeight || 740;
    const safeBottom = viewH - bottomMargin;
    if (rect.bottom > safeBottom) {
      const overflow = rect.bottom - safeBottom + 10;
      window.scrollTo({ top: Math.max(0, (window.scrollY || 0) + overflow), behavior: "instant" });
    }
  }
  syncModalBodyLock();
}

// 배워보기 25개 실제 기업 풀 (실전과 동일한 KRX 18개 업종 전체 커버 · 시나리오 핵심 종목 3~4개 + 보강 기업)
const STAGE1_EXTRA_POOL = [
  { name: "SK하이닉스", sector: "전기·전자", biz: "HBM·D램·낸드플래시 글로벌 메모리 반도체", price: 142000, per: "11.6배", roe: "16.8%", div: "연 0.9%", debt: "64.0%", op: "14조 5,000억 원", cap: "103조 원", opNum: 36250 },
  { name: "NAVER", sector: "일반서비스", biz: "검색·쇼핑·클라우드 국내 대표 인터넷 플랫폼", price: 215000, per: "24.8배", roe: "7.8%", div: "연 0.6%", debt: "46.2%", op: "1조 4,800억 원", cap: "34조 원", opNum: 3700 },
  { name: "카카오", sector: "일반서비스", biz: "카카오톡 기반 메신저·콘텐츠·핀테크 플랫폼", price: 54000, per: "31.5배", roe: "5.2%", div: "연 0.1%", debt: "78.4%", op: "4,600억 원", cap: "23조 원", opNum: 1150 },
  { name: "기아", sector: "운송장비·부품", biz: "SUV·친환경차 중심 글로벌 완성차 제조사", price: 96000, per: "4.9배", roe: "19.4%", div: "연 5.6%", debt: "72.4%", op: "11조 6,000억 원", cap: "38조 원", opNum: 29000 },
  { name: "셀트리온", sector: "제약", biz: "항체 바이오시밀러·신약 개발 글로벌 제약사", price: 184000, per: "34.8배", roe: "8.5%", div: "연 0.4%", debt: "35.4%", op: "6,500억 원", cap: "39조 원", opNum: 1625 },
  { name: "삼성SDI", sector: "전기·전자", biz: "전기차 배터리·ESS·전자재료 제조 기업", price: 435000, per: "18.2배", roe: "9.8%", div: "연 0.3%", debt: "74.5%", op: "1조 6,300억 원", cap: "30조 원", opNum: 4075 },
  { name: "한화에어로스페이스", sector: "운송장비·부품", biz: "항공엔진·방산·우주발사체 대표 방산 기업", price: 148000, per: "17.6배", roe: "14.8%", div: "연 1.3%", debt: "285.0%", op: "7,050억 원", cap: "7조 5,000억 원", opNum: 1760 },
  { name: "SK텔레콤", sector: "일반서비스", biz: "이동통신·AI 데이터센터 대표 배당 통신사", price: 52000, per: "9.8배", roe: "9.6%", div: "연 6.2%", debt: "138.0%", op: "1조 7,500억 원", cap: "11조 2,000억 원", opNum: 4370 },
  { name: "KT", sector: "일반서비스", biz: "유무선 통신·클라우드 안정형 배당 기업", price: 39000, per: "8.9배", roe: "8.4%", div: "연 5.4%", debt: "118.5%", op: "1조 6,400억 원", cap: "9조 8,000억 원", opNum: 4100 },
  { name: "LG화학", sector: "화학", biz: "석유화학·배터리 소재·생명과학 종합 화학", price: 420000, per: "18.4배", roe: "7.9%", div: "연 1.2%", debt: "96.4%", op: "2조 5,200억 원", cap: "29조 원", opNum: 6300 },
  { name: "S-Oil", sector: "화학", biz: "원유 정제·윤활기유·석유화학 에너지 기업", price: 76000, per: "8.6배", roe: "11.2%", div: "연 3.4%", debt: "132.0%", op: "1조 3,500억 원", cap: "8조 6,000억 원", opNum: 3370 },
  { name: "롯데쇼핑", sector: "유통", biz: "백화점·마트·슈퍼 국내 대표 오프라인 유통", price: 74000, per: "14.2배", roe: "3.1%", div: "연 4.6%", debt: "184.5%", op: "5,080억 원", cap: "2조 1,000억 원", opNum: 1270 },
  { name: "이마트", sector: "유통", biz: "대형마트·트레이더스·온라인 장보기 유통", price: 72000, per: "19.5배", roe: "2.4%", div: "연 2.8%", debt: "152.0%", op: "2,100억 원", cap: "2조 원", opNum: 525 },
  { name: "현대차", sector: "운송장비·부품", biz: "완성차·전기차·하이브리드 글로벌 수출 기업", price: 218000, per: "5.8배", roe: "12.9%", div: "연 4.8%", debt: "178.0%", op: "14조 2,000억 원", cap: "46조 원", opNum: 35500 },
  { name: "KT&G", sector: "음식료·담배", biz: "담배·홍삼(정관장) 대표 고배당 필수소비재", price: 91000, per: "10.8배", roe: "10.9%", div: "연 5.7%", debt: "36.5%", op: "1조 1,600억 원", cap: "12조 1,000억 원", opNum: 2900 },
  { name: "CJ제일제당", sector: "음식료·담배", biz: "비비고·햇반 등 국내 1위 글로벌 식품 기업", price: 325000, per: "11.2배", roe: "8.2%", div: "연 1.8%", debt: "139.0%", op: "1조 2,900억 원", cap: "4조 9,000억 원", opNum: 3220 },
  { name: "농심", sector: "음식료·담배", biz: "신라면·스낵 국내외 인기 라면 식품 제조사", price: 410000, per: "13.4배", roe: "7.6%", div: "연 1.2%", debt: "38.2%", op: "2,120억 원", cap: "2조 5,000억 원", opNum: 530 },
  { name: "삼성전자", sector: "전기·전자", biz: "메모리 반도체·스마트폰·가전 국내 1위 기업", price: 78000, per: "13.8배", roe: "11.5%", div: "연 2.2%", debt: "26.8%", op: "32조 원", cap: "465조 원", opNum: 80000 },
  { name: "삼성화재", sector: "보험", biz: "자동차·장기·일반보험 국내 1위 손해보험사", price: 285000, per: "7.8배", roe: "12.4%", div: "연 5.5%", debt: "320.0%", op: "2조 3,500억 원", cap: "13조 5,000억 원", opNum: 5875 },
  { name: "KB금융", sector: "기타금융", biz: "국민은행·증권·카드 대표 금융지주 배당주", price: 78000, per: "6.1배", roe: "9.8%", div: "연 4.9%", debt: "95.0%", op: "6조 4,000억 원", cap: "31조 원", opNum: 16000 },
  { name: "신한지주", sector: "기타금융", biz: "신한은행·카드·증권 국내 대표 종합 금융지주", price: 46500, per: "5.6배", roe: "8.9%", div: "연 5.1%", debt: "98.0%", op: "6조 1,000억 원", cap: "23조 5,000억 원", opNum: 15250 },
  { name: "삼성바이오로직스", sector: "제약", biz: "글로벌 바이오 의약품 위탁생산(CDMO) 1위", price: 790000, per: "52.4배", roe: "10.6%", div: "연 0.0%", debt: "62.1%", op: "1조 1,100억 원", cap: "56조 원", opNum: 2775 },
  { name: "유한양행", sector: "제약", biz: "폐암 신약·일반의약품 대표 전통 제약사", price: 74000, per: "38.2배", roe: "6.4%", div: "연 0.6%", debt: "29.5%", op: "570억 원", cap: "5조 9,000억 원", opNum: 145 },
  { name: "대한항공", sector: "운송·창고", biz: "여객·항공화물 국내 1위 글로벌 항공사", price: 23500, per: "7.9배", roe: "11.8%", div: "연 3.2%", debt: "215.0%", op: "1조 5,800억 원", cap: "8조 6,000억 원", opNum: 3950 },
  { name: "미래에셋증권", sector: "증권", biz: "연금·해외주식·IB 국내 대표 대형 증권사", price: 7800, per: "9.4배", roe: "6.2%", div: "연 3.1%", debt: "410.0%", op: "8,200억 원", cap: "4조 6,000억 원", opNum: 2050 },
  { name: "POSCO홀딩스", sector: "금속", biz: "철강·리튬 등 이차전지 핵심 소재 지주사", price: 415000, per: "14.5배", roe: "6.8%", div: "연 2.4%", debt: "76.2%", op: "3조 5,300억 원", cap: "35조 원", opNum: 8825 },
  { name: "두산에너빌리티", sector: "기계·장비", biz: "원자력·가스터빈·풍력 발전 설비 중공업", price: 17500, per: "28.4배", roe: "5.4%", div: "연 0.0%", debt: "126.0%", op: "1조 4,600억 원", cap: "11조 2,000억 원", opNum: 3650 },
  { name: "현대건설", sector: "건설", biz: "국내외 플랜트·원전·아파트 대표 종합 건설사", price: 34500, per: "8.2배", roe: "5.9%", div: "연 1.7%", debt: "128.0%", op: "7,850억 원", cap: "3조 8,000억 원", opNum: 1960 },
  { name: "KCC", sector: "비금속", biz: "건축자재·유리·도료·실리콘 정밀소재 제조", price: 248000, per: "11.5배", roe: "4.6%", div: "연 3.2%", debt: "142.0%", op: "3,120억 원", cap: "2조 2,000억 원", opNum: 780 },
  { name: "F&F", sector: "섬유·의류", biz: "MLB·디스커버리 등 글로벌 인기 패션 브랜드", price: 89000, per: "7.6배", roe: "28.5%", div: "연 1.9%", debt: "44.0%", op: "5,500억 원", cap: "3조 4,000억 원", opNum: 1375 },
  { name: "한국전력", sector: "전기·가스", biz: "전국 전기 공급·발전 공기업 에너지 인프라", price: 21500, per: "6.8배", roe: "5.1%", div: "연 1.5%", debt: "485.0%", op: "3조 2,000억 원", cap: "13조 8,000억 원", opNum: 8000 },
  { name: "아모레퍼시픽", sector: "기타제조", biz: "설화수·라네즈 등 국내 대표 K-뷰티 화장품", price: 138000, per: "29.4배", roe: "5.3%", div: "연 0.7%", debt: "24.8%", op: "1,080억 원", cap: "8조 1,000억 원", opNum: 270 },
];

function buildStage1Stocks(sc) {
  const TARGET_COUNT = 25;
  const baseStocks = (sc.stocks || []).map((st) => ({
    ...st,
    sector: resolveSectorIcon(st.name, st.sector).key,
  }));
  const usedNames = new Set(baseStocks.map((st) => st.name));
  const coveredSectors = new Set(baseStocks.map((st) => st.sector));
  const candidates = STAGE1_EXTRA_POOL.filter((item) => !usedNames.has(item.name));

  // 1) 실전과 동일한 18개 업종을 모두 채우기 위해 아직 없는 업종 대표 기업부터 우선 배정
  const picked = [];
  for (const sec of SECTOR_ICON_LIST) {
    if (coveredSectors.has(sec.key)) continue;
    const hit = candidates.find((item) => item.sector === sec.key && !usedNames.has(item.name));
    if (hit) {
      picked.push(hit);
      usedNames.add(hit.name);
      coveredSectors.add(sec.key);
    }
  }
  // 2) 남은 자리를 주요 대표 기업으로 채워 정확히 25종목 구성
  for (const item of candidates) {
    if (baseStocks.length + picked.length >= TARGET_COUNT) break;
    if (usedNames.has(item.name)) continue;
    picked.push(item);
    usedNames.add(item.name);
  }

  const refQuarters = (typeof QUARTERLY_FINANCIALS !== "undefined" && sc.stocks[0] && QUARTERLY_FINANCIALS[sc.stocks[0].id]) || [];
  const qLabels = refQuarters.length === 5
    ? refQuarters.map((q) => q.l)
    : ["4분기 전", "3분기 전", "2분기 전", "직전", "최근"];
  const kRets = sc.kospiReturns || [];
  const days = sc.days || 15;

  const extras = picked.map((tpl, idx) => {
    const sSeed = sc.num * 1009 + (idx + 1) * 73;
    let ls = sSeed;
    const lr = () => { ls = (ls * 16807) % 2147483647; return (ls - 1) / 2147483646; };
    const playRets = [];
    for (let d = 0; d < days; d++) {
      const mktR = kRets[d] || 0;
      const indR = (lr() - 0.492) * 0.032;
      playRets.push(Number(Math.max(-0.14, Math.min(0.14, mktR * 0.85 + indR)).toFixed(4)));
    }
    const basePx = Math.max(1000, Math.round((tpl.price * (0.9 + lr() * 0.2)) / 100) * 100);
    const sid = `S${sc.num}_E${idx + 1}`;
    const qBaseOp = Math.max(100, tpl.opNum || 1200);
    const quarters = [0.86, 0.92, 0.89, 1.02, 1.0].map((scale, qi) => ({
      l: qLabels[qi],
      rev: Math.round(qBaseOp * (7.5 + (idx % 5)) * (0.88 + qi * 0.04)),
      op: Math.round(qBaseOp * scale),
      ni: Math.round(qBaseOp * scale * 0.74),
    }));
    return {
      id: sid,
      name: tpl.name,
      sector: tpl.sector,
      bizDesc: tpl.biz,
      ratios: {
        per: tpl.per, roe: tpl.roe, div: tpl.div,
        debtRatio: tpl.debt, opProfit: tpl.op, marketCap: tpl.cap,
      },
      quarters,
      news: [
        {
          id: `${sid}_n1`,
          day: 1 + (idx % 4),
          title: `[${tpl.name}] 업황 점검 및 분기 경영 동향`,
          summary: `${tpl.sector} 업종 내 주요 사업 흐름과 실적 전망이 전해졌어요.`,
          body: `${tpl.name}은(는) ${tpl.biz} 분야를 중심으로 안정적인 매출과 수익성 관리를 이어가고 있습니다.`,
        },
      ],
      disclosures: [],
      events: [],
      ...buildCandles(sSeed, playRets, basePx),
    };
  });

  return [...baseStocks, ...extras];
}

function startStage1Scenario(num) {
  const sc = STAGE1_SCENARIOS[num - 1];
  if (!sc) return;

  initSession({ kind: "stage1", scenarioNum: num, maxDays: sc.days, stocks: buildStage1Stocks(sc), briefings: sc.briefings });
  session.sc1GuideStep = 1;
  renderPlayScreen();
  showScreen("play", "practice");
  lockSpotlightView("#play-scenario-title", 190);
}

function advanceSc1Guide() {
  if (session.sc1GuideStep === 1) {
    session.sc1GuideStep = 2;
    playSfx("tick");
    renderPlayScreen();
    lockSpotlightView("#play-briefing-box", 190);
    maybeAutoReadBriefing();
  } else {
    session.sc1GuideStep = 0;
    playSfx("win");
    renderPlayScreen();
    syncModalBodyLock();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

// 기존 저장 기록은 생성 순서까지 유지한다. 새 회차는 후보 번호만 저장하고 시세는 다시 계산한다.
function samplePracticeStocks(pool, random = Math.random) {
  const groups = new Map();
  for (const row of pool) {
    if (!groups.has(row.sector)) groups.set(row.sector, []);
    groups.get(row.sector).push(row);
  }
  if (groups.size !== 18 || pool.length < 50 || new Set(pool.map(x => x.id)).size !== pool.length)
    throw new Error("종목 목록에 18개 업종과 중복 없는 50개 이상의 회사가 필요해요.");
  const draw = list => list.splice(Math.floor(random() * list.length), 1)[0];
  const chosen = [...groups.values()].map(draw);
  const rest = [...groups.values()].flat();
  while (chosen.length < 50) chosen.push(draw(rest));
  return chosen;
}

function buildStage2PlayConfig(rd, targetDays, legacyCount = 50, selection = null) {
  const days = Math.max(20, Math.min(250, Math.round(Number(targetDays) || 20)));
  const legacy = selection === "legacy";
  const stockCount = legacy ? legacyCount : 50;
  const seedBase = rd.roundId === "R1_2020_COVID" ? 7101 : 8209;
  let rngState = seedBase;
  const nextRand = () => {
    rngState = (rngState * 16807) % 2147483647;
    return (rngState - 1) / 2147483646;
  };

  // 가상 시장 지수는 전날 마감과 다음 시가가 같다고 가정한다.
  const kospiReturns = [...(rd.kospiReturns || [])];
  while (kospiReturns.length < days) {
    const idx = kospiReturns.length;
    const wave = Math.sin(idx * 0.14) * 0.0045;
    const noise = (nextRand() - 0.485) * 0.022;
    kospiReturns.push(Number((wave + noise).toFixed(4)));
  }

  // 2) 일별 경제 브리핑 확장
  const extraBriefTemplates = [
    "외국인과 기관의 수급이 엇갈리며 업종별 순환매 장세가 이어지고 있어요.",
    "실적이 탄탄한 대형 우량주 중심으로 차분한 매수세가 유입되고 있습니다.",
    "환율과 미국 금리 흐름을 지켜보며 시장이 숨 고르기에 들어갔어요.",
    "배당 매력이 높은 금융·통신 종목이 변동성을 잘 버텨내고 있습니다.",
    "수출 지표 발표를 앞두고 반도체·자동차 업종에 관심이 모이고 있어요.",
    "단기 급등한 종목에서는 차익 매물이 나오니 추격 매수에 유의해 보세요.",
    "분산투자 비중과 수수료·세금을 한 번 점검하며 차분히 대응해 보세요.",
  ];
  const briefings = [...(rd.briefings || [])];
  while (briefings.length < days) {
    const d = briefings.length + 1;
    if (d % 20 === 0) {
      briefings.push(`${d}일차 (${d / 20}개월 경과): 벌써 ${d}거래일이 지났어요. 내 보유 비중과 매매 횟수를 차분히 돌아보세요.`);
    } else {
      briefings.push(`${d}일차: ${extraBriefTemplates[d % extraBriefTemplates.length]}`);
    }
  }

  // 3) 종목별 캔들 기간 확장 헬퍼
  const extendStockCandles = (st, sSeed) => {
    const basePlayLen = Math.max(1, st.candles.length - st.preDays);
    if (basePlayLen >= days) return st;
    const cloned = { ...st, candles: st.candles.map((c) => ({ ...c })) };
    let ls = sSeed;
    const lr = () => { ls = (ls * 16807) % 2147483647; return (ls - 1) / 2147483646; };
    for (let d = basePlayLen + 1; d <= days; d++) {
      const prev = cloned.candles[cloned.candles.length - 1];
      const mktR = kospiReturns[d - 1] || 0;
      const indR = (lr() - 0.49) * 0.036;
      const ret = Math.max(-0.14, Math.min(0.14, mktR * 0.85 + indR));
      const close = Math.max(1000, Math.round((prev.close * (1 + ret)) / 100) * 100);
      const open = prev.close;
      const hi = Math.max(open, close) + Math.round(prev.close * 0.012 / 100) * 100;
      const lo = Math.max(500, Math.min(open, close) - Math.round(prev.close * 0.012 / 100) * 100);
      const vol = Math.max(100000, Math.round((prev.vol || 800000) * (0.75 + lr() * 0.55)));
      cloned.candles.push({
        day: d, open, high: hi, low: lo, close, vol, halted: false,
        retPct: Number((((close - open) / Math.max(1, open)) * 100).toFixed(2)),
      });
    }
    return cloned;
  };

  const stocks = legacy ? rd.stocks.slice(0, stockCount)
    .map((st, idx) => extendStockCandles(st, seedBase + (idx + 1) * 37)) : [];
  // 백엔드 연결 전 전용 모의 후보. 예전 회차의 저장 ID와 순서는 바꾸지 않는다.
  const extraCatalog = [
    { prefix: "반도체부품", sector: "반도체·IT", biz: "반도체 검사 장비·정밀 부품", price: 42000, per: "16.4배", roe: "12.5%", div: "연 1.8%", debt: "48.2%", op: "4,800억 원", cap: "5조 2,000억 원" },
    { prefix: "은행금융", sector: "은행·금융", biz: "예금·대출·배당 종합 금융", price: 36500, per: "6.2배", roe: "9.4%", div: "연 5.1%", debt: "92.0%", op: "2조 1,000억 원", cap: "14조 원" },
    { prefix: "생활가전", sector: "소비재·유통", biz: "정수기·공기청정기 생활가전", price: 64000, per: "13.1배", roe: "14.2%", div: "연 2.9%", debt: "62.5%", op: "6,900억 원", cap: "4조 8,000억 원" },
    { prefix: "통신인프라", sector: "통신·배당", biz: "휴대폰·초고속 인터넷 통신", price: 29500, per: "9.8배", roe: "8.1%", div: "연 5.4%", debt: "112.0%", op: "1조 1,500억 원", cap: "9조 3,000억 원" },
    { prefix: "자동차부품", sector: "자동차·수출", biz: "완성차 전동화·브레이크 부품", price: 51000, per: "10.5배", roe: "10.8%", div: "연 2.3%", debt: "74.3%", op: "8,200억 원", cap: "7조 1,000억 원" },
    { prefix: "이차전지소재", sector: "2차전지·소재", biz: "전기차 배터리 양극재·분리막", price: 118000, per: "31.2배", roe: "11.0%", div: "연 0.4%", debt: "128.4%", op: "5,400억 원", cap: "11조 원" },
    { prefix: "제약헬스", sector: "제약·바이오", biz: "만성질환 치료제·의약품 공급", price: 78500, per: "24.6배", roe: "9.8%", div: "연 1.1%", debt: "55.8%", op: "3,100억 원", cap: "6조 4,000억 원" },
    { prefix: "조선해양", sector: "조선·방산", biz: "LNG 운반선·컨테이너선 건조", price: 89000, per: "18.9배", roe: "10.2%", div: "연 1.2%", debt: "165.0%", op: "7,600억 원", cap: "12조 원" },
    { prefix: "식품음료", sector: "소비재·유통", biz: "라면·간편식 식품 제조·판매", price: 96000, per: "12.4배", roe: "11.5%", div: "연 2.1%", debt: "68.1%", op: "4,200억 원", cap: "5조 9,000억 원" },
    { prefix: "에너지전력", sector: "에너지·전력", biz: "발전 설비·도시가스·에너지", price: 33000, per: "8.7배", roe: "7.6%", div: "연 4.2%", debt: "138.0%", op: "9,500억 원", cap: "8조 6,000억 원" },
  ];
  // 6차에 있는 업종 아이콘 18종을 모집단 분류로 쓴다. 실제 업종과 종목 매핑은 연동 시 교체한다.
  const labels = ["서비스","화학","유통","자동차","식품","반도체","보험","은행","제약","운송","증권","금속","기계","건설","비금속","의류","전력","제조"];
  const templates=SECTOR_ICON_LIST.map(({key},i)=>({
    ...extraCatalog[i%extraCatalog.length],sector:key,alias:labels[i],biz:key+" 업종의 모의 기업"
  }));
  const codes=rd.roundId==="R1_2020_COVID"
    ? [5,0,7,3,4,8,5,4,11,6,1,16,3,13,9]
    : [7,0,3,0,2,5,6,4,1,5,11,8,3,3,0];
  const templateFor = n=>templates[codes[n-1] ?? ((n-16)%templates.length)];
  const pool = Array.from({length:199}, (_,i) => ({id:i+1, sector:templateFor(i+1).sector}));
  const picks = legacy ? Array.from({length:Math.max(0,stockCount-stocks.length)},(_,i)=>i+1+stocks.length)
    : selection || samplePracticeStocks(pool).map(x=>x.id);
  const counts = new Map();
  for (const numTag of picks) {
    const tpl = legacy ? extraCatalog[(numTag-1)%10] : templateFor(numTag);
    const source=legacy ? null : rd.stocks[numTag-1];
    const alias=source ? source.name.replace(/\s+[A-Z]$/,"") : tpl.alias;
    const index = counts.get(alias) || 0;
    counts.set(alias,index+1);
    const bName=legacy ? tpl.prefix+" "+numTag : alias+" "+String.fromCharCode(65+index);
    if (source){
      const stock=extendStockCandles(source,seedBase+numTag*37);
      const content=JSON.stringify({events:stock.events,news:stock.news,disclosures:stock.disclosures})
        .replaceAll(source.name,bName).replaceAll(source.realName,bName);
      stocks.push({...stock,...JSON.parse(content),sampleNo:numTag,name:bName,sector:tpl.sector});
      continue;
    }
    const sSeed = seedBase + numTag * 97;
    let ls = sSeed;
    const lr = () => { ls = (ls * 16807) % 2147483647; return (ls - 1) / 2147483646; };
    const playRets = [];
    for (let d = 0; d < days; d++) {
      const mktR = kospiReturns[d] || 0;
      const noise = (lr() - 0.492) * 0.04;
      playRets.push(Number(Math.max(-0.14, Math.min(0.14, mktR * 0.8 + noise)).toFixed(4)));
    }
    const basePx = Math.round((tpl.price * (0.85 + lr() * 0.35)) / 500) * 500;
    const cData = buildCandles(sSeed, playRets, basePx);
    const sid = `${rd.roundId}_X${numTag}`;

    const op=Number(tpl.op.replace(/,/g,"").match(/^\d+/)[0])*(tpl.op.includes("조")?10000:1)
      + Number(tpl.op.replace(/,/g,"").match(/조\s*(\d+)/)?.[1]||0);
    const quarters=[0.83,0.91,0.87,1.03,1].map((scale,i)=>({
      rev:Math.round(op*(7+numTag%6)*(0.78+i*0.06)),op:Math.round(op*scale),ni:Math.round(op*scale*0.76)
    }));
    stocks.push({
      quarters,
      id: sid, sampleNo: legacy ? null : numTag,
      name: bName,
      realName: `모의 기업 ${numTag} (${tpl.sector})`,
      realCode: legacy ? String(100000 + numTag * 137).slice(0,6) : "연습용",
      sector: tpl.sector,
      bizDesc: tpl.biz,
      ratios: {
        per: tpl.per, roe: tpl.roe, div: tpl.div,
        debtRatio: tpl.debt, opProfit: tpl.op, marketCap: tpl.cap,
      },
      news: [
        {
          id: `${sid}_n1`, day: 1 + (numTag % 4),
          title: `[${bName}] 업황 점검 및 분기 수주 동향 발표`,
          summary: `${tpl.sector} 업종 내 안정적인 점유율을 유지하고 있다는 소식이에요.`,
          body: `${bName}은(는) ${tpl.biz} 최근 원가 관리와 수익성 개선 흐름을 이어가고 있습니다.`,
        },
      ],
      disclosures: numTag % 2 === 0 ? [
        {
          id: `${sid}_d1`, day: 1 + (numTag % 3), tag: "정기 공시",
          title: `${bName} 최근 분기 영업실적(잠정) 공시`,
          summary: `영업이익 ${tpl.op}, 부채비율 ${tpl.debt}로 집계됐어요.`,
          body: `최근 분기 영업이익은 ${tpl.op}, 부채비율은 ${tpl.debt}입니다. 종목정보 탭에서 다른 숫자와 함께 확인해 보세요.`,
        },
      ] : [],
      events: !legacy && numTag === picks[0] ? [{day:5,category:"실적 발표",headline:bName+"의 분기 실적 발표",summary:"매출과 이익이 같은 방향으로 움직였을까요?",newspaper:{body:["모의 공시에서 매출은 늘었지만 원재료 값도 올라 이익은 줄었어요."],checkpoint:"매출과 영업이익을 함께 확인했나요?"}}] : [],
      ...cData,
    });
  }

  if(!legacy) {
    for(const source of rd.stocks){
      const chosen=stocks.find(st=>st.id===source.id);
      for(let i=0;i<briefings.length;i++){
        if(!briefings[i].includes(source.name)) continue;
        briefings[i]=chosen ? briefings[i].replaceAll(source.name,chosen.name) : extraBriefTemplates[i%extraBriefTemplates.length];
      }
    }
    for(let i=0;i<briefings.length;i++){
      if(/마지막 날|마치면|종료|리포트/.test(briefings[i])) briefings[i]=extraBriefTemplates[i%extraBriefTemplates.length];
    }
  }
  return { days, stocks, briefings, kospiReturns };
}
function startStage2Round() {
  if (!isStage2Unlocked()) { goNav("real"); return; }
  const roundIdx = appData.realHistory.length % STAGE2_ROUNDS.length;
  const rd = STAGE2_ROUNDS[roundIdx];
  const setup = getRealSetup();
  _realForceSetup = false;

  const cfg = buildStage2PlayConfig(rd, setup.days, setup.stockCount);

  initSession({
    kind: "stage2", roundIdx,
    maxDays: cfg.days,
    stocks: cfg.stocks,
    briefings: cfg.briefings,
    kospiReturns: cfg.kospiReturns,
    initialCash: INITIAL_CASH,
  });
  renderPlayScreen();
  showScreen("play", "real");
  maybeAutoReadBriefing();
}

function initSession({ kind, scenarioNum = 1, roundIdx = 0, maxDays, stocks, briefings, kospiReturns = null, initialCash = INITIAL_CASH, skipInitialSave = false }) {
  session.active = true;
  session.initialCash = initialCash;
  session.kind = kind;
  session.scenarioNum = scenarioNum;
  session.roundIdx = roundIdx;
  session.day = 1;
  session.maxDays = maxDays;
  session.runId = Math.random().toString(36).slice(2);
  session.stocks = stocks.map(st=>withReviewPrice(st,maxDays));
  session._kospiStock = null;
  session.briefings = briefings;
  session.kospiReturns = kospiReturns;
  session.selectedId = stocks[0].id;
  session.playSubView = "main";
  session.orderFilter="all";session.returnView="main";
  session.playListTab = "all";
  session.favorites = [];
  session.stocksExpanded = false;
  session.detailMainTab = "chart";
  session.sc1GuideStep = 0;
  session.sectorFilter = "ALL";
  session.stockSearchQuery = "";
  session.openInfoAccId = null;
  session.selectedFinQIdx = null;
  session.chartType = "candle";
  session.chartZoom = 20;
  session.chartOffset = 0;
  session.orderSide = "buy";
  session.orderAlerts = [];
  session.lastDayDelta = null;
  session.skipNextDayConfirm = false;
  session.cash = initialCash;
  session.holdings = {};
  session.tradeLog = [];
  session.dailySnapshots = [];
  session.feeTaxTotal = 0;
  session.maxWeightSeenPct = 0;
  session.panicSellCount = 0;
  session.finTabCheckedCount = 0;
  session.indUsedCount = 0;
  session.unlockedPapers = [];
  session.unreadPaperIds = new Set();
  session.activePaperId = null;
  session.draftOrder = null;
  recordDailySnapshot();
  if (!skipInitialSave) saveActivePlay();
}

function getPrev5DayReturnPct(stock, day = session.day) {
  // 미래 정보 차단: 매수 당일 기준 어제(day - 1) 종가와 그 5거래일 전(day - 6) 종가만 사용
  const curCandle = getStockCandle(stock, day - 1);
  const prev5Candle = getStockCandle(stock, day - 6);
  if (!curCandle || !prev5Candle || !prev5Candle.close) return 0;
  return Number((((curCandle.close - prev5Candle.close) / prev5Candle.close) * 100).toFixed(2));
}

function recordDailySnapshot() {
  if (!session.active || !session.stocks || !session.stocks.length) return;
  const d = session.day;
  let stockVal = 0;
  const holdingsVal = [];
  for (const [sid, h] of Object.entries(session.holdings || {})) {
    if (h.qty > 0) {
      const st = session.stocks.find((x) => x.id === sid);
      if (st) {
        const val = h.qty * getTradePrice(st, d);
        stockVal += val;
        holdingsVal.push({ stockId: sid, name: st.name, val });
      }
    }
  }
  const totalAsset = Math.max(1, session.cash + stockVal);
  const kospi = getCurrentKospiInfo();
  const tradeCount = (session.tradeLog || []).filter((t) => t.day === d).length;
  const snap = {
    day: d,
    totalAsset,
    cash: session.cash,
    stockVal,
    kospiVal: kospi.val,
    kospiPct: kospi.pct,
    holdingsVal,
    tradeCount,
  };
  if (!session.dailySnapshots) session.dailySnapshots = [];
  const idx = session.dailySnapshots.findIndex((x) => x.day === d);
  if (idx >= 0) session.dailySnapshots[idx] = snap;
  else session.dailySnapshots.push(snap);
}

function getStockCandle(stock, day) {
  const idx = stock.preDays - 1 + day;
  return stock.candles[Math.max(0, Math.min(stock.candles.length - 1, idx))];
}
// 배워보기·실전 공통: 그날 시작가(시가) 기준 거래 (거래정지 날만 직전 종가 유지 · 미래 고가/저가/종가 미노출)
function getTradePrice(stock, day = session.day) {
  const todayC = getStockCandle(stock, day);
  if (todayC && !todayC.halted && todayC.open > 0) return todayC.open;
  const prevC = getStockCandle(stock, day - 1);
  return (prevC && prevC.close) || 0;
}
// 어제 기준가: 1일차는 전일 마감가(0일차 종가), 2일차부터는 어제 화면에서 보고 거래한 시작가
function getPrevRefPrice(stock, day = session.day) {
  if (day <= 1) {
    const prevC = getStockCandle(stock, 0);
    return (prevC && prevC.close) || 0;
  }
  return getTradePrice(stock, day - 1);
}
function getPriceDiffWon(stock, day = session.day) {
  if (isHalted(stock, day)) return 0;
  const cur = getTradePrice(stock, day);
  const prev = getPrevRefPrice(stock, day);
  if (!prev) return 0;
  return Math.round(cur - prev);
}
// 1일차는 전일 마감가 대비, 2일차부터는 어제 표시 가격(시작가) 대비 변동률(%) — 아침 소식·자산 변동과 100% 일치
function getRetPct(stock, day = session.day) {
  if (isHalted(stock, day)) return 0;
  const cur = getTradePrice(stock, day);
  const prev = getPrevRefPrice(stock, day);
  if (!prev) return 0;
  return Number((((cur - prev) / prev) * 100).toFixed(2));
}
function formatDayChangeLabel(diffWon, retPct, withPrefix = false) {
  const pre = withPrefix ? "어제보다 " : "";
  if (diffWon > 0) return `${pre}▲ +${fmt(diffWon)}원 (+${retPct.toFixed(1)}%)`;
  if (diffWon < 0) return `${pre}▼ ${fmt(diffWon)}원 (${retPct.toFixed(1)}%)`;
  return withPrefix ? "어제와 같음 (0원)" : "0원 (0.0%)";
}
function isHalted(stock, day = session.day) { return !!getStockCandle(stock, day).halted; }

function getPortfolioTotal(day = session.day) {
  let stockVal = 0;
  for (const [sid, h] of Object.entries(session.holdings)) {
    if (h.qty > 0) {
      const st = session.stocks.find((x) => x.id === sid);
      if (st) stockVal += h.qty * getTradePrice(st, day);
    }
  }
  return session.cash + stockVal;
}

function getCurrentKospiInfo() {
  const src = session.kind === "stage2"
    ? STAGE2_ROUNDS[session.roundIdx]
    : STAGE1_SCENARIOS[session.scenarioNum - 1];
  let val = (src && src.kospiStart) || 2500;
  const rets = (session.kospiReturns && session.kospiReturns.length) ? session.kospiReturns : ((src && src.kospiReturns) || []);
  for (let d = 0; d < session.day - 1; d++) val *= 1 + (rets[d] || 0);
  const start = (src && src.kospiStart) || 2500;
  const dayRetPct = session.day <= 1 ? 0 : (rets[session.day - 2] || 0) * 100;
  return { val, start, pct: ((val - start) / start) * 100, dayRetPct, rets };
}

function getKospiChartStock() {
  const key = `${session.kind}|${session.scenarioNum}|${session.roundIdx}|${session.maxDays}`;
  if (session._kospiStock && session._kospiStock._key === key) return session._kospiStock;
  const info = getCurrentKospiInfo();
  const startVal = info.start;
  const preDays = 240;
  let seed = (session.kind === "stage2" ? 4100 + session.roundIdx * 97 : 2100 + session.scenarioNum * 83);
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const round1 = (v) => Number(v.toFixed(1));

  const old = [];
  let c = startVal;
  for (let i = 0; i < preDays; i++) {
    const ret = Math.sin((i + seed) * 0.09) * 0.004 + (rnd() - 0.5) * 0.016;
    const prev = Math.max(500, c / (1 + ret));
    const open = round1(prev * (1 + (rnd() - 0.5) * 0.006));
    const close = round1(c);
    const high = round1(Math.max(open, close) * (1 + rnd() * 0.007 + 0.001));
    const low = round1(Math.min(open, close) * (1 - rnd() * 0.007 - 0.001));
    const retPct = Number(((close / prev - 1) * 100).toFixed(2));
    old.push({
      day: -i,
      open, high, low, close,
      vol: Math.round((380000000 + rnd() * 240000000) * (Math.abs(retPct) > 1.5 ? 1.4 : 1)),
      halted: false,
      retPct,
    });
    c = prev;
  }
  old.reverse();

  const play = [];
  let cur = startVal;
  const totalDays = (session.maxDays || 15) + 1;
  for (let d = 1; d <= totalDays; d++) {
    const open = round1(cur);
    const r = info.rets[d - 1] || 0;
    const next = cur * (1 + r);
    const close = round1(next);
    const high = round1(Math.max(open, close) * (1 + rnd() * 0.006 + 0.001));
    const low = round1(Math.min(open, close) * (1 - rnd() * 0.006 - 0.001));
    const retPct = Number((r * 100).toFixed(2));
    play.push({
      day: d,
      open, high, low, close,
      vol: d > session.maxDays ? 0 : Math.round((410000000 + rnd() * 260000000) * (Math.abs(retPct) > 2 ? 1.6 : 1)),
      halted: false,
      retPct,
    });
    cur = next;
  }

  session._kospiStock = {
    _key: key,
    id: "__KOSPI__",
    name: "코스피",
    sector: "대표 지수",
    isIndex: true,
    preDays,
    candles: [...old, ...play],
  };
  return session._kospiStock;
}

function openKospiChartPage() {
  if (!session.active) return;
  _holdClear();
  if (session.playSubView !== "kospi") session.returnView = session.playSubView;
  session.chartOffset = 0;
  session.playSubView = "kospi";
  session.detailMainTab = "chart";
  playSfx("tick");
  renderPlayScreen();
  window.scrollTo({ top: 0, behavior: "instant" });
}

// 매일 아침 09:00 장 시작 기준 경제 한 줄 (미래 스포일러 0% · 중복 머리말 없이 깔끔하게)
function getMorningBriefingForDay(day, maxDays, briefings, kospiInfo) {
  const stripLead = (s) => String(s || "").replace(/^\d+일차(\s*\[[^\]]+\])?\s*:\s*/, "").trim();
  if (day <= 1) {
    return { text: stripLead(briefings[0]) || "첫 번째 연습이 시작되었어요. 관심 있는 회사를 편하게 살펴보세요.", audioIdx: 1 };
  }
  if (day > maxDays) return {text:"마지막 거래를 마쳤어요. 다음 거래일 오전 9시 모의 가격입니다. 이제 사고팔 수 없어요. 위의 전체종목 탭에서 다른 회사의 가격도 확인하세요."};
  if (day === maxDays) return {text:"오늘이 마지막으로 사고팔 수 있는 날이에요. 내일 아침 가격으로 최종 자산을 계산해요."};
  if (day===2 && session.kind==="stage1" && session.scenarioNum===2) return {text:stripLead(briefings[1])};
  if (day === 2) {
    const r = kospiInfo ? kospiInfo.dayRetPct : 0;
    const dir = r > 0.05
      ? `어제 코스피가 +${r.toFixed(2)}% 오르며 마감했어요.`
      : r < -0.05
        ? `어제 코스피가 ${r.toFixed(2)}% 내리며 마감했어요.`
        : "어제 코스피가 큰 변동 없이 차분하게 마감했어요.";
    return {
      text: `${dir} 오늘 시작가와 뉴스를 천천히 살펴보세요.`,
      audioIdx: null,
    };
  }
  const prevRaw = briefings[day - 2] || "";
  const cleaned = session.kind==="stage1" && session.scenarioNum===2 && day===3 ? "오늘은 가격이 어제보다 얼마나 달라졌는지 확인해 보세요." : stripLead(prevRaw);
  const tagMatch = prevRaw.match(/^\d+일차\s*(\[[^\]]+\])/);
  const tag = tagMatch ? `${tagMatch[1]} ` : "";
  return {
    text: cleaned ? `${tag}${cleaned}` : "새로운 하루의 장이 열렸어요. 차분히 시장을 살펴보세요.",
    audioIdx: null,
  };
}
function maybeAutoReadBriefing() {
  if (!appData.autoVoice) return;
  if (_ttsTexts.brief) playAnnouncerAudio("brief", "btn-tts-brief", true);
}

function matchesSectorFilter(sector, filter) {
  return !filter || filter === "ALL" || sector === filter;
}

function requestForfeitPlay() {
  if (!session.active || reviewDay()) return;
  if (session.kind === "stage1") {
    const num = session.scenarioNum;
    const alreadyDone = appData.completedScenarios.includes(num);
    openActionConfirm({
      eyebrow: "연습 포기 확인",
      title: `배워보기 ${num}을 포기하시겠어요?`,
      desc: alreadyDone
        ? "진행 중인 판이 종료되고 배워보기 목록으로 돌아갑니다. (이미 완료한 기록은 그대로 유지돼요.)"
        : "미완료 상태로 종료됩니다. 진행 중인 기록은 사라지며 언제든 다시 시작하실 수 있습니다.",
      okLabel: "포기하고 나가기",
      okClass: "btn-up",
      onConfirm: () => {
        stopTTS();
        session.active = false;
        clearSavedSlot(session.kind, num);
        goNav("practice");
      },
    });
  } else {
    openActionConfirm({
      eyebrow: "실전 포기 확인",
      title: "이번 실전을 포기하시겠어요?",
      desc: "진행 중인 실전이 취소되고 <strong>결과 리포트는 저장되지 않습니다.</strong> 언제든 새로 시작하실 수 있어요.",
      okLabel: "포기하고 나가기",
      okClass: "btn-up",
      onConfirm: () => {
        stopTTS();
        session.active = false;
        clearSavedSlot("stage2");
        goNav("real");
      },
    });
  }
}

function withReviewPrice(st,days) {
  const end = st.preDays + days;
  const last = st.candles[end-1];
  if (!last) throw new Error("일별 가격 자료가 부족해요.");
  // 시범판의 확인일. 실제 자료 연동 시 다음 거래일의 시가를 공급한다.
  const next=st.candles[end];
  const open = next?.open || last.close;
  return {...st,candles:[...st.candles.slice(0,end),{day:days+1,open,close:open,high:open,low:open,vol:0,halted:!!next?.halted}]};
}
function reviewDay(){return session.day > session.maxDays;}
function visitMarket(view){
  session.playSubView = view;
  if (view === "browse" && session.playListTab !== "fav") session.playListTab = "all";
  renderPlayScreen();
  window.scrollTo({top:0,behavior:"instant"});
}
function sheet(title,contents){
  const box = document.getElementById("info-sheet");
  stopTTS();
  document.getElementById("sheet-title").textContent=title;
  document.getElementById("sheet-body").innerHTML=contents;
  box.showModal();
  box.scrollTop=0;
  const heading=document.getElementById("sheet-title");
  heading.tabIndex=-1;
  heading.focus();
  box.onclose=()=>{stopTTS();syncRoute();};
  syncRoute();
}
function showCosts(){
  const info=HELP_FAQS[0].items[0].a;
  _ttsTexts.costs = info.replace("<br>"," ");
  sheet("2027년 연습 수수료와 세금",`<p>같은 100만 원어치를 사고팔 때를 비교해 보세요.</p>
    <div class="card"><b>살 때</b><p>증권사 수수료 0.015%로 150원을 더 내요.</p><strong>최종 금액 1,000,150원</strong></div>
    <div class="card"><b>팔 때</b><p>수수료 150원과 세금 0.20%인 2,000원을 빼요. 손해를 보고 팔아도 내요.</p><strong>최종 금액 997,850원</strong></div>
    <p>1원 미만은 버려요. 실제 비용은 증권사, 계좌, 상품, 거래 시점에 따라 달라요.</p>
    <button class="cost-link" id="cost-voice" onclick="speakStoredTTS('costs','cost-voice')">음성 듣기</button>`);
}
function orderHistory(id){
  const filter=id ? session.orderFilter || "all" : "all";
  let day=null;
  const rows=session.tradeLog.map((t,i)=>({t,i})).reverse()
    .filter(({t})=>(!id || t.stockId===id) && (filter==="all" || t.side===filter))
    .map(({t,i})=>{
      const first=t.day!==day, sell=t.side==="sell", verb=sell?"판매":"구매";
      day=t.day;
      return `<button class="receipt" onclick="orderInfo(${i})" aria-label="${day}일차 ${t.stockName} ${t.qty}주 ${verb} 완료, 주당 ${fmt(t.price)}원, 주문 상세 보기">
        <span>${first?day+"일차":""}</span>
        <span>${id?"":`<b>${t.stockName}</b>`}<span class="${sell?"down":""}">${id?`${verb} ${t.qty}주`:`${t.qty}주 ${verb} 완료`}</span></span>
        <span>주당 ${fmt(t.price)}원</span></button>`;
    }).join("");
  return `<div class="receipts" role="region" aria-label="주문내역">${id?`<h2>주문내역</h2>
    <div class="receipt-tabs">${[["all","전체"],["buy","구매"],["sell","판매"]].map(([k,v])=>`<button aria-pressed="${filter===k}" onclick="session.orderFilter='${k}';renderPlayScreen();focusChoice('.receipt-tabs button')">${v}</button>`).join("")}</div>`:""}
    ${rows||'<p role="status">아직 해당하는 주문이 없어요.</p>'}</div>`;
}
function orderInfo(i){
  const t=session.tradeLog[i];
  if (!t) return;
  const sell=t.side==="sell", gross=t.price*t.qty;
  sheet("주문 상세 정보",`<h3>${t.day}일차 · ${t.stockName}</h3><p>${t.qty}주 ${sell?"판매":"구매"} 완료</p>
    ${[["한 주 가격",t.price],["거래 금액",gross],["수수료",t.fee],["세금",t.tax],
    ["최종 금액",sell?gross-t.fee-t.tax:gross+t.fee]].map(([k,v])=>`<div class="row-kv"><span>${k}</span><strong>${fmt(v)}원</strong></div>`).join("")}
    <p>연습용 돈으로 거래했어요.</p>`);
}
function soldComparison(){
  const sold=session.tradeLog.filter(t=>t.day===session.maxDays && t.side==="sell");
  return sold.length?`<section class="card"><h2>마지막 날 판매한 주식</h2><p>한 주 가격만 비교해요. 이미 판 주식은 내 자산에 더하지 않아요.</p>
    ${sold.map(t=>`<p><b>${t.stockName} ${t.qty}주</b><br>판매 ${fmt(t.price)}원 → 오늘 ${fmt(getTradePrice(session.stocks.find(s=>s.id===t.stockId)))}원</p>`).join("")}</section>`:"";
}
function priceTable(st){
  const isIdx = !!st.isIndex;
  return `<details class="price-table"><summary>${isIdx ? "날짜별 지수를 글로 보기" : "날짜별 가격을 글로 보기"}</summary><table><caption>${st.name} ${isIdx ? "지수" : "오전 9시 가격"}</caption><tbody>
    ${Array.from({length:session.day},(_,i)=>{
      const d=session.day-i;
      const val = getTradePrice(st,d);
      const txt = getStockCandle(st,d).halted ? "거래정지" : isIdx ? Number(val).toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : fmt(val)+"원";
      return `<tr><th scope="row">${d>session.maxDays?"확인일":d+"일차"}</th><td>${txt}</td></tr>`;
    }).join("")}</tbody></table></details>`;
}

function openStockChartDetail(id) {
  _holdClear();
  session.selectedId = id;
  session.returnView = session.playSubView;
  session.orderFilter = "all";
  session.chartOffset = 0;
  session.playSubView = "detail";
  session.detailMainTab = "chart";
  session.openInfoAccId = null;
  session.selectedFinQIdx = null;
  playSfx("tick");
  renderPlayScreen();
  window.scrollTo({ top: 0, behavior: "instant" });
}

function closeStockChartDetail() {
  closeModal("modal-order-sheet");
  if (window.history?.state?.parentPlay) { window.history.back(); return; }
  const ret = session.returnView;
  session.playSubView = (session.playSubView === "detail" || session.playSubView === "kospi") && (ret === "browse" || ret === "detail") ? ret : "main";
  playSfx("tick");
  renderPlayScreen();
  window.scrollTo({ top: 0, behavior: "instant" });
}

function renderPlayScreen() {
  syncRoute();
  const isStage1 = session.kind === "stage1";
  const isStage2 = session.kind === "stage2";
  const sc = isStage1 ? STAGE1_SCENARIOS[session.scenarioNum - 1] : null;

  // 헤더 코스피 바를 오늘 날짜 기준으로 최신화
  updateHeaderKospiBar(true);

  const st = session.stocks.find((x) => x.id === session.selectedId) || session.stocks[0];
  session.selectedId = st.id;
  const price = getTradePrice(st);
  const retPct = getRetPct(st);
  const halted = isHalted(st);
  const total = getPortfolioTotal();
  const totalRet = ((total - session.initialCash) / session.initialCash) * 100;
  const profitWon = total - session.initialCash;

  const titleBadge = isStage1
    ? `배워보기 ${sc.num} · ${sc.blindTitle} (${sc.periodLabel.replace(/\s*\([^)]*\)/, "")})`
    : `실전 (${appData.realHistory.length + 1}회차 · 블라인드 · 모의 시세)`;
  const kospiNow = getCurrentKospiInfo();
  const briefObj = getMorningBriefingForDay(session.day, session.maxDays, session.briefings, kospiNow);
  const briefingText = briefObj.text;
  _ttsTexts.brief = briefingText;
  _ttsAudioKeys.brief = briefObj.audioIdx
    ? (isStage1 ? `sc${sc.num}_d${briefObj.audioIdx}` : `r${session.roundIdx}_d${briefObj.audioIdx}`)
    : null;

  const holdObj = session.holdings[st.id] || { qty: 0, avgPrice: 0 };
  const holdEntries = Object.entries(session.holdings).filter(([, h]) => h.qty > 0);
  const nextBtnLabel = reviewDay() ? "결과 확인하기 →" : session.day === session.maxDays
    ? "다음 거래일 아침 확인하기 →"
    : `다음 날로 (${session.day + 1}일차) →`;

  const host = document.getElementById("play-host");
  updatePlayDetailHeader(true);
  if (session.playSubView === "orders") {
    host.innerHTML = orderHistory();
    return;
  }
  // ==================== 코스피 지수 차트 화면 (종목 차트와 동일 엔진 · 구매/판매 대신 안내 표시) ====================
  if (session.playSubView === "kospi") {
    const kSt = getKospiChartStock();
    const kVal = kospiNow.val;
    const kDiff = session.day <= 1 ? 0 : Number((kVal - getPrevRefPrice(kSt)).toFixed(1));
    const kRet = kospiNow.dayRetPct;
    const kCls = kRet > 0 ? "up" : kRet < 0 ? "down" : "flat";
    const kDiffTxt = kRet > 0
      ? `어제보다 ▲ +${Math.abs(kDiff).toFixed(1)} (+${kRet.toFixed(2)}%)`
      : kRet < 0
        ? `어제보다 ▼ -${Math.abs(kDiff).toFixed(1)} (${kRet.toFixed(2)}%)`
        : "어제와 같음 (0.0)";

    host.innerHTML = `
      <div class="chart-box" style="margin-bottom:20px">
        <div class="sel-head">
          <div style="display:flex;align-items:flex-start;gap:10px;min-width:0">
            <span class="stock-avatar lg kospi-avatar" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="26" height="26" fill="none">
                <polyline points="5 22 12 15 17 19 27 9" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
                <polyline points="20 9 27 9 27 16" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </span>
            <div style="min-width:0">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <strong style="font-size:22px">${termLink("kospi", "코스피")}</strong>
                <span class="sc-unlock-tag" style="margin:0">대표 지수</span>
              </div>
              <div class="stock-biz-note"><span>💡</span><span>우리나라 대표 대기업들의 평균 주가 흐름을 보여주는 지수예요</span></div>
            </div>
          </div>
          <div class="num">
            <div class="sel-price-row">
              <div class="sel-price ${kCls}">${kVal.toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</div>
            </div>
            <div class="sel-ret ${kCls}">${kDiffTxt}</div>
          </div>
        </div>

        <div class="chart-card">
          <div id="play-chart-tip" class="chart-info num"></div>
          <div class="chart-bar">
            <div class="chart-seg" role="group" aria-label="차트 모양">
              <button aria-pressed="${session.chartType==='candle'}" type="button" class="${session.chartType === "candle" ? "on" : ""}" onclick="setPlayChartType('candle')">봉 차트</button>
              <button aria-pressed="${session.chartType==='line'}" type="button" class="${session.chartType === "line" ? "on" : ""}" onclick="setPlayChartType('line')">선 차트</button>
            </div>
            ${renderIndControls()}
          </div>
          <div class="chart-in">
            <div id="play-ind-legend" class="ind-legend num"></div>
            <svg role="img" aria-label="코스피 지수 차트. 아래 날짜별 지수를 글로 보기에서 확인하세요." id="play-chart-svg" class="chart-svg-interactive" style="width:100%;height:${playChartHeight()}px;display:block"></svg>
          </div>
        </div>
        <button type="button" id="chart-today" class="chart-today" onclick="setChartPeriod(session.chartZoom)" hidden>오늘로 돌아가기 →</button>
        <div class="chart-foot">
          <span>조회 기간</span>
          <div class="chart-seg" role="group" aria-label="조회 기간">${CHART_PERIODS.map(([n, t]) => `<button aria-pressed="${session.chartZoom===n}" type="button" class="${session.chartZoom === n ? "on" : ""}" onclick="setChartPeriod(${n})">${t}</button>`).join("")}</div>
        </div>
        ${priceTable(kSt)}
        <div class="kospi-nobuy-box" style="margin-top:14px;margin-bottom:0">
          <strong>💡 코스피는 왜 구매하기 버튼이 없나요?</strong>
          <p>코스피는 특정 회사 주식이 아니라 <strong>우리나라 대표 기업들의 평균 점수(지수)</strong>라서 직접 사고팔 수 없어요.<br/>오늘 시장 전체 분위기가 좋은지 나쁜지 살펴보는 나침반으로 활용해 보세요!</p>
        </div>
      </div>
    `;
    renderPlayChartSVG(kSt);
    return;
  }
  // ==================== 종목 상세 (상단 5탭 · 차트 보조지표 · 하단 고정 [판매하기/구매하기]) ====================
  if (session.playSubView === "detail") {
    const dTab = session.detailMainTab || "chart";
    const holdPnl = holdObj.qty > 0 ? Math.round((price - holdObj.avgPrice) * holdObj.qty) : 0;
    const holdPnlPct = holdObj.qty > 0 && holdObj.avgPrice > 0 ? ((price - holdObj.avgPrice) / holdObj.avgPrice) * 100 : 0;

    host.innerHTML = `
    <p id="market-status" role="status"></p>
      <div class="chart-box" style="margin-bottom:20px">
        <div class="sel-head">
          <div style="display:flex;align-items:flex-start;gap:10px;min-width:0">
            ${renderStockAvatar(st.name, st.sector, "lg")}
            <div style="min-width:0">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <strong style="font-size:22px">${st.name}</strong>
                <span class="sc-unlock-tag" style="margin:0">${st.sector}</span>
                ${halted ? `<span class="mini-badge halt">${termLink("halt", "거래정지")}</span>` : ""}
              </div>
              ${st.bizDesc ? `<div class="stock-biz-note"><span>💡</span><span>${st.bizDesc}</span></div>` : ""}
            </div>
          </div>
          <div class="num">
            <div class="sel-price-row">
              <button type="button" class="fav-heart-btn ${isFavoriteStock(st.id) ? "active" : ""}" onclick="toggleFavoriteStock('${st.id}')" aria-label="관심종목 ${isFavoriteStock(st.id) ? "해제" : "추가"}" aria-pressed="${isFavoriteStock(st.id)}" title="관심종목">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="${isFavoriteStock(st.id) ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              </button>
              <div class="sel-price ${halted ? "flat" : retPct > 0 ? "up" : retPct < 0 ? "down" : "flat"}">${fmt(price)}원</div>
            </div>
            <div class="sel-ret ${halted ? "up" : retPct > 0 ? "up" : retPct < 0 ? "down" : "flat"}">
              ${halted ? "금일 거래정지" : formatDayChangeLabel(getPriceDiffWon(st), retPct, true)}
            </div>
          </div>
        </div>

        ${holdObj.qty > 0 ? `
          <div class="detail-avg-strip num">
            <span>내 평균 ${fmt(Math.round(holdObj.avgPrice))}원 · ${holdObj.qty}주 보유</span>
            <span class="${holdPnl > 0 ? "up" : holdPnl < 0 ? "down" : "flat"}">
              ${holdPnl > 0 ? `내 수익 +${fmt(holdPnl)}원` : holdPnl < 0 ? `내 손실 ${fmt(holdPnl)}원` : "본전 0원"} (${holdPnlPct >= 0 ? "+" : ""}${holdPnlPct.toFixed(1)}%)
            </span>
          </div>` : ""}

        <div class="toss-detail-tabs" aria-label="종목 상세" role="tablist">
          <button type="button" role="tab" aria-selected="${dTab === "chart"}" class="toss-detail-tab ${dTab === "chart" ? "on" : ""}" onclick="setDetailMainTab('chart')">차트</button>
          <button type="button" role="tab" aria-selected="${dTab === "news"}" class="toss-detail-tab ${dTab === "news" ? "on" : ""}" onclick="setDetailMainTab('news')">뉴스</button>
        <button type="button" role="tab" aria-selected="${dTab === "mine"}" class="toss-detail-tab ${dTab === "mine" ? "on" : ""}" onclick="setDetailMainTab('mine')">내 주식</button>
          <button type="button" role="tab" aria-selected="${dTab === "fin"}" class="toss-detail-tab ${dTab === "fin" ? "on" : ""}" onclick="setDetailMainTab('fin')">종목정보</button>
          <button type="button" role="tab" aria-selected="${dTab === "disc"}" class="toss-detail-tab ${dTab === "disc" ? "on" : ""}" onclick="setDetailMainTab('disc')">공시</button>
        </div>

        <div id="detail-tab-body">
          ${dTab === "chart" ? `
            <div class="chart-card">
              <div id="play-chart-tip" class="chart-info num"></div>
              <div class="chart-bar">
                <div class="chart-seg" role="group" aria-label="차트 모양">
                  <button aria-pressed="${session.chartType==='candle'}" type="button" class="${session.chartType === "candle" ? "on" : ""}" onclick="setPlayChartType('candle')">봉 차트</button>
                  <button aria-pressed="${session.chartType==='line'}" type="button" class="${session.chartType === "line" ? "on" : ""}" onclick="setPlayChartType('line')">선 차트</button>
                </div>
                ${renderIndControls()}
              </div>
              <div class="chart-in">
                <div id="play-ind-legend" class="ind-legend num"></div>
                <svg role="img" aria-label="주가 차트. 아래 날짜별 가격을 글로 보기에서 시작가를 확인하세요." id="play-chart-svg" class="chart-svg-interactive" style="width:100%;height:${playChartHeight()}px;display:block"></svg>
              </div>
            </div>
            <button type="button" id="chart-today" class="chart-today" onclick="setChartPeriod(session.chartZoom)" hidden>오늘로 돌아가기 →</button>
            <div class="chart-foot">
              <span>조회 기간</span>
              <div class="chart-seg" role="group" aria-label="조회 기간">${CHART_PERIODS.map(([n, t]) => `<button aria-pressed="${session.chartZoom===n}" type="button" class="${session.chartZoom === n ? "on" : ""}" onclick="setChartPeriod(${n})">${t}</button>`).join("")}</div>
            </div>
        ${priceTable(st)}
          ` : renderDetailTabBody(st, dTab)}
        </div>
      </div>
    `;
    if (dTab === "chart") renderPlayChartSVG(st);
    return;
  }

  // ==================== 슬림 메인 화면 (상단 첫 화면·전체종목·관심종목 탭) ====================
  const gStep = isStage1 ? session.sc1GuideStep : 0;
  const listNavTarget = "goNav(\'practice\')";
  const isMainView = session.playSubView === "main";
  const isFavView = !isMainView && session.playListTab === "fav";
  const isAllView = !isMainView && !isFavView;
  const favCount = (session.favorites || []).filter((fid) => session.stocks.some((x) => x.id === fid)).length;
  const lastDelta = session.lastDayDelta;
  const deltaCls = lastDelta ? (lastDelta.deltaWon > 0 ? "up" : lastDelta.deltaWon < 0 ? "down" : "flat") : "flat";

  host.innerHTML = `
    <div class="play-list-tabs play-top-tabs tabs-3" aria-label="매매 화면 이동" role="tablist">
      <button type="button" role="tab" aria-selected="${isMainView}" class="play-list-tab ${isMainView ? "on" : ""}" onclick="setPlayListTab('main')">
        첫 화면
      </button>
      <button type="button" role="tab" aria-selected="${isAllView}" class="play-list-tab ${isAllView ? "on" : ""}" onclick="setPlayListTab('all')">
        전체종목 (${session.stocks.length})
      </button>
      <button type="button" role="tab" aria-selected="${isFavView}" class="play-list-tab ${isFavView ? "on" : ""}" onclick="setPlayListTab('fav')">
        관심종목 (${favCount})
      </button>
    </div>

    ${isMainView ? `
    ${gStep > 0 ? `<div class="sc1-spot-mask"></div>` : ""}

    <!-- 1덩어리: 내 자산 요약 + 오늘 아침 경제 한 줄 -->
    <div class="play-hero-compact num">
      <div class="play-hero-top-row">
      <span class="day-pill">${reviewDay() ? "최종 확인일" : session.day+"일차 / "+session.maxDays+"일"}</span>
        <div style="display:flex;align-items:center;gap:5px">
          <button type="button" class="paper-btn" onclick="openNewspaperArchive()">
            신문함 (${session.unlockedPapers.length})
            <span class="paper-dot ${session.unreadPaperIds.size > 0 ? "on" : ""}"></span>
          </button>
        ${reviewDay() ? "" : `<button type="button" class="btn-forfeit-mini" onclick="requestForfeitPlay()">포기</button>`}
        ${isStage1 ? `<button type="button" class="btn btn-soft btn-sm" style="min-height:36px;padding:6px 10px;font-size:13px" onclick="${listNavTarget}">목록</button>` : ""}
        </div>
      </div>

      <div id="play-scenario-title" class="play-scenario-title ${gStep === 1 ? "sc1-spot-raised" : ""}">${titleBadge}</div>

      <div class="play-asset-main">
        <span class="play-asset-total">${fmt(total)}원</span>
        <span class="play-asset-pnl ${profitWon > 0 ? "up" : profitWon < 0 ? "down" : "flat"}">
          총 ${profitWon > 0 ? "▲ +" : profitWon < 0 ? "▼ " : ""}${fmt(profitWon)}원 (${totalRet > 0 ? "+" : ""}${totalRet.toFixed(Math.abs(totalRet)<0.05 && totalRet!==0?3:1)}%)
        </span>
      </div>
      <div class="play-asset-stats">
        <div class="play-asset-stat-row">
          <span>${reviewDay()?"남은 연습용 돈":"주문 가능 금액 (예수금)"}</span>
          <strong>${fmt(session.cash)}원</strong>
        </div>
        ${lastDelta ? `
          <div class="play-asset-stat-row">
            <span>${lastDelta.fromDay}일차 대비 변동</span>
            <strong class="${deltaCls}">${lastDelta.deltaWon > 0 ? "▲ +" : lastDelta.deltaWon < 0 ? "▼ " : ""}${fmt(lastDelta.deltaWon)}원</strong>
          </div>` : ""}
        ${session.feeTaxTotal > 0 ? `
          <div class="play-asset-stat-row muted">
          <span>누적 수수료와 세금</span>
            <strong>-${fmt(session.feeTaxTotal)}원</strong>
          </div>` : ""}
        <button class="cost-link" onclick="showCosts()">수수료와 세금 알아보기</button>
      </div>

      <div id="play-briefing-box" class="play-brief-compact ${gStep === 2 ? "sc1-spot-raised" : ""}">
        <div class="play-brief-compact-head">
          <strong style="font-size:14.5px;color:var(--sage)">${reviewDay()?"다음 거래일 모의 시가":"오늘 아침 경제 한 줄"} (09:00)</strong>
          <button id="btn-tts-brief" type="button" class="tts-btn" data-idle-label="음성 듣기" onclick="speakStoredTTS('brief', 'btn-tts-brief')">음성 듣기</button>
        </div>
        <p>${briefingText}</p>
      </div>
      <button class="cost-link order-link" onclick="visitMarket('orders')">→ 주문내역</button>
    </div>

    ${gStep === 1 ? `
      <div class="sc1-spot-banner">
        <strong>1 / 2 · ${sc.blindTitle}</strong>
        <p>${sc.goalText}</p>
        <button class="btn btn-full btn-stage1-cta" style="min-height:50px !important;font-size:17px !important" onclick="advanceSc1Guide()">다음 (경제 한 줄 보기) →</button>
      </div>` : ""}
    ${gStep === 2 ? `
      <div class="sc1-spot-banner">
        <strong>2 / 2 · 매일 바뀌는 쉬운 경제 한 줄이에요</strong>
        <p>매일 시장 분위기를 쉬운 말과 아나운서 음성으로 들려드려요.</p>
        <button class="btn btn-full btn-stage1-cta" style="min-height:50px !important;font-size:17px !important" onclick="advanceSc1Guide()">연습 시작하기 →</button>
      </div>` : ""}

    ${session.orderAlerts && session.orderAlerts.length ? `
      <div class="alert-feed-card">
        ${session.orderAlerts.map((msg) => `<div class="alert-feed-item">${msg}</div>`).join("")}
      </div>` : ""}

    <h2 class="owned-heading">내 주식 (${holdEntries.length})</h2>
    ` : isAllView ? `
      <div class="stock-search-wrap">
        <span class="stock-search-ico" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        </span>
        <input aria-label="종목 검색" id="play-stock-search" class="stock-search-input" type="search" autocomplete="off"
          placeholder="종목 이름으로 찾기 (예: 반도체)"
            value="${escapeSearch(session.stockSearchQuery)}"
          oninput="onStockSearchInput(this.value)" />
        <button id="play-stock-search-clear" type="button" class="stock-search-clear"
          style="display:${session.stockSearchQuery ? "inline-block" : "none"}"
          onclick="clearStockSearch()">지우기</button>
      </div>
    <span class="sr-search" id="search-status" role="status"></span>
       <div class="sector-chips" role="group" aria-label="업종 선택">
          ${[["ALL","전체"], ...SECTOR_ICON_LIST.map(({ key }) => [key, key === "전기·전자" ? "반도체·IT" : key])].map(([val, lbl]) => `
            <button aria-pressed="${session.sectorFilter===val}" type="button" class="sector-chip ${session.sectorFilter === val ? "active" : ""}" onclick="setSectorFilter('${val}')">${lbl}</button>`).join("")}
        </div>
    ` : ""}
    <div id="play-stocks-wrap">
      <div id="play-stocks-grid" class="toss-stock-list num">
        ${renderPlayStocksGridHtml()}
      </div>
      <div id="play-stocks-more-host">${renderPlayStocksMoreBtnHtml()}</div>
    </div>
    ${reviewDay() && isMainView ? soldComparison() : ""}
    <!-- 3덩어리: 다음 날로 / 며칠 건너뛰기 / 마치기 -->
    <div class="play-next-bar">
      ${session.day < session.maxDays ? `
        <div class="play-next-row">
          <button type="button" class="btn btn-outline play-skip-btn" onclick="openSkipDaysModal()">
            며칠 건너뛰기
          </button>
          <button type="button" class="btn btn-sage play-next-primary" onclick="advancePlayDay()">
            ${nextBtnLabel}
          </button>
        </div>` : `
        <button type="button" class="btn btn-sage btn-full" style="min-height:56px;font-size:18px" onclick="advancePlayDay()">
          ${nextBtnLabel}
        </button>`}
    </div>
  `;
}

/* ==================== 인터랙티브 시니어 차트 엔진 (드래그 · 핀치 줌 · 다크모드 대응) ==================== */
const _chartDrag = {
  active: false,
  isTouch: false,
  moved: false,
  startX: 0,
  startY: 0,
  startOffset: 0,
  pinch: null,
  hold: false,   // 손가락을 따라 날짜별 가격을 바꾸는 동안
  latched: false,   // 가격 보기가 켜져 있는지. 꾹 누르면 켜지고, 손을 떼도 남아 있다가 차트를 톡 누르면 꺼져요
  pick: null,   // 켜져 있을 때 보고 있는 날 { key: 종목과 날짜, p: 그 날의 자리 }
  holdTimer: 0,
  lastX: 0,
  touchAt: 0,   // 마지막으로 손가락이 닿은 때. 톡 누른 뒤 휴대폰이 보내는 가짜 마우스 신호를 걸러요
  pxPerDay: 14,
  maxOff: 0,
  stock: null,
  lastTipArgs: [],
};

function _handleChartMove(clientX) {
  if (!_chartDrag.active || !_chartDrag.stock) return;
  const rawDx = clientX - _chartDrag.startX;
  if (Math.abs(rawDx) > 4) _chartDrag.moved = true;
  const deltaDays = rawDx / _chartDrag.pxPerDay;
  const next = Math.max(0, Math.min(_chartDrag.maxOff, _chartDrag.startOffset + deltaDays));
  if (Math.abs(next - session.chartOffset) > 0.01) {
    session.chartOffset = next;
    renderPlayChartSVG(_chartDrag.stock);
  }
}
function _chartFrac(svg, clientX) {
  const r = svg.getBoundingClientRect();
  return (((clientX - r.left) / r.width) * _chartDrag.W - _chartDrag.L) / (_chartDrag.R - _chartDrag.L);
}
const _chartDayAt = (f) => _chartDrag.total - session.chartZoom - session.chartOffset + f * chartView(session.chartZoom);
function _zoomChart(cnt, day, f) {
  const z = Math.max(CHART_MIN, Math.min(CHART_MAX, cnt));
  session.chartZoom = z;
  session.chartOffset = _chartDrag.total - z - (day - f * chartView(z));
  renderPlayChartSVG(_chartDrag.stock);
}
// 휴대폰: 차트를 꾹 누르면 가격 보기가 켜지고, 옆으로 움직이면 손가락이 있는 날의 가격으로 바뀌어요.
// 손을 떼도 켜져 있어서 다시 밀며 볼 수 있고, 차트를 톡 누르면 꺼져요
const HOLD_MS = 300, HOLD_SLOP = 10;   // 누르는 시간, 그동안 손가락이 흔들려도 되는 거리(px)
const _holdKey = (st) => `${st.id}|${session.day}`;
function _holdArm() {
  clearTimeout(_chartDrag.holdTimer);
  if (_chartDrag.latched) return;
  _chartDrag.holdTimer = setTimeout(() => {
    const svg = document.getElementById("play-chart-svg");
    if (!svg || !_chartDrag.active || !_chartDrag.isTouch || _chartDrag.moved || _chartDrag.pinch) return;
    _chartDrag.hold = _chartDrag.moved = _chartDrag.latched = true;
    if (navigator.vibrate) navigator.vibrate(15);
    _holdShow(svg, _chartDrag.lastX);
  }, HOLD_MS);
}
function _holdShow(svg, clientX) {
  const p = _pickCandleTipByClientX(svg, clientX, true);
  if (p) _holdPaint(svg, p);
}
function _holdPaint(svg, p) {
  let el = document.getElementById("chart-hold");
  if (!el) {
    el = document.createElement("div");
    el.id = "chart-hold";
    el.className = "chart-hold num";
    svg.parentElement.appendChild(el);
  }
  _chartDrag.pick = { key: _holdKey(_chartDrag.stock), p };
  const prev = _chartDrag.lastInd.past[p.i - 1], c = p.c, r = prev && !c.isToday && !c.halted ? Number(((c.close / prev.close - 1) * 100).toFixed(1)) : null;
  const isIdx = !!(_chartDrag.stock && _chartDrag.stock.isIndex);
  const valTxt = isIdx ? Number(c.close).toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : `${fmt(c.close)}원`;
  el.innerHTML = `<span>${c.isToday ? (isIdx ? "오늘 기준 지수" : "오늘 시작 가격") : `${chartDayName(c)} 마지막 ${isIdx ? "지수" : "가격"}`}</span><b>${valTxt}${c.halted ? " <small>거래정지</small>" : r == null ? "" : ` <small class="${r > 0 ? "up" : r < 0 ? "down" : ""}">${r > 0 ? "+" : ""}${r.toFixed(1)}%</small>`}</b><em>차트를 톡 누르면 꺼져요</em>`;
  _holdPlace();
  const dot = svg.querySelector(".ch-dot");
  if (dot) { dot.setAttribute("cx", p.cx); dot.setAttribute("cy", p.cy); dot.setAttribute("visibility", "visible"); }
}
// 손가락에 가리지 않게 차트 바로 위에 둬요. 차트 위쪽이 화면 밖이면 머리글 바로 아래로 내려요
function _holdPlace() {
  const el = document.getElementById("chart-hold"), svg = document.getElementById("play-chart-svg");
  if (!el || !svg || !_chartDrag.pick) return;
  const box = svg.parentElement, k = svg.clientWidth / _chartDrag.W, top = box.getBoundingClientRect().top, head = document.querySelector(".app-header"), hb = head ? head.getBoundingClientRect().bottom : 0;
  el.style.left = Math.max(6, Math.min(box.clientWidth - el.offsetWidth - 6, _chartDrag.pick.p.cx * k - el.offsetWidth / 2)) + "px";
  el.style.top = Math.max(-el.offsetHeight - 6, Math.min(box.clientHeight - el.offsetHeight - 6, hb + 6 - top)) + "px";
}
// 차트를 다시 그린 뒤(확대, 기간, 보조지표)에도 보던 날을 그대로 짚어요. 그날이 화면에 없으면 꺼요
function _holdKeep(svg) {
  const k = _chartDrag.pick, p = k && k.key === _holdKey(_chartDrag.stock) && _chartDrag.lastTipArgs.find((x) => x.i === k.p.i);
  if (!p) { _holdClear(); return; }
  showPlayCandleTip(p);
  _holdPaint(svg, p);
}
function _holdClear() {
  clearTimeout(_chartDrag.holdTimer);
  _chartDrag.hold = _chartDrag.latched = false;
  _chartDrag.pick = null;
  const el = document.getElementById("chart-hold");
  if (el) el.remove();
}
function _holdOff() {   // 표와 차트가 다시 오늘로 돌아와요
  _holdClear();
  if (_chartDrag.stock) renderPlayChartSVG(_chartDrag.stock);
}
const _fromTouch = () => Date.now() - _chartDrag.touchAt < 1000;
const _chartTouches = (e) => [...(e.touches || [])].filter((t) => t.target && (t.target.id === "play-chart-svg" || (t.target.closest && t.target.closest("#play-chart-svg"))));
const _pinchGap = (p, q) => Math.max(24, Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY));
function _pinchStart(svg, [p, q]) {
  clearTimeout(_chartDrag.holdTimer);
  _chartDrag.hold = false;
  const f = _chartFrac(svg, (p.clientX + q.clientX) / 2);
  Object.assign(_chartDrag, { active: true, isTouch: true, moved: true, pinch: { gap: _pinchGap(p, q), cnt: session.chartZoom, day: _chartDayAt(f), f } });
}
function _pinchMove([p, q]) {
  const svg = document.getElementById("play-chart-svg"), k = _chartDrag.pinch;
  if (!svg) return;
  k.f = _chartFrac(svg, (p.clientX + q.clientX) / 2);
  _zoomChart((k.cnt * k.gap) / _pinchGap(p, q), k.day, k.f);
}
function _handleChartEnd() {
  clearTimeout(_chartDrag.holdTimer);
  _chartDrag.hold = false;
  if (_chartDrag.pinch) {
    const f = _chartDrag.pinch.f;
    _chartDrag.pinch = null;
    if (document.getElementById("play-chart-svg")) _zoomChart(Math.round(session.chartZoom), _chartDayAt(f), f);
  }
  if (!_chartDrag.active) return;
  _chartDrag.active = false;
  _chartDrag.isTouch = false;
  const svg = document.getElementById("play-chart-svg");
  if (svg) svg.classList.remove("dragging");
}
function _ensureGlobalChartDragListeners() {
  if (window._seniorChartWinBound) return;
  window._seniorChartWinBound = true;
  window.addEventListener("mousemove", (e) => {
    if (_chartDrag.active && !_chartDrag.isTouch) _handleChartMove(e.clientX);
  });
  window.addEventListener("mouseup", () => {
    if (_chartDrag.active && !_chartDrag.isTouch) _handleChartEnd();
  });
  window.addEventListener("touchmove", (e) => {
    if (!_chartDrag.active || !_chartDrag.isTouch || !e.touches || !e.touches[0]) return;
    if (_chartDrag.pinch) {
      const two = _chartTouches(e);
      if (e.cancelable) e.preventDefault();
      if (two.length > 1) _pinchMove(two);
      return;
    }
    const t = e.touches[0], dx = Math.abs(t.clientX - _chartDrag.startX), dy = Math.abs(t.clientY - _chartDrag.startY);
    _chartDrag.lastX = t.clientX;
    if (_chartDrag.hold) {   // 꾹 누른 뒤에는 차트도 화면도 그대로 두고 가격만 바꿔요
      if (e.cancelable) e.preventDefault();
      const svg = document.getElementById("play-chart-svg");
      if (svg) _holdShow(svg, t.clientX);
      return;
    }
    if (!_chartDrag.moved) {
      if (Math.max(dx, dy) <= HOLD_SLOP) return;
      if (dy > dx) { _handleChartEnd(); return; }   // 위아래로 밀면 차트가 아니라 화면이 움직여요
      clearTimeout(_chartDrag.holdTimer);
      if (_chartDrag.latched) {   // 켜져 있으면 다시 꾹 누르지 않아도, 옆으로 밀면 바로 가격이 바뀌어요
        _chartDrag.hold = _chartDrag.moved = true;
        if (e.cancelable) e.preventDefault();
        const svg = document.getElementById("play-chart-svg");
        if (svg) _holdShow(svg, t.clientX);
        return;
      }
      _chartDrag.startX = t.clientX;   // 여기서부터 밀어요 (차트가 갑자기 튀지 않게)
      _chartDrag.moved = true;
    }
    if (e.cancelable) e.preventDefault();
    _handleChartMove(t.clientX);
  }, { passive: false });
  window.addEventListener("touchend", () => {
    if (!_chartDrag.active || !_chartDrag.isTouch) return;
    const tap = _chartDrag.latched && !_chartDrag.moved;
    _chartDrag.touchAt = Date.now();
    _handleChartEnd();
    if (tap) _holdOff();
  });
  window.addEventListener("scroll", () => { if (_chartDrag.latched) _holdPlace(); }, { passive: true });
  window.addEventListener("touchcancel", () => {
    if (_chartDrag.active && _chartDrag.isTouch) _handleChartEnd();
  });
  let _resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(_resizeTimer);
    _resizeTimer = setTimeout(() => {
      if (session.active && (session.playSubView === "detail" || session.playSubView === "kospi") && (session.playSubView === "kospi" || session.detailMainTab === "chart") && _chartDrag.stock) {
        renderPlayChartSVG(_chartDrag.stock);
      } else if (document.getElementById("screen-deep")?.classList?.contains("active") && typeof renderDeepLearnScreen === "function") {
        renderDeepLearnScreen();
      }
    }, 120);
  });
}

function _pickCandleTipByClientX(svg, clientX, any) {   // any: 멀어도 가장 가까운 날을 골라요
  const argsList = _chartDrag.lastTipArgs;
  if (!argsList || !argsList.length || !svg.getBoundingClientRect) return;
  const r = svg.getBoundingClientRect();
  if (!r || r.width <= 0) return;
  const svgX = ((clientX - r.left) / r.width) * (_chartDrag.W || 420);
  let best = null, bestDist = Infinity;
  for (const item of argsList) {
    const d = Math.abs(svgX - item.cx);
    if (d < bestDist) { bestDist = d; best = item; }
  }
  if (best && (any || bestDist <= 28)) {
    showPlayCandleTip(best);
    return best;
  }
}

function setChartPeriod(n) {
  session.chartZoom = n;
  session.chartOffset = 0;
  playSfx("tick");
  renderPlayScreen();
  focusChoice(".chart-foot button");
}

// ==================== 보조지표 (상단: 이동평균선·매물대·볼린저밴드 / 하단: OBV·RSI) ====================
const IND_MA_LIST = [5, 20, 60, 120];
const IND_MA_COLOR = { 5: "#22C55E", 20: "#EF4444", 60: "#F59E0B", 120: "#A855F7" };
const IND_BB_TEXT = "#B45309", IND_BB_COLOR = "#D99B00", IND_BB_FILL = "rgba(217,155,0,.10)", IND_VP_COLOR = "rgba(49,130,246,.16)", IND_VP_TOP = "rgba(49,130,246,.38)", IND_OBV_COLOR = "#6366F1", IND_RSI_COLOR = "#9333EA", IND_RSI_BAND = "rgba(147,51,234,.09)", IND_RSI_SIG_COLOR = "#E8A33D";
const IND_RSI_N = 14, IND_RSI_SIG = 6;
const IND_VP_BINS = 7;
const IND_PANE_GAP = 14, IND_OBV_H = 78, IND_RSI_H = 92;
const IND_STORE = "jusikmadang_ind_v1";
const playInd = (() => {
  const d = { ma: false, maSet: [5, 20], vp: false, bb: false, obv: false, rsi: false };
  try { return Object.assign(d, JSON.parse(window.localStorage.getItem(IND_STORE) || "{}")); } catch (e) { return d; }
})();
let indPanelOpen = false;

const playChartHeight = () => chartHeight(playInd);
const indShares = (v) => {
  const a = Math.abs(v), sg = v < 0 ? "-" : "";
  return a >= 1e8 ? sg + (a / 1e8).toFixed(1) + "억" : a >= 1e4 ? sg + Math.round(a / 1e4).toLocaleString("ko-KR") + "만" : sg + Math.round(a).toLocaleString("ko-KR");
};

function indSMA(closes, n) {
  const out = []; let sum = 0;
  closes.forEach((c, i) => { sum += c; if (i >= n) sum -= closes[i - n]; out.push(i >= n - 1 ? sum / n : null); });
  return out;
}
function indBollinger(closes, n = 20, k = 2) {
  const mid = indSMA(closes, n);
  return closes.map((_, i) => {
    if (mid[i] == null) return null;
    let v = 0; for (let j = i - n + 1; j <= i; j++) v += (closes[j] - mid[i]) ** 2;
    const sd = Math.sqrt(v / n);
    return { up: mid[i] + k * sd, mid: mid[i], lo: mid[i] - k * sd };
  });
}
function indOBV(candles) {
  const out = [0];
  for (let i = 1; i < candles.length; i++) {
    const d = candles[i].close - candles[i - 1].close, v = candles[i].halted ? 0 : (candles[i].vol || 0);
    out.push(out[i - 1] + (d > 0 ? v : d < 0 ? -v : 0));
  }
  return out;
}
function indRSI(closes, n = 14) {
  const out = Array(closes.length).fill(null);
  let g = 0, l = 0;
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  }
  return out;
}
function calcPlayIndicators(past) {
  const closes = past.map((c) => c.close), ma = {};
  IND_MA_LIST.forEach((n) => { ma[n] = indSMA(closes, n); });
  const rsi = indRSI(closes, IND_RSI_N);
  const rsiSig = rsi.map((_, i) => {
    if (i < IND_RSI_SIG - 1) return null;
    const w = rsi.slice(i - IND_RSI_SIG + 1, i + 1);
    return w.some((v) => v == null) ? null : w.reduce((a, b) => a + b, 0) / IND_RSI_SIG;
  });
  return { ma, bb: indBollinger(closes), obv: indOBV(past), rsi, rsiSig, past };
}
function volumeProfileOf(past, idxs, bins) {
  const rows = idxs.map((i) => past[i]).filter((c) => !c.halted && c.vol > 0);
  if (!rows.length) return [];
  let lo = Infinity, hi = -Infinity;
  rows.forEach((c) => { lo = Math.min(lo, c.low); hi = Math.max(hi, c.high); });
  const step = (hi - lo) / bins || 1, v = Array(bins).fill(0);
  rows.forEach((c) => {
    if (c.high === c.low) { v[Math.min(bins - 1, Math.floor((c.high - lo) / step))] += c.vol; return; }
    for (let b = 0; b < bins; b++) {
      const bl = lo + b * step, bh = bl + step, ov = Math.min(c.high, bh) - Math.max(c.low, bl);
      if (ov > 0) v[b] += c.vol * ov / (c.high - c.low);
    }
  });
  const total = v.reduce((a, b) => a + b, 0) || 1;
  return v.map((vol, b) => ({ lo: lo + b * step, hi: lo + (b + 1) * step, vol, pct: (vol / total) * 100 }));
}

const IND_MEAN_TIP = `<div class="ind-tip"><b>파란 글자</b>를 누르면 무슨 뜻인지 볼 수 있어요.</div>`;
function indMeanBtn(termId, note) {
  return `<button type="button" class="ind-mean" onclick="event.stopPropagation();openTermDetail('${termId}', '${note}')">${note}<span class="term-bang" aria-hidden="true">?</span></button>`;
}

function renderIndControls() {
  const cnt = ["ma", "vp", "bb", "obv", "rsi"].filter((k) => playInd[k]).length;
  const chk = (k, label, termId, note) => `
    <div class="ind-opt-row">
      <label class="ind-opt"><input type="checkbox" ${playInd[k] ? "checked" : ""} onchange="setPlayInd('${k}', this.checked)"><span>${label}</span></label>
      ${indMeanBtn(termId, note)}
    </div>`;
  const maChk = IND_MA_LIST.map((n) => `<label class="ind-ma ${playInd.ma ? "" : "off"}"><input type="checkbox" ${playInd.ma && playInd.maSet.includes(n) ? "checked" : ""} ${playInd.ma ? "" : "disabled"} onchange="setPlayMA(${n}, this.checked)"><i style="background:${IND_MA_COLOR[n]}"></i>${n}일</label>`).join("");
  return `<div class="ind-wrap">
    <button aria-expanded="${indPanelOpen}" class="seg-btn ind-btn ${indPanelOpen ? "on" : ""}" onclick="toggleIndPanel(event)">보조지표${cnt ? ` <b class="ind-cnt">${cnt}</b>` : ""} ▾</button>
    ${indPanelOpen ? `<div class="ind-panel" onclick="event.stopPropagation()">
      ${IND_MEAN_TIP}
      <div class="ind-sec">상단 지표 <small>가격 차트 위에 겹쳐 그려요</small></div>
      ${chk("ma", "이동평균선", "ind_ma", "평균 가격")}
      <div class="ind-ma-row">${maChk}</div>
      ${chk("vp", "매물대", "ind_vp", "많이 산 가격")}
      ${chk("bb", "볼린저밴드", "ind_bb", "움직이는 폭")}
      <div class="ind-sec">하단 지표 <small>거래량 아래에 따로 그려요</small></div>
      ${chk("obv", "OBV", "ind_obv", "거래량 누적")}
      ${chk("rsi", "RSI", "ind_rsi", "과열·침체")}
    </div>` : ""}
  </div>`;
}
function toggleIndPanel(e) {
  if (e) e.stopPropagation();
  indPanelOpen = !indPanelOpen;
  if (indPanelOpen) session.indUsedCount = (session.indUsedCount || 0) + 1;
  playSfx("tick");
  renderPlayScreen();
  document.querySelector?.(".ind-btn")?.focus?.({preventScroll:true});
}
function closeIndPanel(e) {
  if (e) e.stopPropagation();
  indPanelOpen = false;
  playSfx("tick");
  renderPlayScreen();
  document.querySelector?.(".ind-btn")?.focus?.({preventScroll:true});
}
function saveIndAndRedraw() {
  try { window.localStorage.setItem(IND_STORE, JSON.stringify(playInd)); } catch (e) {}
  const at = () => { const b = document.querySelector("#play-host .ind-btn"); return b && b.getBoundingClientRect ? b.getBoundingClientRect().top : null; }, was = at();
  const pos = Array.from(document.querySelectorAll(".ind-panel input")).indexOf(document.activeElement);
  renderPlayScreen();
  if(pos>=0) document.querySelectorAll(".ind-panel input")[pos]?.focus({preventScroll:true});
  const now = at();
  if (was != null && now != null && typeof window.scrollBy === "function") window.scrollBy({ top: now - was, behavior: "instant" });
}
function setPlayInd(k, on) { playInd[k] = on; saveIndAndRedraw(); }
const indLegendTop = (el) => (el && el.offsetHeight ? el.offsetHeight : 0);
function setPlayMA(n, on) {
  playInd.maSet = on ? [...new Set([...playInd.maSet, n])].sort((a, b) => a - b) : playInd.maSet.filter((x) => x !== n);
  saveIndAndRedraw();
}
document.addEventListener("click", (e) => {
  const path = typeof e.composedPath === "function" ? e.composedPath() : [];
  const inside = path.length
    ? path.some((n) => n && n.classList && (n.classList.contains("ind-wrap") || n.classList.contains("modal-backdrop")))
    : (e.target && typeof e.target.closest === "function" && (e.target.closest(".ind-wrap") || e.target.closest(".modal-backdrop")));
  if (indPanelOpen && !inside) { indPanelOpen = false; renderPlayScreen(); }
});

let indMoreOpen = false;
function toggleIndMore(e) {
  if (e) e.stopPropagation();
  indMoreOpen = !indMoreOpen;
  playSfx("tick");
  if (_chartDrag.stock) renderPlayChartSVG(_chartDrag.stock);
}
const indNameRow = (name, vals = "") => `<div class="ind-row"><span class="ind-name">${name}</span>${vals}</div>`;
const indMaNums = (list) => `<span class="ind-vals">${list.map((n) => `<b style="color:${IND_MA_COLOR[n]}">${n}</b>`).join("")}</span>`;
const IND_BB_NAMES = `<span class="ind-vals">${["상한선", "중심선", "하한선"].map((t) => `<b style="color:${IND_BB_TEXT}">${t}</b>`).join("")}</span>`;
function renderIndLegend() {
  const el = document.getElementById("play-ind-legend");
  if (!el) return;
  const rows = [];
  if (playInd.ma && playInd.maSet.length) rows.push(indNameRow("이동평균선", indMaNums(playInd.maSet)));
  if (playInd.bb) rows.push(indNameRow("볼린저밴드", IND_BB_NAMES));
  if (playInd.vp) rows.push(indNameRow("매물대"));
  const rest = rows.length - 1, more = (t) => `<button type="button" class="ind-more" onclick="toggleIndMore(event)" aria-expanded="${indMoreOpen}">${t}</button>`;
  el.innerHTML = rest < 1 ? rows.join("") : indMoreOpen ? rows.join("") + more("접기 ▴") : rows[0] + more(`외 ${rest}개 ▾`);
  el.style.display = rows.length ? "" : "none";
}

/* ==================== 차트 그림 (배워보기·실전·심화학습 공용 · 라이트/다크 자동 대응) ==================== */
function getChartTheme() {
  const dark = typeof document !== "undefined" && document.documentElement?.dataset?.theme === "dark";
  return dark
    ? { up: "#FF6B78", down: "#60A5FA", flat: "#9CA3AF", ink: "#F9FAFB", sub: "#D1D5DB", grid: "#2B2B36", line: "#3F3F4E", halo: "#202027", hiTxt: "#FF7B86", loTxt: "#7CC0FF", tick: "#6B7684", flatChip: "#4B5563", sigTxt: "#FBBF24", rsiTxt: "#C084FC" }
    : { up: "#F04452", down: "#3182F6", flat: "#8B95A1", ink: "#111827", sub: "#374151", grid: "#F0F2F5", line: "#DDE1E6", halo: "#FFFFFF", hiTxt: "#D92D3C", loTxt: "#1B64DA", tick: "#B0B8C1", flatChip: "#5B6673", sigTxt: "#B45309", rsiTxt: IND_RSI_COLOR };
}
const CH_PAD_L = 6, CH_PAD_R = 70, CH_PAD_T = 42, CH_PAD_B = 28, CH_VOL_GAP = 50, CH_VOL_H = 56;
function chartHeight(set = {}, priceH = 160, vol = true) {
  return CH_PAD_T + priceH + (vol ? CH_VOL_GAP + CH_VOL_H : 24) + (set.obv ? IND_PANE_GAP + IND_OBV_H : 0) + (set.rsi ? IND_PANE_GAP + IND_RSI_H : 0) + CH_PAD_B;
}
function chartNiceStep(range, n) {
  const raw = Math.max(range / n, 1e-9), p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
const chartTextW = (t, fs) => [...t].reduce((a, c) => a + (/[가-힣]/.test(c) ? 0.9 : /[0-9]/.test(c) ? 0.6 : 0.36), 0) * fs;

function drawChart(o) {
  const CH = getChartTheme();
  const { cs, W, from, cnt, set = {}, ic, type = "candle" } = o, priceH = o.priceH || 160, vol = o.vol !== false;
  const L = CH_PAD_L, R = W - CH_PAD_R, top = Math.max(0, (o.top || 0) - 6);
  const step = (R - L) / (cnt + (o.space || 0)), X = (i) => L + step * (i - from) + step / 2;
  const a0 = Math.max(0, Math.floor(from) - 1), a1 = Math.min(cs.length - 1, Math.ceil(from + cnt + (o.space || 0)));
  const all = [], vis = [];
  for (let i = a0; i <= a1; i++) { all.push(i); if (X(i) >= L && X(i) <= R) vis.push(i); }
  if (!vis.length && all.length) vis.push(...all);
  const past = vis.filter((i) => !cs[i].isToday), lastPast = past.length ? past[past.length - 1] : Math.max(0, cs.length - 2);
  const solid = (c) => !c.isToday && !c.halted, hiOf = (c) => (type === "line" || !solid(c) ? c.close : c.high), loOf = (c) => (type === "line" || !solid(c) ? c.close : c.low);
  let maxP = Math.max(...vis.map((i) => (set.vp && solid(cs[i]) ? cs[i].high : hiOf(cs[i])))), minP = Math.min(...vis.map((i) => (set.vp && solid(cs[i]) ? cs[i].low : loOf(cs[i]))));
  const span = maxP - minP || maxP * 0.02, more = vis.filter((i) => !cs[i].isToday).flatMap((i) => [...(set.ma || []).map((n) => ic.ma[n][i]), ...(set.bb && ic.bb[i] ? [ic.bb[i].up, ic.bb[i].lo] : [])]).filter((v) => v != null);
  maxP = Math.min(maxP + span * 0.45, Math.max(maxP, ...more)); minP = Math.max(minP - span * 0.45, Math.min(minP, ...more));
  const gapP = (maxP - minP) * 0.05 || maxP * 0.01 || 1;
  maxP += gapP; minP -= gapP;
  const yr = (p) => ((maxP - p) / (maxP - minP)) * priceH, meets = (p, q) => p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1];
  const pin = (g) => {
    const buy = g.side === "buy", ys = g.days.map((i) => (buy ? yr(loOf(cs[i])) : yr(hiOf(cs[i])))), xs = g.days.map(X), d = buy ? 1 : -1;
    g.t = g.word + (g.n > 1 ? ` ${g.n}번` : "");
    g.w = chartTextW(g.t, 11.5) + 14;
    g.x = Math.max(L + 1 + g.w / 2, Math.min(R - 1 - g.w / 2, (Math.min(...xs) + Math.max(...xs)) / 2));
    g.y = (buy ? Math.max(...ys) : Math.min(...ys)) + d * (g.days.length > 1 ? 19 : 15);
    g.dots = g.days.length > 1 ? g.days.map((i, k) => [xs[k], ys[k] + d * 5]) : [];
    return g;
  };
  const boxOf = (g) => [g.x - g.w / 2 - 1, g.y - 10, g.x + g.w / 2 + 1, g.y + 10];
  const pins = [];
  (o.trades || []).filter((t) => X(t.i) >= L && X(t.i) <= R).sort((p, q) => p.i - q.i).forEach((t) => {
    let g = pin({ side: t.side, word: t.text || (t.side === "buy" ? "매수" : "매도"), color: t.color || (t.side === "buy" ? CH.up : CH.down), n: 1, days: [t.i] });
    for (let k; (k = pins.findIndex((p) => p.side === g.side && p.word === g.word && (p.days.includes(t.i) || meets(boxOf(p), boxOf(g))))) >= 0; ) {
      const [p] = pins.splice(k, 1);
      g = pin({ ...g, n: p.n + g.n, days: [...new Set([...p.days, ...g.days])] });
    }
    pins.push(g);
  });
  pins.forEach((g, k) => { for (let n = 0; n < 400 && pins.some((p, j) => j < k && meets(boxOf(p), boxOf(g))); n++) g.y += g.side === "buy" ? 1 : -1; });
  const exT = Math.max(0, ...pins.map((g) => 5 - (g.y - 10))), exB = Math.max(0, ...pins.map((g) => g.y + 5 - priceH)), gapV = CH_VOL_GAP + exB;
  const T = CH_PAD_T + top + exT, PB = T + priceH, H = Math.round(chartHeight(set, priceH, vol) + top + exT + exB), GT = top ? 4 : T - 10, GB = vol ? PB + gapV - 4 : PB + 20 + exB;
  const Y = (p) => T + yr(p);
  const tx = (x, y, t, a = {}) => `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" font-size="${a.fs || 13}" font-weight="${a.w || 700}" fill="${a.c || CH.sub}"${a.a ? ` text-anchor="${a.a}"` : ""}${a.halo ? ` paint-order="stroke" stroke="${CH.halo}" stroke-width="4" stroke-linejoin="round"` : ""}>${t}</text>`;
  const ln = (x1, y1, x2, y2, c, w = 1, d) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" stroke-width="${w}"${d ? ` stroke-dasharray="${d}"` : ""}/>`;
  const pts = (arr, f) => all.filter((i) => !cs[i].isToday && arr[i] != null).map((i) => `${X(i).toFixed(1)},${f(arr[i]).toFixed(1)}`);
  const poly = (p, c, w, d) => (p.length > 1 ? `<polyline points="${p.join(" ")}" fill="none" stroke="${c}" stroke-width="${w}"${d ? ` stroke-dasharray="${d}"` : ""} stroke-linecap="round" stroke-linejoin="round"/>` : "");
  const defs = `<defs><clipPath id="${o.id}-x"><rect x="${L}" y="0" width="${R - L}" height="${H}"/></clipPath><clipPath id="${o.id}-p"><rect x="${L}" y="${top ? GT : T - 6}" width="${R - L}" height="${GB - (top ? GT : T - 6)}"/></clipPath></defs>`;
  let back = "", under = "", price = "", body = "", over = "", front = "";

  const xt = H - CH_PAD_B, minGap = o.labelGap || 84, every = [1, 2, 5, 10, 20, 25, 30, 40, 60].find((n) => n * step >= minGap) || 60, used = [];
  const tick = (i, bold) => {
    const t = o.label(i), w = chartTextW(t, 13), cx = X(i), lx = Math.max(L + w / 2, Math.min(W - 4 - w / 2, cx));
    if (cx < L + 4 || cx > R || used.some(([a, z]) => lx - w / 2 < z + 8 && lx + w / 2 > a - 8)) return;
    used.push([lx - w / 2, lx + w / 2]);
    back += ln(cx, GT, cx, xt, CH.grid);
    front += ln(cx, xt, cx, xt + 4, CH.tick, 1.2) + `<g class="ch-tick" data-a="${(lx - w / 2).toFixed(1)}" data-z="${(lx + w / 2).toFixed(1)}">${tx(lx, H - 8, t, { a: "middle", w: bold ? 900 : 700, c: bold ? CH.ink : CH.sub })}</g>`;
  };
  const todayI = cs.length - 1;
  if (vis.includes(todayI)) tick(todayI, true);
  vis.filter((i) => o.day(i) % every === 0 && i !== todayI).reverse().forEach((i) => tick(i, i === o.start));

  const fmtNum = (p) => (o.isIndex ? Number(p).toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : fmt(p));
  const st = chartNiceStep(maxP - minP, priceH / 29), nowIn = o.now != null, nowY = nowIn ? Math.max(T, Math.min(PB, Y(o.now))) : -99;
  for (let p = Math.max(st, Math.ceil((maxP - ((GB - 10 - T) / priceH) * (maxP - minP)) / st) * st); Y(p) > GT + 8; p += st) {
    const y = Y(p);
    back += ln(L, y, R, y, CH.grid);
    if (Math.abs(y - nowY) > 19) front += tx(R + 6, y + 4.5, fmtNum(p));
  }
  back += ln(R, top ? 0 : T - 14, R, xt, CH.line) + ln(L, xt, R, xt, CH.line);

  const boxes = [];
  let poc = null;
  if (set.vp && past.length) {
    const bins = volumeProfileOf(cs, past, IND_VP_BINS), mv = Math.max(...bins.map((b) => b.vol)) || 1;
    bins.forEach((b) => {
      const y1 = Y(b.hi), h = Math.max(2, Y(b.lo) - y1 - 2), w = Math.max(2, (b.vol / mv) * (R - L) * 0.45), isTop = b.vol === mv;
      if (isTop) poc = [y1, h];
      under += `<rect x="${L}" y="${y1.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${isTop ? IND_VP_TOP : IND_VP_COLOR}"/>`;
    });
  }
  if (set.bb) {
    const up = pts(ic.bb.map((b) => b && b.up), Y), lo = pts(ic.bb.map((b) => b && b.lo), Y);
    if (up.length > 1) under += `<polygon points="${up.join(" ")} ${lo.slice().reverse().join(" ")}" fill="${IND_BB_FILL}"/>` + poly(up, IND_BB_COLOR, 1.6) + poly(lo, IND_BB_COLOR, 1.6) + poly(pts(ic.bb.map((b) => b && b.mid), Y), IND_BB_COLOR, 1.2, "4 3");
  }

  const bw = Math.max(1.8, Math.min(22, step * 0.74));
  if (type === "line") {
    price += poly(all.map((i) => `${X(i).toFixed(1)},${Y(cs[i].close).toFixed(1)}`), CH.ink, 2.6);
    if (all.includes(todayI)) price += `<circle cx="${X(todayI).toFixed(1)}" cy="${Y(cs[todayI].close).toFixed(1)}" r="4.5" fill="${CH.ink}"/>`;
  } else all.forEach((i) => {
    const c = cs[i], cx = X(i), y = Y(c.close);
    if (!solid(c)) { price += ln(cx - bw / 2 - 1, y, cx + bw / 2 + 1, y, c.isToday ? CH.ink : CH.flat, 3); return; }
    const col = c.close >= c.open ? CH.up : CH.down, y1 = Y(Math.max(c.open, c.close)), y2 = Y(Math.min(c.open, c.close));
    price += ln(cx, Y(c.high), cx, Y(c.low), col, step > 7 ? 1.4 : 1) + `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, y2 - y1).toFixed(1)}" fill="${col}"/>`;
  });
  if (set.ma) IND_MA_LIST.forEach((n) => { if (set.ma.includes(n)) price += poly(pts(ic.ma[n], Y), IND_MA_COLOR[n], n === 20 ? 2.4 : 2); });

  pins.forEach((g) => {
    const y = T + g.y;
    boxes.push([g.x - g.w / 2 - 1, y - 10, g.x + g.w / 2 + 1, y + 10], ...g.dots.map(([x, dy]) => [x - 3, T + dy - 3, x + 3, T + dy + 3]));
    over += g.dots.map(([x, dy]) => `<circle cx="${x.toFixed(1)}" cy="${(T + dy).toFixed(1)}" r="2.6" fill="${g.color}"/>`).join("")
      + `<rect class="ch-badge" x="${(g.x - g.w / 2).toFixed(1)}" y="${(y - 9).toFixed(1)}" width="${g.w.toFixed(1)}" height="18" rx="9" fill="${g.color}"/>` + tx(g.x, y + 4.2, g.t, { fs: 11.5, w: 900, c: "#fff", a: "middle" });
  });
  const arrow = (i, up, t, must, col = CH.ink) => {
    const cx = X(i), c = cs[i], w = chartTextW(t, 13), lx = Math.max(L + 2 + w / 2, Math.min(R - 3 - w / 2, cx)), d = up ? 1 : -1, pad = must ? 0 : 3;
    for (let n = 0; n <= 120; n++) {
      const y = (up ? Y(loOf(c)) + 5 : Y(hiOf(c)) - 5) + n * d, ty = up ? y + 27 : y - 17;
      const word = [lx - w / 2, ty - 12, lx + w / 2, ty + 4], stem = [cx - 5, Math.min(y, y + d * 13), cx + 5, Math.max(y, y + d * 13)];
      if (!must && (word[1] < top + 6 || word[3] > GB - 2)) break;
      if (boxes.some((z) => meets(stem, z) || meets([word[0] - pad, word[1], word[2] + pad, word[3]], z)) && !(must && n === 120)) continue;
      boxes.push(word, stem);
      over += `<path class="ch-arrow" d="M${cx.toFixed(1)} ${(y + 12 * d).toFixed(1)}V${(y + 0.5 * d).toFixed(1)}m-3.8 ${3.8 * d}l3.8 ${-3.8 * d}l3.8 ${3.8 * d}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` + tx(lx, ty, t, { w: 800, c: col, a: "middle", halo: true });
      return true;
    }
    return false;
  };
  const cand = past.filter((i) => !cs[i].halted);
  let startDone = o.start == null || !vis.includes(o.start);
  if (o.hilo !== false && cand.length > 1) {
    const hi = cand.reduce((a, i) => (hiOf(cs[i]) > hiOf(cs[a]) ? i : a)), lo = cand.reduce((a, i) => (loOf(cs[i]) < loOf(cs[a]) ? i : a));
    const word = (head, i, p) => {
      const v = (o.now / p - 1) * 100, r = o.now == null ? "" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`, base = o.isIndex ? `${head} ${fmtNum(p)}` : `${head} ${fmt(p)}원`, full = `${base} (${r}, ${o.label(i)})`;
      return !r ? base : chartTextW(full, 13) < R - L - 8 ? full : `${base} (${r})`;
    };
    const isS = (i) => { if (startDone || i !== o.start) return ""; startDone = true; return "시작 · "; };
    arrow(hi, false, word(`${isS(hi)}최고`, hi, hiOf(cs[hi])), true, CH.hiTxt);
    arrow(lo, true, word(`${isS(lo)}최저`, lo, loOf(cs[lo])), true, CH.loTxt);
  }
  if (!startDone) arrow(o.start, false, "시작") || arrow(o.start, true, "시작");

  const chip = (y, t, col) => `<rect x="${R + 1}" y="${(y - 9.5).toFixed(1)}" width="${CH_PAD_R - 3}" height="19" rx="4" fill="${col}"/>` + tx(R + CH_PAD_R / 2 - 0.5, y + 4.3, t, { fs: 12, w: 800, c: "#fff", a: "middle" });
  let pane = vol ? PB + gapV + CH_VOL_H : PB + 24 + exB;
  if (vol) {
    const vTop = pane - CH_VOL_H, mv = Math.max(1, ...past.map((i) => cs[i].vol || 0)), vw = Math.max(1.8, Math.min(24, step * 0.86));
    back += ln(L, vTop - 4, R, vTop - 4, CH.line);
    over += tx(L + 3, vTop + 10, `거래량${o.volText ? ` <tspan class="ch-v-vol" font-weight="700" fill="${CH.sub}">${o.volText}</tspan>` : ""}`, { w: 800, c: CH.ink, halo: true });
    all.forEach((i) => {
      const c = cs[i], pc = i ? cs[i - 1].close : c.open;
      if (!(c.vol > 0) || c.isToday) return;
      const h = Math.max(2, (c.vol / mv) * (CH_VOL_H - 17));
      body += `<rect x="${(X(i) - vw / 2).toFixed(1)}" y="${(pane - h).toFixed(1)}" width="${vw.toFixed(1)}" height="${h.toFixed(1)}" fill="${c.close > pc ? CH.up : c.close < pc ? CH.down : CH.flat}" fill-opacity=".88"/>`;
    });
    const lc = cs[lastPast], lp = lastPast ? cs[lastPast - 1].close : lc.open;
    if (lc.vol > 0) {
      const y = Math.min(pane - 10, Math.max(vTop + 17, pane - (lc.vol / mv) * (CH_VOL_H - 17)));
      if (y - vTop > 34) front += tx(R + 6, vTop + 18, indShares(mv), { fs: 12 });
      front += chip(y, indShares(lc.vol), lc.close > lp ? CH.up : lc.close < lp ? CH.down : CH.flatChip);
    }
  }

  let box = null;
  const head = (t, html) => { back += ln(L, t - 2, R, t - 2, CH.line); over += tx(L + 3, t + 13, html, { w: 800, c: CH.ink, halo: true }); };
  if (set.obv) {
    const t = pane + IND_PANE_GAP, b = t + IND_OBV_H, v = past.map((i) => ic.obv[i]).filter((x) => x != null);
    let mn = v.length ? Math.min(...v) : 0, mx = v.length ? Math.max(...v) : 1;
    if (mn === mx) { mn -= 1; mx += 1; }
    const f = (x) => t + 22 + ((mx - x) / (mx - mn)) * (b - t - 28);
    head(t, `OBV <tspan class="ch-v-obv" fill="${IND_OBV_COLOR}">${ic.obv[lastPast] == null ? "-" : indShares(ic.obv[lastPast])}</tspan>`);
    const ov = ic.obv[lastPast], oy = ov == null ? -99 : f(ov);
    [mx, mn].forEach((x) => { if (Math.abs(f(x) - oy) > 17) front += tx(R + 6, f(x) + 4, indShares(x), { fs: 12 }); });
    if (ov != null) front += chip(oy, indShares(ov), IND_OBV_COLOR);
    body += poly(pts(ic.obv, f), IND_OBV_COLOR, 2);
    pane = b; box = [t, b];
  }
  if (set.rsi) {
    const t = pane + IND_PANE_GAP, b = t + IND_RSI_H, f = (x) => t + 20 + ((100 - x) / 100) * (b - t - 26), rv = ic.rsi[lastPast], sv = ic.rsiSig[lastPast];
    head(t, `RSI <tspan class="ch-v-rsi" fill="${CH.rsiTxt}">${rv == null ? "-" : rv.toFixed(1)}</tspan> <tspan class="ch-v-sig" fill="${CH.sigTxt}" font-weight="700">시그널 ${sv == null ? "-" : sv.toFixed(1)}</tspan>`);
    back += `<rect x="${L}" y="${f(70)}" width="${R - L}" height="${f(30) - f(70)}" fill="${IND_RSI_BAND}"/>` + ln(L, f(70), R, f(70), "rgba(240,68,82,.6)", 1, "4 3") + ln(L, f(30), R, f(30), "rgba(49,130,246,.6)", 1, "4 3");
    front += tx(R + 6, f(70) + 4, "70 과열", { fs: 12, c: CH.hiTxt }) + tx(R + 6, f(30) + 4, "30 침체", { fs: 12, c: CH.loTxt });
    body += poly(pts(ic.rsi, f), CH.rsiTxt, 2.4) + poly(pts(ic.rsiSig, f), IND_RSI_SIG_COLOR, 1.6, "4 3");
    pane = b; box = [t, b];
  }

  if (nowIn) {
    const col = o.prev == null || o.now === o.prev ? CH.flat : o.now > o.prev ? CH.up : CH.down;
    under += ln(L, nowY, R, nowY, col, 1, "2 4");
    front += `<rect x="${R + 1}" y="${(nowY - 11).toFixed(1)}" width="${CH_PAD_R - 3}" height="22" rx="4" fill="${o.now === o.prev || o.prev == null ? CH.flatChip : col}"/>` + tx(R + CH_PAD_R / 2 - 0.5, nowY + 4.6, fmtNum(o.now), { w: 800, c: "#fff", a: "middle" });
  }
  const svg = `${defs}${back}<g clip-path="url(#${o.id}-p)">${under}${price}</g><g clip-path="url(#${o.id}-x)">${body}<line class="ch-cross" x1="-9" y1="${GT}" x2="-9" y2="${xt}" stroke="#6B7684" stroke-width="1" stroke-dasharray="3 3"/>${over}<circle class="ch-dot" r="5" fill="${CH.ink}" stroke="#fff" stroke-width="2" visibility="hidden"/></g>${front}<g class="ch-date" visibility="hidden"><rect y="${H - CH_PAD_B + 1}" height="${CH_PAD_B - 3}" rx="5" fill="${CH.ink}"/>${tx(0, H - 8, "", { c: CH.halo, w: 800, a: "middle" })}</g>`;
  return { svg, H, X, Y, L, R, T, PB, step, poc, pane: box, all };
}

const CHART_PERIODS = [[10, "2주"], [20, "1개월"], [60, "3개월"], [120, "6개월"]];
const CHART_MIN = 7, CHART_MAX = 120;
const chartView = (cnt) => cnt + Math.max(1, cnt * 0.12);
const CHART_PRE = 120;
const chartDayName = (c) => (c.isToday ? "오늘" : c.day > 0 ? `${c.day}일차` : `시작 ${1 - c.day}일 전`);

function renderPlayChartSVG(stock) {
  const svg = document.getElementById("play-chart-svg");
  if (!svg) return;
  const W = Math.max(280, Math.min(1060, Math.round(svg.clientWidth) || 420));
  const respPriceH = W >= 680 ? 172 : 160;
  const allPast = stock.candles.slice(0, stock.preDays - 1 + session.day), prevC = getTradePrice(stock);
  const cs = [...allPast, { day: session.day, open: prevC, high: prevC, low: prevC, close: prevC, vol: 0, halted: isHalted(stock), retPct: 0, isToday: true }];
  const IC = calcPlayIndicators(allPast), first = Math.max(0, stock.preDays - CHART_PRE), last = allPast[allPast.length - 1];
  const cnt = Math.max(CHART_MIN, Math.min(cs.length - first, session.chartZoom)), maxOff = Math.max(0, cs.length - first - cnt);
  session.chartOffset = Math.max(0, Math.min(maxOff, session.chartOffset));
  const set = { ma: playInd.ma ? playInd.maSet : [], vp: playInd.vp, bb: playInd.bb, obv: playInd.obv, rsi: playInd.rsi };
  renderChartInfo(cs[cs.length - 1], last, IC, allPast.length - 1);
  renderIndLegend();
  const g = drawChart({
    id: "play-ch", isIndex: !!stock.isIndex, top: Math.max(40, indLegendTop(document.getElementById("play-ind-legend")) + 6), W, priceH: respPriceH, cs, ic: IC, set, type: session.chartType, from: cs.length - cnt - session.chartOffset, cnt, space: chartView(cnt) - cnt,
    now: prevC, prev: session.day > 1 ? getTradePrice(stock, session.day - 1) : (last ? last.close : null), day: (i) => cs[i].day - 1, label: (i) => chartDayName(cs[i]), start: stock.preDays,
    trades: [], volText: last && !last.halted ? `어제 ${indShares(last.vol)}주` : "",
  });
  const plotW = g.R - g.L;
  svg.setAttribute("viewBox", `0 0 ${W} ${g.H}`);
  svg.style.height = g.H + "px";
  svg.innerHTML = g.svg;
  const back = document.getElementById("chart-today");
  if (back) back.hidden = session.chartOffset < 0.5;
  const tipArgs = g.all.map((i) => ({ cx: g.X(i), cy: g.Y(cs[i].close), i, c: cs[i] }));
  const viewCnt = chartView(cnt);
  if (document.querySelectorAll) {
    document.querySelectorAll(".chart-foot .chart-seg button").forEach((b, k) => b.classList && b.classList.toggle("on", CHART_PERIODS[k][0] === session.chartZoom));
  }

  const rect = svg.getBoundingClientRect ? svg.getBoundingClientRect() : { width: W };
  const renderedW = rect && rect.width > 60 ? rect.width : W;
  const pxPerDay = Math.max(2, (renderedW * (plotW / W)) / viewCnt);

  _chartDrag.maxOff = maxOff;
  _chartDrag.stock = stock;
  _chartDrag.pxPerDay = pxPerDay;
  _chartDrag.lastTipArgs = tipArgs;
  _chartDrag.lastInd = IC;
  _chartDrag.W = W;
  _chartDrag.L = g.L;
  _chartDrag.R = g.R;
  _chartDrag.total = cs.length;
  if (_chartDrag.latched) _holdKeep(svg);
  _ensureGlobalChartDragListeners();
  if (!svg.dataset.dragBound) {
    svg.dataset.dragBound = "1";
    const startDrag = (clientX, isTouch) => {
      _chartDrag.active = true;
      _chartDrag.isTouch = isTouch;
      _chartDrag.moved = false;
      _chartDrag.startX = clientX;
      _chartDrag.startOffset = session.chartOffset;
      svg.classList.add("dragging");
    };
    svg.addEventListener("mousedown", (e) => {
      e.preventDefault();
      if (_fromTouch()) return;
      startDrag(e.clientX, false);
    });
    svg.addEventListener("mousemove", (e) => {
      if (!_chartDrag.active && !_chartDrag.latched && !_fromTouch()) _pickCandleTipByClientX(svg, e.clientX);
    });
    svg.addEventListener("click", (e) => {
      if (_chartDrag.moved || _fromTouch()) return;
      if (_chartDrag.latched) _holdOff();
      else _pickCandleTipByClientX(svg, e.clientX);   // 톡 누르기는 PC 마우스에서만. 휴대폰은 꾹 누를 때만 켜져요
    });
    svg.addEventListener("touchstart", (e) => {
      const ts = _chartTouches(e);
      _chartDrag.touchAt = Date.now();
      if (ts.length > 1) {
        e.preventDefault();   // 화면 전체가 커지지 않고 차트만 커지게
        _pinchStart(svg, ts);
      } else if (ts[0]) {
        startDrag(ts[0].clientX, true);
        _chartDrag.startY = ts[0].clientY;
        _chartDrag.lastX = ts[0].clientX;
        _holdArm();
      }
    }, { passive: false });
    svg.addEventListener("contextmenu", (e) => { if (_chartDrag.isTouch || _fromTouch()) e.preventDefault(); });   // 꾹 눌러도 휴대폰 메뉴가 뜨지 않게
    svg.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      const f = _chartFrac(svg, e.clientX), dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      _zoomChart(session.chartZoom * Math.exp(Math.max(-15, Math.min(15, dy * (e.ctrlKey ? 1 : 0.15))) * 0.01), _chartDayAt(f), f);
    }, { passive: false });
  }
}

function renderChartInfo(c, prev, IC, a) {
  const el = document.getElementById("play-chart-tip");
  if (!el) return;
  const isIdx = session.playSubView === "kospi";
  const won = (v) => (v == null ? "-" : isIdx ? Number(v).toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : `${fmt(v)}원`), later = reviewDay() ? "—" : `<em>내일 나와요</em>`, cell = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
  const rate = (v) => (prev ? Number(((v / prev.close - 1) * 100).toFixed(1)) : 0), tone = (d) => (d > 0 ? "up" : d < 0 ? "down" : ""), d = rate(c.close);
  const px = (v) => { const r = rate(v); return won(v) + (prev ? `<small class="${tone(r)}">(${r > 0 ? "+" : ""}${r.toFixed(1)}%)</small>` : ""); };
  const right = c.halted ? "거래정지" : c.isToday ? (isIdx ? "지금은 기준 지수만 나왔어요" : "지금은 시작 가격만 나왔어요") : `<b class="${tone(d)}">${d > 0 ? `전날보다 ${d}% 올랐어요` : d < 0 ? `전날보다 ${-d}% 내렸어요` : "전날과 같아요"}</b>`;
  const four = c.halted ? ["-", "-", won(c.close), "-"] : c.isToday ? [won(c.open), later, later, later] : [px(c.open), px(c.high), px(c.close), px(c.low)];
  const grid = (cells, cls = "") => `<div class="ci-grid ${cls}">${cells.join("")}</div>`, name = (t, col) => `<i style="color:${col}">${t}</i>`, note = c.isToday ? " <small>어제까지</small>" : "";
  const sec = (t, cells) => `<div class="ci-sec"><p>${t}${note}</p>${grid(cells)}</div>`, bb = playInd.bb && IC.bb[a];
  el.innerHTML = `<div class="ci-head"><strong>${c.isToday && reviewDay() ? "최종 확인일" : c.isToday ? `오늘 (${c.day}일차)` : chartDayName(c)}</strong><span>${right}</span></div>
    ${grid(["시작", "최고", "마지막", "최저"].map((k, i) => cell(k, four[i])), "ci-px")}
    ${playInd.ma && playInd.maSet.length ? sec("이동평균선", playInd.maSet.map((n) => cell(name(`${n}일선`, IND_MA_COLOR[n]), won(IC.ma[n][a])))) : ""}
    ${bb ? sec("볼린저밴드", [["상한선", bb.up], ["중심선", bb.mid], ["하한선", bb.lo]].map(([t, v]) => cell(name(t, IND_BB_TEXT), won(v)))) : ""}`;
  if (!c.isToday || typeof document.createElement !== "function" || typeof el.appendChild !== "function") return;
  try {
    const t = document.createElement("div");
    t.className = "ci-grid ci-px ci-probe";
    t.innerHTML = cell("마지막", `${won(Math.max(...IC.past.map((x) => x.high)))}<small>(+29.9%)</small>`) + "<div></div>";
    el.classList?.remove("tight");
    el.appendChild(t);
    const over = t.firstChild && t.firstChild.scrollWidth > t.firstChild.clientWidth;
    if (typeof t.remove === "function") t.remove();
    el.classList?.toggle("tight", !!over);
  } catch (e) {}
}

function showPlayCandleTip(p) {
  const cross = document.querySelector("#play-chart-svg .ch-cross");
  if (!_chartDrag.lastInd || !p || !p.c) return;
  const past = _chartDrag.lastInd.past;
  renderChartInfo(p.c, past[p.i - 1], _chartDrag.lastInd, Math.min(p.i, past.length - 1));
  if (cross) { cross.setAttribute("x1", p.cx); cross.setAttribute("x2", p.cx); }
  const ic = _chartDrag.lastInd, a = Math.min(p.i, past.length - 1), put = (k, t) => { const e = document.querySelector(`#play-chart-svg .ch-v-${k}`); if (e) e.textContent = t; };
  put("vol", past[a].halted ? "거래정지" : `${p.c.isToday ? "어제 " : ""}${indShares(past[a].vol)}주`);
  put("obv", ic.obv[a] == null ? "-" : indShares(ic.obv[a]));
  put("rsi", ic.rsi[a] == null ? "-" : ic.rsi[a].toFixed(1));
  put("sig", `시그널 ${ic.rsiSig[a] == null ? "-" : ic.rsiSig[a].toFixed(1)}`);
  const tag = document.querySelector("#play-chart-svg .ch-date");
  if (tag && tag.children && tag.children.length >= 2) {
    const t = chartDayName(p.c), w = chartTextW(t, 13) + 18, x = Math.max(2, Math.min((_chartDrag.W || 420) - CH_PAD_R - w + 6, p.cx - w / 2)), [r, s] = tag.children;
    r.setAttribute("x", x); r.setAttribute("width", w); s.setAttribute("x", x + w / 2); s.textContent = t;
    tag.setAttribute("visibility", "visible");
    if (document.querySelectorAll) {
      document.querySelectorAll("#play-chart-svg .ch-tick").forEach((g) => g.setAttribute("visibility", +g.dataset.a < x + w + 4 && +g.dataset.z > x - 4 ? "hidden" : "visible"));
    }
  }
}

const PLAY_STOCKS_PAGE_LIMIT = 10;

function isFavoriteStock(stockId) {
  return Array.isArray(session.favorites) && session.favorites.includes(stockId);
}

function toggleFavoriteStock(stockId) {
  if (!Array.isArray(session.favorites)) session.favorites = [];
  const idx = session.favorites.indexOf(stockId);
  if (idx >= 0) session.favorites.splice(idx, 1);
  else session.favorites.push(stockId);
  playSfx("tick");
  saveActivePlay();
  renderPlayScreen();
}

function expandAllPlayStocks() {
  session.stocksExpanded = true;
  syncRoute();
  playSfx("tick");
  const grid = document.getElementById("play-stocks-grid");
  const moreHost = document.getElementById("play-stocks-more-host");
  if (grid) grid.innerHTML = renderPlayStocksGridHtml();
  if (moreHost) moreHost.innerHTML = renderPlayStocksMoreBtnHtml();
  grid?.querySelectorAll?.(".toss-stock-main")?.[PLAY_STOCKS_PAGE_LIMIT]?.focus?.({preventScroll:true});
}

// 종목명 검색 (종목명 포함 일치 · 공백 무시) + [첫 화면/전체종목/관심종목] + 업종 필터 통합
function getFilteredVisibleStocks() {
  let list = session.stocks || [];
  if (session.playSubView === "main") {
    return list.filter((s) => session.holdings[s.id] && session.holdings[s.id].qty > 0);
  }
  if (session.playListTab === "fav") {
    return list.filter((s) => isFavoriteStock(s.id));
  }
  if (session.sectorFilter !== "ALL") {
    list = list.filter((s) => matchesSectorFilter(s.sector, session.sectorFilter));
  }
  const qNorm = String(session.stockSearchQuery || "").trim().replace(/\s+/g, "").toLowerCase();
  if (qNorm) {
    list = list.filter((s) => String(s.name || "").replace(/\s+/g, "").toLowerCase().includes(qNorm));
  }
  return list;
}

function shouldLimitPlayStocks(list) {
  return session.playSubView !== "main" && !session.stocksExpanded && list.length > PLAY_STOCKS_PAGE_LIMIT;
}

function renderPlayStocksMoreBtnHtml() {
  const list = getFilteredVisibleStocks();
  if (!shouldLimitPlayStocks(list)) return "";
  const remain = list.length - PLAY_STOCKS_PAGE_LIMIT;
  return `
    <div class="stock-more-wrap">
      <button type="button" class="stock-more-btn" onclick="expandAllPlayStocks()">
        더보기 (남은 ${remain}개 종목 모두 보기) ▾
      </button>
    </div>`;
}

function setPlayListTab(tab) {
  if (tab === "main" || tab === "my") {
    session.playSubView = "main";
  } else {
    session.playSubView = "browse";
    session.playListTab = tab === "fav" ? "fav" : "all";
  }
  session.stocksExpanded = false;
  playSfx("tick");
  renderPlayScreen();
  window.scrollTo({ top: 0, behavior: "instant" });
  focusChoice(".play-top-tabs .play-list-tab");
}

function renderPlayStocksGridHtml() {
  const fullList = getFilteredVisibleStocks();
  const isMyTab = session.playSubView === "main";
  const isFavTab = !isMyTab && session.playListTab === "fav";
  if (!fullList.length) {
    if (isMyTab) return '<p class="stock-search-empty">아직 보유한 주식이 없어요.<br>위 <strong>[전체종목]</strong> 탭을 눌러 회사들을 살펴보세요.</p>';
    if (isFavTab) {
      return `
        <div class="stock-search-empty">
          아직 담아둔 관심종목이 없어요.<br/>
          <span style="font-size:14px;color:var(--text-muted)">종목 오른쪽의 하트(♡)를 누르면 여기에 모여요!</span>
        </div>`;
    }
    const rawQ=escapeSearch(session.stockSearchQuery).trim();
    return `
      <div class="stock-search-empty">
        ${rawQ ? `‘${rawQ}’이(가) 들어간 종목이 없어요.` : "해당 조건에 맞는 종목이 없어요."}
        ${rawQ ? `<div style="margin-top:10px"><button type="button" class="btn btn-soft btn-sm" onclick="clearStockSearch()">검색 지우기</button></div>` : ""}
      </div>`;
  }
  const list = shouldLimitPlayStocks(fullList) ? fullList.slice(0, PLAY_STOCKS_PAGE_LIMIT) : fullList;
  return list.map((s) => {
    const sp = getTradePrice(s), sr = getRetPct(s), sDiff = getPriceDiffWon(s), sh = isHalted(s);
    const h = session.holdings[s.id];
    const hq = (h && h.qty) || 0;
    const pCls = sh ? "flat" : sDiff > 0 ? "up" : sDiff < 0 ? "down" : "flat";
    const holdPnl = hq > 0 ? Math.round((sp - h.avgPrice) * hq) : 0;
    const holdPnlPct = hq > 0 && h.avgPrice > 0 ? ((sp - h.avgPrice) / h.avgPrice) * 100 : 0;
    const subTxt = isMyTab && hq > 0
      ? `내 평균 ${fmt(Math.round(h.avgPrice))}원 · 현재 ${fmt(sp)}원`
      : (s.bizDesc || s.sector);
    const rightTop = isMyTab && hq > 0 ? `${fmt(sp * hq)}원` : `${fmt(sp)}원`;
    const rightBot = isMyTab && hq > 0
      ? `${holdPnl > 0 ? `내 수익 +${fmt(holdPnl)}원` : holdPnl < 0 ? `내 손실 ${fmt(holdPnl)}원` : "본전 0원"} (${holdPnlPct >= 0 ? "+" : ""}${holdPnlPct.toFixed(1)}%)`
      : sh ? "거래정지" : formatDayChangeLabel(sDiff, sr, false);
    const rightCls = isMyTab && hq > 0 ? (holdPnl > 0 ? "up" : holdPnl < 0 ? "down" : "flat") : pCls;
    const favOn = isFavoriteStock(s.id);
    return `
      <div class="toss-stock-row ${sh ? "halted" : ""}">
        <button type="button" class="toss-stock-main" onclick="openStockChartDetail('${s.id}')">
          ${renderStockAvatar(s.name, s.sector)}
          <div class="toss-stock-left">
            <div class="toss-stock-name-row">
              <span class="toss-stock-name">${s.name}</span>
              ${sh ? `<span class="mini-badge halt">거래정지</span>` : hq > 0 ? `<span class="toss-hold-pill">${hq}주 보유</span>` : ""}
            </div>
            <span class="toss-stock-sub">${subTxt}</span>
          </div>
          <div class="toss-stock-right">
            <span class="toss-stock-price">${rightTop}</span>
            <span class="toss-stock-ret ${rightCls}">${rightBot}</span>
          </div>
        </button>
        <button type="button" class="fav-heart-btn stock-row-fav ${favOn ? "active" : ""}" onclick="event.stopPropagation();toggleFavoriteStock('${s.id}')" aria-label="${s.name} 관심종목 ${favOn ? "해제" : "추가"}" aria-pressed="${favOn}" title="관심종목">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="${favOn ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
      </div>`;
  }).join("");
}
function escapeSearch(value){
  return String(value || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
function onStockSearchInput(val) {
  session.stockSearchQuery = val;
  syncRoute();
  const grid = document.getElementById("play-stocks-grid");
  if (grid) grid.innerHTML = renderPlayStocksGridHtml();
  const moreHost = document.getElementById("play-stocks-more-host");
  if (moreHost) moreHost.innerHTML = renderPlayStocksMoreBtnHtml();
  const clr = document.getElementById("play-stock-search-clear");
  if (clr) clr.style.display = val ? "inline-block" : "none";
  const status=document.getElementById("search-status");
  if(status) status.textContent=getFilteredVisibleStocks().length+"개 종목";
}

function clearStockSearch() {
  session.stockSearchQuery = "";
  syncRoute();
  const inp = document.getElementById("play-stock-search");
  if (inp) { inp.value = ""; inp.focus(); }
  const clr = document.getElementById("play-stock-search-clear");
  if (clr) clr.style.display = "none";
  const grid = document.getElementById("play-stocks-grid");
  if (grid) grid.innerHTML = renderPlayStocksGridHtml();
  const moreHost = document.getElementById("play-stocks-more-host");
  if (moreHost) moreHost.innerHTML = renderPlayStocksMoreBtnHtml();
}

function setSectorFilter(val) {
  const prevScroll = document.querySelector?.(".sector-chips")?.scrollLeft || 0;
  session.sectorFilter = val;
  session.stocksExpanded = false;
  renderPlayScreen();
  const chips = document.querySelector?.(".sector-chips");
  if (chips && prevScroll) chips.scrollLeft = prevScroll;
  focusChoice(".sector-chip");
  document.querySelector?.(".sector-chip.active")?.scrollIntoView?.({block:"nearest",inline:"nearest"});
}
function setPlayChartType(t) {
  session.chartType = t;
  playSfx("tick");
  renderPlayScreen();
}

function openOrderSheet(side) {
  if (!session.active || reviewDay()) return ;
  const st = session.stocks.find((x) => x.id === session.selectedId);
  if (!st || isHalted(st)) return;
  session.orderSide = side === "sell" ? "sell" : "buy";
  playSfx("tick");
  renderOrderSheetBody();
  openModal("modal-order-sheet");
}

function renderOrderSheetBody() {
  const body = document.getElementById("order-sheet-body");
  const st = session.stocks.find((x) => x.id === session.selectedId);
  if (!body || !st) return;

  const isBuy = session.orderSide === "buy";
  const price = getTradePrice(st);
  const holdObj = session.holdings[st.id] || { qty: 0, avgPrice: 0 };
  const holdVal = holdObj.qty * price;
  const total = getPortfolioTotal();
  const holdWeightPct = total > 0 ? (holdVal / total) * 100 : 0;
  const holdPnl = holdObj.qty > 0 ? Math.round((price - holdObj.avgPrice) * holdObj.qty) : 0;
  const defaultQty = isBuy ? 1 : Math.max(1,holdObj.qty);

  body.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
      <div>
        <h3 style="font-size:20px;color:var(--text)">${st.name} ${isBuy ? "구매하기" : "판매하기"}</h3>
        <div class="num" style="font-size:14px;color:var(--text-sub);margin-top:2px">오늘 시작가 · 1주 ${fmt(price)}원</div>
      </div>
      <button type="button" class="btn btn-soft btn-sm" style="min-height:38px;padding:6px 12px" onclick="closeModal('modal-order-sheet')">닫기</button>
    </div>

    <div class="num">
      <div class="order-market-pill">
        <span>주문 방식</span>
        <strong>${termLink("market_order", "시장가")} (오늘 시작가 바로 거래)</strong>
      </div>
      ${isBuy && holdWeightPct > 30 ? `
        <div class="warn-strip">현재 [${st.name}] 비중이 전체 자산의 ${holdWeightPct.toFixed(0)}%예요. ${termLink("diversify", "분산투자")}도 참고해 보세요.</div>` : ""}

      <div id="play-inline-notice" role="alert" class="inline-notice-box" style="display:none"></div>

      ${isBuy ? `
        <div class="row-kv">
          <span>주문 가능 금액 (예수금)</span>
          <strong style="color:var(--sage)">${fmt(session.cash)}원</strong>
        </div>` : `
        <div class="detail-avg-strip" style="margin-top:0;margin-bottom:10px">
          <span>내 평균 ${fmt(Math.round(holdObj.avgPrice))}원 · 보유 ${holdObj.qty}주</span>
          <span class="${holdPnl > 0 ? "up" : holdPnl < 0 ? "down" : "flat"}">${holdPnl > 0 ? "▲ +" : holdPnl < 0 ? "▼ " : ""}${fmt(holdPnl)}원</span>
        </div>`}

      <div class="row-kv">
        <span>몇 주 ${isBuy ? "살까요" : "팔까요"}?</span>
        <div class="qty-stepper">
          <button type="button" class="step-btn" aria-label="1주 줄이기" onclick="stepQty(-1)">−</button>
          <input aria-label="주문 수량, 주 단위" id="play-qty" class="qty-input" type="number" inputmode="numeric" aria-describedby="qty-limit" min="1" max="${getOrderMaxQty()}" value="${defaultQty}" oninput="updatePlayEst()" />
          <button type="button" class="step-btn" aria-label="1주 늘리기" onclick="stepQty(1)">+</button>
          <button type="button" class="qty-reset-btn" onclick="resetPlayQty()">1주</button>
        </div>
      </div>
    <p id="qty-limit">지금 ${isBuy?"살":"팔"} 수 있는 수량은 최대 ${fmt(getOrderMaxQty())}주예요.</p>
      <!-- 4칸 비율 버튼 -->
      <div class="pct-row-4">
        <button type="button" class="pct-chip" onclick="setPlayPct(0.1)">10%</button>
        <button type="button" class="pct-chip" onclick="setPlayPct(0.25)">25%</button>
        <button type="button" class="pct-chip" onclick="setPlayPct(0.5)">50%</button>
        <button type="button" class="pct-chip" onclick="setPlayPct(1)">최대</button>
      </div>

      <div class="row-kv" style="padding-top:10px;border-top:1px solid var(--border-light)">
        <span>${isBuy?"최종 금액 (수수료 포함)":"최종 금액 (비용 제외)"}</span>
        <strong aria-live="polite" id="play-est" style="font-size:20px">0원</strong>
      </div>

      <button type="button" class="btn ${isBuy ? "btn-up" : "btn-down"} btn-full" style="min-height:54px;font-size:18px" onclick="requestOrder()">
        ${isBuy ? "구매하기" : "판매하기"}
      </button>
    </div>`;
  updatePlayEst();
}

function getOrderMaxQty() {
  const st = session.stocks.find((x) => x.id === session.selectedId);
  if (!st) return 1;
  if (session.orderSide === "sell") {
    return session.holdings[st.id]?.qty || 0;
  }
  const price = getTradePrice(st);
  if (!price || price <= 0) return 1;
  let maxBuy = Math.floor(session.cash / price);
  while (maxBuy > 0 && maxBuy * price + calcFee(maxBuy * price) > session.cash) maxBuy--;
  return maxBuy;
}

function stepQty(delta) {
  const el = document.getElementById("play-qty");
  if (!el) return;
  const maxQ = getOrderMaxQty();
  const cur = parseInt(el.value || "0", 10) || 0;
  const next = Math.min(maxQ, Math.max(1,cur+delta));
  el.value = next;
  playSfx("tick");
  updatePlayEst();
  if(delta>0 && cur>=maxQ) setPlayInlineNotice("최대 "+fmt(maxQ)+"주까지만 주문할 수 있어요.");
}

function resetPlayQty() {
  const el = document.getElementById("play-qty");
  if (!el) return;
  el.value = 1;
  playSfx("tick");
  setPlayInlineNotice("");
  updatePlayEst();
}

function setPlayPct(pct) {
  const st = session.stocks.find((x) => x.id === session.selectedId);
  if (!st) return;
  const price = getTradePrice(st);
  const heldQty = (session.holdings[st.id] && session.holdings[st.id].qty) || 0;
  if (session.orderSide === "sell") {
    if (heldQty <= 0) { setPlayInlineNotice("먼저 주식을 매수(구매)하신 뒤에 매도(판매)하실 수 있습니다."); return; }
    setPlayInlineNotice("");
    const qty = pct >= 1 ? heldQty : Math.max(1, Math.min(heldQty, Math.round(heldQty * pct)));
    const el = document.getElementById("play-qty");
    if (el) el.value = qty;
    updatePlayEst();
    return;
  }
  const budget = Math.floor(session.cash * pct);
  let qty = Math.floor(budget / price);
  while (qty > 0 && qty * price + calcFee(qty * price) > session.cash) qty--;
  if (qty < 1) { setPlayInlineNotice(`주문 가능 금액(${fmt(session.cash)}원)으로는 1주도 구매할 수 없습니다.`); return; }
  setPlayInlineNotice("");
  const el = document.getElementById("play-qty");
  if (el) el.value = qty;
  updatePlayEst();
}

function updatePlayEst() {
  const st = session.stocks.find((x) => x.id === session.selectedId);
  const el = document.getElementById("play-qty"), est = document.getElementById("play-est");
  if (!st || !el || !est) return;
  let q = parseInt(el.value || "0", 10);
  setPlayInlineNotice("");
  if (session.orderSide === "sell" && q > 0) {
    const heldQ = Math.max(1, (session.holdings[st.id] && session.holdings[st.id].qty) || 1);
    if (q > heldQ) {
      q = heldQ;
      el.value = q;
      setPlayInlineNotice("가진 수량인 "+heldQ+"주까지만 팔 수 있어요. 수량을 확인해 주세요.");
    }
  }
  const gross=Math.max(0,q||0)*getTradePrice(st);
  est.textContent=fmt(session.orderSide==="buy" ? gross+calcFee(gross) : gross-calcFee(gross)-calcTax(gross))+"원";
}

function requestOrder() {
  if (!session.active || reviewDay()) return ;
  const st = session.stocks.find((x) => x.id === session.selectedId);
  if (isHalted(st)) { setPlayInlineNotice("금일 거래정지 종목은 거래할 수 없습니다."); return; }
  const qty=Number(document.getElementById("play-qty").value);
  if(!Number.isSafeInteger(qty)){setPlayInlineNotice("수량은 1주씩, 소수점 없이 입력해 주세요.");return;}
  if (!qty || qty <= 0) { setPlayInlineNotice("1주 이상 입력해 주세요."); return; }

  const price = getTradePrice(st);
  const gross = qty * price, fee = calcFee(gross);
  const warnBox = document.getElementById("confirm-warn-box");

  if (session.orderSide === "buy") {
    const totalCost = gross + fee;
    if (totalCost > session.cash) { setPlayInlineNotice(`주문 가능 금액(${fmt(session.cash)}원)이 부족합니다.`); return; }
    setPlayInlineNotice("");
    const curVal = ((session.holdings[st.id] && session.holdings[st.id].qty) || 0) * price;
    const afterWeight = ((curVal + gross) / getPortfolioTotal()) * 100;
    session.draftOrder = { stockId: st.id, side: "buy", qty, price, gross, fee, tax: 0, net: totalCost, afterWeight };
    document.getElementById("confirm-title").textContent = `${st.name} ${qty}주를 매수(구매)할까요?`;
    document.getElementById("confirm-summary").innerHTML = `
      <div class="row-kv"><span>주문 방식</span><strong>시장가 (오늘 시작가 바로 거래)</strong></div>
      <div class="row-kv"><span>종목 · 수량</span><strong>${st.name} ${qty}주</strong></div>
      <div class="row-kv"><span>1주 시작가</span><strong>${fmt(price)}원</strong></div>
      <div class="row-kv"><span>${termLink("fee", "수수료")} (0.015%)</span><strong>+${fmt(fee)}원</strong></div>
      <div class="row-kv" style="margin:0;padding-top:8px;border-top:1px solid var(--border)"><span>최종 금액</span><strong class="up">${fmt(totalCost)}원</strong></div>`;
    const btn = document.getElementById("btn-confirm-go");
    btn.className = "btn btn-up";
    btn.textContent = `${qty}주 매수 확정`;
  } else {
    const hq = (session.holdings[st.id] && session.holdings[st.id].qty) || 0;
    if (qty > hq) { setPlayInlineNotice(`보유하신 수량(${hq}주)보다 많이 매도(판매)할 수 없습니다.`); return; }
    setPlayInlineNotice("");
    const tax = calcTax(gross), netRecv = gross - fee - tax;
    session.draftOrder = { stockId: st.id, side: "sell", qty, price, gross, fee, tax, net: netRecv };
    document.getElementById("confirm-title").textContent = `${st.name} ${qty}주를 매도(판매)할까요?`;
    document.getElementById("confirm-summary").innerHTML = `
      <div class="row-kv"><span>주문 방식</span><strong>시장가 (오늘 시작가 바로 거래)</strong></div>
      <div class="row-kv"><span>종목 · 수량</span><strong>${st.name} ${qty}주</strong></div>
      <div class="row-kv"><span>1주 시작가</span><strong>${fmt(price)}원</strong></div>
      <div class="row-kv"><span>증권사 ${termLink("fee", "수수료")} (0.015%)</span><strong>-${fmt(fee)}원</strong></div>
      <div class="row-kv"><span>${termLink("tax", "세금")} (0.20%)</span><strong>-${fmt(tax)}원</strong></div>
      <div class="row-kv" style="margin:0;padding-top:8px;border-top:1px solid var(--border)"><span>최종 금액</span><strong class="down">${fmt(netRecv)}원</strong></div>`;
    const btn = document.getElementById("btn-confirm-go");
    btn.className = "btn btn-down";
    btn.textContent = `${qty}주 매도 확정`;
  }

  if (warnBox) {
    warnBox.style.display = "block";
    warnBox.textContent = "연습용 돈으로 연습하는 중이니 안심하고 확인해 주세요.";
    if(session.orderSide==="buy") warnBox.textContent += " 구매 후 남는 돈은 "+fmt(session.cash-session.draftOrder.net)+"원이에요.";
  }
  openModal("modal-confirm-order");
}

function executeOrder() {
  if (!session.active || reviewDay()) return ;
  const o = session.draftOrder;
  if (!o) return;
  closeModal("modal-confirm-order");
  closeModal("modal-order-sheet");
  session.draftOrder = null;

  const st = session.stocks.find((x) => x.id === o.stockId);

  if (o.side === "buy") {
    session.cash -= o.net;
    const cur = session.holdings[st.id] || { qty: 0, avgPrice: 0, avgCostWithFee: 0 };
    const nextQty = cur.qty + o.qty;
    const prevCostWithFee = (cur.avgCostWithFee || cur.avgPrice) * cur.qty;
    const buyCostWithFee = o.price * o.qty + o.fee;
    const prev5dRetPct = getPrev5DayReturnPct(st, session.day);
    session.holdings[st.id] = {
      qty: nextQty,
      avgPrice: (cur.qty * cur.avgPrice + o.qty * o.price) / nextQty,
      avgCostWithFee: (prevCostWithFee + buyCostWithFee) / nextQty,
    };
    session.feeTaxTotal += o.fee;
    if (o.afterWeight > session.maxWeightSeenPct) session.maxWeightSeenPct = o.afterWeight;
    session.tradeLog.push({
      day: session.day, stockId: st.id, stockName: st.name, side: "buy",
      qty: o.qty, price: o.price, fee: o.fee, tax: 0, pnl: 0, prev5dRetPct,
    });
    playSfx("win");
  } else {
    const cur = session.holdings[st.id];
    if (!cur || cur.qty < o.qty) return;
    const buyUnitWithFee = cur.avgCostWithFee || (cur.avgPrice * 1.00015);
    const buyBasis = Math.max(1, buyUnitWithFee * o.qty);
    const sellNet = o.price * o.qty - o.fee - o.tax;
    const netReturnPct = Number((((sellNet / buyBasis) - 1) * 100).toFixed(2));
    const pnl = Math.round((o.price - cur.avgPrice) * o.qty - o.fee - o.tax);
    session.cash += o.net;
    cur.qty -= o.qty;
    session.feeTaxTotal += o.fee + o.tax;
    if (getRetPct(st) <= -3.0) session.panicSellCount += 1;
    session.tradeLog.push({
      day: session.day, stockId: st.id, stockName: st.name, side: "sell",
      qty: o.qty, price: o.price, fee: o.fee, tax: o.tax, pnl,
      avgBuyCostPerShare: buyUnitWithFee, netReturnPct,
    });
    playSfx("win");
  }
  recordDailySnapshot();
  saveActivePlay();
  renderPlayScreen();
  const notice = document.getElementById("market-status");
  if(notice) notice.textContent=st.name+" "+o.qty+"주 "+(o.side==="buy"?"구매":"판매")+" 완료";
  document.querySelector?.("#detail-trade-bar button")?.focus?.({preventScroll:true});
}

/* ==================== 턴 전환: 1일 진행 + 며칠 건너뛰기(사건 날 자동 멈춤 · 일별 스냅샷 100% 보존) ==================== */
function stepOnePlayDayInternal() {
  if (!session.active || reviewDay()) return [];
  const prevTotal = getPortfolioTotal(session.day);
  recordDailySnapshot();

  session.day += 1;
  session.chartOffset = 0;
  session.playSubView = "main";
  session.stocksExpanded = false;
  session.draftOrder = null;
  session.orderAlerts = [];

  // 큰 사건(유상증자·거래정지·호재 등) 체크
  const newPapers = [];
  if (reviewDay()) {recordDailySnapshot(); return newPapers;}
  session.stocks.forEach((s) => {
    (s.events || []).filter((e) => e.day === session.day).forEach((e) => {
      const pid = `${s.id}_${e.day}`;
      if (!session.unlockedPapers.some((p) => p.id === pid)) {
        const pObj = {
          id: pid,
          day: session.day,
          stockId: s.id,
          stockName: s.name,
          sector: s.sector,
          category: e.category,
          headline: e.headline,
          edition: (e.newspaper && e.newspaper.edition) || `호외 · ${e.category}`,
          subhead: (e.newspaper && e.newspaper.subhead) || e.summary,
          body: (e.newspaper && e.newspaper.body) || [e.summary],
          checkpoint: (e.newspaper && e.newspaper.checkpoint) || e.summary,
        };
        session.unlockedPapers.push(pObj);
        session.unreadPaperIds.add(pid);
        newPapers.push(pObj);
      }
    });
  });

  recordDailySnapshot();
  return newPapers;
}

let _dayFlipDoneCb = null;

function dismissDayFlipNow() {
  const ov = document.getElementById("day-flip-overlay");
  if (ov) ov.classList.remove("open");
  if(window.history) modalClosed("day-flip-overlay");
  syncModalBodyLock();
  const cb = _dayFlipDoneCb;
  _dayFlipDoneCb = null;
  if (typeof cb === "function") cb();
}

function playDayFlipTransition({ fromDay, toDay, deltaWon, totalProfitWon, totalRetPct, hasHoldings, onDone }) {
  const ov = document.getElementById("day-flip-overlay");
  if (!ov || !ov.classList) {
    if (typeof onDone === "function") onDone();
    return;
  }
  _dayFlipDoneCb = onDone || null;

  const oldEl = document.getElementById("day-flip-old");
  const newEl = document.getElementById("day-flip-new");
  const deltaEl = document.getElementById("day-flip-delta");
  const totalEl = document.getElementById("day-flip-total");

  if (oldEl) oldEl.textContent = `${fromDay}일차`;
  if (newEl) newEl.textContent=reviewDay()?"최종 확인일":toDay+"일차";

  if (deltaEl) {
    deltaEl.classList.remove("up", "down", "flat");
    if (!hasHoldings && deltaWon === 0) {
      deltaEl.classList.add("flat");
      deltaEl.textContent = reviewDay() ? "다음 거래일 오전 9시 가격을 확인해요" : `관망하며 ${toDay}일차 아침이 밝았어요`;
    } else if (deltaWon > 0) {
      deltaEl.classList.add("up");
      deltaEl.textContent = `${fromDay}일차에 비해 +${fmt(deltaWon)}원 늘었어요!`;
    } else if (deltaWon < 0) {
      deltaEl.classList.add("down");
      deltaEl.textContent = `${fromDay}일차에 비해 ${fmt(deltaWon)}원 내렸어요`;
    } else {
      deltaEl.classList.add("flat");
      deltaEl.textContent = `${fromDay}일차와 자산 변동이 없어요`;
    }
  }
  if (totalEl) {
    const sign = totalProfitWon > 0 ? "+" : "";
    const retSign = totalRetPct > 0 ? "+" : "";
    const totCls = totalProfitWon > 0 ? "up" : totalProfitWon < 0 ? "down" : "flat";
    totalEl.innerHTML = `지금까지 총 <span class="${totCls}">${sign}${fmt(totalProfitWon)}원 (${retSign}${totalRetPct.toFixed(1)}%)</span>`;
  }

  ov.classList.remove("open");
  void ov.offsetWidth;
  ov.classList.add("open");
  if(window.history) modalOpened("day-flip-overlay");
  syncModalBodyLock();
}

function advancePlayDay() {
  if(document.getElementById("day-flip-overlay")?.classList.contains("open")) return;
  if (!session.active) return;
  if (reviewDay()) {
    if (session.kind==="stage1") finishStage1Scenario(); else finishStage2Round();
    return;
  }
  stopTTS();
  const isFinal = session.day >= session.maxDays;
  if (!isFinal && session.skipNextDayConfirm) {
    executeAdvancePlayDay();
    return;
  }
  const nextDay = session.day + 1;
  const eb = document.getElementById("ndc-eyebrow");
  const tt = document.getElementById("ndc-title");
  const ds = document.getElementById("ndc-desc");
  const ok = document.getElementById("ndc-ok-btn");
  const skipWrap = document.getElementById("ndc-skip-wrap");
  const skipChk = document.getElementById("ndc-skip-chk");

  if (skipChk) skipChk.checked = false;
  if (isFinal) {
    if (eb) eb.textContent = "연습 마무리 확인";
    if (tt) tt.textContent = `${session.day}일차 마지막 날을 마칠까요?`;
    if(ds) ds.textContent="다음 거래일 오전 9시 가격으로 최종 자산을 계산해요. 넘어가면 사고팔 수 없어요.";
    if(ok) ok.textContent="네, 다음 아침 보기";
    if (skipWrap) skipWrap.style.display = "none";
  } else {
    if (eb) eb.textContent = "다음 날로 넘어가기";
    if (tt) tt.textContent = `${nextDay}일차로 넘어갈까요?`;
    if (ds) ds.innerHTML = `다음 날로 넘어가면 ${session.day}일차로 되돌릴 수 없어요.`;
    if (ok) ok.textContent = `네, ${nextDay}일차로 →`;
    if (skipWrap) skipWrap.style.display = "flex";
  }
  openModal("modal-next-day-confirm");
}

function confirmAdvancePlayDay() {
  if(!document.getElementById("modal-next-day-confirm")?.classList.contains("open")) return;
  const skipChk = document.getElementById("ndc-skip-chk");
  if (skipChk && skipChk.checked) session.skipNextDayConfirm = true;
  closeModal("modal-next-day-confirm");
  executeAdvancePlayDay();
}

function executeAdvancePlayDay() {
  stopTTS();
  if (!session.active || reviewDay()) return;

  const fromDay = session.day;
  const prevTotal = getPortfolioTotal(fromDay);
  const newPapers = stepOnePlayDayInternal();
  const curTotal = getPortfolioTotal(session.day);
  const deltaWon = Math.round(curTotal - prevTotal);
  const totalProfitWon = Math.round(curTotal - session.initialCash);
  const totalRetPct = ((curTotal - session.initialCash) / session.initialCash) * 100;
  const hasHoldings = Object.values(session.holdings || {}).some((h) => h.qty > 0);

  session.lastDayDelta = { fromDay, deltaWon };
  saveActivePlay();
  playSfx(deltaWon > 0 ? "win" : "tick");
  renderPlayScreen();
  focusPage(document.getElementById("play-host"));
  window.scrollTo({ top: 0, behavior: "instant" });

  const afterDayTransition = () => {
    if (newPapers.length) {
      openNewspaperById(newPapers[0].id);
      if (appData.autoVoice) {
        playAnnouncerAudio("paper", "btn-tts-paper", true);
      }
    } else {
      maybeAutoReadBriefing();
    }
  };

  if (session.skipNextDayConfirm) {
    afterDayTransition();
    return;
  }

  playDayFlipTransition({
    fromDay,
    toDay: session.day,
    deltaWon,
    totalProfitWon,
    totalRetPct,
    hasHoldings,
    onDone: afterDayTransition,
  });
}

function openSkipDaysModal() {
  if (!session.active || reviewDay()) return ;
  if (!session.active || (session.kind !== "stage1" && session.kind !== "stage2")) return;
  const remain = Math.max(0, session.maxDays - session.day);
  if (remain < 1) return;
  const remTxt = document.getElementById("skip-days-remain-txt");
  if (remTxt) remTxt.innerHTML = `현재 <strong>${session.day}일차</strong> · 남은 기간은 <strong>${remain}거래일</strong>이에요. (1~${remain}일 입력 가능)`;
  const qRow = document.getElementById("skip-quick-row");
  if (qRow) {
    const presets = session.kind === "stage1"
      ? [
          { n: 2, lbl: "2일" },
          { n: 3, lbl: "3일" },
          { n: 5, lbl: "5일 (1주)" },
        ]
      : [
          { n: 5, lbl: "5일 (1주)" },
          { n: 10, lbl: "10일 (2주)" },
          { n: 20, lbl: "20일 (1달)" },
        ];
    qRow.innerHTML = presets.map((p) => {
      const val = Math.min(p.n, remain);
      return `<button type="button" class="pct-chip" onclick="pickQuickSkipDays(${val})">${p.lbl}</button>`;
    }).join("");
  }
  const inp = document.getElementById("skip-days-input");
  if (inp) {
    inp.min = "1";
    inp.max = String(remain);
    inp.value = String(Math.min(session.kind === "stage1" ? 3 : 5, remain));
  }
  syncSkipDaysCTA();
  openModal("modal-skip-days");
}

function pickQuickSkipDays(n) {
  const remain = Math.max(1, session.maxDays - session.day);
  const inp = document.getElementById("skip-days-input");
  if (inp) inp.value = String(Math.max(1, Math.min(remain, n)));
  playSfx("tick");
  syncSkipDaysCTA();
}

function stepSkipDays(delta) {
  const remain = Math.max(1, session.maxDays - session.day);
  const inp = document.getElementById("skip-days-input");
  if (!inp) return;
  const cur = parseInt(inp.value, 10) || 1;
  inp.value = String(Math.max(1, Math.min(remain, cur + delta)));
  playSfx("tick");
  syncSkipDaysCTA();
}

function syncSkipDaysCTA() {
  const remain = Math.max(1, session.maxDays - session.day);
  const inp = document.getElementById("skip-days-input");
  const btn = document.getElementById("btn-skip-days-go");
  if (!inp || !btn) return;
  const raw = parseInt(inp.value, 10);
  const n = Number.isFinite(raw) ? Math.max(1, Math.min(remain, raw)) : 1;
  if (Number.isFinite(raw) && raw > remain) inp.value = String(remain);
  btn.textContent = `${n}거래일 건너뛰기 →`;
}

function confirmSkipPlayDays() {
  if (!session.active || (session.kind !== "stage1" && session.kind !== "stage2")) return;
  const remain = Math.max(0, session.maxDays - session.day);
  if (remain < 1) { closeModal("modal-skip-days"); return; }
  const inp = document.getElementById("skip-days-input");
  const raw = inp ? parseInt(inp.value, 10) : 5;
  const targetSteps = Math.max(1, Math.min(remain, Number.isFinite(raw) ? raw : 1));
  closeModal("modal-skip-days");
  stopTTS();

  const fromDay = session.day;
  const prevTotal = getPortfolioTotal(fromDay);
  let triggeredPapers = [];
  let moved = 0;
  for (let i = 0; i < targetSteps; i++) {
    if (session.day >= session.maxDays) break;
    const papers = stepOnePlayDayInternal();
    moved += 1;
    if (papers.length) {
      triggeredPapers = papers;
      break;
    }
  }
  const curTotal = getPortfolioTotal(session.day);
  const deltaWon = Math.round(curTotal - prevTotal);
  const totalProfitWon = Math.round(curTotal - session.initialCash);
  const totalRetPct = ((curTotal - session.initialCash) / session.initialCash) * 100;
  const hasHoldings = Object.values(session.holdings || {}).some((h) => h.qty > 0);
  session.stocksExpanded = false;
  session.lastDayDelta = { fromDay, deltaWon };

  if (triggeredPapers.length && moved < targetSteps) {
    session.orderAlerts.unshift(
      `<strong>[자동 멈춤]</strong> 중요한 소식(호외 신문)이 나와 <strong>${session.day}일차</strong>에서 멈췄어요!`
    );
  } else if (moved > 1) {
    session.orderAlerts.unshift(
      `<strong>[${moved}거래일 건너뛰기 완료]</strong> ${session.day}일차로 이동했어요.`
    );
  }
  saveActivePlay();
  playSfx(deltaWon > 0 ? "win" : "tick");
  renderPlayScreen();
  focusPage(document.getElementById("play-host"));
  window.scrollTo({ top: 0, behavior: "instant" });

  playDayFlipTransition({
    fromDay,
    toDay: session.day,
    deltaWon,
    totalProfitWon,
    totalRetPct,
    hasHoldings,
    onDone: () => {
      if (triggeredPapers.length) {
        openNewspaperById(triggeredPapers[0].id);
        if (appData.autoVoice) playAnnouncerAudio("paper", "btn-tts-paper", true);
      } else {
        maybeAutoReadBriefing();
      }
    },
  });
}

function openNewspaperArchive() {
  if (!session.unlockedPapers.length) return;
  openNewspaperById(session.activePaperId || session.unlockedPapers[session.unlockedPapers.length - 1].id);
}

function openNewspaperById(pid) {
  const paper = session.unlockedPapers.find((p) => p.id === pid) || session.unlockedPapers[session.unlockedPapers.length - 1];
  if (!paper) return;
  session.activePaperId = paper.id;
  session.unreadPaperIds.delete(paper.id);
  renderPlayScreen();

  _ttsTexts.paper = `주식마당 경제신문 ${paper.day}일차 호외입니다. ${paper.headline}. ${paper.body.join(" ")} 핵심 포인트: ${paper.checkpoint}`;
  _ttsAudioKeys.paper = `paper_${paper.stockId}_${paper.day}`;

  document.getElementById("paper-archive-tabs").innerHTML = session.unlockedPapers.map((p) => `
    <button class="paper-tab ${p.id === paper.id ? "active" : ""}" onclick="openNewspaperById('${p.id}')">
      ${p.day}일차 · ${p.stockName} (${p.category})
    </button>`).join("");

  document.getElementById("paper-sheet-body").innerHTML = `
    <div class="paper-masthead">
      <div class="paper-brand">주식마당 경제신문</div>
      <div class="paper-meta">${paper.day}일차 호외 · ${paper.sector}</div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
      <span class="paper-edition" style="margin:0">${paper.edition}</span>
      <button id="btn-tts-paper" class="tts-btn" data-idle-label="기사 음성으로 듣기" onclick="speakStoredTTS('paper', 'btn-tts-paper')">기사 음성으로 듣기</button>
    </div>
    <h2 class="paper-headline">${paper.headline}</h2>
    <div class="paper-subhead">${paper.subhead}</div>
    <div class="paper-body">${paper.body.map((para) => `<p>${linkifyTermsInText(para)}</p>`).join("")}</div>
    <div class="paper-checkpoint">
      <strong>핵심 정리</strong>
      ${linkifyTermsInText(paper.checkpoint)}
    </div>
    <div style="display:flex;gap:8px;margin-top:16px">
      <button class="btn btn-outline btn-sm" style="flex:1" onclick="closeModal('modal-newspaper');stopTTS();openStockChartDetail('${paper.stockId}')">${paper.stockName} 차트 보기</button>
      <button class="btn btn-sage btn-sm" style="flex:1.2" onclick="closeModal('modal-newspaper');stopTTS()">신문 접기</button>
    </div>`;

  const sheetEl = document.getElementById("paper-sheet-body");
  if (sheetEl) sheetEl.scrollTop = 0;
  openModal("modal-newspaper");
}

/* ==================== 6. 배워보기 종료 후 상승/하락 시기 공개 + 핵심 교훈 ==================== */
function finishStage1Scenario() {
  const num = session.scenarioNum;
  const sc = STAGE1_SCENARIOS[num - 1];
  if (!appData.completedScenarios.includes(num)) {
    appData.completedScenarios.push(num);
    appData.completedScenarios.sort((a, b) => a - b);
    saveStore();
    updateHeaderAndHome();
  }
  playSfx("win");
  launchConfetti(num === STAGE1_SCENARIOS.length ? 90 : 45);

  const allDone = isAllPracticeDone();
  const nextSc = num < STAGE1_SCENARIOS.length ? STAGE1_SCENARIOS[num] : null;
  const diff = getPortfolioTotal() - session.initialCash;
  session.active = false;
  clearSavedSlot("stage1", num);

  _ttsTexts.scmsg = `${sc.fixedMessageTitle} ${sc.fixedMessageBody} ${sc.fixedTakeaway}`;
  _ttsAudioKeys.scmsg = `sc${sc.num}_msg`;

  document.getElementById("stage1-msg-host").innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span class="eyebrow" style="margin:0">배워보기 ${sc.num} 체험 완료</span>
        <button id="btn-tts-scmsg" class="tts-btn" data-idle-label="음성으로 듣기" onclick="speakStoredTTS('scmsg', 'btn-tts-scmsg')">음성으로 듣기</button>
      </div>
      <h2 class="sec-title">${sc.fixedMessageTitle}</h2>
      <div style="font-size:13.5px;font-weight:700;color:var(--sage);margin-bottom:10px">실제 구간: ${sc.periodLabel}</div>
      <p class="sec-sub" style="color:var(--text);margin-bottom:14px">${sc.fixedMessageBody}</p>
      <div class="goal-strip" style="margin-bottom:12px">${sc.fixedTakeaway}</div>
      <div class="safe-confirm-box" style="margin-bottom:14px;font-size:14px">
        아무리 잘 아는 기업이라도 시장 흐름에 따라 크게 흔들릴 수 있어요. <strong>[실전]</strong>에서는 회사 이름까지 가린 블라인드로 내 투자 습관을 점검해 보실 수 있어요!
      </div>

      <div class="asset-grid num" style="margin-bottom:16px">
        <div class="asset-cell"><label>다음 거래일 오전 9시 기준</label><strong class="${diff >= 0 ? "up" : "down"}">${diff >= 0 ? "+" : ""}${fmt(diff)}원</strong></div>
        <div class="asset-cell"><label>공개된 시장 유형</label><strong style="font-size:15px;color:var(--sage)">${sc.title}</strong></div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px">
        ${allDone
          ? `<button class="btn btn-sage btn-full tut-hotspot" onclick="goNav('real')">[실전] 블라인드 투자 도전하기 →</button>`
          : nextSc
          ? `<button class="btn btn-sage btn-full tut-hotspot" onclick="startStage1Scenario(${nextSc.num})">다음 연습: 배워보기 ${nextSc.num} →</button>`
          : ""}
        ${!allDone ? `<button class="btn btn-outline btn-full" onclick="goNav('real')">실전 바로 체험해 보기</button>` : ""}
        <button class="btn btn-soft btn-full btn-sm" onclick="goNav('practice')">배워보기 목록으로</button>
      </div>
    </div>`;

  showScreen("stage1-msg", "practice");
}

/* ==================== 7. 실전 진입 (저장된 실전 이어하기 · 1회차부터 직접 설정) ==================== */
let realGuideStep = 0;
function advanceRealGuide() {
  realGuideStep = 0;
  appData.realGuideSeen = true;
  saveStore();
  renderRealPrepScreen();
  syncModalBodyLock();
  document.querySelector("#screen-real .setup-direct-input")?.focus?.();

}

function renderRealPrepScreen() {
  const host = document.getElementById("real-host");

  if (!isStage2Unlocked()) {
    openLoginModal("[실전] 메뉴는 카카오톡 로그인 후 이용하실 수 있어요.");
    return;
  }

  // 저장된 진행 중인 실전 판이 있으면 [바로 이어하기 / 새 실전 시작] 카드 먼저 표시!
  if (appData.savedStage2 && !_realForceSetup) {
    const sp = appData.savedStage2;
    host.innerHTML = `
      ${renderTutRecommendBannerHtml()}
      <div class="card">
        <span class="eyebrow warm">진행 중인 실전 자동 저장됨</span>
        <h2 class="sec-title">하던 실전을 바로 이어서<br/>진행하실 수 있어요</h2>
        <p class="sec-sub num" style="margin-bottom:16px">
          현재 <strong>${sp.day>sp.maxDays?"최종 확인일":sp.day+"일차 / "+sp.maxDays+"일"}</strong>까지 진행하셨고, 주문 가능 금액(예수금)은 <strong>${fmt(sp.cash)}원</strong>입니다.
        </p>
        <div style="display:flex;flex-direction:column;gap:10px">
          <button class="btn btn-full btn-stage1-cta" onclick="resumeSavedPlay('stage2')">
            저장된 실전 바로 이어하기 (${sp.day>sp.maxDays?"최종 확인일":sp.day+"일차"}) →
          </button>
          <button class="btn btn-outline btn-full" onclick="requestNewRealSetup()">
            새 실전 시작하기 (기존 판 지우기)
          </button>
        </div>
      </div>`;
    return;
  }

  const nextRoundNum = appData.realHistory.length + 1;
  const setup = getRealSetup();
  if (!appData.realGuideSeen && realGuideStep === 0) {
    realGuideStep = 1;
  }
  const rStep = realGuideStep;
  const chip = (on, label, onclick) => `<button aria-pressed="${on}" type="button" class="setup-chip ${on ? "on" : ""}" onclick="${onclick}">${label}</button>`;
  host.innerHTML = `
    ${rStep > 0 ? `<div class="sc1-spot-mask" aria-hidden="true"></div>` : ""}
    ${renderTutRecommendBannerHtml()}
    <div class="card">
      <span class="eyebrow">실전 설정 · ${nextRoundNum}회차</span>
      <h2 class="sec-title">실전 시작 전,<br/>판을 먼저 설정해 보세요</h2>
      <p id="real-setup-summary" class="sec-sub num" style="margin-bottom:10px">
        과거 시장을 바탕으로 만든 모의 시세(연도·기업명 비공개)에서 연습용 돈 <strong>${fmt(setup.cash)}원</strong>으로 <strong>${setup.days}거래일</strong>간 <strong>${setup.stockCount}개 종목</strong>을 매매합니다.
      </p>

      <div class="setup-fixed-cash num">
        <span>시작 자금</span>
        <strong>연습용 돈 1,000만 원 고정 (실제 지출 0원)</strong>
      </div>

      <div class="setup-label">기간 (거래일)</div>
      <div class="setup-chips setup-chips-2x2">
        ${chip(setup.days === 20, "20거래일<small>약 1개월 · 권장</small>", "setRealSetup('days', 20)")}
        ${chip(setup.days === 40, "40거래일<small>약 2개월</small>", "setRealSetup('days', 40)")}
        ${chip(setup.days === 120, "120거래일<small>약 6개월</small>", "setRealSetup('days', 120)")}
        ${chip(setup.days === 250, "250거래일<small>약 1년</small>", "setRealSetup('days', 250)")}
      </div>
      <div id="real-days-direct-box" class="${rStep === 1 ? "real-spot-raised" : ""}">
        <div class="setup-direct-row num">
          <label for="setup-days-input">직접 입력 (20~250)</label>
          <div class="setup-direct-input-wrap">
            <input id="setup-days-input" class="setup-direct-input" type="number" inputmode="numeric" min="20" max="250" value="${setup.days}"
              oninput="onRealSetupDirectInput('days', this.value, false)"
              onchange="onRealSetupDirectInput('days', this.value, true)" />
            <span>거래일</span>
          </div>
        </div>
        <div id="setup-days-hint" class="setup-direct-hint">약 ${(setup.days / 20).toFixed(1)}개월 분량이에요 · 플레이 중 [며칠 건너뛰기]도 가능해요</div>
      </div>

  <p>18개 업종에서 50개 회사를 뽑아요. 반도체 A, 반도체 B처럼 이름을 가려서 회사의 유명세보다 내용을 보고 연습할 수 있어요.</p>

      <button class="btn btn-sage btn-full" style="margin-top:18px;min-height:56px;font-size:18px" onclick="startStage2Round()">
        ${nextRoundNum}회차 블라인드 실전 시작하기 →
      </button>
    </div>
    ${rStep === 1 ? `
      <div class="sc1-spot-banner">
        <strong>거래일을 직접 입력할 수 있어요</strong>
        <p>위 버튼 말고도 원하시는 기간(20~250거래일)을 숫자로 직접 적으실 수 있어요.</p>
        <button type="button" class="btn btn-full btn-stage1-cta" style="min-height:50px !important;font-size:17px !important" onclick="advanceRealGuide()">확인, 실전 설정하기 →</button>
    </div>` : ""}`;
  if (rStep === 1) {
    setTimeout(() => lockSpotlightView("#real-days-direct-box", 210), 40);
  }
}

/* ==================== 8. 실전 종료 → 5각형 습관 리포트 + 근거 차트 + 비교 + TTS ==================== */
const HABIT_AXIS_META = [
  {
    key: "stability",
    label: "안정성",
    desc: "크게 빠졌을 때 얼마나 덜 잃었는지",
    deepCourseTitle: "재무제표 읽기 2장 · 빚은 얼마나 있나",
    deepChapter: [2, 2],
    deepReason: "튼튼한 회사를 먼저 고르면 하락장에서도 마음 편히 버틸 수 있어요.",
  },
  {
    key: "diversification",
    label: "분산",
    desc: "한 종목에 몰아 사지 않았는지",
    deepCourseTitle: "위험 관리 2장 · 나눠 담기",
    deepChapter: [6, 2],
    deepReason: "서로 다른 업종으로 나눠 담으면 출렁임이 훨씬 줄어들어요.",
  },
  {
    key: "response",
    label: "대응력",
    desc: "손해를 수익보다 크게 키우지 않았는지",
    deepCourseTitle: "위험 관리 4장 · 주가가 크게 움직였을 때",
    deepChapter: [6, 4],
    deepReason: "왜 내렸는지 먼저 확인하는 습관이 있으면 흔들릴 때 침착하게 대응할 수 있어요.",
  },
  {
    key: "prudence",
    label: "신중함",
    desc: "너무 자주 사고팔지 않았는지",
    deepCourseTitle: "첫 거래 준비 4장 · 수수료와 미수 막기",
    deepChapter: [8, 4],
    deepReason: "자주 사고팔면 수수료와 세금이 쌓여요. 얼마나 나가는지 확인해 보세요.",
  },
  {
    key: "calmness",
    label: "냉정함",
    desc: "급등한 종목을 뒤늦게 따라 사지 않았는지",
    deepCourseTitle: "첫 거래 준비 5장 · 사기와 소문 구별",
    deepChapter: [8, 5],
    deepReason: "이미 크게 오른 종목을 따라 사기 전에 소문과 사실을 구별하는 연습을 해보세요.",
  },
];

function linearInterpolateScore(val, best, mid, worst) {
  if (!Number.isFinite(val)) return 50;
  // 낮을수록 좋은 지표 (best < mid < worst)
  if (val <= best) return 100;
  if (val >= worst) return 0;
  if (val <= mid) {
    return Math.round(100 - ((val - best) / Math.max(1e-9, mid - best)) * 50);
  }
  return Math.round(50 - ((val - mid) / Math.max(1e-9, worst - mid)) * 50);
}

function calcSeriesMDD(values) {
  if (!values || values.length < 2) return { mddPct: 0, startIdx: 0, endIdx: 0 };
  let peak = values[0];
  let peakIdx = 0;
  let maxDd = 0;
  let bestStart = 0;
  let bestEnd = 0;
  for (let i = 1; i < values.length; i++) {
    const v = values[i];
    if (v > peak) {
      peak = v;
      peakIdx = i;
    } else if (peak > 0) {
      const dd = ((peak - v) / peak) * 100;
      if (dd > maxDd) {
        maxDd = dd;
        bestStart = peakIdx;
        bestEnd = i;
      }
    }
  }
  return { mddPct: Number(maxDd.toFixed(2)), startIdx: bestStart, endIdx: bestEnd };
}

function computeHabitReport(rd, playedDays, finalAsset, initialCash, kospi) {
  // 1) 일별 스냅샷 정리 (구버전 이어하기 등으로 비어 있는 날이 있으면 안전하게 보정)
  const snapMap = {};
  (session.dailySnapshots || []).forEach((s) => { snapMap[s.day] = s; });
  const kospiStart = (rd && rd.kospiStart) || 2500;
  const kospiRets = (session.kospiReturns && session.kospiReturns.length) ? session.kospiReturns : ((rd && rd.kospiReturns) || []);
  let kVal = kospiStart;
  const snaps = [];
  for (let d = 1; d <= playedDays; d++) {
    if (d > 1) kVal *= 1 + (kospiRets[d - 2] || 0);
    const kPct = ((kVal - kospiStart) / kospiStart) * 100;
    if (snapMap[d]) {
      snaps.push(snapMap[d]);
    } else {
      const prev = snaps[snaps.length - 1];
      snaps.push({
        day: d,
        totalAsset: prev ? prev.totalAsset : initialCash,
        cash: prev ? prev.cash : initialCash,
        stockVal: prev ? prev.stockVal : 0,
        kospiVal: kVal,
        kospiPct: kPct,
        holdingsVal: prev ? prev.holdingsVal : [],
        tradeCount: (session.tradeLog || []).filter((t) => t.day === d).length,
      });
    }
  }
  if (!snaps.length) {
    snaps.push({
      day: 1, totalAsset: finalAsset, cash: session.cash,
      stockVal: Math.max(0, finalAsset - session.cash),
      kospiVal: kospi.val, kospiPct: kospi.pct, holdingsVal: [], tradeCount: 0,
    });
  }

  // 공통 지표: 평균 주식 비중 (주식 없는 날 0% 포함, 안정성·분산 예외 판정에 동일 값 사용)
  const avgStockWeightPct = Number((
    snaps.reduce((acc, s) => acc + (s.totalAsset > 0 ? (s.stockVal / s.totalAsset) * 100 : 0), 0) / snaps.length
  ).toFixed(1));
  const avgCashPct = Number((100 - avgStockWeightPct).toFixed(1));

  // ---------- 1. 안정성 (계좌 MDD ÷ 시장 MDD, 시장은 화면 상단 코스피 지수와 통일) ----------
  const prices = reviewDay() && snapMap[session.day] ? [...snaps,snapMap[session.day]] : snaps;
  const accValues = prices.map((s) => s.totalAsset);
  const mktValues = prices.map((s) => s.kospiVal || kospiStart);
  const accCurve = prices.map((s) => ({
    day: s.day,
    pct: Number((((s.totalAsset - initialCash) / Math.max(1, initialCash)) * 100).toFixed(2)),
  }));
  const mktCurve = prices.map((s) => ({
    day: s.day,
    pct: Number((s.kospiPct || 0).toFixed(2)),
  }));
  const accMdd = calcSeriesMDD(accValues);
  const mktMdd = calcSeriesMDD(mktValues);
  const highCashTag = avgStockWeightPct < 20;
  let stabilityAxis;
  if (mktMdd.mddPct < 1.0) {
    stabilityAxis = {
      key: "stability", label: "안정성", score: null, na: true,
      naReason: "이번 기간은 시장 변동이 작아 점수를 비워뒀어요",
      tag: highCashTag ? "현금 보유 비중 높음" : "",
      summary: `시장 최대 하락폭이 -${mktMdd.mddPct.toFixed(1)}%로 작았어요.`,
      evidence: { accCurve, mktCurve, accMddPct: accMdd.mddPct, mktMddPct: mktMdd.mddPct, mddStartIdx: accMdd.startIdx, mddEndIdx: accMdd.endIdx, ratio: null, highCashTag },
    };
  } else {
    const ratio = Number((accMdd.mddPct / Math.max(0.01, mktMdd.mddPct)).toFixed(2));
    const score = linearInterpolateScore(ratio, 0.5, 1.0, 2.0);
    stabilityAxis = {
      key: "stability", label: "안정성", score, na: false, naReason: "",
      tag: highCashTag ? "현금 보유 비중 높음" : "",
      summary: `시장이 최대 -${mktMdd.mddPct.toFixed(1)}% 내릴 때, 내 계좌는 최대 -${accMdd.mddPct.toFixed(1)}%까지 내려갔어요.`,
      evidence: { accCurve, mktCurve, accMddPct: accMdd.mddPct, mktMddPct: mktMdd.mddPct, mddStartIdx: accMdd.startIdx, mddEndIdx: accMdd.endIdx, ratio, highCashTag },
    };
  }

  // ---------- 2. 분산 (일별 최대 1개 종목 평가액 ÷ 총자산, 주식 없는 날 제외) ----------
  const stockDays = snaps.filter((s) => s.stockVal > 0 && s.holdingsVal && s.holdingsVal.length > 0);
  const stockTotals = {};
  const distinctHeldIds = new Set();
  snaps.forEach((s) => {
    (s.holdingsVal || []).forEach((h) => {
      if (h.val > 0) {
        distinctHeldIds.add(h.stockId);
        stockTotals[h.stockId] = { name: h.name, sum: ((stockTotals[h.stockId] && stockTotals[h.stockId].sum) || 0) + h.val };
      }
    });
  });
  const top3Ids = Object.entries(stockTotals)
    .sort((a, b) => b[1].sum - a[1].sum)
    .slice(0, 3)
    .map(([id, obj]) => ({ id, name: obj.name }));

  const stackedDays = snaps.map((s) => {
    const tot = Math.max(1, s.totalAsset);
    const byId = {};
    (s.holdingsVal || []).forEach((h) => { byId[h.stockId] = h.val; });
    const topPcts = top3Ids.map((t) => Number((((byId[t.id] || 0) / tot) * 100).toFixed(1)));
    const topSumVal = top3Ids.reduce((a, t) => a + (byId[t.id] || 0), 0);
    const otherVal = Math.max(0, s.stockVal - topSumVal);
    const otherPct = Number(((otherVal / tot) * 100).toFixed(1));
    const cashPct = Number(Math.max(0, 100 - topPcts.reduce((a, b) => a + b, 0) - otherPct).toFixed(1));
    return { day: s.day, topPcts, otherPct, cashPct };
  });

  const avgMaxSinglePct = stockDays.length
    ? Number((stockDays.reduce((acc, s) => {
      const maxH = Math.max(...s.holdingsVal.map((h) => h.val), 0);
      return acc + (maxH / Math.max(1, s.totalAsset)) * 100;
    }, 0) / stockDays.length).toFixed(1))
    : 0;
  const singleStockWithHighCash = distinctHeldIds.size === 1 && avgCashPct >= 50;

  let divAxis;
  if (avgStockWeightPct < 20 || !stockDays.length) {
    divAxis = {
      key: "diversification", label: "분산", score: null, na: true,
      naReason: "주식을 보유한 기간·비중이 적어 점수를 비워뒀어요",
      tag: "",
      summary: `평균 현금 비중이 ${avgCashPct.toFixed(0)}%로 대부분 현금으로 지키셨어요.`,
      evidence: { top3: top3Ids.map((t) => t.name), stackedDays, avgCashPct, avgMaxSinglePct, singleStockWithHighCash: false },
    };
  } else {
    const score = linearInterpolateScore(avgMaxSinglePct, 30, 55, 80);
    const extraCashNote = singleStockWithHighCash
      ? ` 1종목만 사셨지만 현금을 ${avgCashPct.toFixed(0)}% 남겨두셔서 전체 자산 기준으로는 안전했어요.`
      : "";
    divAxis = {
      key: "diversification", label: "분산", score, na: false, naReason: "",
      tag: "",
      summary: `주식을 들고 계신 날 기준, 가장 큰 1종목 비중이 평균 ${avgMaxSinglePct.toFixed(1)}%였어요.${extraCashNote}`,
      evidence: { top3: top3Ids.map((t) => t.name), stackedDays, avgCashPct, avgMaxSinglePct, singleStockWithHighCash },
    };
  }

  // ---------- 3. 대응력 (손실 평균 크기 ÷ 수익 평균, 수수료·세금 반영 + 마감 보유 종목 평가 포함) ----------
  const tradeReturns = [];
  (session.tradeLog || []).filter((t) => t.side === "sell").forEach((t) => {
    const st = session.stocks.find((x) => x.id === t.stockId);
    let retPct = typeof t.netReturnPct === "number" ? t.netReturnPct : 0;
    if (typeof t.netReturnPct !== "number" && t.qty > 0 && t.price > 0) {
      const approxBuy = Math.max(1, t.price * t.qty - t.pnl - t.fee - t.tax);
      retPct = Number((((t.price * t.qty - t.fee - t.tax) / approxBuy - 1) * 100).toFixed(2));
    }
    tradeReturns.push({
      name: t.stockName || (st ? st.name : "종목"),
      retPct,
      open: false,
      day: t.day,
    });
  });
  Object.entries(session.holdings || {}).forEach(([sid, h]) => {
    if (h.qty > 0) {
      const st = session.stocks.find((x) => x.id === sid);
      if (st) {
        const closePrice = getTradePrice(st, session.day);
        const grossSell = closePrice * h.qty;
        const estNetSell = grossSell - calcFee(grossSell) - calcTax(grossSell);
        const buyBasis = Math.max(1, (h.avgCostWithFee || h.avgPrice * 1.00015) * h.qty);
        const retPct = Number((((estNetSell / buyBasis) - 1) * 100).toFixed(2));
        tradeReturns.push({
          name: st.name,
          retPct,
          open: true,
          day: playedDays,
        });
      }
    }
  });
  tradeReturns.sort((a, b) => b.retPct - a.retPct);
  const wins = tradeReturns.filter((t) => t.retPct > 0);
  const losses = tradeReturns.filter((t) => t.retPct < 0);
  const avgWinPct = wins.length ? Number((wins.reduce((a, b) => a + b.retPct, 0) / wins.length).toFixed(2)) : 0;
  const avgLossMagPct = losses.length ? Number((losses.reduce((a, b) => a + Math.abs(b.retPct), 0) / losses.length).toFixed(2)) : 0;

  let responseAxis;
  if (wins.length >= 1 && losses.length === 0) {
    responseAxis = {
      key: "response", label: "대응력", score: null, na: true,
      naReason: "손해 난 거래가 한 번도 없어 비교를 비워뒀어요",
      tag: "손실 거래 없음",
      summary: `수익 난 거래만 ${wins.length}건(평균 +${avgWinPct.toFixed(1)}%)이었고, 손해 난 거래는 없었어요.`,
      evidence: { tradeReturns, avgWinPct, avgLossMagPct: 0, winCount: wins.length, lossCount: 0, ratio: null },
    };
  } else if (wins.length === 0 || losses.length === 0) {
    const reason = losses.length >= 1 && wins.length === 0
      ? "수익 난 거래가 없어 비교를 비워뒀어요"
      : "판단할 거래 기록이 아직 부족해요";
    responseAxis = {
      key: "response", label: "대응력", score: null, na: true,
      naReason: reason,
      tag: "",
      summary: losses.length >= 1
        ? `손해 난 거래는 ${losses.length}건(평균 -${avgLossMagPct.toFixed(1)}%)이었고, 수익 난 거래는 아직 없었어요.`
        : "거래 기록이 충분하지 않아 다음 판에서 확인하실 수 있어요.",
      evidence: { tradeReturns, avgWinPct, avgLossMagPct, winCount: wins.length, lossCount: losses.length, ratio: null },
    };
  } else {
    // 작은 수익률 분모 폭발 방지 (바닥값 2.0%)
    const safeDenom = Math.max(avgWinPct, 2.0);
    const ratio = Number((avgLossMagPct / safeDenom).toFixed(2));
    const score = linearInterpolateScore(ratio, 0.5, 1.0, 2.0);
    responseAxis = {
      key: "response", label: "대응력", score, na: false, naReason: "",
      tag: "",
      summary: `손해 난 거래는 평균 -${avgLossMagPct.toFixed(1)}%, 수익 난 거래는 평균 +${avgWinPct.toFixed(1)}%였어요.`,
      evidence: { tradeReturns, avgWinPct, avgLossMagPct, winCount: wins.length, lossCount: losses.length, ratio },
    };
  }

  // ---------- 4. 신중함 (첫 진입 매수 1회분 보정 편도 월 회전율) ----------
  const totalTrades = (session.tradeLog || []).length;
  const dailyTrades = snaps.map((s) => ({ day: s.day, count: s.tradeCount || 0 }));
  const avgTotalAsset = Math.max(1, snaps.reduce((a, s) => a + s.totalAsset, 0) / snaps.length);
  const months = Math.max(playedDays / 20, 0.5);
  let buySum = 0;
  let sellSum = 0;
  (session.tradeLog || []).forEach((t) => {
    const amt = t.qty * t.price;
    if (t.side === "buy") buySum += amt;
    else sellSum += amt;
  });
  // 짧은 구간에서 첫 진입 매수만으로 점수가 깎이지 않도록 초기 원금 1회분 매수 공제
  const adjBuy = Math.max(0, buySum - Math.min(buySum, initialCash));
  const turnoverMonthly = Number((((adjBuy + sellSum) / 2) / avgTotalAsset / months).toFixed(2));

  let prudenceAxis;
  if (totalTrades === 0) {
    prudenceAxis = {
      key: "prudence", label: "신중함", score: null, na: true,
      naReason: "이번 판에는 거래 기록이 없어 점수를 비워뒀어요",
      tag: "",
      summary: "이번 판은 매매 없이 시장을 차분히 지켜보셨어요.",
      evidence: { dailyTrades, feeTaxTotal: session.feeTaxTotal, totalTrades: 0, turnoverMonthly: 0 },
    };
  } else {
    const score = linearInterpolateScore(turnoverMonthly, 0.5, 1.5, 2.5);
    prudenceAxis = {
      key: "prudence", label: "신중함", score, na: false, naReason: "",
      tag: "",
      summary: `${playedDays}일 동안 총 ${totalTrades}번 거래하셨고, 낸 수수료·세금은 ${fmt(session.feeTaxTotal)}원이에요.`,
      evidence: { dailyTrades, feeTaxTotal: session.feeTaxTotal, totalTrades, turnoverMonthly },
    };
  }

  // ---------- 5. 냉정함 (직전 5거래일 +15% 이상 급등 종목 매수 비율 · 미래 정보 차단) ----------
  const buyTrades = (session.tradeLog || []).filter((t) => t.side === "buy").map((t) => {
    const st = session.stocks.find((x) => x.id === t.stockId);
    const p5 = typeof t.prev5dRetPct === "number"
      ? t.prev5dRetPct
      : (st ? getPrev5DayReturnPct(st, t.day) : 0);
    return {
      day: t.day,
      stockId: t.stockId,
      stockName: t.stockName || (st ? st.name : "종목"),
      price: t.price,
      prev5dRetPct: p5,
      isChase: p5 >= 15.0,
    };
  });
  // 기간 중 +15% 급등 구간이 나온 종목 수 계산 (미래 정보 없이 일별 직전 5일 기준)
  let surgeStockCount = 0;
  (session.stocks || []).forEach((st) => {
    let surged = false;
    for (let d = 1; d <= playedDays; d++) {
      if (getPrev5DayReturnPct(st, d) >= 15.0) { surged = true; break; }
    }
    if (surged) surgeStockCount += 1;
  });
  const lowSurgeNotice = surgeStockCount < Math.min(10, Math.max(3, Math.ceil((session.stocks || []).length * 0.3)));

  // 근거 차트용 대표 종목 선택 (급등 추격 매수가 있었다면 그 종목, 아니면 가장 많이 산 종목)
  let featuredStock = null;
  const firstChase = buyTrades.find((b) => b.isChase);
  if (firstChase) {
    featuredStock = session.stocks.find((x) => x.id === firstChase.stockId) || null;
  } else if (buyTrades.length) {
    const freq = {};
    buyTrades.forEach((b) => { freq[b.stockId] = (freq[b.stockId] || 0) + 1; });
    const topId = Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
    featuredStock = session.stocks.find((x) => x.id === topId) || null;
  } else if (session.stocks && session.stocks.length) {
    featuredStock = session.stocks[0];
  }
  const featuredChart = featuredStock ? {
    stockName: featuredStock.name,
    days: Array.from({ length: playedDays }, (_, idx) => {
      const d = idx + 1;
      const c = getStockCandle(featuredStock, d - 1);
      return { day: d, close: c ? c.close : 0, vol: c ? (c.vol || 1) : 1 };
    }),
    buys: buyTrades
      .filter((b) => b.stockId === featuredStock.id)
      .map((b) => ({ day: b.day, price: b.price, prev5dRetPct: b.prev5dRetPct, isChase: b.isChase })),
  } : null;

  let calmnessAxis;
  if (buyTrades.length < 3) {
    calmnessAxis = {
      key: "calmness", label: "냉정함", score: null, na: true,
      naReason: "매수 횟수가 3회 미만이라 점수를 비워뒀어요",
      tag: lowSurgeNotice ? "급등 구간 적음" : "",
      summary: buyTrades.length === 0
        ? "이번 판에는 매수 기록이 없었어요."
        : `매수 ${buyTrades.length}회 중 직전 5일 +15% 이상 급등 종목 매수는 ${buyTrades.filter((b) => b.isChase).length}회였어요.`,
      evidence: { totalBuys: buyTrades.length, chaseCount: buyTrades.filter((b) => b.isChase).length, chasePct: 0, lowSurgeNotice, featuredChart },
    };
  } else {
    const chaseCount = buyTrades.filter((b) => b.isChase).length;
    const chasePct = Number(((chaseCount / buyTrades.length) * 100).toFixed(1));
    const score = linearInterpolateScore(chasePct, 0, 25, 50);
    calmnessAxis = {
      key: "calmness", label: "냉정함", score, na: false, naReason: "",
      tag: lowSurgeNotice ? "급등 구간 적음" : "",
      summary: chaseCount === 0
        ? `전체 매수 ${buyTrades.length}회 중 단기 급등(+15% 이상) 종목을 뒤늦게 따라 산 기록이 한 번도 없었어요.`
        : `전체 매수 ${buyTrades.length}회 중 직전 5일 +15% 이상 오른 종목을 매수한 경우가 ${chaseCount}회(${chasePct}%)였어요.`,
      evidence: { totalBuys: buyTrades.length, chaseCount, chasePct, lowSurgeNotice, featuredChart },
    };
  }

  const axes = [stabilityAxis, divAxis, responseAxis, prudenceAxis, calmnessAxis];

  // ---------- AI 설명 문장 (계산된 숫자만 차분한 존댓말로 풀어쓰기 · 성향 라벨/금지 표현 없음) ----------
  const scoredAxes = axes.filter((a) => !a.na && typeof a.score === "number");
  const sortedScored = [...scoredAxes].sort((a, b) => b.score - a.score);
  const strongest = sortedScored[0] || null;
  const weakest = sortedScored.length ? sortedScored[sortedScored.length - 1] : null;

  const bullets = [];
  if (strongest) {
    bullets.push(`가장 잘 지키신 습관은 <strong>${strongest.label}(${strongest.score}점)</strong>이에요. ${strongest.summary}`);
  }
  if (weakest && (!strongest || weakest.key !== strongest.key)) {
    bullets.push(`다음 판에서 조금 더 챙겨 보시면 좋은 부분은 <strong>${weakest.label}(${weakest.score}점)</strong>이에요. ${weakest.summary}`);
  } else if (!strongest) {
    bullets.push(`이번 판은 거래가 적거나 시장 변동이 작아 점수가 비워진 항목이 많았어요. 연습용 돈이니 다음 판에는 마음에 드는 종목 2~3개를 소액으로 나눠 담아 보세요.`);
  }
  // 대응력·수수료 핵심 숫자 1줄 보강
  if (responseAxis && !responseAxis.na && (!strongest || strongest.key !== "response") && (!weakest || weakest.key !== "response")) {
    bullets.push(responseAxis.summary);
  } else if (prudenceAxis && !prudenceAxis.na && (!strongest || strongest.key !== "prudence") && (!weakest || weakest.key !== "prudence")) {
    bullets.push(prudenceAxis.summary);
  }
  // 심화학습 활용 피드백 유지
  const finChk = session.finTabCheckedCount || 0;
  const indChk = session.indUsedCount || 0;
  if (finChk > 0 || indChk > 0) {
    const parts = [];
    if (finChk > 0) parts.push(`[재무제표] ${finChk}회 확인`);
    if (indChk > 0) parts.push(`[보조지표] ${indChk}회 참고`);
    bullets.push(`심화학습에서 익히신 <strong>${parts.join(" · ")}</strong>을 실전에서 직접 활용하셨어요. 실제 주식 앱에서도 이 습관을 그대로 이어가세요.`);
  } else if (totalTrades > 0) {
    bullets.push("이번 실전에서는 [재무제표] 탭을 열어보지 않고 거래하셨어요. 다음 판에서는 사기 전에 재무제표를 한 번만 살펴보시면 훨씬 든든해요.");
  }

  // 가장 낮은 항목 → 맞춤 심화학습 연결 (개인화)
  const recTargetKey = weakest ? weakest.key : "diversification";
  const recMeta = HABIT_AXIS_META.find((m) => m.key === recTargetKey) || HABIT_AXIS_META[0];
  const recommendedDeep = {
    axisKey: recMeta.key,
    axisLabel: recMeta.label,
    axisScore: weakest ? weakest.score : null,
    courseTitle: recMeta.deepCourseTitle,
    chapter: recMeta.deepChapter || null,
    reason: recMeta.deepReason,
  };

  let advice = recMeta.deepReason + " 다음 판에서 한 가지 원칙만 정해 천천히 비교해 보세요.";
  if (weakest && weakest.score >= 80) {
    advice = "다섯 가지 투자 습관을 모두 아주 차분하게 지키셨어요. 다음 판에서도 지금의 페이스를 그대로 유지해 보세요.";
  }

  return {
    avgStockWeightPct,
    avgCashPct,
    axes,
    bullets,
    advice,
    recommendedDeep,
  };
}

function getHabitStatusBadge(axis) {
  if (axis.na || axis.score == null) {
    return { text: "이번엔 생략", cls: "hb-na" };
  }
  if (axis.score >= 75) return { text: "잘 지켰어요", cls: "hb-good" };
  if (axis.score >= 45) return { text: "보통이에요", cls: "hb-mid" };
  return { text: "조금 아쉬워요", cls: "hb-low" };
}

function finishStage2Round() {
  recordDailySnapshot();
  const rd = STAGE2_ROUNDS[session.roundIdx];
  const finalAsset = getPortfolioTotal();
  const profitWon = finalAsset - session.initialCash;
  const returnPct = (profitWon / session.initialCash) * 100;
  const playedDays = session.maxDays;
  const kospi = getCurrentKospiInfo();
  const tradeCount = session.tradeLog.length;
  const feeTaxTotal = session.feeTaxTotal;
  const maxWeight = Math.round(session.maxWeightSeenPct);

  const habitReport = computeHabitReport(rd, playedDays, finalAsset, session.initialCash, kospi);

  session.active = false;
  clearSavedSlot("stage2");

  const bankPct15d = Number(((0.03 * playedDays) / 250 * 100).toFixed(2));
  const bankInterest = Math.round(session.initialCash * (bankPct15d / 100));

  const report = {
    roundNum: appData.realHistory.length + 1,
    roundId: rd.roundId,
    realPeriod: rd.realPeriod,
    reviewedAtOpen: reviewDay(),
    revealHeadline: rd.revealHeadline,
    holdRecoveryNote: rd.holdRecoveryNote,
    playedDays,
    finalAsset, profitWon, returnPct,
    kospiReturnPct: kospi.pct,
    bankPct15d,
    bankInterest,
    tradeCount, feeTaxTotal,
    maxWeightPct: maxWeight,
    panicSells: session.panicSellCount,
    habitReport,
    radarScores: habitReport.axes.map((a) => (a.na ? null : a.score)),
    bullets: habitReport.bullets,
    advice: habitReport.advice,
    stocksReveal: session.stocks.map((s) => ({
      blindName: s.name, realName: s.realName, realCode: s.realCode,
      retPct: ((getTradePrice(s, session.day) - getTradePrice(s, 1)) / getTradePrice(s, 1)) * 100,
    })),
  };

  appData.realHistory.push(report);
  saveStore();
  playSfx("win");
  launchConfetti(80);
  session.activeReportIdx = appData.realHistory.length - 1;
  session.openReportNums = new Set([report.roundNum]);
  session.openHabitEvidence[report.roundNum] = null;
  renderResultScreen();
  showScreen("result", "result");
}

function toggleReportAccordion(roundNum, fullIdx) {
  if (!session.openReportNums) session.openReportNums = new Set();
  if (session.openReportNums.has(roundNum)) {
    session.openReportNums.delete(roundNum);
  } else {
    session.openReportNums.add(roundNum);
    session.activeReportIdx = fullIdx;
  }
  playSfx("tick");
  renderResultScreen();
}

function toggleHabitEvidence(roundNum, axisKey) {
  if (!session.openHabitEvidence) session.openHabitEvidence = {};
  session.openHabitEvidence[roundNum] =
    session.openHabitEvidence[roundNum] === axisKey ? null : axisKey;
  playSfx("tick");
  const r = appData.realHistory.find((item) => item.roundNum === roundNum);
  const card = document.getElementById(`habit-card-${roundNum}`);
  if (r && card) {
    card.innerHTML = buildHabitCardInnerHTML(r);
  } else {
    renderResultScreen();
  }
}

function openCompareModal(targetFullIdx, baseFullIdx = null) {
  const recentStart = Math.max(0, appData.realHistory.length - 10);
  const recentIndices = [];
  for (let i = recentStart; i < appData.realHistory.length; i++) recentIndices.push(i);
  if (recentIndices.length < 2) return;

  let bIdx = baseFullIdx != null ? baseFullIdx : session.activeReportIdx;
  if (bIdx < recentStart || bIdx >= appData.realHistory.length || bIdx === targetFullIdx) {
    const latestIdx = appData.realHistory.length - 1;
    bIdx = latestIdx !== targetFullIdx ? latestIdx : Math.max(recentStart, latestIdx - 1);
  }
  const baseR = appData.realHistory[bIdx];
  const compR = appData.realHistory[targetFullIdx];
  if (!baseR || !compR) return;

  const getAxisScore = (rep, key) => {
    if (!rep.habitReport || !rep.habitReport.axes) return null;
    const ax = rep.habitReport.axes.find((a) => a.key === key);
    return ax && !ax.na && typeof ax.score === "number" ? ax.score : null;
  };
  const fmtAxisCell = (val, refVal) => {
    if (val == null) return `<span style="color:var(--text-muted)">생략</span>`;
    let deltaHtml = "";
    if (refVal != null && val !== refVal) {
      const diff = val - refVal;
      deltaHtml = ` <small class="${diff > 0 ? "up" : "down"}" style="font-weight:800">(${diff > 0 ? "▲+" : "▼"}${diff})</small>`;
    }
    return `<strong>${val}점</strong>${deltaHtml}`;
  };

  const body = document.getElementById("compare-modal-body");
  if (!body) return;

  const habitRowsHtml = HABIT_AXIS_META.map((m) => {
    const sBase = getAxisScore(baseR, m.key);
    const sComp = getAxisScore(compR, m.key);
    return `
      <tr>
        <td>${m.label}</td>
        <td>${sBase == null ? `<span style="color:var(--text-muted)">생략</span>` : `<strong>${sBase}점</strong>`}</td>
        <td>${fmtAxisCell(sComp, sBase)}</td>
      </tr>`;
  }).join("");

  body.innerHTML = `
    <h3 style="margin-bottom:6px;font-size:20px">${baseR.roundNum}회차 vs ${compR.roundNum}회차 비교</h3>
    <p class="sec-sub" style="font-size:14px;margin-bottom:12px">다른 회차를 골라 습관 점수 변화를 비교하실 수 있어요.</p>
    <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px">
      <select class="setup-chip" style="flex:1;padding:8px 10px;font-size:14.5px" onchange="openCompareModal(${targetFullIdx}, Number(this.value))">
        ${recentIndices.map((idx) => {
          const item = appData.realHistory[idx];
          return `<option value="${idx}" ${idx === bIdx ? "selected" : ""}>기준: ${item.roundNum}회차 (${item.returnPct >= 0 ? "+" : ""}${item.returnPct.toFixed(1)}%)</option>`;
        }).join("")}
      </select>
      <span style="font-weight:900;color:var(--sage)">VS</span>
      <select class="setup-chip" style="flex:1;padding:8px 10px;font-size:14.5px" onchange="openCompareModal(Number(this.value), ${bIdx})">
        ${recentIndices.map((idx) => {
          const item = appData.realHistory[idx];
          return `<option value="${idx}" ${idx === targetFullIdx ? "selected" : ""}>비교: ${item.roundNum}회차 (${item.returnPct >= 0 ? "+" : ""}${item.returnPct.toFixed(1)}%)</option>`;
        }).join("")}
      </select>
    </div>

    <table class="compare-table num">
      <thead>
        <tr>
          <th>비교 항목</th>
          <th>${baseR.roundNum}회차</th>
          <th>${compR.roundNum}회차</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>최종 수익률</td>
          <td class="${baseR.returnPct >= 0 ? "up" : "down"}"><strong>${baseR.returnPct >= 0 ? "+" : ""}${baseR.returnPct.toFixed(1)}%</strong></td>
          <td class="${compR.returnPct >= 0 ? "up" : "down"}"><strong>${compR.returnPct >= 0 ? "+" : ""}${compR.returnPct.toFixed(1)}%</strong></td>
        </tr>
        <tr>
          <td>매매 횟수</td>
          <td>${baseR.tradeCount}회</td>
          <td><strong>${compR.tradeCount}회</strong></td>
        </tr>
        <tr>
          <td>수수료·세금</td>
          <td>${fmt(baseR.feeTaxTotal)}원</td>
          <td><strong>${fmt(compR.feeTaxTotal)}원</strong></td>
        </tr>
        <tr class="compare-section-row">
          <td colspan="3">5가지 투자 습관 점수 비교</td>
        </tr>
        ${habitRowsHtml}
      </tbody>
    </table>
  `;
  openModal("modal-compare");
}

function buildHabitPentagonSVG(axes, roundNum, openAxisKey) {
  const cx = 140, cy = 118, rMax = 72;
  const pt = (i, r) => [
    cx + r * Math.cos(-Math.PI / 2 + (i * 2 * Math.PI) / 5),
    cy + r * Math.sin(-Math.PI / 2 + (i * 2 * Math.PI) / 5),
  ];
  let html = "";
  [0.25, 0.5, 0.75, 1.0].forEach((lv) => {
    html += `<polygon points="${axes.map((_, i) => pt(i, rMax * lv).join(",")).join(" ")}" fill="none" stroke="#e4ded3" stroke-width="${lv === 0.5 ? "1.3" : "1"}" stroke-dasharray="${lv === 0.5 ? "3 3" : ""}"/>`;
  });
  axes.forEach((_, i) => {
    const [x, y] = pt(i, rMax);
    html += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#e4ded3" stroke-width="1"/>`;
  });

  // 오각형 면: N/A 항목은 최소 반경(14%)으로 회색 꼭짓점 처리
  const polyPts = axes.map((a, i) => {
    const ratio = a.na || a.score == null ? 0.14 : Math.max(0.14, a.score / 100);
    return pt(i, ratio * rMax).join(",");
  }).join(" ");
  html += `<polygon points="${polyPts}" fill="rgba(49, 130, 246, 0.18)" stroke="#3182f6" stroke-width="2.4" stroke-linejoin="round"/>`;

  // 꼭짓점 원 + 클릭 가능한 항목 라벨 & 점수
  axes.forEach((a, i) => {
    const isSel = openAxisKey === a.key;
    const isNa = a.na || a.score == null;
    const ratio = isNa ? 0.14 : Math.max(0.14, a.score / 100);
    const [px, py] = pt(i, ratio * rMax);
    const [lx, ly] = pt(i, rMax + 27);
    const dotFill = isNa ? "#9ca3af" : (a.score >= 75 ? "#3182f6" : a.score >= 45 ? "#f59e0b" : "#f04452");
    const scoreTxt = isNa ? "생략" : `${a.score}점`;
    html += `
      <g class="habit-vertex-hit" onclick="toggleHabitEvidence(${roundNum}, '${a.key}')" style="cursor:pointer">
        ${isSel ? `<circle cx="${px}" cy="${py}" r="11" fill="rgba(49,130,246,0.2)" stroke="#3182f6" stroke-width="1.8"/>` : ""}
        <circle cx="${px}" cy="${py}" r="5.5" fill="${dotFill}" stroke="#ffffff" stroke-width="2"/>
        <text x="${lx}" y="${ly - 2}" text-anchor="middle" font-size="13" font-weight="800" fill="${isSel ? "#1b64da" : "#191f28"}">${a.label}</text>
        <text x="${lx}" y="${ly + 14}" text-anchor="middle" font-size="12" font-weight="800" fill="${dotFill}">${scoreTxt}</text>
      </g>`;
  });

  return `<svg class="habit-pentagon-svg" viewBox="0 0 280 242" role="img" aria-label="투자 습관 오각형 점수">${html}</svg>`;
}

function buildStabilityEvidenceSVG(axis) {
  const ev = axis.evidence || {};
  const acc = ev.accCurve || [];
  const mkt = ev.mktCurve || [];
  if (!acc.length) return "";
  const W = 310, H = 148, padL = 38, padR = 12, padT = 18, padB = 26;
  const allVals = [...acc.map((p) => p.pct), ...mkt.map((p) => p.pct), 0];
  let minV = Math.min(...allVals);
  let maxV = Math.max(...allVals);
  if (maxV - minV < 2) { maxV += 1; minV -= 1; }
  const xOf = (idx) => acc.length <= 1 ? padL + (W - padL - padR) / 2 : padL + (idx / (acc.length - 1)) * (W - padL - padR);
  const yOf = (v) => padT + ((maxV - v) / Math.max(1e-6, maxV - minV)) * (H - padT - padB);

  const zeroY = yOf(0);
  const mddX1 = xOf(ev.mddStartIdx || 0);
  const mddX2 = xOf(ev.mddEndIdx || 0);
  const showShade = (ev.accMddPct || 0) > 0 && mddX2 > mddX1;
  const accPath = acc.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p.pct).toFixed(1)}`).join(" ");
  const mktPath = mkt.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p.pct).toFixed(1)}`).join(" ");

  return `
    <div class="ev-meta-row num">
      <span class="ev-chip">내 최대 하락폭 <strong class="down">-${(ev.accMddPct || 0).toFixed(1)}%</strong></span>
      <span class="ev-chip">코스피 최대 하락폭 <strong>-${(ev.mktMddPct || 0).toFixed(1)}%</strong></span>
      ${ev.highCashTag ? `<span class="ev-chip ev-chip-warm">현금 보유 비중 높음</span>` : ""}
    </div>
    <svg class="ev-svg" viewBox="0 0 ${W} ${H}">
      ${showShade ? `<rect x="${mddX1.toFixed(1)}" y="${padT}" width="${Math.max(4, mddX2 - mddX1).toFixed(1)}" height="${H - padT - padB}" fill="rgba(217,56,67,0.13)"/>` : ""}
      <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="#d1ccc2" stroke-width="1" stroke-dasharray="3 3"/>
      <text x="${padL - 5}" y="${padT + 4}" text-anchor="end" font-size="10.5" fill="#6b7280">${maxV >= 0 ? "+" : ""}${maxV.toFixed(1)}%</text>
      <text x="${padL - 5}" y="${(H - padB) + 3}" text-anchor="end" font-size="10.5" fill="#6b7280">${minV >= 0 ? "+" : ""}${minV.toFixed(1)}%</text>
      <path d="${mktPath}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4 3"/>
      <path d="${accPath}" fill="none" stroke="#3182f6" stroke-width="2.6"/>
      <text x="${padL}" y="${H - 7}" font-size="10.5" fill="#6b7280">1일차</text>
      <text x="${W - padR}" y="${H - 7}" text-anchor="end" font-size="10.5" fill="#6b7280">${acc[acc.length - 1].day}일차</text>
    </svg>
    <div class="ev-legend">
      <span><i style="background:#3182f6"></i>내 계좌</span>
      <span><i style="background:#94a3b8"></i>코스피</span>
      ${showShade ? `<span><i style="background:rgba(217,56,67,0.35)"></i>가장 크게 하락한 구간</span>` : ""}
    </div>`;
}

function buildDiversificationEvidenceSVG(axis) {
  const ev = axis.evidence || {};
  const days = ev.stackedDays || [];
  const top3 = ev.top3 || [];
  if (!days.length) return "";
  const W = 310, H = 136, padL = 32, padR = 10, padT = 12, padB = 24;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const barW = Math.max(4, Math.min(16, (chartW / days.length) - 2));
  const step = chartW / days.length;
  const colors = ["#3182f6", "#f59e0b", "#f04452"];

  const bars = days.map((d, idx) => {
    const x = padL + idx * step + (step - barW) / 2;
    let curY = padT + chartH;
    let segs = "";
    const pushSeg = (pct, col) => {
      if (pct <= 0) return;
      const h = (pct / 100) * chartH;
      curY -= h;
      segs += `<rect x="${x.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0.5, h).toFixed(1)}" fill="${col}"/>`;
    };
    (d.topPcts || []).forEach((p, ti) => pushSeg(p, colors[ti] || "#3182f6"));
    pushSeg(d.otherPct || 0, "#94a3b8");
    pushSeg(d.cashPct || 0, "#e5e8eb");
    return segs;
  }).join("");

  return `
    <div class="ev-meta-row num">
      <span class="ev-chip">평균 현금 비중 <strong>${(ev.avgCashPct || 0).toFixed(0)}%</strong></span>
      ${ev.avgMaxSinglePct > 0 ? `<span class="ev-chip">한 종목 최대 평균 <strong>${ev.avgMaxSinglePct.toFixed(1)}%</strong></span>` : ""}
    </div>
    <svg class="ev-svg" viewBox="0 0 ${W} ${H}">
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="#ece7dc" stroke-width="1"/>
      <line x1="${padL}" y1="${padT + chartH / 2}" x2="${W - padR}" y2="${padT + chartH / 2}" stroke="#ece7dc" stroke-width="1" stroke-dasharray="3 3"/>
      <text x="${padL - 4}" y="${padT + 4}" text-anchor="end" font-size="10" fill="#6b7280">100%</text>
      <text x="${padL - 4}" y="${padT + chartH / 2 + 3}" text-anchor="end" font-size="10" fill="#6b7280">50%</text>
      <text x="${padL - 4}" y="${padT + chartH + 3}" text-anchor="end" font-size="10" fill="#6b7280">0%</text>
      ${bars}
      <text x="${padL}" y="${H - 6}" font-size="10.5" fill="#6b7280">1일차</text>
      <text x="${W - padR}" y="${H - 6}" text-anchor="end" font-size="10.5" fill="#6b7280">${days[days.length - 1].day}일차</text>
    </svg>
    <div class="ev-legend">
      ${top3.map((nm, i) => `<span><i style="background:${colors[i]}"></i>${nm}</span>`).join("")}
      <span><i style="background:#5b8e7d"></i>기타</span>
      <span><i style="background:#e5e0d5;border:1px solid #c7c0b3"></i>현금</span>
    </div>`;
}

function buildResponseEvidenceSVG(axis, roundNum) {
  const ev = axis.evidence || {};
  const list = (ev.tradeReturns || []).slice(0, 14);
  if (!list.length) {
    return `<div class="ev-empty">거래 기록이 쌓이면 거래별 수익·손실 막대 그래프가 여기에 표시돼요.</div>`;
  }
  const W = 310, H = 152, padL = 38, padR = 12, padT = 16, padB = 26;
  const maxAbs = Math.max(3, ...list.map((t) => Math.abs(t.retPct)), ev.avgWinPct || 0, ev.avgLossMagPct || 0);
  const yOf = (v) => padT + ((maxAbs - v) / (2 * maxAbs)) * (H - padT - padB);
  const zeroY = yOf(0);
  const chartW = W - padL - padR;
  const step = chartW / list.length;
  const barW = Math.max(8, Math.min(22, step - 4));
  const patUp = `hatch-up-${roundNum}`;
  const patDn = `hatch-dn-${roundNum}`;

  const bars = list.map((t, i) => {
    const x = padL + i * step + (step - barW) / 2;
    const yVal = yOf(t.retPct);
    const yTop = Math.min(zeroY, yVal);
    const h = Math.max(2, Math.abs(yVal - zeroY));
    const fill = t.open
      ? (t.retPct >= 0 ? `url(#${patUp})` : `url(#${patDn})`)
      : (t.retPct >= 0 ? "#d93843" : "#2563eb");
    const stroke = t.retPct >= 0 ? "#d93843" : "#2563eb";
    return `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${t.open ? "1.3" : "0"}"/>`;
  }).join("");

  const winLineY = ev.winCount > 0 ? yOf(ev.avgWinPct) : null;
  const lossLineY = ev.lossCount > 0 ? yOf(-ev.avgLossMagPct) : null;

  return `
    <div class="ev-meta-row num">
      <span class="ev-chip">수익 <strong class="up">${ev.winCount || 0}건</strong>${ev.winCount ? ` (평균 +${ev.avgWinPct.toFixed(1)}%)` : ""}</span>
      <span class="ev-chip">손실 <strong class="down">${ev.lossCount || 0}건</strong>${ev.lossCount ? ` (평균 -${ev.avgLossMagPct.toFixed(1)}%)` : ""}</span>
    </div>
    <svg class="ev-svg" viewBox="0 0 ${W} ${H}">
      <defs>
        <pattern id="${patUp}" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="rgba(217,56,67,0.16)"/>
          <line x1="0" y1="0" x2="0" y2="6" stroke="#d93843" stroke-width="2.2"/>
        </pattern>
        <pattern id="${patDn}" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="rgba(37,99,235,0.16)"/>
          <line x1="0" y1="0" x2="0" y2="6" stroke="#2563eb" stroke-width="2.2"/>
        </pattern>
      </defs>
      <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="#9ca3af" stroke-width="1.2"/>
      <text x="${padL - 5}" y="${padT + 4}" text-anchor="end" font-size="10" fill="#d93843">+${maxAbs.toFixed(0)}%</text>
      <text x="${padL - 5}" y="${zeroY + 3}" text-anchor="end" font-size="10" fill="#6b7280">0%</text>
      <text x="${padL - 5}" y="${H - padB + 3}" text-anchor="end" font-size="10" fill="#2563eb">-${maxAbs.toFixed(0)}%</text>
      ${bars}
      ${winLineY != null ? `<line x1="${padL}" y1="${winLineY.toFixed(1)}" x2="${W - padR}" y2="${winLineY.toFixed(1)}" stroke="#d93843" stroke-width="1.4" stroke-dasharray="4 3"/>` : ""}
      ${lossLineY != null ? `<line x1="${padL}" y1="${lossLineY.toFixed(1)}" x2="${W - padR}" y2="${lossLineY.toFixed(1)}" stroke="#2563eb" stroke-width="1.4" stroke-dasharray="4 3"/>` : ""}
      <text x="${padL}" y="${H - 6}" font-size="10.5" fill="#6b7280">수익 큰 순서 →</text>
      <text x="${W - padR}" y="${H - 6}" text-anchor="end" font-size="10.5" fill="#6b7280">손실 큰 순서</text>
    </svg>
    <div class="ev-legend">
      <span><i style="background:#d93843"></i>수익 거래</span>
      <span><i style="background:#2563eb"></i>손실 거래</span>
      <span><i style="background:repeating-linear-gradient(45deg,#d93843,#d93843 2px,#fff 2px,#fff 4px);border:1px solid #d93843"></i>마감 시점 보유 중</span>
    </div>`;
}

function buildPrudenceEvidenceSVG(axis) {
  const ev = axis.evidence || {};
  const days = ev.dailyTrades || [];
  if (!days.length) return "";
  const W = 310, H = 128, padL = 28, padR = 10, padT = 16, padB = 24;
  const maxC = Math.max(2, ...days.map((d) => d.count));
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const step = chartW / days.length;
  const barW = Math.max(4, Math.min(16, step - 2));

  const bars = days.map((d, i) => {
    const x = padL + i * step + (step - barW) / 2;
    const h = d.count > 0 ? Math.max(4, (d.count / maxC) * chartH) : 1.5;
    const y = padT + chartH - h;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${d.count > 0 ? "#3182f6" : "#e5e8eb"}"/>`;
  }).join("");

  return `
    <div class="ev-meta-row num">
      <span class="ev-chip ev-chip-warm">낸 수수료·세금 <strong>${fmt(ev.feeTaxTotal || 0)}원</strong></span>
      <span class="ev-chip">총 거래 <strong>${ev.totalTrades || 0}회</strong></span>
    </div>
    <svg class="ev-svg" viewBox="0 0 ${W} ${H}">
      <line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="#d1ccc2" stroke-width="1"/>
      <text x="${padL - 5}" y="${padT + 4}" text-anchor="end" font-size="10" fill="#6b7280">${maxC}회</text>
      <text x="${padL - 5}" y="${padT + chartH + 3}" text-anchor="end" font-size="10" fill="#6b7280">0</text>
      ${bars}
      <text x="${padL}" y="${H - 6}" font-size="10.5" fill="#6b7280">1일차</text>
      <text x="${W - padR}" y="${H - 6}" text-anchor="end" font-size="10.5" fill="#6b7280">${days[days.length - 1].day}일차</text>
    </svg>
    <div class="ev-legend">
      <span><i style="background:#3182f6"></i>날짜별 매매 횟수</span>
      <span>(한 달 환산 매매 빈도 ${(ev.turnoverMonthly || 0).toFixed(1)}회)</span>
    </div>`;
}

function buildCalmnessEvidenceSVG(axis) {
  const ev = axis.evidence || {};
  const fc = ev.featuredChart;
  if (!fc || !fc.days || !fc.days.length) {
    return `<div class="ev-empty">매수 기록이 생기면 주가 차트 위에 매수 지점이 주황 점으로 표시돼요.</div>`;
  }
  const days = fc.days;
  const W = 310, H = 154, padL = 46, padR = 12, padT = 14, priceH = 82, volGap = 8, volH = 24, padB = 24;
  const closes = days.map((d) => d.close);
  let minP = Math.min(...closes);
  let maxP = Math.max(...closes);
  if (maxP === minP) { maxP += 1000; minP = Math.max(0, minP - 1000); }
  const maxVol = Math.max(1, ...days.map((d) => d.vol));
  const chartW = W - padL - padR;
  const xOf = (idx) => days.length <= 1 ? padL + chartW / 2 : padL + (idx / (days.length - 1)) * chartW;
  const yOf = (p) => padT + ((maxP - p) / Math.max(1, maxP - minP)) * priceH;

  const linePath = days.map((d, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(d.close).toFixed(1)}`).join(" ");
  const volTop = padT + priceH + volGap;
  const step = chartW / days.length;
  const barW = Math.max(3, Math.min(12, step - 2));
  const volBars = days.map((d, i) => {
    const x = padL + i * step + (step - barW) / 2;
    const h = Math.max(2, (d.vol / maxVol) * volH);
    return `<rect x="${x.toFixed(1)}" y="${(volTop + volH - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="#cbd5e1"/>`;
  }).join("");

  const buyDots = (fc.buys || []).map((b) => {
    const idx = Math.max(0, Math.min(days.length - 1, b.day - 1));
    const cx = xOf(idx);
    const cy = yOf(days[idx].close);
    return `
      ${b.isChase ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="8.5" fill="rgba(249,115,22,0.22)" stroke="#ea580c" stroke-width="1.4"/>` : ""}
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.8" fill="#f97316" stroke="#ffffff" stroke-width="1.6"/>`;
  }).join("");

  return `
    <div class="ev-meta-row num">
      <span class="ev-chip">대표 종목 <strong>${fc.stockName}</strong></span>
      <span class="ev-chip">급등 매수 <strong>${ev.chaseCount || 0} / ${ev.totalBuys || 0}회</strong></span>
      ${ev.lowSurgeNotice ? `<span class="ev-chip ev-chip-warm">급등 구간 적음</span>` : ""}
    </div>
    <svg class="ev-svg" viewBox="0 0 ${W} ${H}">
      <text x="${padL - 5}" y="${padT + 4}" text-anchor="end" font-size="9.5" fill="#6b7280">${fmt(maxP)}</text>
      <text x="${padL - 5}" y="${padT + priceH + 3}" text-anchor="end" font-size="9.5" fill="#6b7280">${fmt(minP)}</text>
      <path d="${linePath}" fill="none" stroke="#3182f6" stroke-width="2.2"/>
      ${buyDots}
      ${volBars}
      <text x="${padL}" y="${H - 6}" font-size="10.5" fill="#6b7280">1일차</text>
      <text x="${W - padR}" y="${H - 6}" text-anchor="end" font-size="10.5" fill="#6b7280">${days[days.length - 1].day}일차 (하단 거래량)</text>
    </svg>
    <div class="ev-legend">
      <span><i style="background:#f97316;border-radius:50%"></i>내 매수 지점</span>
      <span><i style="background:#cbd5e1"></i>거래량</span>
    </div>`;
}

function buildEvidenceHTML(axis, roundNum) {
  let chartHtml = "";
  if (axis.key === "stability") chartHtml = buildStabilityEvidenceSVG(axis);
  else if (axis.key === "diversification") chartHtml = buildDiversificationEvidenceSVG(axis);
  else if (axis.key === "response") chartHtml = buildResponseEvidenceSVG(axis, roundNum);
  else if (axis.key === "prudence") chartHtml = buildPrudenceEvidenceSVG(axis);
  else if (axis.key === "calmness") chartHtml = buildCalmnessEvidenceSVG(axis);

  return `
    <div class="habit-ev-panel">
      <div class="habit-ev-summary">${axis.summary}${axis.na && axis.naReason ? `<br/><span class="habit-ev-na-note">※ ${axis.naReason}</span>` : ""}</div>
      ${chartHtml}
    </div>`;
}

function buildHabitCardInnerHTML(r) {
  const hr = r.habitReport;
  if (!hr || !hr.axes) {
    // 구버전 저장 기록 호환 표시
    return `
      <span class="eyebrow">내 투자 습관 오각형</span>
      <p class="sec-sub" style="margin-bottom:0">이전 버전에서 저장된 실전 기록이에요. 새 실전을 마치시면 5가지 습관 점수와 근거 그림이 함께 표시됩니다.</p>`;
  }
  const openKey = (session.openHabitEvidence && session.openHabitEvidence[r.roundNum]) || null;
  const bankInterest = r.bankInterest != null ? r.bankInterest : Math.round(INITIAL_CASH * ((r.bankPct15d || 0.24) / 100));
  const bankDiff = (r.profitWon || 0) - bankInterest;
  const bankCompareLine = bankDiff >= 0
    ? `같은 기간 은행 정기예금(연 3%) 이자 약 ${fmt(bankInterest)}원보다 <strong>+${fmt(bankDiff)}원</strong> 더 얻으셨어요.`
    : `같은 기간 은행 정기예금(연 3%) 이자는 약 ${fmt(bankInterest)}원이었어요. 연습용 돈으로 값진 경험을 쌓으셨어요.`;

  const rowsHtml = hr.axes.map((ax) => {
    const meta = HABIT_AXIS_META.find((m) => m.key === ax.key) || { desc: "" };
    const badge = getHabitStatusBadge(ax);
    const isExp = openKey === ax.key;
    return `
      <div class="habit-row-wrap ${isExp ? "open" : ""}">
        <button type="button" class="habit-row-btn" onclick="toggleHabitEvidence(${r.roundNum}, '${ax.key}')" aria-expanded="${isExp ? "true" : "false"}">
          <div class="habit-row-left">
            <div class="habit-row-title-line">
              <strong>${ax.label}</strong>
              <span class="habit-badge ${badge.cls}">${badge.text}</span>
              ${ax.tag ? `<span class="habit-subtag">${ax.tag}</span>` : ""}
            </div>
            <span class="habit-row-desc">${meta.desc}</span>
          </div>
          <div class="habit-row-right num">
            <span class="habit-score-num ${ax.na ? "is-na" : ""}">${ax.na ? "생략" : `${ax.score}점`}</span>
            <span class="habit-chev">${isExp ? "닫기 ▲" : "근거 ▼"}</span>
          </div>
        </button>
        ${isExp ? buildEvidenceHTML(ax, r.roundNum) : ""}
      </div>`;
  }).join("");

  return `
    <span class="eyebrow">내 투자 습관 오각형</span>
    <h3 style="font-size:19px;font-weight:800;margin-bottom:4px">매매 기록으로 계산한 5가지 습관 점수</h3>
    <p class="sec-sub" style="font-size:14px;margin-bottom:6px">궁금한 항목을 누르면 <strong>왜 이 점수가 나왔는지 근거 그림</strong>을 바로 보실 수 있어요.</p>
    <div class="habit-dash-grid">
      <div class="radar-wrap">${buildHabitPentagonSVG(hr.axes, r.roundNum, openKey)}</div>
      <div class="habit-rows">${rowsHtml}</div>
    </div>
    <div class="habit-bank-strip num">🏦 ${bankCompareLine}</div>`;
}

function renderResultScreen() {
  stopTTS();
  const host = document.getElementById("result-host");
  if (!appData.realHistory.length) {
    host.innerHTML = `
      <div class="card" style="text-align:center;padding:28px 20px">
        <span class="eyebrow">아직 실전 기록이 없어요</span>
        <h2 class="sec-title">실전을 마치면<br/>AI 습관 리포트가 여기에 저장됩니다</h2>
        <p class="sec-sub" style="margin-bottom:18px">실전 투자를 마치시면 5각형 습관 리포트와 근거 그림, 음성 듣기가 여기에 자동 저장됩니다.</p>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn btn-sage btn-full" onclick="goNav('real')">실전 시작하러 가기 →</button>
          <button class="btn btn-outline btn-full" onclick="goNav('practice')">배워보기 먼저 해보기</button>
        </div>
      </div>`;
    return;
  }

  // 최대 최근 10개까지만 표시 (11회차 저장 시 1회차는 빠지고 2회차~11회차 표시)
  const startIdx = Math.max(0, appData.realHistory.length - 10);
  const recentList = appData.realHistory.slice(startIdx);
  if (!session.openReportNums) session.openReportNums = new Set();
  const latestR = recentList[recentList.length - 1];
  if (!session._resultVisited) {
    session._resultVisited = true;
    session.openReportNums = new Set([latestR.roundNum]);
    session.activeReportIdx = appData.realHistory.length - 1;
  }

  const accHtml = recentList.map((r, offset) => {
    const fullIdx = startIdx + offset;
    const isOpen = session.openReportNums.has(r.roundNum);
    const ttsSlot = `report_${r.roundNum}`;
    _ttsTexts[ttsSlot] =
      `${r.roundNum}회차 실전 결과 리포트입니다. ${r.revealHeadline} ${r.holdRecoveryNote} ` +
      (r.bullets || []).map((b) => b.replace(/<[^>]+>/g, "")).join(" ") +
      ` 다음 연습 안내입니다. ${r.advice || ""}`;
    _ttsAudioKeys[ttsSlot] = null;

    const recDeep = r.habitReport && r.habitReport.recommendedDeep;

    return `
      <div class="acc-item ${isOpen ? "open" : ""}">
        <div class="acc-head-row">
          <button type="button" class="acc-toggle-btn" onclick="toggleReportAccordion(${r.roundNum}, ${fullIdx})">
            <span class="acc-tri">${isOpen ? "▼" : "▶"}</span>
            <span class="acc-title-wrap">
              <span class="acc-title num">${r.roundNum}회차 · <span class="${r.returnPct >= 0 ? "up" : "down"}">${r.returnPct >= 0 ? "+" : ""}${r.returnPct.toFixed(1)}%</span></span>
              <span class="acc-sub">${r.revealHeadline}</span>
            </span>
          </button>
          ${recentList.length >= 2 ? `
            <button type="button" class="acc-compare-btn" onclick="openCompareModal(${fullIdx})">비교</button>
          ` : ""}
        </div>

        ${isOpen ? `
          <div class="acc-body">
            <!-- 1. 블라인드 정체 공개 -->
            <div class="report-hero">
            <span class="hero-kicker">${r.roundNum}회차 연습 결과</span>
            ${r.reviewedAtOpen ? `<p>마지막 거래 다음 날 오전 9시 · 모의 시가 기준<br>최종 자산 ${fmt(r.finalAsset)}원</p>` : ""}
              <h2>${r.revealHeadline}</h2>
              <p>${r.holdRecoveryNote}</p>
              <div class="hero-stat-row num">
                <div><strong>${r.returnPct >= 0 ? "+" : ""}${r.returnPct.toFixed(1)}%</strong><span>내 수익률</span></div>
                <div><strong>${r.kospiReturnPct >= 0 ? "+" : ""}${r.kospiReturnPct.toFixed(1)}%</strong><span>코스피 지수</span></div>
                <div><strong>${r.tradeCount}회</strong><span>총 매매 횟수</span></div>
              </div>
            </div>

            <!-- 2. 5각형 투자 습관 점수 + 눌러서 펼쳐보는 근거 그림 -->
            <div class="card" id="habit-card-${r.roundNum}">
              ${buildHabitCardInnerHTML(r)}
            </div>

            <!-- 3. AI 습관 설명 리포트 + 음성 듣기 + 부족한 항목 심화학습 연결 -->
            <div class="llm-box">
              <div class="briefing-head" style="margin-bottom:10px">
                <strong style="font-size:16px;color:var(--sage)">AI 습관 설명 리포트</strong>
                <button id="btn-tts-rep-${r.roundNum}" class="tts-btn" data-idle-label="음성으로 듣기" onclick="speakStoredTTS('${ttsSlot}', 'btn-tts-rep-${r.roundNum}')">음성으로 듣기</button>
              </div>
              ${(r.bullets || []).map((b) => `<div class="llm-bullet">${b}</div>`).join("")}
              <div class="goal-strip" style="margin:12px 0 0"><strong>다음 판 한 줄 안내:</strong> ${r.advice}</div>
              ${recDeep ? `
                <div class="habit-rec-deep">
                  <div class="habit-rec-deep-txt">
                    <strong>이번 판 맞춤 추천 · ${recDeep.axisLabel}${recDeep.axisScore != null ? ` (${recDeep.axisScore}점)` : ""}</strong>
                    <span>${recDeep.reason}</span>
                  </div>
                  <button type="button" class="btn btn-sage btn-sm btn-full" onclick="${recDeep.chapter ? `dcOpenChapter(${recDeep.chapter[0]}, ${recDeep.chapter[1]})` : "openFirstTrade()"}">
                    ${recDeep.courseTitle} 바로 가기 →
                  </button>
                </div>` : ""}
            </div>

            <!-- 4. 자세히 보기에는 연습 종목과 모의 기업 확인 유지 -->
            <details class="fold">
              <summary>자세히 보기 (연습 종목과 모의 기업 확인)</summary>
              <div class="card num">
                <span class="eyebrow">연습 종목과 모의 기업 확인 (${r.realPeriod})</span>
                ${r.stocksReveal.map((s) => `
                  <div class="row-kv" style="padding:8px 0;border-bottom:1px solid var(--border-light);margin:0">
                    <span>${s.blindName} → <strong style="color:var(--text)">${s.realName}</strong> <small style="color:var(--text-muted)">(${s.realCode})</small></span>
                    <strong class="${s.retPct >= 0 ? "up" : "down"}">${s.retPct >= 0 ? "+" : ""}${s.retPct.toFixed(1)}%</strong>
                  </div>`).join("")}
              </div>
            </details>
          </div>` : ""}
      </div>`;
  }).join("");

  host.innerHTML = `
    <div class="card" style="padding:16px 18px">
      <span class="eyebrow">실전 결과 기록 (최근 최대 10회차)</span>
      <h2 class="sec-title" style="font-size:20px;margin-bottom:4px">지난 회차를 눌러 펼쳐보세요</h2>
      <p class="sec-sub" style="font-size:14.5px">회차를 한 번 누르면 열리고 다시 누르면 닫힙니다.${recentList.length >= 2 ? " 오른쪽 <strong>[비교]</strong> 버튼으로 회차끼리 비교하실 수 있어요." : ""}</p>
    </div>

    <div class="acc-list">${accHtml}</div>

    <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">
      <button class="btn btn-sage btn-full" onclick="goNav('real')">다음 실전 도전하기 →</button>
      <button class="btn btn-outline btn-full" onclick="goNav('home')">홈으로 돌아가기</button>
    </div>
  `;
}

/* ==================== 9. 5번째 하단 탭: 심화학습 (깊이 배우기 + 첫 거래 준비 — deep_course.js) ==================== */
function renderDeepLearnScreen() {
  const host = document.getElementById("deep-host");
  if (!host) return;
  if (!isStage2Unlocked()) {
    openLoginModal("[심화학습] 메뉴는 카카오톡 로그인 후 이용하실 수 있어요.");
    return;
  }
  if (typeof dcRenderInto === "function") dcRenderInto(host);
}

// 기록에는 화면 위치만 저장한다. 거래, 현금, 일차는 현재 회차가 관리한다.
let navigating=false, routeReady=false, pendingClose=false;
const overlayStack=[],routeScroll=new Map();
let routeNumber=0;
function focusChoice(selector){
  document.querySelector?.(selector+'[aria-selected="true"],'+selector+'[aria-pressed="true"]')?.focus?.({preventScroll:true});
}
function focusPage(container){
  requestAnimationFrame(()=>{
    if (!container?.isConnected || !container.getClientRects().length || overlayStack.length) return;
    const el=container.querySelector(".lesson-focus,.sc1-spot-banner") || container.querySelector(".lesson-focus,.sc1-spot-banner,h1,h2:not(.owned-heading),h3,.sel-head,.play-list-tabs,.receipts,.play-hero-compact") || container;
    if (!el.matches("button,input")) el.tabIndex=-1;
    el.focus({preventScroll:true});
    if(el.matches(".lesson-focus")) el.scrollIntoView({block:"center"});
  });
}
function isolateModal(){
  const top=overlayStack.at(-1)?.box;
  for(const child of document.body.children){
    if(child.matches("script,dialog")) continue;
    child.inert=!!top && !child.contains(top);
  }
}
function modalOpened(id){
  const box=document.getElementById(id);
  if(!box || overlayStack.some(m=>m.box===box)) return;
  overlayStack.push({box,from:document.activeElement});
  box.setAttribute("role","dialog");
  box.setAttribute("aria-modal","true");
  const heading=box.querySelector("h2,h3,.sec-title,.day-flip-num.cur");
  if(heading){heading.id ||= id+"-heading";box.setAttribute("aria-labelledby",heading.id);}
  else box.setAttribute("aria-label",id==="modal-order-sheet"?"주문 수량 입력":"주식마당 안내");
  box.style.zIndex=300+overlayStack.length;
  isolateModal();
  const target=heading || box;
  target.tabIndex=-1;
  target.focus();
  syncRoute();
}
function modalClosed(id){
  const i=overlayStack.findIndex(m=>m.box.id===id);
  if(i<0) return;
  const [{from}]=overlayStack.splice(i,1);
  isolateModal();
  if (from?.isConnected) from.focus({preventScroll:true});
  syncRoute();
}
function syncRoute(){
  if(routeReady && !navigating && !pendingClose) queueMicrotask(writeRoute);
}
function writeRoute(){
  if(navigating || pendingClose) return;
  const page=document.querySelector(".screen.active");
  if(!page) return;
  document.querySelectorAll(".nav-tab").forEach(t=>{
    if(t.classList.contains("active")) t.setAttribute("aria-current","page");
    else t.removeAttribute("aria-current");
  });
  const name=page.id.slice(7), play=name==="play";
  const deep=name==="deep"?{...dcState}:null;
  const view=play?session.playSubView:null;
  const run=play?session.runId:null;
  const key=[name,run,view,view==="detail"?session.selectedId:view==="browse"?session.playListTab:"",deep?.topic,deep?.ch].join("/");
  const prev=history.state;
  const layer=overlayStack.length+Number(document.getElementById("info-sheet").open);
  const same=prev?.key===key;
  const state={name,key,view,run,deep,layer,tab:session.detailMainTab,id:session.selectedId,
    list:play ? {day:session.day,playListTab:session.playListTab,sectorFilter:session.sectorFilter,stockSearchQuery:session.stockSearchQuery,stocksExpanded:session.stocksExpanded}:null,
    parentPlay:same?prev.parentPlay:!!run&&prev?.run===run,entry:same?prev.entry:++routeNumber};
  if(prev?.layer && (!same || layer<prev.layer)){
    pendingClose=true;
    history.go(same ? layer-prev.layer : -prev.layer);
    return;
  }
  if(!prev?.key || (same && layer===prev.layer)) history.replaceState(state,"");
  else history.pushState(state,"");
  if(!same && !layer) focusPage(page);
}

function dismissTop(){
  const id=overlayStack.at(-1).box.id;
  if(id==="day-flip-overlay") dismissDayFlipNow();
  else if(id==="modal-voice-choice") chooseInitialVoiceMode(false);
  else {closeModal(id); stopTTS();}
}
function initNavigation(){
  history.scrollRestoration="manual";
  history.replaceState(null,"");
  routeReady=true;
  writeRoute();
  window.addEventListener("scroll",()=>{
    if(!navigating && !pendingClose && history.state && !history.state.layer) routeScroll.set(history.state.entry,window.scrollY);
  },{passive:true});
  window.addEventListener("popstate",({state:r})=>{
    if(pendingClose){pendingClose=false;writeRoute();return;}
    navigating=true;
    try{
      const dialog=document.getElementById("info-sheet");
      if(dialog.open){dialog.close();return;}
      if(overlayStack.length){dismissTop();return;}
      if(r?.layer){history.replaceState({...r,layer:0},"");}
      if(session.active) saveActivePlay();
      if(!r || !appData.user && !["home","tutorial","welcome-safe","mypage"].includes(r.name)) goNav("home");
      else if(r.name==="play"){
        if(!session.active || session.runId!==r.run){goNav("home");history.replaceState(null,"");queueMicrotask(writeRoute);return;}
        if(r.view==="browse" && r.list){
          session.playListTab = r.list.playListTab === "fav" ? "fav" : "all";
          if(r.list.day===session.day){const {day,playListTab,...list}=r.list;Object.assign(session,list);}
        }
        Object.assign(session,{playSubView:r.view,selectedId:r.id,detailMainTab:r.tab});
        renderPlayScreen();
        showScreen("play",session.kind==="stage1"?"practice":"real");
      }else if(r.name==="deep"){
        Object.assign(dcState,r.deep);
        renderDeepLearnScreen();showScreen("deep","deep");
      }else if(r.name==="mypage"){renderMyPage();showScreen("mypage",null);}
      else if(r.name==="welcome-safe")showScreen(r.name,null);
      else if(r.name==="stage1-msg")showScreen("stage1-msg","practice");
      else goNav(r.name);
      window.scrollTo(0,routeScroll.get(r?.entry)||0);
      focusPage(document.querySelector(".screen.active"));
    }finally{navigating=false;}
  });
  document.addEventListener("click",e=>{
    const target=e.target.closest("button");
    if (target && target.matches(".play-next-bar button,#ndc-ok-btn,#btn-confirm-go,.lesson button,.sc1-spot-banner button")){
      const now=performance.now();
      if(target.dataset.clickTime && now-Number(target.dataset.clickTime)<450){
        e.preventDefault();e.stopImmediatePropagation();return;
      }
      target.dataset.clickTime=String(now);
    }
  },true);
  document.addEventListener("keydown",e=>{
    const box=overlayStack.at(-1)?.box;
    if(document.getElementById("info-sheet").open) return;
    if(!box && e.key==="Escape" && indPanelOpen){ closeIndPanel(e);return; }
    if(e.target.matches('[role="tab"]') && ["ArrowRight","ArrowLeft"].includes(e.key)){
      e.preventDefault();
      const tabs=[...e.target.parentNode.querySelectorAll('[role="tab"]')];
      tabs[(tabs.indexOf(e.target)+(e.key==="ArrowLeft"?-1:1)+tabs.length)%tabs.length].click();
    }
    if(!box)return;
    if(e.key==="Escape"){e.preventDefault();dismissTop();}
    if(e.key!=="Tab")return;
    const items=[...box.querySelectorAll("button:not(:disabled),input:not(:disabled),a[href],select,[tabindex='0']")].filter(x=>x.getClientRects().length);
    if(!items.length)return;
    if(e.shiftKey && (!items.includes(e.target)||e.target===items[0])){e.preventDefault();items.at(-1).focus();}
    else if(!e.shiftKey && e.target===items.at(-1)){e.preventDefault();items[0].focus();}
  });
}

function initHorizontalScrollStrips() {
  const sel = ".sector-chips, .toss-detail-tabs";
  let drag = null, blockClickUntil = 0;

  document.addEventListener("wheel", (e) => {
    const strip = e.target?.closest?.(sel);
    if (!strip || strip.scrollWidth <= strip.clientWidth + 1) return;
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (!delta) return;
    e.preventDefault();
    strip.scrollLeft += delta;
  }, { passive: false });

  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    const strip = e.target?.closest?.(sel);
    if (!strip || strip.scrollWidth <= strip.clientWidth + 1) return;
    drag = { strip, startX: e.clientX, startScroll: strip.scrollLeft, moved: false };
  });

  window.addEventListener("mousemove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 5) {
      drag.moved = true;
      drag.strip.classList.add("dragging");
    }
    if (drag.moved) {
      e.preventDefault();
      drag.strip.scrollLeft = drag.startScroll - dx;
    }
  });

  const endDrag = () => {
    if (!drag) return;
    if (drag.moved) blockClickUntil = performance.now() + 180;
    drag.strip.classList.remove("dragging");
    drag = null;
  };
  window.addEventListener("mouseup", endDrag);
  window.addEventListener("blur", endDrag);

  document.addEventListener("click", (e) => {
    if (blockClickUntil && performance.now() < blockClickUntil && e.target?.closest?.(sel)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
}

window.addEventListener("DOMContentLoaded", () => {
  updateHeaderAndHome();
  initHorizontalScrollStrips();
  if (window.history) initNavigation();
});
