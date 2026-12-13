import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Heart } from "lucide-react";
import { getMyProfile, saveProfile } from "@/lib/api/core";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

export default function FavoriteButton({ artistId, className }) {
  const { isAuthenticated, navigateToLogin } = useAuth();
  const queryClient = useQueryClient();
  const fetchProfile = useServerFn(getMyProfile);
  const save = useServerFn(saveProfile);

  const { data } = useQuery({
    queryKey: ["my-profile"],
    queryFn: () => fetchProfile(),
    enabled: isAuthenticated,
  });

  const favorites = data?.profile?.favorite_artist_ids ?? [];
  const active = favorites.includes(artistId);

  const mutation = useMutation({
    mutationFn: (ids) => save({ data: { favorite_artist_ids: ids } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-profile"] }),
  });

  return (
    <button
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!isAuthenticated) {
          navigateToLogin();
          return;
        }
        const next = active ? favorites.filter((id) => id !== artistId) : [...favorites, artistId].slice(0, 20);
        mutation.mutate(next);
      }}
      aria-label={active ? "Remove from favorites" : "Add to favorites"}
      className={cn(
        "fv-tap grid h-8 w-8 place-items-center rounded-full border backdrop-blur",
        active ? "border-lime bg-lime text-ink" : "border-white/15 bg-ink/70 text-white/70",
        className,
      )}
    >
      <Heart className={cn("h-3.5 w-3.5", active && "fill-ink")} />
    </button>
  );
}