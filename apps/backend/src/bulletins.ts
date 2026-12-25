import { z } from "zod";
import { Notice, type Bulletins } from "@metro/shared-types";
import { lineNames } from "@metro/station-data";
import { circulation, normalizeText } from "@metro/shared-utils";
import type { Config } from "./config.js";

const communications = "https://www.metrolisboa.pt/institucional/comunicar/comunicados-2/";
const relevant = (title: string) =>
  /\b(greve|paralisacao|servicos minimos|desconvoc\w*|circulacao|interrupcao|horario|encerramento|reabertura|suspensao|condicionamentos?|perturbacoes|linha|estacoes)\b/.test(
    normalizeText(title),
  );

// Only dated article links from the official listing. Ignore navigation,
// image links and unexpected markup. HTML never reaches the client.
export function communicationsFrom(html: string): Notice[] {
  const links = new Map<string, Notice>();
  for (const match of html.matchAll(/<a\b[^>]*?\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const date = match[1].match(
      /^https:\/\/www\.metrolisboa\.pt\/institucional\/(\d{4})\/(\d\d)\/(\d\d)\/[\w-]+\/?$/,
    );
    if (!date) continue;
    const title = match[2]
      .replace(/<[^>]*>/g, " ")
      .replace(/&(?:nbsp|#160);/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&#82(?:11|12);/g, "–")
      .replace(/\s+/g, " ")
      .trim();
    if (!title || /^ler mais/i.test(title)) continue;
    const record = Notice.safeParse({
      title,
      url: match[1],
      publishedAt: Date.parse(`${date[1]}-${date[2]}-${date[3]}T00:00:00Z`) / 1000,
    });
    if (record.success && !links.has(match[1])) links.set(match[1], record.data);
  }
  if (!links.size) throw new Error("Unrecognized listing");
  return [...links.values()]
    .filter((item) => relevant(item.title))
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, 8);
}

const identifier = z.string().regex(/^\d+$/);
const account = z.object({ data: z.object({ id: identifier }) });
const posts = z.object({
  data: z
    .array(
      z.object({
        id: identifier,
        text: z.string(),
        created_at: z.string().datetime(),
        in_reply_to_user_id: identifier.optional(),
        referenced_tweets: z.array(z.object({ id: identifier, type: z.string() })).optional(),
      }),
    )
    .optional(),
  meta: z.object({ result_count: z.number(), newest_id: identifier.optional() }),
});
function cache(
  enabled: boolean,
  interval: number,
  read: (previous: Notice[]) => Promise<Notice[]>,
) {
  let result: Bulletins["metro"] = { enabled, available: false, checkedAt: null, items: [] };
  let next = 0,
    inflight: Promise<void> | undefined;
  return async () => {
    if (enabled && !inflight && Date.now() >= next) {
      inflight = read(result.items)
        .then((items) => {
          result = { enabled, available: true, checkedAt: Date.now() / 1000, items };
        })
        .catch(() => {
          result = { ...result, available: false };
        })
        .finally(() => {
          next = Date.now() + (result.available ? interval : Math.max(300000, interval));
          inflight = undefined;
        });
    }
    await inflight;
    return result;
  };
}

// A single, on-demand cache per server. No timers or external calls in mock
// mode, no X requests without a dedicated token, no dependency on ETA polling.
export function bulletinReader(config: Config, request = fetch) {
  const readMetro = cache(!config.mock, 600000, async () => {
    const response = await request(communications, {
      signal: AbortSignal.timeout(4500),
      redirect: "error",
    });
    if (!response.ok) throw new Error("Listing unavailable");
    return communicationsFrom(await response.text());
  });
  let accountId: string | undefined, newest: string | undefined;
  async function getX(path: string) {
    const response = await request("https://api.x.com/2/users/" + path, {
      headers: { Authorization: `Bearer ${config.xToken}` },
      signal: AbortSignal.timeout(3500),
      redirect: "error",
    });
    if (!response.ok) throw new Error("X unavailable");
    return response.json();
  }
  const readX = cache(!config.mock && !!config.xToken, 60000, async (previous) => {
    accountId ??= account.parse(await getX("by/username/metro_lisboa")).data.id;
    const query = new URLSearchParams({
      "tweet.fields": "created_at,in_reply_to_user_id,referenced_tweets",
      exclude: "retweets",
      max_results: "20",
    });
    if (newest) query.set("since_id", newest);
    const page = posts.parse(await getX(`${accountId}/tweets?${query}`));
    const entries = [...previous];
    // Process the parent before its replies. A self-reply such as "Circulação
    // retomada" can refer to an earlier alert without naming the line again.
    const urlOf = (id: string) => `https://x.com/metro_lisboa/status/${id}`;
    for (const post of [...(page.data ?? [])].reverse()) {
      const reply = post.referenced_tweets?.find((r) => r.type === "replied_to");
      if ((reply || post.in_reply_to_user_id) && post.in_reply_to_user_id !== accountId) continue;
      const publishedAt = Date.parse(post.created_at) / 1000;
      const parent = reply ? entries.find((item) => item.url === urlOf(reply.id)) : undefined;
      const text = normalizeText(post.text);
      const named = lineNames.filter((line) => text.includes("linha " + line));
      const line =
        named.length === 1
          ? named[0]
          : parent &&
              !text.includes("linha") &&
              publishedAt >= parent.publishedAt &&
              publishedAt - parent.publishedAt < 3600
            ? parent.line
            : undefined;
      if (!relevant(post.text) && !(line && circulation(post.text) === "normal")) continue;
      const url = urlOf(post.id);
      if (!entries.some((item) => item.url === url))
        entries.push(Notice.parse({ title: post.text.slice(0, 512), publishedAt, url, line }));
    }
    newest = page.meta.newest_id ?? newest;
    return entries.sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 20);
  });
  return async (): Promise<Bulletins> => {
    const [metro, x] = await Promise.all([readMetro(), readX()]);
    return { metro, x };
  };
}
