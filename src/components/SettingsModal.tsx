import React, { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import type { GameSettings, GameSpeed, ThemeColor } from '../game/types';
import { SPEED_LABELS } from '../utils/storage';
import { getThemePalette, THEME_LIST } from '../utils/themeStyles';
import { CARD_BACK_PRESETS, CardBackArtwork } from './CardBackArtwork';
import { CARPET_PRESETS, CarpetSurface } from './CarpetSurface';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdateSettings,
  onClose,
}) => {
  const [subPicker, setSubPicker] = useState<'none' | 'cardBack' | 'carpet'>('none');
  const palette = getThemePalette(settings.themeColor);

  const handleSpeedChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value) as GameSpeed;
    onUpdateSettings({ ...settings, speed: val });
  };

  const handleToggleMusic = () => {
    onUpdateSettings({ ...settings, musicEnabled: !settings.musicEnabled });
  };

  const handleSelectMusicTrack = (musicTrack: 'stay' | 'pixtam') => {
    onUpdateSettings({ ...settings, musicTrack });
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onUpdateSettings({ ...settings, musicVolume: Number(e.target.value) / 100 });
  };

  const handleToggleVideoBackground = () => {
    onUpdateSettings({ ...settings, videoBackgroundEnabled: !settings.videoBackgroundEnabled });
  };

  const handleToggleSfx = () => {
    onUpdateSettings({ ...settings, sfxEnabled: !settings.sfxEnabled });
  };

  const handleSelectTheme = (themeColor: ThemeColor) => {
    onUpdateSettings({ ...settings, themeColor });
  };

  const handleSelectCardBack = (cardBackId: string) => {
    onUpdateSettings({ ...settings, cardBackId });
    setSubPicker('none');
  };

  const handleSelectCarpet = (carpetId: string) => {
    onUpdateSettings({ ...settings, carpetId });
    setSubPicker('none');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="تنظیمات بازی"
      data-testid="settings-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (subPicker !== 'none') {
            setSubPicker('none');
          } else {
            onClose();
          }
        }
      }}
    >
      {subPicker === 'none' && (
        <div
          className={`w-full max-w-[430px] max-h-[90dvh] overflow-y-auto bg-[#fafafa] text-neutral-800 rounded-2xl border-2 ${palette.frameBorder} shadow-2xl p-5 sm:p-6 animate-card-in`}
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-extrabold text-neutral-800">تنظیمات بازی</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن تنظیمات"
              className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Live Animated Color Theme Selector (all 5 themes cleanly labeled) */}
          <h3 className="text-xs font-bold text-neutral-500 mb-2 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>انتخاب قالب رنگی محیط بازی</span>
          </h3>
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs p-3 mb-4 grid grid-cols-2 gap-2">
            {THEME_LIST.map((item) => {
              const active = settings.themeColor === item.id;
              const isFeatured = item.id === 'turquoise';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTheme(item.id)}
                  data-testid={`theme-option-${item.id}`}
                  aria-label={item.label}
                  className={`relative flex items-center gap-2 py-2.5 px-3 rounded-xl border transition-all cursor-pointer text-right ${
                    isFeatured ? 'col-span-2' : ''
                  } ${
                    active
                      ? 'border-neutral-800 bg-neutral-100 shadow-xs scale-[1.01]'
                      : 'border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-full border border-white shadow-md flex items-center justify-center shrink-0"
                    style={{ background: item.swatchGradient }}
                  >
                    {active && <Check className="w-3 h-3 text-white drop-shadow" />}
                  </span>
                  <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-neutral-800 leading-tight whitespace-nowrap">
                      {item.label}
                    </span>
                    {item.isNew && (
                      <span className="inline-block px-1.5 py-0.5 rounded bg-cyan-600 text-white text-[9px] font-extrabold shrink-0">
                        جدید
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Speed Slider Card */}
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs p-4 mb-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-neutral-700">سرعت بازی</span>
              <span className="text-sm font-bold text-neutral-800" data-testid="speed-label">
                {SPEED_LABELS[settings.speed]}
              </span>
            </div>
            <div dir="ltr" className="relative flex items-center">
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={settings.speed}
                onChange={handleSpeedChange}
                aria-label="سرعت بازی"
                className="w-full h-1.5 bg-emerald-200 rounded-lg appearance-none cursor-pointer accent-[#2e8f39]"
              />
            </div>
          </div>

          {/* Independent Audio Toggles */}
          <h3 className="text-xs font-bold text-neutral-500 mb-2">تنظیمات صدا</h3>
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs divide-y divide-neutral-100 mb-4 overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-neutral-700">
                پخش موسیقی بازی
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.musicEnabled}
                aria-label="پخش موسیقی بازی"
                onClick={handleToggleMusic}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  settings.musicEnabled ? 'bg-[#2e8f39]' : 'bg-neutral-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    settings.musicEnabled ? '-translate-x-5' : '-translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="px-4 py-3 space-y-3">
              <div className="text-sm font-semibold text-neutral-700">انتخاب موسیقی</div>
              <div className="grid grid-cols-1 gap-2">
                <button type="button" onClick={() => handleSelectMusicTrack('stay')} className={`w-full rounded-lg border px-3 py-2 text-right text-xs font-bold ${settings.musicTrack === 'stay' ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-neutral-200 text-neutral-700'}`}>
                  Hans Zimmer – S.T.A.Y. {settings.musicTrack === 'stay' ? '✓' : ''}
                </button>
                <button type="button" onClick={() => handleSelectMusicTrack('pixtam')} className={`w-full rounded-lg border px-3 py-2 text-right text-xs font-bold ${settings.musicTrack === 'pixtam' ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-neutral-200 text-neutral-700'}`}>
                  Pixtam Music {settings.musicTrack === 'pixtam' ? '✓' : ''}
                </button>
              </div>
              <div className="flex items-center justify-between text-xs font-semibold text-neutral-700">
                <label htmlFor="music-volume">میزان صدای موسیقی</label>
                <span>{Math.round(settings.musicVolume * 100)}٪</span>
              </div>
              <input id="music-volume" type="range" min="0" max="100" step="1" value={Math.round(settings.musicVolume * 100)} onChange={handleVolumeChange} dir="ltr" aria-label="میزان صدای موسیقی" className="w-full accent-[#2e8f39]" />
            </div>
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-neutral-700">
                پخش افکت های صوتی کارت
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.sfxEnabled}
                aria-label="پخش افکت های صوتی کارت"
                onClick={handleToggleSfx}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  settings.sfxEnabled ? 'bg-[#2e8f39]' : 'bg-neutral-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    settings.sfxEnabled ? '-translate-x-5' : '-translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Graphic Settings Section */}
          <h3 className="text-xs font-bold text-neutral-500 mb-2">تنظیمات گرافیکی</h3>
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs divide-y divide-neutral-100 overflow-hidden">
            <button
              type="button"
              onClick={() => setSubPicker('cardBack')}
              data-testid="open-cardback-picker-btn"
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <span className="text-sm font-semibold text-neutral-700">
                طرح پشت کارت ها
              </span>
              <div className="w-9 h-12 rounded border border-neutral-300 shadow-xs overflow-hidden shrink-0">
                <CardBackArtwork presetId={settings.cardBackId} />
              </div>
            </button>

            <div className="px-4 py-3 flex items-center justify-between">
              <div className="min-w-0 pr-3">
                <div className="text-sm font-semibold text-neutral-700">ویدئوی پس‌زمینه بازی</div>
                <div className="text-[10px] text-neutral-500 mt-0.5">پخش بی‌صدا و تکرارشونده هنگام بازی</div>
              </div>
              <button type="button" role="switch" aria-checked={settings.videoBackgroundEnabled} aria-label="ویدئوی پس‌زمینه بازی" onClick={handleToggleVideoBackground} className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${settings.videoBackgroundEnabled ? 'bg-[#2e8f39]' : 'bg-neutral-300'}`}>
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${settings.videoBackgroundEnabled ? '-translate-x-5' : '-translate-x-0.5'}`} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSubPicker('carpet')}
              data-testid="open-carpet-picker-btn"
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <span className="text-sm font-semibold text-neutral-700">
                طرح پس زمینه بازی
              </span>
              <div className="w-10 h-12 rounded border border-neutral-300 shadow-xs overflow-hidden shrink-0">
                <CarpetSurface presetId={settings.carpetId} isThumbnail />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Card Back Gallery Modal */}
      {subPicker === 'cardBack' && (
        <div className="w-full max-w-[440px] max-h-[86dvh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-card-in">
          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 bg-neutral-50">
            <h2 className="text-base font-bold text-neutral-800">انتخاب طرح پشت کارت</h2>
            <button
              type="button"
              onClick={() => setSubPicker('none')}
              aria-label="بازگشت به تنظیمات"
              className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-600 hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3 overflow-y-auto flex-1 min-h-0">
            <div className="grid grid-cols-3 gap-2.5">
              {CARD_BACK_PRESETS.map((preset) => {
                const isSelected = settings.cardBackId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectCardBack(preset.id)}
                    aria-label={preset.name}
                    data-testid={`cardback-option-${preset.id}`}
                    className={`relative w-full aspect-[5/7] rounded-lg overflow-hidden border-2 transition-transform hover:scale-[1.03] cursor-pointer ${
                      isSelected
                        ? 'border-[#2e8f39] ring-2 ring-[#2e8f39]/40'
                        : 'border-neutral-200'
                    }`}
                  >
                    <CardBackArtwork presetId={preset.id} />
                    <span className="absolute inset-x-0 bottom-0 z-10 bg-black/75 text-white text-[10px] font-bold px-1 py-0.5 text-center truncate">
                      {preset.name}
                    </span>
                    {isSelected ? (
                      <span className="absolute top-1.5 left-1.5 z-10 bg-[#2e8f39] text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow">
                        انتخاب‌شده
                      </span>
                    ) : (
                      preset.isNew && (
                        <span className="absolute top-1.5 left-1.5 z-10 bg-cyan-600 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded shadow">
                          جدید
                        </span>
                      )
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Persian Carpet Gallery Modal */}
      {subPicker === 'carpet' && (
        <div className="w-full max-w-[460px] max-h-[86dvh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-card-in">
          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 bg-neutral-50">
            <h2 className="text-base font-bold text-neutral-800">انتخاب طرح فرش بازی</h2>
            <button
              type="button"
              onClick={() => setSubPicker('none')}
              aria-label="بازگشت به تنظیمات"
              className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-600 hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3 overflow-y-auto flex-1 min-h-0">
            <div className="grid grid-cols-3 gap-2.5">
              {CARPET_PRESETS.map((carpet) => {
                const isSelected = settings.carpetId === carpet.id;
                return (
                  <button
                    key={carpet.id}
                    type="button"
                    onClick={() => handleSelectCarpet(carpet.id)}
                    aria-label={carpet.name}
                    data-testid={`carpet-option-${carpet.id}`}
                    className={`relative w-full aspect-[5/8] rounded-lg overflow-hidden border-2 transition-transform hover:scale-[1.03] cursor-pointer ${
                      isSelected
                        ? 'border-[#2e8f39] ring-2 ring-[#2e8f39]/40'
                        : 'border-neutral-200'
                    }`}
                  >
                    <CarpetSurface presetId={carpet.id} isThumbnail />
                    <span className="absolute inset-x-0 bottom-0 z-10 bg-black/75 text-white text-[10px] font-bold px-1 py-0.5 text-center truncate">
                      {carpet.name}
                    </span>
                    {isSelected ? (
                      <span className="absolute top-1.5 left-1.5 z-10 bg-[#2e8f39] text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow">
                        انتخاب‌شده
                      </span>
                    ) : (
                      carpet.isNew && (
                        <span className="absolute top-1.5 left-1.5 z-10 bg-cyan-600 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded shadow">
                          جدید
                        </span>
                      )
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
