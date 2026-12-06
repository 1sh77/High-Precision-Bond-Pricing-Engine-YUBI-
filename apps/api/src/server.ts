import { createApp } from './app.js';
import { parseApiEnv } from './config/env.js';

function startServer(): void {
  const env = parseApiEnv(process.env);
  const app = createApp(env);

  const server = app.listen(env.PORT, env.HOST, () => {
    console.info(
      JSON.stringify({
        level: 'info',
        event: 'server_started',
        service: 'yubi-bond-api',
        host: env.HOST,
        port: env.PORT,
        environment: env.NODE_ENV,
      }),
    );
  });

  const shutdown = (signal: string) => {
    console.info(JSON.stringify({ level: 'info', event: 'server_shutting_down', signal }));
    server.close((closeErr) => {
      if (closeErr) {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'server_shutdown_error',
            message: closeErr.message,
          }),
        );
        process.exit(1);
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
