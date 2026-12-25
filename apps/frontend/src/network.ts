import type { Bulletins, LineName, Snapshot, StationArrival, Train } from "@metro/shared-types";
import { lineOrder, destinos } from "@metro/station-data";
import { stationById } from "@metro/station-data/stations";
import { blockedSection, circulation, lineState, normalizeText } from "@metro/shared-utils";
import { freshArrivals, LINE_LABEL } from "./format";

export const lines: LineName[] = ["azul", "amarela", "verde", "vermelha"];
export const color = (line: LineName) => ({ "--color": `var(--${line})` }) as React.CSSProperties;
export const nameOf = (id: string) => stationById[id]?.name ?? id;
const timeFormatter = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  hour: "2-digit",
  minute: "2-digit",
});
const dateFormatter = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "short",
});
export const time = (at: number) => timeFormatter.format(at * 1000);
export const date = (at: number) => dateFormatter.format(at * 1000);
export const terminus = (line: LineName, direction: number) =>
  lineOrder[line][direction > 0 ? lineOrder[line].length - 1 : 0];
export const trainPath = (train: Train) => `/train/${encodeURIComponent(train.journeyId)}`;

function assess(line: LineName, snapshot: Snapshot | null, now: number, sources?: Bulletins) {
  const data = snapshot?.lines[line],
    status = data?.status;
  const closed = snapshot?.serviceOpen === false;
  const current = lineState(status, now);
  const x = sources?.x;
  const posts =
    x?.available && x.checkedAt && now - x.checkedAt < 150
      ? x.items.filter(
          (item) =>
            now - item.publishedAt < 900 &&
            now >= item.publishedAt &&
            (item.line === line || normalizeText(item.title).includes("linha " + line)) &&
            ["normal", "partial", "stopped"].includes(circulation(item.title)),
        )
      : [];
  const post = posts[0];
  const social = post ? circulation(post.title) : "unknown";
  const conflict =
    !!post &&
    ((social === "normal" &&
      (current === "stopped" || current === "partial") &&
      (status?.interruptedAt ?? 0) < post.publishedAt) ||
      (social !== "normal" &&
        (current === "unknown" || current === "normal") &&
        !(status?.resumedAt && status.resumedAt >= post.publishedAt)));
  const resumedAt = Math.max(
    status?.resumedAt ?? 0,
    social === "normal" && current === "normal" ? post.publishedAt : 0,
  );
  const resumed = current === "normal" && !conflict && resumedAt > 0 && now - resumedAt < 1800;
  const recent =
    data?.dataObservedAt != null &&
    now - data.dataObservedAt < 30 &&
    data.dataObservedAt >= resumedAt;
  const blocked = closed || current === "stopped" || conflict;
  const section = current === "partial" && status ? blockedSection(line, status.message) : [];
  const issue =
    !closed &&
    (conflict || current === "partial" || current === "stopped" || current === "warning");
  const label = closed
    ? "Encerrada"
    : conflict
      ? "A confirmar"
      : current === "stopped"
        ? "Interrompida"
        : current === "partial"
          ? "Parcial"
          : current === "warning"
            ? "Aviso"
            : resumed
              ? "Retomada"
              : current === "normal"
                ? "Normal"
                : recent
                  ? "Previsões"
                  : "Sem dados";
  const message = closed
    ? "Serviço encerrado"
    : conflict
      ? "Informações por confirmar. Consulte as mensagens do Metro antes de viajar."
      : current === "unknown"
        ? recent
          ? "Há previsões, mas o estado da circulação está por confirmar."
          : "Sem previsões recentes ou estado confirmado."
        : status?.message;
  // Once circulation resumes, only observations from the new period count.
  const trains = blocked
    ? []
    : (data?.trains.filter(
        (t) =>
          (!resumedAt || t.observedAt >= resumedAt) &&
          now < t.validUntil &&
          !(t.retiringAt !== undefined && now >= t.retiringAt + 0.8) &&
          !section.includes(t.from) &&
          !section.includes(t.to),
      ) ?? []);
  function usable(station: string, items: StationArrival[]) {
    if (blocked || section.includes(station)) return [];
    return freshArrivals(items, now).filter((a) => {
      if ((a.observedAt ?? 0) < resumedAt) return false;
      if (!section.length) return true;
      const order = lineOrder[line];
      const end =
        destinos[a.destinoId ?? ""]?.terminal ??
        order.find((id) => normalizeText(nameOf(id)) === normalizeText(a.destination ?? ""));
      if (!end) return false;
      const from = order.indexOf(station),
        to = order.indexOf(end);
      return !section.some(
        (id) => order.indexOf(id) >= Math.min(from, to) && order.indexOf(id) <= Math.max(from, to),
      );
    });
  }
  function arrivalsAt(station: string) {
    return usable(
      station,
      data?.stations.find((s) => s.stationId === station)?.arrivals ?? [],
    ).filter((a) => !a.leavingService);
  }
  return {
    line,
    data,
    status,
    post,
    posts,
    resumedAt,
    usable,
    current,
    closed,
    conflict,
    section,
    recent,
    resumed,
    blocked,
    issue,
    label,
    message,
    trains,
    arrivalsAt,
  };
}

export function network(snapshot: Snapshot | null, now: number, sources?: Bulletins) {
  return Object.fromEntries(
    lines.map((line) => [line, assess(line, snapshot, now, sources)]),
  ) as Record<LineName, ReturnType<typeof assess>>;
}
export type Network = ReturnType<typeof network>;
export type Row = { line: LineName; destination: string; items: StationArrival[]; reason?: string };
export function board(net: Network, station: string) {
  const rows: Row[] = [];
  for (const line of stationById[station].lines) {
    const status = net[line];
    const reason = status.section.includes(station)
      ? "Troço afetado"
      : status.blocked
        ? status.label
        : undefined;
    if (reason) {
      rows.push({ line, destination: "Linha " + LINE_LABEL[line], items: [], reason });
      continue;
    }
    const items = status.arrivalsAt(station);
    for (const direction of [1, -1]) {
      const end = terminus(line, direction);
      if (end === station) continue;
      const candidates = items.filter(
        (a) =>
          a.direction === direction &&
          a.destination &&
          normalizeText(a.destination) !== normalizeText(nameOf(station)),
      );
      const destinations = new Set(candidates.map((a) => a.destination!));
      if (!destinations.size) destinations.add(nameOf(end));
      for (const destination of destinations) {
        const group = candidates.filter((a) => a.destination === destination);
        rows.push({
          line,
          destination,
          items: group.filter((a, i) => group.findIndex((b) => b.trainId === a.trainId) === i),
        });
      }
    }
  }
  return rows;
}
export function findTrain(net: Network, line: LineName, item?: StationArrival) {
  if (!item) return;
  return net[line].trains.find(
    (t) =>
      t.id === item.trainId &&
      t.direction === item.direction &&
      t.destinationId === item.destinoId &&
      t.retiringAt === undefined,
  );
}
export function reachable(row: Row, minutes: number, now: number) {
  return row.items
    .slice(0, 2)
    .find(
      (a) => !a.leavingService && a.direction && (a.arrivalAt ?? 0) >= now + (minutes + 1) * 60,
    );
}
export function nextStops(net: Network, train: Train) {
  const order = [...lineOrder[train.line]];
  if (train.direction === -1) order.reverse();
  return order.slice(order.indexOf(train.to)).flatMap((station) => {
    const item = net[train.line]
      .arrivalsAt(station)
      .find((a) => findTrain(net, train.line, a) === train);
    return item ? [{ station, item }] : [];
  });
}
