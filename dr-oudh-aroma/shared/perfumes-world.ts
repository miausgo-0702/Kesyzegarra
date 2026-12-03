// Base de referencia de perfumes célebres del mundo (diseñador, nicho y casas árabes).
// Pirámides según fuentes públicas de las marcas; pueden variar entre ediciones y lotes.
// Formato: [nombre, marca, año, género m/f/u, familia, salida, corazón, fondo, perfumista, alias]
import type { Gender } from "./types.js"
import { ARAB_HOUSES, ARAB_ROWS } from "./perfumes-arab.js"

export interface WorldPerfume {
  name: string
  brand: string
  year: number
  gender: Gender
  family: string
  notes: { top: string[]; heart: string[]; base: string[] }
  perfumer?: string
  aliases: string[]
  /** Perfume de referencia que inspira esta versión (habitual en las casas árabes). */
  inspiredBy?: string
  arab: boolean
}

type R = [string, string, number, "m" | "f" | "u", string, string, string, string, string?, string?, string?]

const ROWS: R[] = [
  // ---------------------------------------------------------------- nicho
  ["Baccarat Rouge 540", "Maison Francis Kurkdjian", 2015, "u", "Ambarado floral", "Azafrán|Jazmín", "Ámbar gris|Cedro", "Resina de pino|Musgo de roble", "Francis Kurkdjian", "br540|baccarat rouge|rouge 540"],
  ["Grand Soir", "Maison Francis Kurkdjian", 2016, "u", "Ambarado", "Benjuí", "Ámbar|Labdanum", "Vainilla|Haba tonka", "Francis Kurkdjian"],
  ["Aventus", "Creed", 2010, "m", "Chipre afrutado", "Piña|Bergamota|Grosella negra|Manzana", "Abedul|Pachulí|Jazmín|Rosa", "Almizcle blanco|Musgo de roble|Ámbar gris|Vainilla", "Jean-Christophe Hérault, Olivier Creed", "creed aventus"],
  ["Green Irish Tweed", "Creed", 1985, "m", "Aromático verde", "Limón verbena|Iris", "Violeta|Hoja de violeta", "Sándalo|Ámbar gris", "Pierre Bourdon, Olivier Creed", "git"],
  ["Silver Mountain Water", "Creed", 1995, "u", "Cítrico aromático", "Bergamota|Mandarina", "Té verde|Grosella negra", "Almizcle blanco|Sándalo|Petitgrain", "Olivier Creed"],
  ["Oud Wood", "Tom Ford", 2007, "u", "Amaderado", "Oud|Palo de rosa|Cardamomo", "Sándalo|Vetiver|Pimienta de Sichuan", "Haba tonka|Vainilla|Ámbar", "Richard Herpin", "tom ford oud wood"],
  ["Tobacco Vanille", "Tom Ford", 2007, "u", "Ambarado especiado", "Tabaco|Especias árabes", "Vainilla|Cacao|Haba tonka|Tabaco", "Frutos secos|Madera seca", "Olivier Gillotin", "tobacco vanilla"],
  ["Black Orchid", "Tom Ford", 2006, "f", "Ambarado floral", "Trufa|Grosella negra|Ylang-ylang|Bergamota|Mandarina", "Orquídea negra|Frutas|Especias árabes|Loto", "Pachulí|Incienso|Vainilla|Sándalo|Chocolate", "David Apel, Pierre Négrin"],
  ["Lost Cherry", "Tom Ford", 2018, "u", "Ambarado gourmand", "Cereza|Almendra amarga|Licor", "Cereza|Ciruela|Rosa turca|Jazmín sambac", "Bálsamo del Perú|Haba tonka|Vainilla|Sándalo|Cedro|Vetiver", "Louise Turner"],
  ["Tuscan Leather", "Tom Ford", 2007, "u", "Cuero", "Frambuesa|Azafrán|Tomillo", "Incienso|Jazmín", "Cuero|Gamuza|Ámbar|Maderas", "Harry Frémont"],
  ["Ombré Leather", "Tom Ford", 2018, "u", "Cuero", "Cardamomo", "Cuero|Jazmín sambac", "Ámbar|Musgo|Pachulí", "Sonia Constant"],
  ["Neroli Portofino", "Tom Ford", 2011, "u", "Cítrico aromático", "Bergamota|Mandarina|Limón|Lavanda|Romero|Mirto", "Néroli|Azahar|Pittosporum|Jazmín", "Ámbar|Ámbar gris|Angélica", "Rodrigo Flores-Roux"],
  ["Bitter Peach", "Tom Ford", 2020, "u", "Ambarado afrutado", "Durazno|Naranja sanguina|Cardamomo|Heliotropo", "Ron|Coñac|Davana|Jazmín", "Pachulí|Vainilla|Haba tonka|Sándalo|Labdanum", "Daniela Andrier"],
  ["Santal 33", "Le Labo", 2011, "u", "Amaderado", "Violeta|Cardamomo", "Iris|Ambroxan", "Sándalo australiano|Cuero|Cedro|Papiro", "Frank Voelkl"],
  ["Another 13", "Le Labo", 2010, "u", "Almizclado", "Pera|Manzana verde", "Ambroxan|Jazmín", "Almizcle blanco|Musgo", "Nathalie Lorson"],
  ["Molecule 01", "Escentric Molecules", 2006, "u", "Amaderado", "", "Iso E Super", "", "Geza Schoen"],
  ["Erba Pura", "Xerjoff", 2019, "u", "Ambarado afrutado", "Naranja|Limón|Bergamota", "Frutas|Frutos rojos", "Almizcle blanco|Ámbar|Vainilla de Madagascar", "Christian Carbonnel"],
  ["Naxos", "Xerjoff", 2015, "u", "Ambarado especiado", "Lavanda|Bergamota|Limón", "Miel|Canela|Cachemira|Jazmín sambac", "Hoja de tabaco|Vainilla|Haba tonka", "Chris Maurice"],
  ["Layton", "Parfums de Marly", 2016, "u", "Ambarado floral", "Manzana|Lavanda|Bergamota|Mandarina", "Geranio|Violeta|Jazmín", "Vainilla|Cardamomo|Sándalo|Pimienta negra|Pachulí|Guayaco", "Hamid Merati-Kashani"],
  ["Pegasus", "Parfums de Marly", 2011, "m", "Ambarado", "Heliotropo|Comino|Bergamota", "Almendra|Lavanda|Jazmín", "Vainilla|Sándalo|Ámbar", "Hamid Merati-Kashani"],
  ["Delina", "Parfums de Marly", 2017, "f", "Floral afrutado", "Lichi|Ruibarbo|Bergamota|Nuez moscada", "Rosa turca|Peonía|Vainilla", "Almizcle blanco|Cashmeran|Incienso|Vetiver", "Quentin Bisch"],
  ["Herod", "Parfums de Marly", 2012, "m", "Ambarado especiado", "Canela|Pimienta negra", "Hoja de tabaco|Incienso|Osmanto", "Vainilla|Pachulí|Cedro|Almizcle blanco", "Olivier Pescheux"],
  ["Oud Satin Mood", "Maison Francis Kurkdjian", 2015, "u", "Ambarado floral", "Violeta", "Rosa búlgara|Rosa turca", "Oud|Benjuí|Vainilla", "Francis Kurkdjian"],
  ["Gentle Fluidity Gold", "Maison Francis Kurkdjian", 2019, "u", "Ambarado", "Enebro|Nuez moscada|Coriandro", "Almizcle blanco", "Vainilla|Ámbar|Maderas", "Francis Kurkdjian"],
  ["Angels' Share", "By Kilian", 2020, "u", "Ambarado gourmand", "Coñac", "Canela|Haba tonka|Roble", "Praliné|Vainilla|Sándalo", "Benoist Lapouza", "angels share"],
  ["Love, Don't Be Shy", "By Kilian", 2007, "f", "Ambarado gourmand", "Néroli|Bergamota|Pimienta rosa|Coriandro", "Azahar|Iris|Jazmín|Madreselva|Rosa", "Malvavisco|Vainilla|Caramelo|Almizcle blanco|Labdanum", "Calice Becker", "love dont be shy"],
  ["Ani", "Nishane", 2019, "u", "Ambarado especiado", "Jengibre|Bergamota|Cardamomo|Pimienta rosa", "Grosella negra|Rosa turca|Cardamomo", "Vainilla|Benjuí|Sándalo|Haba tonka|Almizcle blanco", "Cécile Zarokian"],
  ["Hacivat", "Nishane", 2017, "u", "Chipre afrutado", "Piña|Pomelo|Bergamota", "Cedro|Pachulí|Jazmín", "Musgo de roble|Maderas", "Jorge Lee"],
  ["Interlude Man", "Amouage", 2012, "m", "Ambarado especiado", "Orégano|Pimienta|Bergamota", "Incienso|Ámbar|Opoponax|Cistus", "Cuero|Oud|Sándalo|Pachulí", "Pierre Négrin"],
  ["Reflection Man", "Amouage", 2007, "m", "Floral amaderado", "Romero|Pimienta rosa|Petitgrain", "Néroli|Jazmín|Iris|Ylang-ylang", "Sándalo|Cedro|Vetiver|Pachulí", "Lucas Sieuzac"],
  ["Jubilation XXV", "Amouage", 2007, "m", "Chipre ambarado", "Naranja|Coriandro|Davana|Frutas", "Incienso|Mirra|Rosa|Orquídea|Miel|Laurel", "Ámbar|Oud|Musgo de roble|Almizcle blanco|Labdanum", "Bertrand Duchaufour"],
  ["Portrait of a Lady", "Frédéric Malle", 2010, "f", "Ambarado floral", "Rosa turca|Grosella negra|Frambuesa", "Pachulí|Clavo|Canela", "Incienso|Sándalo|Almizcle blanco|Benjuí|Ámbar", "Dominique Ropion"],
  ["Carnal Flower", "Frédéric Malle", 2005, "f", "Floral blanco", "Bergamota|Eucalipto|Melón", "Nardo|Jazmín|Ylang-ylang", "Coco|Almizcle blanco", "Dominique Ropion"],
  ["Musc Ravageur", "Frédéric Malle", 2000, "u", "Ambarado", "Lavanda|Bergamota|Mandarina", "Canela|Clavo", "Vainilla|Almizcle blanco|Ámbar|Sándalo|Haba tonka", "Maurice Roucel"],
  ["Ambre Nuit", "Christian Dior", 2009, "u", "Ambarado", "Bergamota|Pimienta rosa", "Rosa|Ámbar", "Pachulí|Guayaco|Ámbar gris", "François Demachy"],
  ["Oud Ispahan", "Christian Dior", 2012, "u", "Amaderado", "Labdanum", "Rosa|Pachulí", "Oud|Sándalo", "François Demachy"],
  ["Ombre Nomade", "Louis Vuitton", 2018, "u", "Amaderado", "Frambuesa|Rosa", "Oud|Incienso|Geranio", "Benjuí|Abedul|Ámbar gris", "Jacques Cavallier Belletrud"],
  ["Imagination", "Louis Vuitton", 2021, "m", "Cítrico aromático", "Cidra|Bergamota de Calabria|Naranja", "Té negro|Jengibre|Canela|Néroli", "Ámbar gris|Guayaco|Incienso", "Jacques Cavallier Belletrud"],
  ["Megamare", "Orto Parisi", 2019, "u", "Acuático", "Notas marinas|Algas", "Calone|Ámbar gris", "Almizcle blanco|Maderas", "Alessandro Gualtieri"],
  ["Lira", "Xerjoff", 2015, "f", "Ambarado gourmand", "Naranja sanguina|Bergamota|Lavanda", "Caramelo|Regaliz|Canela|Jazmín", "Vainilla|Almizcle blanco", "Christian Carbonnel"],
  ["Philosykos", "Diptyque", 1996, "u", "Verde", "Hoja de higuera", "Higo|Coco", "Cedro|Maderas", "Olivia Giacobetti"],
  ["Tam Dao", "Diptyque", 2003, "u", "Amaderado", "Palo de rosa|Ciprés|Mirto", "Sándalo|Ámbar|Especias árabes", "Cedro|Almizcle blanco", "Daniel Moliere"],
  ["Mojave Ghost", "Byredo", 2014, "u", "Amaderado floral", "Ambreta|Sapodilla", "Violeta|Magnolia|Sándalo", "Ámbar|Cedro|Almizcle blanco", "Jérôme Epinette"],
  ["Gypsy Water", "Byredo", 2008, "u", "Amaderado aromático", "Bergamota|Limón|Pimienta|Enebro", "Incienso|Pino|Lirio", "Ámbar|Vainilla|Sándalo", "Jérôme Epinette"],
  ["Bal d'Afrique", "Byredo", 2009, "u", "Amaderado floral", "Bergamota|Limón|Néroli|Caléndula|Hoja de grosella", "Violeta|Jazmín|Ciclamen", "Vetiver|Ámbar|Cedro|Almizcle blanco", "Jérôme Epinette"],
  ["Kirké", "Tiziana Terenzi", 2015, "u", "Chipre afrutado", "Maracuyá|Durazno|Frambuesa|Grosella negra|Pera|Arena", "Lirio de los valles|Heliotropo", "Almizcle blanco|Vainilla|Sándalo|Pachulí", "Paolo Terenzi"],
  ["Ganymede", "Marc-Antoine Barrois", 2019, "u", "Amaderado mineral", "Mandarina|Violeta|Azafrán", "Inmortal|Piedra mojada", "Gamuza|Akigalawood", "Quentin Bisch"],
  ["Side Effect", "Initio", 2016, "u", "Ambarado especiado", "Ron|Tabaco", "Canela", "Vainilla", "Initio", "initio side effect"],
  ["Oud for Greatness", "Initio", 2018, "u", "Amaderado", "Azafrán|Nuez moscada|Lavanda", "Oud", "Almizcle blanco|Pachulí", "Initio"],
  ["Althaïr", "Parfums de Marly", 2023, "m", "Ambarado gourmand", "Bergamota|Cardamomo|Azahar|Canela", "Vainilla|Praliné", "Almizcle blanco|Ámbar|Guayaco", "Nisrine Grillié", "althair"],
  ["Sauvage Elixir", "Christian Dior", 2021, "m", "Ambarado especiado", "Nuez moscada|Canela|Cardamomo|Pomelo", "Lavanda", "Regaliz|Sándalo|Ámbar|Pachulí|Vetiver", "François Demachy"],
  // ------------------------------------------------------------- diseñador
  ["Sauvage", "Christian Dior", 2015, "m", "Aromático fougère", "Bergamota|Pimienta", "Pimienta de Sichuan|Lavanda|Pimienta rosa|Vetiver|Pachulí|Geranio|Elemí", "Ambroxan|Cedro|Labdanum", "François Demachy", "dior sauvage"],
  ["Fahrenheit", "Christian Dior", 1988, "m", "Amaderado especiado", "Nuez moscada|Lavanda|Mandarina|Cedro|Limón|Bergamota", "Hoja de violeta|Madreselva|Clavel|Jazmín|Lirio de los valles", "Cuero|Vetiver|Almizcle blanco|Ámbar|Pachulí|Haba tonka", "Jean-Louis Sieuzac, Michel Almairac"],
  ["J'adore", "Christian Dior", 1999, "f", "Floral afrutado", "Pera|Melón|Magnolia|Durazno|Mandarina|Bergamota", "Jazmín|Lirio de los valles|Nardo|Fresia|Rosa|Orquídea|Ciruela|Violeta", "Almizcle blanco|Vainilla|Cedro|Mora", "Calice Becker", "jadore"],
  ["Miss Dior", "Christian Dior", 2021, "f", "Floral", "Iris|Peonía|Lirio de los valles", "Rosa centifolia|Rosa de Damasco", "Almizcle blanco|Vainilla|Haba tonka", "François Demachy"],
  ["Hypnotic Poison", "Christian Dior", 1998, "f", "Ambarado gourmand", "Coco|Ciruela|Damasco", "Jazmín|Nardo|Rosa|Lirio de los valles|Almendra|Comino", "Vainilla|Almizcle blanco|Sándalo", "Annick Menardo"],
  ["Homme Intense", "Christian Dior", 2011, "m", "Atalcado amaderado", "Lavanda", "Iris|Ambreta|Pera", "Vetiver|Cedro", "François Demachy", "dior homme intense"],
  ["Bleu de Chanel", "Chanel", 2010, "m", "Amaderado aromático", "Pomelo|Limón|Menta|Pimienta rosa|Bergamota|Aldehídos|Coriandro", "Jengibre|Nuez moscada|Jazmín|Melón", "Incienso|Ámbar|Cedro|Sándalo|Pachulí|Labdanum|Almizcle blanco", "Jacques Polge", "bleu chanel"],
  ["Chanel N°5", "Chanel", 1921, "f", "Floral aldehídico", "Aldehídos|Ylang-ylang|Néroli|Bergamota|Durazno|Limón", "Iris|Jazmín|Rosa|Lirio de los valles", "Sándalo|Vetiver|Ámbar|Almizcle blanco|Vainilla|Musgo de roble|Pachulí", "Ernest Beaux", "chanel no 5|n5|numero 5"],
  ["Coco Mademoiselle", "Chanel", 2001, "f", "Ambarado floral", "Naranja|Mandarina|Bergamota|Azahar", "Rosa turca|Jazmín|Mimosa|Ylang-ylang", "Pachulí|Almizcle blanco|Vainilla|Vetiver|Haba tonka", "Jacques Polge"],
  ["Allure Homme Sport", "Chanel", 2004, "m", "Ambarado amaderado", "Naranja|Notas marinas|Aldehídos", "Pimienta|Néroli|Cedro", "Haba tonka|Vainilla|Almizcle blanco|Ámbar|Vetiver", "Jacques Polge"],
  ["Égoïste Platinum", "Chanel", 1993, "m", "Aromático fougère", "Lavanda|Romero|Néroli|Petitgrain", "Geranio|Salvia|Jazmín", "Vetiver|Musgo de roble|Cedro|Ámbar", "Jacques Polge", "egoiste platinum"],
  ["Chance Eau Tendre", "Chanel", 2010, "f", "Floral afrutado", "Membrillo|Pomelo", "Jazmín|Jacinto", "Almizcle blanco|Iris|Ámbar|Cedro", "Jacques Polge"],
  ["Acqua di Giò", "Giorgio Armani", 1996, "m", "Acuático aromático", "Lima|Limón|Bergamota|Jazmín|Naranja|Mandarina|Néroli", "Notas marinas|Jazmín|Calone|Durazno|Fresia|Hibisco|Romero|Violeta|Coriandro|Nuez moscada|Rosa|Reseda", "Almizcle blanco|Cedro|Musgo de roble|Pachulí|Ámbar", "Alberto Morillas", "acqua di gio|adg"],
  ["Acqua di Giò Profondo", "Giorgio Armani", 2020, "m", "Acuático aromático", "Notas marinas|Mandarina verde|Bergamota", "Romero|Lavanda|Ciprés|Ámbar gris", "Almizcle blanco|Pachulí|Ámbar", "Alberto Morillas"],
  ["Sì", "Giorgio Armani", 2013, "f", "Chipre afrutado", "Grosella negra", "Rosa|Fresia", "Vainilla|Pachulí|Maderas|Ambroxan", "Christine Nagel", "si armani"],
  ["Code", "Giorgio Armani", 2004, "m", "Ambarado especiado", "Limón|Bergamota", "Anís estrellado|Olivo|Azahar|Guayaco", "Cuero|Haba tonka|Tabaco", "Antoine Lie, Antoine Maisondieu", "armani code"],
  ["Stronger With You", "Emporio Armani", 2017, "m", "Ambarado gourmand", "Cardamomo|Pimienta rosa|Violeta|Menta", "Melón|Salvia|Lavanda|Piña", "Castaña|Vainilla|Cedro|Haba tonka", "Cécile Matton, Sonia Constant"],
  ["Light Blue", "Dolce & Gabbana", 2001, "f", "Floral afrutado", "Limón|Manzana|Cedro|Campanilla", "Bambú|Jazmín|Rosa", "Cedro|Almizcle blanco|Ámbar", "Olivier Cresp"],
  ["The One", "Dolce & Gabbana", 2008, "m", "Ambarado especiado", "Pomelo|Coriandro|Albahaca", "Jengibre|Cardamomo|Azahar", "Tabaco|Ámbar|Cedro", "Olivier Polge", "the one for men"],
  ["Le Male", "Jean Paul Gaultier", 1995, "m", "Ambarado fougère", "Lavanda|Menta|Cardamomo|Bergamota|Artemisa", "Canela|Azahar|Comino", "Vainilla|Haba tonka|Ámbar|Sándalo|Cedro", "Francis Kurkdjian", "le male gaultier"],
  ["Le Male Elixir", "Jean Paul Gaultier", 2023, "m", "Ambarado gourmand", "Lavanda|Menta", "Vainilla|Benjuí", "Miel|Haba tonka|Tabaco", "Quentin Bisch, Natalie Gracia-Cetto"],
  ["Ultra Male", "Jean Paul Gaultier", 2015, "m", "Ambarado gourmand", "Pera|Lavanda|Menta|Bergamota|Limón", "Canela|Salvia|Comino", "Vainilla|Haba tonka|Ámbar|Pachulí", "Francis Kurkdjian"],
  ["Scandal", "Jean Paul Gaultier", 2017, "f", "Chipre gourmand", "Naranja sanguina|Mandarina", "Miel|Gardenia|Azahar|Jazmín|Durazno", "Cera de abejas|Caramelo|Pachulí|Regaliz", "Daphné Bugey, Christophe Raynaud"],
  ["La Belle", "Jean Paul Gaultier", 2019, "f", "Ambarado gourmand", "Pera|Bergamota", "Vainilla", "Haba tonka|Vetiver", "Quentin Bisch"],
  ["La Vie Est Belle", "Lancôme", 2012, "f", "Ambarado gourmand", "Grosella negra|Pera", "Iris|Jazmín|Azahar", "Praliné|Vainilla|Pachulí|Haba tonka", "Olivier Polge, Dominique Ropion, Anne Flipo"],
  ["Idôle", "Lancôme", 2019, "f", "Chipre floral", "Pera|Bergamota|Pimienta rosa", "Rosa|Jazmín", "Almizcle blanco|Pachulí|Vainilla|Cedro", "Shyamala Maisondieu, Nadège Le Garlantezec, Adriana Medina-Baez", "idole"],
  ["Black Opium", "Yves Saint Laurent", 2014, "f", "Ambarado gourmand", "Pera|Pimienta rosa|Azahar", "Café|Jazmín|Almendra amarga|Regaliz", "Vainilla|Pachulí|Cedro|Cachemira", "Nathalie Lorson, Marie Salamagne, Olivier Cresp, Honorine Blanc"],
  ["Libre", "Yves Saint Laurent", 2019, "f", "Ambarado fougère", "Lavanda|Mandarina|Grosella negra|Petitgrain", "Lavanda|Azahar|Jazmín", "Vainilla de Madagascar|Almizcle blanco|Cedro|Ámbar gris", "Anne Flipo, Carlos Benaïm"],
  ["Y Eau de Parfum", "Yves Saint Laurent", 2018, "m", "Aromático fougère", "Manzana|Jengibre|Bergamota", "Salvia|Enebro|Geranio", "Ámbar|Haba tonka|Cedro|Vetiver|Incienso", "Dominique Ropion", "ysl y edp|y edp"],
  ["La Nuit de L'Homme", "Yves Saint Laurent", 2009, "m", "Ambarado especiado", "Cardamomo", "Lavanda|Cedro|Bergamota", "Vetiver|Comino|Alcaravea", "Anne Flipo, Pierre Wargnye, Dominique Ropion", "la nuit de l homme"],
  ["Kouros", "Yves Saint Laurent", 1981, "m", "Aromático fougère", "Aldehídos|Artemisa|Coriandro|Lavanda|Bergamota", "Canela|Clavel|Pachulí|Jazmín|Geranio", "Cuero|Almizcle blanco|Ámbar|Incienso|Musgo de roble|Vainilla|Haba tonka|Algalia", "Pierre Bourdon"],
  ["Opium", "Yves Saint Laurent", 1977, "f", "Ambarado especiado", "Ciruela|Mandarina|Pimienta|Clavo|Coriandro|Bergamota", "Clavel|Jazmín|Rosa|Canela|Durazno|Lirio de los valles", "Incienso|Mirra|Labdanum|Opoponax|Benjuí|Vainilla|Pachulí|Sándalo|Ámbar", "Jean Amic, Jean-Louis Sieuzac"],
  ["Good Girl", "Carolina Herrera", 2016, "f", "Ambarado floral", "Almendra|Café|Bergamota|Limón", "Nardo|Jazmín sambac|Azahar|Rosa búlgara|Iris", "Haba tonka|Cacao|Vainilla|Praliné|Sándalo|Almizcle blanco|Ámbar|Cedro|Pachulí|Canela", "Louise Turner"],
  ["212 VIP Men", "Carolina Herrera", 2011, "m", "Ambarado especiado", "Ginebra|Menta|Lima|Pimienta", "Jengibre|Especias árabes", "Cuero|Haba tonka|Ámbar", "Rosendo Mateu", "212 vip"],
  ["Bad Boy", "Carolina Herrera", 2019, "m", "Ambarado especiado", "Pimienta blanca|Pimienta negra|Bergamota", "Salvia|Cedro", "Haba tonka|Cacao|Ámbar", "Quentin Bisch"],
  ["1 Million", "Paco Rabanne", 2008, "m", "Ambarado especiado", "Pomelo|Menta|Mandarina", "Canela|Especias árabes|Rosa", "Cuero|Ámbar|Madera seca|Pachulí", "Christophe Raynaud, Olivier Pescheux, Michel Girard", "one million|1 million"],
  ["Invictus", "Paco Rabanne", 2013, "m", "Acuático amaderado", "Pomelo|Notas marinas|Mandarina", "Laurel|Jazmín", "Guayaco|Musgo de roble|Pachulí|Ámbar gris", "Véronique Nyberg, Anne Flipo, Dominique Ropion, Olivier Polge"],
  ["Phantom", "Paco Rabanne", 2021, "m", "Aromático", "Limón|Lavanda", "Manzana|Pachulí", "Vainilla|Vetiver", "Juliette Karagueuzoglou, Loc Dong, Anne Flipo, Dominique Ropion"],
  ["Lady Million", "Paco Rabanne", 2010, "f", "Floral afrutado", "Frambuesa|Néroli|Limón", "Azahar|Jazmín|Gardenia", "Miel|Pachulí|Ámbar", "Anne Flipo, Béatrice Piquet, Dominique Ropion"],
  ["Eros", "Versace", 2012, "m", "Aromático fougère", "Menta|Manzana verde|Limón", "Haba tonka|Ambroxan|Geranio", "Vainilla de Madagascar|Vetiver|Musgo de roble|Cedro|Cedro del Atlas", "Aurélien Guichard", "versace eros"],
  ["Dylan Blue", "Versace", 2016, "m", "Aromático fougère", "Pomelo|Bergamota|Hoja de higuera|Notas marinas", "Pimienta negra|Ambroxan|Violeta|Pachulí|Papiro", "Almizcle blanco|Haba tonka|Azafrán|Incienso", "Alberto Morillas"],
  ["Bright Crystal", "Versace", 2006, "f", "Floral afrutado", "Granada|Yuzu|Hielo", "Peonía|Magnolia|Flor de loto", "Almizcle blanco|Caoba|Ámbar", "Alberto Morillas"],
  ["Terre d'Hermès", "Hermès", 2006, "m", "Amaderado especiado", "Naranja|Pomelo", "Pimienta|Geranio|Piedra mojada", "Vetiver|Cedro|Pachulí|Benjuí", "Jean-Claude Ellena", "terre d hermes"],
  ["Un Jardin sur le Nil", "Hermès", 2005, "u", "Verde", "Pomelo|Tomate|Zanahoria|Naranja", "Flor de loto|Jacinto|Junco", "Incienso|Iris|Almizcle blanco|Sicómoro", "Jean-Claude Ellena"],
  ["Light Blue Pour Homme", "Dolce & Gabbana", 2007, "m", "Cítrico aromático", "Pomelo|Bergamota|Enebro|Mandarina", "Pimienta de Sichuan|Romero|Palo de rosa", "Almizcle blanco|Incienso|Musgo de roble", "Alberto Morillas"],
  ["Boss Bottled", "Hugo Boss", 1998, "m", "Amaderado especiado", "Manzana|Ciruela|Limón|Bergamota|Musgo de roble|Geranio", "Canela|Caoba|Clavel|Clavo", "Vainilla|Sándalo|Cedro|Vetiver|Olivo", "Annick Menardo", "boss bottled"],
  ["Gucci Guilty Pour Homme", "Gucci", 2011, "m", "Aromático fougère", "Lavanda|Limón", "Azahar", "Pachulí|Cedro", "Aurélien Guichard"],
  ["Bloom", "Gucci", 2017, "f", "Floral blanco", "Jazmín", "Nardo", "Jazmín de Madagascar", "Alberto Morillas", "gucci bloom"],
  ["Flora Gorgeous Gardenia", "Gucci", 2021, "f", "Floral blanco", "Pera|Pimienta rosa", "Gardenia|Jazmín", "Azúcar|Pachulí", "Alberto Morillas"],
  ["Spicebomb", "Viktor & Rolf", 2012, "m", "Ambarado especiado", "Pimienta rosa|Elemí|Bergamota|Pomelo", "Canela|Azafrán|Chile|Pimienta", "Tabaco|Cuero|Vetiver", "Olivier Polge"],
  ["Flowerbomb", "Viktor & Rolf", 2005, "f", "Ambarado floral", "Té verde|Bergamota|Osmanto", "Jazmín sambac|Fresia|Orquídea|Rosa", "Pachulí|Almizcle blanco|Ámbar", "Olivier Polge, Carlos Benaïm, Domitille Michalon-Bertier, Dominique Ropion"],
  ["Angel", "Mugler", 1992, "f", "Ambarado gourmand", "Algodón de azúcar|Coco|Melón|Jazmín|Bergamota|Mandarina|Cassis", "Miel|Damasco|Frutos rojos|Ciruela|Durazno|Orquídea|Jazmín|Lirio de los valles|Rosa", "Pachulí|Caramelo|Vainilla|Haba tonka|Chocolate|Ámbar|Almizcle blanco", "Olivier Cresp", "mugler angel"],
  ["A*Men", "Mugler", 1996, "m", "Ambarado gourmand", "Lavanda|Menta|Coriandro|Bergamota", "Pachulí|Miel|Leche|Jazmín|Lirio de los valles", "Café|Haba tonka|Caramelo|Vainilla|Alquitrán|Almizcle blanco", "Jacques Huclier", "a men|angel men"],
  ["Alien", "Mugler", 2005, "f", "Ambarado floral", "Jazmín sambac", "Cachemira", "Ámbar", "Dominique Ropion, Laurent Bruyère"],
  ["Daisy", "Marc Jacobs", 2007, "f", "Floral", "Frutilla|Hoja de violeta|Pomelo", "Gardenia|Violeta|Jazmín", "Almizcle blanco|Vainilla|Maderas", "Alberto Morillas"],
  ["CK One", "Calvin Klein", 1994, "u", "Cítrico aromático", "Limón|Bergamota|Piña|Mandarina|Cardamomo|Papaya", "Jazmín|Violeta|Lirio de los valles|Rosa|Nuez moscada", "Almizcle blanco|Cedro|Sándalo|Ámbar|Té verde|Musgo de roble", "Alberto Morillas, Harry Frémont"],
  ["Eternity for Men", "Calvin Klein", 1989, "m", "Aromático fougère", "Lavanda|Limón|Mandarina|Bergamota", "Salvia|Albahaca|Jazmín|Geranio", "Sándalo|Vetiver|Ámbar|Palo de rosa", "Carlos Benaïm"],
  ["Polo Red", "Ralph Lauren", 2013, "m", "Amaderado especiado", "Pomelo|Arándano|Limón", "Azafrán|Salvia", "Café|Ámbar|Madera roja", "Olivier Gillotin"],
  ["Valentino Uomo Born in Roma", "Valentino", 2019, "m", "Aromático amaderado", "Sal|Jengibre|Violeta", "Salvia", "Vetiver|Maderas", "Guillaume Flavigny", "born in roma uomo"],
  ["Born in Roma Donna", "Valentino", 2019, "f", "Floral ambarado", "Grosella negra|Pimienta rosa|Bergamota", "Jazmín", "Vainilla|Cashmeran|Guayaco", "Amandine Clerc-Marie, Honorine Blanc"],
  ["My Way", "Giorgio Armani", 2020, "f", "Floral", "Bergamota|Azahar", "Nardo|Jazmín", "Vainilla de Madagascar|Almizcle blanco|Cedro", "Carlos Benaïm, Bruno Jovanovic"],
  ["Prada L'Homme", "Prada", 2016, "m", "Atalcado", "Néroli|Pimienta negra|Cardamomo", "Iris|Violeta|Geranio|Ámbar", "Pachulí|Cedro|Sándalo", "Daniela Andrier", "prada lhomme"],
  ["Luna Rossa Carbon", "Prada", 2017, "m", "Aromático fougère", "Bergamota|Pimienta", "Lavanda|Agua|Metal", "Ambroxan|Pachulí", "Daniela Andrier"],
  ["Paradoxe", "Prada", 2022, "f", "Ambarado floral", "Pera|Bergamota|Mandarina", "Azahar|Jazmín", "Ámbar|Almizcle blanco|Vainilla|Benjuí", "Nadège Le Garlantezec, Shyamala Maisondieu, Antoine Maisondieu"],
  ["Burberry Her", "Burberry", 2018, "f", "Floral afrutado", "Frutilla|Frambuesa|Mora|Arándano|Grosella negra|Cereza|Mandarina|Limón", "Violeta|Jazmín", "Almizcle blanco|Vainilla|Ámbar|Pachulí|Cachemira", "Francis Kurkdjian"],
  ["Explorer", "Montblanc", 2019, "m", "Amaderado aromático", "Bergamota|Pimienta rosa|Salvia", "Vetiver|Cuero", "Akigalawood|Ambroxan|Pachulí", "Jordi Fernández, Antoine Maisondieu, Olivier Pescheux", "montblanc explorer"],
  ["Legend", "Montblanc", 2011, "m", "Aromático fougère", "Lavanda|Piña|Bergamota|Verbena|Limón", "Manzana|Rosa|Geranio|Salvia|Hedione", "Haba tonka|Musgo de roble|Sándalo|Almizcle blanco", "Olivier Pescheux"],
  ["Wanted by Night", "Azzaro", 2018, "m", "Ambarado especiado", "Canela|Mandarina", "Cedro|Tabaco", "Haba tonka|Vainilla|Pachulí|Ámbar", "Fabrice Pellegrin"],
  ["Chrome", "Azzaro", 1996, "m", "Cítrico aromático", "Limón|Bergamota|Romero|Piña|Néroli", "Ciclamen|Coriandro|Jazmín|Musgo de roble", "Almizcle blanco|Sándalo|Cedro|Haba tonka|Musgo de roble", "Gérard Haury, Jean-Pierre Bethouart"],
  // ------------------------------------------------------- casas árabes
  ["Khamrah", "Lattafa", 2022, "u", "Ambarado gourmand", "Canela|Nuez moscada|Bergamota", "Dátil|Praliné|Nardo|Mirra", "Vainilla|Haba tonka|Benjuí|Ámbar|Akigalawood", "", "lattafa khamrah"],
  ["Khamrah Qahwa", "Lattafa", 2023, "u", "Ambarado gourmand", "Cardamomo|Jengibre|Canela", "Café|Praliné|Frutas confitadas|Flores blancas", "Vainilla|Haba tonka|Benjuí|Almizcle blanco", "", "qahwa lattafa"],
  ["Asad", "Lattafa", 2021, "m", "Ambarado especiado", "Pimienta negra|Tabaco|Piña", "Pachulí|Café|Iris", "Vainilla|Ámbar|Benjuí|Labdanum", "", "lattafa asad"],
  ["Badee Al Oud Oud for Glory", "Lattafa", 2020, "u", "Amaderado", "Azafrán|Nuez moscada|Lavanda", "Oud|Pachulí", "Pachulí|Oud|Almizcle blanco", "", "oud for glory|badee al oud"],
  ["Yara", "Lattafa", 2020, "f", "Ambarado gourmand", "Orquídea|Heliotropo|Mandarina", "Caramelo|Frutas tropicales", "Vainilla|Almizcle blanco|Sándalo", "", "lattafa yara"],
  ["Ana Abiyedh", "Lattafa", 2019, "u", "Almizclado", "Bergamota|Pimienta rosa|Peonía", "Almizcle blanco|Lirio de los valles|Jazmín", "Vainilla|Ámbar|Sándalo", "", "ana abiyedh"],
  ["Fakhar Black", "Lattafa", 2022, "m", "Aromático fougère", "Manzana|Jengibre|Bergamota", "Salvia|Enebro|Geranio", "Haba tonka|Ámbar|Cedro|Vetiver", "", "fakhar"],
  ["Club de Nuit Intense Man", "Armaf", 2015, "m", "Chipre afrutado", "Limón|Piña|Bergamota|Grosella negra|Manzana", "Abedul|Jazmín|Rosa", "Almizcle blanco|Ámbar gris|Pachulí|Vainilla", "", "cdnim|club de nuit", "Aventus"],
  ["Club de Nuit Untold", "Armaf", 2022, "u", "Ambarado floral", "Azafrán|Jazmín", "Ámbar gris|Cedro", "Resina de pino|Musgo de roble", "", "untold", "Baccarat Rouge 540"],
  ["Hawas for Him", "Rasasi", 2015, "m", "Acuático aromático", "Manzana|Bergamota|Limón|Canela", "Ciruela|Azahar|Cardamomo", "Ámbar gris|Almizcle blanco|Pachulí|Madera seca", "", "hawas"],
  ["Shaghaf Oud", "Swiss Arabian", 2016, "u", "Ambarado amaderado", "Azafrán", "Rosa|Praliné", "Oud|Vainilla|Sándalo", "", "shaghaf"],
  ["Amber Oud Gold Edition", "Al Haramain", 2017, "u", "Ambarado afrutado", "Bergamota|Notas verdes", "Melón|Piña|Ámbar", "Almizcle blanco|Vainilla|Madera seca", "", "amber oud gold"],
  ["L'Aventure", "Al Haramain", 2013, "m", "Chipre afrutado", "Limón|Bergamota|Elemí", "Pachulí|Jazmín|Rosa", "Almizcle blanco|Ámbar|Vetiver|Pimienta", "", "laventure"],
  ["Musk Tahara", "Tradicional árabe", 1900, "u", "Almizclado", "", "Almizcle de Tahara|Rosa", "Almizcle blanco|Sándalo|Vainilla", "", "misk tahara|white musk tahara"],
  ["Dehn Al Oud", "Tradicional árabe", 1800, "u", "Oud", "", "Oud indio", "Oud|Cuero|Humo", "", "dehn el oudh|dehn oud|oud oil"],
  ["Bade'e Al Oud Honor & Glory", "Lattafa", 2022, "u", "Ambarado gourmand", "Piña|Caramelo", "Canela|Cúrcuma|Pimienta negra", "Vainilla|Sándalo|Haba tonka|Almizcle blanco", "", "honor and glory|honor & glory"],
  ["Rasasi La Yuqawam", "Rasasi", 2013, "m", "Cuero", "Azafrán|Tomillo|Frambuesa", "Jazmín|Incienso", "Cuero|Gamuza|Ámbar|Madera seca", "", "la yuqawam"],
  ["Amouage Guidance", "Amouage", 2023, "f", "Ambarado floral", "Pera|Avellana|Incienso", "Rosa|Osmanto|Jazmín sambac", "Sándalo|Vainilla|Ámbar|Haba tonka", "Quentin Bisch", "guidance"],
  ["Cedrat Boisé", "Mancera", 2011, "u", "Chipre afrutado", "Cidra|Limón|Bergamota|Grosella negra|Pimienta", "Jazmín|Pachulí|Hojas de grosella", "Cuero|Vainilla|Sándalo|Musgo de roble|Almizcle blanco", "", "cedrat boise"],
  ["Red Tobacco", "Mancera", 2017, "u", "Ambarado especiado", "Canela|Incienso|Azafrán|Nuez moscada|Manzana verde", "Jazmín|Pachulí|Oud", "Tabaco|Vainilla|Ámbar|Sándalo|Almizcle blanco|Guayaco", ""],
  ["Instant Crush", "Mancera", 2017, "u", "Ambarado", "Azafrán|Mandarina|Bergamota|Jengibre", "Rosa|Ámbar|Sándalo", "Vainilla|Almizcle blanco|Musgo de roble", ""],
  ["Kilian Black Phantom", "By Kilian", 2017, "u", "Ambarado gourmand", "Ron|Azúcar|Caramelo", "Café|Almendra|Heliotropo", "Sándalo|Vetiver|Cacao", "Sidonie Lancesseur", "black phantom"],
  ["Oud Bouquet", "Lancôme", 2017, "u", "Oud", "Azafrán", "Rosa|Oud", "Ámbar|Cuero|Vainilla", "", "maison lancome oud bouquet"],
  ["Mukhallat", "Tradicional árabe", 1800, "u", "Oud", "Azafrán", "Rosa de Taif|Oud", "Ámbar|Almizcle blanco|Sándalo", "", "mukhallat|mukhalat"],
]

const g = { m: "masculino", f: "femenino", u: "unisex" } as const
const split = (s: string) => s.split("|").map((x) => x.trim()).filter(Boolean)

const HOUSE_NAMES = new Set(ARAB_HOUSES.map((h) => h.name))

export const WORLD_PERFUMES: WorldPerfume[] = [...ROWS, ...ARAB_ROWS].map(([name, brand, year, gender, family, top, heart, base, perfumer, aliases, inspiredBy]) => ({
  name,
  brand,
  year,
  gender: g[gender],
  family,
  notes: { top: split(top), heart: split(heart), base: split(base) },
  perfumer: perfumer || undefined,
  aliases: split((aliases ?? "").toLowerCase()),
  inspiredBy: inspiredBy || undefined,
  arab: HOUSE_NAMES.has(brand),
}))

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

const KEYS = WORLD_PERFUMES.flatMap((p) => [norm(p.name), norm(`${p.brand} ${p.name}`), ...p.aliases.map(norm)].map((k) => ({ k, p })))
  .filter((x) => x.k.length >= 3)
  .sort((a, b) => b.k.length - a.k.length)

/** Distancia de edición acotada, para tolerar errores de tipeo ("bacarat", "khamra"). */
function close(a: string, b: string): boolean {
  if (a === b) return true
  if (/\d/.test(a) || /\d/.test(b)) return false
  const max = Math.min(a.length, b.length) >= 8 ? 2 : Math.min(a.length, b.length) >= 5 ? 1 : 0
  if (!max || Math.abs(a.length - b.length) > max) return false
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length] <= max
}

/** Reconoce un perfume célebre dentro de un texto libre ("quiero algo como el Sauvage de Dior"), con tolerancia a errores. */
export function findWorldPerfume(text?: string): WorldPerfume | undefined {
  if (!text) return undefined
  const q = ` ${norm(text)} `
  const exact = KEYS.find(({ k }) => q.includes(` ${k} `))?.p
  if (exact) return exact
  const words = q.trim().split(" ")
  return KEYS.find(({ k }) => k.length >= 6 && k.split(" ").every((kw) => words.some((w) => close(w, kw))))?.p
}

/** Casa árabe mencionada en el texto, aunque el perfume concreto no esté en la base. */
export function findArabHouse(text?: string): { name: string; country: string } | undefined {
  if (!text) return undefined
  const q = ` ${norm(text)} `
  return ARAB_HOUSES.find((h) => [h.name, ...(h.aliases ?? [])].some((k) => q.includes(` ${norm(k)} `)))
}

export { ARAB_HOUSES }

/** Búsqueda para autocompletar por nombre, marca o alias. */
export function searchWorldPerfumes(q: string, limit = 8): WorldPerfume[] {
  const n = norm(q)
  if (n.length < 2) return []
  const words = n.split(" ")
  return WORLD_PERFUMES.map((p) => {
    const hay = norm(`${p.name} ${p.brand} ${p.aliases.join(" ")}`)
    const tokens = hay.split(" ")
    if (!words.every((w) => hay.includes(w) || tokens.some((t) => close(t, w)))) return null
    const score = (norm(p.name).startsWith(n) ? 4 : 0) + (` ${hay}`.includes(` ${n}`) ? 2 : 0) + (hay.includes(n) ? 1 : 0)
    return { p, score }
  })
    .filter((x): x is { p: WorldPerfume; score: number } => !!x)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p)
}

/** Perfumes del mundo que comparten notas con una pirámide dada (similitud de Jaccard ponderada). */
export function similarWorldPerfumes(notes: string[], opts: { exclude?: string; limit?: number } = {}): { p: WorldPerfume; match: number; shared: string[] }[] {
  const want = new Set(notes.map(norm))
  if (!want.size) return []
  return WORLD_PERFUMES.filter((p) => p.name !== opts.exclude)
    .map((p) => {
      const all = [...p.notes.top, ...p.notes.heart, ...p.notes.base]
      const shared = [...new Set(all.filter((n) => want.has(norm(n))))]
      const union = new Set([...want, ...all.map(norm)]).size
      return { p, match: Math.round((shared.length / Math.max(1, union)) * 100 * 1.8), shared }
    })
    .filter((x) => x.shared.length >= 2)
    .sort((a, b) => b.match - a.match || b.shared.length - a.shared.length)
    .slice(0, opts.limit ?? 6)
    .map((x) => ({ ...x, match: Math.min(98, x.match) }))
}
