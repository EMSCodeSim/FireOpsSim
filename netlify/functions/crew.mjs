import { randomBytes, randomInt } from "node:crypto";
import { getStore } from "@netlify/blobs";
import qr from "qrcode-generator";
import questions from "../../shift/questions.js";
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const error = (message, status = 400) => reply({ message }, status);
export const config = {
  rateLimit: {
    windowLimit: 1200,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
export const roomStore = () =>
  getStore({ name: "fos-crew-v1", consistency: "strong" });
export default async function handler(req) {
  if (
    req.method !== "POST" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return error("Expected a JSON request.", 405);
  if (
    req.headers.get("origin") &&
    req.headers.get("origin") !== new URL(req.url).origin
  )
    return error("Invalid origin.", 403);
  const raw = await req.text();
  if (raw.length > 500) return error("Request too large.", 413);
  try {
    return await play(JSON.parse(raw), roomStore(), new URL(req.url).origin);
  } catch {
    return error("Station connection unavailable. Please retry.", 503);
  }
}
export async function play(input, store, origin) {
  const { action, code, token, round, answer } = input;
  if (action === "create") {
    const id = randomBytes(4).toString("hex"),
      host = randomBytes(24).toString("hex");
    const picks = [];
    while (picks.length < 5) {
      const i = randomInt(questions.length);
      if (!picks.some((x) => x.i === i))
        picks.push({ i, offset: randomInt(questions[i][2].length) });
    }
    const room = {
      host,
      expires: Date.now() + 7200000,
      picks,
      round: 0,
      reveal: false,
      history: [],
      votes: {},
    };
    const image = qr(0, "M");
    image.addData(origin + "/crew-challenge.html?room=" + id);
    image.make();
    const write = await store.setJSON("rooms-" + id, room, { onlyIfNew: true });
    if (!write.modified) return error("Try creating a new room.", 409);
    return reply({ code: id, host, image: image.createDataURL(6) });
  }
  if (
    !/^[a-f0-9]{8}$/.test(code) ||
    typeof code !== "string" ||
    typeof token !== "string" ||
    !/^[a-f0-9]{48}$/.test(token)
  )
    return error("Check your room code.");
  for (let attempt = 0; attempt < 6; attempt++) {
    const entry = await store.getWithMetadata("rooms-" + code, {
      type: "json",
    });
    if (!entry || entry.data.expires <= Date.now())
      return error("Room expired or missing.", 404);
    const r = entry.data,
      isHost = r.host === token;
    const { i, offset } = r.picks[r.round],
      q = questions[i],
      options = q[2].map((_, j) => q[2][(j + offset) % q[2].length]);
    const correct = (q[3] + options.length - offset) % options.length;
    // Each browser owns a separate immutable entry. Only the host writes the round snapshot.
    const prefix = "votes-" + code + "-" + r.round + "-";
    const keys = r.reveal
      ? []
      : (await store.list({ prefix })).blobs.map((b) => b.key);
    const key = prefix + token;
    const count = r.reveal ? Object.keys(r.votes).length : keys.length;
    const counts = options.map(
      (_, j) => Object.values(r.votes).filter((a) => a === j).length,
    );
    const vote = r.reveal
      ? r.votes[token]
      : keys.includes(key)
        ? await store.get(key, { type: "json" })
        : undefined;
    if (action === "read")
      return reply({
        round: r.round,
        question: q[1],
        options,
        count,
        vote,
        history: r.history,
        reveal: r.reveal,
        ...(r.reveal ? { counts, correct, why: q[4] } : {}),
      });
    if (round !== r.round) return error("Round changed.", 409);
    if (action === "vote") {
      if (isHost || r.reveal || vote !== undefined || count >= 50)
        return error("Voting closed or vote already recorded.", 409);
      if (!Number.isInteger(answer) || answer < 0 || answer >= options.length)
        return error("Choose an answer.");
      const write = await store.setJSON(key, answer, { onlyIfNew: true });
      if (!write.modified) return error("Already voted.", 409);
      return reply({ ok: true });
    } else {
      if (!isHost) return error("Host only.", 403);
      if (action === "reveal" && !r.reveal && count) {
        r.reveal = true;
        for (let j = 0; j < keys.length; j += 10) {
          await Promise.all(
            keys.slice(j, j + 10).map(async (k) => {
              r.votes[k.slice(prefix.length)] = await store.get(k, {
                type: "json",
              });
            }),
          );
        }
        r.history.push([
          Object.values(r.votes).filter((v) => v === correct).length,
          count,
        ]);
      } else if (action === "next" && r.reveal && r.round < 4) {
        r.reveal = false;
        r.round++;
        r.votes = {};
      } else return error("Check the current round.", 409);
    }
    if (
      (await store.setJSON("rooms-" + code, r, { onlyIfMatch: entry.etag }))
        .modified
    )
      return reply({ ok: true });
  }
  return error("Room busy. Please retry.", 409);
}
