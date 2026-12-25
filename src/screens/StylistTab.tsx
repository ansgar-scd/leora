import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Sparkles,
  Mic,
  Square,
  Paperclip,
  Send,
  ShieldCheck,
  Check,
  Plus,
  X,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SegmentedControl } from '../components/layout/SegmentedControl';
import { requestStylistChat, transcribeVoiceBlob } from '../services/api';
import { startVoiceRecording, type VoiceRecorderController } from '../services/voice';
import { compressToWebP, fileToDataUrl } from '../services/imagePipeline';
import type { CutTag, WardrobeItem } from '../types/wardrobe';

const WIZARD_OCCASIONS = ['Alltag', 'Arbeit', 'Date Night', 'Geburtstag', 'Event'];
const CUT_OPTIONS: CutTag[] = [
  'Körperbetont',
  'Lässig',
  'Rückenfrei',
  'Dekolleté-Fokus',
  'Tailliert',
  'Oversized',
  'Warm / Layering',
];
const COLOR_MOODS = ['Egal', 'Weinrot & Gold', 'Schwarz & Creme', 'Warmes Camel'];

export const StylistTab: React.FC = () => {
  const {
    items,
    profile,
    weather,
    chatMessages,
    addChatMessage,
    openOutfitDetail,
    stylistLockedItemId,
    clearStylistLockedItem,
    showToast,
  } = useAppStore();

  const [mode, setMode] = useState<'wizard' | 'chat'>('wizard');

  // Modus A — Auswahl (Schnell-Wizard)
  const [occasion, setOccasion] = useState('Geburtstag');
  const [customOccasion, setCustomOccasion] = useState('');
  const [addingCustomOccasion, setAddingCustomOccasion] = useState(false);
  const [selectedCuts, setSelectedCuts] = useState<CutTag[]>(['Körperbetont', 'Rückenfrei']);
  const [colorMood, setColorMood] = useState('Egal');
  const [onlineSearchEnabled, setOnlineSearchEnabled] = useState(false);
  const [selectedShops, setSelectedShops] = useState<string[]>(profile.wishlistShops.slice(0, 3));
  const [budgetMax, setBudgetMax] = useState('');
  const [wizardBusy, setWizardBusy] = useState(false);

  // Modus B — Freier Chat
  const [profilePopoverOpen, setProfilePopoverOpen] = useState(false);
  const [chatOnlineEnabled, setChatOnlineEnabled] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [attachedPhoto, setAttachedPhoto] = useState<string | null>(null);
  const [chatSending, setChatSending] = useState(false);

  // Voice Recording
  const [recording, setRecording] = useState(false);
  const [waveLevels, setWaveLevels] = useState<number[]>(Array(18).fill(0.2));
  const recorderRef = useRef<VoiceRecorderController | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const lockedItem = stylistLockedItemId
    ? items.find((i) => i.id === stylistLockedItemId) ?? null
    : null;

  const toggleCut = (cut: CutTag) => {
    setSelectedCuts((prev) =>
      prev.includes(cut) ? prev.filter((c) => c !== cut) : [...prev, cut]
    );
  };

  const toggleShop = (shop: string) => {
    setSelectedShops((prev) =>
      prev.includes(shop) ? prev.filter((s) => s !== shop) : [...prev, shop]
    );
  };

  const handleWizardCompose = async () => {
    if (wizardBusy) return;
    const finalOccasion = customOccasion.trim() || occasion;
    const cutText = selectedCuts.length > 0 ? selectedCuts.join(', ') : 'typ- und wettergerecht';
    const colorText = colorMood !== 'Egal' ? ` Farbstimmung: ${colorMood}.` : '';
    const prompt = `Stelle mir einen kompletten ${finalOccasion}-Look zusammen. Gewünschte Schnitte/Fokus: ${cutText}.${colorText}`;

    setWizardBusy(true);
    try {
      const { outfit } = await requestStylistChat({
        message: prompt,
        occasion: finalOccasion,
        cuts: selectedCuts,
        colorMood: colorMood === 'Egal' ? undefined : colorMood,
        lockedItemId: lockedItem?.id,
        onlineSearchEnabled,
        shops: selectedShops.length > 0 ? selectedShops : profile.wishlistShops,
        budgetMax: budgetMax ? Number(budgetMax) : undefined,
        items,
        profile,
        weather,
      });
      openOutfitDetail(outfit);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'KI-Stylist aktuell nicht erreichbar. Bitte erneut versuchen.'
      );
    } finally {
      setWizardBusy(false);
    }
  };

  const sendChatText = async (textToSend: string, isVoice = false, voiceDurationSec?: number) => {
    const clean = textToSend.trim();
    if (!clean && !attachedPhoto) return;

    const nowTime = new Date().toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const photoToSend = attachedPhoto ?? undefined;

    await addChatMessage({
      id: `msg-user-${Date.now()}`,
      role: 'user',
      text: clean || 'Passt dieses Teil auf dem Foto zu meinem Schrank?',
      timestamp: nowTime,
      isVoice,
      voiceDurationSec,
      attachedPhoto: photoToSend,
    });

    setChatInput('');
    setAttachedPhoto(null);
    setChatSending(true);

    setTimeout(() => {
      chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
    }, 60);

    try {
      const { replyText, outfit } = await requestStylistChat({
        message: clean || 'Passt dieses Teil auf dem Foto zu meinem Schrank?',
        lockedItemId: lockedItem?.id,
        attachedPhoto: photoToSend,
        onlineSearchEnabled: chatOnlineEnabled,
        shops: profile.wishlistShops.slice(0, 2),
        items,
        profile,
        weather,
      });

      await addChatMessage({
        id: `msg-ai-${Date.now()}`,
        role: 'assistant',
        text: replyText,
        timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
        suggestedOutfit: outfit.itemIds.length > 0 || outfit.onlineTips.length > 0 ? outfit : undefined,
      });
    } catch (err) {
      await addChatMessage({
        id: `msg-err-${Date.now()}`,
        role: 'assistant',
        text:
          err instanceof Error
            ? `Gerade gab es ein Verbindungsproblem mit der KI (${err.message}). Sende deine Nachricht bitte kurz noch einmal.`
            : 'Die KI ist gerade kurz nicht erreichbar. Bitte versuche es in einem Moment erneut.',
        timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
      });
    } finally {
      setChatSending(false);
      setTimeout(() => {
        chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
      }, 80);
    }
  };

  const handleToggleVoice = async () => {
    if (recording) {
      setRecording(false);
      const blob = await recorderRef.current?.stop();
      recorderRef.current = null;
      if (blob) {
        try {
          const res = await transcribeVoiceBlob(blob);
          await sendChatText(res.text, true);
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Spracherkennung fehlgeschlagen — bitte kurz eintippen.'
          );
        }
      }
      return;
    }

    try {
      const ctrl = await startVoiceRecording((levels) => setWaveLevels(levels));
      recorderRef.current = ctrl;
      setRecording(true);
    } catch {
      showToast('Mikrofon-Zugriff wurde nicht freigegeben — bitte tippe deine Frage direkt ein.');
    }
  };

  const handleAttachPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressToWebP(file);
    const dataUrl = await fileToDataUrl(compressed);
    setAttachedPhoto(dataUrl);
    e.target.value = '';
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <header className="px-4 pt-2 pb-3 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-[32px] leading-tight">Stylist</h1>
          {mode === 'chat' && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfilePopoverOpen((v) => !v)}
                className="tap-scale inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold surface-satin"
              >
                <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                Profil aktiv
              </button>

              {profilePopoverOpen && (
                <div
                  className="absolute right-0 mt-2 w-[265px] rounded-2xl p-3.5 z-30 shadow-xl space-y-1.5"
                  style={{
                    backgroundColor: '#2B070E',
                    border: '1px solid var(--border-gold-strong)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
                      Aktive Styling-Regeln
                    </span>
                    <button type="button" onClick={() => setProfilePopoverOpen(false)}>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-on-dark-primary)' }}>
                    • {(profile.heightCm / 100).toFixed(2).replace('.', ',')} m · {profile.clothingSize} · {profile.bodyType}
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    • Schuhe: {profile.shoeSizeRange} ({profile.shoeFitRule})
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    • Wetter: {weather.temperatureC} °C · {weather.condition} ({weather.city})
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <SegmentedControl<'wizard' | 'chat'>
          ariaLabel="Stylist Modus"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'wizard', label: 'Auswahl' },
            { value: 'chat', label: 'Chat' },
          ]}
        />

        {lockedItem && (
          <div className="surface-satin rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={lockedItem.studioImage}
                alt={lockedItem.name}
                className="w-8 h-8 rounded-lg object-contain bg-[#FAF6EE] p-0.5 shrink-0"
              />
              <p className="text-[12px] truncate">
                Fixiert: <span className="font-semibold">{lockedItem.name}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={clearStylistLockedItem}
              className="p-1"
              aria-label="Fixierung entfernen"
            >
              <X className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
            </button>
          </div>
        )}
      </header>

      {/* ==================== MODUS A: AUSWAHL (WIZARD) ==================== */}
      {mode === 'wizard' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-5">
            {/* Anlass (Single-Select + Eigener Anlass) */}
            <section className="space-y-2">
              <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
                Anlass
              </p>
              <div className="flex flex-wrap gap-2">
                {WIZARD_OCCASIONS.map((occ) => {
                  const active = !customOccasion && occasion === occ;
                  return (
                    <button
                      key={occ}
                      type="button"
                      onClick={() => {
                        setOccasion(occ);
                        setCustomOccasion('');
                        setAddingCustomOccasion(false);
                      }}
                      className="tap-scale px-3.5 py-2 rounded-full text-[13px] font-semibold border"
                      style={{
                        backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                        color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                        borderColor: active ? 'var(--accent-gold)' : 'var(--border-gold-hairline)',
                      }}
                    >
                      {occ}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setAddingCustomOccasion((v) => !v)}
                  className="tap-scale px-3.5 py-2 rounded-full text-[13px] font-medium border border-dashed inline-flex items-center gap-1"
                  style={{
                    borderColor: 'var(--border-gold-hairline)',
                    color: 'var(--text-on-dark-secondary)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Eigener Anlass
                </button>
              </div>
              {addingCustomOccasion && (
                <input
                  type="text"
                  value={customOccasion}
                  onChange={(e) => setCustomOccasion(e.target.value)}
                  placeholder="z. B. Vernissage, Hochzeit als Gast…"
                  className="w-full px-3.5 py-2.5 rounded-xl surface-satin text-[#FAF6EE] placeholder:text-[#D9C2C7]/60 outline-none"
                />
              )}
            </section>

            {/* Schnitt & Fokus (Multi-Select) */}
            <section className="space-y-2">
              <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
                Schnitt & Fokus
              </p>
              <div className="flex flex-wrap gap-2">
                {CUT_OPTIONS.map((cut) => {
                  const active = selectedCuts.includes(cut);
                  return (
                    <button
                      key={cut}
                      type="button"
                      onClick={() => toggleCut(cut)}
                      className="tap-scale px-3.5 py-2 rounded-full text-[13px] font-semibold border inline-flex items-center gap-1.5"
                      style={{
                        backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                        color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                        borderColor: active ? 'var(--accent-gold)' : 'var(--border-gold-hairline)',
                      }}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      {cut}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Optionale Farbstimmung */}
            <section className="space-y-2">
              <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
                Farbstimmung (optional)
              </p>
              <div className="flex flex-wrap gap-2">
                {COLOR_MOODS.map((m) => {
                  const active = colorMood === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setColorMood(m)}
                      className="tap-scale px-3.5 py-1.5 rounded-full text-[12px] font-medium border"
                      style={{
                        backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                        color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                        borderColor: 'var(--border-gold-hairline)',
                      }}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Progressive Disclosure: Online-Ergänzungen (standardmäßig AUS!) */}
            <section className="surface-satin rounded-[22px] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[14px] font-semibold">Online-Ergänzungen</p>
                  <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Fehlt noch was? Online mitschauen
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={onlineSearchEnabled}
                  aria-label="Fehlt noch was? Online mitschauen"
                  onClick={() => setOnlineSearchEnabled((v) => !v)}
                  className="w-12 h-7 rounded-full p-0.5 transition-colors flex items-center"
                  style={{
                    backgroundColor: onlineSearchEnabled ? 'var(--accent-gold)' : '#2B070E',
                    justifyContent: onlineSearchEnabled ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span className="w-6 h-6 rounded-full bg-[#FAF6EE] shadow" />
                </button>
              </div>

              <AnimatePresence initial={false}>
                {onlineSearchEnabled && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="overflow-hidden space-y-3 pt-1"
                  >
                    <div className="space-y-1.5">
                      <p className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        Lieblings-Shops
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.wishlistShops.map((shop) => {
                          const active = selectedShops.includes(shop);
                          return (
                            <button
                              key={shop}
                              type="button"
                              onClick={() => toggleShop(shop)}
                              className="tap-scale px-3 py-1.5 rounded-full text-[12px] font-semibold border inline-flex items-center gap-1"
                              style={{
                                backgroundColor: active ? 'var(--accent-gold)' : '#3A0B14',
                                color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                                borderColor: 'var(--border-gold-hairline)',
                              }}
                            >
                              {shop}
                              {active && <Check className="w-3 h-3" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] uppercase tracking-wider font-semibold block" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        Budget-Limit (optional)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={budgetMax}
                        onChange={(e) => setBudgetMax(e.target.value)}
                        placeholder="z. B. 120 €"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#3A0B14] border border-[#D4AF37]/30 text-[#FAF6EE] placeholder:text-[#D9C2C7]/50 outline-none"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </div>

          {/* Fixierter Gold-Button unten */}
          <div className="px-4 py-3 shrink-0 border-t" style={{ borderColor: 'var(--border-gold-hairline)' }}>
            <button
              type="button"
              disabled={wizardBusy}
              onClick={handleWizardCompose}
              className="btn-gold w-full py-3.5 rounded-full text-[15px] inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {wizardBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  KI stellt deinen Look zusammen…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Look erstellen
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ==================== MODUS B: FREIER CHAT ==================== */}
      {mode === 'chat' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-4 pb-3 space-y-3">
            {chatMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const suggestedItems: WardrobeItem[] = msg.suggestedOutfit
                ? msg.suggestedOutfit.itemIds
                    .map((id) => items.find((i) => i.id === id))
                    .filter((i): i is WardrobeItem => Boolean(i))
                : [];

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className="max-w-[90%] rounded-[20px] p-3.5 space-y-2.5"
                    style={{
                      backgroundColor: isUser ? '#581624' : 'var(--bg-satin)',
                      border: isUser
                        ? '1px solid rgba(212, 175, 55, 0.5)'
                        : '1px solid var(--border-gold-hairline)',
                    }}
                  >
                    {msg.isVoice && (
                      <div className="flex items-center gap-2 pb-1">
                        <span
                          className="w-6 h-6 rounded-full flex items-center justify-center"
                          style={{ backgroundColor: 'var(--accent-gold)', color: 'var(--text-on-gold)' }}
                        >
                          <Mic className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-gold)' }}>
                          Sprachnotiz · 0:{String(msg.voiceDurationSec || 12).padStart(2, '0')}
                        </span>
                      </div>
                    )}

                    {msg.attachedPhoto && (
                      <img
                        src={msg.attachedPhoto}
                        alt="Angehängtes Foto"
                        className="w-36 h-36 object-cover rounded-xl"
                      />
                    )}

                    <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-on-dark-primary)' }}>
                      {msg.text}
                    </p>

                    {/* Interaktive Mini-Outfit-Karte direkt im Chat */}
                    {msg.suggestedOutfit && (
                      <div
                        className="rounded-2xl p-3 space-y-2.5"
                        style={{ backgroundColor: 'var(--bg-cream)' }}
                      >
                        <div className="grid grid-cols-2 gap-2">
                          {suggestedItems.slice(0, 3).map((it) => (
                            <div
                              key={it.id}
                              className="rounded-xl p-2 bg-white flex flex-col items-center text-center border"
                              style={{ borderColor: 'var(--border-cream-subtle)' }}
                            >
                              <img
                                src={it.studioImage}
                                alt={it.name}
                                className="w-full h-16 object-contain mb-1"
                              />
                              <p
                                className="text-[11px] font-semibold line-clamp-1"
                                style={{ color: 'var(--text-on-cream-primary)' }}
                              >
                                {it.name}
                              </p>
                              <span
                                className="mt-1 px-2 py-0.5 rounded-full text-[9px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--bg-burgundy)',
                                  color: 'var(--text-on-dark-primary)',
                                }}
                              >
                                Im Schrank ✓
                              </span>
                            </div>
                          ))}

                          {msg.suggestedOutfit.onlineTips.slice(0, 1).map((tip) => (
                            <div
                              key={tip.id}
                              className="rounded-xl p-2 bg-white flex flex-col items-center text-center"
                              style={{ border: '1.5px solid var(--accent-gold)' }}
                            >
                              {tip.image && (
                                <img
                                  src={tip.image}
                                  alt={tip.name}
                                  className="w-full h-16 object-contain mb-1"
                                />
                              )}
                              <p
                                className="text-[11px] font-semibold line-clamp-1"
                                style={{ color: 'var(--text-on-cream-primary)' }}
                              >
                                {tip.name}
                              </p>
                              <span
                                className="mt-1 px-2 py-0.5 rounded-full text-[9px] font-bold"
                                style={{
                                  backgroundColor: 'var(--accent-gold)',
                                  color: 'var(--text-on-gold)',
                                }}
                              >
                                {tip.shop} · {tip.price}
                              </span>
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => openOutfitDetail(msg.suggestedOutfit!)}
                          className="btn-burgundy w-full py-2.5 rounded-full text-[12px] inline-flex items-center justify-center gap-1"
                        >
                          Look & Anprobe öffnen
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] mt-1 px-1" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    {msg.timestamp}
                  </span>
                </div>
              );
            })}

            {chatSending && (
              <div className="surface-satin rounded-2xl px-3.5 py-2.5 inline-flex items-center gap-2 text-[12px]">
                <Sparkles className="w-3.5 h-3.5 animate-pulse" style={{ color: 'var(--accent-gold)' }} />
                Schaut in deinen Schrank & prüft das Wetter…
              </div>
            )}
          </div>

          {/* Chat Composer */}
          <div className="px-4 pt-2 pb-3 space-y-2 shrink-0 border-t" style={{ borderColor: 'var(--border-gold-hairline)' }}>
            {/* Kompakter Toggle-Chip direkt über Eingabeleiste */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setChatOnlineEnabled((v) => !v)}
                className="tap-scale inline-flex items-center gap-1.5 text-[12px] font-medium px-3 py-1 rounded-full border"
                style={{
                  backgroundColor: chatOnlineEnabled ? 'rgba(212, 175, 55, 0.16)' : 'transparent',
                  borderColor: 'var(--border-gold-hairline)',
                  color: chatOnlineEnabled ? 'var(--accent-gold)' : 'var(--text-on-dark-secondary)',
                }}
              >
                {chatOnlineEnabled ? '✓' : '○'} Online-Suche:{' '}
                {profile.wishlistShops.slice(0, 2).join(', ')}
              </button>

              {attachedPhoto && (
                <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--accent-gold)' }}>
                  Foto angehängt
                  <button type="button" onClick={() => setAttachedPhoto(null)}>
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>

            {/* Live-Wellenform bei aktiver Aufnahme */}
            {recording && (
              <div className="surface-satin rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1 h-6 flex-1">
                  {waveLevels.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="flex-1 rounded-full transition-all duration-75"
                      style={{
                        height: `${Math.round(lvl * 24)}px`,
                        backgroundColor: 'var(--accent-gold)',
                      }}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-gold)' }}>
                  Ich höre zu…
                </span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handleAttachPhoto}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="tap-scale w-10 h-10 rounded-full surface-satin flex items-center justify-center shrink-0"
                aria-label="Foto anhängen"
              >
                <Paperclip className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
              </button>

              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendChatText(chatInput);
                  }
                }}
                placeholder="Schreib mir oder sprich kurz ein…"
                className="flex-1 px-4 py-2.5 rounded-full surface-satin text-[#FAF6EE] placeholder:text-[#D9C2C7]/60 outline-none"
              />

              {chatInput.trim() || attachedPhoto ? (
                <button
                  type="button"
                  onClick={() => sendChatText(chatInput)}
                  className="btn-gold w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                  aria-label="Senden"
                >
                  <Send className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className="btn-gold w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                  aria-label={recording ? 'Aufnahme stoppen' : 'Spracheingabe starten'}
                >
                  {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
