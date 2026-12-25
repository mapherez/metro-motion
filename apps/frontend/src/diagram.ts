import { lineOrder, lineNames, type LineName } from "@metro/station-data";
import { stationMetadata } from "@metro/station-data/metadata";

// Local Web Mercator coordinates. Each z12 tile spans 1000 drawing units.
export const origin = [1943, 1568] as const;
export type Point = [number, number];
export function project(lon: number, lat: number): Point {
  return [
    (((lon + 180) / 360) * 4096 - origin[0]) * 1000,
    ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 2048 - origin[1]) * 1000,
  ];
}
export const points: Record<string, Point> = Object.fromEntries(
  stationMetadata.flatMap((s) =>
    s.lon === undefined || s.lat === undefined ? [] : [[s.id, project(s.lon, s.lat)]],
  ),
);
export const major = [
  "AM",
  "CG",
  "MP",
  "OR",
  "SS",
  "SA",
  "BC",
  "AP",
  "OD",
  "RB",
  "CS",
  "RA",
  "SP",
  "TE",
];

// Interpolate between geographical anchors, preserving each station index.
// Both the route and the train tangent come from the same cubic curve.
function buildRoute(line: LineName) {
  const stops = lineOrder[line].map((id) => points[id]);
  const segments = stops.slice(1).map((b, i) => {
    const a = stops[i],
      before = stops[i - 1] ?? a,
      after = stops[i + 2] ?? b;
    const c = a.map((x, j) => x + (b[j] - before[j]) / 6);
    const d = b.map((x, j) => x - (after[j] - a[j]) / 6);
    return { a, b, c, d };
  });
  const path = "M" + stops[0] + segments.map(({ b, c, d }) => "C" + c + " " + d + " " + b).join("");
  function at(position: number) {
    const p = Math.min(segments.length, Math.max(0, position)),
      i = Math.min(Math.floor(p), segments.length - 1);
    const { a, b, c, d } = segments[i],
      t = p - i,
      u = 1 - t;
    const value = (j: number) =>
      u * u * u * a[j] + 3 * u * u * t * c[j] + 3 * u * t * t * d[j] + t * t * t * b[j];
    const slope = (j: number) =>
      u * u * (c[j] - a[j]) + 2 * t * u * (d[j] - c[j]) + t * t * (b[j] - d[j]);
    return { x: value(0), y: value(1), angle: (Math.atan2(slope(1), slope(0)) * 180) / Math.PI };
  }
  return { path, at };
}
const routes = new Map(lineNames.map((l) => [l, buildRoute(l)]));
export const rail = (line: LineName) => routes.get(line)!.at;
export const geometry = Object.fromEntries(
  lineNames.map((l) => [l, routes.get(l)!.path]),
) as Record<LineName, string>;
