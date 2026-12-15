import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createSqliteStore, type SqliteStore } from '../db/sqliteStore';
import { checkTopicsNow } from './runner';

const stores: SqliteStore[] = [];
const servers: Server[] = [];

function startMockFeedServer(): Promise<{ url: string; server: Server }> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      if (req.url === '/rss.xml') {
        res.writeHead(200, { 'content-type': 'application/rss+xml' });
        res.end(`
          <rss version="2.0"><channel>
            <item><title>Desk lamp comparison</title><link>https://example.com/lamp</link><description>CRI 95 test results</description></item>
            <item><title>Standing desk wobble test</title><link>https://example.com/wobble</link><description>Tested at 115 cm</description></item>
          </channel></rss>
        `);
        return;
      }
      if (req.url === '/blog') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<html><head><link rel="alternate" type="application/rss+xml" href="/rss.xml" /></head><body>Blog</body></html>');
        return;
      }
      res.writeHead(500);
      res.end('Server error');
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') return reject(new Error('No addr'));
      servers.push(server);
      resolve({ url: `http://127.0.0.1:${addr.port}`, server });
    });
  });
}

afterEach(async () => {
  while (stores.length > 0) stores.pop()?.close();
  while (servers.length > 0) {
    const s = servers.pop();
    if (s) await new Promise<void>((r) => s.close(() => r()));
  }
});

describe('P4a.2 Research runner', () => {
  it('fetches feeds, discovers blog RSS, deduplicates on re-check, and isolates broken sources', async () => {
    const { url } = await startMockFeedServer();
    const store = createSqliteStore(':memory:', 'empty');
    stores.push(store);

    store.write((tx) => {
      tx.put('topics', 'topic-desks', {
        id: 'topic-desks',
        name: 'Home office',
        shortName: 'Home',
        sources: [`${url}/blog`, `${url}/broken`],
        newToday: 0,
      });
    });

    const first = await checkTopicsNow(store, { timeoutMs: 2000, allowPrivateHosts: true });
    expect(first.added).toBe(2);
    expect(first.checkedTopics).toBe(1);
    expect(first.errors).toHaveLength(1);

    const db1 = store.read();
    expect(db1.topics['topic-desks']?.newToday).toBe(2);
    expect(db1.topics['topic-desks']?.lastCheckedAt).toBeDefined();
    expect(db1.meta.lastResearchCheck).toBeDefined();
    expect(Object.values(db1.finds).map((f) => f.title).sort()).toEqual([
      'Desk lamp comparison',
      'Standing desk wobble test',
    ]);

    // Running a second time deduplicates cleanly (0 new finds added)
    const second = await checkTopicsNow(store, { timeoutMs: 2000, allowPrivateHosts: true });
    expect(second.added).toBe(0);
    expect(Object.keys(store.read().finds)).toHaveLength(2);
  });

  it('falls back to topic name when sources is empty and skips blank topics without stamping lastCheckedAt', async () => {
    const { url } = await startMockFeedServer();
    const store = createSqliteStore(':memory:', 'empty');
    stores.push(store);

    store.write((tx) => {
      tx.put('topics', 'topic-direct', {
        id: 'topic-direct',
        name: `${url}/rss.xml`,
        shortName: 'RSS',
        sources: [],
        newToday: 0,
      });
      tx.put('topics', 'topic-blank', {
        id: 'topic-blank',
        name: '   ',
        shortName: '',
        sources: [],
        newToday: 0,
      });
    });

    const result = await checkTopicsNow(store, { timeoutMs: 2000, allowPrivateHosts: true });
    expect(result.added).toBe(2);
    expect(result.checkedTopics).toBe(1);

    const db = store.read();
    expect(db.topics['topic-direct']?.lastCheckedAt).toBeDefined();
    expect(db.topics['topic-direct']?.newToday).toBe(2);
    expect(db.topics['topic-blank']?.lastCheckedAt).toBeUndefined();
  });
});
