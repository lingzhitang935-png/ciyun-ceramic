import React from 'react';
import { Archive, Undo2, Redo2, Volume2, VolumeX } from 'lucide-react';
import { CraftAct } from '../types/ceramic';

interface TopNavProps {
  act: CraftAct;
  onSelectAct: (act: CraftAct) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  muted: boolean;
  onToggleMute: () => void;
  collectionCount: number;
  onOpenCollection: () => void;
}

const STEPS: Array<{ id: CraftAct; index: string; label: string; sub: string }> = [
  { id: 'sculpt', index: '壹', label: '拉坯', sub: '泥随指转' },
  { id: 'paint', index: '贰', label: '描青', sub: '素坯运笔' },
  { id: 'kiln', index: '叁', label: '窑变', sub: '烈火淬玉' },
  { id: 'gallery', index: '肆', label: '成器', sub: '开窑赏鉴' },
];

export const TopNav: React.FC<TopNavProps> = ({
  act,
  onSelectAct,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  muted,
  onToggleMute,
  collectionCount,
  onOpenCollection,
}) => {
  return (
    <header className="top-nav">
      <div className="brand-block">
        <div className="brand-seal" aria-hidden="true">
          瓷
        </div>
        <div className="brand-text">
          <h1>瓷韵 · 一窑天青</h1>
          <span className="brand-sub">非物质文化遗产 · 景德镇制瓷技艺交互展</span>
        </div>
      </div>

      <nav className="act-stepper" aria-label="制瓷工艺阶段">
        {STEPS.map((step, idx) => {
          const isActive = step.id === act;
          return (
            <React.Fragment key={step.id}>
              <button
                type="button"
                className={`step-pill ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectAct(step.id)}
              >
                <span className="step-numeral">{step.index}</span>
                <span className="step-meta">
                  <strong>{step.label}</strong>
                  <small>{step.sub}</small>
                </span>
              </button>
              {idx < STEPS.length - 1 && <span className="step-divider" aria-hidden="true" />}
            </React.Fragment>
          );
        })}
      </nav>

      <div className="nav-actions">
        <button
          type="button"
          className="collection-nav-btn"
          onClick={onOpenCollection}
          title="打开我的典藏阁"
        >
          <Archive size={15} />
          <span>典藏阁</span>
          {collectionCount > 0 && <em className="count-badge">{collectionCount}</em>}
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onUndo}
          disabled={!canUndo}
          title="撤销 (Ctrl+Z)"
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onRedo}
          disabled={!canRedo}
          title="重做 (Ctrl+Y)"
        >
          <Redo2 size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleMute}
          title={muted ? '开启沉浸音效' : '静音'}
        >
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
      </div>
    </header>
  );
};
