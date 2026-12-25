import { useLayoutEffect, useRef, useState } from "react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeftIcon, ArrowsRightLeftIcon } from "@heroicons/react/24/outline";
import { lineNames, lineOrder } from "@metro/station-data";
import { stationById } from "@metro/station-data/stations";
import type { LineName } from "@metro/shared-types";
import { useSnapshotStore } from "../state";
import { etaText, LINE_LABEL } from "../format";
import { useDashboard } from "../shell-context";
import { color, findTrain, nameOf, terminus } from "../network";
import { RailTrains } from "../components/RailTrains";

export function LineView() {
  const line = useParams().id?.toLowerCase() as LineName;
  const { back } = useDashboard();
  if (!lineNames.includes(line))
    return (
      <div id="content">
        <p>Linha desconhecida.</p>
        <button className="link" onClick={back}>
          Voltar à rede
        </button>
      </div>
    );
  return <Timeline key={line} line={line} />;
}

function Timeline({ line }: { line: LineName }) {
  const { net, select, back, follow, go } = useDashboard();
  const now = useSnapshotStore((s) => s.now);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const origin = params.get("at");
  const reverse = params.get("reverse") === "1";
  const direction = reverse ? -1 : 1;
  const list = useRef<HTMLDivElement>(null);
  const [centers, setCenters] = useState<number[]>([]);
  useLayoutEffect(() => {
    const track = list.current!;
    const rows = [...track.querySelectorAll<HTMLDivElement>(".slot")];
    const measure = () => {
      const top = track.getBoundingClientRect().top;
      const coords = rows.map((row) => {
        const rect = row.getBoundingClientRect();
        return rect.top - top + rect.height / 2;
      });
      setCenters(reverse ? coords.reverse() : coords);
    };
    const obs = new ResizeObserver(measure);
    for (const row of rows) obs.observe(row);
    measure();
    return () => obs.disconnect();
  }, [reverse]);
  useLayoutEffect(() => {
    if (!origin) return;
    const index = lineOrder[line].indexOf(origin);
    if (index >= 0)
      list.current
        ?.querySelectorAll(".slot")
        [reverse ? lineOrder[line].length - 1 - index : index]?.scrollIntoView({ block: "center" });
  }, [line, origin, reverse]);
  const state = net[line];
  const order = [...lineOrder[line]];
  if (reverse) order.reverse();
  const end = nameOf(terminus(line, direction));
  return (
    <section className="route" style={color(line)}>
      <div className="title">
        <button className="back" onClick={back}>
          <ArrowLeftIcon className="ic" />
          Rede
        </button>
        <h1>
          <i className="bar" />
          Linha {LINE_LABEL[line]}
        </h1>
      </div>
      <button
        className="direction"
        aria-label={"Inverter sentido, atual " + end}
        onClick={() => {
          const next = new URLSearchParams(params);
          if (reverse) next.delete("reverse");
          else next.set("reverse", "1");
          setParams(next, { replace: true, state: location.state });
        }}
      >
        <span>Sentido</span>
        <strong>{end}</strong>
        <ArrowsRightLeftIcon className="ic" />
      </button>
      {(state.issue || state.closed || !state.recent) && (
        <button className="notice" onClick={() => go("/notices/" + line)}>
          {state.message || state.label}
          {!state.recent && !state.blocked && state.current !== "unknown"
            ? " Sem previsões recentes."
            : ""}
        </button>
      )}
      <div className="line-scroll">
        <div className="track" ref={list}>
          {order.map((id) => {
            const arrival = state.arrivalsAt(id).find((a) => a.direction === direction);
            const train = findTrain(net, line, arrival);
            const eta = arrival ? etaText(arrival, now) : "—";
            return (
              <div key={id} className="slot" aria-current={id === origin ? "location" : undefined}>
                <button className="stop" onClick={() => select(id)}>
                  <i className="node" />
                  <span>
                    {nameOf(id)}
                    {arrival?.destination && arrival.destination !== end && (
                      <small>Até {arrival.destination}</small>
                    )}
                  </span>
                  {stationById[id].lines
                    .filter((l) => l !== line)
                    .map((l) => (
                      <i
                        key={l}
                        className="dot"
                        style={color(l)}
                        aria-label={"Ligação à linha " + LINE_LABEL[l]}
                      />
                    ))}
                </button>
                {train ? (
                  <button
                    className="eta"
                    onClick={() => follow(train)}
                    aria-label={"Seguir comboio em " + nameOf(id) + ", " + eta}
                  >
                    {eta}
                  </button>
                ) : (
                  <span className="eta">{eta}</span>
                )}
              </div>
            );
          })}
          <RailTrains
            trains={state.trains.filter((t) => t.direction === direction)}
            centers={centers}
            reverse={reverse}
          />
        </div>
      </div>
    </section>
  );
}
