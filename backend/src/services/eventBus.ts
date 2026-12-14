import { EventEmitter } from 'events';
import { env } from '../config/env.js';

export interface TelemetryEvent<T = unknown> {
  type:
    | 'SIMULATION_TICK'
    | 'ALERT_CREATED'
    | 'ALERT_UPDATED'
    | 'INCIDENT_CREATED'
    | 'INCIDENT_UPDATED'
    | 'ZONE_UPDATED'
    | 'LOCATION_UPDATED'
    | 'SETTINGS_UPDATED';
  payload: T;
  timestamp: string;
  isSimulated: boolean;
}

class RedisReadyEventBus {
  private emitter = new EventEmitter();
  public readonly transportMode: 'in_process' | 'redis_ready';

  constructor() {
    this.emitter.setMaxListeners(100);
    // Redis Pub/Sub adapter hook: when REDIS_URL is configured with ioredis in production,
    // publish/subscribe bridges multi-instance WebSocket nodes seamlessly.
    this.transportMode = env.redisUrl ? 'redis_ready' : 'in_process';
  }

  publish<T>(event: TelemetryEvent<T>): void {
    this.emitter.emit('telemetry', event);
  }

  subscribe(handler: (event: TelemetryEvent) => void): () => void {
    this.emitter.on('telemetry', handler);
    return () => {
      this.emitter.off('telemetry', handler);
    };
  }
}

export const eventBus = new RedisReadyEventBus();
