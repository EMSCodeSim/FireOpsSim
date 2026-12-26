import assert from "node:assert/strict";
import { play } from "../netlify/functions/crew.mjs";
export function memoryStore() {
  let rooms = new Map(),
    n = 0;
  return {
    async list({ prefix }) {
      return {
        blobs: [...rooms.keys()]
          .filter((k) => k.startsWith(prefix))
          .map((key) => ({ key })),
      };
    },
    async get(key) {
      return rooms.get(key)?.data;
    },
    async getWithMetadata(key) {
      return structuredClone(rooms.get(key));
    },
    async setJSON(key, data, { onlyIfNew, onlyIfMatch }) {
      if (onlyIfNew ? rooms.has(key) : rooms.get(key)?.etag !== onlyIfMatch)
        return { modified: false };
      rooms.set(key, { data: structuredClone(data), etag: String(++n) });
      return { modified: true };
    },
  };
}
const store = memoryStore();
const call = (args) => play(args, store, "https://example.org");
const { code, host, image } = await (await call({ action: "create" })).json();
assert(image.startsWith("data:image/gif"));
const vote = {
  action: "vote",
  code,
  round: 0,
  token: "1".repeat(48),
  answer: 0,
};
const read = async () => (await call({ ...vote, action: "read" })).json();
assert(!("correct" in (await read())));
assert.equal((await call({ ...vote, action: "reveal" })).status, 403);
assert.equal((await call({ ...vote, answer: 9 })).status, 400);
assert.equal((await call({ ...vote, token: host })).status, 409);
for (let round = 0; round < 5; round++) {
  vote.round = round;
  const results = await Promise.all(
    [1, 2, 3, 4].map((i) => call({ ...vote, token: String(i).repeat(48) })),
  );
  assert(results.every((r) => r.ok));
  assert.equal((await call(vote)).status, 409);
  assert.equal((await read()).count, 4);
  assert((await call({ ...vote, action: "reveal", token: host })).ok);
  assert((await read()).why);
  assert.equal((await call({ ...vote, token: "5".repeat(48) })).status, 409);
  assert.equal(
    (await call({ ...vote, action: "next", token: host })).ok,
    round < 4,
  );
}
assert.equal((await read()).history.length, 5);
console.log(
  "Crew voting, permissions, concurrency, duplicate protection and reveal passed",
);
