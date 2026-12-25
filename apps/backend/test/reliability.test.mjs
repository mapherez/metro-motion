import { test } from "node:test";
import assert from "node:assert/strict";
import { formatMetroTime } from "@metro/shared-utils";
import { Snapshot } from "@metro/shared-types";
import { Ingestor } from "../dist/ingestor.js";
import { computeServiceStatus } from "../dist/service-hours.js";
import { FakeRedis, logger, settings, nextTurn } from "./helpers.mjs";

const noon = Date.parse("2026-01-15T12:00:00Z") / 1000;
const row = (at, stop = "RM", id = "7C", dest = "54") => ({
  stop_id: stop,
  hora: formatMetroTime(at),
  comboio: id,
  destino: dest,
  tempoChegada1: 42,
});
function setup(request) {
  const redis = new FakeRedis();
  const config = settings({ mock: false });
  let now = noon;
  const poller = new Ingestor(config, redis, logger, {
    now: () => new Date(now * 1000),
    fetchEndpoint: async (endpoint) => request(endpoint, now),
  });
  return {
    advance: (seconds) => {
      now += seconds;
    },
    poll: () => poller.pollOnce(),
    get: async () => Snapshot.parse(JSON.parse(await redis.get(config.redis.snapshotKey))),
  };
}

void test("a fresh disruption is visible before a slow failed ETA request finishes, including on cold start", async () => {
  let reject;
  const { poll, get } = setup(async (name) => {
    if (name === "estadoLinha/todos") return { resposta: { verde: "Serviço interrompido" } };
    if (name.includes("tempoEspera"))
      return new Promise((_, fail) => {
        reject = fail;
      });
    return { resposta: [] };
  });
  const pending = poll();
  await nextTurn();
  const current = (await get()).lines.verde;
  assert.equal(current.status.interruptedAt, noon);
  assert.equal(current.dataObservedAt, null);
  reject(new Error("offline"));
  await pending;
  assert.deepEqual((await get()).lines.verde, current);
});

void test("operator status can interrupt, fail and recover independently of old train observations", async () => {
  let message = "Ok",
    code = 200;
  const { advance, poll, get } = setup(async (name, now) => {
    if (name === "estadoLinha/todos") return { codigo: code, resposta: { verde: message } };
    if (name.includes("tempoEspera") && now > noon) throw new Error("offline");
    if (name.includes("tempoEspera")) return { resposta: [row(now)] };
    return { resposta: [] };
  });
  await poll();
  advance(60);
  message = "Circulação interrompida";
  await poll();
  const stopped = (await get()).lines.verde;
  assert.equal(stopped.dataObservedAt, noon);
  assert.equal(stopped.status.interruptedAt, noon + 60);
  assert.equal(stopped.status.observedAt, noon + 60);
  advance(60);
  message = "Ok";
  await poll();
  const resumed = (await get()).lines.verde;
  assert.equal(resumed.status.resumedAt, noon + 120);
  assert.equal(resumed.status.interruptedAt, noon + 60);
  assert.equal(resumed.dataObservedAt, noon);
  advance(60);
  code = 500;
  message = "Serviço interrompido";
  await poll();
  assert.deepEqual((await get()).lines.verde, resumed);
});

void test("two nonempty but stale observations trigger fallback as well", async () => {
  let lineCalls = 0;
  const { advance, poll, get } = setup(async (name, now) => {
    if (name === "tempoEspera/Estacao/todos") return { resposta: [row(now - 90)] };
    if (name.startsWith("tempoEspera/Linha")) lineCalls++;
    return { resposta: name.endsWith("/Verde") ? [row(now)] : [] };
  });
  await poll();
  advance(2);
  await poll();
  assert.equal(lineCalls, 4);
  assert.equal((await get()).lines.verde.dataObservedAt, noon + 2);
});

void test("partial coverage probes only repeatedly missing lines, with a cooldown", async () => {
  const requested = [];
  const { advance, poll, get } = setup(async (name, now) => {
    if (name === "tempoEspera/Estacao/todos")
      return { resposta: [row(now), row(now, "RB", "1A", "42"), row(now, "LU", "1B", "48")] };
    if (name.startsWith("tempoEspera/Linha")) requested.push(name);
    return { resposta: name.endsWith("/Vermelha") ? [row(now, "OR", "1D", "38")] : [] };
  });
  await poll();
  advance(2);
  await poll();
  advance(2);
  await poll();
  assert.deepEqual(requested, ["tempoEspera/Linha/Vermelha"]);
  assert.equal((await get()).lines.vermelha.dataObservedAt, noon + 2);
});

void test("reviewed exceptions override normal hours only within their boundaries", () => {
  const check = (iso) => computeServiceStatus(new Date(iso));
  assert.equal(check("2026-12-24T21:59:59Z").open, true);
  assert.deepEqual(check("2026-12-24T22:00:00Z"), { open: false, msUntilOpen: 36000000 });
  assert.deepEqual(check("2026-12-25T07:59:59Z"), { open: false, msUntilOpen: 1000 });
  assert.equal(check("2026-12-25T08:00:00Z").open, true);
  assert.equal(check("2026-12-31T12:00:00Z").open, true);
});

void test("a restart after the prediction TTL retains recent disruption history", async () => {
  const config = settings({ mock: false }),
    redis = new FakeRedis();
  let at = noon;
  redis.shared.now = () => at * 1000;
  const poll = async (message) =>
    new Ingestor(config, redis, logger, {
      now: () => new Date(at * 1000),
      fetchEndpoint: async (name) =>
        name === "estadoLinha/todos" ? { resposta: { verde: message } } : { resposta: [] },
    }).pollOnce();
  await poll("Serviço interrompido");
  at += 65;
  assert.equal(await redis.get(config.redis.snapshotKey), null);
  await poll("Ok");
  const { status } = JSON.parse(await redis.get(config.redis.snapshotKey)).lines.verde;
  assert.equal(status.interruptedAt, noon);
  assert.equal(status.resumedAt, noon + 65);
});
