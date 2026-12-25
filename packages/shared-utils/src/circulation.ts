import type { Line, LineName } from "@metro/shared-types";
import { lineOrder } from "@metro/station-data";
import { stationById } from "@metro/station-data/stations";

export const normalizeText = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export type Circulation = "normal" | "stopped" | "partial" | "warning" | "unknown";

export function circulation(message: string): Circulation {
  const text = normalizeText(message).replace(/^(linha )?(verde|amarela|azul|vermelha) /, "");
  if (!text || /^(unknown|indisponivel|estado (do operador )?indisponivel)$/.test(text))
    return "unknown";
  if (
    /\b(retomad[ao]|restabelecid[ao]|normalizad[ao]|reposta|reposto)\b/.test(text) &&
    !/\b(nao|ainda|sera|preve|parcialmente)\b/.test(text)
  )
    return "normal";
  if (
    /^(ok|normal|circulacao normal|servico normal|sem perturbacoes|a circular normalmente|circulacao normal na linha (verde|amarela|azul|vermelha))$/.test(
      text,
    )
  )
    return "normal";
  if (
    /\b(interrompid[ao]|suspens[ao]|sem circulacao|nao ha circulacao|nao circulam comboios|interrupcao)\b/.test(
      text,
    ) &&
    !/\b(sera|podera|preve|prevista|possivel|amanha|estara|programada|temporaria a partir|sem interrupcao|nao esta interrompida|nao se encontra interrompida|sem estar interrompida)\b/.test(
      text,
    )
  ) {
    return /\b(entre|troco|parcial|apenas|estacao|exceto|sentido)\b/.test(text)
      ? "partial"
      : "stopped";
  }
  return "warning";
}

export function lineState(status: Line["status"] | undefined, now: number) {
  return status?.observedAt != null && now - status.observedAt < 120
    ? circulation(status.message)
    : "unknown";
}

// Only suppress a section when the operator explicitly names both ends of a
// suspended section. “Circulação apenas entre …” describes the open section.
export function blockedSection(line: LineName, message: string) {
  const text = normalizeText(message);
  if (
    !/\b(interrompid[ao]|suspens[ao]|interrupcao|sem circulacao)\b.*\bentre\b/.test(text) ||
    /\b(apenas|sentido|exceto)\b/.test(text)
  )
    return [];
  const section = text.split(" entre ")[1] ?? "";
  const stations = lineOrder[line].filter((id) =>
    (" " + section + " ").includes(" " + normalizeText(stationById[id].name) + " "),
  );
  return stations.length === 2
    ? lineOrder[line].slice(
        lineOrder[line].indexOf(stations[0]),
        lineOrder[line].indexOf(stations[1]) + 1,
      )
    : [];
}
