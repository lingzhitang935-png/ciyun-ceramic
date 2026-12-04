import React from 'react';
import { DoorClosed, Eye, Flame, Sparkles, Trees, Wind } from 'lucide-react';
import { GLAZES, getGlazeById } from '../data/glazes';
import { GlazeId, KilnAtmosphere, KilnState } from '../types/ceramic';

interface KilnPanelProps {
  glazeId: GlazeId;
  onSelectGlaze: (id: GlazeId) => void;
  kilnState: KilnState;
  onSealKilnAndStart: () => void;
  onAddPineLog: () => void;
  onStokeStart: () => void;
  onStokeEnd: () => void;
  onSetAtmosphere: (atm: KilnAtmosphere) => void;
  onInspectFireCheck: () => void;
  onToggleAutoFire: () => void;
  onOpenKiln: () => void;
}

function getFlameSwatchColor(temp: number): string {
  if (temp < 450) return '#7d2010';
  if (temp < 780) return '#c83412';
  if (temp < 1050) return '#f07120';
  if (temp < 1230) return '#ffbd4a';
  return '#fff0c2';
}

export const KilnPanel: React.FC<KilnPanelProps> = ({
  glazeId,
  onSelectGlaze,
  kilnState,
  onSealKilnAndStart,
  onAddPineLog,
  onStokeStart,
  onStokeEnd,
  onSetAtmosphere,
  onInspectFireCheck,
  onToggleAutoFire,
  onOpenKiln,
}) => {
  const activeGlaze = getGlazeById(glazeId);
  const tempPct = Math.min(100, Math.max(0, ((kilnState.temperature - 25) / 1300) * 100));
  const maturityPct = Math.round(kilnState.maturity * 100);
  const flameColor = getFlameSwatchColor(kilnState.temperature);
  const isGlazeStep = kilnState.step === 'glaze';

  return (
    <aside className="craft-panel">
      <div className="panel-header">
        <span className="panel-tag">
          第三幕 · 景德镇传统柴窑（镇窑）
        </span>
        <h2>{isGlazeStep ? '荡釉装匣 · 满窑封门' : '松柴烈焰 · 把桩司火'}</h2>
        <p>
          {isGlazeStep
            ? '传统柴窑须先施釉并装入粗陶「匣钵」码垛隔灰，砌砖封门后方能点火烧制。'
            : `投入马尾松柴并调控风口，以「观火色、钩火照」古法烧至 ${activeGlaze.targetTemp}°C 玻化成玉。`}
        </p>
      </div>

      {isGlazeStep ? (
        <>
          <section className="panel-section">
            <div className="section-label">择定传世名釉</div>
            <div className="glaze-list">
              {GLAZES.map((g) => {
                const isActive = g.id === glazeId;
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`glaze-card ${isActive ? 'is-active' : ''}`}
                    onClick={() => onSelectGlaze(g.id)}
                  >
                    <span
                      className="glaze-swatch"
                      style={{ background: g.swatchGradient }}
                    />
                    <span className="glaze-info">
                      <strong>
                        {g.name}
                        {g.hasCrackle && <em className="badge-crackle">开片</em>}
                      </strong>
                      <small>{g.origin}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="poem-quote">
              「{activeGlaze.poem}」
              <div className="poem-desc">{activeGlaze.description}</div>
            </div>
          </section>

          <section className="panel-section heritage-note">
            <strong>古窑小札 · 匣钵与马尾松柴</strong>
            <p>
              两侧叠摞的粗陶圆筒名为「匣钵」，可阻隔松柴飞灰落脏釉面；景德镇镇窑专烧油脂丰盈的马尾松柴，火焰绵长清净，方能烧出如玉光泽。
            </p>
          </section>

          <div className="panel-footer">
            <button
              type="button"
              className="btn-primary full-width pulse-ready"
              onClick={onSealKilnAndStart}
            >
              <DoorClosed size={16} />
              <span>装匣封门 · 点火起烧</span>
            </button>
          </div>
        </>
      ) : (
        <>
          <section className="panel-section kiln-telemetry">
            <div className="telemetry-top">
              <div>
                <div className="section-label">窑膛火候（把桩观火）</div>
                <div className="temp-readout">
                  {Math.round(kilnState.temperature)}
                  <span>°C</span>
                </div>
              </div>
              <div className="flame-reading">
                <span
                  className="flame-orb"
                  style={{
                    background: flameColor,
                    boxShadow: `0 0 12px ${flameColor}`,
                  }}
                />
                <div>
                  <strong>{kilnState.flameColorName}</strong>
                  <small>{kilnState.phaseName}</small>
                </div>
              </div>
            </div>

            <div className="meter-track">
              <div
                className="meter-fill temp-fill"
                style={{ width: `${tempPct}%` }}
              />
              <div
                className="target-marker"
                style={{
                  left: `${Math.min(98, ((activeGlaze.targetTemp - 25) / 1300) * 100)}%`,
                }}
                title={`成瓷目标温区 ${activeGlaze.targetTemp}°C`}
              />
            </div>

            <div className="section-row" style={{ marginTop: 10 }}>
              <span className="section-label">釉面玻化烧结</span>
              <span className="section-value">
                {maturityPct}% · 已投松柴 {kilnState.pineLogsAdded} 把
              </span>
            </div>
            <div className="meter-track thin">
              <div
                className="meter-fill maturity-fill"
                style={{ width: `${maturityPct}%` }}
              />
            </div>
          </section>

          <section className="panel-section">
            <div className="section-label">窑炉气氛（风口调控）</div>
            <div className="segmented-grid cols-2">
              <button
                type="button"
                className={`seg-btn ${kilnState.atmosphere === 'oxidizing' ? 'is-active' : ''}`}
                onClick={() => onSetAtmosphere('oxidizing')}
              >
                <span>氧化焰（前段素烧）</span>
              </button>
              <button
                type="button"
                className={`seg-btn ${kilnState.atmosphere === 'reducing' ? 'is-active' : ''}`}
                onClick={() => onSetAtmosphere('reducing')}
              >
                <span>还原焰（高温显色）</span>
              </button>
            </div>
            <div className="micro-hint">
              {kilnState.temperature < 950
                ? '950°C 前宜用「氧化焰」排碳排湿；升温至高温段后可切「还原焰」促青花与天青发色。'
                : kilnState.atmosphere === 'reducing'
                ? '正处高温「还原焰」，铁铜钴元素发色纯正，玻化加速！'
                : '窑温已过 950°C，建议切入「还原焰」以获最佳古窑釉色。'}
            </div>
          </section>

          <section className="panel-section">
            <div className="kiln-controls">
              <button
                type="button"
                className="wood-btn"
                onClick={onAddPineLog}
              >
                <Trees size={16} />
                <span>投入一把马尾松柴（火星骤升）</span>
              </button>

              <button
                type="button"
                className={`bellows-btn ${kilnState.isStoking ? 'is-stoking' : ''}`}
                onPointerDown={onStokeStart}
                onPointerUp={onStokeEnd}
                onPointerLeave={onStokeEnd}
                onPointerCancel={onStokeEnd}
              >
                <Wind size={17} />
                <span>按住拉动风箱 · 持续催火</span>
              </button>

              <div className="segmented-grid cols-2">
                <button
                  type="button"
                  className="btn-secondary compact"
                  onClick={onInspectFireCheck}
                >
                  <Eye size={14} />
                  <span>钩取火照验釉</span>
                </button>
                <button
                  type="button"
                  className={`btn-secondary compact ${kilnState.autoFiring ? 'is-active' : ''}`}
                  onClick={onToggleAutoFire}
                >
                  <Flame size={14} />
                  <span>{kilnState.autoFiring ? '暂停代司火' : '把桩代司火'}</span>
                </button>
              </div>
            </div>

            {kilnState.fireCheckNote && (
              <div className="fire-check-box">
                <strong>【火照验釉】</strong>
                {kilnState.fireCheckNote}
              </div>
            )}
          </section>

          <div className="panel-footer">
            <button
              type="button"
              className={`btn-primary full-width ${kilnState.isFired ? 'pulse-ready' : ''}`}
              onClick={onOpenKiln}
            >
              <Sparkles size={16} />
              <span>
                {kilnState.isFired ? '炉火纯青 · 熄火开窑' : '提前开窑观器'}
              </span>
            </button>
          </div>
        </>
      )}
    </aside>
  );
};
