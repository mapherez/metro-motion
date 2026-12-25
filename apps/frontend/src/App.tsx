import { useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Snapshot } from "@metro/shared-types";
import { API_BASE } from "./api";
import { saved, useSnapshotStore } from "./state";
import { ingestSnapshot, startMotionEngine, synchronizeClock } from "./motion-engine";
import { Shell } from "./Shell";
import { Home } from "./views/Home";
import { LineView } from "./views/LineView";
import { TrainView } from "./views/TrainView";
import { About } from "./views/About";
import { Notices } from "./components/Notices";
import { StationDrawer } from "./components/StationDrawer";

const predictions = Snapshot.omit({ metadata: true });
function Connection() {
  const theme = useSnapshotStore((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "light" ? "#fbfbf9" : "#0e131c");
  }, [theme]);
  useEffect(() => {
    const stop = startMotionEngine();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const systemTheme = matchMedia("(prefers-color-scheme: dark)");
    const changeReduced = () => useSnapshotStore.setState({ reducedMotion: reduced.matches });
    const changeTheme = () => {
      if (!saved("metro-theme"))
        useSnapshotStore.setState({
          theme: systemTheme.matches ? "dark" : "light",
        });
    };
    reduced.addEventListener("change", changeReduced);
    systemTheme.addEventListener("change", changeTheme);
    const controller = new AbortController();
    let active = true;
    const requestStart = performance.now();
    void fetch(`${API_BASE}/now`, { signal: controller.signal })
      .then(async (response) => {
        const serverTime = Number(response.headers.get("X-Server-Time"));
        if (active && serverTime > 0)
          synchronizeClock(serverTime + (performance.now() - requestStart) / 2000);
        if (response.status === 204) {
          if (active) useSnapshotStore.setState({ loading: false });
          return;
        }
        if (!response.ok) throw new Error();
        const parsed = Snapshot.parse(await response.json());
        if (active) ingestSnapshot(parsed);
      })
      .catch(() => {
        if (active && !useSnapshotStore.getState().snapshot)
          useSnapshotStore.setState({
            loading: false,
            error: "Não foi possível obter os dados. A tentar novamente…",
          });
      });
    const stream = new EventSource(`${API_BASE}/stream?catalog=changes`);
    stream.onopen = () => useSnapshotStore.setState({ connected: true });
    let catalog: Snapshot["metadata"] | undefined;
    stream.onmessage = (event) => {
      try {
        const packet = JSON.parse(event.data);
        if (packet.metadata === undefined) {
          if (!catalog) throw new Error("Missing initial station catalog");
          ingestSnapshot({ ...predictions.parse(packet), metadata: catalog });
        } else {
          const full = Snapshot.parse(packet);
          catalog = full.metadata;
          ingestSnapshot(full);
        }
      } catch {
        useSnapshotStore.setState({
          error: "Recebemos dados inválidos. A aguardar atualização.",
        });
      }
    };
    stream.onerror = () =>
      useSnapshotStore.setState({
        connected: false,
        loading: false,
        error: "Ligação interrompida. A tentar novamente…",
      });
    return () => {
      active = false;
      controller.abort();
      stream.close();
      stop();
      reduced.removeEventListener("change", changeReduced);
      systemTheme.removeEventListener("change", changeTheme);
    };
  }, []);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <Connection />
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="station/:id" element={<StationDrawer />} />
          <Route path="line/:id" element={<LineView />} />
          <Route path="train/:id" element={<TrainView />} />
          <Route path="about" element={<About />} />
          <Route path="notices/:id?" element={<Notices />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
