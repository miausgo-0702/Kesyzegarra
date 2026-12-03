// Motor olfativo propio: funciona sin conexión, en el servidor y en el navegador.
import type { Accord, Analysis, AnalyzeInput, Gender, PyramidNote, Season } from "./types.js"
import { FAMILY_COLORS, NOTES, detectNotes, findNote, type Note } from "./notes.js"
import { ARAB_HOUSES, WORLD_PERFUMES, findArabHouse, findWorldPerfume, similarWorldPerfumes, type WorldPerfume } from "./perfumes-world.js"

export const SEASONS: Season[] = ["primavera", "verano", "otono", "invierno"]
export const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v))

function toPyramidNote(n: Note | string): PyramidNote {
  const note = typeof n === "string" ? findNote(n) : n
  if (!note) return { name: String(n), family: "Otros", description: "Matiz particular de la composición." }
  return { name: typeof n === "string" ? cap(n) : note.name, family: note.family, description: note.description }
}
const cap = (s: string) => s.trim().charAt(0).toUpperCase() + s.trim().slice(1)

/* ------------------------------------------------------------ motor propio */

export function engineAnalyze(input: AnalyzeInput): Analysis {
  const a = engineCore(input)
  return withWorld(a, input)
}

/** Agrega el perfume reconocido y los parecidos del mundo. */
/** Si el texto nombra una casa árabe pero no un perfume de la base, lo decimos con honestidad. */
const STOP = new Set(["de", "del", "el", "la", "los", "las", "un", "una", "por", "para", "con", "que", "quiero", "algo", "como", "perfume", "fragancia", "parfum", "eau", "edp", "edt", "the", "for", "him", "her", "men", "women", "pour", "homme", "femme", "intense"])
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()

function houseRef(input: AnalyzeInput): Analysis["reference"] {
  const text = [input.name, input.text].filter(Boolean).join(" ")
  const house = findArabHouse(text)
  if (!house) return undefined
  const name = (input.name || input.text || "").replace(new RegExp(house.name, "i"), "").replace(/\b(de|by|perfume)\b/gi, "").trim() || `Perfume de ${house.name}`
  return {
    name: name.length > 48 ? `Perfume de ${house.name}` : name,
    brand: house.name,
    country: house.country,
    confidence: "baja",
    note: "Reconocemos la casa, pero este perfume no está en nuestra base sin conexión: la lectura se basa en las notas que mencionaste. Con la IA de Claude activada se identifica con búsqueda en la web.",
  }
}

function withWorld(a: Analysis, input: AnalyzeInput, ref?: WorldPerfume): Analysis {
  const world = ref ?? (input.notes && [...(input.notes.top ?? []), ...(input.notes.heart ?? []), ...(input.notes.base ?? [])].length ? undefined : findWorldPerfume([input.name, input.text].filter(Boolean).join(" ")))
  const all = [...a.pyramid.top, ...a.pyramid.heart, ...a.pyramid.base].map((n) => n.name)
  const yr = (p: WorldPerfume) => (p.year > 1950 ? p.year : undefined)
  const same = (x: string, y: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "") === y.toLowerCase().replace(/[^a-z0-9]/g, "")
  // Primero: el original que inspira esta versión, o las alternativas árabes de un clásico.
  const linked: NonNullable<Analysis["similar"]> = world
    ? [
        ...WORLD_PERFUMES.filter((p) => world.inspiredBy && same(p.name, world.inspiredBy)).map((p) => ({ name: p.name, brand: p.brand, year: yr(p), match: 95, why: "Es el perfume que inspira esta versión" })),
        ...WORLD_PERFUMES.filter((p) => p.inspiredBy && same(p.inspiredBy, world.name)).map((p) => ({ name: p.name, brand: p.brand, year: yr(p), match: 92, why: "Alternativa árabe inspirada en este perfume" })),
      ]
    : []
  const similar = [
    ...linked,
    ...similarWorldPerfumes(all, { exclude: world?.name, limit: 8 })
      .filter(({ p }) => !linked.some((l) => l.name === p.name))
      .map(({ p, match, shared }) => ({ name: p.name, brand: p.brand, year: yr(p), match, why: `Comparte ${shared.slice(0, 4).join(", ").toLowerCase()}` })),
  ].slice(0, world || a.notesDetected.length ? 6 : 0)
  // ¿El nombre pedido tiene palabras de más? Puede ser un flanker distinto al de la base.
  const asked = norm(input.name || input.text || "").split(" ").filter((w) => w.length > 2 && !STOP.has(w))
  const known = world ? new Set(norm(`${world.name} ${world.brand} ${world.aliases.join(" ")} ${world.year}`).split(" ")) : new Set<string>()
  const extra = world && asked.length <= 7 ? asked.filter((w) => !known.has(w) && !findNote(w)) : []
  return {
    ...a,
    reference: world
      ? {
          name: world.name,
          brand: world.brand,
          year: world.year > 1950 ? world.year : undefined,
          perfumer: world.perfumer,
          family: world.family,
          confidence: "alta",
          inspiredBy: world.inspiredBy,
          country: ARAB_HOUSES.find((h) => h.name === world.brand)?.country,
          ...(extra.length
            ? { confidence: "media" as const, note: `Lo más cercano en nuestra base es ${world.name}. Si buscás otra edición o variante («${extra.join(" ")}»), la pirámide puede cambiar.` }
            : {}),
        }
      : houseRef(input) ?? a.reference,
    similar,
  }
}

function engineCore(input: AnalyzeInput): Analysis {
  // Si piden un perfume célebre por su nombre, usamos su pirámide de referencia.
  if (!input.notes || ![...(input.notes.top ?? []), ...(input.notes.heart ?? []), ...(input.notes.base ?? [])].length) {
    const w = findWorldPerfume([input.name, input.text].filter(Boolean).join(" "))
    if (w) {
      const extra = `${w.family}. ${w.gender === "masculino" ? "for men" : w.gender === "femenino" ? "for women" : ""}`
      const r = engineCore({ ...input, name: w.name, text: `${input.text ?? ""} ${extra}`, notes: w.notes })
      const summary = `${w.name} de ${w.brand}${w.year > 1950 ? ` (${w.year})` : ""}${w.perfumer ? `, firmado por ${w.perfumer}` : ""}, es un ${w.family.toLowerCase()}. ` + r.summary.replace(/^«[^»]+» es una fragancia/, "Es una fragancia")
      return { ...r, summary, gender: w.gender }
    }
  }
  const given = input.notes ?? {}
  const listed = [...(given.top ?? []), ...(given.heart ?? []), ...(given.base ?? [])].filter(Boolean)
  // La marca no se usa para detectar notas (el nombre de la casa contiene «Oudh»).
  const text = [input.name, input.description, input.text, listed.join(", ")].filter(Boolean).join(". ").replace(/dr\.?\s*oudh(\s+aroma)?/gi, "")

  // Notas: las cargadas por nivel mandan; si no hay, se detectan del texto.
  let top: Note[] = []
  let heart: Note[] = []
  let base: Note[] = []
  const known = (arr?: string[]) => (arr ?? []).map((s) => findNote(s)).filter((x): x is Note => !!x)
  if (listed.length) {
    top = known(given.top)
    heart = known(given.heart)
    base = known(given.base)
  }
  const detected = detectNotes(text)
  for (const n of detected) {
    if ([...top, ...heart, ...base].includes(n)) continue
    // lo que no estaba en la pirámide cargada se ubica en su nivel natural
    ;(n.level === "top" ? top : n.level === "heart" ? heart : base).push(n)
  }
  const all = [...top, ...heart, ...base]

  if (!all.length) {
    // Sin pistas: una lectura honesta y genérica de la casa (ámbar + oud).
    const fallback = ["Azafrán", "Rosa de Taif", "Oud", "Ámbar"].map((n) => findNote(n)!)
    return engineFromNotes(input, [fallback[0]], [fallback[1]], [fallback[2], fallback[3]], [], true)
  }
  return engineFromNotes(input, top, heart, base, detected.map((n) => n.name), false)
}

function engineFromNotes(input: AnalyzeInput, top: Note[], heart: Note[], base: Note[], detected: string[], guessed: boolean): Analysis {
  const weighted: { note: Note; w: number }[] = [
    ...top.map((note) => ({ note, w: 0.7 })),
    ...heart.map((note) => ({ note, w: 1 })),
    ...base.map((note) => ({ note, w: 1.35 })),
  ]
  const totalW = weighted.reduce((s, x) => s + x.w, 0) || 1

  // Acordes por familia
  const fam = new Map<string, number>()
  for (const { note, w } of weighted) fam.set(note.family, (fam.get(note.family) ?? 0) + w * (0.6 + note.intensity / 5))
  const famSorted = [...fam.entries()].sort((a, b) => b[1] - a[1])
  const maxF = famSorted[0]?.[1] || 1
  const accords: Accord[] = famSorted.slice(0, 7).map(([name, v]) => ({
    name: accordName(name),
    value: Math.round(clamp((v / maxF) * 100, 18)),
    color: FAMILY_COLORS[name] ?? "#c9a45c",
  }))

  // Estaciones
  const seasonRaw = SEASONS.map((_, i) => weighted.reduce((s, { note, w }) => s + note.seasons[i] * w, 0) / totalW)
  const maxS = Math.max(...seasonRaw, 0.01)
  const seasons = Object.fromEntries(SEASONS.map((s, i) => [s, Math.round(clamp((seasonRaw[i] / maxS) * 100, 8))])) as Record<Season, number>

  // Día / noche
  const nightAvg = weighted.reduce((s, { note, w }) => s + note.night * w, 0) / totalW // -2..2
  const noche = Math.round(clamp(50 + nightAvg * 24, 8, 100))
  const dia = Math.round(clamp(50 - nightAvg * 24, 8, 100))

  // Intensidad, duración, estela
  const intAvg = weighted.reduce((s, { note, w }) => s + note.intensity * w, 0) / totalW
  const baseShare = base.length / Math.max(1, top.length + heart.length + base.length)
  const conc = `${input.text ?? ""} ${input.description ?? ""} ${input.name ?? ""}`.toLowerCase()
  const concBoost = /extrait|parfum|attar|aceite|oil/.test(conc) ? 0.6 : /toilette|cologne/.test(conc) ? -0.6 : 0
  const longevity = Math.round(clamp(1.4 + intAvg * 0.55 + baseShare * 1.6 + concBoost, 1, 5))
  const sillage = Math.round(clamp(0.8 + intAvg * 0.7 + concBoost * 0.5, 1, 5))
  const intensity = intAvg >= 4 ? "Muy intensa" : intAvg >= 3.2 ? "Intensa" : intAvg >= 2.4 ? "Moderada" : "Suave"

  const mainFamily = famSorted[0]?.[0] ?? "Oriental"
  const subfamilies = famSorted.slice(1, 4).map(([n]) => n)

  const gender = guessGender(fam, input)
  const bestSeasons = SEASONS.filter((s) => seasons[s] >= 75).map(seasonLabel)
  const occasions = buildOccasions(fam, noche, intAvg)

  const familyText = describeFamily(mainFamily, subfamilies)
  const n = (arr: Note[]) => arr.map((x) => x.name.toLowerCase())
  const opener = input.name ? `«${input.name}» es una fragancia` : "Es una fragancia"

  const evolution = [
    top.length ? `La salida abre con ${list(n(top))}, ${top.length > 1 ? "que dan" : "que da"} el primer impacto durante 15–30 minutos.` : "",
    heart.length ? `Enseguida aparece el corazón de ${list(n(heart))}, que define su carácter durante las primeras horas.` : "",
    base.length ? `Al final queda un fondo de ${list(n(base))}, la estela que permanece en piel y ropa.` : "",
  ]
    .filter(Boolean)
    .join(" ")

  const summary =
    `${opener} de perfil ${familyText}, de intensidad ${intensity.toLowerCase()}. ` +
    `${bestSeasons.length ? `Brilla en ${list(bestSeasons)}` : "Es versátil durante todo el año"}` +
    `${noche >= 62 ? " y se luce sobre todo de noche" : dia >= 62 ? " y rinde mejor de día" : ", tanto de día como de noche"}. ` +
    `Duración estimada: ${["muy corta", "corta", "moderada", "larga", "muy larga"][longevity - 1]}; estela ${["íntima", "suave", "moderada", "notable", "enorme"][sillage - 1]}.` +
    (guessed ? " (No reconocimos notas concretas: cargá su pirámide para un análisis exacto.)" : "")

  const tips = buildTips(longevity, sillage, noche, mainFamily, fam)

  return {
    source: "motor",
    headline: headlineFor(mainFamily, noche, intAvg),
    summary,
    family: accordName(mainFamily),
    subfamilies: subfamilies.map(accordName),
    accords,
    seasons,
    daytime: { dia, noche },
    occasions,
    longevity,
    sillage,
    intensity,
    gender,
    pyramid: { top: top.map(toPyramidNote), heart: heart.map(toPyramidNote), base: base.map(toPyramidNote) },
    evolution,
    tips,
    notesDetected: detected,
  }
}

const list = (arr: string[]) => (arr.length <= 1 ? arr.join("") : `${arr.slice(0, -1).join(", ")} y ${arr[arr.length - 1]}`)
const seasonLabel = (s: Season) => ({ primavera: "primavera", verano: "verano", otono: "otoño", invierno: "invierno" })[s]

export function accordName(f: string) {
  const m: Record<string, string> = {
    Oud: "Oud", Amaderado: "Amaderado", Oriental: "Ambarado", Resinoso: "Balsámico", Floral: "Floral",
    Atalcado: "Atalcado", Especiado: "Especiado", Cítrico: "Cítrico", Frutal: "Frutal", Gourmand: "Gourmand",
    Aromático: "Aromático", Verde: "Verde", Acuático: "Acuático", Almizclado: "Almizclado", Cuero: "Cuero",
    Ahumado: "Ahumado", Chypre: "Chipre",
  }
  return m[f] ?? f
}

function describeFamily(main: string, subs: string[]) {
  const a = accordName(main).toLowerCase()
  const b = subs.slice(0, 2).map((s) => accordName(s).toLowerCase())
  return b.length ? `${a} con matices ${list(b)}` : a
}

function headlineFor(main: string, noche: number, int: number) {
  const night = noche >= 62
  const H: Record<string, string> = {
    Oud: night ? "Un oud nocturno, profundo y magnético" : "Oud luminoso con alma de Oriente",
    Amaderado: "Maderas nobles con elegancia serena",
    Oriental: night ? "Ámbar dorado para noches largas" : "Calidez ambarada que abraza",
    Resinoso: "Resinas sagradas y humo balsámico",
    Floral: int > 3.2 ? "Un bouquet opulento y seductor" : "Flores frescas, románticas y luminosas",
    Atalcado: "Suavidad empolvada y aristocrática",
    Especiado: "Especias del zoco, cálidas y vibrantes",
    Cítrico: "Frescura cítrica y radiante",
    Frutal: "Fruta jugosa con espíritu alegre",
    Gourmand: "Dulzura golosa e irresistible",
    Aromático: "Hierbas aromáticas, limpias y modernas",
    Verde: "Verde vivo, natural y fresco",
    Acuático: "Brisa marina y aire limpio",
    Almizclado: "Piel limpia y almizcle envolvente",
    Cuero: "Cuero noble con carácter",
    Ahumado: "Humo de bakhoor y madera quemada",
    Chypre: "Un chipre clásico de musgo y elegancia",
  }
  return H[main] ?? "Una firma olfativa única"
}

function guessGender(fam: Map<string, number>, input: AnalyzeInput): Gender {
  const t = `${input.name ?? ""} ${input.description ?? ""} ${input.text ?? ""}`.toLowerCase()
  if (/\b(pour homme|for men|hombre|masculin)/.test(t)) return "masculino"
  if (/\b(pour femme|for women|mujer|femenin)/.test(t)) return "femenino"
  const g = (k: string) => fam.get(k) ?? 0
  const fem = g("Floral") + g("Atalcado") + g("Frutal") * 0.7 + g("Gourmand") * 0.5
  const masc = g("Amaderado") + g("Cuero") + g("Aromático") + g("Ahumado") + g("Especiado") * 0.6
  if (fem > masc * 1.6) return "femenino"
  if (masc > fem * 1.6) return "masculino"
  return "unisex"
}

function buildOccasions(fam: Map<string, number>, noche: number, int: number) {
  const o: string[] = []
  const g = (k: string) => fam.get(k) ?? 0
  if (noche >= 62) o.push("Cenas y salidas nocturnas")
  if (g("Oud") + g("Ahumado") + g("Resinoso") > 1.5) o.push("Eventos especiales y celebraciones")
  if (g("Floral") + g("Gourmand") > 1.6) o.push("Citas románticas")
  if (g("Cítrico") + g("Acuático") + g("Verde") + g("Aromático") > 1.4) o.push("Oficina y uso diario")
  if (g("Acuático") + g("Cítrico") > 1) o.push("Días de calor y vacaciones")
  if (g("Almizclado") + g("Atalcado") > 1) o.push("Momentos íntimos, efecto piel")
  if (int >= 3.6) o.push("Ceremonias y bodas")
  if (!o.length) o.push("Uso diario versátil", "Encuentros casuales")
  return [...new Set(o)].slice(0, 5)
}

function buildTips(longevity: number, sillage: number, noche: number, main: string, fam: Map<string, number>) {
  const t: string[] = []
  if (sillage >= 4) t.push("Con 2 o 3 aplicaciones alcanza: cuello y muñecas. En espacios cerrados, menos es más.")
  else t.push("Aplicá en puntos de pulso y también sobre la ropa para prolongar la estela.")
  if (longevity <= 2) t.push("Para que dure más, hidratá la piel antes con una crema neutra o un aceite.")
  if (main === "Oud" || (fam.get("Oud") ?? 0) > 0) t.push("Combinalo con un attar de rosa o almizcle blanco para suavizar el oud (layering árabe).")
  if (noche >= 62) t.push("Ideal para vestir de noche; en verano usalo después del atardecer.")
  if ((fam.get("Cítrico") ?? 0) > 0) t.push("Las notas cítricas se evaporan rápido: llevá un decant para retocar.")
  t.push("Guardalo lejos de la luz y el calor para conservar sus notas intactas.")
  return t.slice(0, 4)
}


export const NOTE_NAMES = NOTES.map((n) => ({ name: n.name, family: n.family, level: n.level, group: n.group }))
export { findWorldPerfume }
