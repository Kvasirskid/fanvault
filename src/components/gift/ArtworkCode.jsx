import { QRCodeSVG } from "qrcode.react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation } from "@tanstack/react-query";
import { giftCode } from "@/lib/api/hardware";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function ArtworkCode({ id }) {
  const request = useServerFn(giftCode);
  const query = useQuery({
    queryKey: ["artwork-code", id],
    queryFn: () => request({ data: { id } }),
    refetchInterval: 3500,
    gcTime: 0,
  });
  const approve = useMutation({
    mutationFn: () => request({ data: { id, authorize: true } }),
    onSuccess: () => query.refetch(),
  });
  const q = query.data;
  if (query.isError)
    return (
      <button onClick={() => query.refetch()}>Retry verification QR</button>
    );
  if (!q) return null;
  const approved =
    q.demo ||
    [
      "APPROVED",
      "SELECTED",
      "ACCESS_AUTHORIZED",
      "DEPOSITED",
      "FINAL_SECURITY_REVIEW",
      "DELIVERED",
    ].includes(q.status);
  const steps = [
    ["Submitted", true],
    ["Approved", approved],
    ["QR generated", true],
    ["Access authorized", q.demo || q.authorization === "authorized"],
    ["QR scanned", q.scanned],
    ["Object captured", q.captured],
    ["Object verification", q.compared],
    ["Final staff clearance", q.status === "DELIVERED"],
    ["Delivered", q.status === "DELIVERED"],
  ];
  return (
    <section className="my-4 w-full rounded-2xl border border-line bg-white/[.03] p-5 text-center text-xs">
      <h2 className="fv-kicker text-lime">
        Artwork verification {q.demo && "· LOCAL DEMO"}
      </h2>
      {q.token && (
        <Dialog>
          <DialogTrigger className="mx-auto my-4 block w-full max-w-[300px] session-record-block">
            <QRCodeSVG className="h-auto w-full rounded-xl" value={q.token} size={300} level="M" marginSize={4} />
            <span className="mt-2 block font-bold text-lime">Tap to enlarge QR</span>
          </DialogTrigger>
          <DialogContent className="session-record-block w-[98vw] max-w-xl gap-2 rounded-xl border-0 bg-white px-0 py-5 text-center text-black">
            <DialogTitle className="px-10 text-base">Artwork verification</DialogTitle>
            <QRCodeSVG
              className="mx-auto h-auto w-full max-w-[65dvh]"
              value={q.token}
              size={560}
              level="M"
              marginSize={4}
            />
            <DialogDescription className="px-4 text-center text-sm text-neutral-700">
              Hold still with all four corners visible. Tilt the phone slightly if you see glare.
            </DialogDescription>
          </DialogContent>
        </Dialog>
      )}
      <p className="my-2 text-muted-foreground">
        Camera check only · No locker access
      </p>
      <p>
        {q.token
          ? "Expires " +
            new Date(q.expires).toLocaleString("en-GB", {
              timeZone: "Europe/Bucharest",
            }) +
            " Bucharest"
          : q.state === "issued"
            ? "Expired"
            : q.state.toUpperCase()}
      </p>
      {q.allowDemo && (
        <button
          className="mt-4 rounded-full bg-lime px-4 py-3 font-bold text-ink"
          disabled={approve.isPending}
          onClick={() => approve.mutate()}
        >
          Hackathon demo · Authorize camera check
        </button>
      )}
      {approve.error && <p role="alert">{approve.error.message}</p>}
      {q.result && (
        <p
          className={
            q.result === "VISUALLY CONSISTENT"
              ? "mt-4 text-lime"
              : q.result === "OBJECT MISMATCH"
                ? "mt-4 text-red-400"
                : "mt-4 text-orange-400"
          }
        >
          {q.result} ·{" "}
          {q.status === "DELIVERED" ? "Delivered" : "Staff review required"}
        </p>
      )}
      {q.result && (
        <Link
          className="mt-3 block text-lime"
          to="/verification/$id"
          params={{ id }}
        >
          View comparison →
        </Link>
      )}
      <ol className="mt-4 grid gap-2 text-left">
        {steps.map(([label, done]) => (
          <li
            key={label}
            className={done ? "text-chalk" : "text-muted-foreground"}
          >
            <span className="mr-3 text-lime">{done ? "✓" : "○"}</span>
            {label}
            {q.demo && ["Approved", "Access authorized"].includes(label)
              ? " · demo only"
              : ""}
          </li>
        ))}
      </ol>
    </section>
  );
}
