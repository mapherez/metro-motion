import { useLayoutEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";
import type { Train } from "@metro/shared-types";
import { trainCenter } from "../camera";
import { rail } from "../diagram";
import { renderedMotion, subscribeMotion } from "../motion-engine";
import { useSnapshotStore } from "../state";

export function useTrainCamera(
  map: LeafletMap | undefined,
  train: Train | undefined,
  request: number,
) {
  // Updated forecasts and station changes on the same journey must not re-lock
  // a camera that the user has dragged away.
  const current = useRef(train);
  useLayoutEffect(() => {
    current.current = train;
  }, [train]);
  const journey = train?.journeyId;
  useLayoutEffect(() => {
    if (!map || !journey || !current.current) return;
    const main = map.getContainer().closest("main")!;
    const panel = main.querySelector<HTMLElement>("#panel")!;
    const header = main.querySelector<HTMLElement>(".head")!;
    let insets = { left: 0, top: 0, bottom: 0 };
    const measure = () => {
      // Keep the previous framing while search or an expanded sheet covers the map.
      if (!panel.offsetHeight) return;
      if (main.clientWidth >= 800) {
        insets = { left: panel.getBoundingClientRect().right, top: 0, bottom: 0 };
        return;
      }
      const top = header.offsetTop + header.offsetHeight;
      if (panel.offsetTop > top + 80)
        insets = { left: 0, top, bottom: main.clientHeight - panel.offsetTop };
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    observer.observe(panel);
    observer.observe(header);

    const center = (vehicle: Train, zoom: number, at?: number) => {
      const sample = renderedMotion(vehicle, at);
      const { x, y } = rail(vehicle.line)(sample.position);
      return map.unproject(trainCenter(x, y, zoom, insets), zoom);
    };
    const zoom = Math.max(map.getZoom(), 14.35);
    const target = center(current.current, zoom);
    let flying = !useSnapshotStore.getState().reducedMotion;
    const arrived = () => {
      flying = false;
    };
    if (flying) {
      map.once("zoomend", arrived);
      map.flyTo(target, zoom, { duration: 0.46 });
    } else map.setView(target, zoom, { animate: false });

    const unsubscribe = subscribeMotion((at) => {
      if (flying || !current.current) return;
      const next = center(current.current, map.getZoom(), at);
      // Avoid firing Leaflet move events until the marker has moved a pixel.
      if (map.project(next).distanceTo(map.project(map.getCenter())) >= 1)
        map.panTo(next, { animate: false });
    });
    const release = () => {
      unsubscribe();
      observer.disconnect();
      map.off("zoomend", arrived);
      map.off("dragstart zoomstart", release);
      if (flying) {
        flying = false;
        map.stop();
      }
    };
    map.on("dragstart zoomstart", release);
    return release;
  }, [map, journey, request]);
}
