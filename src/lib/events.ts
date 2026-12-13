import { IMG, CATEGORIES, SAMPLE_ARTISTS } from "./sample.js";

export type EventId = "beach-please" | "nibiru";
type Station = {
  id: string;
  name: string;
  description: string;
  x: number;
  y: number;
  capacity: number;
  initial: "available";
};
type Festival = {
  id: EventId;
  name: string;
  short_name: string;
  description: Record<"en" | "ro", string>;
  primary: string;
  background: string;
  accent: string;
  action: string;
  hero: string;
  logo: string;
  location_label: string;
  start_date: string;
  end_date: string;
  categories: string[];
  entrance: [number, number];
  stations: Station[];
};
function station(id: string, area: string, capacity: number, x: number, y: number): Station {
  return {
    id,
    name: "FANVAULT " + area,
    capacity,
    x,
    y,
    initial: "available",
    description: "Concept station " + id + " near " + area + ". Demo layout only.",
  };
}
export const EVENTS: Festival[] = [
  {
    id: "beach-please",
    name: "BEACH, PLEASE!",
    short_name: "BEACH, PLEASE!",
    description: {
      en: "Experience the energy of urban music and festival culture. FANVAULT gives fans a meaningful way to connect with the artists who inspire them through handmade creations.",
      ro: "Descoperă energia muzicii urbane și a culturii de festival. FANVAULT le oferă fanilor posibilitatea de a se conecta cu artiștii preferați prin creații handmade.",
    },
    primary: "#C4FF00",
    background: "#08090C",
    accent: "#713CFF",
    action: "#C4FF00",
    hero: IMG.hero,
    logo: "/icon.svg",
    location_label: "Concept festival · Demo",
    start_date: "2027-07-09",
    end_date: "2027-07-12",
    categories: CATEGORIES,
    entrance: [50, 91],
    stations: [
      station("BP-A", "Main Stage", 16, 50, 16),
      station("BP-B", "Creative Hub", 12, 22, 44),
      station("BP-C", "Merch District", 12, 78, 44),
      station("BP-D", "Entrance", 8, 50, 69),
    ],
  },
  {
    id: "nibiru",
    name: "NIBIRU",
    short_name: "NIBIRU",
    description: {
      en: "Discover a new world of entertainment, creativity and shared experiences. FANVAULT connects visitors and artists through meaningful creative expression.",
      ro: "Descoperă o nouă lume a divertismentului, creativității și experiențelor comune. FANVAULT conectează vizitatorii și artiștii prin expresie creativă.",
    },
    primary: "#A78BFA",
    background: "#0B0815",
    accent: "#365CFF",
    action: "#C4FF00",
    hero: IMG.night,
    logo: "/icon.svg",
    location_label: "Concept festival · Demo",
    start_date: "2027-09-18",
    end_date: "2027-09-19",
    categories: CATEGORIES,
    entrance: [18, 83],
    stations: [
      station("NB-A", "Central Plaza", 16, 50, 49),
      station("NB-B", "Creative District", 12, 22, 21),
      station("NB-C", "Arena", 12, 77, 19),
      station("NB-D", "Lifestyle", 8, 76, 73),
    ],
  },
];

type EventRow = { id: string; name?: string; short_name?: string; slug?: string; stable_id?: string };
export function eventKey(row?: EventRow) {
  if (!row) return undefined;
  const label = (row.short_name || row.name || "").toLowerCase().replace(/[^a-z]/g, "");
  return (
    EVENTS.find(
      (e) =>
        [row.id, row.slug, row.stable_id].includes(e.id) ||
        label === e.short_name.toLowerCase().replace(/[^a-z]/g, "") ||
        (e.id === "nibiru" && label === "nibirunights"),
    )?.id ?? row.id
  );
}
export function eventRows(rows: EventRow[] = []) {
  return [
    ...EVENTS.map((e) => {
      const match = rows.find((row) => row.id === e.id) ?? rows.find((row) => eventKey(row) === e.id);
      return { ...e, ...match, id: match?.id ?? e.id, stable_id: e.id, name: e.name, short_name: e.short_name };
    }),
    ...rows.filter((row) => !EVENTS.some((e) => eventKey(row) === e.id)),
  ];
}
export function demoMap(event: Festival) {
  const entrance = {
    id: event.id + "-entrance",
    name: "Entrance",
    category: "entrance",
    event_id: event.id,
    x_coordinate: event.entrance[0],
    y_coordinate: event.entrance[1],
  };
  const locations = event.stations.map((s) => ({
    id: s.id + "-pin",
    name: s.name,
    description: s.description,
    x_coordinate: s.x,
    y_coordinate: s.y,
    category: "station",
    locker_station_id: s.id,
    event_id: event.id,
  }));
  const lockers = event.stations.map((s) => ({
    id: s.id,
    name: s.name,
    location_label: s.name,
    event_id: event.id,
    mode: "demo",
    connection_status: "online",
    compartments_count: s.capacity,
    device_id: s.id,
  }));
  const cells = event.stations.flatMap((s) =>
    Array.from({ length: s.capacity }, (_, i) => ({
      id: s.id + "-" + (i + 1),
      locker_id: s.id,
      compartment_number: i + 1,
      status: s.initial,
      door_status: "closed",
    })),
  );
  const paths = locations.map((l, i) => ({
    id: l.id + "-path",
    event_id: event.id,
    start_location_id: i === 0 ? entrance.id : locations[0].id,
    end_location_id: l.id,
    distance: 100 + i * 30,
  }));
  return { locations: [entrance, ...locations], lockers, cells, paths };
}
export function demoCampaigns(event: Festival, artists = SAMPLE_ARTISTS, eventId: string = event.id) {
  return artists.map((a, i) => {
    const date = new Date(event.start_date + "T18:00:00Z");
    const at = (days: number) => new Date(date.getTime() + days * 86400000).toISOString();
    return {
      id: "demo-" + event.id + "-" + a.id,
      artist_id: a.id,
      artist_name: a.name,
      event_id: eventId,
      event_name: event.name,
      demo: true,
      capacity: [50, 5, 40, 30, 25][i % 5],
      approved_count: [24, 12, 40, 0, 25][i % 5],
      submission_deadline: at(i % 5 === 4 ? -400 : -14),
      deposit_deadline: at(1),
      selection_date: at(-10),
      allowed_categories: event.categories,
      campaign_status: ["open", "open", "open", "upcoming", "closed"][i % 5],
    };
  });
}
