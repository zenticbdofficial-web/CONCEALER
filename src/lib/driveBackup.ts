import type { LocalStoreState } from './localStore';
import { parseBackupJson } from './localStore';

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}

export class DriveAuthError extends Error {
  constructor(message = 'Your Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

function makeBackupFilename(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `Shaj-Kotha-Backup-${y}-${m}-${d}-${hh}${mm}.json`;
}

async function ensureOk(res: Response, fallbackMessage: string): Promise<Response> {
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let detail = fallbackMessage;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) {
        detail = body.error.message;
      }
    } catch {
      // Keep fallback message.
    }
    throw new Error(detail);
  }
  return res;
}

export async function listDriveBackups(
  accessToken: string
): Promise<DriveBackupFile[]> {
  const query = encodeURIComponent(
    "name contains 'Shaj-Kotha-Backup' and trashed = false and mimeType = 'application/json'"
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,size)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=25`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await ensureOk(res, 'Could not list Google Drive backups.');

  const data = (await res.json()) as { files?: DriveBackupFile[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function createDriveBackup(
  accessToken: string,
  state: LocalStoreState,
  customName?: string
): Promise<DriveBackupFile> {
  const filename = customName?.trim()
    ? customName.trim().endsWith('.json')
      ? customName.trim()
      : `${customName.trim()}.json`
    : makeBackupFilename();

  const metadata = {
    name: filename,
    mimeType: 'application/json',
    description: 'Shaj Kotha – Order Sheets backup file',
    appProperties: {
      app: 'shaj-kotha',
    },
  };

  const boundary = `sk_boundary_${Date.now()}`;
  const content = JSON.stringify(state, null, 2);
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  await ensureOk(res, 'Could not save backup to Google Drive.');
  return (await res.json()) as DriveBackupFile;
}

export async function overwriteDriveBackup(
  accessToken: string,
  fileId: string,
  state: LocalStoreState
): Promise<DriveBackupFile> {
  const res = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,modifiedTime,size`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(state, null, 2),
    }
  );
  await ensureOk(res, 'Could not update Google Drive backup.');
  return (await res.json()) as DriveBackupFile;
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string
): Promise<LocalStoreState> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  await ensureOk(res, 'Could not download backup from Google Drive.');
  const text = await res.text();
  const parsed = parseBackupJson(text);
  if (!parsed) {
    throw new Error('The selected Drive file is not a valid Shaj Kotha backup.');
  }
  return parsed;
}

export async function deleteDriveBackup(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  await ensureOk(res, 'Could not delete Google Drive backup.');
}
