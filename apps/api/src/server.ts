import 'dotenv/config';
import { env } from './config/env.js';
import { buildApp } from './app.js';
import { SourceScheduler } from './ingestion/scheduler.js';

const app = buildApp();
const scheduler = new SourceScheduler();

app.addHook('onClose', async () => scheduler.stop());

try {
  await app.listen({ host: env.API_HOST, port: env.API_PORT });
  scheduler.start();
} catch (error) {
  scheduler.stop();
  app.log.error(error);
  process.exit(1);
}
