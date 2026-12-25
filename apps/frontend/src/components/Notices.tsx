import { useEffect } from "react";
import {
  ArrowTopRightOnSquareIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  MegaphoneIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import { useParams } from "react-router-dom";
import { useDashboard } from "../shell-context";
import { reviewedNotices, serviceExceptions } from "@metro/station-data";
import { Bulletins, type LineName } from "@metro/shared-types";
import { normalizeText } from "@metro/shared-utils";
import { API_BASE } from "../api";
import { useSnapshotStore } from "../state";
import { color, date, lines, time, type Network } from "../network";
import { LINE_LABEL } from "../format";

const communications = "https://www.metrolisboa.pt/institucional/comunicar/comunicados-2/";
const account = "https://x.com/metro_lisboa";
export function useBulletins() {
  const sources = useSnapshotStore((s) => s.sources);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function refresh() {
      try {
        const res = await fetch(API_BASE + "/notices", { signal: controller.signal });
        if (!res.ok) throw new Error();
        const data = Bulletins.parse(await res.json());
        if (!controller.signal.aborted) useSnapshotStore.setState({ sources: data });
      } catch {
        if (!controller.signal.aborted) useSnapshotStore.setState({ sources: undefined });
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 60000);
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  return sources;
}

type Entry = {
  id: string;
  title: string;
  subtitle: string;
  line?: LineName;
  url?: string;
  kind: "done" | "urgent" | "warn" | "calendar" | "post";
};
export function entries(net: Network, now: number, sources?: Bulletins) {
  const items: Entry[] = [];
  for (const l of lines) {
    const s = net[l];
    if (!s.issue && (!s.resumed || s.closed)) continue;
    const at = s.resumed ? s.resumedAt : (s.status?.interruptedAt ?? s.status?.observedAt);
    items.push({
      id: l,
      line: l,
      title: "Linha " + LINE_LABEL[l] + " · " + (s.resumed ? "Circulação retomada" : s.label),
      subtitle: (at ? time(at) + " · " : "") + (s.post ? "API e X do Metro" : "Estado do Metro"),
      kind: s.resumed ? "done" : s.blocked ? "urgent" : "warn",
    });
  }
  for (const item of serviceExceptions) {
    if (now >= item.publishedAt && now < item.reopens)
      items.push({
        id: item.url,
        title: item.title,
        subtitle: "Horário especial · Metro de Lisboa",
        url: item.url,
        kind: "calendar",
      });
  }
  const seen = new Set<string>();
  for (const item of sources?.x.items ?? []) {
    if (now - item.publishedAt > 3600 || now < item.publishedAt) continue;
    const line = item.line ?? lines.find((l) => normalizeText(item.title).includes("linha " + l));
    if (line && ((net[line].post && (net[line].issue || net[line].resumed)) || seen.has(line)))
      continue;
    if (line) seen.add(line);
    items.push({
      id: item.url,
      title:
        line && !normalizeText(item.title).includes("linha")
          ? LINE_LABEL[line] + " · " + item.title
          : item.title,
      subtitle: time(item.publishedAt) + " · X do Metro",
      url: item.url,
      kind: "post",
    });
  }
  const publications = sources?.metro.items ?? [];
  const updates = [...publications, ...(sources?.x.items ?? [])];
  for (const item of reviewedNotices) {
    if (now < item.publishedAt || now >= item.expiresAt) continue;
    const newer = updates.some(
      (post) =>
        post.publishedAt > item.publishedAt &&
        post.publishedAt <= now &&
        normalizeText(post.title).includes(item.subject) &&
        /greve|desconvoc|servicos minimos/.test(normalizeText(post.title)),
    );
    if (!newer)
      items.push({
        id: item.url,
        title: item.title,
        subtitle: date(item.publishedAt) + " · Comunicado do Metro",
        url: item.url,
        kind: "warn",
      });
  }
  for (const item of publications) {
    if (reviewedNotices.some((n) => n.url === item.url)) continue;
    if (now - item.publishedAt > 21 * 86400 || now < item.publishedAt) continue;
    items.push({
      id: item.url,
      title: item.title,
      subtitle: date(item.publishedAt) + " · Comunicado do Metro",
      url: item.url,
      kind: "post",
    });
  }
  return items;
}

export function NoticeList({ items }: { items: Entry[] }) {
  const { go } = useDashboard();
  return (
    <>
      {items.map((item) => {
        const Icon =
          item.kind === "done"
            ? CheckCircleIcon
            : item.kind === "calendar"
              ? CalendarDaysIcon
              : item.kind === "post"
                ? MegaphoneIcon
                : ExclamationTriangleIcon;
        const body = (
          <>
            <span className={"sym " + item.kind}>
              <Icon className="ic" />
            </span>
            <span>
              <strong>{item.title}</strong>
              <small>{item.subtitle}</small>
            </span>
          </>
        );

        return (
          <button
            className="news"
            key={item.id}
            onClick={() =>
              go(
                item.line
                  ? "/notices/" + item.line
                  : "/notices/publication?source=" + encodeURIComponent(item.id),
              )
            }
          >
            {body}
            <ChevronRightIcon className="ic" />
          </button>
        );
      })}
    </>
  );
}
function channelState(source?: Bulletins["x"]) {
  if (!source) return "Sem ligação à fonte";
  if (!source.enabled) return "Só ligação externa";
  if (!source.available)
    return source.checkedAt
      ? "Última leitura às " + time(source.checkedAt)
      : "Leitura indisponível";
  return source.checkedAt ? "Consultado às " + time(source.checkedAt) : "Sem leitura";
}
export function Sources({ sources }: { sources?: Bulletins }) {
  return (
    <div className="sources">
      <a target="_blank" rel="noreferrer" href={communications}>
        Comunicados do Metro
        <ArrowTopRightOnSquareIcon className="ic" />
      </a>
      <small>{channelState(sources?.metro)}</small>
      <a target="_blank" rel="noreferrer" href={account}>
        @metro_lisboa no X<ArrowTopRightOnSquareIcon className="ic" />
      </a>
      <small>{channelState(sources?.x)}</small>
    </div>
  );
}

function Timeline({ state }: { state: Network[LineName] }) {
  const { status, posts, current } = state;
  const events: { at: number; source: string; text: string; url?: string }[] = [];
  if (status?.observedAt)
    events.push({
      at: status.observedAt,
      source: "API do Metro · Consulta",
      text: current === "unknown" ? "Sem estado recente" : status.message,
    });
  if (status?.resumedAt)
    events.push({ at: status.resumedAt, source: "API do Metro", text: "Circulação retomada" });
  if (status?.interruptedAt)
    events.push({ at: status.interruptedAt, source: "API do Metro", text: "Interrupção detetada" });
  for (const post of posts)
    events.push({
      at: post.publishedAt,
      source: "Metro de Lisboa no X",
      text: post.title,
      url: post.url,
    });
  return (
    <ol className="timeline">
      {events
        .sort((a, b) => b.at - a.at)
        .map((e) => (
          <li key={e.source + e.at + e.text}>
            <time title={date(e.at)}>{time(e.at)}</time>
            <div>
              <b>{e.source}</b>
              {e.url ? (
                <a href={e.url} target="_blank" rel="noreferrer">
                  {e.text} ↗
                </a>
              ) : (
                <p>{e.text}</p>
              )}
            </div>
          </li>
        ))}
    </ol>
  );
}

export function Notices() {
  const { id } = useParams(),
    { net, go, goLine, back } = useDashboard();
  const { now, sources, snapshot } = useSnapshotStore();
  const line = lines.find((l) => l === id);
  const items = entries(net, now, sources);
  const heading = (name: string) => (
    <div className="title">
      <button aria-label="Voltar" onClick={back}>
        <ArrowLeftIcon className="ic" />
      </button>
      <h1>{name}</h1>
    </div>
  );
  const channels = (
    <button className="item" onClick={() => go("/notices/sources")}>
      Fontes e atualização
      <ChevronRightIcon className="ic" />
    </button>
  );
  if (id === "sources")
    return (
      <article>
        {heading("Fontes e atualização")}
        <h2>API do Metro</h2>
        <p>
          {snapshot?.source === "mock" ? "Simulação local. " : ""}
          {snapshot?.serviceOpen === false
            ? "Serviço encerrado."
            : "Previsões recentes em " +
              lines.filter((l) => net[l].recent).length +
              " de 4 linhas."}
        </p>
        <small>
          {snapshot
            ? "Última receção às " + time(snapshot.receivedAt) + " · Lisboa"
            : "A aguardar dados"}
        </small>
        <h2>Canais oficiais</h2>
        <Sources sources={sources} />
        <p>
          As previsões vêm da API. O X do Metro pode antecipar uma interrupção ou retoma. Os
          comunicados incluem pré-avisos, serviços mínimos e desconvocações.
        </p>
        <button className="item" onClick={() => go("/about")}>
          Como ler os dados
          <ChevronRightIcon className="ic" />
        </button>
      </article>
    );
  if (id === "publication") {
    const source = new URLSearchParams(window.location.search).get("source");
    const item = items.find((n) => n.url && n.url === source);
    return (
      <article>
        {heading("Comunicado")}
        {item ? (
          <>
            <h2>{item.title}</h2>
            <p>{item.subtitle}</p>
            <a className="item" href={item.url} target="_blank" rel="noreferrer">
              Ler publicação oficial
              <ArrowTopRightOnSquareIcon className="ic" />
            </a>
          </>
        ) : (
          <p>Esta publicação já não está na lista atual.</p>
        )}
        {channels}
      </article>
    );
  }
  if (line) {
    const s = net[line];
    const title = s.conflict
      ? "Circulação por confirmar"
      : s.resumed
        ? "Circulação retomada"
        : s.current === "stopped"
          ? "Circulação interrompida"
          : s.label;
    return (
      <section style={color(line)}>
        <div className="line-head">
          <button aria-label="Voltar" onClick={back}>
            <ArrowLeftIcon className="ic" />
          </button>
          <button onClick={() => goLine(line)}>
            <i className="bar" />
            Linha {LINE_LABEL[line]}
          </button>
        </div>
        <h1>{title}</h1>
        <p>
          {s.conflict
            ? "O X e a API do Metro indicam estados diferentes. As previsões desta linha ficam suspensas até haver confirmação."
            : s.resumed && !s.recent
              ? "A aguardar novas previsões do Metro."
              : s.message}
        </p>
        <Timeline state={s} />
        {channels}
        <button className="item" onClick={() => goLine(line)}>
          Abrir Linha {LINE_LABEL[line]}
          <ChevronRightIcon className="ic" />
        </button>
      </section>
    );
  }
  const circulation = items.filter((n) => n.line || n.url?.startsWith("https://x.com/"));
  const news = items.filter((n) => !circulation.includes(n));
  return (
    <>
      {heading("Avisos da rede")}
      {lines.map((l) => (
        <button key={l} className="line-state" style={color(l)} onClick={() => go("/notices/" + l)}>
          <i className="bar" />
          {LINE_LABEL[l]}
          <small className={net[l].issue ? "warn" : ""}>{net[l].label}</small>
        </button>
      ))}
      <h3>Circulação</h3>
      {circulation.length ? (
        <NoticeList items={circulation} />
      ) : (
        <p>
          {lines.every((l) => net[l].current === "normal" && !net[l].closed)
            ? "Circulação normal nas quatro linhas."
            : "Sem outros avisos de circulação disponíveis."}
        </p>
      )}
      <h3>Comunicados</h3>
      {news.length ? (
        <NoticeList items={news} />
      ) : (
        <a className="external" href={communications} target="_blank" rel="noreferrer">
          Consultar o Metro de Lisboa
          <ArrowTopRightOnSquareIcon className="ic" />
        </a>
      )}
      {channels}
    </>
  );
}
