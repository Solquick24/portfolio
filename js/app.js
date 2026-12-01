// 자기소개 웹앱 (S01~S05) 동작 스크립트
// 방명록(S05)은 AppSync GraphQL API를 거쳐 DynamoDB Guestbook 테이블에 저장하고 조회한다.
// API 키 인증은 로그인 없는 공개 사이트용이라 키가 브라우저에 그대로 보인다.
// 그래서 키에 만료일을 두고, 서버(리졸버)에서 입력값을 다시 검사한다.
const GUESTBOOK = {
  apiUrl: "https://kekmrkhdg5fafheubg4y54ds2u.appsync-api.ap-northeast-2.amazonaws.com/graphql",
  apiKey: "da2-53dl7ic55vefna2quv6tsbplea",   // 만료: 2027-11-30, 만료 전에 새 키로 교체
  pageSize: 10,
  cooldownMs: 30000,
};

const $ = (sel) => document.querySelector(sel);

/* ---------- S03 프로젝트 ---------- */
let projects = [];
let lastFocused = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderProjects() {
  const list = $("#project-list");
  list.replaceChildren();
  projects.forEach((p) => {
    const card = el("article", "card");
    const thumb = el("div", "card-thumb", p.thumb.label);
    thumb.style.background = p.thumb.color;
    const body = el("div", "card-body");
    body.append(el("h3", "card-title", p.title), el("p", "card-period", p.period),
      el("p", "card-summary", p.summary));
    const tags = el("ul", "tags");
    p.tags.forEach((t) => tags.append(el("li", "", t)));
    const btn = el("button", "btn btn-ghost", "자세히 보기");
    btn.type = "button";
    btn.addEventListener("click", () => openModal(p.id, btn));
    body.append(tags, btn);
    card.append(thumb, body);
    list.append(card);
  });
}

async function loadProjects() {
  try {
    const res = await fetch("data/projects.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    projects = await res.json();
    renderProjects();
  } catch (e) {
    $("#project-list").replaceChildren(el("p", "muted", "프로젝트를 불러오지 못했습니다. 잠시 후 새로고침해 주세요."));
  }
}

const DETAIL_LABELS = [
  ["overview", "소개"], ["team", "팀 구성"], ["role", "담당 역할"],
  ["tech", "사용 기술"], ["result", "결과"], ["link", "링크"],
];

function openModal(id, trigger) {
  const p = projects.find((x) => x.id === id);
  if (!p) return;
  lastFocused = trigger;
  $("#modal-title").textContent = p.title;
  $("#modal-period").textContent = p.period;
  const info = $("#modal-info");
  info.replaceChildren();
  DETAIL_LABELS.forEach(([key, label]) => {
    const value = p.detail[key];
    if (!value) return;
    const dd = el("dd");
    if (key === "link") {
      const a = el("a", "", "GitHub에서 보기");
      a.href = value; a.target = "_blank"; a.rel = "noopener noreferrer";
      dd.append(a);
    } else {
      dd.textContent = value;
    }
    info.append(el("dt", "", label), dd);
  });
  $("#project-modal").classList.remove("hidden");
  document.body.classList.add("modal-open");
  $("#modal-close").focus();
}

function closeModal() {
  $("#project-modal").classList.add("hidden");
  document.body.classList.remove("modal-open");
  if (lastFocused) lastFocused.focus();
}

$("#modal-close").addEventListener("click", closeModal);
$("#project-modal").addEventListener("click", (e) => {
  if (e.target.id === "project-modal") closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#project-modal").classList.contains("hidden")) closeModal();
});

/* ---------- S04 연락처 ---------- */
$("#copy-email").addEventListener("click", async () => {
  const email = $("#email-text").textContent.trim();
  try {
    await navigator.clipboard.writeText(email);
    $("#copy-status").textContent = "이메일 주소를 복사했습니다.";
  } catch {
    $("#copy-status").textContent = email + " 를 직접 복사해 주세요.";
  }
  setTimeout(() => { $("#copy-status").textContent = ""; }, 2000);
});

/* ---------- S05 방명록 ---------- */
const gbEnabled = () => Boolean(GUESTBOOK.apiUrl && GUESTBOOK.apiKey);
const COOLDOWN_KEY = "gb-last-post";

const LIST_QUERY = `query ListEntries($limit: Int, $nextToken: String) {
  listEntries(limit: $limit, nextToken: $nextToken) {
    items { id name message createdAt }
    nextToken
  }
}`;

const CREATE_MUTATION = `mutation CreateEntry($name: String!, $message: String!) {
  createEntry(name: $name, message: $message) { id name message createdAt }
}`;

let gbNextToken = null;
let gbLoading = false;

// AppSync GraphQL 호출. GraphQL 오류는 HTTP 200으로 와도 errors 배열에 담겨 오므로 둘 다 확인한다.
async function gql(query, variables) {
  const res = await fetch(GUESTBOOK.apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": GUESTBOOK.apiKey },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || (body.errors && body.errors.length)) {
    const first = body.errors && body.errors[0];
    const err = new Error(first ? first.message : `HTTP ${res.status}`);
    err.type = first ? first.errorType : "HttpError";
    throw err;
  }
  return body.data;
}

const KST = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

// 저장은 UTC(ISO 8601), 화면은 한국 시간 "2026.11.17 16:47" 형식
function formatTime(iso) {
  const parts = {};
  KST.formatToParts(new Date(iso)).forEach((p) => { parts[p.type] = p.value; });
  return `${parts.year}.${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
}

function setStatus(text, isError) {
  const status = $("#gb-status");
  status.textContent = text;
  status.classList.toggle("is-error", Boolean(isError));
}

// textContent로만 넣어서 입력한 HTML 태그가 실행되지 않고 글자 그대로 보인다.
function entryItem(entry) {
  const li = el("li", "gb-item");
  const meta = el("div", "gb-meta");
  const time = el("time", "", formatTime(entry.createdAt));
  time.dateTime = entry.createdAt;
  meta.append(el("span", "gb-author", entry.name), time);
  li.append(meta, el("p", "gb-text", entry.message));
  return li;
}

function showListMessage(text, withRetry) {
  const li = el("li", "gb-empty");
  li.append(el("p", "muted", text));
  if (withRetry) {
    const retry = el("button", "btn btn-ghost", "다시 시도");
    retry.type = "button";
    retry.addEventListener("click", () => loadEntries(true));
    li.append(retry);
  }
  $("#gb-list").replaceChildren(li);
}

async function loadEntries(reset) {
  if (gbLoading) return;
  gbLoading = true;
  const more = $("#gb-more");
  more.disabled = true;
  try {
    const data = await gql(LIST_QUERY, {
      limit: GUESTBOOK.pageSize,
      nextToken: reset ? null : gbNextToken,
    });
    const { items, nextToken } = data.listEntries;
    const list = $("#gb-list");
    if (reset) list.replaceChildren();
    items.forEach((entry) => list.append(entryItem(entry)));
    gbNextToken = nextToken;
    if (!list.querySelector(".gb-item")) {
      showListMessage("아직 방명록이 없습니다. 첫 방명록을 남겨 주세요.");
    }
    // 남은 글이 딱 pageSize개였으면 nextToken이 오지만 다음 조회는 비어 있을 수 있다.
    more.classList.toggle("hidden", !nextToken || (!reset && items.length === 0));
  } catch (e) {
    if (reset) showListMessage("방명록을 불러오지 못했습니다.", true);
    else setStatus("글을 더 불러오지 못했습니다. 다시 눌러 주세요.", true);
  } finally {
    gbLoading = false;
    more.disabled = false;
  }
}

function validate(name, message) {
  const errors = {};
  if (name.length < 1 || name.length > 20) errors.name = "이름은 1~20자로 입력해 주세요.";
  if (message.length < 1 || message.length > 200) errors.message = "메시지는 1~200자로 입력해 주세요.";
  return errors;
}

// 같은 브라우저에서 30초 안에 다시 남기지 못하게 마지막 작성 시각을 기억한다.
function cooldownLeft() {
  let last = 0;
  try { last = Number(localStorage.getItem(COOLDOWN_KEY)) || 0; } catch { last = 0; }
  return Math.max(0, GUESTBOOK.cooldownMs - (Date.now() - last));
}

$("#gb-message").addEventListener("input", (e) => {
  $("#gb-counter").textContent = `${e.target.value.length} / 200`;
  $("#gb-message-error").textContent = "";
});

// 다시 입력하기 시작하면 이전 제출 때 띄운 오류 문구를 지운다.
$("#gb-name").addEventListener("input", () => {
  $("#gb-name-error").textContent = "";
});

$("#gb-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#gb-name").value.trim();
  const message = $("#gb-message").value.trim();
  const errors = validate(name, message);
  $("#gb-name-error").textContent = errors.name || "";
  $("#gb-message-error").textContent = errors.message || "";
  setStatus("");
  if (Object.keys(errors).length) return;
  if (!gbEnabled()) {
    setStatus("방명록 저장 기능은 준비 중입니다.", true);
    return;
  }
  const wait = cooldownLeft();
  if (wait > 0) {
    setStatus(`${Math.ceil(wait / 1000)}초 뒤에 다시 남길 수 있습니다.`, true);
    return;
  }
  const submit = $("#gb-submit");
  submit.disabled = true;   // 요청이 끝날 때까지 막아서 같은 글이 두 번 저장되지 않게 한다.
  try {
    const data = await gql(CREATE_MUTATION, { name, message });
    const list = $("#gb-list");
    const empty = list.querySelector(".gb-empty");
    if (empty) empty.remove();
    list.prepend(entryItem(data.createEntry));
    $("#gb-form").reset();
    $("#gb-counter").textContent = "0 / 200";
    try { localStorage.setItem(COOLDOWN_KEY, String(Date.now())); } catch { /* 저장소를 못 쓰면 제한 없이 둔다 */ }
    setStatus("방명록이 등록되었습니다.");
    setTimeout(() => setStatus(""), 2000);
  } catch (err) {
    setStatus(err.type === "ValidationError" ? err.message : "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", true);
  } finally {
    submit.disabled = false;
  }
});

function initGuestbook() {
  if (!gbEnabled()) {
    $("#gb-submit").disabled = true;
    return;
  }
  $("#guestbook-notice").textContent = "이름과 메시지를 남겨 주세요. 최신 글부터 10개씩 보여 줍니다.";
  $("#gb-more").addEventListener("click", () => loadEntries(false));
  loadEntries(true);
}

loadProjects();
initGuestbook();
