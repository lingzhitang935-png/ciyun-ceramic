import React from 'react';
import {
  Camera,
  FlipVertical2,
  RotateCw,
  Sparkles,
  Sun,
  Flame,
  Moon,
  PlusCircle,
} from 'lucide-react';
import { getGlazeById } from '../data/glazes';
import { GallerySettings, GlazeId, LightingPresetId } from '../types/ceramic';

interface GalleryPanelProps {
  glazeId: GlazeId;
  peakTemperature: number;
  settings: GallerySettings;
  onChange: (next: GallerySettings) => void;
  onReplayCrackle: () => void;
  onExportPng: () => void;
  onCreateNew: () => void;
}

const LIGHTINGS: Array<{ id: LightingPresetId; name: string; icon: React.ReactNode }> = [
  { id: 'museum', name: '展馆追光', icon: <Moon size={14} /> },
  { id: 'daylight', name: '天光清影', icon: <Sun size={14} /> },
  { id: 'candle', name: '暖烛夜赏', icon: <Flame size={14} /> },
];

export const GalleryPanel: React.FC<GalleryPanelProps> = ({
  glazeId,
  peakTemperature,
  settings,
  onChange,
  onReplayCrackle,
  onExportPng,
  onCreateNew,
}) => {
  const glaze = getGlazeById(glazeId);

  return (
    <aside className="craft-panel">
      <div className="panel-header">
        <span className="panel-tag">第四幕 · 开窑听瓷</span>
        <h2>{glaze.name} · 器成天籁</h2>
        <p>
          拖拽可 360° 旋转赏玩，滚轮缩放细观釉面玉光，轻点瓷身可触发听瓷共鸣。
        </p>
      </div>

      <section className="panel-section placard-card">
        <div className="placard-row">
          <span>釉色品名</span>
          <strong>{glaze.name}</strong>
        </div>
        <div className="placard-row">
          <span>窑口渊源</span>
          <strong>{glaze.origin}</strong>
        </div>
        <div className="placard-row">
          <span>巅峰窑温</span>
          <strong>{Math.round(Math.max(peakTemperature, glaze.targetTemp))} °C</strong>
        </div>
        {glaze.hasCrackle && (
          <div className="placard-row">
            <span>开片冰裂</span>
            <strong>{Math.round(settings.crackleProgress * 100)}%</strong>
          </div>
        )}
      </section>

      <section className="panel-section">
        <div className="section-label">展陈光影</div>
        <div className="segmented-grid cols-3">
          {LIGHTINGS.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`seg-btn ${settings.lighting === l.id ? 'is-active' : ''}`}
              onClick={() => onChange({ ...settings, lighting: l.id })}
            >
              {l.icon}
              <span>{l.name}</span>
            </button>
          ))}
        </div>

        <div className="action-chip-row">
          <button
            type="button"
            className={`chip-btn ${settings.autoRotate ? 'is-active' : ''}`}
            onClick={() =>
              onChange({ ...settings, autoRotate: !settings.autoRotate, inspectBase: false })
            }
          >
            <RotateCw size={14} />
            <span>展台缓转</span>
          </button>

          <button
            type="button"
            className={`chip-btn ${settings.inspectBase ? 'is-active' : ''}`}
            onClick={() =>
              onChange({ ...settings, inspectBase: !settings.inspectBase })
            }
          >
            <FlipVertical2 size={14} />
            <span>{settings.inspectBase ? '回正器身' : '翻转观底款'}</span>
          </button>

          {glaze.hasCrackle && (
            <button type="button" className="chip-btn" onClick={onReplayCrackle}>
              <Sparkles size={14} />
              <span>重演开片</span>
            </button>
          )}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-row">
          <span className="section-label">圈足朱红底款印章（最多4字）</span>
        </div>
        <div className="seal-input-row">
          <input
            type="text"
            maxLength={4}
            value={settings.sealText}
            onChange={(e) => onChange({ ...settings, sealText: e.target.value })}
            placeholder="如：丙午年制"
            className="museum-input"
          />
          <div className="mini-seal-preview" title="底款预览">
            {(settings.sealText || '丙午年制').slice(0, 4)}
          </div>
        </div>
        <div className="micro-hint">
          点击上方「翻转观底款」，可在 3D 瓷器露胎圈足底部细赏专属落款。
        </div>
      </section>

      <div className="panel-footer vertical">
        <button type="button" className="btn-primary full-width" onClick={onExportPng}>
          <Camera size={16} />
          <span>留存典藏展图 (PNG)</span>
        </button>
        <button type="button" className="btn-secondary full-width" onClick={onCreateNew}>
          <PlusCircle size={15} />
          <span>再开新窑 · 另造一器</span>
        </button>
      </div>
    </aside>
  );
};
