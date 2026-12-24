import { buildApp } from './app.ts';
import { migrate } from './migrate.ts';
await migrate();
const app = await buildApp({ logger: { level: process.env.LOG_LEVEL ?? 'info', redact: ['req.headers.cookie', 'req.headers.authorization'] } });
await app.listen({ port: Number(process.env.PORT ?? 4000), host: process.env.HOST ?? '127.0.0.1' });
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, async () => { await app.close(); process.exit(0); });
