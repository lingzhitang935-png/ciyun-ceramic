import React from 'react';
import { ArrowRight, RotateCcw, Sparkles } from 'lucide-react';
import { VESSEL_PRESETS } from '../data/presets';
import { SculptTool, VesselPreset } from '../types/ceramic';

interface SculptPanelProps {
  sculptTool: SculptTool;
  onSculptToolChange: (tool: SculptTool) => void;
  wheelSpeed: number;
  onWheelSpeedChange: (speed: number) => void;
  activeGuideId: string | null;
  onSelectGuide: (preset: VesselPreset | null) => void;
  onApplyPreset: (preset: VesselPreset) => void;
  onResetClay: () => void;
  onNextAct: () => void;
}

const TOOLS: Array<{ id: SculptTool; name: string; hint: string }> = [
  { id: 'shape', name: '推拉塑形', hint: '左右推拉坯壁定轮廓' },
  { id: 'height', name: '提拔增高', hint: '上下拖拽调器身高度' },
  { id: 'smooth', name: '利坯修光', hint: '轻抚坯体抚平起伏' },
];

export const SculptPanel: React.FC<SculptPanelProps> = ({
  sculptTool,
  onSculptToolChange,
  wheelSpeed,
  onWheelSpeedChange,
  activeGuideId,
  onSelectGuide,
  onApplyPreset,
  onResetClay,
  onNextAct,
}) => {
  const activePreset = VESSEL_PRESETS.find((p) => p.id === activeGuideId) ?? null;

  return (
    <aside className="craft-panel">
      <div className="panel-header">
        <span className="panel-tag">第一幕 · 拉坯利坯</span>
        <h2>手随泥走 · 塑形定骨</h2>
        <p>在旋转陶泥两侧按住左右推拉，即可实时拉出独一无二的瓷器轮廓。</p>
      </div>

      <section className="panel-section">
        <div className="section-label">拉坯手法</div>
        <div className="segmented-grid cols-3">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`seg-btn ${sculptTool === t.id ? 'is-active' : ''}`}
              onClick={() => onSculptToolChange(t.id)}
            >
              <span>{t.name}</span>
            </button>
          ))}
        </div>
        <div className="micro-hint">
          {TOOLS.find((t) => t.id === sculptTool)?.hint}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-row">
          <span className="section-label">陶轮转速</span>
          <span className="section-value">{wheelSpeed.toFixed(1)} rad/s</span>
        </div>
        <input
          type="range"
          min={0}
          max={4.5}
          step={0.1}
          value={wheelSpeed}
          onChange={(e) => onWheelSpeedChange(parseFloat(e.target.value))}
          className="museum-slider"
        />
      </section>

      <section className="panel-section">
        <div className="section-row">
          <span className="section-label">古器范型参考线</span>
          {activeGuideId && (
            <button
              type="button"
              className="text-link"
              onClick={() => onSelectGuide(null)}
            >
              隐藏参考
            </button>
          )}
        </div>
        <div className="preset-list">
          {VESSEL_PRESETS.map((preset) => {
            const isSelected = activeGuideId === preset.id;
            return (
              <div
                key={preset.id}
                className={`preset-card ${isSelected ? 'is-active' : ''}`}
              >
                <button
                  type="button"
                  className="preset-main"
                  onClick={() => onSelectGuide(isSelected ? null : preset)}
                >
                  <div className="preset-title-row">
                    <strong>{preset.name}</strong>
                    <span>{preset.dynasty}</span>
                  </div>
                  <small>{preset.subtitle}</small>
                </button>
                <button
                  type="button"
                  className="preset-apply-btn"
                  onClick={() => onApplyPreset(preset)}
                  title={`直接塑为${preset.name}`}
                >
                  <Sparkles size={13} />
                  <span>贴合</span>
                </button>
              </div>
            );
          })}
        </div>
        {activePreset && (
          <div className="info-note">{activePreset.description}</div>
        )}
      </section>

      <div className="panel-footer">
        <button type="button" className="btn-secondary" onClick={onResetClay}>
          <RotateCcw size={15} />
          <span>重揉泥坯</span>
        </button>
        <button type="button" className="btn-primary" onClick={onNextAct}>
          <span>晾坯描青</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </aside>
  );
};
