import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { CRS, latLngBounds, map as leafletMap, point, type Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ArrowsPointingOutIcon,
  InformationCircleIcon,
  MinusIcon,
  PlusIcon,
  ViewfinderCircleIcon,
} from "@heroicons/react/24/outline";
import { PauseIcon, PlayIcon } from "@heroicons/react/20/solid";
import { stationById } from "@metro/station-data/stations";
import { lineOrder } from "@metro/station-data";
import type { LineName, Train } from "@metro/shared-types";
import { geometry, points, major, origin, rail } from "../diagram";
import { lines, nameOf, color, type Network } from "../network";
import { LINE_LABEL } from "../format";
import { useSnapshotStore } from "../state";
import { CityLayer, loadStreets } from "./CityLayer";
import { MapTrains } from "./MapTrains";
import { city, minimumZoom } from "../camera";
import { useTrainCamera } from "./useTrainCamera";

const cityBounds = latLngBounds(
  CRS.EPSG3857.pointToLatLng(point(city.west * 256, city.north * 256), 12),
  CRS.EPSG3857.pointToLatLng(point(city.east * 256, city.south * 256), 12),
);

type Props = {
  net: Network;
  active?: LineName;
  station?: string;
  resetKey: number;
  tracked?: Train;
  followRequest: number;
  dismiss: () => void;
  journey?: string;
  closeUp: boolean;
  select: (id: string) => void;
  follow: (t: Train) => void;
  goLine: (l: LineName) => void;
  info: () => void;
  wide: boolean;
  panelKey: string;
};
type View = { scale: number; x: number; y: number; mobile: boolean };
const base = point(origin[0] * 256, origin[1] * 256);
const pixels = (zoom: number) => 0.256 * 2 ** (zoom - 12);
function frame(map: LeafletMap, station: string, closeUp: boolean, wide: boolean) {
  const { x: w, y: h } = map.getSize(),
    mobile = w < 800;
  const panel = document.querySelector<HTMLElement>("#panel");
  const left = wide || mobile ? 0 : (panel?.getBoundingClientRect().right ?? 0);
  const bottom = mobile && !wide ? Math.max(h * 0.28, panel?.offsetTop ?? h) : h;
  const top = mobile ? 65 : 70;
  const dock = mobile && wide ? document.querySelector<HTMLElement>(".legend") : null;
  const footer = dock?.offsetHeight ? h - dock.offsetTop : mobile ? 48 : 53;
  const area = bottom - top - footer;
  const near = !wide && (closeUp || (mobile && area < 240));
  const [x, y] = near ? points[station] : [758, 1064];
  const scale = near
    ? mobile
      ? Math.max(0.82, Math.min(1.38, area / 205))
      : 1.42
    : Math.min((w - left - (mobile ? 48 : 136)) / 1416, (area - (mobile ? 25 : 62)) / 1270);
  const zoom = Math.min(16, Math.max(11, 12 + Math.log2(Math.max(0.12, scale) / 0.256)));
  const offset = point(-left / 2, h / 2 - top - area * (near && mobile ? 0.6 : 0.5));
  const center = base
    .multiplyBy(2 ** (zoom - 12))
    .add(point(x, y).multiplyBy(pixels(zoom)))
    .add(offset);
  map.setView(map.unproject(center, zoom), zoom, { animate: false });
}

function activate(e: KeyboardEvent, action: () => void) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    action();
  }
}
const track = lines.flatMap((l) =>
  Array.from({ length: (lineOrder[l].length - 1) * 8 }, (_, i) => rail(l)(i / 8)),
);
const short: Record<string, string> = {
  MP: "Marquês",
  BC: "Baixa",
  CG: "C. Grande",
  SS: "S. Sebastião",
  SP: "S. Apolónia",
};
function labelLayout(station: string | undefined, k: number, mobile: boolean, active?: LineName) {
  const used: { x: number; y: number; w: number; h: number }[] = [];
  const order = new Set([
    ...(station ? [station] : []),
    ...major,
    ...(active ? lineOrder[active] : []),
    "AE",
    "OL",
    "LU",
    "CU",
    "JZ",
    "PO",
    "CP",
    "BV",
    "AR",
    "MO",
    "AL",
    ...Object.keys(points),
  ]);
  return Array.from(order).flatMap((id) => {
    const selected = id === station,
      main = major.includes(id);
    if (
      !selected &&
      !main &&
      k < (mobile ? 0.41 : 0.68) &&
      !(k > 0.48 && ["AE", "JZ", "LU", "BV", "AL", "PO", "AR", "OL", "CP"].includes(id))
    )
      return [];
    if (!selected && !main && active && !stationById[id].lines.includes(active) && k < 0.8)
      return [];
    const text = (k < 0.44 && short[id]) || nameOf(id);
    const font = selected ? (mobile ? 12.5 : 15) : main ? (mobile ? 11 : 14.5) : mobile ? 11.5 : 13;
    const [a, b] = points[id],
      cx = a * k,
      cy = b * k;
    const w = text.length * font * 0.55 + (selected ? 16 : 4),
      h = font + (selected ? 10 : 4);
    const gap = mobile ? 8 : 12;
    const offsets = [
      [gap, -h - gap],
      [-gap - w, -h - gap],
      [gap, -h / 2],
      [-gap - w, -h / 2],
      [-w / 2, gap],
      [-w / 2, -h - gap],
      [gap, gap],
      [-gap - w, gap],
    ];
    const options =
      id === "RB"
        ? [6, 4, 0, 2]
        : id === "OR"
          ? [3, 7, 1, 5]
          : selected
            ? [0, 1, 6, 7, 2, 3]
            : ["RB", "AP", "OD", "RA", "SA", "MP", "SS", "BC", "TE", "JZ"].includes(id)
              ? [3, 5, 4, 2, 1, 0, 7, 6]
              : [2, 3, 4, 5, 0, 1, 6, 7];
    const choices = options
      .map((i) => ({ x: cx + offsets[i][0], y: cy + offsets[i][1], w, h }))
      .filter(
        (r) =>
          !used.some(
            (s) =>
              r.x < s.x + s.w + 4 && r.x + w + 4 > s.x && r.y < s.y + s.h + 4 && r.y + h + 4 > s.y,
          ),
      );
    const rect =
      choices.find(
        (r) =>
          !track.some(
            (p) =>
              p.x * k > r.x - 5 &&
              p.x * k < r.x + w + 5 &&
              p.y * k > r.y - 5 &&
              p.y * k < r.y + h + 5,
          ),
      ) ?? (selected ? choices[0] : undefined);
    if (!rect) return [];
    used.push(rect);
    return [{ id, text, selected, main, font, ...rect }];
  });
}

export function MetroMap({
  net,
  active,
  station,
  resetKey,
  tracked,
  followRequest,
  dismiss,
  journey,
  select,
  follow,
  goLine,
  info,
  wide,
  panelKey,
  closeUp,
}: Props) {
  const node = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<LeafletMap>();
  const [view, setView] = useState<View>();
  const [failed, setFailed] = useState(false);
  const { theme, paused, togglePaused, reducedMotion } = useSnapshotStore();
  const focus =
    station && Object.prototype.hasOwnProperty.call(points, station) ? station : undefined;
  const center =
    focus ?? (active ? lineOrder[active][Math.floor(lineOrder[active].length / 2)] : "AM");
  const network = useRef<SVGSVGElement>(null);
  const rendered = useRef<View>();
  const onEmpty = useRef(dismiss);
  const dragged = useRef(false);
  const previous = useRef({ resetKey, panelKey });
  useLayoutEffect(() => {
    onEmpty.current = dismiss;
  });
  useLayoutEffect(() => {
    rendered.current = view;
    if (network.current) network.current.style.transform = "";
  }, [view]);
  useLayoutEffect(() => {
    const instance = leafletMap(node.current!, {
      zoomControl: false,
      attributionControl: false,
      zoomAnimation: false,
      fadeAnimation: false,
      zoomSnap: 0,
      zoomDelta: 0.5,
      maxBounds: cityBounds,
      maxBoundsViscosity: 1,
      bounceAtZoomLimits: false,
      trackResize: false,
      maxZoom: 16,
      keyboard: true,
      worldCopyJump: false,
    });
    // Leaflet adds the class that makes the container fill the viewport.
    const size = instance.getSize();
    instance.setMinZoom(minimumZoom(size.x, size.y));
    const update = () => {
      const z = instance.getZoom(),
        o = base.multiplyBy(2 ** (z - 12)).subtract(instance.getPixelOrigin());
      setView({ x: o.x, y: o.y, scale: pixels(z), mobile: instance.getSize().x < 800 });
    };
    // Leaflet emits zoom on every pinch frame, before zoomend. Move the entire
    // SVG in layer coordinates without recalculating text placement mid-pinch.
    const projectOverlay = () => {
      const v = rendered.current,
        svg = network.current;
      if (!v || !svg) return;
      const zoom = instance.getZoom();
      const p = base.multiplyBy(2 ** (zoom - 12)).subtract(instance.getPixelOrigin());
      svg.style.transform = `translate3d(${p.x - v.x}px, ${p.y - v.y}px, 0) scale(${pixels(zoom) / v.scale})`;
    };
    instance.on("zoom", projectOverlay);
    // Leaflet normally bounces back after a pinch. Clamp both the live gesture
    // and its final projection before Leaflet starts that corrective pan.
    const constrain = () => {
      instance.panInsideBounds(cityBounds, { animate: false });
    };
    instance.on("viewprereset", () => {
      instance.once("move", constrain);
    });
    instance.on("move", (event) => {
      if ("pinch" in event) constrain();
    });
    instance.on("viewreset zoomend", update);
    instance.on("click", (event) => {
      const target = event.originalEvent.target;
      if (target instanceof Element && !target.closest(".network, .leaflet-control"))
        onEmpty.current();
    });
    // A React portal handles the click before Leaflet can discard it after a pan.
    instance.on("dragstart", () => {
      dragged.current = true;
    });
    setMap(instance);
    return () => {
      instance.off("zoom", projectOverlay);
      instance.off("viewreset zoomend", update);
      instance.remove();
    };
  }, []);
  useEffect(() => {
    if (!map) return;
    let alive = true,
      layer: CityLayer | undefined;
    void loadStreets()
      .then((data) => {
        if (alive) layer = new CityLayer(data, theme).addTo(map);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      layer?.remove();
    };
  }, [map, theme]);
  useLayoutEffect(() => {
    if (!map) return;
    // The reset request can arrive before the router has closed the details.
    // Wait for the overview so we measure the unobstructed map.
    const resetRequested = previous.current.resetKey !== resetKey;
    if (resetRequested && !wide) return;
    const openingLine = panelKey.startsWith("/line/") && previous.current.panelKey !== panelKey;
    // Station selection and dismissal keep the current view. useTrainCamera handles trains.
    if (!rendered.current || resetRequested || openingLine)
      frame(map, center, closeUp || (!!active && map.getSize().x < 800), wide);
    previous.current = { resetKey, panelKey };
  }, [map, center, panelKey, closeUp, wide, active, resetKey]);
  useLayoutEffect(() => {
    if (!map) return;
    const observer = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = map.getContainer();
      if (!w || !h) return;
      const size = map.getSize();
      if (size.x === w && size.y === h) return;
      map.invalidateSize();
      map.setMinZoom(minimumZoom(w, h));
      map.panInsideBounds(cityBounds, { animate: false });
      setView((v) => v && { ...v, mobile: w < 800 });
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  useTrainCamera(map, tracked, followRequest);
  const k = view?.scale ?? 1,
    mobile = view?.mobile ?? false;
  const labels = useMemo(() => labelLayout(focus, k, mobile, active), [focus, k, mobile, active]);
  const size = (mobile ? (k < 0.38 ? 15.5 : 24) : Math.min(29, Math.max(19, k * 40))) / k;
  const trains = lines.flatMap((l) => net[l].trains);
  const controls = [
    ...(!wide ? [["Só mapa", ArrowsPointingOutIcon, dismiss] as const] : []),
    ...(!reducedMotion
      ? [
          [
            paused ? "Retomar comboios" : "Pausar comboios",
            paused ? PlayIcon : PauseIcon,
            togglePaused,
          ] as const,
        ]
      : []),
    ["Ampliar", PlusIcon, () => map?.zoomIn()],
    ["Reduzir", MinusIcon, () => map?.zoomOut()],
    [
      "Repor mapa",
      ViewfinderCircleIcon,
      () => map && frame(map, center, closeUp || (!!active && map.getSize().x < 800), wide),
    ],
  ] as const;
  return (
    <>
      <div ref={node} className="city" role="region" aria-label="Mapa interativo de Lisboa" />
      {map &&
        view &&
        createPortal(
          <svg
            ref={network}
            className="network"
            onPointerDownCapture={(e) => {
              dragged.current = !e.isPrimary;
            }}
            onClickCapture={(e) => {
              if (e.detail && dragged.current) e.stopPropagation();
            }}
            style={{ left: view.x, top: view.y }}
            width={1600 * k}
            height={1800 * k}
            viewBox="0 0 1600 1800"
            data-active={active}
          >
            {lines.map((l) => (
              <g key={l} style={color(l)} opacity={active && active !== l ? 0.43 : 1}>
                <path
                  d={geometry[l]}
                  stroke={net[l].blocked ? "var(--inactive)" : "var(--color)"}
                  strokeWidth={(mobile ? 3.7 : 5.2) / k}
                  strokeDasharray={net[l].blocked ? `${9 / k} ${9 / k}` : undefined}
                  fill="none"
                  strokeLinecap="round"
                />
                <path
                  d={geometry[l]}
                  stroke="transparent"
                  strokeWidth={17 / k}
                  fill="none"
                  className="hit-line"
                  aria-label={"Linha " + LINE_LABEL[l]}
                  onClick={() => goLine(l)}
                />
              </g>
            ))}
            {Object.entries(points).map(([id, [x, y]]) => {
              const big = stationById[id].lines.length > 1 || id === focus;
              const r = (big ? (mobile ? 5 : 7) : mobile ? 2.75 : 4) / k;
              return (
                <g
                  className="pin"
                  key={id}
                  role="button"
                  aria-label={nameOf(id)}
                  tabIndex={0}
                  transform={`translate(${x} ${y})`}
                  onClick={() => select(id)}
                  onKeyDown={(e) => activate(e, () => select(id))}
                >
                  <circle
                    r={r}
                    fill="var(--stop)"
                    stroke="var(--rim)"
                    strokeWidth={(big ? 2.3 : 1.3) / k}
                  />
                  {big && <circle r={r * 0.45} fill="var(--rim)" />}
                  <circle r={(mobile ? 10 : 9) / k} fill="transparent" />
                </g>
              );
            })}
            <g transform={`scale(${1 / k})`}>
              {labels.map(({ x, y, w, h, selected, id, text, font, main }) => (
                <g
                  className={selected ? "label chosen" : "label"}
                  key={id}
                  onClick={() => select(id)}
                  aria-hidden="true"
                >
                  {selected && <rect x={x} y={y} width={w} height={h} rx={6} />}
                  <text
                    x={x + w / 2}
                    y={y + h / 2 + font * 0.35}
                    textAnchor="middle"
                    fontWeight={selected ? 690 : main ? 610 : 500}
                    fontSize={font}
                  >
                    {text}
                  </text>
                </g>
              ))}
            </g>
            <MapTrains trains={trains} size={size} journey={journey} follow={follow} />
          </svg>,
          map.getPanes().overlayPane,
        )}
      <div className="map-tools">
        {controls.map(([label, Icon, action]) => (
          <button key={label} aria-label={label} title={label} onClick={action}>
            <Icon className="ic" />
          </button>
        ))}
      </div>
      <div className="attribution">
        <button onClick={info}>
          <InformationCircleIcon className="ic" />
          Posições estimadas
        </button>
        <span>
          {failed ? "Fundo indisponível · " : null}
          <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
            OpenFreeMap
          </a>{" "}
          ·{" "}
          <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
            © OpenMapTiles
          </a>{" "}
          ·{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap
          </a>
        </span>
      </div>
    </>
  );
}
