import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function loadApi(fetchImpl = async () => new Response("{}", {
  status: 200,
  headers: { "content-type": "application/json" }
})) {
  const window = {};
  vm.runInNewContext(readFileSync(new URL("./portal-api.js", import.meta.url), "utf8"), {
    window,
    Headers,
    FormData,
    Blob,
    ArrayBuffer,
    fetch: fetchImpl
  });
  return window.JoyfulnestAPI;
}

test("normalizes private memory media URLs and media type", () => {
  const api = loadApi();
  const photo = api.normalizePhoto({
    id: "media-1",
    albumId: "album-1",
    mimeType: "video/mp4",
    contentUrl: "/private/video",
    thumbnailUrl: "/private/thumb",
    caption: "Family trip"
  });
  assert.equal(photo.id, "media-1");
  assert.equal(photo.albumId, "album-1");
  assert.equal(photo.isVideo, true);
  assert.equal(photo.contentUrl, "/private/video");
  assert.equal(photo.thumbnailUrl, "/private/thumb");
});

test("normalizes authenticated family member records without mock identities", () => {
  const api = loadApi();
  const member = api.normalizeFamilyMember({
    id: "member-1",
    displayName: "Aung Min",
    role: "parent",
    status: "active"
  });
  assert.equal(member.name, "Aung Min");
  assert.equal(member.initials, "AM");
  assert.equal(member.role, "parent");
  assert.equal(member.id, "member-1");
});

test("loads family members only through the authenticated family endpoint", async () => {
  let requestedUrl = "";
  const api = loadApi(async url => {
    requestedUrl = url;
    return new Response(JSON.stringify({
      members: [{ id: "member-2", displayName: "Nora Lin", role: "child", status: "active" }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  });
  const members = await api.listFamilyMembers();
  assert.equal(requestedUrl, "/api/family/members");
  assert.equal(members.length, 1);
  assert.equal(members[0].initials, "NL");
  assert.equal(members[0].role, "child");
});

test("normalizes family-only Hub posts", () => {
  const api = loadApi();
  const post = api.normalizeFamilyHubPost({
    id: "post-1",
    body: "A lovely family day.",
    authorId: "member-1",
    authorName: "Aung Min",
    createdAt: "2026-12-10T00:00:00.000Z"
  });
  assert.equal(post.id, "post-1");
  assert.equal(post.body, "A lovely family day.");
  assert.equal(post.authorName, "Aung Min");
});

test("loads the private Family Hub timeline through the family endpoint", async () => {
  let requestedUrl = "";
  const api = loadApi(async url => {
    requestedUrl = url;
    return new Response(JSON.stringify({
      posts: [{ id: "post-3", body: "Hello", authorName: "Aung", createdAt: "2026-12-10T00:00:00.000Z" }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  });
  const posts = await api.listFamilyHubPosts();
  assert.equal(requestedUrl, "/api/family/hub/posts");
  assert.equal(posts.length, 1);
  assert.equal(posts[0].authorName, "Aung");
});

test("creates Hub posts through the authenticated same-origin endpoint", async () => {
  let captured;
  const api = loadApi(async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ ok: true, post: { id: "post-2" } }), {
      status: 201,
      headers: { "content-type": "application/json" }
    });
  });
  const result = await api.createFamilyHubPost("  Hello family  ");
  assert.equal(result.ok, true);
  assert.equal(captured.url, "/api/family/hub/posts");
  assert.equal(captured.options.method, "POST");
  assert.equal(JSON.parse(captured.options.body).body, "Hello family");
});

test("maps Worker album fields to the editorial album contract", () => {
  const api = loadApi();
  const album = api.normalizeAlbum({
    id: "album-1",
    name: "Ngapali",
    aboutNotes: "Three days by the sea.",
    momentDate: "2025-09-14",
    bookStyle: "classic"
  }, [
    { id: "media-1", albumId: "album-1", mimeType: "image/jpeg", contentUrl: "/image" },
    { id: "media-2", albumId: "another-album", mimeType: "image/jpeg", contentUrl: "/other" }
  ]);
  assert.equal(album.title, "Ngapali");
  assert.equal(album.story, "Three days by the sea.");
  assert.equal(album.year, "2025");
  assert.equal(album.photoCount, 1);
  assert.equal(album.photos[0].id, "media-1");
});

test("sends authenticated same-origin JSON requests and surfaces API errors", async () => {
  let captured;
  const api = loadApi(async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ error: "Unauthorized." }), {
      status: 401,
      headers: { "content-type": "application/json" }
    });
  });
  await assert.rejects(
    api.login({ email: "person@example.com", password: "secret" }),
    error => error.status === 401 && error.message === "Unauthorized."
  );
  assert.equal(captured.url, "/api/auth/login");
  assert.equal(captured.options.credentials, "same-origin");
  assert.equal(captured.options.method, "POST");
  assert.deepEqual(JSON.parse(captured.options.body), {
    email: "person@example.com",
    password: "secret"
  });
});

test("capture date is not inferred from upload date",()=>{const api=loadApi();assert.equal(api.normalizePhoto({createdAt:"2026-12-10T05:00:00Z"}).photoDate,null);});
