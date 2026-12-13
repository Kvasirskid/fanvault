// SAMPLE CONTENT — clearly labelled demo data used until the database is wired.
// Fictional artists. No real artist has agreed to participate.

export const IMG = {
  hero: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1400&q=80",
  crowd: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=1200&q=80",
  lights: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80",
  stage: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=1200&q=80",
  dj: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80",
  night: "https://images.unsplash.com/photo-1524368535928-5b5e00ddc76b?auto=format&fit=crop&w=1200&q=80",
};

export const CATEGORIES = [
  "Drawing",
  "Illustration",
  "Poster",
  "Letter",
  "Photograph",
  "Handmade card",
  "Paper artwork",
];

export const SAMPLE_ARTISTS = [
  {
    id: "ar_kairo",
    name: "KAIRO",
    genre: "Trap / Hip-Hop",
    country: "RO",
    image: IMG.dj,
    description: "Constanța-born rapper building nocturnal, bass-heavy records about the coast after midnight.",
    participation_enabled: true,
  },
  {
    id: "ar_selene",
    name: "SELENE NØIR",
    genre: "Dark Pop",
    country: "INTL",
    image: IMG.lights,
    description: "Berlin-based vocalist and producer working in cold, cinematic pop with industrial edges.",
    participation_enabled: true,
  },
  {
    id: "ar_aztec",
    name: "AZTEC BOY",
    genre: "Drill",
    country: "RO",
    image: IMG.stage,
    description:
      "Bucharest drill collective known for raw, low-slung instrumentals and a distinct visual language.",
    participation_enabled: true,
  },
  {
    id: "ar_mira",
    name: "MIRA VEX",
    genre: "Hyperpop",
    country: "INTL",
    image: IMG.crowd,
    description: "Hyperpop maximalist whose live sets turn into full-scale visual installations.",
    participation_enabled: true,
  },
  {
    id: "ar_solvent",
    name: "DJ SOLVENT",
    genre: "Techno",
    country: "RO",
    image: IMG.night,
    description: "Rominimal selector with a residency built on long, hypnotic closing sets.",
    participation_enabled: true,
  },
];
