import { ArrowRightIcon, ChevronDownIcon, MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import { color, findTrain, reachable, type Row, type Network } from "../network";
import type { Train } from "@metro/shared-types";
import { etaText, LINE_LABEL } from "../format";
import { useSnapshotStore } from "../state";

export function WalkIcon() {
  return (
    <svg
      className="ic"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="14" cy="4" r="2" />
      <path d="m5 13 2-4 5-2 3 5 5 1M12 7l-2 7 5 3 1 5M10 14l-4 8" />
    </svg>
  );
}
type Props = {
  net: Network;
  rows: Row[];
  minutes: number;
  update: (value: number) => void;
  choice: string;
  choose: (id: string) => void;
  follow: (train: Train) => void;
};
const keyOf = (row: Row) => row.line + ":" + row.destination;
export function Walk({ net, rows, minutes, update, choice, choose, follow }: Props) {
  const now = useSnapshotStore((s) => s.now);
  const candidates = rows.filter((r) => !r.reason);
  const row = choice
    ? candidates.find((r) => keyOf(r) === choice)
    : (candidates.find((r) => r.items.length) ?? candidates[0]);
  const item = row && !net[row.line].issue ? reachable(row, minutes, now) : undefined;
  const train = row ? findTrain(net, row.line, item) : undefined;
  return (
    <section className="walk">
      <h3 className="walkTitle">
        <WalkIcon />
        Se sair agora
      </h3>
      <div className="walkControl">
        Até ao cais
        <div>
          <button
            onClick={() => update(minutes - 1)}
            disabled={minutes <= 0}
            aria-label="Menos um minuto"
          >
            <MinusIcon className="ic" />
          </button>
          <b>{minutes} min</b>
          <button
            onClick={() => update(minutes + 1)}
            disabled={minutes >= 15}
            aria-label="Mais um minuto"
          >
            <PlusIcon className="ic" />
          </button>
        </div>
      </div>
      {candidates.length > 0 && (
        <label className="walkChoice">
          {row && <i className="dot" style={color(row.line)} />}
          <select
            aria-label="Sentido da viagem"
            value={row ? keyOf(row) : ""}
            onChange={(e) => choose(e.target.value)}
          >
            {!row && (
              <option value="" disabled>
                {choice.split(":")[1]} · indisponível
              </option>
            )}
            {candidates.map((r) => (
              <option key={keyOf(r)} value={keyOf(r)}>
                {r.destination} · {LINE_LABEL[r.line]}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="ic" />
        </label>
      )}
      <button className="walkResult" disabled={!train} onClick={() => train && follow(train)}>
        {item && row ? (
          <>
            {row.items[0] === item ? "O próximo em" : "O segundo em"}
            <b>{etaText(item, now)}</b>
            <ArrowRightIcon className="ic" />
          </>
        ) : !row || net[row.line].issue ? (
          "Consulte os avisos da linha"
        ) : row.items.length ? (
          "Sem tempo para estes comboios"
        ) : (
          "Sem previsões recentes"
        )}
      </button>
      <p className="walkFoot">Estimativa com 1 min de margem</p>
    </section>
  );
}
