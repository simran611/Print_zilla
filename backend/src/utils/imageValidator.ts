import { AppError } from '../middleware/errorHandler.js';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ValidatedImageInfo {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  extension: 'png' | 'jpg' | 'webp';
  byteLength: number;
  width: number;
  height: number;
}

/**
 * Inspects binary magic bytes and container headers to verify that a buffer is
 * a real PNG, JPEG, or WebP image with positive pixel dimensions.
 */
export function validateImageBuffer(
  buffer: Buffer,
  declaredMimeType?: string
): ValidatedImageInfo {
  if (!Buffer.isBuffer(buffer) || buffer.byteLength < 24) {
    throw new AppError('Image payload is empty or corrupt', 400, 'INVALID_IMAGE_CONTENT');
  }
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new AppError(
      `Image exceeds maximum allowed size of ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB`,
      400,
      'IMAGE_TOO_LARGE'
    );
  }

  let detected: ValidatedImageInfo | null = null;

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a &&
    buffer.toString('ascii', 12, 16) === 'IHDR'
  ) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (width > 0 && height > 0) {
      detected = {
        mimeType: 'image/png',
        extension: 'png',
        byteLength: buffer.byteLength,
        width,
        height,
      };
    }
  }

  if (!detected && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    let offset = 2;
    let width = 0;
    let height = 0;
    while (offset + 4 < buffer.byteLength) {
      if (buffer[offset] !== 0xff) break;
      const marker = buffer[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) continue;
      if (marker >= 0xd0 && marker <= 0xd7) continue;
      if (offset + 2 > buffer.byteLength) break;
      const segLen = buffer.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buffer.byteLength) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && segLen >= 7) {
        height = buffer.readUInt16BE(offset + 3);
        width = buffer.readUInt16BE(offset + 5);
        break;
      }
      offset += segLen;
    }
    if (width > 0 && height > 0) {
      detected = {
        mimeType: 'image/jpeg',
        extension: 'jpg',
        byteLength: buffer.byteLength,
        width,
        height,
      };
    }
  }

  if (
    !detected &&
    buffer.byteLength >= 30 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunk = buffer.toString('ascii', 12, 16);
    let width = 1;
    let height = 1;
    if (chunk === 'VP8X' && buffer.byteLength >= 30) {
      width = 1 + buffer.readUIntLE(24, 3);
      height = 1 + buffer.readUIntLE(27, 3);
    } else if (chunk === 'VP8L' && buffer.byteLength >= 25) {
      const bits = buffer.readUInt32LE(21);
      width = (bits & 0x3fff) + 1;
      height = ((bits >> 14) & 0x3fff) + 1;
    }
    if (width > 0 && height > 0) {
      detected = {
        mimeType: 'image/webp',
        extension: 'webp',
        byteLength: buffer.byteLength,
        width,
        height,
      };
    }
  }

  if (!detected) {
    throw new AppError(
      'Unsupported or corrupt image file. Only valid PNG, JPEG, or WebP images are accepted.',
      400,
      'INVALID_IMAGE_FORMAT'
    );
  }

  if (declaredMimeType) {
    const normalizedDeclared = declaredMimeType
      .toLowerCase()
      .trim()
      .replace('image/jpg', 'image/jpeg');
    if (normalizedDeclared.startsWith('image/') && normalizedDeclared !== detected.mimeType) {
      throw new AppError(
        `Declared Content-Type (${declaredMimeType}) does not match actual image bytes (${detected.mimeType}).`,
        400,
        'IMAGE_MIME_MISMATCH'
      );
    }
  }

  return detected;
}
