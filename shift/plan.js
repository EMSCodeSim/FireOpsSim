import {
  catalog,
  matching,
  $,
  work,
  day,
  quiz,
  list,
  esc,
  pose,
  save,
  load,
} from "./common.js";
import Q from "./questions.js";
let drills, drill, total, crew, ticker;
const settings = load("shift-settings", [30, 3, ""]);
const phases = [
  "Morning quiz",
  "Crew discussion",
  "Practice",
  "After-action review",
];
work.innerHTML = `<section><div class="grid">
<label>Minutes<select id="minutes">${[20, 30, 45, 60, 90].map((n) => "<option>" + n + "</option>").join("")}</select></label>
<label>People available<select id="people">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => "<option>" + n + "</option>").join("")}</select></label>
<label>Equipment contains<input id="gear" placeholder="e.g. radio, engine"></label></div>
<label>Matching drill<select id="pick"></select></label><div id="preview"></div></section><div id="session"></div>`;
const fields = ["minutes", "people", "gear"].map($);
fields.forEach((f, i) => (f.value = settings[i]));
function matches() {
  total = +$("minutes").value;
  crew = +$("people").value;
  const options = matching(drills, total, crew, $("gear").value);
  $("pick").innerHTML = options
    .map((d) => '<option value="' + d.id + '">' + esc(d.title) + "</option>")
    .join("");
  preview();
}
function preview() {
  clearInterval(ticker);
  $("session").replaceChildren();
  drill = drills.find((d) => d.id === $("pick").value);
  if (!drill) {
    $("preview").innerHTML =
      "No match. Try more time, more people or a broader equipment term.";
    return;
  }
  const d = drill,
    group = Math.max(...d.crew.filter((c) => c <= crew)),
    rep = Math.max(...d.minutes.filter((n) => n <= total - 10)),
    rest = total - rep;
  const mins = [
    Math.min(5, Math.floor(rest / 3)),
    Math.floor(rest / 3),
    rep,
    0,
  ];
  mins[3] = rest - mins[0] - mins[1];
  $("preview").innerHTML =
    pose("checklist") +
    '<p class="tag">Today’s plan • ' +
    total +
    " minutes</p><h2>" +
    esc(d.title) +
    "</h2><p>" +
    esc(d.goal) +
    "</p><p>Practice group of " +
    group +
    (crew > group
      ? " • Rotate " + (crew - group) + " observer(s) into later repetitions."
      : "") +
    "</p><p><b>Confirm equipment</b> · " +
    esc(d.equipment.join(", ")) +
    "</p>" +
    phases
      .map((p, i) => "<p><b>" + mins[i] + " min</b> · " + p + "</p>")
      .join("") +
    '<button class="go" id="begin">Start session</button> <a href="/training-plan-generator.html">Plan multiple shifts</a>';
  $("begin").onclick = () => {
    save(
      "shift-settings",
      fields.map((f) => f.value),
    );
    fields.concat($("pick"), $("begin")).forEach((f) => (f.disabled = true));
    run(d, mins, 0);
  };
}
function run(d, mins, i) {
  clearInterval(ticker);
  const box = $("session");
  box.innerHTML =
    '<section tabindex="-1"><div class="tag">Step ' +
    (i + 1) +
    " of 4 • " +
    phases[i] +
    '</div><div class="row"><b id="clock" class="readout"></b><button id="pause">Pause</button></div><div id="phase"></div><nav><button id="advance" class="go">' +
    (i === 3 ? "Finish practice" : "Next • " + phases[i + 1]) +
    '</button><button id="stop">End early</button></nav></section>';
  const body = $("phase");
  if (i === 0) {
    const topics = {
      Command: "Command",
      "Fire Attack": "Hose",
      "Search & Rescue": "Search",
      "Water Supply": "Water supply",
    };
    const relevant = Q.filter(
      (q) =>
        q[0] === topics[d.category] ||
        d.title.toLowerCase().includes(q[0].toLowerCase()),
    );
    const q = relevant[day % relevant.length] || Q[day % Q.length];
    $("advance").disabled = true;
    quiz(body, q, day, () => {
      $("advance").disabled = false;
    });
  } else if (i === 1)
    body.innerHTML =
      "<h2>What will a good repetition look like?</h2>" +
      list(d.objectives) +
      "<b>Prepare together</b>" +
      list(d.setup) +
      '<div class="note">Discuss local limits and stop conditions. Watch for these errors.' +
      list(d.criticalErrors) +
      "</div>";
  else if (i === 2)
    body.innerHTML =
      "<h2>" +
      esc(d.title) +
      "</h2><p>Instructor-led practice only. Stop if conditions are unsafe. The timer is a guide.</p>" +
      (d.id === "first-due-sizeup"
        ? '<div style="aspect-ratio:3/2;background:url(/shift/residence.webp) 0 0/200% 200%" role="img" aria-label="Two-story house with flames at a ground-floor window"></div>'
        : "") +
      list(d.evolution) +
      "<details><summary>Reveal a change</summary>" +
      list(d.injects) +
      "</details><h3>Observer checklist</h3>" +
      d.performance
        .map((p) => '<label><input type="checkbox"> ' + esc(p) + "</label>")
        .join("");
  else
    body.innerHTML =
      "<h2>Review the repetition</h2>" +
      list(d.aar) +
      "<p>Choose a correction for the next repetition.</p>" +
      list([d.remediation]);
  let remaining = mins[i] * 60000,
    until = Date.now() + remaining,
    paused = false;
  function tick() {
    if (!paused) remaining = Math.max(0, until - Date.now());
    const s = Math.ceil(remaining / 1000);
    $("clock").textContent = s
      ? Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0")
      : "Time reached";
    if (!s) {
      clearInterval(ticker);
      $("pause").disabled = true;
    }
  }
  $("pause").onclick = () => {
    paused = !paused;
    if (!paused) until = Date.now() + remaining;
    $("pause").textContent = paused ? "Resume" : "Pause";
  };
  ticker = setInterval(tick, 500);
  tick();
  $("stop").onclick = () => {
    clearInterval(ticker);
    location.reload();
  };
  $("advance").onclick = () => {
    if (i < 3) return run(d, mins, i + 1);
    clearInterval(ticker);
    box.innerHTML = `<section>${pose("praise")}<h2>Document your session</h2><p>${esc(d.title)}</p><p>Responder Roadmap opens a draft with the drill title, description, objectives and practice criteria. Use your department login. Record actual attendance and hours and submit for instructor approval.</p>
  <p>For a reusable evaluation, first choose <b>${esc(d.title)}</b> in the checklist importer, review and save it, then select it on the sheet.</p>
  <nav><a target="_blank" rel="noopener" href="https://responderroadmap.com/training-sheet-templates/components/checklists">Import checklist</a><a class="go" target="_blank" rel="noopener" href="https://responderroadmap.com/classes?fireopsDrill=${encodeURIComponent(d.id)}">Open Training Sheet</a><a href="/shift-training.html">New session</a></nav></section>`;
    box.scrollIntoView();
  };
  box.firstChild.focus();
  box.scrollIntoView();
}
try {
  drills = await catalog();
  fields.forEach((f) => (f.oninput = matches));
  $("pick").onchange = preview;
  matches();
} catch {
  work.innerHTML =
    '<a href="/drill-library.html">Open drill library</a> or reload to retry the session planner.';
}
