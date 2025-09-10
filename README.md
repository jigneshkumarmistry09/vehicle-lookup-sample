# Vehicle Lookup (RDW NL Plate + VIN Stub) — V0.4.4

- Plate → RDW vehicle + emissions + APK (+ optional recalls)
- VIN → pluggable external decoder or local stub
- Normalized response with `variant_key` and TecDoc mapping scaffold
- Optional MySQL cache to reduce upstream calls
- EU Safety Gate cross-reference (sample JSON included)
- **Diagnostics**: `/api/diag?plate=44ZKBH` to test RDW connectivity
- **Tailwind UI** with dark/light theme and **brand color** abstraction (default: indigo)

## Dev Quickstart
Terminal A:
```bash
cd server
npm install
cp .env.example .env
npm run dev
```
Terminal B:
```bash
cd client
npm install
npm run dev
```

## Production
```bash
cd client && npm install && npm run build
cd ../server && npm install && cp .env.example .env && npm run start
```

## Troubleshooting
- If RDW calls error with 403/429, set `SOCRATA_APP_TOKEN` in `server/.env`.
- Behind proxy? set `HTTPS_PROXY=http://user:pass@host:port` before starting the server.


**V0.4.5**: Removed deprecated APK dataset call. APK expiry now read from the main `m9d7-ebf2` dataset (fields `vervaldatum_apk`/`vervaldatum_apk_dt`).