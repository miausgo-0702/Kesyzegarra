// Catálogo y ajustes iniciales (los usa el servidor al arrancar vacío y la demo sin servidor).
import type { Perfume, Settings } from "./types.js"

export type SeedPerfume = Omit<Perfume, "id" | "slug" | "createdAt" | "updatedAt" | "analysis">

export function seedPerfumes(): SeedPerfume[] {
  const P = (
    name: string,
    gender: Perfume["gender"],
    concentration: string,
    size: number,
    price: number,
    stock: number,
    family: string,
    top: string[],
    heart: string[],
    base: string[],
    description: string,
    tags: string[],
    featured = false,
    images: string[] = [],
  ) => ({ name, brand: "Dr Oudh Aroma", gender, concentration, size, price, stock, family, notes: { top, heart, base }, description, tags, featured, images })

  const list = [
    P("Oud Al Layl", "unisex", "Extrait de Parfum", 100, 189000, 12, "Oud", ["Azafrán", "Cardamomo"], ["Rosa de Taif", "Incienso"], ["Oud camboyano", "Ámbar", "Cuero"],
      "La noche del desierto embotellada: azafrán que brilla como brasas, rosa de Taif y un oud camboyano meloso que no se olvida.", ["oud", "noche", "firma de la casa"], true, ["frasco-ambar.jpg"]),
    P("Sultán de Ámbar", "masculino", "Eau de Parfum", 100, 142000, 18, "Ambarado", ["Bergamota", "Pimienta negra"], ["Canela", "Labdanum"], ["Ámbar", "Vainilla", "Haba tonka"],
      "Un ámbar dorado y especiado, cálido como un zoco al atardecer. Elegancia generosa para los meses fríos.", ["ámbar", "invierno"], true),
    P("Rosa de Taif Royale", "femenino", "Eau de Parfum", 80, 156000, 9, "Floral", ["Lichi", "Pimienta rosa"], ["Rosa de Taif", "Jazmín"], ["Almizcle de Tahara", "Sándalo"],
      "La rosa sagrada de Arabia, jugosa y especiada, sobre un almizcle de pureza que deja la piel como seda.", ["rosa", "romántico"], true),
    P("Misk Al Tahara Blanc", "unisex", "Attar (aceite)", 12, 38000, 40, "Almizclado", ["Bergamota"], ["Rosa", "Azahar"], ["Almizcle de Tahara", "Almizcle blanco"],
      "El clásico almizcle de pureza en aceite: limpio, empolvado y cercano. Para usar solo o en layering.", ["almizcle", "attar", "diario"]),
    P("Bakhoor Nights", "masculino", "Extrait de Parfum", 100, 175000, 6, "Ahumado", ["Elemí", "Cardamomo"], ["Incienso", "Mirra"], ["Bakhoor", "Oud indio", "Abedul"],
      "Humo de bakhoor, resinas de templo y un oud indio salvaje. Para quienes dejan huella al entrar a un salón.", ["humo", "intenso"], true),
    P("Dátil & Café", "unisex", "Eau de Parfum", 100, 128000, 15, "Gourmand", ["Cardamomo", "Café"], ["Dátil", "Miel"], ["Haba tonka", "Vainilla", "Guayaco"],
      "La hospitalidad árabe en una fragancia: café con cardamomo, dátiles melosos y una vainilla tostada.", ["gourmand", "dulce"]),
    P("Brisa de Medina", "unisex", "Eau de Parfum", 100, 118000, 22, "Cítrico", ["Bergamota", "Limón", "Menta"], ["Azahar", "Té verde"], ["Almizcle blanco", "Cedro", "Ámbar gris"],
      "Frescura luminosa para el verano: cítricos, azahar y té verde sobre un fondo salino de ámbar gris.", ["fresco", "verano", "diario"]),
    P("Iris Ma'ali", "femenino", "Eau de Parfum", 90, 162000, 4, "Atalcado", ["Aldehídos", "Pera"], ["Iris", "Violeta", "Heliotropo"], ["Madera de cachemira", "Almizcle blanco", "Vainilla"],
      "Un iris empolvado y aristocrático, suave como gamuza, con la dulzura discreta del heliotropo.", ["iris", "elegante"]),
  ]

  return list
}

export const DEFAULT_SETTINGS: Settings = {
      whatsapp: "",
      instagram: "",
      email: "",
      address: "Buenos Aires, Argentina",
      hours: "Lunes a sábado de 10 a 20 h",
      announcement: "Envíos a todo el país · Asesoramiento olfativo personalizado",
    }
