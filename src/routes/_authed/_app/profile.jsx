import { useEvent } from "@/lib/EventContext";
import { useEffect, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Camera, Heart, Loader2, LogOut, ShieldCheck, Ticket, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { deleteMyData, getCatalog, getMyProfile, saveProfile } from "@/lib/api/core";
import { getMyPasses } from "@/lib/api/tickets";
import MediaImage from "@/components/app/MediaImage";
import { initials } from "@/lib/format";
import { setLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authed/_app/profile")({
  loader: async () => ({ me: await getMyProfile(), catalog: await getCatalog() }),
  head: () => ({ meta: [{ title: "Profile — FANVAULT" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { me, catalog } = Route.useLoaderData();
  const { logout } = useAuth();
  const router = useRouter();

  const [displayName, setDisplayName] = useState(me.profile.display_name ?? "");
  const [language, setLanguageState] = useState(me.profile.language ?? "en");
  const [avatar, setAvatar] = useState(me.profile.avatar ?? null);
  const [favorites, setFavorites] = useState(me.profile.favorite_artist_ids ?? []);
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false);
  const { activeEventId: preferredEvent, selectEvent: setPreferredEvent } = useEvent(catalog.events);

  const fetchPasses = useServerFn(getMyPasses);
  const { data: wallet } = useQuery({ queryKey: ["my-passes"], queryFn: () => fetchPasses() });
  const passes = wallet?.passes ?? [];

  const save = useServerFn(saveProfile);
  const saveMutation = useMutation({
    mutationFn: (patch) => save({ data: patch }),
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
      router.invalidate();
    },
  });

  useEffect(() => {
    if (me.profile.language) setLanguage(me.profile.language);
  }, [me.profile.language]);

  const removeData = useServerFn(deleteMyData);
  const deleteMutation = useMutation({
    mutationFn: () => removeData(),
    onSuccess: () => logout(),
  });

  const uploadAvatar = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      setAvatar(file_uri);
      saveMutation.mutate({ avatar: file_uri });
    } finally {
      setUploading(false);
    }
  };

  const toggleFavorite = (artistId) => {
    const next = favorites.includes(artistId)
      ? favorites.filter((id) => id !== artistId)
      : [...favorites, artistId];
    setFavorites(next);
    saveMutation.mutate({ favorite_artist_ids: next });
  };

  return (
    <div className="px-5 pb-10 pt-6">
      <p className="fv-kicker text-lime">Profile</p>
      <h1 className="fv-display mt-2 text-[42px] leading-[0.85] text-chalk">
        YOUR
        <br />
        <span className="text-lime">ACCOUNT</span>
      </h1>

      <div className="mt-6 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
        <label className="relative">
          <div className="grid h-14 w-14 place-items-center overflow-hidden rounded-full bg-lime text-[16px] font-bold text-ink">
            {avatar ? (
              <MediaImage src={avatar} alt="Avatar" className="h-full w-full object-cover" />
            ) : (
              initials(displayName || me.user.email || "F")
            )}
          </div>
          <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border border-line bg-ink text-lime">
            {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
          </span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => uploadAvatar(event.target.files?.[0])}
          />
        </label>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-chalk">{me.profile.display_name || "Fan"}</p>
          <p className="truncate text-[11px] text-muted-foreground">{me.user.email}</p>
          <p className="mt-1 text-[9px] uppercase tracking-[0.14em] text-lime/70">
            {me.profile.staff_role === "fan" ? "Fan account" : me.profile.staff_role.replace("_", " ")}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <label className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            Display name
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={60}
              className="h-11 flex-1 rounded-xl border border-line bg-surface px-3 text-[13px] text-chalk focus:border-lime/50 focus:outline-none"
            />
            <button
              onClick={() => saveMutation.mutate({ display_name: displayName })}
              disabled={saveMutation.isPending || displayName.trim().length === 0}
              className="fv-tap rounded-xl bg-lime px-4 text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink disabled:opacity-40"
            >
              {saved ? "Saved" : "Save"}
            </button>
          </div>
        </div>

        <div>
          <p className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Language</p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {[
              { id: "en", label: "English" },
              { id: "ro", label: "Română" },
            ].map((option) => (
              <button
                key={option.id}
                onClick={() => {
                  setLanguageState(option.id);
                  setLanguage(option.id);
                  saveMutation.mutate({ language: option.id });
                }}
                className={cn(
                  "fv-tap rounded-xl border px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em]",
                  language === option.id
                    ? "border-lime bg-lime/10 text-lime"
                    : "border-line bg-surface text-muted-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            <Heart className="h-3 w-3" /> Favourite artists
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(catalog?.artists ?? []).map((artist) => {
              const active = favorites.includes(artist.id);
              return (
                <button
                  key={artist.id}
                  onClick={() => toggleFavorite(artist.id)}
                  className={cn(
                    "fv-tap rounded-full border px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em]",
                    active ? "border-lime bg-lime text-ink" : "border-line bg-surface text-muted-foreground",
                  )}
                >
                  {artist.name}
                </button>
              );
            })}
            {(catalog?.artists ?? []).length === 0 && (
              <span className="text-[11px] text-muted-foreground">No artists published yet.</span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              <Ticket className="h-3 w-3" /> Festival tickets
            </p>
            <Link to="/festival-pass" className="text-[9px] font-bold uppercase tracking-[0.12em] text-lime">
              Manage
            </Link>
          </div>

          <div className="mt-2 space-y-1.5">
            {passes.map((pass) => (
              <Link
                key={pass.id}
                to="/festival-pass/$passId"
                params={{ passId: pass.id }}
                className="fv-tap flex items-center justify-between rounded-lg border border-line/70 px-2.5 py-1.5"
              >
                <span className="truncate text-[10.5px] text-chalk">{pass.event_name}</span>
                <span className="ml-2 shrink-0 font-mono text-[9.5px] tracking-[0.12em] text-white/45">
                  {pass.code_masked}
                </span>
              </Link>
            ))}
            {passes.length === 0 && (
              <p className="text-[10.5px] text-white/40">
                No ticket connected — you can still browse artists, maps and polls.
              </p>
            )}
          </div>

          <div className="mt-2.5">
            <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              Preferred festival
            </p>
            <select
              value={preferredEvent ?? ""}
              onChange={(event) => {
                setPreferredEvent(event.target.value || catalog.events[0].id);
                saveMutation.mutate({ preferred_event_id: event.target.value || null });
              }}
              className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-2 text-[11px] text-chalk focus:border-lime focus:outline-none"
            >
              <option value="">Not set</option>
              {(catalog?.events ?? []).map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {me.isStaff && (
          <Link
            to="/admin"
            className="fv-tap flex items-center justify-between rounded-xl border border-lime/30 bg-lime/[0.06] px-4 py-3.5"
          >
            <span className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.12em] text-lime">
              <ShieldCheck className="h-4 w-4" /> Organiser dashboard
            </span>
            <span className="text-[9px] uppercase tracking-[0.12em] text-lime/60">Staff</span>
          </Link>
        )}

        <button
          onClick={() => logout()}
          className="fv-tap flex w-full items-center justify-between rounded-xl border border-line bg-surface px-4 py-3.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-chalk"
        >
          Sign out
          <LogOut className="h-4 w-4 text-muted-foreground" />
        </button>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button className="fv-tap flex w-full items-center justify-between rounded-xl border border-err/25 bg-err/[0.06] px-4 py-3.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-err">
              Delete my account data
              <Trash2 className="h-4 w-4" />
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent className="border-line bg-elevated">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-chalk">Delete your data?</AlertDialogTitle>
              <AlertDialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
                Your profile details, open submissions and notifications are deleted. Records needed for security
                and accountability (a delivered creation, the audit log) are kept without your personal details.
                This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="border-line bg-surface text-chalk">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteMutation.mutate()}
                className="bg-err text-white hover:bg-err/90"
              >
                {deleteMutation.isPending ? "Deleting…" : "Delete my data"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <p className="mt-6 text-[10px] leading-relaxed text-white/30">
        FANVAULT only stores what a submission needs: your name, your photos and the details of the object. No
        facial recognition, no crowd monitoring.
      </p>
    </div>
  );
}
