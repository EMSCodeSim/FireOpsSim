import { roomStore } from "./crew.mjs";
export const config = { schedule: "17 * * * *" };
export default async function cleanup() {
  const store = roomStore();
  const { blobs } = await store.list({ prefix: "rooms-" });
  for (const { key } of blobs) {
    const room = await store.get(key, { type: "json" });
    if (!room || room.expires > Date.now()) continue;
    const votes = await store.list({ prefix: "votes-" + key.slice(6) + "-" });
    for (let i = 0; i < votes.blobs.length; i += 10)
      await Promise.all(
        votes.blobs.slice(i, i + 10).map((v) => store.delete(v.key)),
      );
    await store.delete(key);
  }
}
