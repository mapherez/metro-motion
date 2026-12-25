import { useOutletContext } from "react-router-dom";
import type { Network, Row } from "./network";
import type { Train } from "@metro/shared-types";

export type Dashboard = {
  net: Network;
  station: string;
  rows: Row[];
  select: (id: string) => void;
  follow: (train: Train) => void;
  favourites: string[];
  toggleFavourite: (id?: string) => void;
  go: (path: string) => void;
  goLine: (line: Train["line"], direction?: number, at?: string) => void;
  back: () => void;
};
export function useDashboard() {
  return useOutletContext<Dashboard>();
}
