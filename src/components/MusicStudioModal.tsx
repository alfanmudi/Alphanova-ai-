import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  MessageSquare,
  Music,
  Play,
  RefreshCw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { Language } from '../types/chat';
import {
  renderMixedSongToWav,
  startMusicPlayback,
  type ActiveMusicPlayback,
  type MusicGenre,
} from '../utils/musicEngine';

interface SongResult {
  title: string;
  genre: MusicGenre;
  mood: string;
  bpm: number;
  musicalKey: string;
  chords: string[];
  lyrics: string;
  vocalStyle: string;
}

interface MusicStudioModalProps {
  open: boolean;
  language: Language;
  onClose: () => void;
  onSendLyricsToChat: (title: string, lyrics: string, genreLabel: string) => void;
}

const GENRE_OPTIONS: Array<{ id: MusicGenre; labelSw: string; labelEn: string }> = [
  { id: 'bongo', labelSw: 'Bongo Flava', labelEn: 'Bongo Flava' },
  { id: 'afrobeat', labelSw: 'Afrobeat', labelEn: 'Afrobeat' },
  { id: 'gospel', labelSw: 'Gospel / Injili', labelEn: 'Gospel' },
  { id: 'hiphop', labelSw: 'Hip-Hop', labelEn: 'Hip-Hop' },
  { id: 'pop', labelSw: 'Pop', labelEn: 'Pop' },
  { id: 'taarab', labelSw: 'Taarab', labelEn: 'Taarab' },
];

const VOICE_OPTIONS: Array<{ id: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir'; labelSw: string; labelEn: string }> = [
  { id: 'Kore', labelSw: 'Kore (Sauti Laini)', labelEn: 'Kore (Warm)' },
  { id: 'Zephyr', labelSw: 'Zephyr (Angavu)', labelEn: 'Zephyr (Bright)' },
  { id: 'Puck', labelSw: 'Puck (Changamfu)', labelEn: 'Puck (Upbeat)' },
  { id: 'Charon', labelSw: 'Charon (Nzito)', labelEn: 'Charon (Deep)' },
  { id: 'Fenrir', labelSw: 'Fenrir (Yenye Nguvu)', labelEn: 'Fenrir (Bold)' },
];

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function MusicStudioModal({
  open,
  language,
  onClose,
  onSendLyricsToChat,
}: MusicStudioModalProps) {
  const isSw = language === 'sw';
  const [songLang, setSongLang] = useState<Language>(language);
  const [prompt, setPrompt] = useState('');
  const [genre, setGenre] = useState<MusicGenre>('bongo');
  const [voice, setVoice] = useState<'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir'>('Kore');
  const [generating, setGenerating] = useState(false);
  const [resinging, setResinging] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vocalWarning, setVocalWarning] = useState<string | null>(null);

  const [song, setSong] = useState<SongResult | null>(null);
  const [editableLyrics, setEditableLyrics] = useState('');
  const [vocalBase64, setVocalBase64] = useState<string | null>(null);
  const [includeVocal, setIncludeVocal] = useState(true);
  const [beatVolume, setBeatVolume] = useState(0.75);
  const [vocalVolume, setVocalVolume] = useState(1.0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);

  const playbackRef = useRef<ActiveMusicPlayback | null>(null);

  useEffect(() => {
    setSongLang(language);
  }, [language]);

  const stopPlayback = () => {
    if (playbackRef.current) {
      playbackRef.current.stop();
      playbackRef.current = null;
    }
    setIsPlaying(false);
    setElapsedSec(0);
  };

  useEffect(() => {
    if (!open) {
      stopPlayback();
    }
    return () => {
      stopPlayback();
    };
  }, [open]);

  useEffect(() => {
    playbackRef.current?.setBeatVolume(beatVolume);
  }, [beatVolume]);

  useEffect(() => {
    playbackRef.current?.setVocalVolume(includeVocal ? vocalVolume : 0);
  }, [vocalVolume, includeVocal]);

  if (!open) return null;

  const selectedGenreLabel =
    GENRE_OPTIONS.find((g) => g.id === (song?.genre ?? genre))?.[isSw ? 'labelSw' : 'labelEn'] ??
    'Bongo Flava';

  const handleCompose = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (!cleaned) {
      setError(
        isSw
          ? 'Andika wazo la wimbo unaotaka niimbe.'
          : 'Please describe the song you want me to sing.'
      );
      return;
    }

    stopPlayback();
    setError(null);
    setVocalWarning(null);
    setGenerating(true);

    try {
      const res = await fetch('/api/music/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleaned,
          genre,
          voice,
          language: songLang,
        }),
      });
      const data = (await res.json()) as {
        song?: SongResult;
        audioBase64?: string;
        vocalWarning?: string;
        error?: string;
      };
      if (!res.ok || !data.song) {
        throw new Error(
          data.error ||
            (isSw ? 'Imeshindwa kutengeneza wimbo.' : 'Could not compose the song.')
        );
      }

      setSong(data.song);
      setEditableLyrics(data.song.lyrics);
      setVocalBase64(data.audioBase64 ?? null);
      if (data.vocalWarning) {
        setVocalWarning(data.vocalWarning);
      }
      setElapsedSec(0);
      setDurationSec(0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isSw
          ? 'Hitilafu imetokea.'
          : 'An error occurred.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleResing = async () => {
    if (!song || !editableLyrics.trim()) return;
    stopPlayback();
    setError(null);
    setVocalWarning(null);
    setResinging(true);

    try {
      const res = await fetch('/api/music/vocal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lyrics: editableLyrics,
          voice,
          genre: song.genre,
          language: songLang,
          vocalStyle: song.vocalStyle,
        }),
      });
      const data = (await res.json()) as { audioBase64?: string; error?: string };
      if (!res.ok || !data.audioBase64) {
        throw new Error(
          data.error ||
            (isSw ? 'Imeshindwa kurekodi sauti mpya.' : 'Could not synthesize vocals.')
        );
      }
      setVocalBase64(data.audioBase64);
      setSong((prev) => (prev ? { ...prev, lyrics: editableLyrics } : prev));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isSw
          ? 'Hitilafu imetokea.'
          : 'An error occurred.'
      );
    } finally {
      setResinging(false);
    }
  };

  const handleTogglePlay = async () => {
    if (!song) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }

    setError(null);
    try {
      const playback = await startMusicPlayback({
        blueprint: {
          genre: song.genre,
          bpm: song.bpm,
          chords: song.chords,
        },
        vocalBase64,
        beatVolume,
        vocalVolume: includeVocal ? vocalVolume : 0,
        includeVocal: includeVocal && Boolean(vocalBase64),
        onProgress: (elapsed, total) => {
          setElapsedSec(elapsed);
          setDurationSec(total);
        },
        onEnded: () => {
          playbackRef.current = null;
          setIsPlaying(false);
          setElapsedSec(0);
        },
      });
      playbackRef.current = playback;
      setDurationSec(playback.durationSec);
      setIsPlaying(true);
    } catch (err) {
      console.error('Music playback failed:', err);
      setError(
        isSw
          ? 'Kivinjari kimeshindwa kucheza sauti. Gusa Play tena.'
          : 'Audio playback could not start. Please tap Play again.'
      );
    }
  };

  const handleDownloadWav = async () => {
    if (!song) return;
    setExporting(true);
    setError(null);
    try {
      const blob = await renderMixedSongToWav({
        blueprint: {
          genre: song.genre,
          bpm: song.bpm,
          chords: song.chords,
        },
        vocalBase64,
        beatVolume,
        vocalVolume,
        includeVocal: includeVocal && Boolean(vocalBase64),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = song.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'alphanova-song';
      a.href = url;
      a.download = `${safeName}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      console.error('WAV export failed:', err);
      setError(
        isSw
          ? 'Imeshindwa kupakua faili la wimbo (.wav).'
          : 'Could not export the WAV file.'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="music-studio-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#040914]/85 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] rounded-2xl bg-[#0B1730] border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/12 bg-[#09142B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Music className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="music-studio-title" className="font-display text-base font-bold truncate">
                {isSw ? 'Studio ya Muziki (Bure)' : 'ALPHANOVA Music Studio (Free)'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {isSw
                  ? 'Mashairi + beat ya moja kwa moja + uimbaji wa AI — bila malipo'
                  : 'Original lyrics + live synthesized beat + AI vocals — 100% free'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopPlayback();
              onClose();
            }}
            aria-label={isSw ? 'Funga' : 'Close'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-5 overflow-y-auto">
          <form onSubmit={handleCompose} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="music-prompt" className="block text-xs font-semibold text-slate-200">
                {isSw ? 'Unataka niimbe kuhusu nini?' : 'What should I sing about?'}
              </label>
              <textarea
                id="music-prompt"
                rows={2}
                maxLength={400}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  isSw
                    ? 'Mfano: Wimbo wa furaha wa Bongo Flava kuhusu kufanikisha ndoto zangu...'
                    : 'Example: An upbeat Afrobeat song about chasing dreams and never giving up...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 resize-none focus:outline-none focus:border-white/40"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="music-genre" className="block text-xs text-slate-300">
                  {isSw ? 'Aina ya Beat' : 'Genre / Beat'}
                </label>
                <select
                  id="music-genre"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value as MusicGenre)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white focus:outline-none focus:border-white/40"
                >
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isSw ? g.labelSw : g.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="music-voice" className="block text-xs text-slate-300">
                  {isSw ? 'Sauti ya Mwimbaji' : 'Voice'}
                </label>
                <select
                  id="music-voice"
                  value={voice}
                  onChange={(e) => setVoice(e.target.value as typeof voice)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white focus:outline-none focus:border-white/40"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {isSw ? v.labelSw : v.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="music-lang" className="block text-xs text-slate-300">
                  {isSw ? 'Lugha ya Wimbo' : 'Song Language'}
                </label>
                <select
                  id="music-lang"
                  value={songLang}
                  onChange={(e) => setSongLang(e.target.value as Language)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white focus:outline-none focus:border-white/40"
                >
                  <option value="sw">Kiswahili</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full min-h-[46px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {isSw ? 'Inatunga mashairi na sauti...' : 'Composing lyrics & vocals...'}
                  </span>
                </>
              ) : (
                <>
                  <Music className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isSw ? 'Tengeneza & Imba Wimbo (Bure)' : 'Compose & Sing (Free)'}
                  </span>
                </>
              )}
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-950/70 border border-red-400/40 px-3.5 py-2.5 text-xs text-red-100 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {vocalWarning && (
            <div className="rounded-xl bg-amber-950/70 border border-amber-400/40 px-3.5 py-2.5 text-xs text-amber-100 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>{vocalWarning}</span>
            </div>
          )}

          {/* Generated Song Player */}
          {song && (
            <div className="rounded-2xl bg-[#071024] border border-white/15 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <h3 className="font-display text-lg font-bold text-white truncate">
                    {song.title}
                  </h3>
                  <p className="text-xs text-slate-300 tabular-nums">
                    {selectedGenreLabel} · {song.bpm} BPM · {song.musicalKey} · {song.chords.join(' - ')}
                  </p>
                </div>

                {/* Live Equalizer Bars */}
                <div className="flex items-end gap-1 h-6 shrink-0" aria-hidden="true">
                  {[10, 18, 14, 22, 12].map((h, i) => (
                    <span
                      key={i}
                      className={`w-1 rounded-full transition-all duration-200 ${
                        isPlaying
                          ? 'bg-sky-300 animate-pulse'
                          : 'bg-white/20'
                      }`}
                      style={{ height: isPlaying ? `${h}px` : '6px' }}
                    />
                  ))}
                </div>
              </div>

              {/* Playback Bar */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleTogglePlay()}
                  className="min-h-[44px] px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#071024] text-sm font-bold inline-flex items-center gap-2 transition-colors shrink-0"
                >
                  {isPlaying ? (
                    <>
                      <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                      <span>{isSw ? 'Simama' : 'Stop'}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                      <span>{isSw ? 'Cheza Wimbo' : 'Play Song'}</span>
                    </>
                  )}
                </button>

                <div className="flex-1 min-w-[140px] space-y-1">
                  <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-400 transition-all duration-100"
                      style={{
                        width:
                          durationSec > 0
                            ? `${Math.min(100, Math.round((elapsedSec / durationSec) * 100))}%`
                            : '0%',
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                    <span>{formatSec(elapsedSec)}</span>
                    <span>{durationSec > 0 ? formatSec(durationSec) : '--:--'}</span>
                  </div>
                </div>
              </div>

              {/* Mix Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/10">
                <label className="space-y-1 text-xs text-slate-300">
                  <span className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-sky-300" />
                      {isSw ? 'Sauti ya Beat' : 'Beat Volume'}
                    </span>
                    <span className="font-mono tabular-nums">{Math.round(beatVolume * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={beatVolume}
                    onChange={(e) => setBeatVolume(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </label>

                <label className="space-y-1 text-xs text-slate-300">
                  <span className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
                      {isSw ? 'Sauti ya Mwimbaji' : 'Vocal Volume'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {includeVocal && vocalBase64 ? `${Math.round(vocalVolume * 100)}%` : isSw ? 'Imezimwa' : 'Muted'}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1.3}
                    step={0.05}
                    value={vocalVolume}
                    disabled={!vocalBase64 || !includeVocal}
                    onChange={(e) => setVocalVolume(Number(e.target.value))}
                    className="w-full accent-emerald-400 disabled:opacity-40"
                  />
                </label>
              </div>

              {vocalBase64 && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeVocal}
                    onChange={(e) => setIncludeVocal(e.target.checked)}
                    className="rounded border-white/25 bg-[#0B1730]"
                  />
                  <span>
                    {isSw
                      ? 'Washa sauti ya mwimbaji (ondoa tiki kwa beat pekee)'
                      : 'Include AI vocals (uncheck for instrumental beat only)'}
                  </span>
                </label>
              )}

              {/* Editable Lyrics */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="music-lyrics" className="text-xs font-semibold text-slate-200">
                    {isSw ? 'Mashairi (Unaweza kuyahariri)' : 'Lyrics (Editable)'}
                  </label>
                  <button
                    type="button"
                    disabled={resinging || !editableLyrics.trim()}
                    onClick={() => void handleResing()}
                    className="min-h-[34px] px-3 rounded-lg border border-white/20 bg-[#0B1730] hover:bg-[#14274E] disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    {resinging ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{isSw ? 'Imba Tena' : 'Sing Again'}</span>
                  </button>
                </div>

                <textarea
                  id="music-lyrics"
                  rows={6}
                  maxLength={1200}
                  value={editableLyrics}
                  onChange={(e) => setEditableLyrics(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#0B1730] border border-white/15 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-white/40"
                />
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleDownloadWav()}
                  className="min-h-[42px] px-4 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-60 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  {exporting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{isSw ? 'Pakua Wimbo (.wav)' : 'Download Song (.wav)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSendLyricsToChat(song.title, editableLyrics, selectedGenreLabel);
                    stopPlayback();
                    onClose();
                  }}
                  className="min-h-[42px] px-4 rounded-xl border border-white/20 bg-[#0B1730] hover:bg-[#14274E] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>{isSw ? 'Weka Kwenye Chat' : 'Save Lyrics to Chat'}</span>
                </button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-400 leading-relaxed">
            {isSw
              ? '100% Bure bila credits: Hutunga mashairi halisi, hutengeneza beat ya moja kwa moja kwenye kifaa chako, na kuimba kwa sauti ya AI. Haina gharama yoyote.'
              : '100% Free with no credits used: Composes original lyrics, synthesizes a live beat in your browser, and sings with AI voice vocals.'}
          </p>
        </div>
      </div>
    </div>
  );
}
