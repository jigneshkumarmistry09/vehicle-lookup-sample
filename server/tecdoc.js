const MANUFACTURERS = {
  "VOLKSWAGEN": 145,
  "RENAULT": 60,
  "TOYOTA": 72,
  "OPEL": 59,
  "BMW": 26
};

const MODELS = {
  "VOLKSWAGEN": { "GOLF": 1111, "PASSAT": 1112 },
  "RENAULT": { "CLIO": 2211, "MEGANE": 2212 },
  "TOYOTA": { "YARIS": 3311 },
  "OPEL": { "ASTRA": 4411 },
  "BMW": { "3-SERIE": 5511, "3ER": 5511 }
};

function norm(s) { return String(s || "").trim().toUpperCase(); }

export function buildTecDocKey(normalized) {
  const make = norm(normalized.make);
  const model = norm(normalized.model);
  const body = norm(normalized.body);
  const typeApproval = norm(normalized.type_approval);

  return { variant_key: normalized.variant_key || null, make, model, body, typeApproval };
}

export function mapToTecDoc(normalized) {
  const key = buildTecDocKey(normalized);
  const manufacturerId = MANUFACTURERS[key.make] || null;
  const modelId = (MODELS[key.make] || {})[key.model] || null;
  const typeId = null; // would come from licensed TecDoc lookups
  return { manufacturerId, modelId, typeId, key };
}
