import type { ServerResponse } from "node:http";
import type { FastifyBaseLogger } from "fastify";
import { Snapshot } from "@metro/shared-types";
import type { RedisClient } from "./redis.js";
import { closeRedis } from "./redis.js";

export class SnapshotStream {
  // Opt-in clients get a full catalog at connection time and after each
  // catalog change. Each prediction frame is still independently replaceable.
  private catalogs = new WeakMap<ServerResponse, string | null>();
  private clients = new Set<ServerResponse>();
  private blocked = new Set<ServerResponse>();
  private subscriber: RedisClient;
  private subscribed = false;
  private closed = false;
  private heartbeat?: NodeJS.Timeout;

  constructor(
    redis: RedisClient,
    private channel: string,
    private log: FastifyBaseLogger,
  ) {
    this.subscriber = redis.duplicate();
    this.subscriber.on("error", () => this.log.warn("Redis subscriber unavailable"));
    this.subscriber.on("ready", this.subscribe);
    this.subscriber.on("close", this.unavailable);
    this.subscriber.on("message", this.onMessage);
    if (this.subscriber.status === "ready") void this.subscribe();
    this.heartbeat = setInterval(() => this.broadcast(`: ping ${Date.now()}\n\n`), 20000);
    this.heartbeat.unref();
  }

  private subscribe = async () => {
    try {
      await this.subscriber.subscribe(this.channel);
      this.subscribed = !this.closed && this.subscriber.status === "ready";
    } catch {
      this.unavailable();
    }
  };

  private unavailable = () => {
    this.subscribed = false;
    for (const client of this.clients) client.destroy();
    this.clients.clear();
    this.blocked.clear();
  };

  get ready() {
    return !this.closed && this.subscribed && this.subscriber.status === "ready";
  }

  private write(client: ServerResponse, frame: string) {
    // Disconnect slow readers rather than retaining an unbounded queue.
    if (
      client.destroyed ||
      client.writableEnded ||
      client.writableLength > 65536 ||
      this.blocked.has(client)
    ) {
      client.destroy();
      this.clients.delete(client);
      this.blocked.delete(client);
      return;
    }
    try {
      if (!client.write(frame)) {
        // A single v2 snapshot can exceed the stream high-water mark. Allow
        // that bounded frame to drain; disconnect if another frame arrives
        // before it drains rather than accumulating an unbounded queue.
        this.blocked.add(client);
        client.once("drain", () => this.blocked.delete(client));
      }
    } catch {
      client.destroy();
      this.clients.delete(client);
    }
  }

  private broadcast(frame: string) {
    for (const client of this.clients) this.write(client, frame);
  }

  private onMessage = (channel: string, raw: string) => {
    if (channel !== this.channel) return;
    try {
      const snapshot = Snapshot.parse(JSON.parse(raw));
      const full = `data: ${JSON.stringify(snapshot)}\n\n`;
      const { metadata, ...predictions } = snapshot;
      const catalog = JSON.stringify(metadata);
      let compact: string | undefined;
      for (const client of this.clients) {
        if (!this.catalogs.has(client)) {
          this.write(client, full);
          continue;
        }
        const changed = this.catalogs.get(client) !== catalog;
        this.catalogs.set(client, catalog);
        if (!changed) compact ??= `data: ${JSON.stringify(predictions)}\n\n`;
        this.write(client, changed ? full : compact!);
      }
    } catch {
      this.log.warn("Ignoring invalid snapshot on Redis channel");
    }
  };

  add(client: ServerResponse, snapshot: Snapshot | null, changesOnly = false) {
    if (changesOnly) this.catalogs.set(client, snapshot ? JSON.stringify(snapshot.metadata) : null);
    this.clients.add(client);
    const remove = () => {
      this.clients.delete(client);
      this.blocked.delete(client);
    };
    client.once("close", remove);
    client.once("error", remove);
    this.write(client, snapshot ? `data: ${JSON.stringify(snapshot)}\n\n` : ": connected\n\n");
  }

  async close() {
    this.closed = true;
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.unavailable();
    this.subscriber.off("ready", this.subscribe);
    this.subscriber.off("close", this.unavailable);
    this.subscriber.off("message", this.onMessage);
    await closeRedis(this.subscriber);
  }
}
