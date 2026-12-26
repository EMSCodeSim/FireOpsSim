export const $ = (id) => document.getElementById(id);
export const work = $("work");
export const day = Math.floor(
  (Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000,
);
export const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("fos:" + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key, value) {
  try {
    localStorage.setItem("fos:" + key, JSON.stringify(value));
  } catch {
    if ($("notice"))
      $("notice").textContent = "Storage unavailable. Progress is temporary.";
  }
}
export const list = (items) =>
  "<ul>" + items.map((s) => "<li>" + esc(s) + "</li>").join("") + "</ul>";
export const pose = (name) =>
  '<img class="pose" alt="" src="/images/cinder/' + name + '.webp">';
export function quiz(box, q, offset, done) {
  const order = q[2].map((_, i) => (i + offset) % q[2].length);
  box.innerHTML =
    "<h2>" +
    esc(q[1]) +
    "</h2>" +
    order
      .map(
        (i) =>
          '<button class="wide" value="' +
          i +
          '">' +
          esc(q[2][i]) +
          "</button>",
      )
      .join("") +
    '<div role="status"></div>';
  function answer(i) {
    const good = i === q[3];
    box.querySelectorAll("button").forEach((b) => {
      b.disabled = true;
      b.setAttribute("aria-pressed", String(+b.value === i));
    });
    box.lastElementChild.innerHTML =
      pose(good ? "praise" : "think") +
      "<p><strong>" +
      (good ? "Correct. " : i < 0 ? "Time’s up. " : "Review this one. ") +
      esc(q[2][q[3]]) +
      "</strong></p>" +
      esc(q[4]);
    done(good);
  }
  box
    .querySelectorAll("button")
    .forEach((b) => (b.onclick = () => answer(+b.value)));
  return () => answer(-1);
}
export async function catalog() {
  return (
    await Promise.all(
      [
        "department-drills",
        "department-drills-expansion",
        "research-drills",
        "station-drills",
      ].map(
        async (name) =>
          (await (await fetch("/data/" + name + ".json")).json()).drills,
      ),
    )
  ).flat();
}
export function matching(drills, total, crew, gear) {
  const terms = gear
    .toLowerCase()
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const options = drills.filter(
    (d) =>
      d.crew.some((c) => c <= crew) &&
      Math.min(...d.minutes) <= total - 10 &&
      terms.every((t) => d.equipment.join(" ").toLowerCase().includes(t)),
  );
  const first = day % options.length;
  return options.slice(first).concat(options.slice(0, first));
}
