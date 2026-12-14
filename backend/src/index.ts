import http from 'http';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { attachWebSocketServer } from './websocket/wsServer.js';
import { startSimulator } from './services/simulator.js';

const app = createApp();
const server = http.createServer(app);
attachWebSocketServer(server);
startSimulator();

server.listen(env.port, () => {
  console.log(
    `[MAHAKUMBH INTELLIGENCE] Backend API + WS running on http://localhost:${env.port} (DEMO_MODE=${env.demoMode})`,
  );
});
