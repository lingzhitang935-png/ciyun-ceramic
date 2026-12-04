import { CeramicArtworkSnapshot, CeramicStorageAdapter } from '../types/ceramic';

const DB_NAME = 'ciyun_ceramic_museum_db';
const DB_VERSION = 1;
const STORE_NAME = 'artworks';
const FALLBACK_KEY = 'ciyun_ceramic_gallery_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * IndexedDB-backed personal ceramic museum storage (with localStorage fallback)
 * plus high-resolution museum placard PNG exporter with vermilion seal.
 */
export function createStorageAdapter(): CeramicStorageAdapter {
  return {
    async saveArtwork(snapshot: CeramicArtworkSnapshot) {
      try {
        const db = await openDatabase();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(snapshot);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
        return;
      } catch {
        // Fallback to localStorage if IndexedDB is blocked
        const existing = await this.listArtworks();
        const updated = [snapshot, ...existing.filter((item) => item.id !== snapshot.id)].slice(
          0,
          12
        );
        try {
          localStorage.setItem(FALLBACK_KEY, JSON.stringify(updated));
        } catch {
          // Ignore quota error
        }
      }
    },

    async listArtworks(): Promise<CeramicArtworkSnapshot[]> {
      try {
        const db = await openDatabase();
        const items = await new Promise<CeramicArtworkSnapshot[]>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).getAll();
          req.onsuccess = () => resolve((req.result as CeramicArtworkSnapshot[]) ?? []);
          req.onerror = () => reject(req.error);
        });
        db.close();
        return items.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      } catch {
        try {
          const raw = localStorage.getItem(FALLBACK_KEY);
          if (!raw) return [];
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      }
    },

    async deleteArtwork(id: string) {
      try {
        const db = await openDatabase();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
        return;
      } catch {
        const existing = await this.listArtworks();
        const filtered = existing.filter((item) => item.id !== id);
        try {
          localStorage.setItem(FALLBACK_KEY, JSON.stringify(filtered));
        } catch {
          // Ignore
        }
      }
    },

    exportSnapshotPng(canvas, meta) {
      const width = canvas.width;
      const height = canvas.height;
      const poster = document.createElement('canvas');
      poster.width = width;
      poster.height = height;
      const ctx = poster.getContext('2d');
      if (!ctx) return;

      // Draw WebGL frame
      ctx.drawImage(canvas, 0, 0, width, height);

      // Subtle dark museum vignette frame
      const pad = Math.round(Math.min(width, height) * 0.045);
      ctx.strokeStyle = 'rgba(216, 198, 165, 0.32)';
      ctx.lineWidth = Math.max(1, Math.round(width * 0.0014));
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

      // Bottom-left museum placard typography
      const fontSizeTitle = Math.max(22, Math.round(height * 0.036));
      const fontSizeMeta = Math.max(13, Math.round(height * 0.018));
      const leftX = pad * 1.55;
      const bottomY = height - pad * 1.55;

      ctx.fillStyle = 'rgba(244, 238, 227, 0.94)';
      ctx.font = `600 ${fontSizeTitle}px "Noto Serif SC", serif`;
      ctx.fillText(meta.title, leftX, bottomY - fontSizeMeta * 1.7);

      ctx.fillStyle = 'rgba(210, 196, 174, 0.8)';
      ctx.font = `400 ${fontSizeMeta}px "Noto Serif SC", serif`;
      ctx.fillText(
        `${meta.glazeName}  ·  柴窑窑温 ${Math.round(meta.peakTemp)}°C  ·  瓷韵非遗工坊`,
        leftX,
        bottomY
      );

      // Bottom-right vermilion seal
      const sealSize = Math.max(44, Math.round(height * 0.072));
      const sealX = width - pad * 1.55 - sealSize;
      const sealY = bottomY - sealSize + 6;
      ctx.fillStyle = '#a82522';
      ctx.fillRect(sealX, sealY, sealSize, sealSize);
      ctx.strokeStyle = '#f2ded8';
      ctx.lineWidth = 2;
      ctx.strokeRect(sealX + 4, sealY + 4, sealSize - 8, sealSize - 8);

      const chars = (meta.sealText || '丙午年制').slice(0, 4).split('');
      ctx.fillStyle = '#f7ede8';
      ctx.font = `700 ${Math.round(sealSize * 0.34)}px "Noto Serif SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (chars.length <= 2) {
        chars.forEach((c, idx) => {
          ctx.fillText(c, sealX + sealSize * 0.5, sealY + sealSize * (0.33 + idx * 0.36));
        });
      } else {
        const positions = [
          [0.68, 0.32],
          [0.68, 0.68],
          [0.32, 0.32],
          [0.32, 0.68],
        ];
        chars.forEach((c, idx) => {
          const [px, py] = positions[idx];
          ctx.fillText(c, sealX + sealSize * px, sealY + sealSize * py);
        });
      }

      const link = document.createElement('a');
      link.download = `瓷韵-${meta.glazeName}-${Date.now()}.png`;
      link.href = poster.toDataURL('image/png');
      link.click();
    },
  };
}
