import React from 'react';
import { Eye, Trash2, X, Sparkles } from 'lucide-react';
import { getGlazeById } from '../data/glazes';
import { CeramicArtworkSnapshot } from '../types/ceramic';

interface CollectionDrawerProps {
  open: boolean;
  items: CeramicArtworkSnapshot[];
  onClose: () => void;
  onLoadArtwork: (item: CeramicArtworkSnapshot) => void;
  onDeleteArtwork: (id: string) => void;
}

export const CollectionDrawer: React.FC<CollectionDrawerProps> = ({
  open,
  items,
  onClose,
  onLoadArtwork,
  onDeleteArtwork,
}) => {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-label="我的典藏阁">
      <div className="collection-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <span className="panel-tag">私人瓷器博物阁</span>
            <h2>我的典藏阁 ({items.length})</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} title="关闭">
            <X size={16} />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="drawer-empty">
            <Sparkles size={26} />
            <p>尚无入藏瓷器</p>
            <small>
              完成拉坯、描青与柴窑烧制后，在第四幕点击「留存典藏展图」即可永久收入私人典藏阁。
            </small>
          </div>
        ) : (
          <div className="drawer-list">
            {items.map((item) => {
              const glaze = getGlazeById(item.glazeId);
              const dateStr = new Date(item.createdAt).toLocaleDateString('zh-CN', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <div key={item.id} className="collection-card">
                  <div className="collection-thumb">
                    {item.thumbnailDataUrl ? (
                      <img src={item.thumbnailDataUrl} alt={item.title} />
                    ) : (
                      <div
                        className="collection-thumb-fallback"
                        style={{ background: glaze.swatchGradient }}
                      />
                    )}
                    <span className="collection-seal-tag">{item.sealText}</span>
                  </div>
                  <div className="collection-body">
                    <strong>{item.title}</strong>
                    <div className="collection-meta">
                      <span>{glaze.name}</span>
                      <span>·</span>
                      <span>{Math.round(item.peakTemperature)}°C</span>
                    </div>
                    <small>{dateStr}</small>
                    <div className="collection-actions">
                      <button
                        type="button"
                        className="chip-btn is-active"
                        onClick={() => onLoadArtwork(item)}
                      >
                        <Eye size={13} />
                        <span>请出赏鉴</span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => onDeleteArtwork(item.id)}
                        title="移出典藏"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
