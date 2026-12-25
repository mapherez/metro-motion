import { origin } from "./diagram";

// lisboa.bin covers a rectangle of complete Web Mercator tiles at z12.
// East and south refer to the outside edge of the last tile.
export const city = { west: 1942, north: 1567, east: 1946, south: 1571 };
export function minimumZoom(width: number, height: number) {
  const scale = Math.max(width / (city.east - city.west), height / (city.south - city.north));
  return 12 + Math.log2(scale / 256);
}

export function trainCenter(
  x: number,
  y: number,
  zoom: number,
  height: number,
  anchor: number,
): [number, number] {
  const tile = 256 * 2 ** (zoom - 12);
  return [(origin[0] + x / 1000) * tile, (origin[1] + y / 1000) * tile + height / 2 - anchor];
}
