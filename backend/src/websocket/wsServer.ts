import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { eventBus } from '../services/eventBus.js';
import { env } from '../config/env.js';

export function attachWebSocketServer(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    ws.send(
      JSON.stringify({
        type: 'CONNECTION_ESTABLISHED',
        payload: {
          demoMode: env.demoMode,
          transportMode: eventBus.transportMode,
          message: 'Connected to MAHAKUMBH INTELLIGENCE telemetry stream (DEMO MODE)',
        },
        timestamp: new Date().toISOString(),
        isSimulated: true,
      }),
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string };
        if (msg.type === 'PING') {
          ws.send(JSON.stringify({ type: 'PONG', timestamp: new Date().toISOString() }));
        }
      } catch {
        // Ignore malformed client frames
      }
    });
  });

  eventBus.subscribe((event) => {
    const serialized = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  });

  return wss;
}
