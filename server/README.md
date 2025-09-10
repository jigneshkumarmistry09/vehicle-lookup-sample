# Vehicle Lookup — Server (V0.4.4)

Node 18+ required.

## API
- `GET /api/car?plate=XX999X` → NL plate → vehicle + emissions + APK (+ optional recalls) + TecDoc key + Safety Gate matches
- `GET /api/vin?vin=XXXXXXXXXXXXXXX` → VIN decode via external endpoint (if configured) or local stub
- `GET /api/diag?plate=44ZKBH` → tests RDW connectivity (status + first 500 chars)
- `GET /health` → status

## Dev
```bash
npm install
cp .env.example .env
npm run dev
```

## Production
```bash
npm install
cp .env.example .env
npm run start
```

If you see 403/429 on RDW calls, set `SOCRATA_APP_TOKEN` in `.env`.


**V0.4.5**: Deprecated RDW APK dataset removed; using `m9d7-ebf2.vervaldatum_apk(_dt)`.