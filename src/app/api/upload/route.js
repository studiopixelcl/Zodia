import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId } from '../../../lib/auth-edge';
import { getR2Bucket } from '../../../lib/cloudflare';

export const runtime = 'edge';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB (video / audio)

const ALLOWED_MIME_TYPES = new Set([
  'image/webp',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'video/webm',
  'video/mp4',
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/ogg',
]);

/**
 * POST /api/upload
 * Sube una imagen, audio o video optimizado a Cloudflare R2 con validación de tamaño y MIME.
 */
export async function POST(request) {
  try {
    const token = await getAuthUser(request);
    if (!token) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const userId = resolveUserId(token);
    const safeUserId = (userId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '_');
    const formData = await request.formData();
    const file = formData.get('file');
    const mediaType = formData.get('type') || 'photo'; // 'photo' | 'video' | 'audio'

    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'No se recibió ningún archivo válido.' }, { status: 400 });
    }

    const contentType = (file.type || (mediaType === 'video' ? 'video/webm' : (mediaType === 'audio' ? 'audio/webm' : 'image/webp'))).toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      return NextResponse.json({ error: 'Formato de archivo no permitido.' }, { status: 415 });
    }

    const isLargeMedia = contentType.startsWith('video/') || contentType.startsWith('audio/');
    const maxSize = isLargeMedia ? MAX_MEDIA_BYTES : MAX_PHOTO_BYTES;
    if (typeof file.size === 'number' && file.size > maxSize) {
      const maxMb = Math.round(maxSize / (1024 * 1024));
      return NextResponse.json({ error: `El archivo excede el límite máximo de ${maxMb} MB.` }, { status: 413 });
    }

    let ext = 'webp';
    let folder = 'photos';

    if (mediaType === 'video' || contentType.startsWith('video/')) {
      folder = 'videos';
      ext = contentType.includes('mp4') ? 'mp4' : 'webm';
    } else if (mediaType === 'audio' || contentType.startsWith('audio/')) {
      folder = 'audio';
      ext = contentType.includes('mp4') || contentType.includes('m4a') ? 'm4a' : (contentType.includes('ogg') ? 'ogg' : 'webm');
    } else if (contentType.includes('jpeg') || contentType.includes('jpg')) {
      ext = 'jpg';
    } else if (contentType.includes('png')) {
      ext = 'png';
    }

    const uniqueId = typeof crypto?.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).substring(2, 11);
    const fileKey = `${folder}/${safeUserId}/${Date.now()}_${uniqueId}.${ext}`;

    const bucket = await getR2Bucket();
    const fileBuffer = await file.arrayBuffer();

    if (bucket) {
      try {
        await bucket.put(fileKey, fileBuffer, {
          httpMetadata: {
            contentType,
            cacheControl: 'public, max-age=31536000, immutable'
          },
          customMetadata: {
            uploadedBy: safeUserId,
            mediaType,
            uploadedAt: new Date().toISOString()
          }
        });

        const publicUrl = `/zodia/api/media/${fileKey}`;
        return NextResponse.json({
          success: true,
          url: publicUrl,
          key: fileKey,
          storage: 'r2',
          size: file.size,
          type: contentType
        });
      } catch (r2Err) {
        console.warn('[Upload R2 Error] Fallback to base64:', r2Err.message);
      }
    }

    // Fallback para desarrollo local si R2 no está vinculado localmente
    const base64String = Buffer.from(fileBuffer).toString('base64');
    const fallbackUrl = `data:${contentType};base64,${base64String}`;

    return NextResponse.json({
      success: true,
      url: fallbackUrl,
      key: fileKey,
      storage: 'fallback_data_url',
      size: file.size,
      type: contentType
    });
  } catch (err) {
    console.error('[POST /api/upload] Error:', err);
    return NextResponse.json({ error: err.message || 'Error al procesar el archivo.' }, { status: 500 });
  }
}
