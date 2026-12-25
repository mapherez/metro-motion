import { ChevronRightIcon, MapPinIcon, StarIcon, MegaphoneIcon } from "@heroicons/react/24/outline";
import { serviceExceptions } from "@metro/station-data";
import { stationMetadata } from "@metro/station-data/metadata";
import { useSnapshotStore } from "../state";
import { useDashboard } from "../shell-context";
import { color, findTrain, nameOf, terminus, time } from "../network";
import { etaText, LINE_LABEL } from "../format";
import { entries, NoticeList } from "../components/Notices";

export function Favourite() {
  const { station, favourites, toggleFavourite } = useDashboard();
  const saved = favourites.includes(station);
  return (
    <button
      className="star"
      aria-label={saved ? "Remover das favoritas" : "Guardar nas favoritas"}
      aria-pressed={saved}
      onClick={() => toggleFavourite()}
    >
      <StarIcon className="ic" />
    </button>
  );
}

export function Home() {
  const { net, station, rows, go, goLine, follow } = useDashboard();
  const { now, snapshot, sources, connected, loading, error } = useSnapshotStore();
  const details = () => go("/station/" + station);
  const info = stationMetadata.find((s) => s.id === station)!;
  const notices = entries(net, now, sources);
  const relevant = notices.find(
    (item) => item.line && info.lines.includes(item.line) && net[item.line].issue,
  );
  const latest =
    relevant ??
    notices.find((n) => n.kind === "urgent" || (n.kind === "warn" && n.line)) ??
    notices[0];
  const exception = serviceExceptions.find((e) => e.closes <= now && now < e.reopens);
  const closed = snapshot?.serviceOpen === false;
  const summary = latest && <NoticeList items={[latest]} />;
  const stale = !rows.some((r) => r.items.length || r.reason);
  return (
    <>
      <div className="title">
        <h1>
          <button onClick={details}>{nameOf(station)}</button>
        </h1>
        <Favourite />
      </div>
      {closed ? (
        <div className="message">
          <h2>Serviço encerrado</h2>
          <p>
            {exception
              ? exception.title
              : `Horário habitual das ${info.hours.opens} às ${info.hours.closes}.`}
          </p>
        </div>
      ) : (
        <>
          {relevant && summary}
          {loading ? (
            <p role="status">A obter as próximas chegadas…</p>
          ) : (
            (!connected || error || stale) && (
              <p role="status" className="notice">
                {error ||
                  (!connected
                    ? "Sem ligação. A tentar novamente…"
                    : "Sem previsões recentes.")}{" "}
                {snapshot && "Última atualização às " + time(snapshot.receivedAt) + "."}
              </p>
            )
          )}
          <div className="arrivals">
            <div className="columns">
              <span>Sentido</span>
              <span>Próximo</span>
              <span>Depois</span>
            </div>
            {rows.map(({ line, destination, items, reason }) => {
              const direction =
                items[0]?.direction ?? (destination === nameOf(terminus(line, -1)) ? -1 : 1);
              return (
                <div key={line + destination} className="arrival" style={color(line)}>
                  <button
                    className="destination"
                    onClick={() => goLine(line, direction)}
                    aria-label={`Linha ${LINE_LABEL[line]} · ${destination}`}
                  >
                    <i className="bar" />
                    {destination}
                  </button>
                  {reason ? (
                    <button className="reason" onClick={() => go("/notices/" + line)}>
                      {reason}
                    </button>
                  ) : (
                    [0, 1].map((i) => {
                      const item = items[i],
                        train = findTrain(net, line, item),
                        eta = item ? etaText(item, now) : "—";
                      return train ? (
                        <button
                          key={i}
                          className="eta"
                          onClick={() => follow(train)}
                          aria-label={`Seguir comboio para ${destination}, ${eta}`}
                        >
                          {eta}
                        </button>
                      ) : (
                        <span className="eta" key={i}>
                          {eta}
                        </span>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      <div className="bulletin">
        <button className="item all" onClick={() => go("/notices")}>
          <MegaphoneIcon className="ic" />
          Avisos da rede
          <ChevronRightIcon className="ic" />
        </button>
        {!relevant && summary}
      </div>
      <button onClick={details} className="item station-info">
        <MapPinIcon className="ic" />
        Sobre a estação
        <small>
          {exception ? "Horário especial" : info.hours.opens + " – " + info.hours.closes}
        </small>
        <ChevronRightIcon className="ic" />
      </button>
    </>
  );
}
