import { KIND } from "./relevance.mjs";

const MODEL_ID = "Xenova/multilingual-e5-small";

const PROTOTYPES = Object.entries(KIND).map(([category, kind]) => ({
  category,
  text: `passage: ${kind}. Öffentliche Quelle zum Wechselmodell oder zur Doppelresidenz.`,
}));

let extractorPromise;

async function vector(extractor, text) {
  const output = await extractor(`query: ${text}`.slice(0, 1500), { pooling: "mean", normalize: true });
  return Array.from(output.data);
}

function cosine(a, b) {
  let sum = 0;
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i += 1) sum += a[i] * b[i];
  return sum;
}

export async function refineCategory(text) {
  if (process.env.WM_NO_MODEL === "1") return null;
  try {
    const { pipeline } = await import("@huggingface/transformers");
    extractorPromise ??= pipeline("feature-extraction", MODEL_ID, { dtype: "q8" });
    const extractor = await extractorPromise;
    const source = await vector(extractor, text);
    let best = null;
    for (const item of PROTOTYPES) {
      const score = cosine(source, await vector(extractor, item.text));
      if (!best || score > best.score) best = { category: item.category, score, model: MODEL_ID };
    }
    return best;
  } catch (error) {
    return { error: error.message };
  }
}
