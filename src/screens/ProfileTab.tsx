import React, { useRef, useState } from 'react';
import { Drawer } from 'vaul';
import {
  Settings,
  ChevronRight,
  Camera,
  ShieldCheck,
  X,
  Plus,
  Download,
  Trash2,
  Bell,
  Copy,
  Check,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { compressToWebP, fileToDataUrl } from '../services/imagePipeline';
import { STUDIO_ART } from '../data/studioArt';
import type { CutTag } from '../types/wardrobe';

type EditCardKey =
  | null
  | 'twin'
  | 'body'
  | 'face'
  | 'shoes'
  | 'shops'
  | 'beauty'
  | 'settings';

const ALL_CUTS: CutTag[] = [
  'Tailliert',
  'Körperbetont',
  'Rückenfrei',
  'Dekolleté-Fokus',
  'Lässig',
  'Oversized',
  'Warm / Layering',
];

export const ProfileTab: React.FC = () => {
  const {
    profile,
    updateProfile,
    toggleDemoInventory,
    exportAllDataJson,
    clearAllUserData,
    showToast,
  } = useAppStore();

  const [editSheet, setEditSheet] = useState<EditCardKey>(null);
  const [newShopDomain, setNewShopDomain] = useState('');
  const [copiedToken, setCopiedToken] = useState(false);

  const twinFrontRef = useRef<HTMLInputElement>(null);
  const twinBackRef = useRef<HTMLInputElement>(null);

  const handleTwinUpload = async (
    side: 'front' | 'back',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressToWebP(file);
    const dataUrl = await fileToDataUrl(compressed);
    await updateProfile(
      side === 'front' ? { twinFrontImage: dataUrl } : { twinBackImage: dataUrl }
    );
    showToast(side === 'front' ? 'Front-Foto aktualisiert ✓' : 'Rücken-Foto aktualisiert ✓');
    e.target.value = '';
  };

  const handleAddShop = async () => {
    const clean = newShopDomain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    if (!clean) return;
    if (!profile.wishlistShops.includes(clean)) {
      await updateProfile({ wishlistShops: [...profile.wishlistShops, clean] });
    }
    setNewShopDomain('');
    showToast(`${clean} zu deinen Shops hinzugefügt ✓`);
  };

  const handleExportJson = async () => {
    const json = await exportAllDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leora-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup (JSON) heruntergeladen ✓');
  };

  const handleCopyToken = async () => {
    try {
      await navigator.clipboard.writeText(profile.pairingToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      showToast(`Pairing-Token: ${profile.pairingToken}`);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 pb-6 space-y-3.5">
      {/* Header */}
      <header className="pt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <img
            src="/icons/leora-logo.png"
            alt="Leora"
            className="w-11 h-11 rounded-2xl border object-cover shrink-0"
            style={{ borderColor: 'var(--border-gold-hairline)' }}
          />
          <div>
            <h1 className="font-display text-[30px] leading-tight">
              {profile.name}, {profile.age}
            </h1>
            <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
              Maße, Farbtyp & dein Twin
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEditSheet('settings')}
          className="tap-scale w-10 h-10 rounded-full surface-satin flex items-center justify-center"
          aria-label="Einstellungen öffnen"
        >
          <Settings className="w-5 h-5" style={{ color: 'var(--accent-gold)' }} />
        </button>
      </header>

      {/* 1. Digitaler Twin */}
      <button
        type="button"
        onClick={() => setEditSheet('twin')}
        className="tap-scale w-full surface-satin rounded-[22px] p-4 text-left space-y-3"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
              Digitaler Twin
            </p>
            <h2 className="font-display text-[19px]">Anprobe-Twin aktiv</h2>
          </div>
          <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
        </div>

        <div className="flex items-center gap-3">
          <div className="w-16 h-20 rounded-xl overflow-hidden bg-[#FAF6EE] p-1 shrink-0">
            <img
              src={profile.twinFrontImage || STUDIO_ART.twinSilhouetteFront}
              alt="Twin Front"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="w-16 h-20 rounded-xl overflow-hidden bg-[#FAF6EE] p-1 shrink-0">
            <img
              src={profile.twinBackImage || STUDIO_ART.twinSilhouetteBack}
              alt="Twin Rücken"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <p className="text-[12px] font-medium">Front & Rücken hinterlegt</p>
            <p className="text-[11px] leading-snug" style={{ color: 'var(--text-on-dark-secondary)' }}>
              Deine Fotos bleiben privat — sie werden ausschließlich auf deinen Wunsch für deine Anprobe genutzt und niemals geteilt.
            </p>
          </div>
        </div>
      </button>

      {/* 2. Körperanalyse & Maße */}
      <button
        type="button"
        onClick={() => setEditSheet('body')}
        className="tap-scale w-full surface-satin rounded-[22px] p-4 text-left space-y-2"
      >
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
            Körperanalyse & Maße
          </p>
          <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
        </div>
        <p className="text-[15px] font-semibold">
          {(profile.heightCm / 100).toFixed(2).replace('.', ',')} m · Größe {profile.clothingSize} ·{' '}
          {profile.bodyType}
        </p>
        <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
          {profile.optionalMeasurements.isEstimatedFromSize
            ? 'Genaue Maße optional · Richtwert für S aktiv'
            : `Brust ${profile.optionalMeasurements.bustCm} cm · Taille ${profile.optionalMeasurements.waistCm} cm · Hüfte ${profile.optionalMeasurements.hipCm} cm`}
        </p>
      </button>

      {/* 3. Gesicht, Haare, Augen & Farbtyp */}
      <button
        type="button"
        onClick={() => setEditSheet('face')}
        className="tap-scale w-full surface-satin rounded-[22px] p-4 text-left space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
            Gesicht, Haare, Augen & Farbtyp
          </p>
          <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
        </div>
        <p className="text-[14px] font-medium">
          {profile.faceShape} · Haare: {profile.hairColor} · Augen: {profile.eyeColor} · Teint:{' '}
          {profile.skinTone}
        </p>
        <div className="flex items-center gap-1.5 flex-wrap">
          {profile.recommendedPalette.map((c) => (
            <span
              key={c.name}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#3A0B14] text-[11px]"
            >
              <span
                className="w-3 h-3 rounded-full border border-white/25"
                style={{ backgroundColor: c.swatch }}
              />
              {c.name}
            </span>
          ))}
        </div>
      </button>

      {/* 4. Schuhgröße & Passform */}
      <button
        type="button"
        onClick={() => setEditSheet('shoes')}
        className="tap-scale w-full surface-satin rounded-[22px] p-4 text-left space-y-1.5"
      >
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
            Schuhgröße & Passform
          </p>
          <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
        </div>
        <p className="text-[15px] font-semibold">
          {profile.shoeSizeRange} · {profile.shoeWidthNote}
        </p>
        <p className="text-[12px]" style={{ color: 'var(--accent-gold)' }}>
          {profile.shoeFitRule}
        </p>
        <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
          Favoriten: {profile.preferredShoeLines.join(' · ')}
        </p>
      </button>

      {/* 5. Bevorzugte Schnitte & Wunsch-Shops */}
      <button
        type="button"
        onClick={() => setEditSheet('shops')}
        className="tap-scale w-full surface-satin rounded-[22px] p-4 text-left space-y-2"
      >
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
            Bevorzugte Schnitte & Wunsch-Shops
          </p>
          <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
        </div>
        <p className="text-[13px]">{profile.preferredCuts.join(' · ')}</p>
        <div className="flex flex-wrap gap-1.5">
          {profile.wishlistShops.map((shop) => (
            <span
              key={shop}
              className="px-2.5 py-1 rounded-full bg-[#3A0B14] text-[11px] font-medium"
            >
              {shop}
            </span>
          ))}
        </div>
      </button>

      {/* 6. Beauty- & Duft-Profil */}
      <button
        type="button"
        onClick={() => setEditSheet('beauty')}
        className="tap-scale w-full surface-satin rounded-[22px] p-4 text-left space-y-1.5"
      >
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
            Beauty- & Duft-Profil
          </p>
          <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
        </div>
        <p className="text-[14px] font-medium">Duft-Richtung: {profile.fragranceDirection}</p>
        <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
          Make-up-Komfortlevel: {profile.makeupComfort}
        </p>
      </button>

      {/* ==================== EDIT & SETTINGS DRAWER ==================== */}
      <Drawer.Root open={Boolean(editSheet)} onOpenChange={(o) => !o && setEditSheet(null)}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
          <Drawer.Content
            className="fixed bottom-0 left-1/2 -translate-x-1/2 z-50 w-full max-w-[430px] max-h-[88dvh] rounded-t-[26px] flex flex-col outline-none"
            style={{
              backgroundColor: 'var(--bg-burgundy)',
              borderTop: '1px solid var(--border-gold-hairline)',
              paddingBottom: 'max(18px, var(--safe-bottom))',
            }}
          >
            <div className="mx-auto w-11 h-1.5 rounded-full mt-2.5 mb-2 bg-[#D9C2C7]/40 shrink-0" />

            <div className="px-4 pb-3 flex items-center justify-between shrink-0">
              <Drawer.Title className="font-display text-[22px]">
                {editSheet === 'twin'
                  ? 'Digitaler Twin'
                  : editSheet === 'body'
                    ? 'Körperanalyse & Maße'
                    : editSheet === 'face'
                      ? 'Farbtyp & Merkmale'
                      : editSheet === 'shoes'
                        ? 'Schuhgröße & Passform'
                        : editSheet === 'shops'
                          ? 'Schnitte & Wunsch-Shops'
                          : editSheet === 'beauty'
                            ? 'Beauty & Duft'
                            : 'Einstellungen & Sync'}
              </Drawer.Title>
              <button
                type="button"
                onClick={() => setEditSheet(null)}
                className="w-9 h-9 rounded-full surface-satin flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 overflow-y-auto flex-1 space-y-4 pb-3">
              {/* Twin Editor */}
              {editSheet === 'twin' && (
                <div className="space-y-3">
                  <input
                    ref={twinFrontRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleTwinUpload('front', e)}
                    className="hidden"
                  />
                  <input
                    ref={twinBackRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleTwinUpload('back', e)}
                    className="hidden"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => twinFrontRef.current?.click()}
                      className="btn-gold py-3 rounded-2xl text-[13px] inline-flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-4 h-4" />
                      Front-Foto ändern
                    </button>
                    <button
                      type="button"
                      onClick={() => twinBackRef.current?.click()}
                      className="tap-scale py-3 rounded-2xl surface-satin text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                      Rücken-Foto
                    </button>
                  </div>
                  <div className="surface-satin rounded-2xl p-3.5 flex items-start gap-2.5 text-[12px]">
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-gold)' }} />
                    <p style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Deine Twin-Fotos bleiben strikt privat — lokal auf deinem Gerät oder in deinem persönlichen Cloud-Speicher. Niemals öffentlich, niemals für Inspirationen oder Dritte genutzt.
                    </p>
                  </div>
                </div>
              )}

              {/* Body Editor */}
              {editSheet === 'body' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <label className="col-span-2 block space-y-1">
                      <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        Name
                      </span>
                      <input
                        type="text"
                        value={profile.name}
                        onChange={(e) => updateProfile({ name: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        Alter
                      </span>
                      <input
                        type="number"
                        value={profile.age}
                        onChange={(e) => updateProfile({ age: Number(e.target.value) || 21 })}
                        className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE]"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Körpergröße (cm)
                    </span>
                    <input
                      type="number"
                      value={profile.heightCm}
                      onChange={(e) => updateProfile({ heightCm: Number(e.target.value) || 170 })}
                      className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Kleidergröße
                    </span>
                    <input
                      type="text"
                      value={profile.clothingSize}
                      onChange={(e) => updateProfile({ clothingSize: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Figurtyp
                    </span>
                    <select
                      value={profile.bodyType}
                      onChange={(e) => updateProfile({ bodyType: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE]"
                    >
                      {['Sanduhr', 'Birne', 'Rechteck', 'Apfel', 'Umgekehrtes Dreieck'].map((b) => (
                        <option key={b} value={b} className="bg-[#3A0B14]">
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {/* Face / Color Editor */}
              {editSheet === 'face' && (
                <div className="space-y-3">
                  {[
                    { key: 'hairColor' as const, label: 'Haarfarbe', val: profile.hairColor },
                    { key: 'eyeColor' as const, label: 'Augenfarbe', val: profile.eyeColor },
                    { key: 'skinTone' as const, label: 'Hautton', val: profile.skinTone },
                    { key: 'faceShape' as const, label: 'Gesichtsform', val: profile.faceShape },
                  ].map((f) => (
                    <label key={f.key} className="block space-y-1">
                      <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        {f.label}
                      </span>
                      <input
                        type="text"
                        value={f.val}
                        onChange={(e) => updateProfile({ [f.key]: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE]"
                      />
                    </label>
                  ))}
                </div>
              )}

              {/* Shoes Editor */}
              {editSheet === 'shoes' && (
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Schuhgröße
                    </span>
                    <input
                      type="text"
                      value={profile.shoeSizeRange}
                      onChange={(e) => updateProfile({ shoeSizeRange: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Größen-Regel
                    </span>
                    <input
                      type="text"
                      value={profile.shoeFitRule}
                      onChange={(e) => updateProfile({ shoeFitRule: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE]"
                    />
                  </label>
                </div>
              )}

              {/* Shops & Cuts Editor */}
              {editSheet === 'shops' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Lieblings-Schnitte
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_CUTS.map((cut) => {
                        const active = profile.preferredCuts.includes(cut);
                        return (
                          <button
                            key={cut}
                            type="button"
                            onClick={() => {
                              const next = active
                                ? profile.preferredCuts.filter((c) => c !== cut)
                                : [...profile.preferredCuts, cut];
                              updateProfile({ preferredCuts: next });
                            }}
                            className="px-3 py-1.5 rounded-full text-[12px] font-semibold border"
                            style={{
                              backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                              color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                              borderColor: 'var(--border-gold-hairline)',
                            }}
                          >
                            {cut}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Lieblings-Shops (+ eigene Website)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {profile.wishlistShops.map((shop) => (
                        <button
                          key={shop}
                          type="button"
                          onClick={() =>
                            updateProfile({
                              wishlistShops: profile.wishlistShops.filter((s) => s !== shop),
                            })
                          }
                          className="px-3 py-1.5 rounded-full surface-satin text-[12px] inline-flex items-center gap-1"
                        >
                          {shop}
                          <X className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newShopDomain}
                        onChange={(e) => setNewShopDomain(e.target.value)}
                        placeholder="z. B. sezane.com oder cos.com"
                        className="flex-1 px-3.5 py-2 rounded-xl surface-satin text-[#FAF6EE]"
                      />
                      <button
                        type="button"
                        onClick={handleAddShop}
                        className="btn-gold px-4 rounded-xl text-[13px] inline-flex items-center gap-1"
                      >
                        <Plus className="w-4 h-4" />
                        Shop
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Beauty Editor */}
              {editSheet === 'beauty' && (
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Duft-Richtung
                    </span>
                    <input
                      type="text"
                      value={profile.fragranceDirection}
                      onChange={(e) => updateProfile({ fragranceDirection: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE]"
                    />
                  </label>
                  <div className="space-y-1.5">
                    <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Make-up-Vibe
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(['Natürlich', 'Soft Glam', 'Abend-Glam'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => updateProfile({ makeupComfort: lvl })}
                          className="py-2.5 rounded-xl text-[12px] font-semibold border"
                          style={{
                            backgroundColor:
                              profile.makeupComfort === lvl ? 'var(--accent-gold)' : 'var(--bg-satin)',
                            color:
                              profile.makeupComfort === lvl
                                ? 'var(--text-on-gold)'
                                : 'var(--text-on-dark-primary)',
                            borderColor: 'var(--border-gold-hairline)',
                          }}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Einstellungen (Sync, Pairing, Web Push, ComfyUI, Export, Shortcut & Scriptable) */}
              {editSheet === 'settings' && (
                <div className="space-y-3.5">
                  {/* Geräte koppeln (Pairing-Token) */}
                  <div className="surface-satin rounded-2xl p-3.5 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
                      Geräte koppeln (Pairing-Token)
                    </p>
                    <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Kein Konto, kein Passwort. Kopiere diesen Token, um ein weiteres Gerät oder deinen iOS-Kurzbefehl zu verbinden:
                    </p>
                    <div className="flex items-center justify-between gap-2 bg-[#3A0B14] rounded-xl px-3 py-2">
                      <code className="text-[13px] font-semibold tracking-wide">
                        {profile.pairingToken}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyToken}
                        className="btn-gold px-3 py-1 rounded-full text-[11px] inline-flex items-center gap-1"
                      >
                        {copiedToken ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedToken ? 'Kopiert' : 'Kopieren'}
                      </button>
                    </div>
                  </div>

                  {/* Beispiel-Garderobe Toggle */}
                  <div className="surface-satin rounded-2xl p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[13px] font-semibold">Beispiel-Garderobe</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        Kuratierte Demo-Teile zum Ausprobieren anzeigen
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={profile.demoInventoryEnabled}
                      onClick={() => toggleDemoInventory(!profile.demoInventoryEnabled)}
                      className="w-12 h-7 rounded-full p-0.5 flex items-center transition-colors"
                      style={{
                        backgroundColor: profile.demoInventoryEnabled
                          ? 'var(--accent-gold)'
                          : '#2B070E',
                        justifyContent: profile.demoInventoryEnabled ? 'flex-end' : 'flex-start',
                      }}
                    >
                      <span className="w-6 h-6 rounded-full bg-[#FAF6EE]" />
                    </button>
                  </div>

                  {/* Morgen-Look per Push */}
                  <div className="surface-satin rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-semibold inline-flex items-center gap-1.5">
                        <Bell className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                        Morgen-Look per Push
                      </span>
                      <input
                        type="time"
                        value={profile.morningReminderTime}
                        onChange={(e) => updateProfile({ morningReminderTime: e.target.value })}
                        className="bg-[#3A0B14] px-2.5 py-1 rounded-lg text-[#FAF6EE]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if ('Notification' in window) {
                          const perm = await Notification.requestPermission();
                          if (perm === 'granted') {
                            await updateProfile({ morningReminderEnabled: true });
                            showToast(`Morgen-Look um ${profile.morningReminderTime} Uhr aktiv ✓`);
                            return;
                          }
                        }
                        showToast('Push-Mitteilungen funktionieren, sobald Leora auf deinem Home-Bildschirm liegt (iOS 16.4+)');
                      }}
                      className="btn-gold w-full py-2 rounded-full text-[12px]"
                    >
                      {profile.morningReminderEnabled
                        ? 'Morgen-Push aktiv ✓'
                        : 'Push aktivieren'}
                    </button>
                  </div>

                  {/* Eigener ComfyUI-Endpoint */}
                  <div className="surface-satin rounded-2xl p-3.5 space-y-1.5">
                    <label className="text-[12px] font-semibold block">
                      Eigener ComfyUI-Endpoint (optional, für Anprobe)
                    </label>
                    <input
                      type="url"
                      value={profile.comfyuiEndpoint}
                      onChange={(e) => updateProfile({ comfyuiEndpoint: e.target.value })}
                      placeholder="https://mein-comfyui.trycloudflare.com"
                      className="w-full px-3 py-2 rounded-xl bg-[#3A0B14] text-[#FAF6EE] placeholder:text-[#D9C2C7]/50"
                    />
                  </div>

                  {/* iOS-Kurzbefehl & Scriptable-Widget */}
                  <div className="surface-satin rounded-2xl p-3.5 space-y-1.5 text-[12px]">
                    <p className="font-semibold" style={{ color: 'var(--accent-gold)' }}>
                      iOS-Kurzbefehl & Scriptable-Widget
                    </p>
                    <p style={{ color: 'var(--text-on-dark-secondary)' }}>
                      • <strong>Teilen-Sheet:</strong> Dein Apple-Kurzbefehl sendet Links oder Bilder per <code>POST /api/import/shortcut</code> mit dem Header <code>X-Pairing-Token</code> direkt in deinen Schrank.
                    </p>
                    <p style={{ color: 'var(--text-on-dark-secondary)' }}>
                      • <strong>Home- & Lock-Screen:</strong> Scriptable lädt über <code>GET /api/widget/today</code> dein aktuelles Wetter, deinen Tages-Look und den Direkt-Link.
                    </p>
                  </div>

                  {/* Backup exportieren & Alle Daten löschen */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="tap-scale py-3 rounded-2xl surface-satin text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                      Backup exportieren (JSON)
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await clearAllUserData();
                        setEditSheet(null);
                      }}
                      className="tap-scale py-3 rounded-2xl surface-satin text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                      style={{ color: 'var(--state-danger)' }}
                    >
                      <Trash2 className="w-4 h-4" />
                      Alle Daten löschen
                    </button>
                  </div>
                </div>
              )}
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
};
