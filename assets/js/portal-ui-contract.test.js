import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const html = readFileSync(new URL("index.html", root), "utf8");
const app = readFileSync(new URL("app.js", root), "utf8");
const styles = readFileSync(new URL("assets/css/manus-design-tokens.css", root), "utf8");
const manusAlbumStyles = readFileSync(new URL("assets/css/manus-album-portal.css", root), "utf8");
const wrangler = readFileSync(new URL("worker/wrangler.toml", root), "utf8");
const worker = readFileSync(new URL("worker/src/index.js", root), "utf8");
const hubMigration = readFileSync(new URL("worker/migrations/0011_family_hub_posts.sql", root), "utf8");

test("loads the shared API and Manus styles before the application", () => {
  assert.ok(html.includes('href="./assets/css/manus-design-tokens.css'));
  assert.ok(html.includes('href="./assets/css/manus-album-portal.css'));
  assert.ok(html.includes('src="./assets/js/portal-api.js'));
  assert.ok(html.indexOf("portal-api.js") < html.indexOf("app.js"));
});

test("Album collection includes real family, year filter, and search hosts", () => {
  assert.ok(html.includes('id="manusAlbumYearFilters"'));
  assert.ok(html.includes('id="manusAlbumSearch"'));
  assert.ok(html.includes('id="manusFamilyMembers"'));
  assert.ok(html.includes('id="memoryAlbumsGallery"'));
});

test("Album UI uses authenticated data and Manus editorial components", () => {
  assert.ok(app.includes("window.JoyfulnestAPI.listMemories({fresh})"));
  assert.ok(app.includes("await loadApprovedMemories({fresh:true})"));
  assert.ok(app.includes('window.JoyfulnestAPI.request("/memory-albums"+(fresh?"?fresh=1":""))'));
  assert.ok(app.includes("window.JoyfulnestAPI.listFamilyMembers()"));
  assert.ok(app.includes("renderManusAlbumFilters(albums)"));
  assert.ok(app.includes('card.className="manus-album-card memory-uploaded-album-card'));
  assert.ok(app.includes("renderMemoryAlbumDetailPhotos()"));
  assert.ok(app.includes('document.getElementById("manusBrowseAlbums")'));
  assert.ok(manusAlbumStyles.includes("#memoriesPage .manus-album-layout"));
  assert.ok(manusAlbumStyles.includes("#memoriesPage .manus-album-card"));
  assert.ok(styles.includes(".manus-album-layout"));
  assert.ok(styles.includes(".manus-album-card"));
  assert.ok(styles.includes("#memoriesPage .memory-album-photo-grid"));
});

test("Worker Preview uses the existing D1 database explicitly and removes the obsolete AI binding", () => {
  assert.ok(wrangler.includes("[previews]"));
  assert.equal(wrangler.includes("[previews.ai]"), false);
  assert.equal(wrangler.includes('binding = "AI"'), false);

  const previewDb = wrangler.split("[[previews.d1_databases]]")[1]?.split(/\n\[/, 1)[0] || "";
  const productionDb = wrangler.split("[[d1_databases]]")[1]?.split(/\n\[/, 1)[0] || "";
  const value = (section, key) => section.match(new RegExp("^" + key + '\\s*=\\s*"([^"]+)"', "m"))?.[1];

  assert.ok(previewDb, "Preview must declare its DB binding in wrangler.toml");
  assert.equal(value(previewDb, "binding"), "DB");
  assert.equal(value(productionDb, "binding"), "DB");
  assert.equal(value(previewDb, "database_name"), value(productionDb, "database_name"));
  assert.equal(value(previewDb, "database_id"), value(productionDb, "database_id"));
});

test("Family Hub feed and composer use live authenticated post APIs", () => {
  assert.ok(html.includes('id="hubFeed"'));
  assert.ok(html.includes('id="hubPostDraft"'));
  assert.ok(app.includes("loadFamilyHubPosts()"));
  assert.ok(app.includes("audience=document.getElementById('hubPostAudience')?.value||'family'"));
  assert.ok(app.includes("window.JoyfulnestAPI.createFamilyHubPost(body,audience)"));
  assert.ok(app.includes("mergeHubPosts([{...result.post,audience}])"));
  assert.ok(worker.includes('url.pathname === "/api/family/hub/posts"'));
  assert.ok(worker.includes("WHERE p.family_id = ? AND p.deleted_at IS NULL"));
  assert.ok(worker.includes("VALUES (?, ?, ?, ?, 'family', ?, ?)"));
  assert.ok(hubMigration.includes("CHECK (visibility = 'family')"));
});

test("Family Finance opens the existing Sayin product without copying finance data", () => {
  assert.ok(html.includes('data-open-family-finance'));
  assert.ok(html.includes('id="familyFinancePage"'));
  assert.ok(html.includes('id="familyFinanceFrame"'));
  assert.ok(html.includes('data-src="https://family-expense-portal-ui.pages.dev/?embed=joyfulnest"'));
  assert.ok(html.includes('referrerpolicy="strict-origin"'));
  assert.ok(app.includes("function showFamilyFinance()"));
  assert.ok(app.includes("sendFamilyFinanceContext()"));
  assert.ok(app.includes("sendFamilyFinanceLogout()"));
  assert.ok(app.includes("JOYNEST_SESSION_CONTEXT"));
  assert.ok(app.includes('familyId:String(user.familyId||user.family_id||"")'));
  assert.ok(app.includes('frame.src=frame.dataset.src'));
});

test("shared editorial typography and theme apply across the first-party portal", () => {
  const editorial = readFileSync(new URL("assets/css/joyfulnest-portal-editorial.css", root), "utf8");
  assert.ok(html.includes("family=DM+Sans:wght@400;500;600;700"));
  assert.ok(html.includes("family=Playfair+Display:wght@500;600;700"));
  assert.ok(html.indexOf("joyfulnest-portal-editorial.css") > html.indexOf("manus-album-portal.css"));
  assert.ok(app.includes('englishBody:"DM Sans"'));
  assert.ok(app.includes('englishHeading:"Playfair Display"'));
  assert.ok(editorial.includes('--portal-display: "Playfair Display", "Myanmar Pauklay"'));
  assert.ok(editorial.includes('--portal-ui: "DM Sans", "Myanmar Pauklay"'));
  for (const selector of ["#publicContent", "#dashboard", "#familyHubPage", "#memoriesPage", "#familySettingsPage", "#loginPage", "#familyFinancePage"]) {
    assert.ok(editorial.includes(selector), selector + " has a shared theme treatment");
  }
  assert.ok(editorial.includes('url("../fonts/MyanmarPauklay/MyanmarPauklay.ttf")'));
  assert.ok(app.includes('bodyFont:"MyanmarPauklay/MyanmarPauklay.ttf"'));
  assert.ok(app.includes('headingFont:"MyanmarPauklay/MyanmarPauklay.ttf"'));
  assert.ok(editorial.includes('html[data-theme="dark"]'));
  assert.ok(editorial.includes("@media(max-width:650px)"));
});


test("Family Space has a real overview and year-to-story navigation", () => {
  for (const id of ["familyHomeContent","familyHomeFeatureOpen","familyHomeActivity","familyHomeMembers","manusAlbumYearFilters","familyChapterSummary"]) assert.ok(html.includes('id="'+id+'"'));
  assert.ok(app.includes("window.JoyfulnestAPI.getFamilyHome(date)"));
  assert.ok(app.includes("const items=currentItems;"));
  assert.ok(app.includes("familyAlbumYear(album)"));
  assert.ok(app.includes("memory-lightbox-context"));
  assert.ok(worker.includes('url.pathname === "/api/family/home"'));
  const featured = readFileSync(new URL("worker/src/featured-memory.js", root), "utf8");
  assert.ok(worker.includes("pickFamilyFeaturedMemory(env.DB,session.family_id,today)"));
  assert.ok(featured.includes("FROM family_memory_albums a"));
  assert.ok(featured.includes("WHERE a.family_id=?`).bind(familyId)"));
  assert.ok(featured.includes("LEFT JOIN family_media cover"));
  assert.ok(featured.includes("cover.family_id=a.family_id"));
  assert.ok(featured.includes("cover.album_id=a.id"));
  assert.ok(featured.includes("cover.moderation_status='approved'"));
  assert.ok(featured.includes("cover.media_type='image'"));
  assert.ok(featured.includes("ORDER BY m.created_at DESC,m.id DESC LIMIT 1"));
  assert.ok(featured.includes("m.family_id=a.family_id AND m.album_id=a.id AND m.moderation_status='approved'"));
  assert.ok(worker.includes('access.role === "guest"'));
  assert.ok(worker.includes('url.pathname.split("/")[3] !== access.family_id'));
  assert.ok(wrangler.includes('"/media/family/*"'));
  assert.ok(html.includes("family-space-home.css"));
});


test("archive reads are paginated and never auto-approve pending memories", () => {
  const fn=worker.split("async function handleListApprovedMemories")[1].split("async function handleModerationQueue")[0];
  const canonical=readFileSync(new URL("worker/src/canonical-photos.mjs",root),"utf8");
  assert.ok(fn.includes("listCanonicalMemories("));
  assert.ok(canonical.includes("moderation_status = 'approved'"));
  assert.ok(canonical.includes("family_id = ?"));
  assert.ok(canonical.includes("combined.slice(safeOffset, safeOffset + pageLimit)"));
  assert.ok(canonical.includes("nextOffset"));
  assert.ok(!fn.includes("UPDATE family_media"));
  assert.ok(!canonical.includes("UPDATE family_media"));
});

test("additional rooms use the same application shell and real private/shared API", () => {
  const client = readFileSync(new URL("assets/js/rooms/room-client.js", root), "utf8");
  const rooms = readFileSync(new URL("worker/src/family-rooms.js", root), "utf8");
  const migration = readFileSync(new URL("worker/migrations/0012_family_rooms.sql", root), "utf8");
  assert.ok(html.includes('id="familyRoomPage"'));
  assert.ok(html.indexOf("room-client.js") < html.indexOf("app.js"));
  assert.ok(html.includes("family-rooms.css"));
  assert.ok(app.includes("JoyfulnestRooms"));
  for (const route of ["calendar", "personal", "kitchen"]) assert.ok(client.includes(route));
  assert.ok(rooms.includes("session.role"));
  assert.ok(rooms.includes("session.family_id"));
  assert.ok(rooms.includes("session.user_id"));
  assert.ok(rooms.includes("ROOM_MIGRATION_REQUIRED"));
  assert.ok(migration.includes("family_calendar_events"));
  assert.ok(migration.includes("family_room_items"));
});

test("five signed-in room headers share compact Home breadcrumbs and memory tabs", () => {
  const nav = readFileSync(new URL("assets/css/portal-navigation.css", root), "utf8");
  assert.ok(html.indexOf("portal-navigation.css") > html.indexOf("family-rooms.css"));
  for (const id of ["backFromMemories","backToDashboard","backFromFamilyFinance","backFromFamilySettings","backFromFamilyRoom"]) {
    assert.ok(html.includes('class="hub-back-button portal-home-link" id="'+id+'"'));
  }
  assert.ok(html.includes('aria-current="page"'));
  assert.ok(html.includes('id="openMemoryUpload"'));
  assert.ok(nav.includes("flex-direction:row!important"));
  assert.ok(nav.includes("border-bottom-color:var(--jn-ink)"));
  assert.ok(nav.includes("width:auto!important"));
});


test("archive overview has one year filter and live collection shortcut", () => {
  assert.ok(!html.includes('id="familyChapters"'), "do not render a second year chooser");
  assert.ok(html.includes('id="manusLatestCollectionLabel"'));
  assert.ok(html.includes('id="memoryAlbumTabCount"'));
  assert.ok(app.includes('const latestYear=years.find(year=>year!=="undated")'));
  assert.ok(app.includes('button.dataset.year===year'));
  const archive=readFileSync(new URL("assets/css/archive-story.css", root), "utf8");
  assert.ok(archive.includes(".mnf-hero-actions{display:flex!important"));
  assert.ok(archive.includes(".archive-visually-hidden"));
});


test("album detail and every first-party room share platform appearance controls", () => {
  for(const id of ["memoriesPage","familyFinancePage"]){
    const start=html.indexOf('id="'+id+'"');
    assert.ok(start>=0 && html.slice(start,start+2500).includes('class="theme-button portal-room-theme"'),id);
  }
  assert.ok(html.indexOf("portal-appearance.js")<html.indexOf("app.js"));
  assert.ok(html.includes('id="globalAdminAppearanceCard" hidden'));
  assert.ok(app.includes('window.JoyfulnestAppearance?.refresh()'));
  assert.ok(app.includes('memoryAlbumStoryTitle").focus({preventScroll:true})'));
  const appearance=readFileSync(new URL("assets/css/portal-appearance.css",root),"utf8");
  assert.ok(appearance.includes('html[data-theme="dark"]'));
  assert.ok(appearance.includes('--portal-accent:var(--dark-accent'));
  const admin=readFileSync(new URL("admin-console.html",root),"utf8");
  assert.ok(admin.includes('id="publishDarkPalette" type="button" disabled'));
  assert.ok(admin.includes("fetch('/api/admin/appearance'"));
});

test("JN-002 family header uses a shared responsive navigation owner", () => {
  const nav=readFileSync(new URL("assets/css/portal-navigation.css",root),"utf8");
  const registration=readFileSync(new URL("assets/js/registration.js",root),"utf8");
  const shared=nav.slice(nav.indexOf("/* JN-002:"));
  assert.ok(shared.includes("#dashboard #jnHomeHeaderGroup>.dashboard-top-controls"));
  assert.ok(shared.includes("flex-wrap:wrap!important"));
  assert.ok(shared.includes("width:44px!important;height:44px!important"));
  assert.ok(shared.includes("width:40px!important;height:40px!important"));
  assert.ok(shared.includes("content:attr(data-unread)"));
  assert.ok(shared.includes("white-space:normal!important"));
  assert.ok(!html.includes(".dashboard-top-controls .jn-notification-launch{"));
  assert.ok(!html.includes(" .jn-notification-launch{"));
  assert.ok(registration.includes('unread>99?"99+":String(unread)'));
  assert.ok(registration.includes("delete bell.dataset.unread"));
  assert.ok(html.includes("portal-navigation.css?v=jn-003-3"));
  assert.match(html,/registration\.js\?v=[a-z0-9-]+"/);
});

test("JN-002.1 mobile dock is a single surface with active-only highlight",()=>{
 const mobile=readFileSync(new URL("assets/css/mobile-viewport.css",root),"utf8");
 const refinement=mobile.slice(mobile.indexOf("/* JN-002.1:"));
 assert.ok(refinement.includes("@media(max-width:760px),(pointer:coarse) and (max-width:900px)"));
 assert.ok(refinement.includes("border:0!important;box-shadow:none!important"));
 assert.ok(refinement.includes("background:transparent!important;min-height:49px!important"));
 assert.ok(refinement.includes(">button.is-active:not([hidden])"));
 assert.ok(refinement.includes("width:38px!important;height:38px!important"));
 assert.match(html,/mobile-viewport\.css\?v=jn-002-\d+/);
});

test("JN-002.2 mobile Hub and Settings use document scroll with dock clearance",()=>{
 const mobile=readFileSync(new URL("assets/css/mobile-viewport.css",root),"utf8");
 const fix=mobile.slice(mobile.indexOf("/* JN-002.2:"));
 assert.ok(fix.includes("padding-bottom:calc(100px + env(safe-area-inset-bottom))!important"));
 assert.ok(fix.includes(":is(.hub-layout,.hub-feed-column,.hub-feed)"));
 assert.ok(fix.includes("#familySettingsPage:not([hidden])"));
 assert.ok(fix.includes("max-height:none!important;overflow:visible!important"));
 assert.ok(app.includes("scroller.scrollTop+=anchor.getBoundingClientRect().top-before"));
 assert.ok(app.includes("document.scrollingElement?.scrollTop"));
});


test("JN-003 shared content controls load after mobile rules and preserve scoped ownership", () => {
  const shared = readFileSync(new URL("assets/css/portal-shared-controls.css",root),"utf8");
  assert.match(html,/portal-shared-controls\.css\?v=[a-z0-9-]+"/);
  assert.ok(html.indexOf("portal-shared-controls.css?v=") > html.indexOf("mobile-viewport.css?v="));
  assert.ok(shared.includes('html:root[lang="my"]'));
  assert.ok(shared.includes("letter-spacing: normal !important"));
  assert.ok(shared.includes(".jn-hub-interactions button.auth-secondary"));
  assert.ok(shared.includes("min-height: 44px"));
  assert.ok(shared.includes("max(16px,calc(16px * var(--jn-type-body-scale,1)))"));
  assert.ok(shared.includes(":focus-visible"));
});

 test("JN-003.2 desktop controls preserve scroll chaining and a separate comment form grid",()=>{
 const css=readFileSync(new URL("assets/css/portal-shared-controls.css",root),"utf8");
 assert.ok(css.includes("@media (min-width:901px) and (pointer:fine)"));
 assert.ok(css.includes("overscroll-behavior-y: auto"));
 assert.ok(css.includes("grid-template-columns:minmax(0,1fr) auto"));
 assert.ok(css.includes('html:root[lang="en"]'));
 });

 test("desktop Settings retains the guarded Home route when floating navigation is hidden",()=>{
 const nav=readFileSync(new URL("assets/css/portal-navigation.css",root),"utf8");
 assert.ok(html.includes("portal-navigation.css?v=jn-003-3"));
 assert.ok(nav.includes("#familySettingsPage .portal-breadcrumb{display:flex!important"));
 assert.ok(html.includes('id="backFromFamilySettings"'));
 assert.ok(app.includes('getElementById("backFromFamilySettings").addEventListener("click",()=>{if(window.currentJoyfulnestUser){if(window.currentJoyfulnestUser.role==="guest")'));
 });

 test("JN-004.1 keeps native dialogs bounded and home card text contained",()=>{
 const css=readFileSync(new URL("assets/css/portal-shared-controls.css",root),"utf8");
 assert.ok(css.includes("dialog.registration-dialog,dialog#spacePhotoDialog,dialog.my-family-dialog"));
 assert.ok(css.includes("max-height:calc(100dvh - 24px)"));
 assert.ok(css.includes(".family-home-panel,.family-space-room,.family-home-feature"));
 assert.ok(css.includes("overflow-wrap:anywhere"));
 });

 test("JN-004.2 room cards share member and guest responsive grid bounds",()=>{
 const css=readFileSync(new URL("assets/css/portal-shared-controls.css",root),"utf8");
 assert.ok(css.includes(":is(#familyHomeContent,.jn-guest-visit) .family-space-room-grid"));
 assert.ok(css.includes("align-items:stretch; min-width:0"));
 assert.ok(css.includes("grid-template-columns:repeat(2,minmax(0,1fr))!important"));
 assert.ok(css.includes(".family-space-room:not([hidden])"));
 });

 test("JN-004.3 settings photo actions use semantic selectors and bounded theme rows",()=>{
 const css=readFileSync(new URL("assets/css/portal-shared-controls.css",root),"utf8");
 assert.ok(html.includes('data-photo-pick="coverPhoto"'));
 assert.ok(html.includes('data-photo-pick="familyPhoto"'));
 assert.ok(css.includes("> .space-theme-controls {grid-column:1/-1"));
 assert.ok(css.includes(".space-photo-actions button {max-width:100%;min-height:44px;}"));
 });

 test("JN-004.4 photo rows and invitation header recovery",()=>{
 const css=readFileSync(new URL("assets/css/portal-shared-controls.css",root),"utf8");
 const registration=readFileSync(new URL("assets/js/registration.js",root),"utf8");
 assert.ok(css.includes(".space-photo-option img {display:block;max-width:100%"));
 assert.ok(css.includes("dialog.jn-family-selector .registration-heading {position:sticky"));
 assert.ok(registration.includes('header.append(title,close)')&&registration.includes('d.append(header,list,setup,join,f,msg)'));
 assert.ok(registration.includes('window.openFamilySettings?.("personal")'));
 });

test("JN-004.5 bounded image frames and single-row mobile selector",()=>{
 const css=readFileSync(new URL("assets/css/portal-shared-controls.css",root),"utf8");
 const picker=readFileSync(new URL("assets/js/space-customization.js",root),"utf8");
 assert.ok(picker.includes('frame.className="space-photo-thumb";frame.append(image)'));
 assert.ok(css.includes(".space-photo-thumb img {position:absolute;inset:0"));
 assert.ok(css.includes("#spacePhotoDialog[open]"));
 assert.ok(css.includes("flex-wrap:nowrap!important"));
 assert.ok(css.includes(".jn-family-switcher::before"));
});

test("Settings resolve primary membership before family-private requests",()=>{const registration=readFileSync(new URL("assets/js/registration.js",root),"utf8");const mobile=readFileSync(new URL("assets/css/mobile-viewport.css",root),"utf8");assert.ok(html.includes('id="personalPreferencesCard"'));assert.ok(registration.includes('if(role==="guest")return "general"'));assert.ok(app.includes('data.families.find(f=>f.role!=="guest")'));assert.ok(app.includes('body:JSON.stringify({familyId:primary.id})'));assert.ok(app.includes('openFamilySettings(tab,restore,true)'));assert.ok(app.indexOf('if(guest){window.JoyfulnestGuestDestination="settings"')<app.indexOf('refreshFamilyStorage(user);',app.indexOf('function openFamilySettings')));assert.doesNotMatch(mobile,/\.space-theme-controls\{display:grid!important/);});

test("Google linking password reveal is opt-in and accessible",()=>{const registration=readFileSync(new URL("assets/js/registration.js",root),"utf8");assert.ok(registration.includes('password.id="jnGoogleLinkPassword"'));assert.ok(registration.includes('reveal.setAttribute("aria-controls",password.id)'));assert.ok(registration.includes('password.type=password.type==="password"?"text":"password"'));assert.ok(registration.includes('password.autocomplete="current-password"'));});


test("public policy pages are bilingual and linked from the landing page", () => {
  for (const name of ["privacy", "terms", "data-deletion"]) {
    const page = readFileSync(new URL(name+".html", root), "utf8");
    assert.ok(html.includes('href="/'+name+'"'));
    assert.ok(page.includes('id="english" lang="en"'));
    assert.ok(page.includes('id="myanmar" lang="my"'));
    assert.ok(page.includes('mailto:support@joyfulnest.life'));
  }
  assert.ok(html.includes('class="jn-header-policy" href="/privacy"'));
  assert.ok(html.includes('href="/data-usage.html"'));
});
