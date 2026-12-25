import test from "node:test";
import assert from "node:assert/strict";
import { metadataAvatarUrl, profileSyncPatch } from "../src/lib/supabase/profile-sync";

test("metadataAvatarUrl membaca avatar_url atau picture dari Google", () => {
  assert.equal(
    metadataAvatarUrl({ avatar_url: "https://lh3.googleusercontent.com/a/abc" }),
    "https://lh3.googleusercontent.com/a/abc",
  );
  assert.equal(
    metadataAvatarUrl({ picture: " https://lh3.googleusercontent.com/a/xyz " }),
    "https://lh3.googleusercontent.com/a/xyz",
  );
  assert.equal(metadataAvatarUrl({ avatar_url: "javascript:alert(1)" }), null);
  assert.equal(metadataAvatarUrl({}), null);
});

test("profileSyncPatch mengisi avatar Google yang kosong dan memperbarui URL Google lama", () => {
  const metadata = { avatar_url: "https://lh3.googleusercontent.com/a/baru", name: "Eky" };
  assert.deepEqual(profileSyncPatch(null, metadata), {
    full_name: "Eky",
    avatar_url: "https://lh3.googleusercontent.com/a/baru",
  });
  assert.deepEqual(
    profileSyncPatch({ full_name: "Pengguna Baru", avatar_url: null }, metadata),
    { full_name: "Eky", avatar_url: "https://lh3.googleusercontent.com/a/baru" },
  );
  assert.deepEqual(
    profileSyncPatch(
      { full_name: "Eky", avatar_url: "https://lh3.googleusercontent.com/a/lama" },
      metadata,
    ),
    { avatar_url: "https://lh3.googleusercontent.com/a/baru" },
  );
});

test("profileSyncPatch tidak menimpa nama atau avatar upload pengguna sendiri", () => {
  const metadata = { avatar_url: "https://lh3.googleusercontent.com/a/baru", name: "Nama Google" };
  assert.deepEqual(
    profileSyncPatch({ full_name: "Nama Pilihan", avatar_url: "user-id/avatar-123.jpg" }, metadata),
    {},
  );
});
