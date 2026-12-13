import MediaImage from "@/components/app/MediaImage";
import { useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { compressImage, computeAHash } from "@/lib/phash";
import { cn } from "@/lib/utils";

export default function StepPhotos({ photos, setPhotos, onBusy }) {
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList ?? []).slice(0, 4 - photos.length);
    if (files.length === 0) return;
    setBusy(true);
    onBusy(true);
    setError(null);
    try {
      for (const file of files) {
        const compressed = await compressImage(file);
        const phash = await computeAHash(compressed);
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: compressed });
        if (!file_uri) throw Error("Upload incomplete. Retry this photo.");
        const photo = {
          uri: file_uri,
          phash,
          preview: URL.createObjectURL(compressed),
          name: compressed.name,
        };
        setPhotos((prev) => [...prev, photo].slice(0, 4));
      }
    } catch (uploadError) {
      const status = uploadError?.status ?? uploadError?.response?.status;
      if (import.meta.env.DEV && status === 500) {
        setError("The local server could not save this photo. Try again. If it persists, restart Start-FanVault.cmd on the PC and select the photo again.");
      } else {
        setError(uploadError?.message || "The photo could not be uploaded. Try again.");
      }
    } finally {
      setBusy(false);
      onBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (galleryRef.current) galleryRef.current.value = "";
    }
  };

  const remove = (index) => setPhotos(photos.filter((_, i) => i !== index));

  return (
    <div className="px-5 pb-8 pt-5">
      <h1 className="fv-display text-[38px] leading-[0.85] text-chalk">
        SHOW US
        <br />
        <span className="text-lime">THE OBJECT</span>
      </h1>
      <p className="mt-3 text-[12px] leading-relaxed text-white/50">
        One clear front photograph is required. Add up to three more angles if the creation needs them. Photos are
        stored privately.
      </p>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <button
          onClick={() => cameraRef.current?.click()}
          disabled={busy || photos.length >= 4}
          className="fv-tap flex h-[104px] flex-col items-center justify-center gap-2 rounded-2xl border border-lime/40 bg-lime/[0.07] text-lime disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
          <span className="text-[10px] font-bold uppercase tracking-[0.14em]">Take photo</span>
        </button>
        <button
          onClick={() => galleryRef.current?.click()}
          disabled={busy || photos.length >= 4}
          className="fv-tap flex h-[104px] flex-col items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-chalk disabled:opacity-40"
        >
          <ImagePlus className="h-5 w-5" />
          <span className="text-[10px] font-bold uppercase tracking-[0.14em]">From gallery</span>
        </button>
      </div>

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => handleFiles(event.target.files)}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => handleFiles(event.target.files)}
      />

      {error && (
        <p className="mt-3 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-[11.5px] text-err">{error}</p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {photos.map((photo, index) => (
          <div key={photo.uri} className="relative overflow-hidden rounded-2xl border border-line">
            <MediaImage
              src={photo.preview || photo.uri}
              alt={`Creation photo ${index + 1}`}
              className="h-36 w-full object-cover"
            />
            <span className="absolute left-2 top-2 rounded-full bg-ink/80 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-white/80">
              {index === 0 ? "Front" : `Angle ${index + 1}`}
            </span>
            <button
              onClick={() => remove(index)}
              aria-label="Remove photo"
              className={cn(
                "fv-tap absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-ink/80 text-err",
              )}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <p className="mt-4 text-[10.5px] leading-relaxed text-white/35">
        No faces of other people, no sealed packages. Photograph the object flat, in even light, with nothing
        covering it.
      </p>
    </div>
  );
}
