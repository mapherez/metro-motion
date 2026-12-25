import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { SnapshotStream } from "../dist/sse.js";
import { toSnapshot } from "@metro/shared-utils";
import { FakeRedis, logger, nextTurn } from "./helpers.mjs";

class Client extends EventEmitter {
  destroyed = false;
  writableEnded = false;
  writableLength = 0;
  frames = [];
  acceptsWrites = true;
  write(frame) {
    this.frames.push(frame);
    return this.acceptsWrites;
  }
  destroy() {
    this.destroyed = true;
    this.emit("close");
  }
}
void test("stream ignores invalid payloads and bounds slow-client buffering", async () => {
  const redis = new FakeRedis();
  const stream = new SnapshotStream(redis, "events", logger);
  await nextTurn();
  const slow = new Client();
  const healthy = new Client();
  stream.add(slow, null);
  stream.add(healthy, null);
  await redis.publish("events", "{}");
  assert.equal(healthy.frames.length, 1);
  slow.acceptsWrites = false;
  await redis.publish("events", JSON.stringify(toSnapshot([])));
  assert.equal(slow.destroyed, false, "one bounded snapshot is allowed to drain");
  assert.equal(healthy.frames.length, 2);
  await redis.publish("events", JSON.stringify(toSnapshot([])));
  assert.equal(slow.destroyed, true, "a second frame while blocked disconnects the slow reader");
  const draining = new Client();
  draining.acceptsWrites = false;
  stream.add(draining, null);
  draining.emit("drain");
  draining.acceptsWrites = true;
  await redis.publish("events", JSON.stringify(toSnapshot([])));
  assert.equal(draining.destroyed, false);
  await stream.close();
  assert.equal(healthy.destroyed, true);
  assert.equal(redis.shared.clients.size, 1);
});

void test("compact streams refresh metadata on first frame, reconnect and catalog change only", async () => {
  const redis = new FakeRedis();
  const stream = new SnapshotStream(redis, "events", logger);
  await nextTurn();
  const compact = new Client(),
    full = new Client(),
    cold = new Client();
  const snapshot = toSnapshot([]);
  stream.add(compact, snapshot, true);
  stream.add(full, snapshot);
  stream.add(cold, null, true);
  await redis.publish("events", JSON.stringify(snapshot));
  assert.match(compact.frames[0], /"metadata":/);
  assert.doesNotMatch(compact.frames[1], /"metadata":/);
  assert.match(compact.frames[1], /"lines":/);
  assert.match(cold.frames[1], /"metadata":/);
  assert.match(full.frames[1], /"metadata":/);
  const updated = { ...snapshot, metadata: snapshot.metadata.slice(1) };
  await redis.publish("events", JSON.stringify(updated));
  assert.match(compact.frames[2], /"metadata":/);
  const reconnect = new Client();
  stream.add(reconnect, updated, true);
  assert.match(reconnect.frames[0], /"metadata":/);
  await stream.close();
});
