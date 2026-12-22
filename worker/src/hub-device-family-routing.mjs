// JN-V8-008C2-04AB.1: family-scoped Drive routing.
// Construct only after authenticating the request and resolving its effective family.
// Account selection is for new reservations; reads/retries always supply the pinned account.
const ID = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const accountId = value => value === null || ID(value);

export function createDeviceFamilyRouting({
  familyId, selectAccount, getConnection, getToken, getFolder, allowAccount
}) {
  if (!ID(familyId) || ![selectAccount, getConnection, getToken, getFolder, allowAccount].every(fn => typeof fn === 'function')) {
    throw new Error('Invalid family Drive routing dependencies');
  }
  const allowed = async (family, account) =>
    family === familyId && accountId(account) && await allowAccount(family, account) === true;

  async function selectDriveAccount(family, totalBytes) {
    if (family !== familyId) return undefined;
    const account = await selectAccount(family, totalBytes);
    return await allowed(family, account) ? account : undefined;
  }

  async function resolveTarget(family, account) {
    if (!await allowed(family, account)) return null;
    // Never substitute the active account, even if the pinned account is disconnected.
    const connection = await getConnection(family, account);
    if (!connection || connection.family_id !== family ||
        (account === null ? connection.id != null : connection.id !== account) ||
        !ID(connection.root_folder_id) || !connection.refresh_token_encrypted) return null;

    const folder = await getFolder(family, account, connection.root_folder_id);
    if (!folder || folder.family_id !== family || folder.drive_account_id !== account ||
        folder.root_folder_id !== connection.root_folder_id ||
        folder.state !== 'ready' || !ID(folder.folder_id) ||
        folder.folder_id === connection.root_folder_id) return null;

    const token = await getToken(family, account);
    if (typeof token !== 'string' || !token.trim()) return null;
    return {
      drive_account_id: account,
      root_folder_id: connection.root_folder_id,
      folder_id: folder.folder_id,
      token
    };
  }

  return {selectDriveAccount, resolveTarget};
}
