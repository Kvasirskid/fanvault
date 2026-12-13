import { createContext, useContext, useState, useEffect } from "react";
import { EVENTS, eventKey } from "./events.ts";
const CurrentEvent = createContext(null);
export function EventProvider({ children }) {
  const [eventId, select] = useState(EVENTS[0].id);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("fv_event");
      if (saved) select(saved);
    } catch {
      /* session only */
    }
  }, []);
  const event = EVENTS.find((e) => e.id === eventId) ?? EVENTS[0];
  const setEventId = (id) => {
    select(id);
    try {
      localStorage.setItem("fv_event", id);
    } catch {
      /* session only */
    }
  };
  return (
    <CurrentEvent.Provider value={{ eventId, setEventId, event }}>
      <div
        style={{
          "--fv-accent": event.primary,
          "--fv-action": event.action,
          "--fv-glow": event.accent,
          background: event.background,
          minHeight: "100dvh",
        }}
      >
        {children}
      </div>
    </CurrentEvent.Provider>
  );
}
export function useEvent(events = EVENTS) {
  const current = useContext(CurrentEvent);
  const selected = events.find((e) => eventKey(e) === current.eventId) ?? current.event;
  return {
    ...current,
    activeEventId: selected.id,
    selectEvent: (id) => current.setEventId(eventKey(events.find((e) => e.id === id)) ?? id),
  };
}
export function eventCommunity(data, id) {
  const here = (row) => !row.event_id || row.event_id === id;
  return {
    ...data,
    polls: data.polls.filter(here),
    artworks: data.artworks.filter(here),
    artists: data.artists.filter(here),
  };
}
