export function metadataAvatarUrl(metadata: Record<string, unknown>): string | null {
  for (const key of ["avatar_url", "picture"]) {
    const value = metadata[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (/^https?:\/\//i.test(trimmed)) return trimmed;
    }
  }
  return null;
}

export function metadataFullName(metadata: Record<string, unknown>): string {
  for (const key of ["full_name", "name"]) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

/**
 * Sinkronkan profil dari metadata login (Google/OAuth): foto profil dan nama
 * placeholder ikut diperbarui, tetapi nama/avatar yang sudah diubah pengguna
 * (mis. upload avatar sendiri) tidak ditimpa.
 */
export function profileSyncPatch(
  profileRow: Record<string, unknown> | null,
  metadata: Record<string, unknown>,
): Record<string, string> {
  const patch: Record<string, string> = {};
  const metadataName = metadataFullName(metadata);
  const metadataAvatar = metadataAvatarUrl(metadata);

  if (!profileRow) {
    if (metadataName) patch.full_name = metadataName;
    if (metadataAvatar) patch.avatar_url = metadataAvatar;
    return patch;
  }

  const currentName = typeof profileRow.full_name === "string" ? profileRow.full_name.trim() : "";
  if (metadataName && (!currentName || currentName === "Pengguna Baru")) {
    patch.full_name = metadataName;
  }

  const currentAvatar =
    typeof profileRow.avatar_url === "string" && profileRow.avatar_url.trim() ? profileRow.avatar_url.trim() : null;
  if (
    metadataAvatar &&
    (!currentAvatar || (/^https?:\/\//i.test(currentAvatar) && currentAvatar !== metadataAvatar))
  ) {
    patch.avatar_url = metadataAvatar;
  }

  return patch;
}
