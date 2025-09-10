import express from "express";
import cors from "cors";
import morgan from "morgan";
import compression from "compression";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { initCacheFromEnv, cacheGet, cacheSet } from "./cache.js";
import { mapToTecDoc } from "./tecdoc.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5179;

app.use(cors());
app.use(express.json());
app.use(morgan("dev"));
app.use(compression());

// Initialize optional MySQL cache (safe if not configured)
await initCacheFromEnv(process.env);

app.get("/health", (req, res) => {
  res.json({ ok: true, version: "0.4.4" });
});

// ---------- Config ----------
const RDW_BASE_VEH   = process.env.RDW_BASE_VEH   || "https://opendata.rdw.nl/resource/m9d7-ebf2.json"; // vehicles
const RDW_BASE_EMIS  = process.env.RDW_BASE_EMIS  || "https://opendata.rdw.nl/resource/8ys7-d773.json"; // emissions/fuel
const RDW_BASE_RECALL= process.env.RDW_BASE_RECALL || ""; // optional recalls dataset (if available)
const SOCRATA_APP_TOKEN = process.env.SOCRATA_APP_TOKEN; // optional
const VIN_DECODER_ENDPOINT = process.env.VIN_DECODER_ENDPOINT; // optional external decoder

function sanitizePlate(raw) {
  if (!raw) return "";
  return String(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function sanitizeVIN(raw) {
  if (!raw) return "";
  return String(raw).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0,17);
}
function socrataHeaders() {
  const headers = {};
  if (SOCRATA_APP_TOKEN) headers["X-App-Token"] = SOCRATA_APP_TOKEN;
  return headers;
}

async function fetchJSON(url, headers = {}) {
  const r = await fetch(url, { headers });
  if (!r.ok) {
    const text = await r.text().catch(() => "");
    const err = new Error(`Upstream error ${r.status}`);
    err.status = r.status;
    err.detail = text?.slice?.(0, 500) || "";
    throw err;
  }
  return r.json();
}

function buildVariantKey({ typeApproval, make, model, body }) {
  const parts = [typeApproval, make, model, body]
    .filter(Boolean)
    .map(s => String(s).trim().toUpperCase().replace(/\s+/g, "_"));
  return parts.length ? parts.join("__") : null;
}

async function loadSafetyGateItems(env = process.env) {
  try {
    const url = env.SAFETY_GATE_JSON_URL;
    if (url) {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Safety Gate fetch error ${r.status}`);
      return await r.json();
    }
    const pathUrl = new URL("./sample/safety_gate_sample.json", import.meta.url);
    const text = fs.readFileSync(pathUrl, "utf8");
    return JSON.parse(text);
  } catch (e) {
    console.warn("Safety Gate load failed:", e.message);
    return { items: [] };
  }
}

function matchSafetyGate(normalized, safety) {
  const make = String(normalized.make || "").toUpperCase();
  const model = String(normalized.model || "").toUpperCase();
  const typeApproval = String(normalized.type_approval || "").toUpperCase();
  const items = safety?.items || [];
  return items.filter(it => {
    const imake = String(it.make || "").toUpperCase();
    const models = (it.models || []).map(m => String(m).toUpperCase());
    const hasMake = imake && imake === make;
    const hasModel = !models.length || models.includes(model);
    const hasType = !it.type_approval_range || typeApproval.includes((it.type_approval_range.split("*")[0] || "").toUpperCase().split(" ")[0]);
    return hasMake && hasModel && hasType;
  });
}

// ---------- Diagnostics ----------
app.get("/api/diag", async (req, res) => {
  try {
    const testPlate = (req.query.plate || "44ZKBH").toUpperCase().replace(/[^A-Z0-9]/g,'');
    const headers = socrataHeaders();

    const vehURL = new URL(RDW_BASE_VEH);  vehURL.searchParams.set("kenteken", testPlate);
    const emisURL = new URL(RDW_BASE_EMIS); emisURL.searchParams.set("kenteken", testPlate);

    const results = {};
    for (const [name, url] of [["vehicle", vehURL.toString()], ["emissions", emisURL.toString()]]) {
      try {
        const r = await fetch(url, { headers });
        const text = await r.text();
        results[name] = { ok: r.ok, status: r.status, url, sample: text.slice(0, 500) };
      } catch (e) {
        results[name] = { ok: false, error: String(e), url };
      }
    }
    return res.json({ ok: true, plate: testPlate, results });
  } catch (err) {
    console.error("DIAG ERROR", err);
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ---------- Main: /api/car ----------
app.get("/api/car", async (req, res) => {
  try {
    const raw = req.query.plate;
    const plate = sanitizePlate(raw);
    if (!plate) return res.status(400).json({ error: "Missing 'plate' query param." });

    const ttl = Number(process.env.CACHE_TTL_SECONDS || 86400);
    const headers = socrataHeaders();

    // Vehicle core (cached)
    const vehKey = `veh:${plate}`;
    let vehicleArr = await cacheGet(vehKey, ttl);
    if (!vehicleArr) {
      const vehURL = new URL(RDW_BASE_VEH);
      vehURL.searchParams.set("kenteken", plate);
      vehicleArr = await fetchJSON(vehURL.toString(), headers);
      await cacheSet(vehKey, vehicleArr);
    }
    const vehicle = Array.isArray(vehicleArr) && vehicleArr.length ? vehicleArr[0] : null;
    if (!vehicle) return res.status(404).json({ error: "No vehicle found for that plate." });

    // Emissions (cached)
    const emisKey = `emis:${plate}`;
    let emissions = await cacheGet(emisKey, ttl);
    if (!emissions) {
      const emisURL = new URL(RDW_BASE_EMIS);
      emisURL.searchParams.set("kenteken", plate);
      emissions = await fetchJSON(emisURL.toString(), headers);
      await cacheSet(emisKey, emissions);
    }

    
    // RDW recalls (optional, cached)
    let rdwRecalls = [];
    if (RDW_BASE_RECALL) {
      const recKey = `rec:${plate}`;
      rdwRecalls = await cacheGet(recKey, ttl);
      if (!rdwRecalls) {
        const recURL = new URL(RDW_BASE_RECALL);
        recURL.searchParams.set("kenteken", plate);
        rdwRecalls = await fetchJSON(recURL.toString(), headers);
        await cacheSet(recKey, rdwRecalls);
      }
    }

    const normalized = {
      plate: vehicle.kenteken || plate,
      make: vehicle.merk || null,
      model: vehicle.handelsbenaming || null,
      body: vehicle.inrichting || null,
      color_primary: vehicle.eerste_kleur || null,
      color_secondary: vehicle.tweede_kleur || null,
      seats: vehicle.aantal_zitplaatsen ? Number(vehicle.aantal_zitplaatsen) : null,
      mass_kerb_kg: vehicle.massa_ledig_voertuig ? Number(vehicle.massa_ledig_voertuig) : null,
      date_first_admission: vehicle.datum_eerste_toelating_dt || vehicle.datum_eerste_toelating || null,
      date_first_nl: vehicle.datum_eerste_toelating_dt || vehicle.datum_eerste_toelating || null,
      type_approval: vehicle.typegoedkeuringsnummer || null,
      variant_key: buildVariantKey({
        typeApproval: vehicle.typegoedkeuringsnummer,
        make: vehicle.merk,
        model: vehicle.handelsbenaming,
        body: vehicle.inrichting
      }),
      fuels: emissions?.map(e => ({
        sequence: e.volgnummer_brandstof ? Number(e.volgnummer_brandstof) : null,
        description: e.brandstof_omschrijving || null,
        co2_combined: e.co2_uitstoot_gecombineerd ? Number(e.co2_uitstoot_gecombineerd) : null,
        electric_range_km: e.actieradius_elektrisch ? Number(e.actieradius_elektrisch) : null,
        fuel_consumption_comb_l_100km: e.brandstofverbruik_gecombineerd ? Number(e.brandstofverbruik_gecombineerd) : null,
        emission_standard: e.emissiecode_omschrijving || null,
      })) || [],
      
      rdw_recalls: rdwRecalls || [],
      raw: { vehicle, emissions, rdw_recalls: rdwRecalls }
    };

    // Enrichment (dimensions, masses, towing, flags, etc.)
    Object.assign(normalized, {
      vehicle_type: vehicle.voertuigsoort || null,
      eu_category: vehicle.europese_voertuigcategorie || null,
      length_cm: vehicle.lengte ? Number(vehicle.lengte) : null,
      width_cm: vehicle.breedte ? Number(vehicle.breedte) : null,
      height_cm: vehicle.hoogte_voertuig ? Number(vehicle.hoogte_voertuig) : null,
      wheelbase_cm: vehicle.wielbasis ? Number(vehicle.wielbasis) : null,
      max_mass_vehicle_kg: vehicle.toegestane_maximum_massa_voertuig ? Number(vehicle.toegestane_maximum_massa_voertuig) : null,
      tech_max_mass_vehicle_kg: vehicle.technische_max_massa_voertuig ? Number(vehicle.technische_max_massa_voertuig) : null,
      max_mass_combination_kg: vehicle.maximum_massa_samenstelling ? Number(vehicle.maximum_massa_samenstelling) : null,
      max_tow_unbraked_kg: vehicle.maximum_massa_trekken_ongeremd ? Number(vehicle.maximum_massa_trekken_ongeremd) : null,
      max_tow_braked_kg: vehicle.maximum_trekken_massa_geremd ? Number(vehicle.maximum_trekken_massa_geremd) : null,
      registration_date: vehicle.datum_tenaamstelling_dt || vehicle.datum_tenaamstelling || null,
      gross_bpm_eur: vehicle.bruto_bpm ? Number(vehicle.bruto_bpm) : null,
      catalog_price_eur: vehicle.catalogusprijs ? Number(vehicle.catalogusprijs) : null,
      insured_wam: vehicle.wam_verzekerd || null,
      export_indicator: vehicle.export_indicator || null,
      recall_open_indicator: vehicle.openstaande_terugroepactie_indicator || null,
      taxi_indicator: vehicle.taxi_indicator || null,
      can_be_registered: vehicle.tenaamstellen_mogelijk || null,
      odometer_last_year: vehicle.jaar_laatste_registratie_tellerstand ? Number(vehicle.jaar_laatste_registratie_tellerstand) : null,
      odometer_judgement: vehicle.tellerstandoordeel || null,
      odometer_judgement_code: vehicle.code_toelichting_tellerstandoordeel || null,
      type_code: vehicle.type || null,
      variant_code: vehicle.variant || null,
      version_code: vehicle.uitvoering || null,
      apk_expiry_date: vehicle.vervaldatum_apk_dt || vehicle.vervaldatum_apk || null
    });

    // TecDoc mapping scaffold & Safety Gate cross-ref
    const tecdoc = mapToTecDoc(normalized);
    const safety = await loadSafetyGateItems(process.env);
    const safetyMatches = matchSafetyGate(normalized, safety);

    res.json({ ...normalized, tecdoc, safety_gate_matches: safetyMatches });
  } catch (err) {
    console.error(err);
    const status = err?.status || 500;
    res.status(status).json({ error: "Server/upstream error", detail: err?.detail || err?.message || String(err) });
  }
});

// ---------- VIN route ----------
app.get("/api/vin", async (req, res) => {
  try {
    const vin = sanitizeVIN(req.query.vin);
    if (!vin || vin.length !== 17) {
      return res.status(400).json({ error: "Provide a 17-character VIN via ?vin=" });
    }
    if (VIN_DECODER_ENDPOINT) {
      const url = new URL(VIN_DECODER_ENDPOINT);
      url.searchParams.set("vin", vin);
      const r = await fetch(url.toString());
      if (!r.ok) {
        const text = await r.text();
        return res.status(502).json({ error: "VIN decoder upstream error", status: r.status, detail: text.slice(0,500) });
      }
      const data = await r.json();
      return res.json({ vin, decoded: data, source: "external" });
    }
    // local stub
    const decoded = {
      wmi: vin.slice(0,3),
      vds: vin.slice(3,9),
      vis: vin.slice(9,17),
      make: null, model: null, year: null
    };
    return res.json({ vin, decoded, source: "stub" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "VIN decode error", detail: err?.message || String(err) });
  }
});

// ---------- Static client ----------
const clientDist = path.join(__dirname, "..", "client", "dist");
app.use(express.static(clientDist));
app.get("*", (req, res) => {
  res.sendFile(path.join(clientDist, "index.html"), err => {
    if (err) res.status(404).json({ error: "Not found (build client first)" });
  });
});

app.listen(PORT, () => {
  console.log(`Vehicle Lookup server running on http://localhost:${PORT}`);
});
