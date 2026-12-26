import { work, $, load, save, quiz, esc } from "./common.js";
import Q from "./questions.js";
const paths = [
  [
    "Firefighter I",
    "SCBA",
    "study-center.html?track=academy",
    "engine-bay.html",
    "scba-emergency",
    "academy",
  ],
  [
    "Firefighter II",
    "Fire behavior",
    "study-center.html?track=firefighter",
    "fireground-decision-sim.html",
    "flow-path-door-control",
    "firefighter",
  ],
  [
    "HazMat Operations",
    "Recognition",
    "hazmat-tools.html",
    "focus-drills.html",
    "hazmat-first-due",
    "hazmat",
  ],
  [
    "Driver / Operator",
    "Hydraulics",
    "driver-operator-practice.html",
    "engine-bay.html",
    "water-supply-transition",
    "driver",
  ],
  [
    "Fire Officer I",
    "Command",
    "study-center.html?track=officer",
    "fireground-decision-sim.html",
    "first-due-sizeup",
    "officer",
  ],
  [
    "Fire Instructor I",
    "Instructor",
    "fire-instructor-1.html",
    "instructor-center.html",
    "station-6-2",
    "officer",
  ],
];
const state = load("academy-v1", {});
function show(i) {
  const [name, topic, study, sim, id, track] = paths[i];
  state.last = i;
  const done = (state[name] ??= [false, false, false, false]);
  const steps = [
    ["Study the guide", study],
    ["Complete the role quiz", "daily-fire-quiz.html?track=" + track],
    ["Practice in the lab", sim],
    ["Run the supervised drill", "drill-library.html?q=" + id],
  ];
  work.innerHTML =
    '<section><label>Training path<select id="path">' +
    paths
      .map(([label], j) => '<option value="' + j + '">' + label + "</option>")
      .join("") +
    "</select></label><h2>" +
    name +
    '</h2><b id="count"></b><progress max="4" id="progress"></progress><p>Open each activity, then check it off here. Self-reported practice only.</p>' +
    steps
      .map(
        ([label, url], j) =>
          '<div class="row"><input type="checkbox" aria-label="Mark ' +
          label +
          ' complete" ' +
          (done[j] ? "checked" : "") +
          '><a target="_blank" rel="noopener" href="/' +
          esc(url) +
          '">' +
          (j + 1) +
          ". " +
          label +
          " ↗</a></div>",
      )
      .join("") +
    '</section><section><p class="tag">Knowledge check • ' +
    topic +
    '</p><div id="test"></div></section>';
  function update() {
    const n = done.filter(Boolean).length;
    $("count").textContent = n + " of 4 activities completed";
    $("progress").value = n;
    save("academy-v1", state);
  }
  $("path").value = i;
  $("path").onchange = (e) => show(+e.target.value);
  work.querySelectorAll("input").forEach(
    (b, j) =>
      (b.onchange = () => {
        done[j] = b.checked;
        update();
      }),
  );
  update();
  quiz(
    $("test"),
    Q.find((q) => q[0] === topic),
    i + 1,
    () => {},
  );
}
show(paths[state.last] ? state.last : 0);
