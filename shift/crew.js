import { work, $, day, load, save, esc, pose } from "./common.js";
const week = Math.floor((day + 3) / 7);
const boardKey = "crew-scores-" + week;
let code = new URL(location.href).searchParams.get("room")?.toLowerCase();
let room,
  poll,
  busy = false,
  last = "";
async function call(action, fields = {}) {
  const response = await fetch("/.netlify/functions/crew", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, code, token: room?.token, ...fields }),
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 404) clearInterval(poll);
    throw Error(result.message);
  }
  return result;
}
function scores() {
  const best = new Map();
  for (const [team, score] of Object.values(load(boardKey, {})))
    best.set(team, Math.max(score, best.get(team) || 0));
  return (
    "<h2>Weekly best • this station screen</h2>" +
    ([...best]
      .sort((a, b) => b[1] - a[1])
      .map(([team, p]) => "<p>" + esc(team) + " • " + p + "%</p>")
      .join("") || "Complete five questions to post the first team score.")
  );
}
function lobby() {
  work.innerHTML = `<section><h2>Host on the station screen</h2><label>Crew<select id="team"><option>A Shift</option><option>B Shift</option><option>C Shift</option><option>D Shift</option><option>Volunteers</option><option>Recruits</option></select></label><button class="go" id="host">Create room</button>
 <p>Open this page on a TV or mirror your screen. Up to 50 participants can scan the QR code. Rooms close after two hours. No names required.</p></section><section>
 <form><label>Join from your phone<input id="code" required pattern="[0-9a-fA-F]{8}" maxlength="8" placeholder="8-character room code"></label><button>Join room</button></form></section><section>${scores()}</section>`;
  $("host").onclick = async () => {
    $("host").disabled = true;
    try {
      const data = await call("create");
      code = data.code;
      sessionStorage.setItem(
        "crew-" + code,
        JSON.stringify({
          token: data.host,
          image: data.image,
          team: $("team").value,
        }),
      );
      location.search = "?room=" + code;
    } catch {
      $("notice").textContent =
        "Could not open a room. Check your connection and browser storage.";
      $("host").disabled = false;
    }
  };
  work.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    location.search = "?room=" + $("code").value.toLowerCase();
  };
}
function render(s) {
  const host = !!room.team,
    done = s.round === 4 && s.reveal;
  const total = s.history.reduce(
    (sum, [a, b]) => [sum[0] + a, sum[1] + b],
    [0, 0],
  );
  const pct = Math.round((100 * total[0]) / (total[1] || 1));
  if (done && host)
    save(boardKey, { ...load(boardKey, {}), [code]: [room.team, pct] });
  work.innerHTML =
    "<section>" +
    (host
      ? '<img style="float:right;width:min(38%,200px)" src="' +
        room.image +
        '" alt="Scan to join this room"><p>Scan to join • ' +
        esc(room.team) +
        "</p>"
      : "") +
    '<b class="readout">' +
    esc(code) +
    '</b><p class="tag">Question ' +
    (s.round + 1) +
    " / 5 • " +
    s.count +
    " votes</p><h2>" +
    esc(s.question) +
    "</h2>" +
    s.options
      .map(
        (opt, i) =>
          '<button class="wide" value="' +
          i +
          '" ' +
          (host || s.vote !== undefined || s.reveal ? "disabled" : "") +
          ' aria-pressed="' +
          (s.vote === i) +
          '">' +
          (s.reveal ? s.counts[i] + " votes · " : "") +
          esc(opt) +
          (s.vote === i ? " • Your vote" : "") +
          "</button>",
      )
      .join("") +
    (s.reveal
      ? '<div class="note">' +
        pose("think") +
        "<b>" +
        esc(s.options[s.correct]) +
        "</b><p>" +
        esc(s.why) +
        "</p>Discuss your reasoning as a crew.</div>"
      : s.vote !== undefined
        ? "Vote recorded. Waiting for the host."
        : "") +
    (host && !done
      ? '<button id="advance" class="go" ' +
        (!s.count ? "disabled" : "") +
        ">" +
        (s.reveal ? "Next question" : "Reveal answers") +
        "</button>"
      : "") +
    (done
      ? "<h2>Team result • " +
        pct +
        "%</h2>" +
        total.join(" / ") +
        " correct votes" +
        (host ? scores() : "")
      : "") +
    '<p><a href="/crew-challenge.html">Back to lobby</a></p></section>';
  if ($("advance"))
    $("advance").onclick = () =>
      sync(s.reveal ? "next" : "reveal", { round: s.round });
  work
    .querySelectorAll("button.wide")
    .forEach(
      (b) =>
        (b.onclick = () => sync("vote", { round: s.round, answer: +b.value })),
    );
  if (done) clearInterval(poll);
}
async function sync(action = "read", fields) {
  if (busy) return;
  busy = true;
  try {
    if (action !== "read") await call(action, fields);
    const data = await call("read"),
      key = JSON.stringify(data);
    if (last !== key) {
      render(data);
      last = key;
    }
    $("notice").textContent = "";
  } catch (e) {
    $("notice").textContent = e.message + " Return to the lobby or retry.";
  } finally {
    busy = false;
  }
}
if (!code || !/^[a-f0-9]{8}$/.test(code)) lobby();
else {
  work.innerHTML = '<a href="/crew-challenge.html">Return to lobby</a>';
  try {
    room = JSON.parse(sessionStorage.getItem("crew-" + code));
    if (!room) {
      const token =
        load("player-" + code, null) ||
        Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) =>
          x.toString(16).padStart(2, "0"),
        ).join("");
      save("player-" + code, token);
      room = { token };
    }
    poll = setInterval(() => {
      if (!document.hidden) sync();
    }, 4000);
    sync();
  } catch {
    $("notice").textContent = "Enable browser storage to join.";
  }
}
