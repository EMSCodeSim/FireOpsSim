// Supplemental tabletop cues. Existing case scoring stays independent of these discussion prompts.
window.commandLab = (() => {
  const el = (id) => document.getElementById(id);
  let run;
  function speak(message) {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = 0.96;
    speechSynthesis.speak(utterance);
  }
  function start(key) {
    window.speechSynthesis?.cancel();
    run = {
      key,
      views: new Set(),
      position: "",
      task: "",
      support: false,
      log: [],
    };
    el("transmission").hidden = true;
    el("command").hidden = key !== "residential";
    el("photo").parentElement.hidden = key === "residential";
    el("command").replaceChildren();
    el("reviewLab")?.remove();
  }
  function update(step, hist) {
    if (run.key !== "residential") return;
    const panel = el("command");
    if (!step) {
      panel.innerHTML = `<div class="scene360" role="img"></div><div class="pad">
   <b>Arrival • four views</b><div class="angles"></div><p id="observation"></p>
   <label>Engine 181 position<select id="spot"><option value="">Choose a position</option><option>Front curb</option><option>Past the address</option><option>Near intersection</option></select></label>
   <label>First crew assignment<select id="assignment"><option value="">Choose a task</option><option>Survey exterior</option><option>Prepare line</option><option>Coordinate water supply</option></select></label>
   <button id="request">Request another company</button><p id="trade"></p>
   <div class="traffic"><b>Radio traffic • <span id="unit"></span></b><p role="status" id="radioText"></p><button id="listen">Play radio</button></div></div>`;
      run.viewsText = [
        "Front • Flame visible at a lower window.",
        "Left • Smoke in a narrow side yard.",
        "Rear • Smoke at an upper window above a deck.",
        "Right • Driveway and fenced access.",
      ];
      const frame = panel.firstChild;
      run.viewsText.forEach((text, i) => {
        const b = document.createElement("button");
        b.textContent = ["A", "B", "C", "D"][i];
        b.onclick = () => {
          run.views.add(i);
          frame.style.backgroundPosition = [
            "0 0",
            "100% 100%",
            "0 100%",
            "100% 0",
          ][i];
          frame.ariaLabel = run.viewsText[i];
          el("observation").textContent =
            run.viewsText[i] + " (" + run.views.size + "/4 seen)";
          panel
            .querySelectorAll(".angles button")
            .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        };
        panel.querySelector(".angles").append(b);
      });
      panel.querySelector(".angles button").click();
      el("spot").onchange = () => {
        run.position = el("spot").value;
        el("trade").textContent = [
          "",
          "Truck reports limited space at the frontage.",
          "Crew asks you to confirm the stretch distance.",
          "Incoming engine asks about intersection access.",
        ][el("spot").selectedIndex];
      };
      el("assignment").onchange = () => (run.task = el("assignment").value);
      el("request").onclick = () => {
        run.support = true;
        el("request").disabled = true;
        el("request").textContent = "Company requested • en route";
      };
    }
    const cues = [
      "Engine 181, residential fire. Possible occupant. Confirm your arrival report.",
      (hist[0]?.good
        ? "Command acknowledges the initial report. "
        : "Dispatch asks for a clearer life hazard and resource update. ") +
        ({
          "Survey exterior":
            "Crew reports smoke upstairs at the rear. Line preparation is pending.",
          "Prepare line":
            "Line crew reports a delay at the stretch. Rear conditions unconfirmed by crew.",
          "Coordinate water supply":
            "Supply crew requests a progress report from the line team.",
        }[run.task] ||
          "No initial assignment logged. Discuss who is doing what.") +
        (run.support
          ? " Second company approaching."
          : " Next company is delayed."),
      (hist[1]?.good
        ? "Crews confirm coordinated access. "
        : "Conflicting door reports arrive. Who will confirm conditions? ") +
        "Visible fire has decreased. Upstairs smoke remains. " +
        (run.support
          ? "Additional company is staging for orders."
          : "No additional company on scene yet."),
    ];
    if (step === 2) {
      panel.querySelector(".scene360").style.backgroundImage =
        "url(/shift/reassess.webp)";
      run.viewsText[0] = "Front • No visible flame at the lower window.";
      run.viewsText[1] = "Left • Light vapor at the lower window.";
      panel.querySelector(".angles button[aria-pressed=true]").click();
      panel.querySelector(".pad b").textContent = "Reassessment • four views";
    }
    if (step) {
      panel
        .querySelectorAll("select,#request")
        .forEach((x) => (x.disabled = true));
      panel.querySelector(".scene360").style.filter =
        step === 1 ? "contrast(1.1) brightness(.8)" : "none";
      el("request").textContent = run.support
        ? step === 1
          ? "Company approaching"
          : "Company staged"
        : "No extra request";
    }
    run.log.push(cues[step]);
    el("radioText").textContent = cues[step];
    el("transmission").hidden = step === 0;
    el("transmission").textContent = cues[step];
    el("unit").textContent = ["Dispatch", "Operations", "Command"][step];
    el("listen").hidden = !window.speechSynthesis;
    el("listen").onclick = () => speak(cues[step]);
    el("radioText")
      .getAnimations?.()
      .forEach((a) => a.cancel());
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      el("radioText").animate(
        [{ opacity: 0.1, transform: "translateY(6px)" }, { opacity: 1 }],
        { duration: 430 },
      );
  }
  function finish(hist) {
    const box = document.createElement("section");
    box.id = "reviewLab";
    el("debrief").after(box);
    box.innerHTML = `<h3>Instructor review</h3><p id="summary"></p><ol></ol>
  <details><summary>Optional on-device AI • prioritize discussion</summary>
  <p>Enter one instructor-approved discussion criterion per line. Use training material only. The local model can select a prompt to discuss, but cannot assign scores or generate operational advice.</p>
  <textarea rows="4" aria-label="Approved discussion criteria" maxlength="1000"></textarea>
  <button>Choose a discussion prompt</button><p role="status"></p></details>`;
    box.querySelector("#summary").textContent =
      run.key === "residential"
        ? run.views.size +
          "/4 sides viewed • " +
          (run.position || "Position not recorded") +
          " • " +
          (run.task || "Task not recorded") +
          ". Discuss access, staffing and outstanding tasks."
        : "Compare each choice with local procedures.";
    for (const line of run.log) {
      const li = document.createElement("li");
      li.textContent = line;
      box.querySelector("ol").append(li);
    }
    const result = box.querySelector("[role=status]"),
      btn = box.querySelector("button");
    const fallback =
      "Use the decision review above. On-device AI is unavailable here.";
    if (!window.LanguageModel) {
      btn.disabled = true;
      result.textContent = fallback;
    }
    btn.onclick = async () => {
      const criteria = box
        .querySelector("textarea")
        .value.split("\n")
        .map((x) => x.trim())
        .filter(Boolean);
      if (!criteria.length) {
        result.textContent = "Add approved criteria first.";
        return;
      }
      let model;
      btn.disabled = true;
      try {
        if ((await LanguageModel.availability()) !== "available") throw Error();
        model = await LanguageModel.create();
        const n = Number(
          (
            await model.prompt(
              "Select the most relevant instructor criterion for the following tabletop decisions, prioritizing missed points. Return just its one-based integer index. " +
                JSON.stringify({ criteria, decisions: hist }),
            )
          ).trim(),
        );
        if (!Number.isInteger(n) || !criteria[n - 1]) throw Error();
        result.textContent =
          "AI-selected discussion prompt • " + criteria[n - 1];
      } catch {
        result.textContent = fallback;
      } finally {
        model?.destroy();
        btn.disabled = false;
      }
    };
  }
  return { start, update, finish };
})();
