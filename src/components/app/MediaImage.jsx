import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Image } from "@/components/ui/image";
import { cn } from "@/lib/utils";

/**
 * Renders both public image URLs and private file uris.
 * Private uploads are shown through a short-lived signed URL; nothing is cached.
 */
export default function MediaImage({ src, alt = "", className, fittingType = "fill" }) {
  const isRemote = !src || /^(https?:|blob:|data:image\/jpeg;base64,|\/fan-art\/)/.test(src);
  const [resolved, setResolved] = useState(isRemote ? src : null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    if (!src) {
      setResolved(null);
      return undefined;
    }
    if (isRemote) {
      setResolved(src);
      return undefined;
    }
    setResolved(null);
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: src, expires_in: 3600 })
      .then((result) => {
        if (alive) setResolved(result.signed_url);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [src, isRemote]);

  if (/^(blob:|data:image\/jpeg;base64,)/.test(resolved)) return <img src={resolved} alt={alt} className={className} />;
  if (!resolved) {
    return (
      <div className={cn("bg-elevated", failed && "grid place-items-center", className)} aria-hidden="true">
        {failed && <span className="text-[10px] uppercase tracking-widest text-muted-foreground">No preview</span>}
      </div>
    );
  }

  return <Image src={resolved} alt={alt} className={className} fittingType={fittingType} />;
}
