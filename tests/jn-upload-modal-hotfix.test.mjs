import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync("index.html", "utf8");
const appJs = fs.readFileSync("app.js", "utf8");
const hubUi = fs.readFileSync("assets/js/v8/hub-device-ui.mjs", "utf8");
const regJs = fs.readFileSync("assets/js/registration.js", "utf8");
const previewJs = fs.readFileSync("assets/js/v8/owner-review-preview.mjs", "utf8");
const unifiedCss = fs.readFileSync("assets/css/jn-unified-system.css", "utf8");
const sharedCss = fs.readFileSync("assets/css/portal-shared-controls.css", "utf8");
const workerJs = fs.readFileSync("worker/src/index.js", "utf8");

test("upload modal separates full-width status message from footer actions", () => {
  const footerMatch = html.match(/<div class="memory-composer-footer">([\s\S]*?)<\/div>\s*<\/div>\s*<\/section>/);
  assert.ok(footerMatch, "memory-composer-footer exists");
  const footer = footerMatch[1];
  assert.ok(footer.indexOf('id="memoryUploadStatus"') >= 0);
  assert.ok(footer.indexOf('id="memoryUploadActions"') > footer.indexOf('id="memoryUploadStatus"'));
  assert.ok(footer.indexOf('id="uploadMemoryNow"') > footer.indexOf('id="memoryUploadActions"'));

  assert.match(unifiedCss, /\.memory-composer-footer\s*\{[^}]*flex-direction:\s*column\s*!important/);
  assert.match(unifiedCss, /#memoryUploadStatus\s*\{[^}]*width:\s*100%\s*!important/);
  assert.match(sharedCss, /\.memory-composer-footer\s*\{[^}]*flex-direction:\s*column\s*!important/);
  assert.match(sharedCss, /#memoryUploadStatus\s*\{[^}]*width:\s*100%\s*!important/);
});

test("owner review jump buttons never inherit .auth-secondary width:100%", () => {
  assert.match(appJs, /jump\.id="jnMemoryOwnerReviewJump";jump\.type="button";jump\.className="memory-owner-review-jump";/);
  assert.doesNotMatch(appJs, /jnMemoryOwnerReviewJump.*auth-secondary/);
  assert.match(hubUi, /E\('button','jn8-owner-review-jump'/);
  assert.doesNotMatch(hubUi, /auth-secondary jn8-owner-review-jump/);
  assert.doesNotMatch(previewJs, /className='auth-secondary'/);
});

test("pause and return-to-upload round-trip preserves locked drafts and handles legacy reviews", () => {
  assert.match(appJs, /window\.JoyfulnestPauseUploadForOwnerReview=/);
  assert.match(appJs, /window\.JoyfulnestHasPausedUpload=/);
  assert.match(appJs, /window\.JoyfulnestReturnToPendingUpload=/);
  assert.match(appJs, /window\.loadApprovedMemories=loadApprovedMemories;/);
  assert.match(appJs, /if\(locked\)select\.disabled=true;/);
  assert.match(appJs, /pendingReviewCount>0/);
  assert.match(appJs, /Uploaded photos are awaiting Owner Review before appearing in the album\./);
  assert.match(appJs, /actions\.insertBefore\(jump,shareButton\)/);
  assert.match(hubUi, /window\.JoyfulnestPauseUploadForOwnerReview\('living'\)/);
  assert.match(hubUi, /notifyReviewComplete/);
  assert.match(regJs, /Return to upload & publish/);
  assert.match(regJs, /\/api\/memories\/moderation/);
  assert.match(regJs, /\/api\/memories\/.*\/review/);
  assert.match(workerJs, /async function handleReviewMemory[\s\S]*?clearFamilyMemoryListCaches\(request, session\.family_id\);/);
});
