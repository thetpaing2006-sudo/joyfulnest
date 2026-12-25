import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { uatModerationSkipped } from "../worker/src/family-beta-access.mjs";

const composerJs = fs.readFileSync("assets/js/jn-hub-composer.js", "utf8");
const v726Js = fs.readFileSync("assets/js/v8/v726-photo.js", "utf8");
const appJs = fs.readFileSync("app.js", "utf8");
const homeJs = fs.readFileSync("assets/js/v8-approved-home.js", "utf8");
const spaceJs = fs.readFileSync("assets/js/space-customization.js", "utf8");
const unifiedCss = fs.readFileSync("assets/css/jn-unified-system.css", "utf8");

test("BUG-001: Living Room composer MutationObserver cannot self-trigger infinite loop", () => {
  assert.match(composerJs, /if\(root\.hidden!==next\)root\.hidden=next;/);
  assert.match(composerJs, /records\.every\(r=>r\.target===root\|\|root\.contains\(r\.target\)\)/);
  assert.match(composerJs, /jn-session-expired/);
  assert.doesNotMatch(appJs, /hub-device-ui\.mjs\?v=08h887-7m-diag1/);
  assert.match(appJs, /uploaded\?\.mediaId\|\|uploaded\?\.memory\?\.id/);
});

test("BUG-002: Photo Viewer enforces viewport-safe containment and excludes jn8-photo-gallery from card style", () => {
  assert.match(unifiedCss, /dialog\[open\]:not\(\.jn8-photo-gallery\)/);
  assert.match(unifiedCss, /dialog\.jn8-photo-gallery\[open\] \.jn8-photo-stage/);
  assert.match(unifiedCss, /--memory-avail-w:/);
  assert.match(unifiedCss, /--memory-avail-h:/);
  assert.match(appJs, /orientationchange/);
  assert.match(appJs, /swipeStart/);
});

test("BUG-003: Browser-side compression flag and approved derivative bounds are active", () => {
  assert.match(v726Js, /window\.JN_V8_MEMORY_COMPRESSION_READY=true;/);
  assert.match(v726Js, /canvas\.width=canvas\.height=1;/);
  assert.match(appJs, /Math\.min\(1,320\/Math\.max\(w,h\)\)/);
  assert.match(appJs, /Math\.min\(1,1600\/Math\.max\(width,height\)\)/);
});

test("BUG-004: Approved Home routes Photo V2 thumbnails to /api/family/photo-v2/media", () => {
  assert.match(homeJs, /photo\?\.version===2&&photoId/);
  assert.match(homeJs, /\/api\/family\/photo-v2\/media\?scope=post&scopeId=/);
});

test("BUG-005: Space customization apply() guards partial payloads", () => {
  assert.match(spaceJs, /if\(!c\?\.family\|\|!c\?\.member\|\|identity!==userKey\(\)\)return;/);
});

function mockBetaDb(settings = {}) {
  return {
    prepare(sql) {
      return {
        bind(key) {
          return {
            async first() {
              assert.match(sql, /scope='platform' AND family_id IS NULL/);
              return Object.prototype.hasOwnProperty.call(settings, key)
                ? { value_json: settings[key] }
                : null;
            }
          };
        }
      };
    }
  };
}

test("UAT moderation skip respects env kill-switch and Advanced Sharing family flag", async () => {
  const db = mockBetaDb({ "feature:controlled_family_beta:fam-beta": "true" });
  assert.equal(await uatModerationSkipped({ DB: db }, "fam-beta"), false);
  assert.equal(await uatModerationSkipped({ DB: db, UAT_SKIP_MODERATION_FOR_BETA_FAMILIES: "false" }, "fam-beta"), false);
  assert.equal(await uatModerationSkipped({ DB: db, UAT_SKIP_MODERATION_FOR_BETA_FAMILIES: "true" }, "fam-standard"), false);
  assert.equal(await uatModerationSkipped({ DB: db, UAT_SKIP_MODERATION_FOR_BETA_FAMILIES: "true" }, "fam-beta"), true);
});

test("UAT moderation skip is wired across Photo V2 and legacy upload/moderate paths", () => {
  const bridge = fs.readFileSync("worker/src/photo-v2-production-bridge.mjs", "utf8");
  const workerIndex = fs.readFileSync("worker/src/index.js", "utf8");
  assert.match(bridge, /import \{ uatModerationSkipped \} from '\.\/family-beta-access\.mjs';/);
  assert.match(bridge, /const cleanJpeg=photoV2ModerationJpeg\(bytes,mime\);\s*if\(skipUatModeration\)return \{approved:true,status:'approved',reason:null\};/);
  assert.match(workerIndex, /uatModerationSkipped\} from "\.\/family-beta-access\.mjs"/);
  assert.match(workerIndex, /await uatModerationSkipped\(env, session\.family_id\)/);
  assert.match(workerIndex, /approveHubDevicePhoto\(env,bytes,"image\/webp",session\?\.family_id\)/);
});

test("Production Memory V2 uploader enables allowMetadataReview and maps size errors", () => {
  const prodUi = fs.readFileSync("assets/js/v8/photo-ui-v2.production.mjs", "utf8");
  assert.match(prodUi, /runtime\.memory=createV2MemoryUpload\(\{clientFactory:\(\)=>runtime\.client\(\),allowMetadataReview:true\}\);/);
  assert.match(prodUi, /code==='photo-v2-batch-limit'/);
  assert.match(prodUi, /code==='source-size'/);
  assert.doesNotMatch(appJs, /hub-device-ui\.mjs\?v=jn-hotfix-20261225/);
});
