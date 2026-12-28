import { useEffect, useRef, useState } from 'react';
import {
  Download,
  ListMusic,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient.js';
import { Button } from '../../components/ui/Button.jsx';

function formatTime(secs) {
  const s = Math.max(0, Math.floor(secs || 0));
  const m = Math.floor(s / 60);
  const rem = String(s % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

export function VoicePlayerBar({
  playlist = [], // [{ id, title, sourceBadge, audioUrl, downloadName, sessionId, trackId, plannedIndex, isGenerated }]
  activeIndex = 0,
  playbackSpeed = 1,
  onSelectIndex,
  onPlaybackSpeedChange,
  onNeedSegmentSynthesized,
  onPlayFullSession,
  onPlayingStateChange,
  onError,
}) {
  const audioRef = useRef(null);
  const failedSynthKeysRef = useRef(new Set());
  const inFlightSynthRef = useRef(new Map());
  const [isPlaying, setIsPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [blobSrc, setBlobSrc] = useState('');

  const currentItem = playlist[activeIndex] || null;
  const itemKey = currentItem?.id || '';
  const itemAudioUrl = currentItem?.audioUrl || '';
  const itemIsGenerated = Boolean(currentItem?.isGenerated);
  const itemSessionId = currentItem?.sessionId || '';
  const itemTrackId = currentItem?.trackId || '';
  const itemPlannedIndex = currentItem?.plannedIndex;
  const itemAutoPlay = Boolean(currentItem?.autoPlay);

  const latestRef = useRef({
    playlist,
    activeIndex,
    onNeedSegmentSynthesized,
    onError,
    playbackSpeed,
    volume,
    muted,
    itemAutoPlay,
  });
  latestRef.current = {
    playlist,
    activeIndex,
    onNeedSegmentSynthesized,
    onError,
    playbackSpeed,
    volume,
    muted,
    itemAutoPlay,
  };

  useEffect(() => {
    onPlayingStateChange?.(isPlaying);
  }, [isPlaying, onPlayingStateChange]);

  // Fetch authenticated audio binary cleanly and synthesize planned progressive TTS segment if needed
  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';

    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setBlobSrc('');

    if (!itemKey) return undefined;

    const load = async () => {
      setLoadingAudio(true);
      try {
        let resolvedUrl = itemAudioUrl;
        const {
          playlist: curPlaylist,
          activeIndex: curIndex,
          onNeedSegmentSynthesized: synthFn,
        } = latestRef.current;

        // Progressive on-demand segment synthesis if item hasn't been generated yet
        if (!itemIsGenerated && itemTrackId && synthFn) {
          const synthKey = `${itemTrackId}:${itemPlannedIndex}`;
          if (failedSynthKeysRef.current.has(synthKey)) {
            return;
          }
          let synthPromise = inFlightSynthRef.current.get(synthKey);
          if (!synthPromise) {
            synthPromise = synthFn(itemTrackId, itemPlannedIndex).catch((synthErr) => {
              failedSynthKeysRef.current.add(synthKey);
              throw synthErr;
            }).finally(() => {
              inFlightSynthRef.current.delete(synthKey);
            });
            inFlightSynthRef.current.set(synthKey, synthPromise);
          }
          const updatedTrack = await synthPromise;
          const matchedSeg = updatedTrack?.segments?.find(
            (s) => s.index === itemPlannedIndex
          );
          if (matchedSeg) {
            resolvedUrl = `/voice/sessions/${itemSessionId}/narrations/${itemTrackId}/segments/${matchedSeg.id}/audio`;
          }
        }

        if (!resolvedUrl) return;

        // Strip `/api/v1` prefix if apiClient already prepends baseURL
        const normalizedPath = resolvedUrl.replace(/^\/api\/v1/, '');
        const res = await apiClient.get(normalizedPath, {
          responseType: 'blob',
          timeout: 60000,
        });
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setBlobSrc(objectUrl);

        // Lookahead prefetch next progressive TTS segment cleanly in background
        const nextItem = curPlaylist[curIndex + 1];
        if (nextItem && !nextItem.isGenerated && nextItem.trackId && synthFn) {
          const nextKey = `${nextItem.trackId}:${nextItem.plannedIndex}`;
          if (!failedSynthKeysRef.current.has(nextKey) && !inFlightSynthRef.current.has(nextKey)) {
            const p = synthFn(nextItem.trackId, nextItem.plannedIndex)
              .catch(() => {
                failedSynthKeysRef.current.add(nextKey);
              })
              .finally(() => {
                inFlightSynthRef.current.delete(nextKey);
              });
            inFlightSynthRef.current.set(nextKey, p);
          }
        }
      } catch (err) {
        if (!cancelled) {
          latestRef.current.onError?.(extractApiError(err, 'Unable to load audio playback segment.'));
        }
      } finally {
        if (!cancelled) setLoadingAudio(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [itemKey, itemAudioUrl, itemIsGenerated, itemSessionId, itemTrackId, itemPlannedIndex]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !blobSrc) return;
    const { playbackSpeed: spd, muted: isMuted, volume: vol, itemAutoPlay: shouldAutoPlay } =
      latestRef.current;
    audio.playbackRate = spd;
    audio.volume = isMuted ? 0 : vol;
    if (shouldAutoPlay) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [blobSrc]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !blobSrc) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleDownloadCurrent = () => {
    if (!blobSrc || !currentItem) return;
    const link = document.createElement('a');
    link.href = blobSrc;
    link.download = currentItem.downloadName || `${currentItem.title || 'audio'}.wav`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleEnded = () => {
    setIsPlaying(false);
    if (activeIndex < playlist.length - 1) {
      onSelectIndex(activeIndex + 1, { autoPlay: true });
    }
  };

  return (
    <div className="bg-surface dark:bg-[#0D0D0D] border border-line rounded-[10px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <audio
        ref={audioRef}
        src={blobSrc || undefined}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={handleEnded}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* Left: Source Label & Queue Count */}
      <div className="flex items-center gap-3 min-w-[200px] max-w-[300px]">
        <div className="w-8 h-8 rounded-[8px] border border-line bg-surface-secondary flex items-center justify-center shrink-0">
          {loadingAudio ? (
            <Loader2 className="w-4 h-4 animate-spin text-ink-secondary" />
          ) : (
            <Volume2 className="w-4 h-4 text-ink-secondary" />
          )}
        </div>
        <div className="min-w-0">
          {currentItem ? (
            <>
              <div className="text-[13px] font-medium text-ink-primary truncate">
                {currentItem.title}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                <span className="px-1.5 py-0.2 rounded bg-surface-hover text-ink-secondary">
                  {currentItem.sourceBadge}
                </span>
                <span>
                  {activeIndex + 1} / {playlist.length}
                </span>
              </div>
            </>
          ) : (
            <div className="text-[12.5px] text-ink-muted">
              Select a document reading, recording, or notes track to play.
            </div>
          )}
        </div>
      </div>

      {/* Center: Transport & Seek */}
      <div className="flex-1 min-w-[240px] max-w-xl flex flex-col gap-1">
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={!currentItem || activeIndex <= 0}
            onClick={() => onSelectIndex(activeIndex - 1, { autoPlay: true })}
            className="p-1.5 rounded-[6px] text-ink-secondary hover:text-ink-primary hover:bg-surface-hover disabled:opacity-35"
            aria-label="Previous segment"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={!currentItem || loadingAudio || !blobSrc}
            onClick={togglePlay}
            className="w-8 h-8 rounded-full bg-primary-btn text-primary-btn-text flex items-center justify-center hover:bg-primary-btn-hover disabled:opacity-40 transition-colors"
            aria-label={isPlaying ? 'Pause playback' : 'Start playback'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            type="button"
            disabled={!currentItem || activeIndex >= playlist.length - 1}
            onClick={() => onSelectIndex(activeIndex + 1, { autoPlay: true })}
            className="p-1.5 rounded-[6px] text-ink-secondary hover:text-ink-primary hover:bg-surface-hover disabled:opacity-35"
            aria-label="Next segment"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-ink-muted tabular-nums">
          <span className="w-10 text-right">{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(currentTime, duration || 1)}
            disabled={!blobSrc}
            onChange={(e) => {
              const val = Number(e.target.value);
              setCurrentTime(val);
              if (audioRef.current) audioRef.current.currentTime = val;
            }}
            className="flex-1 accent-ink-primary h-1 cursor-pointer"
            aria-label="Playback seek bar"
          />
          <span className="w-10">{formatTime(duration)}</span>
        </div>
      </div>

      {/* Right: Speed, Volume, Play Full Session & Download */}
      <div className="flex items-center gap-2">
        <select
          aria-label="Playback speed"
          value={playbackSpeed}
          onChange={(e) => onPlaybackSpeedChange(Number(e.target.value))}
          className="h-8 px-2 rounded-[6px] bg-input-bg border border-input-border text-[12px] text-ink-primary"
        >
          {[0.75, 1, 1.25, 1.5, 2].map((spd) => (
            <option key={spd} value={spd}>
              {spd}x
            </option>
          ))}
        </select>

        <div className="hidden sm:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="p-1.5 rounded-[6px] text-ink-secondary hover:text-ink-primary hover:bg-surface-hover"
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => {
              setMuted(false);
              setVolume(Number(e.target.value));
            }}
            className="w-16 accent-ink-primary h-1 cursor-pointer"
            aria-label="Volume control"
          />
        </div>

        <Button
          size="sm"
          variant="outline"
          disabled={!blobSrc}
          onClick={handleDownloadCurrent}
          title="Download current audio segment"
        >
          <Download className="w-3.5 h-3.5" />
        </Button>

        <Button size="sm" variant="secondary" onClick={onPlayFullSession}>
          <ListMusic className="w-3.5 h-3.5" />
          Play Full Session
        </Button>
      </div>
    </div>
  );
}
