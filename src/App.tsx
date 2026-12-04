import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Flame, SlidersHorizontal, Trees } from 'lucide-react';
import { CollectionDrawer } from './components/CollectionDrawer';
import { GalleryPanel } from './components/GalleryPanel';
import { KilnPanel } from './components/KilnPanel';
import { PaintPanel } from './components/PaintPanel';
import { SculptPanel } from './components/SculptPanel';
import { TopNav } from './components/TopNav';
import { getGlazeById } from './data/glazes';
import { cloneProfile, INITIAL_CLAY_PROFILE, VESSEL_PRESETS } from './data/presets';
import { createDefaultAudioAdapter } from './engine/audioAdapter';
import { createHistoryAdapter } from './engine/historyAdapter';
import { createStorageAdapter } from './engine/storageAdapter';
import {
  CeramicArtworkSnapshot,
  CeramicProfile,
  CraftAct,
  GallerySettings,
  GlazeId,
  KilnAtmosphere,
  KilnState,
  MotifBand,
  MotifId,
  PaintSettings,
  SculptTool,
  VesselPreset,
} from './types/ceramic';
import { CeramicStage, CeramicStageHandle } from './visuals/CeramicStage';

function getKilnPhaseName(temp: number): string {
  if (temp < 420) return '溜火烘干';
  if (temp < 920) return '紧火氧化';
  if (temp < 1200) return '强火还原';
  return '满火窑变';
}

function getFlameColorName(temp: number): string {
  if (temp < 450) return '暗红微焰';
  if (temp < 780) return '樱红明焰';
  if (temp < 1050) return '橘红炽焰';
  if (temp < 1230) return '明黄强焰';
  return '炉火纯青';
}

const ACT_POETRY: Record<CraftAct, { vertical: string; hint: string }> = {
  sculpt: {
    vertical: '古坯房内 · 泥随指转',
    hint: '身处景德镇古坯房 · 在泥坯两侧按住左右推拉塑形 · 右键或空白处旋转视角',
  },
  paint: {
    vertical: '青花画堂 · 料分五色',
    hint: '在素坯表面直接提笔勾绘 · 开启「转盘旋画」可轻松绘制齐整弦纹环线',
  },
  kiln: {
    vertical: '镇窑柴火 · 匣钵护玉',
    hint: '身临传统耐火砖柴窑窑膛 · 装匣封门后投松柴、控风口、钩火照，亲历 1280℃ 窑变',
  },
  gallery: {
    vertical: '开窑雅室 · 玉润冰清',
    hint: '360° 拖拽赏玩 · 滚轮放大细观冰裂釉光 · 可翻转查看圈足朱红底款',
  },
};

export const App: React.FC = () => {
  const stageRef = useRef<CeramicStageHandle | null>(null);

  // Clean collaboration engine adapters (ready for Codex Phase 2 drop-in upgrades)
  const audioAdapter = useMemo(() => createDefaultAudioAdapter(), []);
  const historyAdapter = useMemo(() => createHistoryAdapter(), []);
  const storageAdapter = useMemo(() => createStorageAdapter(), []);

  useEffect(() => {
    return () => {
      audioAdapter.dispose();
    };
  }, [audioAdapter]);

  const [act, setAct] = useState<CraftAct>('sculpt');
  const [profile, setProfile] = useState<CeramicProfile>(() =>
    cloneProfile(INITIAL_CLAY_PROFILE)
  );
  const [sculptTool, setSculptTool] = useState<SculptTool>('shape');
  const [wheelSpeed, setWheelSpeed] = useState<number>(2.1);
  const [activeGuideId, setActiveGuideId] = useState<string | null>('yuhuchun');

  const [paintSettings, setPaintSettings] = useState<PaintSettings>({
    pigment: 'cobalt',
    brushSize: 13,
    wetness: 0.65,
    wheelSpinPaint: false,
    orbitMode: false,
  });

  const [glazeId, setGlazeId] = useState<GlazeId>('ruyao');

  const [kilnState, setKilnState] = useState<KilnState>({
    step: 'glaze',
    temperature: 80,
    maturity: 0,
    peakTemperature: 80,
    isStoking: false,
    autoFiring: false,
    isFired: false,
    atmosphere: 'oxidizing',
    pineLogsAdded: 0,
    phaseName: '溜火烘干',
    flameColorName: '暗红微焰',
    fireCheckNote: null,
  });

  const [gallerySettings, setGallerySettings] = useState<GallerySettings>({
    lighting: 'museum',
    autoRotate: true,
    inspectBase: false,
    sealText: '丙午年制',
    crackleProgress: 0,
  });

  const [muted, setMuted] = useState(false);
  const [, setHistoryTick] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [collectionItems, setCollectionItems] = useState<CeramicArtworkSnapshot[]>([]);
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 980 : false
  );

  // Load persisted artworks from IndexedDB on mount
  useEffect(() => {
    void storageAdapter.listArtworks().then((items) => setCollectionItems(items));
  }, [storageAdapter]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const guideProfile = useMemo(() => {
    if (!activeGuideId) return null;
    return VESSEL_PRESETS.find((p) => p.id === activeGuideId)?.profile ?? null;
  }, [activeGuideId]);

  const handleProfileChange = useCallback(
    (next: CeramicProfile, commitHistory = false) => {
      if (commitHistory) {
        historyAdapter.push({
          act: 'sculpt',
          profile: cloneProfile(profile),
          timestamp: Date.now(),
        });
        setHistoryTick((t) => t + 1);
      }
      setProfile(next);
    },
    [historyAdapter, profile]
  );

  const handleApplyPreset = useCallback(
    (preset: VesselPreset) => {
      historyAdapter.push({
        act: 'sculpt',
        profile: cloneProfile(profile),
        timestamp: Date.now(),
      });
      setHistoryTick((t) => t + 1);
      setActiveGuideId(preset.id);
      setProfile(cloneProfile(preset.profile));
      showToast(`已贴合经典器型：${preset.name}`);
    },
    [historyAdapter, profile, showToast]
  );

  const handleResetClay = useCallback(() => {
    historyAdapter.push({
      act: 'sculpt',
      profile: cloneProfile(profile),
      timestamp: Date.now(),
    });
    setHistoryTick((t) => t + 1);
    setProfile(cloneProfile(INITIAL_CLAY_PROFILE));
    showToast('已重新揉泥归中');
  }, [historyAdapter, profile, showToast]);

  const pushPaintSnapshot = useCallback(() => {
    const snap = stageRef.current?.getPaintSnapshot();
    if (!snap) return;
    historyAdapter.push({
      act: 'paint',
      profile: cloneProfile(profile),
      paintLayers: snap,
      timestamp: Date.now(),
    });
    setHistoryTick((t) => t + 1);
  }, [historyAdapter, profile]);

  const handleUndo = useCallback(() => {
    const entry = historyAdapter.undo();
    if (entry) {
      setProfile(cloneProfile(entry.profile));
      if (entry.paintLayers) {
        stageRef.current?.restorePaintSnapshot(entry.paintLayers);
      }
      setHistoryTick((t) => t + 1);
    }
  }, [historyAdapter]);

  const handleRedo = useCallback(() => {
    const entry = historyAdapter.redo();
    if (entry) {
      setProfile(cloneProfile(entry.profile));
      if (entry.paintLayers) {
        stageRef.current?.restorePaintSnapshot(entry.paintLayers);
      }
      setHistoryTick((t) => t + 1);
    }
  }, [historyAdapter]);

  // Global keyboard shortcuts: Ctrl+Z / Ctrl+Y for Undo/Redo, hold Space in Act 2 to orbit
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.code === 'Space' && act === 'paint' && !e.repeat) {
        e.preventDefault();
        setPaintSettings((prev) => ({ ...prev, orbitMode: true }));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && act === 'paint') {
        setPaintSettings((prev) => ({ ...prev, orbitMode: false }));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [act, handleRedo, handleUndo]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioAdapter.setMuted(next);
      return next;
    });
  }, [audioAdapter]);

  // Kiln thermodynamics simulation loop during Act 3
  useEffect(() => {
    if (act !== 'kiln') return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      rafId = requestAnimationFrame(step);
      const dt = Math.min(0.06, (now - lastTime) / 1000);
      lastTime = now;

      const glaze = getGlazeById(glazeId);

      setKilnState((prev) => {
        if (prev.step === 'glaze') return prev;
        const heating = prev.isStoking || prev.autoFiring;
        let nextTemp = prev.temperature;

        if (heating) {
          const boost = prev.isStoking ? 270 : 205;
          const headroom = Math.max(0.16, (1345 - prev.temperature) / 1100);
          nextTemp = Math.min(1335, prev.temperature + boost * headroom * dt);
        } else {
          // Gentle natural wood-kiln ember cooling when resting
          const coolRate = prev.temperature > 600 ? 34 : 14;
          nextTemp = Math.max(120, prev.temperature - coolRate * dt);
        }

        // Auto-switch to reducing atmosphere above 980°C during master auto-firing
        const nextAtmosphere: KilnAtmosphere =
          prev.autoFiring && nextTemp > 980 ? 'reducing' : prev.atmosphere;

        // Vitrification maturity progresses once kiln enters high-temp glaze melt (>880°C)
        let nextMaturity = prev.maturity;
        if (nextTemp > 860) {
          const atmBonus = nextAtmosphere === 'reducing' ? 1.25 : 0.85;
          const tempFactor = Math.max(0.15, (nextTemp - 840) / (glaze.targetTemp - 820));
          nextMaturity = Math.min(1, prev.maturity + 0.22 * tempFactor * atmBonus * dt);
        }

        const nextPeak = Math.max(prev.peakTemperature, nextTemp);
        const isFired = nextMaturity >= 0.995;
        const autoFiring = isFired ? false : prev.autoFiring;

        return {
          ...prev,
          step: isFired ? 'ready' : prev.step,
          temperature: nextTemp,
          maturity: nextMaturity,
          peakTemperature: nextPeak,
          isFired,
          autoFiring,
          atmosphere: nextAtmosphere,
          phaseName: getKilnPhaseName(nextTemp),
          flameColorName: getFlameColorName(nextTemp),
        };
      });
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [act, glazeId]);

  const handleSelectAct = useCallback((nextAct: CraftAct) => {
    setAct(nextAct);
    if (nextAct === 'gallery') {
      setGallerySettings((g) => ({ ...g, inspectBase: false }));
    }
    if (typeof window !== 'undefined' && window.innerWidth <= 980) {
      // Keep Act 3 glaze selection accessible on mobile, collapse for full-view sculpting/painting/gallery
      setPanelCollapsed(nextAct !== 'kiln');
    }
  }, []);

  const handleOpenKiln = useCallback(() => {
    setKilnState((prev) => ({
      ...prev,
      isStoking: false,
      autoFiring: false,
      maturity: 1,
      isFired: true,
      peakTemperature: Math.max(prev.peakTemperature, getGlazeById(glazeId).targetTemp),
    }));
    setGallerySettings((g) => ({ ...g, inspectBase: false, crackleProgress: 0 }));
    setAct('gallery');
    const glaze = getGlazeById(glazeId);
    showToast(
      glaze.hasCrackle
        ? `窑门既开 · 静赏「${glaze.name}」冰裂开片`
        : `窑门既开 · 「${glaze.name}」宝光初现`
    );
  }, [glazeId, showToast]);

  const handleStampMotif = useCallback(
    (motifId: MotifId, band: MotifBand) => {
      pushPaintSnapshot();
      stageRef.current?.stampMotif(motifId, band, paintSettings.pigment);
    },
    [paintSettings.pigment, pushPaintSnapshot]
  );

  const handleClearPaint = useCallback(() => {
    pushPaintSnapshot();
    stageRef.current?.clearPaint();
    showToast('已清水洗净素坯纹样');
  }, [pushPaintSnapshot, showToast]);

  const handleExportPng = useCallback(() => {
    const canvas = stageRef.current?.getWebGLCanvas();
    if (!canvas) return;
    const glaze = getGlazeById(glazeId);
    const vesselName =
      VESSEL_PRESETS.find((p) => p.id === activeGuideId)?.name ?? '手作瓷器';
    storageAdapter.exportSnapshotPng(canvas, {
      title: `${glaze.name} · ${vesselName}`,
      glazeName: glaze.name,
      sealText: gallerySettings.sealText || '丙午年制',
      peakTemp: Math.max(kilnState.peakTemperature, glaze.targetTemp),
    });

    // Generate compact 320px thumbnail for IndexedDB Collection Drawer
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 320;
    thumbCanvas.height = 200;
    const tctx = thumbCanvas.getContext('2d');
    let thumbnailDataUrl: string | undefined;
    if (tctx) {
      tctx.drawImage(canvas, 0, 0, 320, 200);
      thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.82);
    }

    const snapshot: CeramicArtworkSnapshot = {
      id: `ceramic-${Date.now()}`,
      createdAt: new Date().toISOString(),
      title: `${glaze.name} · ${vesselName}`,
      profile: cloneProfile(profile),
      glazeId,
      peakTemperature: Math.max(kilnState.peakTemperature, glaze.targetTemp),
      sealText: gallerySettings.sealText || '丙午年制',
      paintDataUrl: stageRef.current?.exportPaintDataUrl() ?? '',
      thumbnailDataUrl,
    };

    void storageAdapter.saveArtwork(snapshot).then(async () => {
      const updated = await storageAdapter.listArtworks();
      setCollectionItems(updated);
    });

    showToast('已导出典藏展图并收入「我的典藏阁」');
  }, [
    activeGuideId,
    gallerySettings.sealText,
    glazeId,
    kilnState.peakTemperature,
    profile,
    storageAdapter,
    showToast,
  ]);

  const handleLoadArtwork = useCallback(
    (item: CeramicArtworkSnapshot) => {
      setProfile(cloneProfile(item.profile));
      setGlazeId(item.glazeId);
      setKilnState((prev) => ({
        ...prev,
        step: 'ready',
        maturity: 1,
        isFired: true,
        peakTemperature: item.peakTemperature,
      }));
      setGallerySettings((prev) => ({
        ...prev,
        sealText: item.sealText,
        inspectBase: false,
        crackleProgress: 0,
      }));
      stageRef.current?.loadPaintDataUrl(item.paintDataUrl);
      setAct('gallery');
      setCollectionOpen(false);
      showToast(`已请出典藏：${item.title}`);
    },
    [showToast]
  );

  const handleDeleteArtwork = useCallback(
    (id: string) => {
      void storageAdapter.deleteArtwork(id).then(async () => {
        const updated = await storageAdapter.listArtworks();
        setCollectionItems(updated);
      });
    },
    [storageAdapter]
  );

  const handleSealKilnAndStart = useCallback(() => {
    setKilnState((prev) => ({
      ...prev,
      step: 'firing',
      temperature: Math.max(prev.temperature, 180),
      phaseName: getKilnPhaseName(Math.max(prev.temperature, 180)),
      flameColorName: getFlameColorName(Math.max(prev.temperature, 180)),
    }));
    stageRef.current?.triggerLogBurst();
    audioAdapter.onPineLogBurst();
    showToast('匣钵已码齐，窑门砌封 · 点燃马尾松柴！');
  }, [audioAdapter, showToast]);

  const handleAddPineLog = useCallback(() => {
    stageRef.current?.triggerLogBurst();
    audioAdapter.onPineLogBurst();
    setKilnState((prev) => {
      const nextTemp = Math.min(1335, prev.temperature + 115);
      return {
        ...prev,
        temperature: nextTemp,
        peakTemperature: Math.max(prev.peakTemperature, nextTemp),
        pineLogsAdded: prev.pineLogsAdded + 1,
        phaseName: getKilnPhaseName(nextTemp),
        flameColorName: getFlameColorName(nextTemp),
      };
    });
  }, [audioAdapter]);

  const handleInspectFireCheck = useCallback(() => {
    setKilnState((prev) => {
      let note = '';
      if (prev.temperature < 750) {
        note = '火照仍呈干涩素胎，窑温尚低，须续投松柴溜火升温。';
      } else if (prev.temperature < 1050) {
        note = '火照表面釉料初融微亮，胎骨渐紧，可切「还原焰」继续强火烧制。';
      } else if (prev.maturity < 0.85) {
        note = '火照釉色渐透、青光初现，尚差最后一口满火催透！';
      } else {
        note = '火照通透如玉、釉面肥润无针孔！火候已足，可熄火开窑成器。';
      }
      return { ...prev, fireCheckNote: note };
    });
  }, []);

  const handleCreateNew = useCallback(() => {
    stageRef.current?.clearPaint();
    setProfile(cloneProfile(INITIAL_CLAY_PROFILE));
    setKilnState({
      step: 'glaze',
      temperature: 80,
      maturity: 0,
      peakTemperature: 80,
      isStoking: false,
      autoFiring: false,
      isFired: false,
      atmosphere: 'oxidizing',
      pineLogsAdded: 0,
      phaseName: '溜火烘干',
      flameColorName: '暗红微焰',
      fireCheckNote: null,
    });
    setGallerySettings((g) => ({ ...g, inspectBase: false, crackleProgress: 0 }));
    setAct('sculpt');
    showToast('新泥上轮，请再造佳器');
  }, [showToast]);

  const handleStageInteractStart = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 980 && !panelCollapsed) {
      setPanelCollapsed(true);
    }
  }, [panelCollapsed]);

  const actPanelLabel: Record<CraftAct, string> = {
    sculpt: '拉坯与器型',
    paint: '画笔与纹样',
    kiln: kilnState.step === 'glaze' ? '选釉与封窑' : '司火与验釉',
    gallery: '光影与底款',
  };

  return (
    <div className={`app-shell act-${act} ${panelCollapsed ? 'is-panel-collapsed' : ''}`}>
      <TopNav
        act={act}
        onSelectAct={handleSelectAct}
        canUndo={historyAdapter.canUndo()}
        canRedo={historyAdapter.canRedo()}
        onUndo={handleUndo}
        onRedo={handleRedo}
        muted={muted}
        onToggleMute={handleToggleMute}
        collectionCount={collectionItems.length}
        onOpenCollection={() => setCollectionOpen(true)}
      />

      <main className="stage-viewport">
        <CeramicStage
          ref={stageRef}
          act={act}
          profile={profile}
          onProfileChange={handleProfileChange}
          sculptTool={sculptTool}
          wheelSpeed={wheelSpeed}
          guideProfile={guideProfile}
          paintSettings={paintSettings}
          glazeId={glazeId}
          kilnState={kilnState}
          gallerySettings={gallerySettings}
          onCrackleProgressChange={(progress) =>
            setGallerySettings((prev) => ({ ...prev, crackleProgress: progress }))
          }
          audioAdapter={audioAdapter}
          onBrushStrokeStart={pushPaintSnapshot}
          onStageInteractStart={handleStageInteractStart}
          onPorcelainTapFeedback={(normH, radius) => {
            const tone =
              normH > 0.65 || radius < 0.65
                ? '叮——清越如磬 · 口薄音清'
                : '咚——浑厚温润 · 腹深韵长';
            showToast(`【听瓷】${tone}`);
          }}
        />

        {/* Atmospheric vertical Chinese poetic watermark on left margin */}
        <div className="vertical-poetry" aria-hidden="true">
          <span className="poetry-line">{ACT_POETRY[act].vertical}</span>
          <span className="poetry-dot" />
        </div>

        {/* Subtle bottom interaction guidance bar */}
        <div className="stage-hint-pill">{ACT_POETRY[act].hint}</div>

        {/* Toast feedback */}
        {toastMessage && <div className="museum-toast">{toastMessage}</div>}

        {/* Compact floating quick bar when craft panel is collapsed (ideal for mobile & full-view crafting) */}
        {panelCollapsed && (
          <div className="collapsed-dock-bar">
            <button
              type="button"
              className="dock-toggle-btn"
              onClick={() => setPanelCollapsed(false)}
            >
              <SlidersHorizontal size={15} />
              <span>{actPanelLabel[act]}</span>
              <ChevronUp size={15} />
            </button>

            {act === 'sculpt' && (
              <button
                type="button"
                className="dock-quick-cta"
                onClick={() => handleSelectAct('paint')}
              >
                晾坯描青 →
              </button>
            )}
            {act === 'paint' && (
              <button
                type="button"
                className="dock-quick-cta"
                onClick={() => handleSelectAct('kiln')}
              >
                施釉入窑 →
              </button>
            )}
            {act === 'kiln' && kilnState.step === 'glaze' && (
              <button
                type="button"
                className="dock-quick-cta"
                onClick={handleSealKilnAndStart}
              >
                封门起烧 →
              </button>
            )}
            {act === 'kiln' && kilnState.step !== 'glaze' && (
              <>
                <button
                  type="button"
                  className="dock-fire-btn"
                  onClick={handleAddPineLog}
                >
                  <Trees size={14} />
                  <span>投柴 {Math.round(kilnState.temperature)}°C</span>
                </button>
                <button
                  type="button"
                  className="dock-quick-cta"
                  onClick={handleOpenKiln}
                >
                  <Flame size={14} />
                  <span>开窑</span>
                </button>
              </>
            )}
            {act === 'gallery' && (
              <button
                type="button"
                className="dock-quick-cta"
                onClick={handleExportPng}
              >
                留存展图
              </button>
            )}
          </div>
        )}

        {/* Right-hand / Mobile bottom-sheet craft panel */}
        {!panelCollapsed && (
          <div className="craft-panel-wrapper">
            <button
              type="button"
              className="panel-collapse-bar"
              onClick={() => setPanelCollapsed(true)}
              title="收起工具栏，全屏观赏与操作"
            >
              <span className="collapse-grabber" />
              <span className="collapse-label">
                <ChevronDown size={14} />
                <span>收起面板 · 全屏操作</span>
              </span>
            </button>

            {act === 'sculpt' && (
              <SculptPanel
                sculptTool={sculptTool}
                onSculptToolChange={setSculptTool}
                wheelSpeed={wheelSpeed}
                onWheelSpeedChange={setWheelSpeed}
                activeGuideId={activeGuideId}
                onSelectGuide={(preset) => setActiveGuideId(preset?.id ?? null)}
                onApplyPreset={handleApplyPreset}
                onResetClay={handleResetClay}
                onNextAct={() => handleSelectAct('paint')}
              />
            )}

            {act === 'paint' && (
              <PaintPanel
                settings={paintSettings}
                onChange={setPaintSettings}
                onStampMotif={handleStampMotif}
                onClearPaint={handleClearPaint}
                onNextAct={() => handleSelectAct('kiln')}
              />
            )}

            {act === 'kiln' && (
              <KilnPanel
                glazeId={glazeId}
                onSelectGlaze={setGlazeId}
                kilnState={kilnState}
                onSealKilnAndStart={handleSealKilnAndStart}
                onAddPineLog={handleAddPineLog}
                onStokeStart={() =>
                  setKilnState((prev) => ({ ...prev, isStoking: true }))
                }
                onStokeEnd={() =>
                  setKilnState((prev) => ({ ...prev, isStoking: false }))
                }
                onSetAtmosphere={(atmosphere) =>
                  setKilnState((prev) => ({ ...prev, atmosphere }))
                }
                onInspectFireCheck={handleInspectFireCheck}
                onToggleAutoFire={() =>
                  setKilnState((prev) => ({
                    ...prev,
                    autoFiring: !prev.autoFiring,
                  }))
                }
                onOpenKiln={handleOpenKiln}
              />
            )}

            {act === 'gallery' && (
              <GalleryPanel
                glazeId={glazeId}
                peakTemperature={kilnState.peakTemperature}
                settings={gallerySettings}
                onChange={setGallerySettings}
                onReplayCrackle={() => stageRef.current?.triggerCrackleReplay()}
                onExportPng={handleExportPng}
                onCreateNew={handleCreateNew}
              />
            )}
          </div>
        )}
      </main>

      <CollectionDrawer
        open={collectionOpen}
        items={collectionItems}
        onClose={() => setCollectionOpen(false)}
        onLoadArtwork={handleLoadArtwork}
        onDeleteArtwork={handleDeleteArtwork}
      />
    </div>
  );
};

export default App;
