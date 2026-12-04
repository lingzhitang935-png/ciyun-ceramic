import React, { useState } from 'react';
import { ArrowRight, Eraser, Orbit, Paintbrush, RefreshCw, Stamp } from 'lucide-react';
import { PIGMENTS } from '../data/glazes';
import { MOTIF_BANDS, MOTIFS } from '../data/motifs';
import { MotifBand, MotifId, PaintSettings } from '../types/ceramic';

interface PaintPanelProps {
  settings: PaintSettings;
  onChange: (next: PaintSettings) => void;
  onStampMotif: (motifId: MotifId, band: MotifBand) => void;
  onClearPaint: () => void;
  onNextAct: () => void;
}

export const PaintPanel: React.FC<PaintPanelProps> = ({
  settings,
  onChange,
  onStampMotif,
  onClearPaint,
  onNextAct,
}) => {
  const [selectedBand, setSelectedBand] = useState<MotifBand>('belly');

  return (
    <aside className="craft-panel">
      <div className="panel-header">
        <span className="panel-tag">第二幕 · 素坯描青</span>
        <h2>料分五色 · 笔走龙蛇</h2>
        <p>
          生料在素坯上呈雅致灰蓝，待入窑 1280℃ 还原烧制后，方显翠艳青花本色。
        </p>
      </div>

      <section className="panel-section">
        <div className="section-label">操作模式</div>
        <div className="segmented-grid cols-2">
          <button
            type="button"
            className={`seg-btn ${!settings.orbitMode ? 'is-active' : ''}`}
            onClick={() => onChange({ ...settings, orbitMode: false })}
          >
            <Paintbrush size={14} />
            <span>提笔绘瓷</span>
          </button>
          <button
            type="button"
            className={`seg-btn ${settings.orbitMode ? 'is-active' : ''}`}
            onClick={() => onChange({ ...settings, orbitMode: true })}
          >
            <Orbit size={14} />
            <span>旋转视角</span>
          </button>
        </div>

        <label className="toggle-row">
          <input
            type="checkbox"
            checked={settings.wheelSpinPaint}
            onChange={(e) => onChange({ ...settings, wheelSpinPaint: e.target.checked })}
          />
          <RefreshCw size={14} />
          <span>转盘旋画（按住画笔不动即可描出齐整弦纹环线）</span>
        </label>
      </section>

      <section className="panel-section">
        <div className="section-label">天然矿料</div>
        <div className="pigment-grid">
          {PIGMENTS.map((pig) => {
            const isActive = settings.pigment === pig.id;
            return (
              <button
                key={pig.id}
                type="button"
                className={`pigment-card ${isActive ? 'is-active' : ''}`}
                onClick={() =>
                  onChange({ ...settings, pigment: pig.id, orbitMode: false })
                }
              >
                <span
                  className="pigment-dot"
                  style={{ background: pig.swatchColor }}
                />
                <span className="pigment-meta">
                  <strong>{pig.name}</strong>
                  <small>{pig.sublabel}</small>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-row">
          <span className="section-label">笔锋粗细</span>
          <span className="section-value">{settings.brushSize} px</span>
        </div>
        <input
          type="range"
          min={4}
          max={36}
          step={1}
          value={settings.brushSize}
          onChange={(e) =>
            onChange({ ...settings, brushSize: parseInt(e.target.value, 10) })
          }
          className="museum-slider"
        />

        <div className="section-row" style={{ marginTop: 10 }}>
          <span className="section-label">料水浓淡</span>
          <span className="section-value">
            {settings.wetness < 0.35
              ? '淡渲染'
              : settings.wetness < 0.7
              ? '中料温润'
              : '浓料铁锈斑'}
          </span>
        </div>
        <input
          type="range"
          min={0.15}
          max={1}
          step={0.05}
          value={settings.wetness}
          onChange={(e) =>
            onChange({ ...settings, wetness: parseFloat(e.target.value) })
          }
          className="museum-slider"
        />
      </section>

      <section className="panel-section">
        <div className="section-row">
          <span className="section-label">
            <Stamp size={13} style={{ marginRight: 5, verticalAlign: -2 }} />
            非遗传统环带纹样
          </span>
          <div className="band-tabs">
            {MOTIF_BANDS.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`mini-tab ${selectedBand === b.id ? 'is-active' : ''}`}
                onClick={() => setSelectedBand(b.id)}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
        <div className="motif-grid">
          {MOTIFS.map((m) => (
            <button
              key={m.id}
              type="button"
              className="motif-btn"
              onClick={() => onStampMotif(m.id, selectedBand)}
            >
              <strong>{m.name}</strong>
              <small>{m.subtitle}</small>
            </button>
          ))}
        </div>
      </section>

      <div className="panel-footer">
        <button type="button" className="btn-secondary" onClick={onClearPaint}>
          <Eraser size={15} />
          <span>洗净素坯</span>
        </button>
        <button type="button" className="btn-primary" onClick={onNextAct}>
          <span>施釉入窑</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </aside>
  );
};
