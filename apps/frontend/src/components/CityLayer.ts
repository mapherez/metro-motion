import { GridLayer, type Coords } from "leaflet";
import url from "../assets/lisboa.bin?url";
import type { Theme } from "../state";

// Local OpenFreeMap extract. Drawing the same vectors at each tile zoom keeps
// the basemap independent of the live service and the station hit targets.
type Tile = [number, number, Record<string, Path2D>];
let pending: Promise<Tile[]> | undefined;
export function loadStreets() {
  return (pending ??= fetch(url).then(async (response) => {
    if (!response.ok || !response.body) throw Error("Mapa indisponível");
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    const tiles: [number, number, Record<string, string>][] = await new Response(stream).json();
    return tiles.map(([x, y, paths]): Tile => [
      x,
      y,
      Object.fromEntries(Object.entries(paths).map(([name, d]) => [name, new Path2D(d)])),
    ]);
  }));
}
const layers: [string, string, string, number?][] = [
  ["city", "#151b22", "#eaebe8"],
  ["forest", "#101f1b", "#d8e6d9"],
  ["apron", "#141a20", "#e3e5e4"],
  ["water", "#091622", "#c8dde7"],
  ["river", "#091622", "#c8dde7", 6],
  ["runway", "#262d35", "#cbd1d3", 8],
  ["rail", "#232931", "#d2d3d5", 3],
  ["local", "#262d36", "#d6d8d9", 1.35],
  ["road", "#2c343e", "#ced1d2", 2.4],
  ["major", "#343e48", "#c2c7cb", 3.6],
];
export class CityLayer extends GridLayer {
  constructor(
    private data: Tile[],
    private theme: Theme,
  ) {
    super({ noWrap: true, keepBuffer: 1, updateWhenIdle: false });
  }
  createTile(coords: Coords) {
    const canvas = document.createElement("canvas"),
      ratio = Math.min(devicePixelRatio, 2);
    const size = this.getTileSize().x,
      scale = 2 ** (coords.z - 12);
    canvas.width = canvas.height = Math.round(size * ratio);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineJoin = ctx.lineCap = "round";
    for (const [x, y, paths] of this.data) {
      const dx = x * scale - coords.x,
        dy = y * scale - coords.y;
      if (dx >= 1 || dy >= 1 || dx + scale <= 0 || dy + scale <= 0) continue;
      ctx.save();
      ctx.translate(dx * size, dy * size);
      ctx.beginPath();
      ctx.rect(0, 0, size * scale, size * scale);
      ctx.clip();
      const k = (size * scale * 3) / 4096;
      ctx.scale(k, k);
      for (const [name, dark, light, width] of layers) {
        if (!paths[name]) continue;
        ctx.fillStyle = ctx.strokeStyle = this.theme === "dark" ? dark : light;
        if (width) {
          ctx.lineWidth = width / Math.sqrt(k);
          ctx.stroke(paths[name]);
        } else ctx.fill(paths[name]);
      }
      ctx.restore();
    }
    return canvas;
  }
}
