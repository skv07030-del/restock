// 심화학습 [깊이 배우기] 화면: [깊이 배우기] 주제 7개 32장 + [첫 거래 준비] 5장 → 설명 쪽들(글, 화면에서 보기) → 정리 → 확인 문제(선택)
// 쪽 수는 챕터마다 달라요. 순서: pages[0..n-1] → 정리(n번) → 확인 문제(n+1번)
// 종합 문제(case)는 주제의 마지막 장 다음 번호를 써요
// 내용은 deep_course_data.js, 모양은 deep_course.css
// app.js의 renderDeepLearnScreen()이 dcRenderInto(host)를 먼저 불러요.

const dcState = {
  topic: null,         // 주제 번호
  ch: null,            // 챕터 번호 (1~)
  screen: 0,           // 몇 번째 쪽인지
  spot: 0,             // '화면에서 보기' 쪽에서 몇 번째로 비추는 중인지
  hint: "",
  picked: null,
  qi: 0,               // 풀고 있는 문제 (0부터)
  tap: 0,              // 보조지표 켜기 연습에서 몇 번째 누르기인지
  pressed: false,      // 켜기·끄기 연습을 끝냈는지
  judge: null,         // 종합 문제에서 고른 판단
  why: [],             // 종합 문제에서 고른 이유들
  back: null,          // 투자 중에 사용법을 보러 왔을 때 돌아갈 곳
};

const dcId = (t, c) => `${t}-${c}`;
const dcTopic = () => DC_TOPICS.find((t) => t.id === dcState.topic);
const dcChapter = () => { const t = dcTopic(); return t ? t.chapters[dcState.ch - 1] : null; };
const dcSumNo = (ch) => ch.pages.length;            // 정리 화면 번호
const dcQuizNo = (ch) => ch.pages.length + 1;       // 확인 문제 화면 번호
const dcPage = () => { const ch = dcChapter(); return ch ? ch.pages[dcState.screen] : null; };
const dcLook = () => { const p = dcPage(); return p ? p.look : null; };
const dcSpot = () => { const l = dcLook(); return l ? l.spots[dcState.spot] : null; };
// v19에서 장 번호가 바뀐 곳: 보조지표는 앞에 봉 차트가 들어와 한 장씩 밀렸고, 배당은 공시 5장으로, 소문은 5장으로 옮겼어요
function dcMoveOld(d) {
  const mv = (t, c) => t === 7 ? [7, c + 1] : t === 8 && c === 5 ? [4, 5] : t === 8 && c === 6 ? [8, 5] : [t, c];
  const ids = (list) => [...new Set(list.map((id) => mv(...id.split("-").map(Number)).join("-")))];
  d.done = ids(d.done);
  d.quiz = ids(d.quiz);
  if (d.last) [d.last.t, d.last.c] = mv(d.last.t, d.last.c);
  d.v = 19;
}
function dcStore() {
  if (!appData.deepCourse || !Array.isArray(appData.deepCourse.done)) appData.deepCourse = { done: [], last: null };
  if (!Array.isArray(appData.deepCourse.quiz)) appData.deepCourse.quiz = [];   // 문제까지 푼 장
  if (appData.deepCourse.v !== 19) dcMoveOld(appData.deepCourse);
  return appData.deepCourse;
}
const dcIsDone = (t, c) => dcStore().done.includes(dcId(t, c));
const dcQuizDone = (id) => dcStore().quiz.includes(id);
const dcCase = () => { const t = dcTopic(); return t && t.case && dcState.ch === t.chapters.length + 1 ? t.case : null; };
// 별은 기관의 평점이 아니라 연습에서 먼저 확인할 순서다. 저장 키는 원래 장 번호로 유지한다.
const dcRanks = {
  8:[3,3,3,3,3,2,2,2,2,2], 1:[2,2,2,2], 2:[2,2,2,3],
  3:[1,1,1,2], 4:[2,1,1,2,2], 5:[1,1,1,1], 6:[3,3,3,3], 7:[2,1,1,1,1,1,1]
};
const dcTopicRanks = {1:2,2:2,3:1,4:2,5:1,6:3,7:1,8:3};
const dcRanked = t=>t.chapters.map((c,i)=>({c,i,stars:dcRanks[t.id][i]})).sort((a,b)=>b.stars-a.stars);
const dcPriority = n=>`<span class="priority" role="img" aria-label="별 ${n}개, ${["","더 알아봐요","기초 이해","먼저 배워요"][n]}">${"★".repeat(n)} ${["","더 알아봐요","기초 이해","먼저 배워요"][n]}</span>`;
const priorityGuide = `<details class="priority-guide"><summary>별은 어떤 순서로 보면 좋을까요?</summary>
<p>★★★ 먼저 배워요. 주문 실수, 빚, 사기, 큰 손실을 피하는 데 바로 쓰여요.</p>
<p>★★ 기초 이해. 회사와 생활비에 어떤 영향이 있는지 살펴봐요.</p>
<p>★ 더 알아봐요. 특정 업종이나 지표를 더 깊이 공부할 때 봐요.</p>
<p>금융위원회의 연령별 교육 방향과 투자자 교육 자료를 참고해 주식마당이 정한 추천 순서예요. 원하는 내용부터 봐도 돼요.</p></details>`;
const dcNextTopic = t=>t.id===8 ? dcLearn()[0] : dcLearn()[dcLearn().indexOf(t)+1];
const dcLen = (topic) => topic.chapters.length + (topic.case ? 1 : 0);
const dcNameOf = (topic, c) => topic.chapters[c - 1] ? topic.chapters[c - 1].title : "종합 문제";
const dcDoneCount = (topic) => Array.from({ length: dcLen(topic) }, (_, i) => i + 1).filter((c) => dcIsDone(topic.id, c)).length;

function dcRefresh(toTop = true) {
  stopTTS();
  renderDeepLearnScreen();
  syncRoute();
  if(toTop) focusPage(document.getElementById("deep-host"));
  if (toTop) window.scrollTo({ top: 0, behavior: "instant" });
  dcPlaceSpot();
}
function dcOpenTopic(id) { dcState.topic = id; dcState.ch = null; playSfx("tick"); dcRefresh(); }
// [첫 거래 준비] 탭. 주제 하나(8번)를 탭으로 따로 보여줘요
const DC_FIRST = 8;
const dcFirst = () => DC_TOPICS.find((x) => x.id === DC_FIRST);
const dcLearn = () => DC_TOPICS.filter((x) => x.id !== DC_FIRST).sort((a,b)=>dcTopicRanks[b.id]-dcTopicRanks[a.id]);
const dcFirstDone = () => dcDoneCount(dcFirst()) === dcLen(dcFirst());
function openFirstTrade() {   // 홈·도움말에서 바로 가기
  goNav("deep");
  if (!isStage2Unlocked()) return;   // 로그인 전이면 로그인 안내만 나와요
  dcOpenTopic(DC_FIRST);
}
const dcTotals = (list = DC_TOPICS) => ({ all: list.reduce((a, t) => a + dcLen(t), 0), done: list.reduce((a, t) => a + dcDoneCount(t), 0) });
function dcCloseTopic() { dcState.topic = null; dcState.ch = null; playSfx("tick"); dcRefresh(); }

function dcOpenChapter(t, c, screen = 0) {
  if (!isStage2Unlocked()) { goNav("deep"); return; }
  Object.assign(dcState, { topic: t, ch: c, screen: 0, spot: 0, hint: "", picked: null, qi: 0, tap: 0, pressed: false, judge: null, why: [] });
  const ch = dcChapter();
  if (!ch && !dcCase()) { dcOpenTopic(t); showScreen("deep", "deep"); return; }   // 예전 기록에 남은, 지금은 없는 장
  dcState.screen = Math.max(0, Math.min(ch ? dcQuizNo(ch) : 4, screen || 0));   // 예전에 저장된 자리가 지금 쪽 수보다 클 수도 있어요
  dcSaveSpot();
  playSfx("tick");
  renderDeepLearnScreen();
  showScreen("deep", "deep");
  dcPlaceSpot();
}
const dcOpenQuiz = (t, c) => dcOpenChapter(t, c, 99);   // 목록에서 문제만 풀 때 (맨 끝 화면)
function dcSaveSpot() {
  const cs = dcCase(), ch = dcChapter();
  const s = cs ? Math.min(dcState.screen, 1) : dcState.screen;   // 종합 문제는 고른 답이 남지 않으니 자료부터 다시
  dcStore()[dcState.topic === DC_FIRST ? "lastFirst" : "last"] = dcState.screen >= (cs ? 4 : dcSumNo(ch)) ? null : { t: dcState.topic, c: dcState.ch, s };
  saveStore();
}

function dcGo(delta) {
  const ch = dcChapter(), cs = dcCase();
  if (!ch && !cs) return;
  playSfx("tick");
  dcState.hint = "";
  if (cs) dcGoCase(cs, delta); else dcGoChapter(ch, delta);
}
function dcMarkDone() {
  const id = dcId(dcState.topic, dcState.ch);
  if (!dcStore().done.includes(id)) dcStore().done.push(id);
  playSfx("win");
}
// 되돌아온 연습은 이미 끝낸 모습으로 보여줘요
function dcSetSpot(i, finished) { Object.assign(dcState, { spot: i, tap: 0, pressed: finished, hint: "" }); }
function dcGoChapter(ch, delta) {
  const s = dcState, look = dcLook();
  if (look) {   // 한 쪽 안에서 여러 곳을 차례로 비춰요
    const next = s.spot + delta;
    if (next >= 0 && next < look.spots.length) { dcSetSpot(next, delta < 0); dcRefresh(false); return; }
  }
  if (s.screen === dcQuizNo(ch) && s.qi + delta >= 0) {
    s.qi += delta;
    s.picked = delta > 0 ? null : ch.quiz[s.qi].a;
    if (s.qi === ch.quiz.length) {
      const q = dcStore().quiz, id = dcId(s.topic, s.ch);
      if (!q.includes(id)) q.push(id);
      saveStore();
      playSfx("win");
    }
    dcRefresh();
    return;
  }
  if (s.screen === 0 && delta < 0) { dcOpenTopic(s.topic); return; }
  s.screen = Math.max(0, Math.min(dcQuizNo(ch), s.screen + delta));
  if (s.screen === dcQuizNo(ch)) { s.qi = 0; s.picked = null; }
  const now = dcLook();
  if (now) dcSetSpot(delta > 0 ? 0 : now.spots.length - 1, delta < 0);
  if (s.screen === dcSumNo(ch) && delta > 0) dcMarkDone();   // 정리까지 보면 완료. 문제는 풀고 싶을 때만
  dcSaveSpot();
  dcRefresh();
}
function dcGoCase(cs, delta) {
  const s = dcState, last = cs.tabs.length - 1;
  if (s.screen === 1 && s.spot + delta >= 0 && s.spot + delta <= last) { s.spot += delta; dcRefresh(); return; }
  if (s.screen === 0 && delta < 0) { dcOpenTopic(s.topic); return; }
  s.screen = Math.max(0, Math.min(4, s.screen + delta));
  if (s.screen === 1) s.spot = delta > 0 ? 0 : last;
  if (s.screen === 4 && delta > 0) dcMarkDone();
  dcSaveSpot();
  dcRefresh();
}
// 문제는 언제든 그만둘 수 있어요. 정리 화면으로 돌아가요
function dcStopQuiz() { dcState.screen = dcSumNo(dcChapter()); dcState.qi = 0; dcState.picked = null; playSfx("tick"); dcRefresh(); }
function dcAnswer(i) {
  const qz = dcChapter().quiz[dcState.qi];
  if (dcState.picked === qz.a) return;
  dcState.picked = i;
  playSfx(i === qz.a ? "win" : "tick");
  dcRefresh(false);
  const fb = document.querySelector(".dc-fb");
  if (fb) fb.scrollIntoView({ block: "center", behavior: "smooth" });
}

/* ---------- 글 ---------- */
// [[금리]]처럼 적으면 누르면 뜻이 나오는 ! 단어가 돼요. 단어와 이름이 다른 용어는 [[물가|inflation]]
const DC_TERM = { 금리: "interest", 환율: "fx", 영업이익: "opprofit", 부채비율: "debtratio", PER: "per", ROE: "roe" };
const dcText = (h) => String(h).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, w, id) => termLink(id || DC_TERM[w], w));

/* ---------- 그림 부품 ---------- */
const dcTable = (sc) => `
  ${sc.title ? `<div class="dc-scene-title">${sc.title}</div>` : ""}
  <div class="dc-rows num">${sc.rows.map(([k, l, v, c]) => `<div class="dc-row" data-k="${k}"><span>${l}</span><strong class="${c || ""}">${v}</strong></div>`).join("")}</div>`;

// 실제 종목 화면의 [차트·뉴스·종목정보·공시] 탭과 같은 이름, 같은 모양
const dcTabs = (on) => `<div class="toss-detail-tabs" aria-hidden="true">${[["chart", "차트"], ["news", "뉴스"], ["mine","내 주식"], ["fin", "종목정보"], ["disc", "공시"]]
  .map(([k, l]) => `<span class="toss-detail-tab ${k === on ? "on" : ""}">${l}</span>`).join("")}</div>`;
const dcFin = (sc) => `
  <div class="dc-tabcard">${dcTabs("fin")}
    <div class="detail-info-body dc-rows num">${sc.rows.map(([k, l, v]) => `<div class="dc-row" data-k="${k}"><span>${l}</span><strong>${v}</strong></div>`).join("")}</div>
  </div>`;
const dcInfo = (sc) => `
  <div class="dc-tabcard">${dcTabs(sc.tab)}
    <div class="detail-info-body"><div class="info-acc-list">${sc.items.map((n) => `
      <div class="info-acc-item" data-k="${n.k}"><div class="info-acc-head"><div class="info-acc-main">
        <div class="info-acc-meta"><span class="info-acc-date">${n.date}</span>${n.tag ? `<span class="info-acc-tag">${n.tag}</span>` : ""}</div>
        <div class="info-acc-title">${n.title}</div><div class="info-acc-sum">${n.sum}</div>
      </div></div></div>`).join("")}</div></div>
  </div>`;

function dcBars(sc) {
  return sc.sets.map((set) => {
    const vals = set.items.map((x) => x[1]);
    const max = Math.max(...vals, 0), min = Math.min(...vals, 0), H = 96, span = max - min || 1;
    const up = (max / span) * H, dn = H - up;
    return `<div class="dc-barset" data-k="${set.k}">
      <div class="dc-scene-title">${set.title}${set.unit === "조" ? " (조 원)" : set.unit === "억" ? " (억 원)" : ""}</div>
      <div class="dc-bars num">${set.items.map(([l, v], i) => {
        const h = Math.max(3, (Math.abs(v) / span) * H);
        const key = set.ks && set.ks[i];
        const val = v.toLocaleString("ko-KR") + (set.unit === "%" ? "%" : "");
        return `<div class="dc-bar" ${key ? `data-k="${key}"` : ""}>
          <div class="dc-bar-up" style="height:${up + 24}px">${v >= 0 ? `<b>${val}</b><i style="height:${h}px"></i>` : ""}</div>
          ${min < 0 ? `<div class="dc-bar-dn" style="height:${dn + 24}px">${v < 0 ? `<i style="height:${h}px"></i><b>${val.replace("-", "−")}</b>` : ""}</div>` : ""}
          <span>${l}</span></div>`;
      }).join("")}</div></div>`;
  }).join("");
}

function dcWeight(sc) {
  return `<div class="dc-weight" ${sc.k ? `data-k="${sc.k}"` : ""}>
    <div class="dc-scene-title">${sc.title}</div>
    ${sc.items.map(([n, p, cls, k]) => `<div class="dc-w-row num" ${k ? `data-k="${k}"` : ""}><span>${n}</span><div class="dc-w-track"><i class="${cls}" style="width:${p}%"></i></div><b>${p}%</b></div>`).join("")}
    ${sc.foot ? `<div class="dc-w-foot num">${sc.foot}</div>` : ""}
  </div>`;
}

function dcScene(sc) {
  if (sc.type === "stack") return sc.parts.map((p) => `<div class="dc-part">${dcScene(p)}</div>`).join("");
  return { ind: dcIndChart, table: dcTable, fin: dcFin, info: dcInfo, bars: dcBars, weight: dcWeight, app: dcApp, candle: dcCandle }[sc.type](sc);
}

function dcPizza(n, label) {
  const p = (i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return `${(60 + 50 * Math.cos(a)).toFixed(1)} ${(60 + 50 * Math.sin(a)).toFixed(1)}`; };
  return `<div class="dc-pizza"><svg viewBox="0 0 120 120" aria-hidden="true">${Array.from({ length: n }, (_, i) =>
    `<path d="M60 60 L${p(i)} A50 50 0 0 1 ${p(i + 1)} Z" fill="${i === 0 ? "#d9822b" : "#fbe6c4"}" stroke="#8a5a1f" stroke-width="2"/>`).join("")}</svg><span>${label}</span></div>`;
}
function dcPic(pic) {
  if (pic.type === "flow") return `<div class="dc-flow">${pic.items.map(([e, t]) => `<div class="dc-flow-box"><em aria-hidden="true">${e}</em><span>${t}</span></div>`).join(`<div class="dc-flow-arr" aria-hidden="true">↓</div>`)}</div>`;
  if (pic.type === "pair") return `<div class="dc-pair">${pic.items.map(([e, t, s, c]) => `<div class="dc-pair-box ${c}"><em aria-hidden="true">${e}</em><strong>${t}</strong><span>${s}</span></div>`).join("")}</div>`;
  if (pic.type === "calc") return `<div class="dc-calc num">${pic.parts.map(([a, b]) => b ? `<div class="dc-calc-box"><span>${a}</span><strong>${b}</strong></div>` : `<div class="dc-calc-op">${a}</div>`).join("")}</div>`;
  if (pic.type === "pizza") return `<div class="dc-pizzas">${dcPizza(...pic.items[0])}<div class="dc-pizza-arr" aria-hidden="true">→</div>${dcPizza(...pic.items[1])}</div><p class="dc-pic-note">진한 조각이 내 몫이에요</p>`;
  if (pic.type === "time") return `<div class="dc-time num" role="img" aria-label="아침 8시부터 9시 이른 아침, 오전 9시부터 오후 3시 30분 정규장, 저녁 8시까지 저녁 거래">
    <div class="dc-time-bar"><i>아침</i><i class="main">정규장</i><i>저녁</i></div>
    <div class="dc-time-num"><span>8시</span><b>오전 9시</b><b>오후 3시 30분</b><span>8시</span></div></div>`;
  if (pic.type === "gauge") return `<div class="dc-gauge num" role="img" aria-label="0에서 30까지는 침체, 70에서 100까지는 과열">
    <div class="dc-gauge-bar"><i class="cold">침체</i><i class="mid">보통</i><i class="hot">과열</i></div>
    <div class="dc-gauge-num"><span>0</span><span style="left:30%">30</span><span style="left:50%">50</span><span style="left:70%">70</span><span>100</span></div></div>`;
  return `<div class="dc-pic-table">${dcTable(pic)}</div>`;
}

/* ---------- 보조지표 차트 ---------- */
// 배워보기·실전 차트와 같은 그림이에요. app.js의 drawChart 하나로 그려서, 그쪽 모양을 바꾸면 여기도 같이 바뀌어요.
const DC_IND_NAME = { ma: "이동평균선", rsi: "RSI", bb: "볼린저밴드", vp: "매물대", obv: "OBV" };
const DC_SHOW = 75;   // 화면에 보이는 거래일 수 (앞의 100일은 지표 계산용)
const dcIndCache = {};
function dcIndData(key) {
  if (!dcIndCache[key]) {
    const d = DC_IND[key], cd = d.c.map((v, i) => ({ close: v * d.u, open: d.o[i] * d.u, high: d.h[i] * d.u, low: d.l[i] * d.u, vol: d.v[i] * d.vu }));
    dcIndCache[key] = { cd, ic: calcPlayIndicators(cd) };
  }
  return dcIndCache[key];
}
// set: { ma: [20, 60], vp, bb, obv, rsi } / sc.marks: [{ k, at: [처음, 끝], pane }] 스포트라이트로 비출 구간
function dcIndChart(sc) {
  const all = dcIndData(sc.px), cd = sc.cut ? all.cd.slice(0, -sc.cut) : all.cd, ic = sc.cut ? calcPlayIndicators(cd) : all.ic;   // cut: 뒤쪽 며칠을 빼고 그리기
  const set = sc.set || {}, n = cd.length, show = sc.show || DC_SHOW, s0 = n - show, last = n - 1;
  const host = document.getElementById("deep-host"), W = Math.max(290, Math.min(760, Math.round((host ? host.clientWidth : 420) - 15)));   // 모바일~폴더블·PC 화면 폭에 맞춰 자동 확장
  // 차트 안 왼쪽 위: 켜 둔 지표의 이름 (실전 차트와 같은 줄)
  const rows = [];
  if ((set.ma || []).length) rows.push(indNameRow(DC_IND_NAME.ma, indMaNums(set.ma)));
  if (set.bb) rows.push(indNameRow(DC_IND_NAME.bb, IND_BB_NAMES));
  if (set.vp) rows.push(indNameRow(DC_IND_NAME.vp));
  const legend = rows.length ? `<div class="ind-legend num">${rows.join("")}</div>` : "";
  let top = 0;   // 글자 높이를 미리 재서, 그만큼 봉을 아래로 내려요
  if (legend && host) {
    const t = document.createElement("div");
    t.innerHTML = `<div class="dc"><div class="dc-scene chart"><div class="chart-in">${legend}</div></div></div>`;
    t.style.cssText = "visibility:hidden;height:0;overflow:hidden";
    host.appendChild(t);
    top = indLegendTop(t.querySelector(".ind-legend")) + 6;
    t.remove();
  }
  const g = drawChart({
    id: `dcch-${sc.px}${sc.cut || ""}`, top, W, cs: cd, ic, set, from: s0, cnt: show, space: 1.5, now: cd[last].close, prev: cd[last - 1].close,
    day: (i) => i - last, label: (i) => (i === last ? "오늘" : `${last - i}일 전`), labelGap: 74, volText: `오늘 ${indShares(cd[last].vol)}주`,
  });
  // 스포트라이트로 비출 자리
  let k = "";
  if (g.poc) k += `<rect data-k="band" x="${g.L}" y="${g.poc[0]}" width="${g.R - g.L}" height="${g.poc[1]}" fill="none"/>`;
  if (g.pane) k += `<rect data-k="pane" x="${g.L}" y="${g.pane[0]}" width="${W - g.L - 2}" height="${g.pane[1] - g.pane[0]}" fill="none"/>`;
  (sc.marks || []).forEach((m) => {   // 주가부터 아래 지표까지 세로로
    const a = g.X(s0 + m.at[0]) - 8, z = g.X(s0 + m.at[1]) + 8, w = Math.max(sc.show ? 0 : 56, z - a), l = Math.max(g.L, Math.min(g.R - w, (a + z) / 2 - w / 2));
    const yt = m.pane ? g.pane[0] : g.T - 28, yb = m.price || !g.pane ? g.PB + 24 : g.pane[1];
    k += `<rect data-k="${m.k}" x="${l}" y="${yt}" width="${w}" height="${yb - yt}" fill="none"/>`;
  });
  return `<div class="chart-in">${legend}
    <svg class="dc-line" viewBox="0 0 ${W} ${g.H}" role="img" aria-label="${sc.alt || "주가 그래프"}">${g.svg}${k}</svg></div>`;
}

/* ---------- 보조지표 켜기·끄기 연습 ---------- */
// 실전 종목 화면과 같은 모양과 순서예요. 켜기: 보조지표 → 체크 → 창 닫기. 끄기도 같은 순서로, 체크만 없애요.
// 실전에 저장된 설정은 건드리지 않아요.
const dcSimSteps = (kind) => ["ind", ...(kind === "ma" ? ["ma", "ma60", "ma5"] : [kind]), "close"];
const dcSimNow = () => { const sp = dcSpot(); return !sp || !sp.press ? [] : DC_ORD_STEPS[sp.press] || dcSimSteps(dcLook().sim); };
const hasJong = (w) => (w.charCodeAt(w.length - 1) - 0xac00) % 28 > 0;
const dcEul = (k) => `<b>[${DC_IND_NAME[k]}]</b>${/[A-Z]$/.test(DC_IND_NAME[k]) || !hasJong(DC_IND_NAME[k]) ? "를" : "을"}`;
function dcSimText() {
  if (dcLook().sim === "order") return dcOrderText();
  const kind = dcLook().sim, k = dcSimNow()[dcState.tap], off = dcSpot().press === "off";
  if (dcState.pressed) return off ? "잘하셨어요! 차트가 처음처럼 깨끗해졌어요. 다시 보고 싶을 때 또 켜면 돼요." : "잘하셨어요! 실전 차트에서도 똑같이 켜면 돼요.";
  return {
    ind: off ? `다 봤으면 꺼 볼게요. 켤 때처럼 <b>[보조지표]</b>를 눌러 보세요.` : "차트 오른쪽 위에 있는 <b>[보조지표]</b>를 눌러 보세요. 지표 목록이 열려요.",
    ma60: "<b>[60일]</b>을 눌러 체크해 보세요. 차트에 주황 선이 생겨요.",
    ma5: "안 쓰는 선은 끌 수 있어요. <b>[5일]</b>을 눌러 체크를 없애 보세요.",
    close: "다 골랐으면 <b>[다 골랐어요]</b>를 눌러 보세요. 목록이 닫히고 차트가 보여요.",
  }[k] || (off ? `${dcEul(k)} 한 번 더 눌러 체크를 없애 보세요.` : `목록에서 ${dcEul(k)} 눌러 체크해 보세요.`);
}
function dcSimTap(k) {
  const steps = dcSimNow();
  if (dcState.pressed || !steps.length) return;
  if (k !== steps[dcState.tap]) { dcState.hint = "거기는 아니에요. 노란 테두리 안을 눌러 보세요."; playSfx("tick"); dcRefresh(false); return; }
  dcState.hint = "";
  dcState.tap++;
  dcState.pressed = dcState.tap >= steps.length;
  playSfx(dcState.pressed ? "win" : "tick");
  dcRefresh(false);
  const current=dcSimNow()[dcState.tap];
  if(current) { const el=document.querySelector(`#deep-host [data-k="${current}"]`);(el?.querySelector("input")||el)?.focus?.({preventScroll:true}); }
}
function dcSimAgain() { dcSetSpot(dcState.spot, false); playSfx("tick"); dcRefresh(false); }
function dcSim(look) {
  if (look.sim === "order") return dcOrder();
  const sc = look.scene, kind = look.sim, steps = dcSimSteps(kind), off = dcSpot().press === "off", at = dcState.pressed ? steps.length : dcState.tap;
  const did = (k) => { const i = steps.indexOf(k); return i >= 0 && at > i; };
  const isMa = kind === "ma", open = did("ind") && !did("close");
  const ma = isMa && did("ma") ? [...(did("ma5") ? [] : [5]), 20, ...(did("ma60") ? [60] : [])] : [];
  const on = { ma: isMa && did("ma"), vp: false, bb: false, obv: false, rsi: false };
  if (!isMa) on[kind] = off ? !did(kind) : did(kind);
  const cnt = Object.values(on).filter(Boolean).length;
  const box = (k, checked, inner, cls) => `<label class="${cls}" data-k="${k}" onclick="event.preventDefault();dcSimTap('${k}')"><input type="checkbox" aria-label="${DC_IND_NAME[k] || k.slice(2)+'일 이동평균선'}" ${checked ? "checked" : ""}>${inner}</label>`;
  const row = (k, note) => `<div class="ind-opt-row">${box(k, on[k], `<span>${DC_IND_NAME[k]}</span>`, "ind-opt")}${indMeanBtn("ind_" + k, note)}</div>`;
  const maRow = IND_MA_LIST.map((n) => box("ma" + n, ma.includes(n), `<i style="background:${IND_MA_COLOR[n]}"></i>${n}일`, `ind-ma ${on.ma ? "" : "off"}`)).join("");
  return `<div class="dc-sim">
    <div class="toss-detail-tabs" aria-hidden="true">${["차트", "뉴스", "내 주식", "종목정보", "공시"].map((t, i) => `<span class="toss-detail-tab ${i ? "" : "on"}">${t}</span>`).join("")}</div>
    <div class="chart-bar"><div class="chart-seg" aria-hidden="true"><span class="on">봉 차트</span><span>선 차트</span></div>
      <div class="ind-wrap"><button type="button" class="seg-btn ind-btn ${open ? "on" : ""}" data-k="ind" onclick="dcSimTap('ind')">보조지표${cnt ? ` <b class="ind-cnt">${cnt}</b>` : ""} ▾</button></div></div>
    ${open ? `<div class="ind-panel">
      ${IND_MEAN_TIP}
      <div class="ind-sec">상단 지표 <small>가격 차트 위에 겹쳐 그려요</small></div>
      ${row("ma", "평균 가격")}<div class="ind-ma-row">${maRow}</div>${row("vp", "많이 산 가격")}${row("bb", "움직이는 폭")}
      <div class="ind-sec">하단 지표 <small>거래량 아래에 따로 그려요</small></div>
      ${row("obv", "거래량 누적")}${row("rsi", "과열·침체")}
      <button type="button" class="ind-close" data-k="close" onclick="dcSimTap('close')">✓ 다 골랐어요 (창 닫기)</button></div>` : ""}
    <div data-k="chart" ${steps[at] === "close" ? `onclick="dcSimTap('close')"` : ""}>${dcIndChart({ ...sc, marks: [], set: isMa ? { ma } : on[kind] ? sc.set : {} })}</div>
    ${dcState.pressed ? `<button type="button" class="dc-again" onclick="dcSimAgain()">${off ? "다시 꺼 보기" : "처음부터 다시 켜 보기"}</button>` : ""}
  </div>`;
}

/* ---------- 증권사 앱 화면 그림 ---------- */
// 첫 거래 준비에서 쓰는 그림이에요. 특정 증권사를 따라 하지 않고 어디에나 있는 부분만 그렸어요.
const DC_APP_PART = {
  big: (k, l, v, s) => `<div class="dc-ap-big num" data-k="${k}"><span>${l}</span><strong>${v}</strong>${s ? `<small>${s}</small>` : ""}</div>`,
  tabs: (list, on) => `<div class="toss-detail-tabs" aria-hidden="true">${list.map((l, i) => `<span class="toss-detail-tab ${i === on ? "on" : ""}">${l}</span>`).join("")}</div>`,
  book: (n) => dcBook({ n, bar: true }),
  rows: (rows) => dcTable({ rows }),
  seg: (list) => `<div class="dc-ap-seg num">${list.map(([k, l, on]) => `<span class="${on ? "on" : ""}" data-k="${k}">${l}</span>`).join("")}</div>`,
  btn: (k, l, cls) => `<div class="dc-ap-btn ${cls}" data-k="${k}">${l}</div>`,
  set: (k, l, s, on) => `<div class="dc-ap-set" data-k="${k}"><div><strong>${l}</strong><small>${s}</small></div><i class="${on ? "on" : ""}" aria-label="${on ? "켜짐" : "꺼짐"}"></i></div>`,
  post: (k, who, t, s) => `<div class="dc-ap-post" data-k="${k}"><small>${who}</small><strong>${t}</strong><small>${s}</small></div>`,
  chat: (k, t) => `<div class="dc-ap-chat" data-k="${k}">${t}</div>`,
};
const dcApp = (sc) => `<div class="dc-app"><div class="dc-ap-bar"><span aria-hidden="true">‹</span><b>${sc.bar}</b></div><div class="dc-ap-body">${sc.parts.map(([t, ...a]) => DC_APP_PART[t](...a)).join("")}</div></div>`;

// 봉 두 개를 크게 그린 그림 (위아래 값은 실제 비율)
function dcCandle() {
  const Y = (v) => 24 + (11700 - v) * 0.092, won = (v) => v.toLocaleString("ko-KR") + "원";
  const one = (x, o, h, l, c, col, key, left) => {
    const t = Math.min(Y(o), Y(c)), b = Math.max(Y(o), Y(c)), tx = left ? x - 34 : x + 34, an = left ? "end" : "start";
    const lab = (v, name) => `<text x="${tx}" y="${Y(v) - 1}" text-anchor="${an}" class="nm">${name}</text><text x="${tx}" y="${Y(v) + 14}" text-anchor="${an}">${won(v)}</text>`;
    return `<path d="M${x} ${Y(h)}V${Y(l)}" stroke="${col}" stroke-width="4"/><rect x="${x - 24}" y="${t}" width="48" height="${b - t}" rx="3" fill="${col}"/>
      ${lab(o, "시작")}${lab(c, "끝")}<rect data-k="${key}" x="${left ? x - 112 : x - 30}" y="${t - 16}" width="142" height="${b - t + 36}" fill="none"/>`;
  };
  const tail = (x, v, name, key, left) => `<text x="${left ? x - 34 : x + 34}" y="${Y(v) + (key === "hi" ? 2 : 8)}" text-anchor="${left ? "end" : "start"}">${name}</text><rect data-k="${key}" x="${left ? x - 112 : x - 30}" y="${Y(v) - 14}" width="142" height="30" fill="none"/>`;
  return `<svg class="dc-candle num" viewBox="0 0 320 262" role="img" aria-label="빨간 봉은 10,000원에 시작해 11,000원에 끝났고, 파란 봉은 11,000원에 시작해 10,000원에 끝났어요">
    ${one(122, 10000, 11500, 9750, 11000, "var(--up)", "red", true)}${one(198, 11000, 11250, 9500, 10000, "var(--down)", "blue", false)}
    ${tail(122, 11500, "11,500원", "hi", true)}${tail(198, 9500, "9,500원", "lo", false)}</svg>`;
}

/* ---------- 호가창과 주문 연습 ---------- */
// 증권사 앱의 주문 화면을 간단히 옮긴 연습용 그림이에요. 실전 데이터와는 이어져 있지 않아요.
const DC_BOOK = {
  now: { ask: [[30250, 310], [30200, 150], [30150, 180], [30100, 95], [30050, 120]], bid: [[30000, 210], [29950, 140], [29900, 260], [29850, 170], [29800, 330]] },
  later: { ask: [[30050, 160], [30000, 85], [29950, 110]], bid: [[29900, 190], [29850, 130], [29800, 240]] },   // 값이 100원 내려온 뒤
};
const DC_ORD_STEPS = { market: ["mkt", "buy"], limit: ["lim", "p29900", "buy", "wait"] };
function dcBook(o = {}) {
  const src = DC_BOOK[o.when || "now"], n = o.n || 3, b = { ask: src.ask.slice(-n), bid: src.bid.slice(0, n) };   // 가운데에서 가까운 줄부터
  const max = Math.max(...b.ask.concat(b.bid).map((r) => r[1]));
  const row = ([p, n]) => {
    const inner = `<b>${p.toLocaleString("ko-KR")}원</b><span${o.bar ? ` class="bar" style="--w:${Math.round((n / max) * 100)}%"` : ""}>${n}주</span>`, cls = `dc-bk-row ${o.pick === p ? "pick" : ""}`;
    return o.tap ? `<button type="button" class="${cls}" data-k="p${p}" onclick="dcSimTap('p${p}')">${inner}</button>` : `<div class="${cls}" data-k="p${p}">${inner}</div>`;
  };
  return `<div class="dc-book num">
    <div class="dc-bk ask" data-k="ask"><em>팔려는<br>값</em><div>${b.ask.map(row).join("")}</div></div>
    <div class="dc-bk bid" data-k="bid"><em>사려는<br>값</em><div>${b.bid.map(row).join("")}</div></div></div>`;
}
function dcOrderText() {
  const s = dcState, lim = dcSpot().press === "limit";
  if (s.pressed) return lim ? "값이 29,900원까지 내려와서 거래가 됐어요. 기다린 덕분에 시장가보다 150원 싸게 샀어요. 안 내려왔다면 못 샀을 거예요." : "바로 거래됐어요. 팔려는 값 중에서 가장 싼 30,050원에 1주를 샀어요.";
  return {
    mkt: "먼저 시장가로 사 볼게요. <b>[시장가]</b>를 눌러 보세요.",
    lim: "이번에는 100원 싸게 사 볼게요. <b>[지정가]</b>를 눌러 보세요.",
    p29900: "얼마에 살지 정할 차례예요. 호가창에서 <b>29,900원</b>을 눌러 보세요.",
    buy: lim ? "29,900원이 적혔어요. <b>[구매하기]</b>를 눌러 주문을 넣어 보세요." : "값은 적지 않아도 돼요. <b>[구매하기]</b>를 눌러 보세요.",
    wait: "아직 거래가 안 됐어요. 값이 내려오기를 기다리는 중이에요. <b>[시간이 지난 뒤 보기]</b>를 눌러 보세요.",
  }[dcSimNow()[s.tap]];
}
function dcOrder() {
  const s = dcState, lim = dcSpot().press === "limit", steps = dcSimNow(), at = s.pressed ? steps.length : s.tap;
  const did = (k) => { const i = steps.indexOf(k); return i >= 0 && at > i; };
  const kind = did("mkt") ? "mkt" : did("lim") ? "lim" : "", waiting = lim && did("buy") && !s.pressed;
  const seg = (k, l) => `<button type="button" class="${kind === k ? "on" : ""}" data-k="${k}" aria-pressed="${kind === k}" onclick="dcSimTap('${k}')">${l}</button>`;
  const price = kind === "mkt" ? "지금 살 수 있는 값" : did("p29900") ? "29,900원" : kind === "lim" ? "호가창에서 고르세요" : "–";
  return `<div class="dc-sim dc-order">
    <div class="dc-ord-name num"><b>가나전자</b><span>지금 ${lim && s.pressed ? "29,900" : "30,000"}원</span></div>
    <div class="dc-ord-seg">${seg("mkt", "시장가")}${seg("lim", "지정가")}</div>
    ${dcBook({ tap: true, when: lim && s.pressed ? "later" : "now", pick: did("p29900") ? 29900 : 0 })}
    <div class="dc-rows num"><div class="dc-row"><span>살 값</span><strong>${price}</strong></div><div class="dc-row"><span>몇 주</span><strong>1주</strong></div></div>
    ${s.pressed ? `<div class="dc-ord-msg ok" data-k="chart">✓ <b>${lim ? "29,900" : "30,050"}원에 1주 샀어요</b></div>
      <button type="button" class="dc-again" onclick="dcSimAgain()">다시 해 보기</button>`
    : waiting ? `<div class="dc-ord-msg">⏳ <b>기다리는 중</b> 29,900원에 1주</div>
      <button type="button" class="btn btn-sage btn-full" data-k="wait" onclick="dcSimTap('wait')">시간이 지난 뒤 보기</button>`
    : `<button type="button" class="btn btn-up btn-full" data-k="buy" onclick="dcSimTap('buy')">구매하기</button>`}
  </div>`;
}

// 실전 차트의 [보조지표] 창에서 사용법을 열고, 보고 나면 하던 투자로 돌아가요
function openIndGuide() {
  const back = session.active ? { kind: session.kind, scenarioNum: session.scenarioNum, sub: session.playSubView } : null;
  if (back) saveActivePlay();
  indPanelOpen = false;
  dcOpenTopic(7);
  showScreen("deep", "deep");
  dcState.back = back;
  dcRefresh();
}
function dcBackToPlay() {
  const b = dcState.back;
  dcState.back = null;
  dcState.topic = dcState.ch = null;
  stopTTS();
  if (!b) return;
  resumeSavedPlay(b.kind, b.scenarioNum);
  if (b.sub === "detail") {   // 보던 종목의 차트로 바로
    session.playSubView = "detail";
    renderPlayScreen();
    updatePlayDetailHeader(true);
  }
}
const dcBackBar = () => dcState.back ? `<button type="button" class="dc-backbar" onclick="dcBackToPlay()">← 하던 투자로 돌아가기</button>` : "";

/* ---------- 종합 문제: 자료 보기 → 판단 → 이유 → 결과 ---------- */
const DC_CASE_STEPS = ["소개", "자료 보기", "판단하기", "이유 고르기", "결과 보기"];
const dcToggleWhy = (i) => {
  const w = dcState.why;
  dcState.why = w.includes(i) ? w.filter((v) => v !== i) : [...w, i];
  playSfx("tick");
  dcRefresh(false);
};
const dcJudge = (i) => { dcState.judge = i; playSfx("tick"); dcRefresh(false); };
function dcRenderCase(topic, cs) {
  const s = dcState, no = topic.chapters.length + 1;
  let body = "", nextLabel = "다음 →", nextOff = false;
  if (s.screen === 0) {
    nextLabel = "자료 보기 →";
    body = `<div class="dc-card dc-ask"><div class="dc-head"><span class="dc-kicker">종합 문제</span>${dcTts(cs.intro)}</div>
      <div class="dc-ask-ico" aria-hidden="true">🔍</div><h2>${cs.title}</h2><p>${cs.intro}</p></div>`;
  } else if (s.screen === 1) {
    const tab = cs.tabs[s.spot];
    nextLabel = s.spot < cs.tabs.length - 1 ? `다음 자료: ${cs.tabs[s.spot + 1].label} →` : "판단하기 →";
    body = `<div class="dc-coach"><div class="dc-head"><span class="dc-kicker">자료 ${s.spot + 1} / ${cs.tabs.length} · ${tab.label}</span>${dcTts(tab.t)}</div><p>${tab.t}</p></div>
      <div class="dc-note"><b class="real">실제 자료</b> 회사 이름은 가렸어요</div>
      <div class="dc-scene ${tab.scene.type === "ind" ? "chart" : ""}">${dcScene(tab.scene)}</div>`;
  } else if (s.screen === 2) {
    nextOff = s.judge === null;
    nextLabel = "이유 고르기 →";
    body = `<div class="dc-card"><div class="dc-head"><span class="dc-kicker">판단하기</span>${dcTts(cs.judge.q + " " + cs.judge.opts.map((o, i) => `${i + 1}번, ${o}.`).join(" "))}</div>
      <h2 class="dc-q">${cs.judge.q}</h2>
      <div class="dg-quiz-opts">${cs.judge.opts.map((o, i) => `<button type="button" class="dg-quiz-opt ${s.judge === i ? "picked" : ""}" aria-pressed="${s.judge === i}" onclick="dcJudge(${i})">${i + 1}. ${o}</button>`).join("")}</div></div>`;
  } else if (s.screen === 3) {
    nextOff = !s.why.length;
    nextLabel = "결과 보기 →";
    body = `<div class="dc-card"><div class="dc-head"><span class="dc-kicker">이유 고르기</span>${dcTts(cs.why.q + " " + cs.why.opts.map(([o], i) => `${i + 1}번, ${o}.`).join(" "))}</div>
      <h2 class="dc-q">${cs.why.q}</h2><p class="dc-sub">여러 개를 골라도 돼요.</p>
      <div class="dg-quiz-opts">${cs.why.opts.map(([o], i) => `<button type="button" class="dg-quiz-opt ${s.why.includes(i) ? "picked" : ""}" aria-pressed="${s.why.includes(i)}" onclick="dcToggleWhy(${i})">${s.why.includes(i) ? "✓ " : ""}${o}</button>`).join("")}</div></div>`;
  } else {
    const rv = cs.reveal, good = s.judge === cs.judge.best, nextTopic = dcNextTopic(topic);
    const missed = cs.why.opts.filter(([, ok], i) => ok && !s.why.includes(i));
    body = `<div class="dc-card"><div class="dc-head"><span class="dc-kicker">실제로는</span>${dcTts([rv.head, rv.t, rv.lesson].join(". "))}</div>
      <h2 class="dc-q">${rv.head}</h2><div class="dc-scene">${dcScene(rv.scene)}</div><p>${rv.t}</p></div>
      <div class="dc-card"><span class="dc-kicker">내 판단 돌아보기</span>
        <div class="dc-fb dg-quiz-fb ${good ? "ok" : "hint"}">${good ? "✓ 좋은 판단이에요." : "이번에는 다른 쪽이 더 신중한 판단이에요."}<br/>내가 고른 답: ${cs.judge.opts[s.judge]}</div>
        <ul class="dc-why">${s.why.map((i) => cs.why.opts[i]).map(([o, ok]) => `<li class="${ok ? "ok" : "weak"}"><b>${ok ? "좋은 근거" : "약한 근거"}</b>${o}</li>`).join("")}${missed.map(([o]) => `<li class="miss"><b>놓친 근거</b>${o}</li>`).join("")}</ul></div>
      <div class="dc-tip">${rv.lesson}</div>
      <div class="dc-card dc-end"><div class="dc-sum">${cs.sum}</div>
        ${nextTopic ? `<button type="button" class="btn btn-sage btn-full" onclick="dcOpenTopic(${nextTopic.id})">다음 주제: ${nextTopic.title} →</button>` : ""}
        <button type="button" class="btn btn-outline btn-full" onclick="dcOpenTopic(${topic.id})">오늘은 여기까지</button>
        <button type="button" class="dc-again" onclick="dcOpenChapter(${topic.id},${no})">다시 풀어 보기</button></div>`;
  }
  return `<div class="dc">${dcBackBar()}
    <div class="dg-top-bar"><button type="button" class="btn-back-big" onclick="dcOpenTopic(${topic.id})">← 나가기</button>
      <span class="dg-step-pill num">종합 문제 · ${s.screen + 1} / 5</span></div>
    <div class="dc-dots" role="img" aria-label="5단계 중 ${s.screen + 1}단계, ${DC_CASE_STEPS[s.screen]}">${DC_CASE_STEPS.map((_, i) => `<i class="${i <= s.screen ? "on" : ""}"></i>`).join("")}</div>
    ${body}
    ${s.screen < 4 ? `<div class="dc-foot"><button type="button" class="btn btn-outline" onclick="dcGo(-1)">← 이전</button>
      <button type="button" class="btn btn-sage" ${nextOff ? "disabled" : ""} onclick="dcGo(1)">${nextLabel}</button></div>` : ""}
  </div>`;
}

/* ---------- 스포트라이트 ---------- */
// 비출 칸의 위치를 재서 그 둘레만 어둡게 덮어요. 글자 크기가 바뀌어도 따라가요.
function dcPlaceSpot(scroll = true) {
  const look = dcLook();
  const box = document.querySelector("#deep-host .dc-scene");
  const hole = document.querySelector("#deep-host .dc-hole");
  if (!look || !box) return;
  const sp = dcSpot();
  // 켜기 체험은 지금 누를 곳을, 다 켠 뒤에는 차트를 보여줘요
  const key = sp.press ? (dcState.pressed ? "chart" : dcSimNow()[dcState.tap]) : sp.k;
  const el = key && box.querySelector(`[data-k="${key}"]`);
  if (!el) { if (hole) hole.style.display = "none"; return; }
  const b = box.getBoundingClientRect(), r = el.getBoundingClientRect(), pad = 5;
  const left = Math.max(4, r.left - b.left - pad), top = Math.max(4, r.top - b.top - pad);
  if (hole) {
  hole.style.left = left + "px";
  hole.style.top = top + "px";
  hole.style.width = Math.min(b.width - 6 - left, r.right - b.left + pad - left) + "px";
  hole.style.height = Math.min(b.height - 6 - top, r.bottom - b.top + pad - top) + "px";
  }
  if (!scroll) return;
  // 안내 글(위쪽에 붙어 있음)과 아래 버튼 사이에 비춘 칸이 보이도록 옮겨요
  const coach = document.querySelector("#deep-host .dc-coach"), foot = document.querySelector("#deep-host .dc-foot");
  const cs = getComputedStyle(coach);
  const topLimit = (parseFloat(cs.top) || 0) + coach.offsetHeight + 14;
  const botLimit = foot.getBoundingClientRect().top - 14;
  const r2 = el.getBoundingClientRect();
  if (r2.bottom > botLimit) window.scrollBy({ top: Math.min(r2.bottom - botLimit, Math.max(0, r2.top - topLimit)), behavior: "instant" });
  else if (r2.top < topLimit) window.scrollBy({ top: r2.top - topLimit, behavior: "instant" });
}
window.addEventListener("resize", () => dcPlaceSpot(false));

/* ---------- 화면 ---------- */
const dcPlain = (h) => String(h).replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1").replace(/<br>/g, ", ").replace(/<[^>]+>/g, "").replace(/−/g, "마이너스 ");
const dcTts = (text) => {
  _ttsTexts.deepCourse = dcPlain(text);
  _ttsAudioKeys.deepCourse = null;   // 녹음 파일이 없어 기기 음성으로 읽어요
  return `<button type="button" id="btn-tts-dc" class="tts-btn" data-idle-label="음성으로 듣기" onclick="speakStoredTTS('deepCourse','btn-tts-dc')">음성으로 듣기</button>`;
};

const dcListHtml = (list) => `<ol class="dc-points">${list.map(([t, d]) => `<li><strong>${t}</strong><span>${dcText(d)}</span></li>`).join("")}</ol>`;
// 굵은 줄만 이어 읽어도 뜻이 통하고, 밑에 이유가 붙는 칸. 이유가 이어지는 칸끼리는 화살표로 이어요
const dcFlowHtml = (flow) => `<div class="dc-cells">${flow.map(([c, b, t], i) => {
  const line = /^m(\d+)$/.exec(c), arrow = i && (c === "" || c === "end");
  return `${arrow ? `<div class="dc-cell-a" aria-hidden="true">↓</div>` : ""}<div class="dc-cell ${line ? "line" : c}"${line ? ` style="border-left-color:${IND_MA_COLOR[line[1]]}"` : ""}><strong>${dcText(b)}</strong><p>${dcText(t)}</p></div>`;
}).join("")}</div>`;
function dcRenderPage(pg) {
  const said = [pg.h + ".", ...(pg.p || []), ...(pg.pic?.rows || []).map(([,key,val])=>key+" "+val+"."), ...(pg.list || []).map(([t, d]) => `${t}. ${d}`), ...(pg.flow || []).map(([, b, t]) => `${b}. ${t}`), pg.end || ""].join(" ").replace(/([?!])\./g, "$1");
  return `<div class="dc-card dc-page"><div class="dc-head"><span class="dc-kicker">${pg.k}</span>${dcTts(said)}</div>
    <h1 class="dc-h">${pg.h}</h1>${(pg.p || []).map((t) => `<p>${dcText(t)}</p>`).join("")}${pg.pic ? dcPic(pg.pic) : ""}${pg.list ? dcListHtml(pg.list) : ""}${pg.flow ? dcFlowHtml(pg.flow) : ""}
    ${pg.end ? `<p class="dc-end-line">${dcText(pg.end)}</p>` : ""}</div>`;
}
function dcRenderLook(pg) {
  const s = dcState, look = pg.look, sp = dcSpot(), n = look.spots.length, wait = !!sp.press && !s.pressed;
  const msg = sp.press ? dcSimText() : sp.t;
  const label = !sp.press ? "여기를 보세요" : s.pressed ? "연습 끝" : `직접 ${look.sim === "order" ? "사" : sp.press === "off" ? "꺼" : "켜"} 보기 ${s.tap + 1} / ${dcSimNow().length}`;
  const scene = sp.press ? dcSim(look) : dcScene(look.scene);
  return `<h1 class="dc-h out">${pg.h}</h1>
    <div class="dc-coach" aria-live="polite"><div class="dc-head"><span class="dc-kicker">${label}</span>${dcTts(msg)}</div><p>${msg}</p>
      ${s.hint ? `<div class="dc-hint">${s.hint}</div>` : ""}${wait ? `<button type="button" class="dc-skip" onclick="dcGo(1)">연습 건너뛰기</button>` : ""}</div>
    <div class="dc-note"><b class="${look.real ? "real" : ""}">${look.real ? "실제 자료" : "예시"}</b> ${look.note}</div>
    <div class="dc-scene ${{ ind: "chart", app: "app" }[look.scene.type] || (look.scene.type === "stack" && look.scene.parts[0].type === "app" ? "app" : "")}">${scene}${sp.press && s.pressed ? "" : `<div class="dc-hole" aria-hidden="true"></div>`}</div>
    ${look.end && s.spot === n - 1 && !wait ? `<div class="dc-tip">${look.end}</div>` : ""}`;
}
function dcRenderSum(topic, ch) {
  const solved = dcQuizDone(dcId(topic.id, dcState.ch));
  return `<div class="dc-card"><div class="dc-head"><span class="dc-kicker">정리</span>${dcTts(ch.sum.join(" "))}</div>
      <h1 class="dc-h">이것만 기억하세요</h1><ul class="dc-remember">${ch.sum.map((t) => `<li>${t}</li>`).join("")}</ul>
      <p class="dc-donemsg">✓ 이 장을 다 봤어요. ${topic.title} ${dcLen(topic)}개 중 ${dcDoneCount(topic)}개를 마쳤어요.</p></div>
    <div class="dc-card dc-quizbox"><h2 class="dc-q">확인 문제 ${ch.quiz.length}개</h2>
      <p>${solved ? "전에 다 푼 문제예요. 다시 풀어도 돼요." : "방금 배운 내용이 기억나는지 확인해 보세요. 건너뛰어도 괜찮아요."}</p>
      <button type="button" class="btn btn-sage btn-full" onclick="dcGo(1)">문제 ${solved ? "다시 " : ""}풀기</button>
      ${dcNextButton(topic, "btn-outline", "건너뛰고 ")}
      <div class="dc-links"><button type="button" class="dc-again" onclick="dcGo(-1)">← 이전으로</button><button type="button" class="dc-again" onclick="dcOpenTopic(${topic.id})">목록으로</button></div></div>`;
}
function dcRenderQuiz(topic, ch) {
  const s = dcState, qz = ch.quiz[s.qi];
  if (!qz) return `<div class="dc-card dc-end"><div class="dc-ask-ico" aria-hidden="true">👏</div><h1 class="dc-h">문제를 모두 풀었어요!</h1>
      <p>틀린 문제가 있었어도 괜찮아요. 이유를 읽었으면 이미 배운 거예요.</p>
      ${dcNextButton(topic, "btn-sage")}
      <div class="dc-links"><button type="button" class="dc-again" onclick="dcOpenQuiz(${topic.id},${s.ch})">문제 다시 풀기</button><button type="button" class="dc-again" onclick="dcOpenTopic(${topic.id})">목록으로</button></div></div>`;
  const ok = s.picked === qz.a;
  return `<div class="dc-card"><div class="dc-head"><span class="dc-kicker">확인 문제 ${s.qi + 1} / ${ch.quiz.length}</span>${dcTts(qz.q + " " + qz.opts.map(([o], i) => `${i + 1}번, ${o}.`).join(" "))}</div>
      <h1 class="dc-q">${qz.q}</h1>
      <div class="dg-quiz-opts">${qz.opts.map(([o], i) => `<button type="button" class="dg-quiz-opt ${ok && i === qz.a ? "right" : s.picked === i ? "wrong" : ""}" onclick="dcAnswer(${i})"><span class="num">${i + 1}</span>${o}</button>`).join("")}</div>
      ${s.picked === null ? "" : `<div class="dc-fb dg-quiz-fb ${ok ? "ok" : "hint"}" aria-live="polite">${ok ? "✓" : "<b>다시 골라 보세요.</b>"} ${qz.opts[s.picked][1]}</div>`}
      <div class="dc-stop"><button type="button" class="dc-again" onclick="dcStopQuiz()">그만 풀고 돌아가기</button></div></div>`;
}
function dcRenderChapter(topic, ch) {
  const s = dcState, n = dcSumNo(ch), inQuiz = s.screen === dcQuizNo(ch), pg = dcPage(), sp = dcSpot();
  const body = inQuiz ? dcRenderQuiz(topic, ch) : !pg ? dcRenderSum(topic, ch) : pg.look ? dcRenderLook(pg) : dcRenderPage(pg);
  const last = pg && s.screen === n - 1 && (!pg.look || s.spot === pg.look.spots.length - 1);
  const off = inQuiz ? s.picked !== (ch.quiz[s.qi] || {}).a : !!(sp && sp.press && !s.pressed);
  const next = inQuiz ? (s.qi < ch.quiz.length - 1 ? "다음 문제 →" : "다 풀었어요 →") : last ? "정리하기 →" : "다음 →";
  return `<div class="dc">${dcBackBar()}
    <div class="dg-top-bar"><button type="button" class="btn-back-big" onclick="dcOpenTopic(${topic.id})">← 나가기</button>
      <span class="dg-step-pill num">${inQuiz ? "확인 문제" : `${s.screen + 1} / ${n + 1}`}</span></div>
    <p class="dc-chname">${dcPriority(dcRanks[topic.id][s.ch-1])} ${ch.title}</p>
    ${inQuiz ? "" : `<div class="dc-dots" style="grid-template-columns:repeat(${n + 1},1fr)" role="img" aria-label="${n + 1}쪽 중 ${s.screen + 1}쪽">${Array.from({ length: n + 1 }, (_, i) => `<i class="${i <= s.screen ? "on" : ""}"></i>`).join("")}</div>`}
    ${body}
    ${pg || (inQuiz && s.qi < ch.quiz.length) ? `<div class="dc-foot"><button type="button" class="btn btn-outline" onclick="dcGo(-1)">← 이전</button>
      <button type="button" class="btn btn-sage" ${off ? "disabled" : ""} onclick="dcGo(1)">${next}</button></div>` : ""}
  </div>`;
}
// 다음 장 → 종합 문제 → 다음 주제 순서로 이어 줘요
function dcNextButton(topic, cls, pre = "") {
  const sorted=dcRanked(topic);
  const next=sorted[sorted.findIndex(row=>row.i+1===dcState.ch)+1];
  const nextCh=next?.c, nextTopic=dcNextTopic(topic);
  const [go, label] = nextCh ? [`dcOpenChapter(${topic.id},${next.i + 1})`, pre ? "다음 장으로 →" : `다음 장: ${nextCh.title} →`]
    : topic.case ? [`dcOpenChapter(${topic.id},${topic.chapters.length + 1})`, pre ? "종합 문제로 →" : "종합 문제 풀어 보기 →"]
    : nextTopic ? [`dcOpenTopic(${nextTopic.id})`, pre ? "다음 주제로 →" : `다음 주제: ${nextTopic.title} →`] : [];
  return go ? `<button type="button" class="btn ${cls} btn-full" onclick="${go}">${pre}${label}</button>` : "";
}

function dcChapterList(topic) {
  const next = dcRanked(topic).find(({i})=>!dcIsDone(topic.id,i+1))?.i ?? -1;
  const caseNo = topic.chapters.length + 1, caseDone = dcIsDone(topic.id, caseNo);
  return `${priorityGuide}<div class="dc-list">${dcRanked(topic).map(({c,i,stars},position) => {
      const done = dcIsDone(topic.id, i + 1);
      const solved = dcQuizDone(dcId(topic.id, i + 1));
      return `<div class="dc-item-wrap"><button type="button" class="dc-item ${done ? "done" : ""} ${i === next ? "next" : ""}" onclick="dcOpenChapter(${topic.id},${i + 1})">
      <span class="dc-item-num num" aria-hidden="true">${done ? "✓" : position+1}</span>
        <span class="dc-item-txt">${dcPriority(stars)}<strong>${c.title}</strong><small>${done ? "다 봤어요 · 다시 보기" : `${c.pages.length + 1}쪽 · 천천히 읽기`}</small></span><span class="dc-item-go" aria-hidden="true">›</span></button>
        ${done ? `<button type="button" class="dc-item-quiz ${solved ? "ok" : ""}" onclick="dcOpenQuiz(${topic.id},${i + 1})">${solved ? "✓ 확인 문제도 풀었어요 · 다시 풀기" : `확인 문제 ${c.quiz.length}개 풀기 →`}</button>` : ""}</div>`;
    }).join("")}${topic.case ? `<button type="button" class="dc-item dc-item-case ${caseDone ? "done" : ""} ${next < 0 && !caseDone ? "next" : ""}" onclick="dcOpenChapter(${topic.id},${caseNo})">
        <span class="dc-item-num num">${caseDone ? "✓" : "🔍"}</span>
        <span class="dc-item-txt"><strong>종합 문제</strong><small>${caseDone ? "다 풀었어요 · 다시 풀기" : "실제 회사를 보고 직접 판단해요"}</small></span><span class="dc-item-go" aria-hidden="true">›</span></button>` : ""}</div>`;
}
function dcRenderTopic(topic) {
  return `<div class="dc">${dcBackBar()}
    <div class="dg-top-bar"><button type="button" class="btn-back-big" onclick="dcCloseTopic()">← 주제 목록</button>
      <span class="dg-step-pill num">${dcDoneCount(topic)} / ${dcLen(topic)} 완료</span></div>
    <div class="dc-topic-head"><em aria-hidden="true">${topic.icon}</em><div><h1 class="dc-title">${topic.title}</h1><p>${topic.sub}</p></div></div>
    ${dcChapterList(topic)}</div>`;
}

const dcTabsHtml = (on) => `<div class="dc-maintabs" role="tablist" aria-label="학습 과정">
  <button type="button" role="tab" aria-selected="${on === "first"}" class="${on === "first" ? "on" : ""}" onclick="dcOpenTopic(${DC_FIRST})">첫 거래 준비</button>
  <button type="button" role="tab" aria-selected="${on === "learn"}" class="${on === "learn" ? "on" : ""}" onclick="dcCloseTopic()">깊이 배우기</button></div>`;
const dcProgress = ({ all, done }) => `<div class="prog-bar-meta num"><span>지금까지</span><span style="color:var(--sage)">${done} / ${all}장</span></div>
      <div class="prog-track"><div class="prog-fill" style="width:${Math.round((done / all) * 100)}%"></div></div>`;
const dcContinue = (last) => {
  const t = last && DC_TOPICS.find((x) => x.id === last.t);
  return t ? `<button type="button" class="btn btn-sage btn-full" onclick="dcOpenChapter(${last.t},${last.c},${last.s})">이어 보기: ${dcNameOf(t, last.c)} →</button>` : "";
};
function dcRenderFirst(topic) {
  return `${renderTutRecommendBannerHtml()}${dcTabsHtml("first")}<div class="dc">${dcBackBar()}
    <div class="dc-card dc-hero"><h1 class="dc-title">처음 거래하기 전에<br/>이것만 알아 두세요</h1><p>실제 증권사 앱에서 만나게 될 화면이에요. 주식마당에 없는 기능도 그림으로 미리 보여드려요.</p>
      ${dcProgress(dcTotals([topic]))}${dcContinue(dcStore().lastFirst)}</div>
    ${dcChapterList(topic)}</div>`;
}
function dcRenderHome() {
  return `${renderTutRecommendBannerHtml()}${dcTabsHtml("learn")}<div class="dc">
    <div class="dc-card dc-hero"><h1 class="dc-title">궁금한 주제부터<br/>골라 보세요</h1><p>쉬운 이야기부터 시작해서 조금씩 깊게 알려드려요.</p>
      ${dcProgress(dcTotals(dcLearn()))}${dcContinue(dcStore().last)}</div>
  ${priorityGuide}
    <div class="dc-list">${dcLearn().map((t) => {
      const n = dcDoneCount(t), all = n === dcLen(t);
      return `<button type="button" class="dc-item ${all ? "done" : ""}" onclick="dcOpenTopic(${t.id})">
        <span class="dc-item-ico" aria-hidden="true">${t.icon}</span>
        <span class="dc-item-txt">${dcPriority(dcTopicRanks[t.id])}<strong>${t.title}</strong><small>${t.sub}</small><small class="dc-item-cnt num">${all ? "✓ 모두 봤어요" : `${dcLen(t)}개 중 ${n}개 완료`}</small></span><span class="dc-item-go" aria-hidden="true">›</span></button>`;
    }).join("")}</div>
    <p class="dc-legal">공부를 돕는 자료예요. 특정 종목을 사거나 팔라고 권하는 내용이 아니에요.</p></div>`;
}

function dcRenderInto(host) {
  const topic = dcTopic(), ch = dcChapter(), cs = dcCase();
  host.innerHTML = cs ? dcRenderCase(topic, cs) : topic && ch ? dcRenderChapter(topic, ch) : topic && topic.id === DC_FIRST ? dcRenderFirst(topic) : topic ? dcRenderTopic(topic) : dcRenderHome();
  if (dcLook()) { dcPlaceSpot(); requestAnimationFrame(() => dcPlaceSpot()); }
}
