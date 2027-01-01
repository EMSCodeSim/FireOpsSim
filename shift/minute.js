import Q from "./questions.js";
import { $, day, quiz, pose } from "./common.js";
const id = Number(
  new URL(location.href).searchParams.get("challenge") ?? day % Q.length,
);
const n = Number.isInteger(id) && Q[id] ? id : day % Q.length;
const box = $("minute");
box.innerHTML =
  pose("think") +
  '<div class="tag">Captain Cinder • ' +
  Q[n][0] +
  '</div><h2>60-second challenge</h2><button class="go">Start the clock</button> <a href="/daily-fire-quiz.html">Daily quiz</a>';
box.querySelector("button").onclick = () => {
  box.innerHTML =
    '<div class="readout">01:00</div><div></div><nav hidden></nav>';
  const end = Date.now() + 60000;
  const reveal = quiz(box.children[1], Q[n], n, () => {
    clearInterval(timer);
    box.lastChild.innerHTML =
      '<a href="/daily-fire-quiz.html">Try five more</a><button>Copy challenge link</button>';
    box.lastChild.hidden = false;
    box.lastChild.lastChild.onclick = async (e) => {
      const b = e.target,
        url = location.origin + "/?challenge=" + n + "#cinder";
      try {
        await navigator.clipboard.writeText(url);
        b.textContent = "Link copied";
      } catch {
        prompt("Copy challenge link", url);
      }
    };
  });
  const timer = setInterval(() => {
    const left = Math.ceil((end - Date.now()) / 1000);
    box.firstChild.textContent = Math.max(left, 0) + "s";
    if (left <= 0) reveal();
  }, 250);
};
import { catalog, matching, load } from "./common.js";
const [total, crew, gear] = load("shift-settings", [30, 3, ""]);
catalog()
  .then((drills) => {
    const d = matching(drills, total, crew, gear)[0];
    if (d)
      $("shiftIntro").textContent =
        d.title +
        " • " +
        total +
        " min • " +
        crew +
        " " +
        (crew === 1 ? "person" : "people") +
        ". Adjust time, staffing and equipment before starting.";
  })
  .catch(() => {});
