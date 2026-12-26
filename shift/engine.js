import { $, work, pose, load, save } from "./common.js";
const tools = [
  ["Portable radio", "Send a simulated progress report."],
  ["Thermal imager", "Display thermal contrast during a demonstration."],
  ["Intake gauge", "Identify the instrument labeled for inlet pressure."],
  ["Discharge gauge", "Identify the instrument labeled for outlet pressure."],
  ["Hydrant wrench", "Find the wrench made for hydrant operating nuts."],
  ["Spanner wrench", "Find a tool designed for hose couplings."],
  ["Halligan bar", "Locate the bar with an adze, fork and pick."],
  ["Flat-head axe", "Find the striking tool commonly paired with a Halligan."],
  ["Salvage cover", "Cover furniture in a simulated water-damage exercise."],
  ["Broom", "Sweep the station floor after cleanup."],
];
const labels = ["Cab", "Panel", "L1", "L2", "L3"];
let slots = load(
  "engine-map",
  tools.map((_, i) => Math.floor(i / 2)),
);
let checked = new Set(),
  timer,
  current,
  questions,
  score,
  until;
work.innerHTML = `<section><div class="tag">Engine 181 • driver side</div>
<div class="rig">
<svg viewBox="0 0 800 286" role="img" aria-label="Side diagram of Engine 181, cab on the left, pump panel and three roll-up compartments on the right">
<defs><pattern id="door" width="5" height="9" patternUnits="userSpaceOnUse"><rect width="5" height="9" fill="#c2ced8"/><path d="M0 0H5" stroke="#617080" stroke-width="2"/></pattern>
<g id="tire"><circle r="48" fill="#0c1524" stroke="#455265" stroke-width="7"/><circle r="30" fill="#b7c8d3"/><circle r="19" fill="#617286" stroke="#fff" stroke-dasharray="4 8" stroke-width="6"/></g></defs>
<rect width="800" height="286" rx="18" fill="#182b43"/>
<path d="M20 235V115L45 42H223V72H780V235Z" fill="#c62b29" stroke="#ff7362" stroke-width="3"/>
<path d="M32 112L53 54H122V112ZM136 54H207V112H136Z" fill="#354860" stroke="#cae9f9" stroke-width="4"/>
<path d="M50 32H200M365 59H770" stroke="#d0ddea" stroke-width="12"/>
<path d="M52 32H90M160 32H200" stroke="#ff3738" stroke-width="11"/>
<rect x="228" y="80" width="130" height="134" rx="5" fill="#435268"/>
<g stroke="#f4f8ff" stroke-width="5" fill="#0c1524"><circle cx="263" cy="106" r="15"/><circle cx="320" cy="106" r="15"/></g>
<path d="M24 188H219M361 193H780" stroke="#ffda55" stroke-width="12"/>
<g fill="url(#door)"><rect x="367" y="80" width="130" height="102"/><rect x="505" y="80" width="130" height="102"/><rect x="643" y="80" width="130" height="102"/></g>
<use href="#tire" x="122" y="225"/><use href="#tire" x="573" y="225"/>
</svg>
<div id="bays">${labels.map((x, i) => '<button data-bay="' + i + '">' + x + "</button>").join("")}</div></div>
<nav><button id="inventory">Inventory check</button><button id="race" class="go">60-second tool hunt</button><button id="custom">Edit layout</button></nav>
<p id="task" role="status"></p><div id="inside"></div></section>`;
const buttons = [...work.querySelectorAll("[data-bay]")];
function open(i) {
  buttons.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
  $("inside").innerHTML = "<h2>" + labels[i] + "</h2>";
  if (i === 1 && !questions)
    $("inside").innerHTML +=
      '<div class="grid"><b>◉ Intake • inlet</b><b>◉ Discharge • outlet</b></div><a href="/driver-operator-practice.html">Continue pump practice →</a>';
  tools.forEach(([tool, purpose], j) => {
    if (slots[j] !== i) return;
    const b = document.createElement(questions ? "button" : "label");
    if (questions) {
      b.className = "wide";
      b.textContent = tool;
      b.onclick = () => {
        if (Date.now() >= until) return finish();
        if (j === questions[current]) {
          score++;
          current++;
          if (current === questions.length) return finish();
          promptTool();
        } else
          $("task").innerHTML =
            '<b id="secs"></b> • Try another tool. ' +
            tools[questions[current]][1];
      };
    } else {
      b.innerHTML = '<input type="checkbox"> ' + tool + " — " + purpose;
      b.firstChild.checked = checked.has(j);
      b.firstChild.onchange = (e) => {
        if (e.target.checked) checked.add(j);
        else checked.delete(j);
        count();
      };
    }
    $("inside").append(b);
  });
  if (!slots.includes(i)) $("inside").append("Empty compartment.");
}
function count() {
  $("task").textContent =
    checked.size +
    " / " +
    tools.length +
    " items identified • practice inventory only";
}
function finish() {
  clearInterval(timer);
  questions = null;
  $("task").textContent =
    "Tool hunt • " + score + " of " + tools.length + " found";
  $("inside").innerHTML =
    pose(score === tools.length ? "praise" : "think") +
    "Review any compartment or try again.";
}
function promptTool() {
  $("task").innerHTML =
    '<b id="secs"></b> • ' + score + " found • " + tools[questions[current]][1];
  $("inside").textContent = "Select a compartment on the engine.";
  buttons.forEach((b) => b.setAttribute("aria-pressed", "false"));
}
buttons.forEach((b, i) => (b.onclick = () => open(i)));
$("inventory").onclick = () => {
  clearInterval(timer);
  questions = null;
  checked.clear();
  count();
  open(0);
};
$("race").onclick = () => {
  clearInterval(timer);
  questions = tools.map((_, i) => i);
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  score = current = 0;
  until = Date.now() + 60000;
  promptTool();
  timer = setInterval(() => {
    if (Date.now() >= until) finish();
    else if ($("secs"))
      $("secs").textContent = Math.ceil((until - Date.now()) / 1000) + "s";
  }, 200);
};
$("custom").onclick = () => {
  clearInterval(timer);
  questions = null;
  $("task").textContent =
    "Customize storage locations on this device. Gauges stay on the panel.";
  $("inside").innerHTML =
    tools
      .map(([name], i) =>
        [2, 3].includes(i)
          ? ""
          : "<label>" +
            name +
            '<select data-item="' +
            i +
            '">' +
            labels
              .map(
                (l, j) =>
                  '<option value="' +
                  j +
                  '" ' +
                  (slots[i] === j ? "selected" : "") +
                  ">" +
                  l +
                  "</option>",
              )
              .join("") +
            "</select></label>",
      )
      .join("") + '<button id="saveLayout">Save layout</button>';
  $("saveLayout").onclick = () => {
    work
      .querySelectorAll("[data-item]")
      .forEach((s) => (slots[s.dataset.item] = +s.value));
    save("engine-map", slots);
    $("inventory").click();
  };
};
$("inventory").click();
