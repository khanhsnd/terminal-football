#!/usr/bin/env node
// World Cup 2026 live scores + commentary in the terminal. Data: ESPN public API.

const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world";
const TIMEOUT = 15;

const STATE_LIVE = "live", STATE_NEXT = "next", STATE_DONE = "done", STATE_OTHER = "other";
const ESPN_STATE = { pre: STATE_NEXT, in: STATE_LIVE, post: STATE_DONE };
const STATE_PRI = { [STATE_LIVE]: 4, [STATE_DONE]: 3, [STATE_OTHER]: 2, [STATE_NEXT]: 1 };

const DESC_VI = {
  "First Half": "Hiệp 1", "Second Half": "Hiệp 2", "Halftime": "Nghỉ giữa hiệp",
  "Full Time": "Hết giờ", "Final": "Kết thúc", "Scheduled": "Chưa đá",
  "First Extra Time": "Hiệp phụ 1", "Second Extra Time": "Hiệp phụ 2",
  "Penalties": "Luân lưu", "End Regulation": "Hết 90 phút",
};

const C = {
  reset: "\x1b[0m", bold: "\x1b[1m", dim: "\x1b[2m",
  red: "\x1b[91m", green: "\x1b[92m", yellow: "\x1b[93m",
  cyan: "\x1b[96m", white: "\x1b[97m", gray: "\x1b[90m",
  bgred: "\x1b[41m\x1b[97m",
};

let colorOn = true;

function paint(text, ...styles) {
  if (!colorOn || !styles.length) return text;
  return styles.map((s) => C[s]).join("") + text + C.reset;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad2 = (n) => String(n).padStart(2, "0");

function toInt(v) {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
}

function parseUtc(s) {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function trim(text, width) {
  text = text || "";
  return text.length <= width ? text : text.slice(0, width - 1) + "…";
}

function center(s, w) {
  s = String(s);
  if (s.length >= w) return s;
  const total = w - s.length, left = Math.floor(total / 2);
  return " ".repeat(left) + s + " ".repeat(total - left);
}

function termCols() {
  const c = process.stdout.columns || 100;
  return Math.max(60, Math.min(c, 160));
}

function wrapText(text, width) {
  text = (text || "").trim();
  if (!text) return [""];
  const lines = [];
  let cur = "";
  const push = (chunk) => {
    while (chunk.length > width) {
      lines.push(chunk.slice(0, width));
      chunk = chunk.slice(width);
    }
    cur = chunk;
  };
  for (const word of text.split(/\s+/)) {
    if (!cur) push(word);
    else if ((cur + " " + word).length <= width) cur += " " + word;
    else { lines.push(cur); push(word); }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

function wrapEntry(clock, text, width, ...styles) {
  const head = "  " + paint(String(clock).padStart(4), "dim") + "  ";
  const cont = " ".repeat(8);
  return wrapText(text, width).map(
    (line, i) => (i === 0 ? head : cont) + paint(line, ...styles));
}

function fmtClock(d) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function tzOffset(d) {
  const off = -d.getTimezoneOffset(), a = Math.abs(off);
  return `${off >= 0 ? "+" : "-"}${pad2(Math.floor(a / 60))}${pad2(a % 60)}`;
}

function fmtLocal(dt, now) {
  const mins = Math.floor((dt - now) / 60000);
  const hm = `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
  if (mins > 0 && mins < 1440) {
    const rel = mins >= 60 ? `còn ${Math.floor(mins / 60)}h${pad2(mins % 60)}` : `còn ${mins}'`;
    return `${hm} (${rel})`;
  }
  return `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)} ${hm}`;
}

function utcYmd(d) {
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
}

// ---------- data ----------

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT * 1000);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "wc2026-terminal/2.0" },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const e = new Error(`HTTP ${res.status}`);
      e.status = res.status;
      throw e;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchScoreboard(date) {
  const data = await fetchJson(BASE + "/scoreboard" + (date ? `?dates=${date}` : ""));
  return data.events || [];
}

function normalize(ev) {
  const comp = ev.competitions[0];
  const st = ((ev.status || comp.status || {}).type) || {};
  const cs = comp.competitors;
  const home = cs.find((c) => c.homeAway === "home") || cs[0];
  const away = cs.find((c) => c.homeAway === "away") || cs[cs.length - 1];
  return {
    id: ev.id,
    home: home.team.displayName || "?",
    away: away.team.displayName || "?",
    hs: toInt(home.score),
    as: toInt(away.score),
    state: ESPN_STATE[st.state] || STATE_OTHER,
    detail: st.shortDetail || "",
    desc: st.description || "",
    kickoff: parseUtc(ev.date),
    venue: (comp.venue || {}).fullName || null,
  };
}

async function fetchMatches(center, span) {
  const byId = {};
  for (let delta = -span; delta <= span; delta++) {
    const d = utcYmd(new Date(center.getTime() + delta * 86400000));
    for (const ev of await fetchScoreboard(d)) {
      const m = normalize(ev);
      if (!m.id) continue;
      const prev = byId[m.id];
      if (!prev || STATE_PRI[m.state] > STATE_PRI[prev.state]) byId[m.id] = m;
    }
  }
  return Object.values(byId);
}

function fetchSummary(eventId) {
  return fetchJson(BASE + `/summary?event=${eventId}`);
}

// ---------- board view ----------

function statusTag(m) {
  if (m.state === STATE_LIVE) return paint(` ${center(trim(m.detail, 5), 5)} `, "bgred", "bold");
  if (m.state === STATE_DONE) return paint(center("FT", 7), "gray");
  if (m.state === STATE_NEXT) return paint(center("sắp đá", 7), "cyan");
  return paint(center(trim(m.detail, 7), 7), "yellow");
}

function scoreCell(m) {
  if (m.state === STATE_NEXT || m.hs === null || m.as === null) return paint(center("vs", 9), "dim");
  const txt = `${m.hs} - ${m.as}`;
  const style = m.state === STATE_LIVE ? ["bold", "yellow"] : ["bold", "white"];
  return paint(center(txt, 9), ...style);
}

function infoCell(m, now) {
  const parts = [];
  if (m.state === STATE_NEXT && m.kickoff) parts.push(fmtLocal(m.kickoff, now));
  if (m.venue) parts.push(m.venue);
  return parts.join(" · ");
}

function matchLine(m, now, num) {
  const tag = num ? paint(`[${num}]`, "bold", "white") : "   ";
  return `  ${tag} ${statusTag(m)}  ` +
    `${trim(m.home, 18).padStart(18)}  ${scoreCell(m)}  ${trim(m.away, 18).padEnd(18)}  ` +
    `${paint(infoCell(m, now), "dim")}`;
}

function renderBoard(matches, now, interval, interactive) {
  const out = ["", paint("  *  WORLD CUP 2026  —  TRỰC TIẾP  ", "bold", "green")];
  const live = matches.filter((m) => m.state === STATE_LIVE);
  const cutoff = now.getTime() - 3 * 3600 * 1000;
  const nxt = matches
    .filter((m) => m.state === STATE_NEXT && m.kickoff && m.kickoff.getTime() >= cutoff)
    .sort((a, b) => a.kickoff - b.kickoff);
  const done = matches
    .filter((m) => m.state === STATE_DONE && m.kickoff)
    .sort((a, b) => b.kickoff - a.kickoff)
    .slice(0, 8);

  out.push(
    `  ${paint(`${live.length} trận đang đá`, "red", "bold")}` +
    `  ·  ${nxt.length} sắp diễn ra  ·  cập nhật ${fmtClock(now)}`);
  out.push("");

  const idmap = {};
  let counter = 0;

  const section = (label, rows, style, numbered) => {
    if (!rows.length) return;
    out.push(paint("  " + label, ...style));
    out.push(paint("  " + "─".repeat(78), "gray"));
    for (const m of rows) {
      let num = "";
      if (numbered && interactive && counter < 9) {
        counter += 1;
        num = String(counter);
        idmap[num] = m.id;
      }
      out.push(matchLine(m, now, num));
    }
    out.push("");
  };

  section("ĐANG DIỄN RA", live, ["red", "bold"], true);
  section("SẮP DIỄN RA", nxt, ["cyan", "bold"], false);
  section("KẾT QUẢ GẦN ĐÂY", done, ["white", "bold"], true);

  if (!live.length && !nxt.length && !done.length) {
    out.push(paint("  Chưa có trận nào quanh hôm nay. Thử: --date YYYY-MM-DD", "yellow"));
    out.push("");
  }

  out.push(paint(`  Nguồn: ESPN · giờ ${tzOffset(now)} · tự làm mới ${interval}s`, "gray"));
  return { text: out.join("\n"), idmap };
}

// ---------- commentary detail view ----------

function eventStyle(ev) {
  const typ = (ev.type || {}).text || "";
  if (ev.scoringPlay) return ["green", "bold"];
  if (typ.includes("Red Card")) return ["red", "bold"];
  if (typ.includes("Card")) return ["yellow"];
  if (typ.includes("Substitution")) return ["cyan"];
  return ["white"];
}

function renderDetail(summary, interval) {
  const h = summary.header || {};
  const comp = (h.competitions || [{}])[0];
  const st = (comp.status || {}).type || {};
  const cs = comp.competitors || [];
  const home = cs.find((c) => c.homeAway === "home") || cs[0] || {};
  const away = cs.find((c) => c.homeAway === "away") || cs[cs.length - 1] || {};
  const hn = (home.team || {}).displayName || "?";
  const an = (away.team || {}).displayName || "?";
  const hs = home.score ?? "", as_ = away.score ?? "";
  const detail = st.shortDetail || "";
  const desc = DESC_VI[st.description] || st.description || "";
  const isLive = st.state === "in";

  const out = ["", paint("  *  WORLD CUP 2026  —  BÌNH LUẬN TRỰC TIẾP", "bold", "green"), ""];
  const tag = isLive ? paint(` ${detail} `, "bgred", "bold") : paint(detail, "gray");
  out.push(
    `  ${paint(hn, "bold", "white")}  ` +
    `${paint(`${hs} - ${as_}`, "bold", isLive ? "yellow" : "white")}  ` +
    `${paint(an, "bold", "white")}    ${tag}  ${paint(desc, "dim")}`);
  out.push("");

  const cols = termCols();
  const rule = paint("  " + "─".repeat(cols - 4), "gray");
  const textW = cols - 10;

  const events = (summary.keyEvents || [])
    .filter((e) => e.text || e.shortText).reverse().slice(0, 9);
  if (events.length) {
    out.push(paint("  DIỄN BIẾN CHÍNH", "yellow", "bold"));
    out.push(rule);
    for (const e of events) {
      const clock = (e.clock || {}).displayValue || "";
      const text = e.text || e.shortText || "";
      out.push(...wrapEntry(clock, text, textW, ...eventStyle(e)));
    }
    out.push("");
  }

  const feed = summary.commentary || [];
  if (feed.length) {
    out.push(paint("  TƯỜNG THUẬT", "cyan", "bold"));
    out.push(rule);
    for (const c of feed.slice().reverse().slice(0, 14)) {
      const clock = (c.time || {}).displayValue || "–";
      out.push(...wrapEntry(clock, c.text || "", textW));
    }
    out.push("");
  } else if (!events.length) {
    out.push(paint("  Chưa có dữ liệu bình luận cho trận này.", "yellow"));
    out.push("");
  }

  out.push(paint(`  Nguồn: ESPN · tự làm mới ${interval}s`, "gray"));
  return out.join("\n");
}

// ---------- loop / interaction ----------

function clear() {
  process.stdout.write("\x1b[2J\x1b[3J\x1b[H");
}

function waitKey(timeout, promptFn) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const tty = stdin.isTTY;
    let remaining = timeout, done = false;

    const render = () => process.stdout.write("\r" + paint(promptFn(Math.ceil(remaining)), "gray") + "   ");
    const tick = setInterval(() => { remaining -= 1; if (remaining > 0) render(); }, 1000);
    const timer = setTimeout(() => finish(null), timeout * 1000);

    const finish = (key) => {
      if (done) return;
      done = true;
      clearInterval(tick);
      clearTimeout(timer);
      if (tty) {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
      }
      process.stdout.write("\n");
      resolve(key);
    };

    const onData = (s) => finish(s === "\x03" ? "q" : s);

    render();
    if (tty) {
      stdin.setRawMode(true);
      stdin.resume();
      stdin.setEncoding("utf8");
      stdin.on("data", onData);
    }
  });
}

function showError(e, interval) {
  clear();
  if (e && e.status === 429) {
    console.log(paint(`  Bị giới hạn truy cập (429). Thử lại sau ${interval}s…`, "yellow"));
  } else {
    console.log(paint(`  Lỗi mạng: ${(e && e.message) || e}. Thử lại sau ${interval}s…`, "red"));
  }
}

async function run(args) {
  const interval = args.interval;
  let view = args.match ? ["match", args.match] : ["board", null];
  while (true) {
    let idmap = {};
    try {
      if (view[0] === "board") {
        const center = args.date || new Date();
        const matches = await fetchMatches(center, args.date ? 0 : 1);
        clear();
        const r = renderBoard(matches, new Date(), interval, !args.once);
        idmap = r.idmap;
        console.log(r.text);
      } else {
        const summary = await fetchSummary(view[1]);
        clear();
        console.log(renderDetail(summary, interval));
      }
    } catch (e) {
      if (e instanceof SyntaxError) { await sleep(2000); continue; }
      showError(e, interval);
      if (args.once) return;
      await sleep(interval * 1000);
      continue;
    }

    if (args.once) return;

    const promptFn = view[0] === "board"
      ? (s) => "  [số] xem bình luận · q thoát · tự làm mới " + s + "s"
      : (s) => "  b quay lại bảng · q thoát · tự làm mới " + s + "s";
    const key = await waitKey(interval, promptFn);
    if (key === "q" || key === "Q" || key === "\x1b") return;
    if (view[0] === "board" && idmap[key]) view = ["match", idmap[key]];
    else if (view[0] === "match" && (key === "b" || key === "B")) view = ["board", null];
  }
}

function printHelp() {
  console.log(`World Cup 2026 — tỉ số & bình luận trực tiếp trên terminal.

Cách dùng:
  wc2026                  Bảng tổng, tự làm mới + chọn trận bằng số
  wc2026 --match <id>     Mở thẳng bình luận 1 trận (event id ESPN)
  wc2026 --once           Hiển thị một lần rồi thoát
  wc2026 --date <ngày>    Xem lịch/kết quả một ngày (YYYY-MM-DD)
  wc2026 --interval <s>   Đổi chu kỳ làm mới (giây, mặc định 20)
  wc2026 --no-color       Tắt màu
  wc2026 -h, --help       Hiện trợ giúp này`);
}

function parseArgs(argv) {
  const args = { once: false, match: null, date: null, interval: 20, noColor: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--once") args.once = true;
    else if (a === "--no-color") args.noColor = true;
    else if (a === "--match") args.match = argv[++i];
    else if (a === "--date") args.date = argv[++i];
    else if (a === "--interval") args.interval = parseInt(argv[++i], 10) || 20;
    else if (a === "-h" || a === "--help") { printHelp(); process.exit(0); }
    else { console.error(`Tham số không hợp lệ: ${a}`); process.exit(1); }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.date) {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(args.date) ? new Date(`${args.date}T00:00:00Z`) : null;
    if (!d || Number.isNaN(d.getTime())) {
      console.log("Định dạng ngày sai. Dùng YYYY-MM-DD.");
      process.exit(1);
    }
    args.date = d;
  }
  colorOn = !args.noColor;

  process.on("SIGINT", () => {
    try { if (process.stdin.isTTY) process.stdin.setRawMode(false); } catch {}
    process.stdout.write("\n  Tạm biệt Ông cháu!\n");
    process.exit(0);
  });

  await run(args);
  process.stdout.write("\n  Tạm biệt Ông cháu!\n");
  process.exit(0);
}

main();
