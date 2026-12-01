import { loadConfig } from './config.js';
import { buildApp } from './app.js';
import { createStorage } from './storage/index.js';
import { prisma } from './db.js';

const cfg = loadConfig();
const storage = createStorage(cfg);

async function main() {
  // Storage init is retried: MinIO may start after the API container.
  for (let i = 1; ; i++) {
    try {
      await storage.init();
      break;
    } catch (e) {
      if (i >= 30) throw e;
      console.warn(`storage not ready (${(e as Error).message}), retry ${i}/30`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  const app = await buildApp(cfg, storage);
  // Pentest PT-02: production without mandatory admin 2FA is a misconfiguration — say so loudly at every start.
  if (cfg.NODE_ENV === 'production' && (!cfg.MFA_KEY || !cfg.MFA_REQUIRED_ROLES.includes('admin'))) {
    app.log.warn({ securityConfig: { mfaKeySet: !!cfg.MFA_KEY, mfaRequiredRoles: cfg.MFA_REQUIRED_ROLES } },
      'SECURITY: two-factor authentication is not enforced for admin — set MFA_KEY and MFA_REQUIRED_ROLES=admin,lead (docs/security/pentest PT-02)');
  }
  const close = async () => {
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', close);
  process.on('SIGINT', close);
  await app.listen({ port: cfg.PORT, host: cfg.HOST });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
