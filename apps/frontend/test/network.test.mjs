import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { lineOrder, lineNames } from "@metro/station-data";
import { circulation, emptySnapshot } from "@metro/shared-utils";
import { points, geometry, rail } from "../src/diagram.ts";
import { network, board, reachable, findTrain, nextStops } from "../src/network.ts";
import { TrainGlyph } from "../src/components/TrainGlyph.tsx";

const now = Date.parse("2026-01-15T12:00:00Z") / 1000;
const arrival = (seconds, id = "7C", overrides = {}) => ({
  trainId: id,
  etaSeconds: seconds,
  destinoId: "54",
  destination: "Cais do Sodré",
  direction: 1,
  observedAt: now,
  arrivalAt: now + seconds,
  ...overrides,
});
function fixture() {
  const s = emptySnapshot(now);
  const green = s.lines.verde;
  green.dataObservedAt = now;
  green.status = { message: "Circulação normal", type: "0", summary: "normal", observedAt: now };
  green.stations.find((a) => a.stationId === "AM").arrivals = [
    arrival(351, "5C"),
    arrival(50),
    arrival(60, "7C"),
    arrival(3, "9C", { leavingService: true }),
    arrival(2, "6C", { observedAt: now - 31 }),
  ];
  green.trains = [
    {
      id: "7C",
      line: "verde",
      journeyId: "verde:7C:1",
      validUntil: now + 30,
      direction: 1,
      from: "AE",
      to: "AM",
      destinationId: "54",
    },
  ];
  return s;
}

void test("the diagram covers all stations and the shared train always scales uniformly", () => {
  assert.equal(Object.keys(points).length, 50);
  for (const line of lineNames) {
    assert.ok(geometry[line]);
    for (const [i, id] of lineOrder[line].entries()) {
      const { x, y, angle } = rail(line)(i);
      assert.deepEqual([x, y], points[id], id);
      assert.ok(Number.isFinite(angle));
      assert.ok(x > 0 && x < 1600 && y > 0 && y < 1800);
    }
    for (const size of [16.8, 25, 32]) {
      const html = renderToStaticMarkup(createElement(TrainGlyph, { line, size }));
      assert.match(html, /viewBox="0 0 32 16"/);
      assert.match(html, /preserveAspectRatio="xMidYMid meet"/);
      const [, w, h] = html.match(/width="([^"]+)" height="([^"]+)"/);
      assert.ok(Math.abs(Number(w) / Number(h) - 2) < 1e-8);
      assert.ok(html.includes("var(--car)") && html.includes("var(--glass)"));
      assert.doesNotMatch(html, /gradient|filter|shadow/i);
    }
  }
});

void test("arrival groups deduplicate, keep short journeys and recommend only reachable trains", () => {
  const s = fixture();
  s.lines.verde.stations
    .find((a) => a.stationId === "AM")
    .arrivals.push(arrival(22, "3C", { destinoId: "53", destination: "Martim Moniz" }));
  const net = network(s, now);
  const rows = board(net, "AM");
  const row = rows.find((r) => r.destination === "Cais do Sodré");
  assert.deepEqual(
    row.items.map((a) => a.trainId),
    ["7C", "5C"],
  );
  assert.equal(rows.find((r) => r.destination === "Martim Moniz").items[0].trainId, "3C");
  assert.equal(reachable(row, 3, now).trainId, "5C");
  assert.equal(reachable(row, 5, now), undefined);
  assert.equal(findTrain(net, "verde", row.items[0]).journeyId, "verde:7C:1");
  assert.equal(findTrain(net, "verde", arrival(50, "7C", { direction: -1 })), undefined);
  assert.deepEqual(
    nextStops(net, net.verde.trains[0]).map((s) => s.station),
    ["AM"],
  );
});

void test("stale, unavailable and suspended are distinct from normal circulation", () => {
  const s = fixture();
  const expired = network(s, now + 30);
  assert.equal(expired.verde.current, "normal");
  assert.equal(expired.verde.trains.length, 0);
  assert.equal(expired.verde.arrivalsAt("AM").length, 0);
  assert.equal(network(s, now + 120).verde.current, "unknown");
  assert.equal(circulation("Prevê-se a interrupção do serviço amanhã"), "warning");
  assert.equal(circulation("Circulação retomada"), "normal");
  s.lines.verde.status.message = "Circulação interrompida";
  const net = network(s, now);
  assert.equal(net.verde.trains.length, 0);
  assert.equal(net.verde.arrivalsAt("AM").length, 0);
  assert.equal(net.vermelha.blocked, false);
  s.lines.verde.status.message = "Circulação interrompida entre Roma e Alameda";
  const partial = network(s, now);
  assert.equal(partial.verde.blocked, false);
  assert.deepEqual(partial.verde.section, ["RM", "AE", "AM"]);
  assert.equal(partial.verde.trains.length, 0);
  assert.equal(partial.verde.arrivalsAt("AM").length, 0);
  s.serviceOpen = false;
  assert.ok(lineNames.every((l) => network(s, now)[l].blocked));
});

void test("a conflicting X report prompts confirmation, a superseded or old report cannot reopen an incident", () => {
  const s = fixture();
  const x = {
    available: true,
    checkedAt: now,
    items: [{ publishedAt: now - 20, title: "Linha Verde: circulação interrompida" }],
  };
  assert.equal(network(s, now, { x }).verde.conflict, true);
  assert.equal(network(s, now, { x }).verde.arrivalsAt("AM").length, 0);
  s.lines.verde.status.resumedAt = now - 10;
  assert.equal(network(s, now, { x }).verde.conflict, false);
  delete s.lines.verde.status.resumedAt;
  x.items[0].publishedAt = now - 1000;
  assert.equal(network(s, now, { x }).verde.conflict, false);
});

void test("a resumption cannot restore predictions that predate it", () => {
  const s = fixture();
  const status = s.lines.verde.status;
  status.interruptedAt = now - 20;
  status.resumedAt = now + 5;
  status.observedAt = now + 5;
  s.lines.verde.trains[0].observedAt = now;
  let green = network(s, now + 6).verde;
  assert.equal(green.resumed, true);
  assert.equal(green.recent, false);
  assert.deepEqual(green.arrivalsAt("AM"), []);
  assert.equal(green.trains.length, 0);
  s.lines.verde.stations
    .find((a) => a.stationId === "AM")
    .arrivals.push(arrival(55, "4C", { observedAt: now + 5 }));
  s.lines.verde.trains[0].observedAt = now + 5;
  green = network(s, now + 6).verde;
  assert.equal(green.arrivalsAt("AM")[0].trainId, "4C");
  assert.equal(green.trains.length, 1);
});

void test("Green line restoration on X waits for API agreement and fresh observations, without affecting Red", () => {
  const s = fixture();
  const green = s.lines.verde;
  const red = s.lines.vermelha;
  red.stations.find((a) => a.stationId === "AM").arrivals = [
    arrival(140, "R", { destination: "São Sebastião" }),
  ];
  green.status.message = "Circulação interrompida";
  green.status.interruptedAt = now - 20;
  green.trains[0].observedAt = now;
  const x = {
    available: true,
    checkedAt: now,
    items: [{ line: "verde", publishedAt: now + 1, title: "Linha Verde · Circulação retomada" }],
  };
  const assess = () => network(s, now + 4, { x });
  assert.ok(assess().verde.conflict);
  assert.equal(assess().verde.trains.length, 0);
  assert.equal(assess().vermelha.arrivalsAt("AM").length, 1);
  green.status.message = "Circulação normal";
  green.status.resumedAt = now + 2;
  green.status.observedAt = now + 2;
  assert.equal(assess().verde.conflict, false);
  assert.equal(assess().verde.arrivalsAt("AM").length, 0);
  assert.equal(assess().verde.trains.length, 0);
  green.trains[0].observedAt = now + 3;
  green.stations.find((a) => a.stationId === "AM").arrivals = [
    arrival(50, "7C", { observedAt: now + 3 }),
  ];
  const net = assess();
  assert.equal(findTrain(net, "verde", net.verde.arrivalsAt("AM")[0]), green.trains[0]);
  assert.equal(net.vermelha.arrivalsAt("AM").length, 1);
});
