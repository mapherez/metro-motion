import { useLayoutEffect, useRef } from "react";
import type { Train } from "@metro/shared-types";
import { renderedMotion, subscribeMotion } from "../motion-engine";
import { useDashboard } from "../shell-context";
import { TrainGlyph } from "./TrainGlyph";

type Props = { trains: Train[]; centers: number[]; reverse: boolean };
const size = 23;
export function RailTrains({ trains, centers, reverse }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const { follow } = useDashboard();
  useLayoutEffect(() => {
    if (centers.length < 2) return;
    const buttons = Array.from(layer.current!.querySelectorAll("button"));
    return subscribeMotion((at) => {
      const frame = trains.map((train, index) => {
        const sample = renderedMotion(train, at);
        const p = Math.max(0, Math.min(centers.length - 1, sample.position));
        const i = Math.min(Math.floor(p), centers.length - 2);
        return {
          button: buttons[index],
          train,
          y: centers[i] + (centers[i + 1] - centers[i]) * (p - i),
          opacity: sample.opacity,
        };
      });
      // Offset only overlapping vehicles, leaving single cars centred.
      for (const { button, train, y, opacity } of frame) {
        let x = 0;
        for (const other of frame) {
          if (other.train.direction !== train.direction || other.train.id === train.id) continue;
          const weight = Math.max(0, Math.min(1, (size + 9 - Math.abs(other.y - y)) / 10));
          x = (train.id < other.train.id ? -8 : 8) * weight * other.opacity;
          if (weight > 0) break;
        }
        button.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
        button.style.opacity = String(opacity);
        button.style.pointerEvents = opacity < 0.1 ? "none" : "auto";
      }
    });
  }, [trains, centers, reverse]);
  return (
    <div ref={layer} className="rail-layer">
      {trains.map((train) => {
        const down = (train.direction === 1) !== reverse;
        const description = `Comboio ${train.id}, sentido ${train.dest}. Posição estimada.`;
        return (
          <button
            key={train.journeyId}
            className="rail-train"
            title={description}
            aria-label={description}
            onClick={() => follow(train)}
          >
            <span style={{ transform: down ? "rotate(90deg)" : "rotate(-90deg)" }}>
              <TrainGlyph line={train.line} size={size} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
