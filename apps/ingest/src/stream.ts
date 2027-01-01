import type { VesselState } from './state';

const URL = 'https://ais.openwaters.io/v1/stream';

type Credentials = Pick<Env, 'OPENWATERS_API_KEY' | 'OPENWATERS_CONTACT'>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function connect(env: Credentials): Promise<WebSocket> {
  const response = await fetch(URL, {
    headers: {
      Upgrade: 'websocket',
      Authorization: `Bearer ${env.OPENWATERS_API_KEY}`,
      // Open Waters requires an app name, version, and contact.
      'User-Agent': `mariner/1.0 (${env.OPENWATERS_CONTACT})`,
    },
  });
  const ws = response.webSocket;
  if (!ws) throw new Error(`WebSocket upgrade failed (${response.status})`);
  ws.binaryType = 'arraybuffer';
  ws.accept();
  // No bbox means worldwide. The snapshot replays each vessel's last known state before live events.
  ws.send(JSON.stringify({ type: 'subscribe', snapshot: true }));
  return ws;
}

/** Streams AIS messages into `state` until `deadline` (epoch ms), reconnecting with backoff. */
export async function listen(env: Credentials, state: VesselState, deadline: number) {
  let attempt = 0;
  while (Date.now() < deadline) {
    try {
      const ws = await connect(env);
      console.log('connected, subscription sent');
      const progress = setInterval(
        () =>
          console.log(
            `progress: ${state.messageCount} messages, ${state.vessels.size} vessels, ${Math.round((deadline - Date.now()) / 1000)}s left`,
          ),
        30_000,
      );
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, Math.max(0, deadline - Date.now()));
        const done = () => {
          clearTimeout(timer);
          resolve();
        };
        ws.addEventListener('message', (event) => {
          const data = event.data;
          let frame: Record<string, unknown>;
          try {
            frame = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data as ArrayBuffer));
          } catch {
            return;
          }
          if (frame.type === 'event') {
            // Only real data resets the backoff: a rejected token still connects, and fast retries earn a ban.
            attempt = 0;
            state.ingest(frame);
          } else if (frame.type === 'error') {
            console.error(`stream refused: ${String(frame.error)}`);
          } else if (frame.type === 'welcome') {
            console.log('welcome', JSON.stringify({ role: frame.role, limits: frame.limits, allowances: frame.allowances }));
          }
        });
        ws.addEventListener('close', (event) => {
          if (Date.now() < deadline) console.warn(`socket closed early: ${event.code} ${event.reason}`);
          done();
        });
        ws.addEventListener('error', () => {
          console.warn('socket error');
          done();
        });
      }).finally(() => {
        clearInterval(progress);
        ws.close(1000, 'window complete');
      });
    } catch (error) {
      console.error('stream error', error);
    }
    if (Date.now() >= deadline) break;
    const backoff = Math.min(30_000, 1000 * 2 ** attempt++);
    console.log(`reconnecting (attempt ${attempt})`);
    await sleep(Math.min(backoff * (0.5 + Math.random()), Math.max(0, deadline - Date.now())));
  }
}
