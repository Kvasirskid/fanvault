import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Clock, Cpu, Footprints, Loader2, MapPin, X } from "lucide-react";
import LockerCompartments from "./LockerCompartments";
import { getStationCompartments } from "@/lib/api/vaultmap";
import { cn } from "@/lib/utils";

const LABEL = { available: "Available", limited: "Limited", unavailable: "Full", offline: "Offline" };

export default function StationSheet({ station, onClose, myStation, route, locations }) {
  const fetchCompartments = useServerFn(getStationCompartments);
  const lockerId = station?.locker?.id;

  const { data, isLoading } = useQuery({
    queryKey: ["compartments", lockerId],
    queryFn: () => fetchCompartments({ data: { locker_id: lockerId } }),
    enabled: Boolean(lockerId),
  });

  const mine =
    myStation?.locker?.id && station?.locker?.id === myStation.locker.id
      ? myStation.compartment.number
      : null;
  const nameOf = (id) => locations.find((location) => location.id === id)?.name ?? "Landmark";

  return (
    <AnimatePresence>
      {station && (
        <>
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-ink/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 280 }}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[86vh] w-full max-w-[560px] overflow-y-auto rounded-t-3xl border-t border-line bg-ink px-4 pb-8 pt-3"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="fv-kicker text-lime">{LABEL[station.availability]}</p>
                <h2 className="fv-display mt-1 text-[26px] leading-none text-chalk">{station.location.name}</h2>
                <p className="mt-1 flex items-center gap-1 text-[10.5px] text-white/45">
                  <MapPin className="h-3 w-3" /> {station.location.description}
                </p>
              </div>
              <button onClick={onClose} className="fv-tap grid h-8 w-8 place-items-center rounded-full border border-line text-white/60">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-line bg-surface px-2.5 py-2">
                <p className="text-[8.5px] uppercase tracking-[0.1em] text-muted-foreground">Free</p>
                <p className="fv-display text-[20px] leading-none text-lime">{station.available}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface px-2.5 py-2">
                <p className="text-[8.5px] uppercase tracking-[0.1em] text-muted-foreground">Occupied</p>
                <p className="fv-display text-[20px] leading-none text-chalk">{station.occupied}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface px-2.5 py-2">
                <p className="text-[8.5px] uppercase tracking-[0.1em] text-muted-foreground">Hardware</p>
                <p className={cn("fv-display text-[15px] leading-tight", station.hardware === "online" ? "text-ok" : "text-err")}>
                  {station.hardware}
                </p>
              </div>
            </div>

            <div className="mt-2 flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-[10.5px] text-white/55">
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3 text-lime" /> {station.location.opening_hours || "12:00 – 04:00"}
              </span>
              <span className="flex items-center gap-1">
                <Cpu className="h-3 w-3 text-lime" /> {station.locker?.device_id ?? "no device"}
              </span>
            </div>

            {mine && (
              <div className="mt-3 rounded-xl border border-lime/50 bg-lime/[0.07] px-3 py-2.5">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-lime">Your assigned locker</p>
                <p className="fv-display mt-1 text-[22px] leading-none text-chalk">
                  COMPARTMENT {String(mine).padStart(2, "0")}
                </p>
                <p className="mt-1 text-[10px] text-white/50">
                  {route ? `${route.distance} m from the festival entrance` : "Follow the lime paths on the map."}
                </p>
              </div>
            )}

            {route && mine && route.steps.length > 1 && (
              <div className="mt-2 rounded-xl border border-line bg-surface p-3">
                <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-lime">
                  <Footprints className="h-3 w-3" /> Walking route
                </p>
                <ol className="mt-1.5 space-y-1">
                  {route.steps.map((id, index) => (
                    <li key={id} className="flex items-center gap-2 text-[10.5px] text-white/55">
                      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-lime/40 text-[8px] text-lime">
                        {index + 1}
                      </span>
                      {nameOf(id)}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className={station.locker ? "mt-3" : "hidden"}>
              {isLoading ? (
                <div className="flex items-center justify-center py-10 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : (
                <LockerCompartments
                  locker={data?.locker ?? station.locker}
                  compartments={data?.compartments ?? []}
                  myNumber={mine}
                />
              )}
            </div>

            <p className="mt-2.5 text-[9.5px] leading-relaxed text-white/35">
              {station.locker?.mode === "demo"
                ? "Demo mode: this locker is simulated. Door opening is only ever confirmed by the hardware backend."
                : "Live locker: compartment states come from the hardware backend."}{" "}
              Other fans' identities and gifts are never shown.
            </p>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}