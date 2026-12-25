import { useEffect, useRef, useState } from "react";
import {
  MagnifyingGlassIcon,
  StarIcon,
  XMarkIcon,
  ChevronRightIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import { stationById } from "@metro/station-data/stations";
import { normalizeText } from "@metro/shared-utils";
import { useSnapshotStore } from "../state";
import { LINE_LABEL } from "../format";
import { color, lines, nameOf } from "../network";
import type { Dashboard } from "../shell-context";

const stations = Object.keys(stationById).sort((a, b) => nameOf(a).localeCompare(nameOf(b), "pt"));
type Props = Pick<Dashboard, "select" | "goLine" | "favourites"> & {
  recent: string[];
  toggle: (id: string) => void;
  home: () => void;
  open: boolean;
  setOpen: (v: boolean) => void;
};
export function Search({ open, setOpen, select, goLine, recent, favourites, toggle, home }: Props) {
  const { paused, togglePaused, theme, toggleTheme, reducedMotion } = useSnapshotStore();
  const [compact, setCompact] = useState(false);
  const [query, setQuery] = useState(""),
    [only, setOnly] = useState(false),
    [hit, setHit] = useState(-1);
  const input = useRef<HTMLInputElement>(null),
    box = useRef<HTMLDivElement>(null);
  const term = normalizeText(query),
    index = (id: string) => normalizeText(nameOf(id)).indexOf(term);
  const favs = only ? favourites : favourites.slice(0, 3);
  const history = recent.filter((id) => !favourites.includes(id)).slice(0, 3);
  const results = term
    ? stations
        .filter((id) => index(id) >= 0 || id.toLowerCase() === term)
        .sort((a, b) => index(a) - index(b))
    : only
      ? favs
      : favs.length || history.length
        ? [...favs, ...history]
        : stations;
  useEffect(() => {
    const el = input.current!;
    const observer = new ResizeObserver(() => {
      if (!open && el.clientWidth) setCompact(el.clientWidth < 104);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);
  const close = () => {
    setOpen(false);
    input.current?.blur();
  };
  const choose = (id: string) => {
    close();
    select(id);
  };
  useEffect(() => {
    if (!open) {
      input.current?.blur();
      setQuery("");
      setOnly(false);
      setHit(-1);
      return;
    }
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    // On iOS the keyboard resizes the visual viewport, not the layout viewport.
    const viewport = window.visualViewport;
    const field = box.current!;
    const sizeResults = () => {
      if (viewport) field.style.setProperty("--visible-height", viewport.height + "px");
    };
    sizeResults();
    viewport?.addEventListener("resize", sizeResults);
    document.addEventListener("pointerdown", outside);
    return () => {
      viewport?.removeEventListener("resize", sizeResults);
      document.removeEventListener("pointerdown", outside);
      field.style.removeProperty("--visible-height");
    };
  }, [open, setOpen]);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(e.target as HTMLElement).closest("input,textarea,select")
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (open && hit >= 0)
      document.getElementById("match-" + hit)?.scrollIntoView({ block: "nearest" });
    else if (open) document.getElementById("matches")?.scrollTo(0, 0);
  }, [hit, open, query]);
  const rows = (ids: string[]) =>
    ids.map((id) => {
      const name = nameOf(id),
        pos = index(id),
        i = results.indexOf(id),
        saved = favourites.includes(id);
      return (
        <div key={id} className={"result" + (hit === i ? " hit" : "")}>
          <button id={"match-" + i} onClick={() => choose(id)}>
            <span>
              {term && pos >= 0 ? (
                <>
                  {name.slice(0, pos)}
                  <b>{name.slice(pos, pos + term.length)}</b>
                  {name.slice(pos + term.length)}
                </>
              ) : (
                name
              )}
            </span>
            {stationById[id].lines.map((l) => (
              <i className="dot" key={l} style={color(l)} aria-label={"Linha " + LINE_LABEL[l]} />
            ))}
          </button>
          <button
            className="star"
            aria-label={
              saved ? "Remover " + name + " das favoritas" : "Guardar " + name + " nas favoritas"
            }
            aria-pressed={saved}
            onClick={() => {
              toggle(id);
              setHit(-1);
            }}
          >
            <StarIcon className="ic" />
          </button>
        </div>
      );
    });
  return (
    <div
      ref={box}
      className="searchbox"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
    >
      <button
        className="brand"
        aria-label="Metro Motion · início"
        onClick={() => {
          close();
          home();
        }}
      >
        <svg viewBox="0 0 64 34" fill="none" aria-hidden="true">
          <path
            d="M4.6 28 17.1 8.6Q22.2 1.4 27.1 8.8L31.4 15.5M25.3 28 38.5 8.6Q43.5 1.4 48.4 8.8L60 28"
            stroke="currentColor"
            strokeWidth="6.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>Metro Motion</span>
      </button>
      <label htmlFor="search">
        <MagnifyingGlassIcon className="ic" />
      </label>
      <input
        id="search"
        ref={input}
        value={query}
        type="search"
        autoComplete="off"
        placeholder={compact && !open ? "Procurar" : "Procurar estação"}
        aria-label="Procurar estação"
        aria-controls={open ? "matches" : undefined}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOnly(false);
          setHit(normalizeText(e.target.value) ? 0 : -1);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[hit]) choose(results[hit]);
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && results.length) {
            e.preventDefault();
            setHit(
              hit < 0
                ? e.key === "ArrowDown"
                  ? 0
                  : results.length - 1
                : (hit + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length,
            );
          }
        }}
      />
      <button
        className="search-close"
        onClick={close}
        tabIndex={open ? 0 : -1}
        aria-hidden={!open}
        aria-label="Fechar pesquisa"
      >
        <XMarkIcon className="ic" />
      </button>
      {open && (
        <div id="matches" aria-label="Estações">
          {term ? (
            <>
              <h3 role="status">
                {results.length === 1
                  ? "1 estação"
                  : results.length
                    ? results.length + " estações"
                    : "Sem resultados"}
              </h3>
              {rows(results)}
              {!results.length && (
                <button
                  className="item"
                  onClick={() => {
                    setQuery("");
                    setHit(-1);
                    input.current?.focus();
                  }}
                >
                  Limpar pesquisa
                </button>
              )}
            </>
          ) : (
            <>
              <button
                className="section-title"
                onClick={() => {
                  setOnly(!only);
                  setHit(-1);
                }}
              >
                {only && <ArrowLeftIcon className="ic" />}Favoritas
                {!only && <ChevronRightIcon className="ic" />}
              </button>
              {favs.length ? rows(favs) : <p>Usa a estrela para guardar uma estação.</p>}
              {!only && (
                <>
                  {history.length > 0 && (
                    <>
                      <h3>Recentes</h3>
                      {rows(history)}
                    </>
                  )}
                  <h3>Linhas</h3>
                  <div className="line-links">
                    {lines.map((l) => (
                      <button
                        key={l}
                        onClick={() => {
                          close();
                          goLine(l);
                        }}
                        style={color(l)}
                      >
                        <i className="bar" />
                        {LINE_LABEL[l]}
                      </button>
                    ))}
                  </div>
                  <div className="quick-settings">
                    {!reducedMotion && (
                      <button onClick={togglePaused}>
                        {paused ? "Retomar comboios" : "Pausar comboios"}
                      </button>
                    )}
                    <button onClick={toggleTheme}>
                      {theme === "dark" ? "Modo claro" : "Modo escuro"}
                    </button>
                  </div>
                  {!favs.length && !history.length && (
                    <>
                      <h3>Estações</h3>
                      {rows(stations)}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
