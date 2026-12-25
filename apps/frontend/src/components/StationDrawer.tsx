import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  ClockIcon,
  MapIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";
import { stationMetadata } from "@metro/station-data/metadata";
import { serviceExceptions } from "@metro/station-data";
import type { StationMetadata } from "@metro/shared-types";
import { useSnapshotStore } from "../state";
import { API_BASE } from "../api";
import { useDashboard } from "../shell-context";
import { LINE_LABEL } from "../format";
import { color } from "../network";
import { Favourite } from "../views/Home";

export function StationDrawer() {
  const id = useParams().id?.toUpperCase();
  const { back, goLine, select } = useDashboard();
  const { snapshot, now } = useSnapshotStore();
  const [details, setDetails] = useState<StationMetadata>();
  const [failed, setFailed] = useState(false);
  const local = stationMetadata.find((s) => s.id === id);
  const station =
    details && details.id === id ? details : (snapshot?.metadata.find((s) => s.id === id) ?? local);
  const exception = serviceExceptions.find((e) => e.publishedAt <= now && now < e.reopens);
  useEffect(() => {
    if (!local) return;
    const controller = new AbortController();
    setFailed(false);
    void fetch(API_BASE + "/stations/" + local.id, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!controller.signal.aborted) setDetails(data.station);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [local]);
  return (
    <>
      <div className="title">
        <button aria-label="Voltar" onClick={back}>
          <ArrowLeftIcon className="ic" />
        </button>
        <h1>{station?.name ?? "Estação desconhecida"}</h1>
        {station && <Favourite />}
      </div>
      {station && (
        <>
          <div className="interchange">
            {station.lines.map((l) => (
              <button key={l} style={color(l)} onClick={() => goLine(l)}>
                <i className="bar" />
                Linha {LINE_LABEL[l]}
              </button>
            ))}
          </div>
          <h3>Horário da estação</h3>
          {failed && <p>Não foi possível atualizar a ficha. A mostrar o horário guardado.</p>}
          {exception && (
            <a href={exception.url} className="notice" target="_blank" rel="noreferrer">
              {exception.title} ↗
            </a>
          )}
          <div className="item hours">
            Átrio principal
            <b>
              {station.hours.opens} – {station.hours.closes}
            </b>
          </div>
          {station.hours.secondaryEntrances.map((g) => (
            <div className="item hours" key={g.name}>
              Átrio {g.name}
              <b>
                {g.opens} – {g.closes}
              </b>
            </div>
          ))}
          <button className="item" onClick={() => select(station.id)}>
            <ClockIcon className="ic" />
            Próximos comboios
            <ChevronRightIcon className="ic" />
          </button>
          {station.lat !== undefined && station.lon !== undefined && (
            <a
              className="item"
              target="_blank"
              rel="noreferrer"
              href={`https://www.google.com/maps/search/?api=1&query=${station.lat},${station.lon}`}
            >
              <MapIcon className="ic" />
              Ver no mapa da cidade
              <ArrowUpRightIcon className="ic" />
            </a>
          )}
          <h3>Metro de Lisboa</h3>
          {station.urls.map((url, i) => {
            const l =
              station.lines.find((l) => url.endsWith("linha-" + l + "/")) ?? station.lines[i];
            return (
              <a className="external" key={url} href={url} target="_blank" rel="noreferrer">
                Estação{station.urls.length > 1 && l ? " · Linha " + LINE_LABEL[l] : ""}
                <ArrowUpRightIcon className="ic" />
              </a>
            );
          })}
          <a className="external" href={station.hours.source} target="_blank" rel="noreferrer">
            Horários e frequências
            <ArrowUpRightIcon className="ic" />
          </a>
        </>
      )}
    </>
  );
}
