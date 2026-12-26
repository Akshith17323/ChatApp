import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { fileApi } from '../../api/fileApi';

export function useWebImageCache(messages) {
  const [webImageUris, setWebImageUris] = useState({});
  const inFlightFileIdsRef = useRef(new Set());

  // On web, resolve protected attachments through authenticated API base64
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const fileIdsToFetch = messages
      .filter(
        (m) =>
          m.fileId &&
          !m.imageInfo &&
          !m.localImageUri &&
          (m.file?.kind === 'IMAGE' ||
            (!m.file?.kind && (!m.file?.mimeType || m.file?.mimeType.startsWith('image/')))) &&
          !webImageUris[m.fileId] &&
          !inFlightFileIdsRef.current.has(m.fileId)
      )
      .map((m) => m.fileId);

    if (fileIdsToFetch.length === 0) return;

    let cancelled = false;
    for (const fileId of fileIdsToFetch) {
      inFlightFileIdsRef.current.add(fileId);
      fileApi
        .getFile(fileId)
        .then((file) => {
          if (!cancelled && file?.data) {
            const mime = file.mimeType || 'image/jpeg';
            const uri = file.data.startsWith('data:')
              ? file.data
              : `data:${mime};base64,${file.data}`;
            setWebImageUris((prev) => ({ ...prev, [fileId]: uri }));
          }
        })
        .catch(() => {})
        .finally(() => {
          inFlightFileIdsRef.current.delete(fileId);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [messages, webImageUris]);

  return webImageUris;
}
