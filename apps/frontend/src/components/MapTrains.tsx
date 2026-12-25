import { useLayoutEffect, useRef } from "react";
import type { Train } from "@metro/shared-types";
import { rail } from "../diagram";
import { renderedMotion, subscribeMotion } from "../motion-engine";
import { LINE_LABEL } from "../format";
import { TrainGlyph } from "./TrainGlyph";

type Props = { trains: Train[]; size: number; journey?: string; follow: (train: Train) => void };
export function MapTrains({ trains, size, journey, follow }: Props) {
  const layer = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const vehicles = trains.map((train, i) => ({
      train,
      node: layer.current!.children[i] as SVGGElement,
      atPosition: rail(train.line),
      size: train.journeyId === journey ? size * 1.26 : size,
    }));
    return subscribeMotion((at) => {
      const frame = vehicles.map((v) => {
        const sample = renderedMotion(v.train, at);
        const point = v.atPosition(sample.position);
        return { ...point, ...v, opacity: sample.opacity, side: 0 };
      });
      // Pass on separate sides of the track. Taper the lateral displacement
      // before and after a crossing, without changing progress along the rail.
      for (let i = 0; i < frame.length; i++) {
        const a = frame[i];
        for (let j = i + 1; j < frame.length; j++) {
          const b = frame[j];
          if (a.train.line !== b.train.line) continue;
          const separation = Math.hypot(a.x - b.x, a.y - b.y) / ((a.size + b.size) / 2);
          if (separation >= 1.32) continue;
          const weight = Math.min(1, (1.32 - separation) / 0.46) * Math.min(a.opacity, b.opacity);
          const opposite = a.train.direction !== b.train.direction;
          const sign = opposite ? a.train.direction : a.train.id < b.train.id ? 1 : -1;
          const distance = weight * 0.32 * Math.max(a.size, b.size);
          if (distance > Math.abs(a.side)) a.side = sign * distance;
          if (distance > Math.abs(b.side)) b.side = -sign * distance;
        }
      }
      for (const { node, x, y, angle, opacity, side, train } of frame) {
        node.setAttribute(
          "transform",
          `translate(${x} ${y}) rotate(${angle}) translate(0 ${side}) rotate(${train.direction === 1 ? 0 : 180})`,
        );
        node.style.opacity = String(opacity);
        node.style.pointerEvents = opacity < 0.1 ? "none" : "auto";
      }
    });
  }, [trains, size, journey]);
  return (
    <g ref={layer}>
      {trains.map((train) => {
        const selected = journey === train.journeyId;
        return (
          <g
            key={train.journeyId}
            className="train"
            data-line={train.line}
            role="button"
            tabIndex={0}
            aria-label={`Comboio ${train.id}, linha ${LINE_LABEL[train.line]}, sentido ${train.dest}`}
            aria-pressed={selected}
            onClick={() => follow(train)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                follow(train);
              }
            }}
          >
            <circle r={size * 0.62} fill="transparent" />
            <TrainGlyph size={size * (selected ? 1.26 : 1)} line={train.line} />
          </g>
        );
      })}
    </g>
  );
}
