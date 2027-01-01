import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { BlobsServer } from "@netlify/blobs/server";
import { getStore } from "@netlify/blobs";
import { play } from "../netlify/functions/crew.mjs";
const directory = await mkdtemp(join(tmpdir(), "fos-"));
const server = new BlobsServer({ directory });
const { port } = await server.start();
try {
  const endpoint = "http://127.0.0.1:" + port;
  const store = getStore({
    name: "crews",
    siteID: "test",
    token: "test",
    edgeURL: endpoint,
    uncachedEdgeURL: endpoint,
    consistency: "strong",
  });
  const { code, host } = await (
    await play({ action: "create" }, store, "https://example.org")
  ).json();
  const responses = await Promise.all(
    Array.from({ length: 50 }, (_, i) =>
      play(
        {
          action: "vote",
          code,
          round: 0,
          token: i.toString(16).padStart(48, "0"),
          answer: i % 4,
        },
        store,
      ),
    ),
  );
  assert(responses.every((r) => r.ok));
  const read = async () =>
    await (await play({ action: "read", code, token: host }, store)).json();
  assert.equal((await read()).count, 50);
  assert(
    (await play({ action: "reveal", code, round: 0, token: host }, store)).ok,
  );
  assert.deepEqual((await read()).counts, [13, 13, 12, 12]);
  console.log(
    "50 simultaneous votes retained through reveal on local Netlify Blobs server",
  );
} finally {
  await server.stop();
  await rm(directory, { recursive: true, force: true });
}
