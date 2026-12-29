import type { Response } from 'express';
import multer from 'multer';
import type { FileType } from '../generated/prisma/enums.ts';
import { invalid } from './httpError.ts';

export const MAX_RECORD_SIZE = 10 * 1024 * 1024;
export const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024;

type UploadType = Exclude<FileType, 'XLS'>;

const TYPES: Record<UploadType, { mimeType: string; extension: string; starts: number[] }> = {
  PDF: { mimeType: 'application/pdf', extension: 'pdf', starts: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  JPG: { mimeType: 'image/jpeg', extension: 'jpg', starts: [0xff, 0xd8, 0xff] },
  PNG: {
    mimeType: 'image/png',
    extension: 'png',
    starts: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
};

/** Files are held in memory until they are checked; nothing unchecked reaches the storage. */
export const recordUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RECORD_SIZE, files: 1, fields: 10, fieldSize: 10_000 },
});
export const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_SIZE, files: 6, fields: 30, fieldSize: 300_000 },
});

export interface CheckedFile {
  type: UploadType;
  mimeType: string;
  extension: string;
  name: string;
  content: Buffer;
}

/** The name without folders and control characters. Browsers send it as UTF-8, multer reads Latin-1. */
function cleanName(raw: string): string {
  const name = Buffer.from(raw, 'latin1').toString('utf8').split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  return (
    name
      .replace(/[\u0000-\u001f\u007f"]/g, '')
      .trim()
      .slice(-200) || 'file'
  );
}

/** Looks at the first bytes, because the name and type a browser sends can be anything. */
export function checkFile(file: Express.Multer.File, field = 'file'): CheckedFile {
  const name = cleanName(file.originalname);
  if (!file.size) throw invalid(`${name}: this file is empty.`, { [field]: 'This file is empty' });
  const type = (Object.keys(TYPES) as UploadType[]).find((key) =>
    TYPES[key].starts.every((byte, index) => file.buffer[index] === byte),
  );
  if (!type) {
    throw invalid(`${name}: use PDF, JPG, or PNG files.`, {
      [field]: 'Use a PDF, JPG or PNG file',
    });
  }
  const { mimeType, extension } = TYPES[type];
  return { type, mimeType, extension, name, content: file.buffer };
}

const MIME_OF: Record<string, string> = Object.fromEntries(
  Object.values(TYPES).map(({ extension, mimeType }) => [extension, mimeType]),
);

/** Sends a stored file. The type comes from our own key, never from what somebody uploaded. */
export function sendFile(
  res: Response,
  file: { content: Buffer; key: string; name: string; download?: boolean },
): void {
  const mimeType = MIME_OF[file.key.split('.').pop() ?? ''] ?? 'application/octet-stream';
  res.set({
    'Content-Type': mimeType,
    'Content-Disposition': `${file.download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  res.send(file.content);
}
