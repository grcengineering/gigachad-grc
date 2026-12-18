import { createGatewayApp, type GatewayOptions } from './app';
import { sandboxOptions } from './sandbox';

export async function bootstrap(options: GatewayOptions = {}, port = 3100) {
  if (options.syntheticData !== true) return;
  const app = await createGatewayApp(options);
  await app.listen(port, '127.0.0.1');
  return app;
}

if (require.main === module) {
  void bootstrap(sandboxOptions(process.env));
}
