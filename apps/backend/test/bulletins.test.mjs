import assert from "node:assert/strict";
import { test } from "node:test";
import { Bulletins } from "@metro/shared-types";
import { bulletinReader, communicationsFrom } from "../dist/bulletins.js";
import { settings } from "./helpers.mjs";

const link = "https://www.metrolisboa.pt/institucional/2026/12/17/greve-31-de-dezembro/";
const html = `<a href="${link}"><img alt=""></a>
<h2><a href="${link}">Pré-aviso de <em>greve</em></a></h2>
<a href="${link}">Ler mais</a>
<a href="https://example.org/institucional/2026/12/17/greve/">Greve</a>
<a href="https://www.metrolisboa.pt/institucional/2026/12/18/exposicao/">Exposição de arte</a>`;

void test("the dated communications list keeps one plain-text link per relevant Metro article", () => {
  assert.deepEqual(communicationsFrom(html), [
    {
      title: "Pré-aviso de greve",
      url: link,
      publishedAt: Date.parse("2026-12-17T00:00:00Z") / 1000,
    },
  ]);
  assert.throws(() => communicationsFrom("<p>Invalid response</p>"));
});

void test("readers coalesce simultaneous requests and never attach the X token to Metro", async () => {
  const requests = [];
  const read = bulletinReader(
    settings({ mock: false, xToken: "example" }),
    async (url, options) => {
      requests.push(url);
      if (url.includes("metrolisboa.pt")) {
        assert.equal(options.headers, undefined);
        return new Response(html);
      }
      assert.equal(options.headers.Authorization, "Bearer example");
      if (url.endsWith("/by/username/metro_lisboa")) return Response.json({ data: { id: "456" } });
      assert.match(url, /users\/456\/tweets/);
      return Response.json({
        data: [
          {
            id: "789",
            text: "Linha Verde: circulação interrompida.",
            created_at: "2026-01-15T12:00:00.000Z",
          },
        ],
        meta: { result_count: 1, newest_id: "789" },
      });
    },
  );
  const result = await Promise.all([read(), read(), read()]);
  const news = Bulletins.parse(await read());
  assert.deepEqual(news, result[0]);
  assert.equal(news.metro.items[0].url, link);
  assert.equal(news.x.items[0].url, "https://x.com/metro_lisboa/status/789");
  assert.equal(requests.length, 3);
  assert.ok(!JSON.stringify(news).includes("example"));
});

void test("simulation makes no external calls and denied requests are distinguished from no news", async () => {
  const seen = [];
  const request = async (url) => {
    seen.push(url);
    return new Response("", { status: 403 });
  };
  const simulated = await bulletinReader(settings({ xToken: "example" }), request)();
  assert.equal(seen.length, 0);
  assert.equal(simulated.x.enabled, false);
  const result = await bulletinReader(settings({ mock: false }), request)();
  assert.equal(seen.length, 1);
  assert.equal(result.metro.enabled, true);
  assert.equal(result.metro.available, false);
  assert.equal(result.x.enabled, false);
});

void test("a Metro self-reply can resolve its parent line, while passenger replies stay out of the feed", async () => {
  const read = bulletinReader(settings({ mock: false, xToken: "example" }), async (url) => {
    if (url.includes("metrolisboa.pt")) return new Response(html);
    if (url.endsWith("metro_lisboa")) return Response.json({ data: { id: "456" } });
    return Response.json({
      data: [
        {
          id: "790",
          text: "A circulação foi retomada.",
          created_at: "2026-01-15T12:06:00.000Z",
          in_reply_to_user_id: "456",
          referenced_tweets: [{ id: "788", type: "replied_to" }],
        },
        {
          id: "789",
          text: "Linha Azul: circulação normal",
          created_at: "2026-01-15T12:03:00.000Z",
          in_reply_to_user_id: "123",
          referenced_tweets: [{ id: "100", type: "replied_to" }],
        },
        {
          id: "788",
          text: "Linha Verde: circulação interrompida.",
          created_at: "2026-01-15T12:00:00.000Z",
        },
      ],
      meta: { result_count: 3, newest_id: "790" },
    });
  });
  const result = await read();
  assert.deepEqual(
    result.x.items.map((p) => p.line),
    ["verde", "verde"],
  );
  assert.equal(result.x.items[0].title, "A circulação foi retomada.");
});
