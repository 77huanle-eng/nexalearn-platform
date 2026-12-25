import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  Volume1,
  VolumeX,
  Maximize,
  Minimize,
  Sparkles,
  Check,
  Settings,
  Tv,
} from 'lucide-react';

function formatSeconds(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function extractYouTubeId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const match = rawUrl.trim().match(/(?:embed\/|v=|youtu\.be\/)([0-9A-Za-z_-]{11})/i);
  return match ? match[1] : null;
}

/**
 * Trình phát Video nội bộ NexaLearn Studio (tích hợp dual-engine: HTTP 206 MP4 & Masked Chromeless Stream).
 * Ẩn hoàn toàn giao diện, nút liên kết ngoài và gợi ý video của bên thứ ba.
 */
export default function NexaVideoPlayer({
  videoUrl,
  isYouTube = false,
  title = 'Bài giảng NexaLearn',
  posterUrl = '',
  durationHint = 0,
  fileSizeBytes = 0,
  badgeLabel = 'NexaLearn Studio',
}) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const ytIframeRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const topMaskTimerRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [showTopMask, setShowTopMask] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(Number(durationHint) || 0);
  const [volume, setVolume] = useState(0.85);
  const [prevVolume, setPrevVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sourceMeta, setSourceMeta] = useState(null);

  const ytId = useMemo(() => extractYouTubeId(videoUrl), [videoUrl]);
  const useYouTubeEngine = Boolean((isYouTube || ytId) && ytId);

  const ytEmbedSrc = useMemo(() => {
    if (!ytId) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return (
      `https://www.youtube.com/embed/${ytId}` +
      `?enablejsapi=1&controls=0&modestbranding=1&rel=0&iv_load_policy=3` +
      `&disablekb=1&fs=0&playsinline=1&cc_load_policy=0&origin=${encodeURIComponent(origin)}`
    );
  }, [ytId]);

  useEffect(() => {
    setIsPlaying(false);
    setHasStarted(false);
    setCurrentTime(0);
    setDuration(Number(durationHint) || 0);
    setSourceMeta(null);
  }, [videoUrl, durationHint]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const triggerTopMaskWindow = () => {
    setShowTopMask(true);
    if (topMaskTimerRef.current) clearTimeout(topMaskTimerRef.current);
    topMaskTimerRef.current = setTimeout(() => setShowTopMask(false), 3800);
  };

  useEffect(() => {
    return () => {
      if (topMaskTimerRef.current) clearTimeout(topMaskTimerRef.current);
    };
  }, []);

  // Load YouTube IFrame API once if needed
  useEffect(() => {
    if (!useYouTubeEngine) return;
    if (!window.YT && !document.getElementById('youtube-iframe-api')) {
      const tag = document.createElement('script');
      tag.id = 'youtube-iframe-api';
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScript = document.getElementsByTagName('script')[0];
      firstScript?.parentNode?.insertBefore(tag, firstScript);
    }
  }, [useYouTubeEngine]);

  useEffect(() => {
    if (!useYouTubeEngine || !ytEmbedSrc) return;

    let pollId = null;
    const initPlayer = () => {
      if (!window.YT?.Player || !ytIframeRef.current || ytPlayerRef.current) return;
      try {
        ytPlayerRef.current = new window.YT.Player(ytIframeRef.current, {
          events: {
            onReady: (ev) => {
              try {
                const d = ev.target.getDuration?.();
                if (d > 0) setDuration(d);
                ev.target.setVolume?.(Math.round((isMuted ? 0 : volume) * 100));
              } catch {}
            },
            onStateChange: (ev) => {
              if (ev.data === 1) {
                setIsPlaying(true);
                setHasStarted(true);
                triggerTopMaskWindow();
              } else if (ev.data === 2) {
                setIsPlaying(false);
              } else if (ev.data === 0) {
                setIsPlaying(false);
                setHasStarted(false);
              }
            },
          },
        });
      } catch {}
    };

    if (window.YT?.Player) {
      initPlayer();
    } else {
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        initPlayer();
      };
    }

    pollId = setInterval(() => {
      if (ytPlayerRef.current?.getCurrentTime) {
        try {
          const cur = ytPlayerRef.current.getCurrentTime();
          const dur = ytPlayerRef.current.getDuration?.();
          if (typeof cur === 'number' && cur >= 0) setCurrentTime(cur);
          if (typeof dur === 'number' && dur > 0) setDuration(dur);
        } catch {}
      }
    }, 500);

    return () => {
      if (pollId) clearInterval(pollId);
      if (ytPlayerRef.current?.destroy) {
        try {
          ytPlayerRef.current.destroy();
        } catch {}
        ytPlayerRef.current = null;
      }
    };
  }, [useYouTubeEngine, ytEmbedSrc]);

  const sendYtCmd = (func, args = []) => {
    ytIframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args }),
      '*'
    );
  };

  const togglePlay = () => {
    if (useYouTubeEngine) {
      if (isPlaying) {
        ytPlayerRef.current?.pauseVideo ? ytPlayerRef.current.pauseVideo() : sendYtCmd('pauseVideo');
        setIsPlaying(false);
      } else {
        setHasStarted(true);
        triggerTopMaskWindow();
        ytPlayerRef.current?.playVideo ? ytPlayerRef.current.playVideo() : sendYtCmd('playVideo');
        setIsPlaying(true);
      }
      return;
    }

    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      setHasStarted(true);
      triggerTopMaskWindow();
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const seekTo = (targetSec) => {
    const dur = duration || 600;
    const clamped = Math.max(0, Math.min(dur, targetSec));
    setCurrentTime(clamped);
    if (useYouTubeEngine) {
      if (ytPlayerRef.current?.seekTo) {
        ytPlayerRef.current.seekTo(clamped, true);
      } else {
        sendYtCmd('seekTo', [clamped, true]);
      }
    } else if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const handleVolumeChange = (nextVol) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    setIsMuted(clamped === 0);
    if (clamped > 0) setPrevVolume(clamped);
    if (useYouTubeEngine) {
      if (ytPlayerRef.current?.setVolume) {
        ytPlayerRef.current.setVolume(Math.round(clamped * 100));
        if (clamped === 0) ytPlayerRef.current.mute?.();
        else ytPlayerRef.current.unMute?.();
      } else {
        sendYtCmd('setVolume', [Math.round(clamped * 100)]);
      }
    } else if (videoRef.current) {
      videoRef.current.volume = clamped;
      videoRef.current.muted = clamped === 0;
    }
  };

  const toggleMute = () => {
    if (isMuted || volume === 0) {
      handleVolumeChange(prevVolume > 0 ? prevVolume : 0.85);
    } else {
      setPrevVolume(volume);
      handleVolumeChange(0);
    }
  };

  const handleSpeedChange = (spd) => {
    setPlaybackSpeed(spd);
    setShowSpeedMenu(false);
    if (useYouTubeEngine) {
      if (ytPlayerRef.current?.setPlaybackRate) {
        ytPlayerRef.current.setPlaybackRate(spd);
      } else {
        sendYtCmd('setPlaybackRate', [spd]);
      }
    } else if (videoRef.current) {
      videoRef.current.playbackRate = spd;
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await containerRef.current?.requestFullscreen?.();
      }
    } catch {}
  };

  const togglePiP = async () => {
    if (!videoRef.current || useYouTubeEngine) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch {}
  };

  const resolvedBadgeLabel = sourceMeta
    ? `${sourceMeta.width} × ${sourceMeta.height}${sourceMeta.bitrateMbps ? ` • ${sourceMeta.bitrateMbps.toFixed(2)} Mbps` : ''}`
    : badgeLabel;

  const effectiveDuration = duration || 600;
  const progressPct = Math.min(100, (currentTime / effectiveDuration) * 100);

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setShowSpeedMenu(false);
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-xl select-none group"
    >
      {/* 1. Underlying Video Engine (Pointer-events disabled on iframe so third-party UI can never be clicked/hovered) */}
      {useYouTubeEngine ? (
        <iframe
          ref={ytIframeRef}
          src={ytEmbedSrc}
          title={title}
          className="w-full h-full border-0 pointer-events-none"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        />
      ) : videoUrl ? (
        <video
          ref={videoRef}
          src={videoUrl}
          playsInline
          onLoadedMetadata={() => {
            const media = videoRef.current;
            const dur = media?.duration || Number(durationHint) || 0;
            if (dur > 0) setDuration(dur);
            if (media?.videoWidth && media?.videoHeight) {
              const bitrateMbps = dur > 0 && Number(fileSizeBytes) > 0
                ? (Number(fileSizeBytes) * 8) / dur / 1e6
                : null;
              setSourceMeta({ width: media.videoWidth, height: media.videoHeight, bitrateMbps });
            }
          }}
          onTimeUpdate={() => {
            if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setHasStarted(false);
          }}
          className="w-full h-full object-contain bg-black"
        />
      ) : null}

      {/* 2. Transparent Click/Double-Click Shield over Video */}
      <div
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        className="absolute inset-0 z-10 cursor-pointer"
      />

      {/* 3. NexaLearn Top Branded Header Bar (solidly masks brief embed header & shows lesson title) */}
      <div
        className={`absolute top-0 inset-x-0 z-20 px-4 pt-3 pb-6 bg-gradient-to-b from-black via-black/90 to-transparent flex items-center justify-between gap-3 pointer-events-none transition-opacity duration-300 ${
          !isPlaying || showTopMask || isHovered ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FF6A00] text-white text-[10px] font-black uppercase tracking-wider shrink-0">
            <Sparkles className="w-3 h-3" />
            <span>NexaLearn</span>
          </span>
          <span className="text-xs sm:text-sm font-bold text-white truncate">{title}</span>
        </div>
        <span className="text-[10px] font-mono font-bold text-emerald-300 bg-black/60 border border-white/15 px-2 py-0.5 rounded-md shrink-0">
          {resolvedBadgeLabel}
        </span>
      </div>

      {/* 4. Branded Poster / Pause Curtain (100% hides paused third-party thumbnails & "More Videos" shelves) */}
      {!isPlaying && (
        <div
          onClick={togglePlay}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090F1E] cursor-pointer transition-opacity"
        >
          {posterUrl && (
            <img
              src={posterUrl}
              alt={title}
              className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
            />
          )}
          <div className="relative z-10 flex flex-col items-center text-center px-6 space-y-3 max-w-lg">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-r from-[#FF6A00] to-orange-500 hover:scale-105 active:scale-95 transition-transform flex items-center justify-center shadow-2xl shadow-orange-500/40 cursor-pointer"
              aria-label="Phát video"
            >
              <Play className="w-7 h-7 sm:w-9 sm:h-9 text-white fill-white ml-1" />
            </button>
            <div className="space-y-1">
              <div className="text-[11px] font-black uppercase tracking-wider text-orange-400">
                {hasStarted ? 'Đang tạm dừng' : 'Trình phát bài giảng nội bộ NexaLearn'}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-white line-clamp-2">
                {title}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. Custom NexaLearn Bottom Controls Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-0 inset-x-0 z-30 pt-6 pb-2.5 px-3.5 bg-gradient-to-t from-black via-black/90 to-transparent flex flex-col gap-2 text-white text-xs transition-opacity duration-200 ${
          !isPlaying || isHovered || showSpeedMenu ? 'opacity-100' : 'opacity-85'
        }`}
      >
        {/* Scrubber */}
        <div
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            seekTo(ratio * effectiveDuration);
          }}
          className="group/scrub w-full h-1.5 hover:h-2.5 rounded-full bg-white/25 transition-all cursor-pointer relative overflow-hidden"
        >
          <div
            className="h-full bg-[#FF6A00] rounded-full transition-all"
            style={{ width: `${progressPct.toFixed(1)}%` }}
          />
        </div>

        {/* Control Buttons */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={togglePlay}
              className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer"
              title={isPlaying ? 'Tạm dừng' : 'Phát video'}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
            </button>

            <button
              type="button"
              onClick={() => seekTo(currentTime - 10)}
              className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer text-slate-300 hover:text-white"
              title="Tua lùi 10 giây"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => seekTo(currentTime + 10)}
              className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer text-slate-300 hover:text-white"
              title="Tua tới 10 giây"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1.5 pl-1">
              <button
                type="button"
                onClick={toggleMute}
                className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer"
                title={isMuted || volume === 0 ? 'Bật tiếng' : 'Tắt tiếng'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : volume < 0.5 ? (
                  <Volume1 className="w-4 h-4 text-slate-200" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                className="w-14 sm:w-20 h-1 bg-white/30 rounded-lg appearance-none cursor-pointer accent-[#FF6A00]"
              />
            </div>

            <div className="text-[11px] font-mono text-slate-300 pl-1">
              <span>{formatSeconds(currentTime)}</span>
              <span className="opacity-40 mx-1">/</span>
              <span className="opacity-80">{formatSeconds(effectiveDuration)}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 relative">
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSpeedMenu((prev) => !prev)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold transition cursor-pointer"
                title="Tốc độ phát"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>{playbackSpeed}x</span>
              </button>

              {showSpeedMenu && (
                <div className="absolute right-0 bottom-9 w-36 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-1.5 z-50 space-y-0.5">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => handleSpeedChange(spd)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                        playbackSpeed === spd
                          ? 'bg-[#FF6A00] text-white font-bold'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span>{spd}x</span>
                      {playbackSpeed === spd && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!useYouTubeEngine && (
              <button
                type="button"
                onClick={togglePiP}
                className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer"
                title="Picture-in-Picture"
              >
                <Tv className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer"
              title={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
