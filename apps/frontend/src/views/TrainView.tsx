import { useLayoutEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { ArrowLeftIcon, ArrowRightIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { lineOrder } from "@metro/station-data";
import type { Train } from "@metro/shared-types";
import { useDashboard } from "../shell-context";
import { useSnapshotStore } from "../state";
import { color, lines, nameOf, nextStops, terminus } from "../network";
import { renderedMotion, subscribeMotion } from "../motion-engine";
import { etaText, LINE_LABEL } from "../format";
import { TrainGlyph } from "../components/TrainGlyph";

function Progress({ train }: { train: Train }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { select } = useDashboard();
  const order = lineOrder[train.line],
    index = order.indexOf(train.from);
  const next = order[order.indexOf(train.to) + train.direction];
  const stops = Array.from(new Set([train.from, train.to, next].filter(Boolean)));
  useLayoutEffect(
    () =>
      subscribeMotion((at) => {
        const f = renderedMotion(train, at);
        const p = ((f.position - index) * train.direction) / Math.max(1, stops.length - 1);
        if (ref.current) ref.current.style.left = Math.max(0, Math.min(p, 1)) * 100 + "%";
      }),
    [train, index, stops.length],
  );
  return (
    <div className="progress">
      {stops.map((s) => (
        <button key={s} onClick={() => select(s)}>
          <i className="node" />
          <span>{nameOf(s)}</span>
        </button>
      ))}
      <span ref={ref} className="vehicle">
        <TrainGlyph size={31} line={train.line} />
      </span>
    </div>
  );
}

export function TrainView() {
  const { id } = useParams(),
    { net, select, back, goLine, go, station } = useDashboard();
  const { now, loading, connected } = useSnapshotStore();
  const train = lines
    .flatMap((l) => net[l].trains)
    .find((t) => t.journeyId === id && t.retiringAt === undefined);
  const prev = useRef<Train>();
  useLayoutEffect(() => {
    if (train) prev.current = train;
  }, [train]);
  if (!train) {
    const last = prev.current?.journeyId === id ? prev.current : undefined;
    const ended =
      last &&
      connected &&
      net[last.line].recent &&
      !net[last.line].blocked &&
      last.to === terminus(last.line, last.direction) &&
      last.arrivalAt <= now;
    return (
      <>
        <div className="title">
          <button onClick={back} aria-label="Voltar">
            <ArrowLeftIcon className="ic" />
          </button>
          <h1>{loading ? "A procurar…" : ended ? "Fim da viagem" : "Posição indisponível"}</h1>
        </div>
        {!loading && (
          <>
            <p>
              {ended
                ? "Última paragem · " + nameOf(last.to)
                : "Já não temos uma posição atual para este comboio."}
            </p>
            <button className="item" onClick={() => select(last?.to ?? station)}>
              Próximos comboios em {nameOf(last?.to ?? station)}
            </button>
            {last && (
              <button
                className="item"
                onClick={() => goLine(last.line, ended ? -last.direction : last.direction, last.to)}
              >
                Ver Linha {LINE_LABEL[last.line]}
              </button>
            )}
          </>
        )}
      </>
    );
  }
  const stops = nextStops(net, train);
  const imminent = stops.find((s) => s.station === train.to);
  return (
    <section className="following" style={color(train.line)}>
      <div className="line-head">
        <button aria-label="Voltar" onClick={back}>
          <ArrowLeftIcon className="ic" />
        </button>
        <button onClick={() => goLine(train.line, train.direction, train.to)}>
          <i className="bar" />
          Linha {LINE_LABEL[train.line]}
        </button>
        <button aria-label="Deixar de seguir" onClick={() => go("/?station=" + station)}>
          <XMarkIcon className="ic" />
        </button>
      </div>
      <h1>
        {train.dest} <ArrowRightIcon className="ic" />
      </h1>
      <small>Próxima estação</small>
      <button className="next" onClick={() => select(train.to)}>
        <b>{nameOf(train.to)}</b>
        <b>{imminent ? etaText(imminent.item, now) : "—"}</b>
      </button>
      <Progress train={train} />
      <div className="remaining">
        {stops
          .filter((s) => s.station !== train.to)
          .map(({ station, item }) => (
            <button className="item" key={station} onClick={() => select(station)}>
              {nameOf(station)}
              <b>{etaText(item, now)}</b>
            </button>
          ))}
        {!stops.some((s) => s.station !== train.to) && (
          <p>Sem outras previsões para esta viagem.</p>
        )}
      </div>
    </section>
  );
}
