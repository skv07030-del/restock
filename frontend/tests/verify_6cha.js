const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
const dataJs = fs.readFileSync(path.join(ROOT, "data.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const dcDataJs = fs.readFileSync(path.join(ROOT, "deep_course_data.js"), "utf8");
const dcJs = fs.readFileSync(path.join(ROOT, "deep_course.js"), "utf8");

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; }
  else { fail++; console.error("FAIL:", msg); }
}

// 1. Static checks: zero showToast, zero forbidden words, zero 1단계/2단계/3단계 UI labels, zero unused functions
ok(!/showToast|toast-wrap/.test(appJs + html + css), "No showToast or toast-wrap anywhere");
for (const bad of ["확실히 오른다", "두 배", "지금 사야 합니다", "놓치면 후회합니다"]) {
  ok(!appJs.includes(bad) && !html.includes(bad), `No forbidden phrase: ${bad}`);
}
ok(html.includes('id="bottom-nav"'), "index.html has #bottom-nav");
ok(html.includes('id="detail-trade-bar"'), "index.html has #detail-trade-bar");
ok(html.includes('id="modal-order-sheet"'), "index.html has #modal-order-sheet");
ok(html.includes('id="order-sheet-body"'), "index.html has #order-sheet-body");

// Unused function audit across app.js + index.html
const fnNames = [...appJs.matchAll(/^function\s+([A-Za-z0-9_]+)\s*\(/gm)].map((m) => m[1]);
const unusedFns = [];
for (const fn of fnNames) {
  const re = new RegExp(`\\b${fn}\\b`, "g");
  const countApp = (appJs.match(re) || []).length;
  const countHtml = (html.match(re) || []).length;
  const countDc = (dcJs.match(re) || []).length;
  if (countApp + countHtml + countDc <= 1) unusedFns.push(fn);
}
ok(unusedFns.length === 0, `Zero unused functions in app.js (found: ${unusedFns.join(", ")})`);

// 2. Minimal DOM harness to run end-to-end flows in 6차
const elements = new Map();
function makeEl(id = "") {
  const cls = new Set();
  const el = {
    id,
    _innerHTML: "",
    textContent: "",
    value: "",
    style: {},
    dataset: {},
    open: false,
    className: "",
    classList: {
      add: (...a) => a.forEach((x) => cls.add(x)),
      remove: (...a) => a.forEach((x) => cls.delete(x)),
      toggle: (x, f) => { if (f === undefined) { if (cls.has(x)) cls.delete(x); else cls.add(x); } else if (f) cls.add(x); else cls.delete(x); },
      contains: (x) => cls.has(x),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    _attrs: {},
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
    removeAttribute(k) { delete this._attrs[k]; },
    getContext: () => ({ clearRect: () => {}, save: () => {}, restore: () => {}, translate: () => {}, rotate: () => {}, fillRect: () => {} }),
    appendChild: () => {},
    focus: () => {},
    scrollIntoView: () => {},
    getBoundingClientRect: () => ({ top: 100, height: 48, left: 0, width: 320 }),
    querySelector: () => null,
    querySelectorAll: () => [],
    set innerHTML(v) {
      this._innerHTML = String(v);
      // Extract nested inputs/elements with id="..." so getElementById works!
      for (const m of this._innerHTML.matchAll(/id="([^"]+)"([^>]*)/g)) {
        const nid = m[1];
        const attrs = m[2] || "";
        const child = elements.get(nid) || makeEl(nid);
        const valM = attrs.match(/value="([^"]*)"/);
        if (valM) child.value = valM[1];
        elements.set(nid, child);
      }
    },
    get innerHTML() { return this._innerHTML; },
  };
  if (id) elements.set(id, el);
  return el;
}

// Pre-register all IDs from index.html
for (const m of html.matchAll(/id="([^"]+)"/g)) makeEl(m[1]);

const store = {};
const ctx = {
  console,
  Math, Date, JSON, Number, String, Boolean, Array, Object, Set, Map, RegExp, Error,
  parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
  setTimeout: (fn) => { /* skip async scroll/anim */ return 1; },
  clearTimeout: () => {},
  setInterval: () => 1,
  clearInterval: () => {},
  requestAnimationFrame: () => 1,
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  },
  Audio: class { play() { return Promise.resolve(); } pause() {} },
  speechSynthesis: { cancel: () => {}, speak: () => {}, getVoices: () => [] },
  SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
  window: null,
  document: {
    body: makeEl("body"),
    documentElement: { style: {}, dataset: {} },
    createElement: () => ({ style: {}, className: "", innerHTML: "", firstChild: null, querySelector: () => null, remove: () => {} }),
    getElementById: (id) => elements.get(id) || null,
    querySelector: (sel) => {
      if (sel.startsWith("#")) return elements.get(sel.slice(1)) || null;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel === ".screen") return [...elements.values()].filter((e) => e.id.startsWith("screen-"));
      if (sel === ".nav-tab") return [...elements.values()].filter((e) => e.id.startsWith("nav-"));
      return [];
    },
    addEventListener: () => {},
  },
};
ctx.window = ctx;
ctx.window.scrollTo = () => {};
ctx.window.innerHeight = 760;
ctx.window.innerWidth = 390;
ctx.window.scrollY = 0;
ctx.window.addEventListener = () => {};
ctx.window.AudioContext = undefined;
ctx.window.webkitAudioContext = undefined;

vm.createContext(ctx);
vm.runInContext(dataJs, ctx, { filename: "data.js" });
vm.runInContext(appJs, ctx, { filename: "app.js" });
vm.runInContext(dcDataJs, ctx, { filename: "deep_course_data.js" });
vm.runInContext(dcJs, ctx, { filename: "deep_course.js" });
const S = vm.runInContext("({ get appData(){return appData;}, session, tutState, TUT_STEPS, DC_TOPICS, dcState, HELP_GLOSSARY, STAGE1_SCENARIOS, STAGE2_ROUNDS, QUARTERLY_FINANCIALS })", ctx);

ctx.resetTutPractice();
ctx.renderBasicTutorial();
ok(S.TUT_STEPS.length===17,"17 tutorial actions");
for(let i=0;i<S.TUT_STEPS.length;i++){
  const host=elements.get("tutorial-host");
  ok(host.innerHTML.includes("lesson-copy lesson-focus") && host.innerHTML.includes("disabled"),"read first "+i);
  ctx.tutNextStep();
  ok(!host.innerHTML.includes("lesson-copy lesson-focus")&&host.innerHTML.includes('lesson-focus"'),"target only "+i);
  ctx.tutPrevStep();
  ok(!S.tutState.action && S.tutState.step===i,"repeat instruction "+i);
  ctx.tutNextStep();
  ctx.tutAction(i);
}
ok(S.appData.tutorialDone && S.tutState.cash===10037614,"tutorial complete after fees");
const tutDoneHtml = elements.get("tutorial-host").innerHTML;
ok(tutDoneHtml.includes("이번 연습 수익") && tutDoneHtml.includes("(+3.8%)"), "Tut done shows 이번 연습 수익 with percentage (+3.8%)");
ok(!tutDoneHtml.includes("심화학습 바로 가기") && tutDoneHtml.indexOf("[배워보기] 시작하기 (권장)") < tutDoneHtml.indexOf("처음 사용법 한 번 더 연습하기") && tutDoneHtml.indexOf("처음 사용법 한 번 더 연습하기") < tutDoneHtml.indexOf("[실전] 바로 도전하기"), "Tut done omits 심화학습 and orders 배워보기 -> 처음 사용법 -> 실전");
ctx.confirmOpenTutorialFromHeader();
ok(elements.get("ac-title").textContent.includes("처음 사용법을 배우겠습니까?"), "Header [사용법] opens confirm modal");

// 4. Test Kakao login -> Voice choice modal + Settings (Sun/Moon icons, 2 font sizes, withdraw label) + Sun emblem + Disclosures + 0원
ok(html.includes('fill="#FDE047"'), "index.html restores original sun emblem SVG");
ok(!dataJs.includes("최근 분기 영업이익은"), "data.js removes dummy quarterly earnings disclosure");
ok(ctx.formatDayChangeLabel(0, 0, false) === "0원 (0.0%)", "formatDayChangeLabel replaces 보합 with 0원");
ctx.socialLogin("kakao");
ok(!!S.appData.user && elements.get("modal-voice-choice").classList.contains("open"), "First Kakao login opens automatic/manual voice choice popup");
ctx.chooseInitialVoiceMode(false);
ok(S.appData.autoVoice === false && S.appData.voiceChoiceDone === true && !elements.get("modal-voice-choice").classList.contains("open"), "Voice choice popup saves autoVoice preference and closes cleanly");
ctx.renderMyPage();
const mpHtml = elements.get("mypage-host").innerHTML;
ok(mpHtml.includes("theme-ico-svg") && mpHtml.includes("밝은 화면") && mpHtml.includes("어두운 화면"), "MyPage shows sun/moon SVG icons on light/dark theme chips");
ok(mpHtml.includes("기본") && mpHtml.includes("크게") && !mpHtml.includes("아주 크게") && !mpHtml.includes("더 크게"), "MyPage keeps only 2 font sizes (기본 / 크게)");
ok(mpHtml.includes(">회원 탈퇴<") && !mpHtml.includes("모든 기록 삭제"), "MyPage removes (모든 기록 삭제) from 회원 탈퇴");
ctx.startStage1Scenario(1);
const playHost = elements.get("play-host");
ok(S.session.active && S.session.playSubView === "main", "Stage 1 starts on main view");
ok(playHost.innerHTML.includes('id="play-scenario-title"') && playHost.innerHTML.includes("play-scenario-title sc1-spot-raised") && !playHost.innerHTML.includes('id="play-goal-box"'), "Stage 1 spotlights scenario title badge directly without separate goal box");
ctx.startStage1Scenario(2);
ok(S.session.sc1GuideStep === 1 && playHost.innerHTML.includes("2024년 8월 블랙먼데이") && playHost.innerHTML.includes("play-scenario-title sc1-spot-raised"), "Stage 1 scenario 2 also activates spotlight on scenario title with explanation");
ctx.startStage1Scenario(1);
ok(!playHost.innerHTML.includes("living-fun-strip") && !playHost.innerHTML.includes("morning-react-card"), "Play main removes chicken strip & duplicate morning card");
ok(!appJs.includes('class="term-bang" aria-hidden="true">!') && !html.includes("[!]") && !appJs.includes("[!]"), "All blue circle ! badges and [!] hints are updated to ?");
ok(S.session.stocks.length === 25 && new Set(S.session.stocks.map((x) => x.sector)).size === 18, `Stage 1 loads 25 real stocks across all 18 sectors (got ${S.session.stocks.length} stocks / ${new Set(S.session.stocks.map((x) => x.sector)).size} sectors)`);
ok(playHost.innerHTML.includes("play-top-tabs") && playHost.innerHTML.includes("첫 화면") && playHost.innerHTML.includes("전체종목 (25)") && playHost.innerHTML.includes("관심종목 (0)") && playHost.innerHTML.includes("내 주식 (0)"), "Main shows top 3 tabs (첫 화면 · 전체종목(25) · 관심종목) and 내 주식");
ok(!playHost.innerHTML.includes("종목 보기") && !playHost.innerHTML.includes("매매 메인 화면으로 돌아가기"), "Main removes 종목 보기 and 매매 메인 화면으로 돌아가기 buttons");
ok(!playHost.innerHTML.includes('id="play-stock-search"'), "Play main hides search bar");
ok(elements.get("bottom-nav").style.display === "grid", "Main view keeps #bottom-nav visible");
ok(elements.get("detail-trade-bar").style.display === "none", "Main view hides #detail-trade-bar");

ctx.setPlayListTab("all");
ok(playHost.innerHTML.includes("전체종목 (25)") && playHost.innerHTML.includes("stock-avatar") && playHost.innerHTML.includes("stock-row-fav") && playHost.innerHTML.includes('id="play-stock-search"') && playHost.innerHTML.includes("sector-chips") && playHost.innerHTML.includes("며칠 건너뛰기") && !playHost.innerHTML.includes("play-hero-compact") && !playHost.innerHTML.includes("매매 메인 화면으로 돌아가기"), "Stage 1 전체종목 shows search, 18 sector chips, heart buttons, and next-day bar without hero/back button");
ok(elements.get("bottom-nav").style.display === "grid", "전체종목 tab keeps #bottom-nav visible");
ctx.setPlayListTab("fav");
ok(playHost.innerHTML.includes("관심종목") && playHost.innerHTML.includes("며칠 건너뛰기") && !playHost.innerHTML.includes("전체종목 보기") && !playHost.innerHTML.includes("play-hero-compact") && !playHost.innerHTML.includes('id="play-stock-search"'), "관심종목 tab shows only watchlist screen + next-day bar without 전체종목 보기 button");
ctx.setPlayListTab("all");
ok((playHost.innerHTML.match(/class="sector-chip /g) || []).length === 19, "Fixed 18 sector chips + 전체 (19 total) rendered in Stage 1");
ok(css.includes(".sector-chips::-webkit-scrollbar{display:none}") && css.includes("scrollbar-width:none") && appJs.includes("initHorizontalScrollStrips"), "Mobile horizontal category scrollbar is hidden and PC drag/wheel scrolling is wired");
ctx.onStockSearchInput("전자");
ok(ctx.getFilteredVisibleStocks().some((x) => x.name === "삼성전자"), "Substring search ('전자') matches 삼성전자");
ctx.onStockSearchInput("하이닉스");
ok(ctx.getFilteredVisibleStocks().some((x) => x.name === "SK하이닉스"), "Substring search ('하이닉스') matches SK하이닉스");
ctx.clearStockSearch();
const firstStock = S.session.stocks[0];
const firstStockId = firstStock.id;
const expectedOpenD1 = ctx.getStockCandle(firstStock, 1).open;
ok(ctx.getTradePrice(firstStock, 1) === expectedOpenD1, `Stage 1 uses Day 1 opening price (${ctx.getTradePrice(firstStock, 1)} === ${expectedOpenD1})`);
ctx.openStockChartDetail(firstStockId);
ok(S.session.playSubView === "detail", "Stock detail opens");
ok(playHost.innerHTML.includes("fav-heart-btn"), "Detail view renders favorite heart button left of price");
ctx.toggleFavoriteStock(firstStockId);
ok(S.session.favorites.includes(firstStockId), "Heart button adds stock to favorites");
ctx.toggleFavoriteStock(firstStockId);
ok(!S.session.favorites.includes(firstStockId), "Second heart tap removes stock from favorites");
ctx.toggleFavoriteStock(firstStockId);
ok(elements.get("bottom-nav").style.display === "none", "Detail view hides #bottom-nav");
ok(elements.get("detail-trade-bar").style.display === "flex", "Detail view shows #detail-trade-bar");
ok(elements.get("detail-trade-bar").innerHTML.includes("구매하기") && !elements.get("detail-trade-bar").innerHTML.includes("판매하기"), "Unowned stock shows only [구매하기] in bottom bar");
ok(playHost.innerHTML.includes("toss-detail-tabs") && playHost.innerHTML.includes("종목정보") && playHost.innerHTML.includes("내 주식"), "Detail view has 5 top tabs");
ok(playHost.innerHTML.includes("어제보다") || playHost.innerHTML.includes("어제와 같음"), "Detail view shows Day 1 change vs yesterday close");
ok(playHost.innerHTML.includes("chart-card") && playHost.innerHTML.includes("봉 차트") && playHost.innerHTML.includes("선 차트") && playHost.innerHTML.includes("조회 기간"), "Detail view renders upgraded Toss-style chart card with period buttons");
ok(elements.get("play-chart-tip").innerHTML.includes("오늘 (1일차)") && elements.get("play-chart-svg").innerHTML.includes("ch-cross"), "Upgraded drawChart + renderChartInfo render OHLC summary & crosshair");

// Toggle indicator panel & period switch
ctx.toggleIndPanel();
ok(playHost.innerHTML.includes("ind-panel") && !playHost.innerHTML.includes("다 골랐어요") && !playHost.innerHTML.includes("사용법 배우기"), "Indicator panel opens cleanly without 다 골랐어요 or 사용법 배우기 buttons");
ctx.closeIndPanel();
ctx.setChartPeriod(60);
ok(S.session.chartZoom === 60, "setChartPeriod switches zoom cleanly to 60 (3개월)");
ctx.setPlayChartType("line");
ok(S.session.chartType === "line", "setPlayChartType switches between candle and line");

// Switch to 종목정보 tab -> verify signal badges removed & quarterly bar chart rendered
ctx.setDetailMainTab("fin");
ok(!playHost.innerHTML.includes("fin-signal-badge"), "종목정보 tab has NO traffic-light badges (흑자/탄탄/고배당 removed)");
ok(playHost.innerHTML.includes("fin-qchart-card") && playHost.innerHTML.includes("20년 9월") && playHost.innerHTML.includes("67조원"), "Stage 1 종목정보 renders 5-quarter bar chart with real 공시 dates & latest metrics");
ctx.selectFinQuarter(0);
ok(S.session.selectedFinQIdx === 0 && elements.get("detail-tab-body").innerHTML.includes("19년 9월") && elements.get("detail-tab-body").innerHTML.includes("62조원"), "Clicking another quarter switches active bar & updates 매출·영업이익·순이익");
const allSlotIds = [...S.STAGE1_SCENARIOS.flatMap(s => s.stocks.map(x => x.id)), ...S.STAGE2_ROUNDS.flatMap(r => r.stocks.map(x => x.id))];
ok(allSlotIds.every(id => Array.isArray(S.QUARTERLY_FINANCIALS[id]) && S.QUARTERLY_FINANCIALS[id].length === 5), `All ${allSlotIds.length} stock slots have 5 quarters in QUARTERLY_FINANCIALS`);
ctx.setDetailMainTab("news");
ok(S.session.detailMainTab === "news", "뉴스 tab switches cleanly");
ctx.setDetailMainTab("disc");
ok(S.session.detailMainTab === "disc", "공시 tab switches cleanly");
ctx.setDetailMainTab("chart");

// Open slide-up order sheet & buy 25%
ctx.openOrderSheet("buy");
const sheetBody = elements.get("order-sheet-body");
ok(elements.get("modal-order-sheet").classList.contains("open"), "Order sheet opens");
ok(sheetBody.innerHTML.includes("구매하기") && sheetBody.innerHTML.includes("pct-row-4"), "Order sheet renders Toss 4-chip row");
ok(sheetBody.innerHTML.includes("order-market-pill") && sheetBody.innerHTML.includes("시장가"), "Order sheet displays 시장가 (오늘 시작가 바로 거래)");
ctx.setPlayPct(0.25);
const buyQty = parseInt(elements.get("play-qty").value, 10);
ok(buyQty > 0, `25% chip fills valid qty (${buyQty}주)`);
ctx.requestOrder();
ok(elements.get("modal-confirm-order").classList.contains("open"), "Confirm order modal opens");
ctx.executeOrder();
ok(!elements.get("modal-order-sheet").classList.contains("open"), "Order sheet closes after executeOrder");
ok(S.session.holdings[firstStockId].qty === buyQty, "Holdings updated after buy");
ok(elements.get("detail-trade-bar").innerHTML.includes("판매하기") && elements.get("detail-trade-bar").innerHTML.includes("구매하기"), "Owned stock shows BOTH [판매하기] and [구매하기]");
ok(playHost.innerHTML.includes("detail-avg-strip") && playHost.innerHTML.includes("내 평균"), "Owned stock detail shows 내 평균 strip");
ok(!elements.get("play-chart-svg").innerHTML.includes("ch-badge"), "Play chart omits 매수/매도 trade marker badges after order");

// Close detail -> verify returning to 전체종목 & switching to 첫 화면 shows held stock + 며칠 건너뛰기 + orderInfo uses 최종 금액
ctx.closeStockChartDetail();
ok(S.session.playSubView==="browse","Closing detail restores browse");
ok(elements.get("bottom-nav").style.display==="grid","Closing detail restores bottom nav");
ok(elements.get("detail-trade-bar").style.display === "none", "Closing detail hides #detail-trade-bar");
ctx.setPlayListTab("main");
ok(playHost.innerHTML.includes("며칠 건너뛰기"), "Stage 1 main tab supports 며칠 건너뛰기");
ok(playHost.innerHTML.includes("내 평균"), "첫 화면 내 주식 shows held stock with 내 평균");
elements.get("info-sheet").showModal = () => { elements.get("info-sheet").open = true; };
ctx.orderInfo(0);
ok(elements.get("sheet-body").innerHTML.includes("최종 금액") && !elements.get("sheet-body").innerHTML.includes("낸 돈"), "Buy order detail shows 최종 금액 instead of 낸 돈");
elements.get("info-sheet").open = false;
ctx.openKospiChartPage();
ok(S.session.playSubView === "kospi" && elements.get("hdr-detail-name").textContent.includes("코스피") && elements.get("detail-trade-bar").style.display === "none" && playHost.innerHTML.includes("봉 차트") && playHost.innerHTML.includes("선 차트") && playHost.innerHTML.includes("조회 기간") && playHost.innerHTML.includes("보조지표") && playHost.innerHTML.includes("왜 구매하기 버튼이 없나요") && !playHost.innerHTML.includes("fav-heart-btn") && !playHost.innerHTML.includes("toss-detail-tabs"), "Clicking KOSPI bar opens full-page KOSPI chart identical to stock chart without trade bar/heart/stock tabs");
ok(elements.get("play-chart-svg").innerHTML.includes("ch-dot") && !elements.get("play-chart-tip").innerHTML.includes("원"), "KOSPI chart renders via drawChart without 원 unit");
ctx.closeStockChartDetail();
ok(S.session.playSubView === "main", "Closing KOSPI chart returns cleanly to previous view");
ctx.setPlayListTab("all");

// Advance 1 day -> opens confirm modal, then confirms and triggers calendar flip!
ctx.advancePlayDay();
ok(elements.get("modal-next-day-confirm").classList.contains("open"), "advancePlayDay opens confirm modal by default");
ok(elements.get("ndc-title").textContent.includes("2일차로 넘어갈까요?"), "Confirm modal asks about next day");
ctx.confirmAdvancePlayDay();
ok(S.session.day === 2, "Day advances to 2 after confirm");
const expectedOpenD2 = ctx.getStockCandle(firstStock, 2).open;
ok(ctx.getTradePrice(firstStock, 2) === expectedOpenD2, `Stage 1 Day 2 uses opening price (${ctx.getTradePrice(firstStock, 2)} === ${expectedOpenD2})`);
ok(elements.get("day-flip-old").textContent === "1일차" && elements.get("day-flip-new").textContent === "2일차", "Day flip shows 1일차 -> 2일차");
ok(elements.get("day-flip-delta").textContent.includes("1일차에 비해") && elements.get("day-flip-total").innerHTML.includes("지금까지 총") && /class="(up|down|flat)"/.test(elements.get("day-flip-total").innerHTML), "Day flip shows 1일차에 비해 & color-coded 지금까지 총");
ctx.dismissDayFlipNow();
ok(playHost.innerHTML.includes("1일차 대비 변동"), "Day 2 renders clean 1일차 대비 변동 row");
ctx.openStockChartDetail(firstStockId);
ctx.openOrderSheet("sell");
ok(sheetBody.innerHTML.includes("판매하기") && sheetBody.innerHTML.includes("내 평균"), "Sell order sheet shows 내 평균");
// Test sell '+' button caps strictly at held quantity!
const curHeld = S.session.holdings[firstStockId].qty;
elements.get("play-qty").value = String(curHeld);
ctx.stepQty(1);
ctx.stepQty(1);
ok(parseInt(elements.get("play-qty").value, 10) === curHeld, `Sell '+' button strictly caps at held qty (${curHeld}주)`);
ctx.setPlayPct(1);
ctx.requestOrder();
ctx.executeOrder();
ok(S.session.holdings[firstStockId].qty === 0, "Sell 100% clears holding");
ok(!elements.get("detail-trade-bar").innerHTML.includes("판매하기"), "After selling all, bottom bar returns to [구매하기] only");
ctx.setDetailMainTab("mine");
ok(playHost.innerHTML.includes("판매 "+curHeld+"주") && playHost.innerHTML.includes("구매 "+buyQty+"주"),"Sold stock keeps both trades");
ctx.orderInfo(1);
ok(elements.get("sheet-body").innerHTML.includes("최종 금액") && !elements.get("sheet-body").innerHTML.includes("받은 돈"), "Sell order detail also unifies label to 최종 금액");
elements.get("info-sheet").open = false;
S.session.orderFilter="sell";
ok(!ctx.orderHistory(firstStockId).includes("구매 "+buyQty+"주"),"Filter by sale");
S.session.orderFilter="all";
ok(ctx.orderHistory().includes("주당") && ctx.orderHistory().indexOf("판매 완료")<ctx.orderHistory().indexOf("구매 완료"),"Global history newest first");
// Test skipNextDayConfirm skips BOTH confirm modal AND day-flip overlay!
S.session.skipNextDayConfirm = true;
ctx.advancePlayDay();
ok(S.session.day === 3 && !elements.get("modal-next-day-confirm").classList.contains("open") && !elements.get("day-flip-overlay").classList.contains("open"), "skipNextDayConfirm skips BOTH confirm modal and day-flip overlay cleanly");

// Stage 2 sample
ctx.closeStockChartDetail();
ctx.goNav("real");
const realHost = elements.get("real-host");
ok(realHost.innerHTML.includes("거래일을 직접 입력할 수 있어요") && realHost.innerHTML.includes("real-spot-raised"), "Real setup shows step 1/2 spotlight on 거래일 direct input");
ctx.advanceRealGuide();
ok(!realHost.innerHTML.includes("setup-stocks-input"), "No stock count control");
ok(S.appData.realGuideSeen === true && !realHost.innerHTML.includes("sc1-spot-mask"), "Real setup finishes spotlight and marks realGuideSeen=true");
ctx.setRealSetup("stockCount", 30);
ctx.startStage2Round(0);
ok(S.session.kind==="stage2" && S.session.stocks.length===50 && new Set(S.session.stocks.map(x=>x.sector)).size===18,"50 stocks in 18 sectors");
const names=S.session.stocks.map(x=>x.name);
ok(new Set(names).size===50,"Unique aliases");
ctx.resumeSavedPlay("stage2");
ok(JSON.stringify(names)===JSON.stringify(S.session.stocks.map(x=>x.name)),"Stable aliases");
ctx.visitMarket("browse");
const renderedRowsInitial = (playHost.innerHTML.match(/class="toss-stock-row/g) || []).length;
ok(renderedRowsInitial === 10 && playHost.innerHTML.includes("더보기 (남은 40개 종목 모두 보기)"), `Stage 2 caps initial list to 10 stocks (got ${renderedRowsInitial}) and renders [더보기] button`);
ctx.expandAllPlayStocks();
const renderedRowsExpanded = (ctx.renderPlayStocksGridHtml().match(/class="toss-stock-row/g) || []).length;
ok(renderedRowsExpanded === 50 && ctx.renderPlayStocksMoreBtnHtml() === "", `Clicking [더보기] expands all 50 stocks (got ${renderedRowsExpanded})`);
S.session.skipNextDayConfirm = true;
ctx.advancePlayDay();
ctx.visitMarket("browse");
const renderedRowsNextTurn = (playHost.innerHTML.match(/class="toss-stock-row/g) || []).length;
ok(S.session.day === 2 && renderedRowsNextTurn === 10 && S.session.stocksExpanded === false && playHost.innerHTML.includes("더보기 (남은 40개 종목 모두 보기)"), `Advancing to next turn resets stock list back to 10 (got ${renderedRowsNextTurn}) + [더보기]`);
const s2First = S.session.stocks[0];
ok(ctx.getTradePrice(s2First, 1) === ctx.getStockCandle(s2First, 1).open, "Stage 2 uses today's opening price");
ok(playHost.innerHTML.includes('id="play-stock-search"') && playHost.innerHTML.includes("sector-chips"), "Stage 2 (50 stocks) shows search bar & sector chips");
ctx.setPlayListTab("main");
ok(playHost.innerHTML.includes("며칠 건너뛰기"), "Stage 2 main tab shows 며칠 건너뛰기");
ctx.openSkipDaysModal();
ok(!elements.get("skip-quick-row").innerHTML.includes("disabled"), "Skip-days preset chips (including 20일) are never disabled when remaining < 20");
ctx.pickQuickSkipDays(20);
ok(elements.get("skip-days-input").value === String(S.session.maxDays - S.session.day), "Picking 20일 when remaining is smaller clamps to max remaining days");
elements.get("skip-days-input").value = "99";
ctx.syncSkipDaysCTA();
ok(elements.get("skip-days-input").value === String(S.session.maxDays - S.session.day), "Typing over-limit days clamps input to max remaining days");
ctx.closeModal("modal-skip-days");
ctx.setPlayListTab("all");
ctx.openStockChartDetail(s2First.id);
ctx.setDetailMainTab("fin");
ok(playHost.innerHTML.includes("4분기 전") && playHost.innerHTML.includes("최근") && !playHost.innerHTML.includes("19년 9월"), "Stage 2 (blind mode) masks exact quarter years on X-axis");
ctx.closeStockChartDetail();
S.session.day=S.session.maxDays;
ctx.executeAdvancePlayDay();
ok(ctx.reviewDay() && S.session.active,"read only review");
ctx.openStockChartDetail(s2First.id);
ok(!elements.get("detail-trade-bar").innerHTML.includes("구매하기"),"review has no trade buttons");
ctx.advancePlayDay();
ok(S.appData.realHistory.length === 1 && S.appData.realHistory[0].habitReport.axes.length === 5, "Stage 2 generates 5-axis habit report");

// Home dynamic recommendation check
ctx.updateHeaderAndHome();
ok(elements.get("home-tut-promo-card").style.display === "none", "Home hides duplicate 처음 사용법 card after tutorialDone");
ok(elements.get("home-rec-btn").textContent.includes("배워보기"), "Home dynamic CTA recommends next step");

// 6. Test merged 심화학습 (deep_course: 깊이 배우기 7주제 + 첫 거래 준비 5장 + 차트 연동 + PBR/PSR 용어) & Help FAQ
ctx.goNav("deep");
const deepHost = elements.get("deep-host");
ok(deepHost.innerHTML.includes("깊이 배우기") && deepHost.innerHTML.includes("첫 거래 준비"), "심화학습 renders 2-tab deep_course (깊이 배우기 + 첫 거래 준비)");
ok(S.DC_TOPICS.length === 8, `All 8 deep_course topics loaded (got ${S.DC_TOPICS.length})`);
ctx.openFirstTrade();
ok(S.dcState.topic===8 && S.DC_TOPICS[0].chapters.length===10,"10 first trade lessons");
for(const t of S.DC_TOPICS) ok(vm.runInContext("dcRanked(DC_TOPICS.find(t=>t.id==="+t.id+")).every((r,i,a)=>r.stars>0 && (!i || a[i-1].stars>=r.stars))",ctx),"rank "+t.id);
ctx.dcOpenChapter(7, 2, 1);
ok(deepHost.innerHTML.includes("dc-line") || deepHost.innerHTML.includes("이동평균선"), "Topic 7 chart chapter opens and renders live drawChart cleanly");
ok(S.HELP_GLOSSARY.some((g) => g.id === "pbr") && S.HELP_GLOSSARY.some((g) => g.id === "psr"), "pbr & psr glossary terms added to data.js");
ctx.setThemeMode("dark");
ok(ctx.document.documentElement.dataset.theme === "dark" && ctx.getChartTheme().ink === "#F9FAFB", "Dark mode switches chart theme dynamically");
ctx.setThemeMode("light");
ctx.openHelpPopup();
ok(elements.get("help-faq-list").innerHTML.includes("help-faq-item") && !elements.get("help-faq-list").innerHTML.includes("심화학습 6코스"), "Help FAQ renders cleanly without legacy 심화학습 6코스 text");

// 7. Test experienced user flow skips tutorial and navigates directly to practice/real
ctx.openExperiencedStartChoice();
ctx.startFromExperiencedChoice("practice");
ok(S.appData.tutorialDone === true && S.appData.welcomeSeen === true, "Experienced choice marks tutorial skipped/done");
ok(elements.get("screen-practice").classList.contains("active"), "Experienced choice (practice) navigates to 배워보기");
ctx.startFromExperiencedChoice("real");
ok(elements.get("screen-real").classList.contains("active"), "Experienced choice (real) navigates to 실전");

// 8. Test PC collapsible left sidebar + persistence + multi-width chart & v22 long-press integrity
const dcCssSrc = fs.readFileSync(path.join(ROOT, "deep_course.css"), "utf8");
ok(html.includes('id="btn-sidebar-toggle"') && html.includes("sidebar-nav-head") && !html.includes("sidebar-close-mini"), "index.html includes PC sidebar toggle button and omits duplicate « button");
ok((css.match(/\{/g) || []).length === (css.match(/\}/g) || []).length, "styles.css curly braces are 100% balanced");
ok((dcCssSrc.match(/\{/g) || []).length === (dcCssSrc.match(/\}/g) || []).length, "deep_course.css curly braces are 100% balanced");
ok(S.appData.sidebarCollapsed === false && !ctx.document.body.classList.contains("sidebar-collapsed"), "PC sidebar starts expanded by default");
ctx.toggleDesktopSidebar();
ok(S.appData.sidebarCollapsed === true && ctx.document.body.classList.contains("sidebar-collapsed"), "toggleDesktopSidebar collapses sidebar & adds body.sidebar-collapsed");
ok(elements.get("btn-sidebar-toggle").getAttribute("aria-expanded") === "false" && elements.get("btn-sidebar-toggle").classList.contains("is-collapsed") && elements.get("sidebar-toggle-label").textContent === "메뉴 열기", "Collapsed sidebar button updates aria-expanded='false', .is-collapsed, and label '메뉴 열기'");
const reloadedStore = ctx.loadStore();
ok(reloadedStore.sidebarCollapsed === true, "sidebarCollapsed state persists cleanly in localStorage");
ctx.toggleDesktopSidebar();
ok(S.appData.sidebarCollapsed === false && !ctx.document.body.classList.contains("sidebar-collapsed") && elements.get("btn-sidebar-toggle").getAttribute("aria-expanded") === "true" && elements.get("sidebar-toggle-label").textContent === "메뉴 접기", "Second toggleDesktopSidebar re-expands sidebar & restores label '메뉴 접기'");

// Verify v22 mobile long-press chart functions & multi-width chart rendering remain 100% intact
ok(["HOLD_MS", "HOLD_SLOP", "_holdArm", "_holdShow", "_holdPaint", "_holdPlace", "_holdClear", "_fromTouch"].every((k) => appJs.includes(k)), "v22 long-press chart functions remain 100% intact");
ok(css.includes(".chart-hold") && css.includes("-webkit-touch-callout: none"), "v22 .chart-hold and touch-callout CSS remain 100% intact");
ctx.startStage1Scenario(1);
const testStock = S.session.stocks[0];
ctx.openStockChartDetail(testStock.id);
const chartSvgEl = elements.get("play-chart-svg");
for (const w of [360, 760, 1280]) {
  chartSvgEl.clientWidth = w;
  ctx.renderPlayChartSVG(testStock);
  ok(chartSvgEl.innerHTML.includes("ch-dot") && chartSvgEl.innerHTML.length > 500, `Chart renders cleanly at ${w}px width with v22 ch-dot marker`);
}
// Regression checks for the read-only morning and all learning pages.
for(const topic of S.DC_TOPICS){
 for(let i=0;i<topic.chapters.length;i++){
  const chapter=topic.chapters[i];
  for(let j=0;j<chapter.pages.length;j++) ctx.dcOpenChapter(topic.id,i+1,j);
  ok(deepHost.innerHTML.includes(chapter.title),"render every page "+topic.id+"-"+(i+1));
 }
}
for (const sc of S.STAGE1_SCENARIOS) {
 ctx.startStage1Scenario(sc.num);
 S.session.day=S.session.maxDays;
 S.session.skipNextDayConfirm=true;
 const st=S.session.stocks[0];
 ctx.openStockChartDetail(st.id);
 ctx.openOrderSheet("buy");
 elements.get("play-qty").value="2";ctx.requestOrder();ctx.executeOrder();
 ctx.openOrderSheet("sell");
 elements.get("play-qty").value="1";ctx.requestOrder();ctx.executeOrder();
 const balance=S.session.cash;
 ctx.executeAdvancePlayDay();
 ok(ctx.reviewDay() && playHost.innerHTML.includes("마지막 날 판매한 주식") && playHost.innerHTML.includes("전체종목") && !playHost.innerHTML.includes("종목 보기"),"review "+sc.num);
 ctx.openOrderSheet("buy");ctx.requestOrder();ctx.executeOrder();ctx.executeAdvancePlayDay();
 ok(S.session.cash===balance && S.session.tradeLog.length===2 && S.session.day===sc.days+1,"review blocks new orders "+sc.num);
 ok(ctx.getPortfolioTotal()===balance+st.candles.at(-1).open,"review mark to open "+sc.num);
 ctx.resumeSavedPlay("stage1",sc.num);
 ok(ctx.reviewDay()&&S.session.tradeLog.length===2,"review persists "+sc.num);
 ctx.advancePlayDay();
 ok(!S.session.active && S.appData.completedScenarios.includes(sc.num),"finish "+sc.num);
}
ok(vm.runInContext("calcFee(1000000)===150 && calcTax(1000000)===2000",ctx),"sample costs");
ok(!html.includes("완료 현황"),"no mandatory progress");
ok(ctx.escapeSearch("<회사>")==="&lt;회사&gt;","search text is literal");
console.log(`VERIFY_6CHA SUMMARY: ${pass} PASS / ${fail} FAIL`);
if (fail > 0) process.exit(1);
