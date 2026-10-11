# Calorie Tracker

Personal calorie, macro, water and weight tracker. A local-first Vue PWA: data lives in IndexedDB on the device, installed to the iPhone home screen, hosted on the homelab via Coolify.

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # static output in dist/
```

Regenerate PWA icons after editing `public/icon.svg`:

```bash
npx pwa-assets-generator
```
