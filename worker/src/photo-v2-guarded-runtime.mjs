// JN-V8-008H.3.7D
// Local integration candidate. Not a production activation.

import {
  verifyPhotoV2Schema
} from './photo-v2-schema-readiness.mjs';

import {
  createScopedPhotoV2StorageRuntime
} from './photo-v2-storage-runtime.mjs';

const id = x =>
  typeof x === 'string' &&
  /^[A-Za-z0-9_-]{1,128}$/.test(x);

const roles = new Set([
  'owner',
  'family_admin',
  'parent',
  'child'
]);

function deny(code) {
  throw Object.assign(Error(code), {code});
}

export function createGuardedPhotoV2StorageRuntime(
  options = {}
) {
  const {enabled, env, familyId, publicationBody} = options;

  if (
    enabled !== true ||
    !env?.DB ||
    !id(familyId) ||
    typeof publicationBody !== 'string'
  ) {
    deny('provider-runtime-disabled');
  }

  const runtime =
    createScopedPhotoV2StorageRuntime({...options,recoveryHistory:true});

  return Object.freeze({
    async execute(session, input) {
      if (
        session?.family_id !== familyId ||
        !id(session.user_id) ||
        !id(session.session_id) ||
        !id(input?.requestId) ||
        !roles.has(session.role)
      ) {
        deny('provider-runtime-scope');
      }

      if (!await verifyPhotoV2Schema(env.DB)) {
        deny('photo-v2-schema-not-ready');
      }

      return runtime.execute(session, input);
    }
  });
}
