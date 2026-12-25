import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Outlet, useLocation, useMatch, useNavigate } from "react-router-dom";
import { BellIcon, ExclamationTriangleIcon, MoonIcon, SunIcon } from "@heroicons/react/24/outline";
import { stationById } from "@metro/station-data/stations";
import type { LineName, Train } from "@metro/shared-types";
import { saved, persist, useSnapshotStore } from "./state";
import type { Dashboard } from "./shell-context";
import { LINE_LABEL } from "./format";
import { board, color, lines, network, time, trainPath } from "./network";
import { Search } from "./components/Search";
import { MetroMap } from "./components/MetroMap";
import { useBulletins } from "./components/Notices";
import { useSheet } from "./useSheet";
import { Scenery } from "./components/Scenery";

const valid = (id?: string | null): id is string =>
  !!id && Object.prototype.hasOwnProperty.call(stationById, id);
function read(key: string) {
  return (saved(key) ?? "").split(",").filter(valid);
}

export function Shell() {
  const { snapshot, now, theme, toggleTheme, loading, connected, error } = useSnapshotStore();
  const sources = useBulletins(),
    net = network(snapshot, now, sources);
  const [favourites, setFavourites] = useState(() => read("metro-favourites"));
  const [recent, setRecent] = useState(() => read("metro-recent"));
  const [desktop, setDesktop] = useState(() => matchMedia("(min-width:800px)").matches);
  useEffect(() => {
    const media = matchMedia("(min-width:800px)");
    const change = () => {
      setDesktop(media.matches);
      setExpanded(false);
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const [last, setLast] = useState(() => read("metro-station")[0] ?? favourites[0] ?? "AM");
  const [homeVersion, setHomeVersion] = useState(0),
    [expanded, setExpanded] = useState(false),
    [search, setSearch] = useState(false);
  const navigate = useNavigate(),
    location = useLocation();
  const line = useMatch("/line/:id")?.params.id?.toLowerCase();
  const journey = useMatch("/train/:id")?.params.id;
  const detail = useMatch("/station/:id")?.params.id?.toUpperCase();
  const notice = useMatch("/notices/:id")?.params.id;
  const train = journey
    ? lines.flatMap((l) => net[l].trains).find((t) => t.journeyId === journey)
    : undefined;
  const active = lines.find((l) => l === line || l === train?.line || l === notice);
  const params = new URLSearchParams(location.search);
  const requested =
    detail ?? params.get("station")?.toUpperCase() ?? params.get("at")?.toUpperCase();
  const station = valid(requested) ? requested : last;
  const wide = location.pathname === "/" && !valid(requested);
  const focus =
    train?.to ??
    (valid(requested) && (!active || stationById[requested].lines.includes(active))
      ? requested
      : undefined);
  const screen = location.pathname.split("/")[1] || "home";
  const panel = useRef<HTMLElement>(null),
    content = useRef<HTMLDivElement>(null);
  const reset = () => {
    setExpanded(false);
    setSearch(false);
  };
  const go = (url: string) => {
    reset();
    if (url !== location.pathname + location.search)
      void navigate(url, { state: { from: location.pathname + location.search } });
  };
  // Dismissing a sheet keeps the user's camera. The M and Rede always refit it.
  const overview = (refit = true) => {
    reset();
    if (refit) setHomeVersion((v) => v + 1);
    if (!wide) void navigate("/", { replace: true });
  };
  const dismiss = () => overview(false);
  const toggleSheet = useSheet(
    panel,
    expanded,
    setExpanded,
    dismiss,
    !desktop && !wide && !search,
    location.key,
  );
  const select = (id: string) => {
    const list = [id, ...recent.filter((s) => s !== id)].slice(0, 6);
    persist("metro-recent", list.join(","));
    setRecent(list);
    persist("metro-station", id);
    setLast(id);
    go("/?station=" + id);
  };
  const [followRequest, setFollowRequest] = useState(0);
  const follow = (t: Train) => {
    if (journey === t.journeyId) setFollowRequest((n) => n + 1);
    go(trainPath(t));
  };
  const goLine = (id: LineName, direction = 1, at?: string) => {
    const query = new URLSearchParams();
    if (valid(at) && stationById[at].lines.includes(id)) query.set("at", at);
    if (direction < 0) query.set("reverse", "1");
    go("/line/" + id + (query.size ? "?" + query : ""));
  };
  const back = () => {
    if (line) overview();
    else if (location.state?.from) void navigate(-1);
    else overview();
  };
  const toggleFavourite = (id = station) => {
    const next = favourites.includes(id) ? favourites.filter((s) => s !== id) : [...favourites, id];
    persist("metro-favourites", next.join(","));
    setFavourites(next);
  };
  const state: Dashboard = {
    net,
    station,
    rows: board(net, station),
    select,
    follow,
    favourites,
    toggleFavourite,
    back,
    go,
    goLine: (id, direction, at) =>
      goLine(id, direction, at ?? (valid(requested) ? requested : undefined)),
  };
  const urgent = lines.some((l) => net[l].issue);
  const connection = loading
    ? "A ligar…"
    : error || !connected
      ? "A religar…"
      : snapshot?.source === "mock"
        ? "Simulação"
        : null;
  useLayoutEffect(() => {
    reset();
    content.current?.scrollTo(0, 0);
    if (!wide && document.activeElement === document.body)
      panel.current?.focus({ preventScroll: true });
  }, [location.pathname, station, wide]);
  useLayoutEffect(() => {
    const el = panel.current!;
    const update = () =>
      el.closest<HTMLElement>("main")?.style.setProperty("--sheet-height", el.offsetHeight + "px");
    const observer = new ResizeObserver(update);
    observer.observe(el);
    update();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (search) setSearch(false);
      else if (expanded) toggleSheet();
      else if (!wide) back();
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  return (
    <main
      className={[
        "app",
        screen,
        wide ? "wide" : "",
        expanded ? "expanded" : "",
        search ? "searching" : "",
      ].join(" ")}
    >
      <a className="skip" href={wide ? "#search" : "#panel"}>
        {wide ? "Pesquisar" : "Saltar para o painel"}
      </a>
      <MetroMap
        net={net}
        station={focus}
        panelKey={location.pathname}
        resetKey={homeVersion}
        dismiss={dismiss}
        active={active}
        journey={journey}
        tracked={!desktop && train?.retiringAt === undefined ? train : undefined}
        followRequest={followRequest}
        select={select}
        follow={follow}
        goLine={goLine}
        closeUp={!!detail}
        wide={wide}
        info={() => go("/about")}
      />
      <nav className="legend" aria-label="Linhas">
        {lines.map((l) => (
          <button
            key={l}
            style={color(l)}
            aria-label={`Linha ${LINE_LABEL[l]} · ${net[l].label}`}
            aria-pressed={active === l}
            onClick={() => (line === l ? back() : goLine(l))}
          >
            <i className="bar" />
            {LINE_LABEL[l]}
            {net[l].issue && <ExclamationTriangleIcon className="ic warn" />}
          </button>
        ))}
      </nav>
      <div className="clock">
        <time aria-label="Hora em Lisboa">{time(now)}</time>
        <button
          onClick={toggleTheme}
          title="Mudar tema"
          aria-label={theme === "light" ? "Ativar modo escuro" : "Ativar modo claro"}
        >
          {theme === "light" ? <MoonIcon className="ic" /> : <SunIcon className="ic" />}
        </button>
      </div>
      {connection && (
        <span className="status" role="status">
          {connection}
        </span>
      )}
      <aside className="surface" aria-label="Informação da viagem">
        <header className="head">
          <Search
            open={search}
            setOpen={setSearch}
            select={select}
            goLine={goLine}
            recent={recent}
            favourites={favourites}
            toggle={toggleFavourite}
            home={() => overview()}
          />
          <button
            className={"bell" + (urgent ? " alert" : "")}
            onClick={() => (screen === "notices" && !notice ? back() : go("/notices"))}
            aria-label="Avisos da rede"
          >
            <BellIcon className="ic" />
          </button>
        </header>
        <section ref={panel} tabIndex={-1} id="panel" aria-label="Painel">
          <button
            className="handle"
            aria-label={expanded ? "Recolher painel" : "Expandir painel"}
            aria-expanded={expanded}
            onClick={toggleSheet}
          />
          {!wide && desktop && screen !== "about" && notice !== "sources" && (
            <Scenery alameda={(!!detail || screen === "home") && station === "AM"} />
          )}
          <div className="content" ref={content}>
            {!wide && <Outlet context={state} />}
          </div>
        </section>
      </aside>
    </main>
  );
}
