import Anthropic from "@anthropic-ai/sdk"
import type { Accord, Analysis, AnalyzeInput, Gender, PyramidNote, Season, Suggestion } from "../shared/types.js"
import { SEASONS, accordName, clamp, engineAnalyze, NOTE_NAMES } from "../shared/engine.js"
import { FAMILY_COLORS, findNote } from "../shared/notes.js"
import { findArabHouse, findWorldPerfume } from "../shared/perfumes-world.js"

export { engineAnalyze, NOTE_NAMES }

/* ----------------------------------------------------------------------------
   IA olfativa de Dr Oudh Aroma.

   1. Si el servidor tiene ANTHROPIC_API_KEY, el análisis lo escribe Claude
      (modelo claude-opus-5-5) con salida JSON estructurada.
   2. Si no hay clave, o la llamada falla, responde el motor propio: una base
      de más de 350 notas y 140 perfumes célebres del mundo con familia, estación, día/noche e intensidad. Siempre hay
      respuesta, aunque no haya conexión con un modelo.
---------------------------------------------------------------------------- */

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5"
/* ------------------------------------------------------------------- Claude */

const ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "headline", "summary", "family", "subfamilies", "accords", "seasons", "daytime", "occasions",
    "longevity", "sillage", "intensity", "gender", "pyramid", "evolution", "tips", "reference", "similar",
  ],
  properties: {
    headline: { type: "string" },
    summary: { type: "string" },
    family: { type: "string" },
    subfamilies: { type: "array", items: { type: "string" } },
    accords: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "value"],
        properties: { name: { type: "string" }, value: { type: "integer" } },
      },
    },
    seasons: {
      type: "object",
      additionalProperties: false,
      required: ["primavera", "verano", "otono", "invierno"],
      properties: {
        primavera: { type: "integer" }, verano: { type: "integer" }, otono: { type: "integer" }, invierno: { type: "integer" },
      },
    },
    daytime: {
      type: "object",
      additionalProperties: false,
      required: ["dia", "noche"],
      properties: { dia: { type: "integer" }, noche: { type: "integer" } },
    },
    occasions: { type: "array", items: { type: "string" } },
    longevity: { type: "integer" },
    sillage: { type: "integer" },
    intensity: { type: "string" },
    gender: { type: "string", enum: ["masculino", "femenino", "unisex"] },
    pyramid: {
      type: "object",
      additionalProperties: false,
      required: ["top", "heart", "base"],
      properties: Object.fromEntries(
        ["top", "heart", "base"].map((k) => [
          k,
          {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "description"],
              properties: { name: { type: "string" }, description: { type: "string" } },
            },
          },
        ]),
      ),
    },
    evolution: { type: "string" },
    tips: { type: "array", items: { type: "string" } },
    reference: {
      type: "object",
      additionalProperties: false,
      required: ["identified", "name", "brand", "year", "perfumer", "family", "confidence", "inspiredBy", "country"],
      properties: {
        identified: { type: "boolean" },
        name: { type: "string" },
        brand: { type: "string" },
        year: { type: "integer" },
        perfumer: { type: "string" },
        family: { type: "string" },
        confidence: { type: "string", enum: ["alta", "media", "baja"] },
        inspiredBy: { type: "string" },
        country: { type: "string" },
      },
    },
    similar: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "brand", "year", "match", "why"],
        properties: { name: { type: "string" }, brand: { type: "string" }, year: { type: "integer" }, match: { type: "integer" }, why: { type: "string" } },
      },
    },
  },
} as const

const SYSTEM = `Sos el perfumista jefe de "Dr Oudh Aroma", una casa de perfumería árabe y de nicho en Argentina, con formación de nariz y conocimiento enciclopédico de la perfumería mundial: casas de diseñador, nicho, artesanales y, sobre todo, árabes y del Golfo (Lattafa, Lattafa Pride, Armaf, Afnan, Rasasi, Al Haramain, Ajmal, Arabian Oud, Swiss Arabian, Amouage, Maison Alhambra, Fragrance World, French Avenue, Paris Corner, Rayhaan, Zimaya, Ard Al Zaafaran, Al Rehab, Abdul Samad Al Qurashi, Ibraheem Al Qurashi, Khadlaj, Nabeel, Al Wataniah, Emper, Asdaaf, Kayali y attars tradicionales), sus lanzamientos, años, perfumistas, flankers, reformulaciones y en qué perfume se inspira cada versión árabe.

Cómo trabajás:
- Si la consulta nombra un perfume existente, identificalo (nombre exacto, marca, año, perfumista) y usá su pirámide oficial publicada por la marca. Si hay varias versiones (EDT, EDP, Parfum, Elixir), elegí la nombrada o la más conocida y decilo en el resumen.
- Si sólo te dan notas o una descripción, componé la lectura técnica de esa combinación y marcá reference.identified = false.
- Tenés búsqueda web. Usala cuando el perfume sea poco conocido, reciente, un flanker o una casa árabe chica, o si dudás de su pirámide: buscá en la web de la marca, Fragrantica, Parfumo o tiendas oficiales y contrastá. Si es famoso y lo conocés bien, no hace falta buscar.
- Nunca inventes datos de marca: si no conocés el año o el perfumista, poné 0 o "" y bajá la confianza. Si de verdad no existe o no lo encontrás, decilo en el resumen y marcá identified = false.
- En reference.inspiredBy poné el perfume en que se inspira (ej. "Baccarat Rouge 540 de Maison Francis Kurkdjian") si es una versión o alternativa conocida; si no, "". En reference.country, el país de la casa.
- Clasificá con criterio profesional (rueda de Michael Edwards): familia principal y subfamilias (ej. "Ambarado especiado", "Chipre afrutado", "Aromático fougère").
- Nombrá las notas en español, como en las enciclopedias olfativas: cítricos, frutas y frutos secos, flores, flores blancas, verdes y fougères, especias, gourmand, maderas y musgos, resinas y bálsamos, almizcles y ámbar, bebidas, moléculas sintéticas (Iso E Super, Ambroxan, Hedione, Cashmeran…). Describí cada nota en una frase corta y sensorial.
- En "similar" listá de 4 a 6 perfumes reales del mundo con ADN parecido. Si el perfume es un clásico de diseñador o nicho, incluí primero sus alternativas árabes más conocidas; si es árabe, incluí el original que lo inspira. match 0-100 y un "why" breve.
- Escribí en español rioplatense: cálido y evocador, pero técnico y preciso. Nada de relleno ni frases de marketing vacías.
Rangos: accords.value, seasons y daytime de 0 a 100; longevity y sillage de 1 a 5. intensity: "Suave", "Moderada", "Intensa" o "Muy intensa". Entre 4 y 7 acordes, 3 a 5 ocasiones, 3 o 4 consejos de uso y layering.`

let client: Anthropic | null = null
const hasKey = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
export const aiMode = () => (hasKey() ? "claude" : "motor")

function getClient() {
  if (!client) client = new Anthropic({ timeout: 120_000, maxRetries: 1 })
  return client
}

function imageBlock(dataUrl?: string): Anthropic.ImageBlockParam | null {
  const m = dataUrl?.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/)
  if (!m) return null
  return { type: "image", source: { type: "base64", media_type: m[1] as "image/png", data: m[2] } }
}

function describeInput(input: AnalyzeInput) {
  const p = input.notes ?? {}
  return [
    input.name && `Nombre: ${input.name}`,
    input.brand && `Marca: ${input.brand}`,
    p.top?.length && `Notas de salida: ${p.top.join(", ")}`,
    p.heart?.length && `Notas de corazón: ${p.heart.join(", ")}`,
    p.base?.length && `Notas de fondo: ${p.base.join(", ")}`,
    input.description && `Descripción: ${input.description}`,
    input.text && `Consulta del cliente: ${input.text}`,
  ]
    .filter(Boolean)
    .join("\n")
}

type Source = { title: string; url: string }

async function askClaude(content: Anthropic.ContentBlockParam[], schema: object, effort: "low" | "medium" = "low", web = false): Promise<{ data: unknown; sources: Source[] }> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content }]
  const sources: Source[] = []
  // La búsqueda web corre en los servidores de Anthropic; si el turno se pausa, lo reanudamos.
  for (let turn = 0; turn < 4; turn++) {
    const params = {
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort, format: { type: "json_schema", schema } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      ...(web ? { tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 4 }] } : {}),
      messages,
    }
    // Los campos nuevos (fallbacks, web_search_20260209) pueden no estar tipados en esta versión del SDK.
    const res = (await getClient().beta.messages.create(params as never)) as Anthropic.Beta.BetaMessage
    for (const b of res.content) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content) if (r.type === "web_search_result" && !sources.some((x) => x.url === r.url)) sources.push({ title: r.title, url: r.url })
      }
    }
    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content })
      continue
    }
    if (res.stop_reason === "refusal") throw new Error("refusal")
    const texts = res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    const text = texts[texts.length - 1]?.text
    if (!text) throw new Error("respuesta vacía")
    return { data: JSON.parse(text), sources }
  }
  throw new Error("la búsqueda no terminó")
}

export async function analyze(input: AnalyzeInput): Promise<Analysis> {
  const engine = engineAnalyze(input)
  if (!hasKey()) return engine
  try {
    const content: Anthropic.ContentBlockParam[] = []
    const img = imageBlock(input.image)
    if (img) content.push(img)
    const ref = findWorldPerfume([input.name, input.text].filter(Boolean).join(" "))
    content.push({
      type: "text",
      text:
        `Analizá esta fragancia.\n\n${describeInput(input) || "(sin datos: inferí por la imagen)"}\n\n` +
        `Nuestro motor interno detectó estas notas: ${engine.notesDetected.join(", ") || "ninguna"}.` +
        (ref ? `\nNuestra base de referencia reconoce «${ref.name}» de ${ref.brand} (${ref.year}${ref.perfumer ? `, ${ref.perfumer}` : ""}) con salida ${ref.notes.top.join(", ") || "—"}; corazón ${ref.notes.heart.join(", ") || "—"}; fondo ${ref.notes.base.join(", ") || "—"}. Verificala con tu conocimiento.` : ""),
    })
    // Con perfumes que no están en la base (o sólo reconocemos la casa), Claude busca en la web.
    const asksForPerfume = !ref && !!(input.name || input.text) && !engine.notesDetected.length
    const unknownName = !ref && (!!input.name || !!findArabHouse([input.name, input.text].filter(Boolean).join(" ")) || asksForPerfume)
    const { data, sources } = await askClaude(content, ANALYSIS_SCHEMA, "medium", unknownName || !!engine.reference?.note)
    const r = data as Omit<Analysis, "source" | "accords" | "pyramid" | "notesDetected" | "reference"> & {
      reference: { identified: boolean; name: string; brand: string; year: number; perfumer: string; family: string; confidence: "alta" | "media" | "baja"; inspiredBy: string; country: string }
      accords: { name: string; value: number }[]
      pyramid: Record<"top" | "heart" | "base", { name: string; description: string }[]>
    }
    const colorOf = (name: string) => {
      const key = Object.keys(FAMILY_COLORS).find((k) => accordName(k).toLowerCase() === name.toLowerCase() || k.toLowerCase() === name.toLowerCase())
      return key ? FAMILY_COLORS[key] : findNote(name) ? FAMILY_COLORS[findNote(name)!.family] : "#c9a45c"
    }
    const pn = (x: { name: string; description: string }): PyramidNote => ({ ...x, family: findNote(x.name)?.family ?? "Otros" })
    return {
      ...r,
      source: "claude",
      accords: r.accords.map((a) => ({ name: a.name, value: clamp(a.value), color: colorOf(a.name) })),
      seasons: Object.fromEntries(SEASONS.map((s) => [s, clamp(r.seasons[s])])) as Record<Season, number>,
      daytime: { dia: clamp(r.daytime.dia), noche: clamp(r.daytime.noche) },
      longevity: clamp(r.longevity, 1, 5),
      sillage: clamp(r.sillage, 1, 5),
      pyramid: { top: r.pyramid.top.map(pn), heart: r.pyramid.heart.map(pn), base: r.pyramid.base.map(pn) },
      notesDetected: engine.notesDetected,
      reference: r.reference.identified && r.reference.name
        ? {
            name: r.reference.name,
            brand: r.reference.brand,
            year: r.reference.year || undefined,
            perfumer: r.reference.perfumer || undefined,
            family: r.reference.family || undefined,
            confidence: r.reference.confidence,
            inspiredBy: r.reference.inspiredBy || undefined,
            country: r.reference.country || undefined,
            sources: sources.length ? sources.slice(0, 4) : undefined,
          }
        : engine.reference,
      similar: (r.similar?.length ? r.similar : engine.similar ?? []).slice(0, 6).map((x) => ({ ...x, year: x.year || undefined, match: clamp(x.match) })),
    }
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.warn(`[ia] Claude respondió ${err.status}: ${err.message}; uso el motor propio.`)
    else console.warn("[ia] análisis con Claude no disponible, uso el motor propio:", (err as Error).message)
    return engine
  }
}

/* --------------------------------------------- sugerencias para el admin */

const SUGGEST_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "brand", "gender", "concentration", "family", "notes", "description", "tags"],
  properties: {
    name: { type: "string" },
    brand: { type: "string" },
    gender: { type: "string", enum: ["masculino", "femenino", "unisex"] },
    concentration: { type: "string" },
    family: { type: "string" },
    notes: {
      type: "object",
      additionalProperties: false,
      required: ["top", "heart", "base"],
      properties: {
        top: { type: "array", items: { type: "string" } },
        heart: { type: "array", items: { type: "string" } },
        base: { type: "array", items: { type: "string" } },
      },
    },
    description: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
  },
} as const

/** Completa la ficha de un perfume a partir de su foto, nombre o descripción. */
export async function suggest(input: AnalyzeInput): Promise<Suggestion> {
  const fromEngine = (): Suggestion => {
    const a = engineAnalyze(input)
    return {
      gender: a.gender,
      family: a.family,
      notes: {
        top: a.pyramid.top.map((n) => n.name),
        heart: a.pyramid.heart.map((n) => n.name),
        base: a.pyramid.base.map((n) => n.name),
      },
      description: `${a.headline}. ${a.evolution}`,
      tags: [a.family, ...a.subfamilies].slice(0, 4),
    }
  }
  if (!hasKey()) return fromEngine()
  try {
    const content: Anthropic.ContentBlockParam[] = []
    const img = imageBlock(input.image)
    if (img) content.push(img)
    content.push({
      type: "text",
      text:
        `Completá la ficha de producto de este perfume para nuestra tienda. Si se ve la etiqueta en la foto, leé nombre y marca. ` +
        `La descripción: 2 o 3 frases vendedoras y elegantes. Notas: nombres en español. Etiquetas: 3 a 5 palabras cortas.\n\n${describeInput(input) || "(sólo la foto)"}`,
    })
    return (await askClaude(content, SUGGEST_SCHEMA, "low", !!(input.name || input.text))).data as Suggestion
  } catch (err) {
    console.warn("[ia] sugerencia con Claude no disponible:", (err as Error).message)
    return fromEngine()
  }
}

