// SingTube Frontend Logic
(() => {
  // State
  let ytPlayer = null;
  let ytReady = false;
  let pendingVideoId = null;
  let syncRafId = null;
  let currentTrackDuration = 0;

  let currentVideo = null;
  let lyricsTracks = [];
  let parsedLrc = []; // [{ time: number, text: string }]
  let activeLineIndex = -1;
  let syncOffset = 0; // seconds
  let autoScroll = true;
  let tapSyncMode = false;
  let fontSize = Number(localStorage.getItem('singtube_fontsize')) || 20;

  // A-B Loop state
  let loopA = null;
  let loopB = null;

  // Saved lists
  let favorites = loadJson('singtube_favorites', []);
  let recents = loadJson('singtube_recents', []);
  let customLyricsMap = loadJson('singtube_custom_lyrics', {});
  let syncOffsetMap = loadJson('singtube_sync_offsets', {});
  let activeSavedTab = 'favorites';

  // DOM Elements
  const searchForm = document.getElementById('searchForm');
  const searchInput = document.getElementById('searchInput');
  const welcomeCard = document.getElementById('welcomeCard');
  const playerSection = document.getElementById('playerSection');
  const currentTitle = document.getElementById('currentTitle');
  const currentAuthor = document.getElementById('currentAuthor');
  const openYoutubeLink = document.getElementById('openYoutubeLink');
  const favoriteBtn = document.getElementById('favoriteBtn');

  const resultsHeading = document.getElementById('resultsHeading');
  const resultsCount = document.getElementById('resultsCount');
  const resultsStatus = document.getElementById('resultsStatus');
  const resultsGrid = document.getElementById('resultsGrid');

  const lyricsBadge = document.getElementById('lyricsBadge');
  const lyricsSearchForm = document.getElementById('lyricsSearchForm');
  const lyricsSearchInput = document.getElementById('lyricsSearchInput');
  const lyricsBody = document.getElementById('lyricsBody');
  const syncControlGroup = document.getElementById('syncControlGroup');

  const fontDecBtn = document.getElementById('fontDecBtn');
  const fontIncBtn = document.getElementById('fontIncBtn');
  const fontSizeVal = document.getElementById('fontSizeVal');
  const offsetDecBtn = document.getElementById('offsetDecBtn');
  const offsetIncBtn = document.getElementById('offsetIncBtn');
  const offsetVal = document.getElementById('offsetVal');
  const tapSyncBtn = document.getElementById('tapSyncBtn');
  const firstLineBtn = document.getElementById('firstLineBtn');
  const introHint = document.getElementById('introHint');
  const closeIntroHintBtn = document.getElementById('closeIntroHintBtn');
  const tapSyncBanner = document.getElementById('tapSyncBanner');
  const cancelTapSyncBtn = document.getElementById('cancelTapSyncBtn');
  const autoScrollBtn = document.getElementById('autoScrollBtn');

  const editLyricsBtn = document.getElementById('editLyricsBtn');
  const lyricsEditor = document.getElementById('lyricsEditor');
  const lyricsTextarea = document.getElementById('lyricsTextarea');
  const saveCustomLyricsBtn = document.getElementById('saveCustomLyricsBtn');
  const cancelEditLyricsBtn = document.getElementById('cancelEditLyricsBtn');

  const seekBackBtn = document.getElementById('seekBackBtn');
  const seekFwdBtn = document.getElementById('seekFwdBtn');
  const videoWrapper = document.getElementById('videoWrapper');
  const videoOverlay = document.getElementById('videoOverlay');
  const videoControlsBar = document.getElementById('videoControlsBar');
  const centerPlayBtn = document.getElementById('centerPlayBtn');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const muteBtn = document.getElementById('muteBtn');
  const videoTimeText = document.getElementById('videoTimeText');
  const seekBarWrap = document.getElementById('seekBarWrap');
  const seekBarFill = document.getElementById('seekBarFill');
  const ccToggleBtn = document.getElementById('ccToggleBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  let ccEnabled = false;
  const speedPills = document.getElementById('speedPills');
  const setPointABtn = document.getElementById('setPointABtn');
  const setPointBBtn = document.getElementById('setPointBBtn');
  const clearLoopBtn = document.getElementById('clearLoopBtn');
  const loopStatus = document.getElementById('loopStatus');

  const toggleSavedBtn = document.getElementById('toggleSavedBtn');
  const savedBar = document.getElementById('savedBar');
  const closeSavedBtn = document.getElementById('closeSavedBtn');
  const savedList = document.getElementById('savedList');
  const mobileNav = document.getElementById('mobileNav');
  const isTouchDevice = window.matchMedia('(hover: none)').matches;
  let overlayHideTimer = null;

  function setMobileView(view) {
    document.body.dataset.mobileView = view;
    if (mobileNav) {
      mobileNav.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.view === view);
      });
    }
    if (view === 'saved') {
      renderSavedList();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showTouchControlsTemporarily() {
    if (!videoWrapper) return;
    videoWrapper.classList.add('controls-visible');
    if (overlayHideTimer) clearTimeout(overlayHideTimer);
    overlayHideTimer = setTimeout(() => {
      videoWrapper.classList.remove('controls-visible');
    }, 3000);
  }

  // Helpers
  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota errors
    }
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function formatViews(v) {
    if (!v) return '';
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M lượt xem`;
    if (v >= 1_000) return `${Math.round(v / 1_000)}K lượt xem`;
    return `${v} lượt xem`;
  }

  function applyFontSize() {
    document.documentElement.style.setProperty('--lyrics-size', `${fontSize}px`);
    fontSizeVal.textContent = `${fontSize}px`;
    localStorage.setItem('singtube_fontsize', String(fontSize));
  }

  function updateOffsetUI() {
    const sign = syncOffset > 0 ? '+' : '';
    offsetVal.textContent = `${sign}${syncOffset.toFixed(1)}s`;
    if (currentVideo) {
      syncOffsetMap[currentVideo.videoId] = syncOffset;
      saveJson('singtube_sync_offsets', syncOffsetMap);
    }
    syncLyricsNow();
  }

  function setTapSyncMode(enabled) {
    tapSyncMode = enabled;
    tapSyncBtn.classList.toggle('active', enabled);
    tapSyncBanner.classList.toggle('hidden', !enabled);
    lyricsBody.classList.toggle('sync-picking', enabled);
  }

  // Parse LRC format: [mm:ss.xx] Lyric text
  function parseLrc(lrcText) {
    if (!lrcText) return [];
    const lines = lrcText.split(/\r?\n/);
    const result = [];
    const tagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

    for (const rawLine of lines) {
      const matches = [...rawLine.matchAll(tagRegex)];
      if (matches.length === 0) continue;
      const text = rawLine.replace(tagRegex, '').trim();
      for (const m of matches) {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const fracStr = m[3] || '0';
        const frac = parseInt(fracStr.padEnd(3, '0').slice(0, 3), 10) / 1000;
        const time = min * 60 + sec + frac;
        result.push({ time, text: text || '♪ • • •' });
      }
    }
    return result.sort((a, b) => a.time - b.time);
  }

  // YouTube IFrame API Ready hook
  window.onYouTubeIframeAPIReady = () => {
    ytReady = true;
    if (pendingVideoId) {
      initOrLoadPlayer(pendingVideoId);
      pendingVideoId = null;
    }
  };

  function initOrLoadPlayer(videoId) {
    if (typeof YT === 'undefined' || !YT.Player) {
      pendingVideoId = videoId;
      if (!window.__ytPoll) {
        window.__ytPoll = setInterval(() => {
          if (typeof YT !== 'undefined' && YT.Player) {
            clearInterval(window.__ytPoll);
            window.__ytPoll = null;
            ytReady = true;
            if (pendingVideoId) {
              const id = pendingVideoId;
              pendingVideoId = null;
              initOrLoadPlayer(id);
            }
          }
        }, 300);
      }
      return;
    }
    ytReady = true;
    hidePlayerError();

    // Player object created but not ready yet: remember the video, load it in onReady
    if (ytPlayer && !playerIsReady) {
      pendingVideoId = videoId;
      return;
    }

    if (ytPlayer && typeof ytPlayer.loadVideoById === 'function') {
      ytPlayer.loadVideoById(videoId);
      resetPracticeControls();
      return;
    }

    ytPlayer = new YT.Player('ytPlayer', {
      videoId,
      playerVars: {
        autoplay: 1,
        controls: 0,
        cc_load_policy: 0,
        iv_load_policy: 3,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        origin: location.origin
      },
      events: {
        onReady: () => {
          playerIsReady = true;
          applyCcState();
          startSyncLoop();
          if (pendingVideoId) {
            const id = pendingVideoId;
            pendingVideoId = null;
            ytPlayer.loadVideoById(id);
          }
        },
        onStateChange: (e) => {
          updatePlayerOverlayUI();
          if (e && e.data === 1 && !ccEnabled) {
            try { ytPlayer.unloadModule('captions'); } catch {}
          }
          startSyncLoop();
        },
        onError: (e) => {
          showPlayerError(e && e.data);
        }
      }
    });
  }

  function applyCcState() {
    ccToggleBtn.classList.toggle('active', ccEnabled);
    if (!ytPlayer || !playerIsReady) return;
    try {
      if (ccEnabled) {
        ytPlayer.loadModule('captions');
        ytPlayer.setOption('captions', 'track', { languageCode: 'vi' });
      } else {
        ytPlayer.unloadModule('captions');
      }
    } catch {}
  }

  function updatePlayerOverlayUI() {
    if (!ytPlayer || typeof ytPlayer.getPlayerState !== 'function') return;
    const isPlaying = ytPlayer.getPlayerState() === 1;
    centerPlayBtn.textContent = isPlaying ? '⏸' : '▶';
    playPauseBtn.textContent = isPlaying ? '⏸' : '▶';
    if (typeof ytPlayer.isMuted === 'function') {
      muteBtn.textContent = ytPlayer.isMuted() ? '🔇' : '🔊';
    }
    const cur = typeof ytPlayer.getCurrentTime === 'function' ? ytPlayer.getCurrentTime() : 0;
    const dur = typeof ytPlayer.getDuration === 'function' ? ytPlayer.getDuration() : 0;
    videoTimeText.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
    if (dur > 0) {
      seekBarFill.style.width = `${Math.min(100, (cur / dur) * 100).toFixed(2)}%`;
    }
  }

  let playerIsReady = false;

  function showPlayerError(code) {
    const wrap = document.querySelector('.video-wrapper');
    let box = document.getElementById('playerError');
    if (!box) {
      box = document.createElement('div');
      box.id = 'playerError';
      box.className = 'player-error';
      wrap.appendChild(box);
    }
    const blocked = code === 101 || code === 150;
    const url = currentVideo ? (currentVideo.url || `https://www.youtube.com/watch?v=${currentVideo.videoId}`) : '#';
    box.innerHTML = `<div><p>${blocked ? 'Chủ video này không cho phát trên web khác.' : 'Không phát được video này.'}</p><p>Hãy chọn video khác bên dưới (thử tìm thêm chữ <b>lyrics</b> hoặc <b>audio</b>) hoặc <a href="${url}" target="_blank" rel="noopener">mở trên YouTube ↗</a></p></div>`;
    box.classList.remove('hidden');
  }

  function hidePlayerError() {
    const box = document.getElementById('playerError');
    if (box) box.classList.add('hidden');
  }

  // Slight karaoke lead (0.25s) so lyrics highlight right as the singer starts each line
  const KARAOKE_LEAD = 0.25;

  function syncLyricsNow() {
    if (!ytPlayer || typeof ytPlayer.getCurrentTime !== 'function') return;
    if (parsedLrc.length === 0) return;

    const currentTime = ytPlayer.getCurrentTime();
    const adjustedTime = currentTime + syncOffset + KARAOKE_LEAD;
    let idx = -1;
    for (let i = 0; i < parsedLrc.length; i++) {
      if (adjustedTime >= parsedLrc[i].time) {
        idx = i;
      } else {
        break;
      }
    }
    if (idx !== activeLineIndex) {
      updateActiveLyricLine(idx);
    }

    // Update real-time karaoke sweep progress bar on the active line
    if (idx >= 0) {
      const activeNode = lyricsBody.children[idx];
      if (activeNode && activeNode.classList.contains('lyric-line')) {
        const lineStart = parsedLrc[idx].time;
        const lineEnd = idx + 1 < parsedLrc.length ? parsedLrc[idx + 1].time : lineStart + 5;
        const span = Math.max(0.4, lineEnd - lineStart);
        const pct = Math.max(0, Math.min(100, ((adjustedTime - lineStart) / span) * 100));
        activeNode.style.setProperty('--line-progress', `${pct.toFixed(1)}%`);
      }
    }
  }

  function startSyncLoop() {
    if (syncRafId) cancelAnimationFrame(syncRafId);

    const tick = () => {
      if (ytPlayer && typeof ytPlayer.getCurrentTime === 'function') {
        const state = ytPlayer.getPlayerState ? ytPlayer.getPlayerState() : -1;
        const currentTime = ytPlayer.getCurrentTime();

        // Handle A-B loop only when playing
        if (state === 1 && loopA !== null && loopB !== null && loopB > loopA) {
          if (currentTime >= loopB || currentTime < loopA - 0.5) {
            ytPlayer.seekTo(loopA, true);
          }
        }

        // Sync lyrics in real time during play, pause, or buffering
        if (state === 1 || state === 2 || state === 3) {
          syncLyricsNow();
          updatePlayerOverlayUI();
        }
      }
      syncRafId = requestAnimationFrame(tick);
    };

    syncRafId = requestAnimationFrame(tick);
  }

  function updateActiveLyricLine(newIdx) {
    activeLineIndex = newIdx;
    const nodes = lyricsBody.querySelectorAll('.lyric-line');
    nodes.forEach((el, idx) => {
      el.classList.toggle('active', idx === newIdx);
      el.classList.toggle('past', newIdx !== -1 && idx < newIdx);
    });

    // Scroll ONLY inside lyricsBody so the page and YouTube video never move!
    if (autoScroll && !tapSyncMode && newIdx >= 0 && nodes[newIdx]) {
      const activeEl = nodes[newIdx];
      const containerRect = lyricsBody.getBoundingClientRect();
      const elRect = activeEl.getBoundingClientRect();
      const targetTop =
        lyricsBody.scrollTop +
        (elRect.top - containerRect.top) -
        lyricsBody.clientHeight / 2 +
        activeEl.clientHeight / 2;
      lyricsBody.scrollTo({
        top: Math.max(0, targetTop),
        behavior: 'smooth'
      });
    }
  }

  function resetPracticeControls() {
    loopA = null;
    loopB = null;
    updateLoopUI();
    setTapSyncMode(false);
    introHint.classList.add('hidden');
    syncOffset = currentVideo && typeof syncOffsetMap[currentVideo.videoId] === 'number'
      ? syncOffsetMap[currentVideo.videoId]
      : 0;
    offsetVal.textContent = `${syncOffset > 0 ? '+' : ''}${syncOffset.toFixed(1)}s`;
    speedPills.querySelectorAll('.speed-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rate === '1');
    });
    if (ytPlayer && typeof ytPlayer.setPlaybackRate === 'function') {
      try { ytPlayer.setPlaybackRate(1); } catch {}
    }
  }

  // Detect static hosting (GitHub Pages / file://) where /api/* backend isn't running
  const isStaticHost =
    location.hostname.endsWith('github.io') ||
    location.protocol === 'file:';

  const PIPED_INSTANCES = [
    'https://api.piped.private.coffee',
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.leptons.xyz'
  ];

  function extractVideoId(input) {
    if (!input) return null;
    const trimmed = input.trim();
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
      /^([a-zA-Z0-9_-]{11})$/
    ];
    for (const regex of patterns) {
      const match = trimmed.match(regex);
      if (match) return match[1];
    }
    return null;
  }

  function normalizeForMatch(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isMetadataSegment(seg) {
    const s = normalizeForMatch(seg);
    if (!s) return true;
    return /^(official(\s+(music\s+)?(video|mv|audio|lyric\s+video|visualizer))?|mv|m\s*v|lyrics?(\s+video)?|karaoke(\s+tone\s+(nam|nu))?|audio|hd|4k|full\s+hd|live(\s+version)?|prod\s+by.*|visualizer|teaser|trailer)$/.test(s);
  }

  function stripNoise(str) {
    return String(str || '')
      .replace(/\[.*?\]/g, ' ')
      .replace(/\(.*?(official|mv|m\/v|video|audio|lyric|karaoke|hd|4k|live|ver|version|prod|feat|ft\.|cover|remix|visualizer|ost|tone).*?\)/gi, ' ')
      .replace(/\b(official\s*(music\s*)?(video|mv|audio|visualizer)|lyrics?\s*video|karaoke(\s+tone\s+(nam|nữ|nu))?|m\/v|full\s*hd|4k|hd)\b/gi, ' ')
      .replace(/\s+(ft\.?|feat\.?|featuring)\s+[^-|()]+/gi, ' ')
      .replace(/[•·🔥🎵🎶✨❤️💔⭐]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseQueryParts(rawQuery, author = '') {
    const cleanAuthor = String(author || '')
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/\bOfficial\b/gi, '')
      .trim();

    const pipeParts = String(rawQuery || '')
      .split('|')
      .map((p) => stripNoise(p))
      .filter((p) => p && !isMetadataSegment(p));

    let parts = [];
    if (pipeParts.length >= 2) {
      parts = pipeParts.slice(0, 2);
    } else {
      const base = pipeParts[0] || stripNoise(rawQuery);
      const dashParts = base
        .split(/\s+[-–—]\s+/)
        .map((p) => stripNoise(p))
        .filter((p) => p && !isMetadataSegment(p));
      parts = dashParts.length >= 2 ? dashParts.slice(0, 2) : [base];
    }

    const normAuthor = normalizeForMatch(cleanAuthor);

    if (parts.length >= 2) {
      const [p1, p2] = parts;
      const n1 = normalizeForMatch(p1);
      const n2 = normalizeForMatch(p2);

      if (normAuthor && (n1.includes(normAuthor) || normAuthor.includes(n1))) {
        return { track: p2, artist: p1, altTrack: p1, altArtist: p2, cleanFull: `${p2} ${p1}` };
      }
      if (normAuthor && (n2.includes(normAuthor) || normAuthor.includes(n2))) {
        return { track: p1, artist: p2, altTrack: p2, altArtist: p1, cleanFull: `${p1} ${p2}` };
      }
      return { track: p2, artist: p1, altTrack: p1, altArtist: p2, cleanFull: `${p2} ${p1}` };
    }

    const single = parts[0] || stripNoise(rawQuery);
    return { track: single, artist: cleanAuthor, altTrack: '', altArtist: '', cleanFull: single };
  }

  function wordOverlapScore(a, b) {
    const wa = normalizeForMatch(a).split(' ').filter(Boolean);
    const wb = normalizeForMatch(b).split(' ').filter(Boolean);
    if (wa.length === 0 || wb.length === 0) return 0;
    const setB = new Set(wb);
    let hits = 0;
    for (const w of wa) {
      if (setB.has(w)) hits++;
    }
    return hits / Math.max(wa.length, wb.length);
  }

  function scoreTrack(item, parsed) {
    const itemTrack = normalizeForMatch(item.trackName);
    const itemArtist = normalizeForMatch(item.artistName);
    if (!itemTrack) return -1;

    const targetTracks = [parsed.track, parsed.altTrack].map(normalizeForMatch).filter(Boolean);
    const targetArtists = [parsed.artist, parsed.altArtist].map(normalizeForMatch).filter(Boolean);

    let bestTitleScore = 0;
    for (const t of targetTracks) {
      if (itemTrack === t) {
        bestTitleScore = Math.max(bestTitleScore, 100);
      } else if (itemTrack.includes(t) || t.includes(itemTrack)) {
        const ratio = Math.min(itemTrack.length, t.length) / Math.max(itemTrack.length, t.length);
        bestTitleScore = Math.max(bestTitleScore, 60 + ratio * 35);
      } else {
        const overlap = wordOverlapScore(itemTrack, t);
        bestTitleScore = Math.max(bestTitleScore, overlap * 80);
      }
    }

    const normFull = normalizeForMatch(parsed.cleanFull);
    if (bestTitleScore < 50 && normFull) {
      if (normFull.includes(itemTrack) && itemTrack.length >= 3) {
        bestTitleScore = Math.max(bestTitleScore, 65);
      }
    }

    if (bestTitleScore < 40) return -1;

    let artistScore = 0;
    for (const a of targetArtists) {
      if (!a) continue;
      if (itemArtist === a) {
        artistScore = Math.max(artistScore, 50);
      } else if (itemArtist.includes(a) || a.includes(itemArtist)) {
        artistScore = Math.max(artistScore, 35);
      } else {
        artistScore = Math.max(artistScore, wordOverlapScore(itemArtist, a) * 30);
      }
    }

    const syncedBonus = item.syncedLyrics ? 18 : 0;
    return bestTitleScore + artistScore + syncedBonus;
  }

  async function searchYouTubeClientSide(q) {
    // 1. Direct YouTube URL / video ID
    const directId = extractVideoId(q);
    if (directId && (q.includes('youtu') || q.length === 11)) {
      let title = `YouTube Video (${directId})`;
      let author = 'YouTube';
      try {
        const oe = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${directId}`);
        if (oe.ok) {
          const info = await oe.json();
          if (info.title) title = info.title;
          if (info.author_name) author = info.author_name;
        }
      } catch {}
      return [{
        videoId: directId,
        title,
        author,
        duration: '',
        views: 0,
        thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${directId}`
      }];
    }

    // 2. Search via public CORS-enabled Piped API instances
    for (const base of PIPED_INSTANCES) {
      try {
        const resp = await fetch(`${base}/search?q=${encodeURIComponent(q)}&filter=videos`);
        if (!resp.ok) continue;
        const data = await resp.json();
        const items = Array.isArray(data.items) ? data.items : [];
        const videos = items
          .filter((it) => it.url && it.url.includes('v='))
          .slice(0, 16)
          .map((it) => {
            const m = it.url.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
            const videoId = m ? m[1] : '';
            return {
              videoId,
              title: it.title || 'YouTube Video',
              author: it.uploaderName || 'YouTube',
              duration: it.duration > 0 ? formatTime(it.duration) : '',
              seconds: it.duration > 0 ? it.duration : 0,
              views: it.views || 0,
              thumbnail: videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : (it.thumbnail || ''),
              url: videoId ? `https://www.youtube.com/watch?v=${videoId}` : ''
            };
          })
          .filter((v) => v.videoId);
        if (videos.length > 0) return videos;
      } catch {
        // Try next instance
      }
    }
    throw new Error('Không thể tìm kiếm YouTube lúc này. Bạn có thể dán thẳng link YouTube vào ô tìm kiếm nhé!');
  }

  async function queryLrclibUrl(url) {
    const resp = await fetch(url);
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data) ? data : [];
  }

  async function fetchLyricsClientSide(rawQuery, author = '') {
    const parsed = parseQueryParts(rawQuery, author);
    const urlsToTry = [];

    if (parsed.track && parsed.artist) {
      urlsToTry.push(
        `https://lrclib.net/api/search?track_name=${encodeURIComponent(parsed.track)}&artist_name=${encodeURIComponent(parsed.artist)}`
      );
    }
    if (parsed.altTrack && parsed.altArtist) {
      urlsToTry.push(
        `https://lrclib.net/api/search?track_name=${encodeURIComponent(parsed.altTrack)}&artist_name=${encodeURIComponent(parsed.altArtist)}`
      );
    }
    if (parsed.track && parsed.artist) {
      urlsToTry.push(`https://lrclib.net/api/search?q=${encodeURIComponent(`${parsed.track} ${parsed.artist}`)}`);
    }
    if (parsed.track) {
      urlsToTry.push(`https://lrclib.net/api/search?track_name=${encodeURIComponent(parsed.track)}`);
      urlsToTry.push(`https://lrclib.net/api/search?q=${encodeURIComponent(parsed.track)}`);
    }
    if (parsed.cleanFull && parsed.cleanFull !== parsed.track) {
      urlsToTry.push(`https://lrclib.net/api/search?q=${encodeURIComponent(parsed.cleanFull)}`);
    }

    const uniqueUrls = [...new Set(urlsToTry)];
    const seenIds = new Set();
    const scored = [];

    for (const url of uniqueUrls) {
      const found = await queryLrclibUrl(url);
      for (const t of found) {
        if (!t || (!t.syncedLyrics && !t.plainLyrics) || seenIds.has(t.id)) continue;
        seenIds.add(t.id);
        const s = scoreTrack(t, parsed);
        if (s >= 0) {
          scored.push({ track: t, score: s });
        }
      }
      if (scored.some((x) => x.score >= 130)) break;
    }

    scored.sort((a, b) => b.score - a.score);

    return scored.slice(0, 10).map(({ track: t }) => ({
      id: t.id,
      trackName: t.trackName,
      artistName: t.artistName,
      albumName: t.albumName,
      duration: t.duration,
      syncedLyrics: t.syncedLyrics || '',
      plainLyrics: t.plainLyrics || ''
    }));
  }

  // Search YouTube
  async function searchYouTube(query) {
    const q = query.trim();
    if (!q) return;

    searchInput.value = q;
    resultsHeading.textContent = `Kết quả cho "${q}"`;
    resultsCount.textContent = '';
    resultsStatus.textContent = 'Đang tìm kiếm trên YouTube...';
    resultsStatus.classList.remove('hidden');
    resultsGrid.innerHTML = '';

    try {
      let results = [];
      if (!isStaticHost) {
        const resp = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (resp.ok) {
          const data = await resp.json();
          results = data.results || [];
        } else {
          results = await searchYouTubeClientSide(q);
        }
      } else {
        results = await searchYouTubeClientSide(q);
      }

      resultsStatus.classList.add('hidden');
      resultsCount.textContent = `${results.length} video`;

      if (results.length === 0) {
        resultsStatus.textContent = 'Không tìm thấy video nào. Bạn thử gõ từ khóa khác nhé!';
        resultsStatus.classList.remove('hidden');
        return;
      }

      renderResults(results);

      // If user pasted a direct YouTube URL, auto-play the first result
      if (q.includes('youtu.be') || q.includes('youtube.com')) {
        selectVideo(results[0]);
      }
    } catch (err) {
      resultsStatus.textContent = err.message || 'Có lỗi xảy ra khi tìm kiếm.';
      resultsStatus.classList.remove('hidden');
    }
  }

  function renderResults(videos) {
    resultsGrid.innerHTML = '';
    for (const v of videos) {
      const card = document.createElement('article');
      card.className = 'video-card';
      if (currentVideo && currentVideo.videoId === v.videoId) {
        card.classList.add('playing');
      }
      card.dataset.videoId = v.videoId;
      card.innerHTML = `
        <div class="thumb-wrap">
          <img src="${v.thumbnail}" alt="" loading="lazy" />
          ${v.duration ? `<span class="duration-badge">${v.duration}</span>` : ''}
        </div>
        <div class="video-card-body">
          <div class="video-card-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
          <div class="video-card-meta">${escapeHtml(v.author)}${v.views ? ' • ' + formatViews(v.views) : ''}</div>
        </div>
      `;
      card.addEventListener('click', () => selectVideo(v));
      resultsGrid.appendChild(card);
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Select a video to play & load lyrics
  function selectVideo(video) {
    currentVideo = video;
    welcomeCard.classList.add('hidden');
    playerSection.classList.remove('hidden');
    lyricsEditor.classList.add('hidden');

    currentTitle.textContent = video.title;
    currentAuthor.textContent = video.author || 'YouTube';
    openYoutubeLink.href = video.url || `https://www.youtube.com/watch?v=${video.videoId}`;
    updateFavoriteButton();

    // Highlight active card
    resultsGrid.querySelectorAll('.video-card').forEach((c) => {
      c.classList.toggle('playing', c.dataset.videoId === video.videoId);
    });

    // Save to recents
    recents = [video, ...recents.filter((r) => r.videoId !== video.videoId)].slice(0, 20);
    saveJson('singtube_recents', recents);
    if (!savedBar.classList.contains('hidden')) renderSavedList();

    // Reset practice controls & load any saved sync offset for this video
    resetPracticeControls();

    // On mobile phones, switch straight to the Lyrics + Video singing view
    if (window.innerWidth <= 980) {
      setMobileView('lyrics');
    }

    // Load YouTube player
    initOrLoadPlayer(video.videoId);

    // Check custom saved lyrics first
    if (customLyricsMap[video.videoId]) {
      lyricsSearchInput.value = video.title;
      renderCustomOrRawLyrics(customLyricsMap[video.videoId], true);
      return;
    }

    // Otherwise auto-fetch lyrics (YouTube captions first = perfectly synced with the singer)
    lyricsSearchInput.value = video.title;
    loadLyricsForVideo(video);
  }

  // ---------- Auto sync with the singer ----------
  const API_BASE = isStaticHost
    ? (window.SINGTUBE_API || 'https://indoor-very-petersburg-hypothetical.trycloudflare.com')
    : '';
  let currentAsr = null;

  async function fetchCaptions(videoId) {
    if (isStaticHost && !API_BASE) return null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const resp = await fetch(`${API_BASE}/api/captions?videoId=${encodeURIComponent(videoId)}`, {
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!resp.ok) return null;
      return await resp.json();
    } catch {
      return null;
    }
  }

  async function loadLyricsForVideo(video) {
    lyricsBadge.textContent = 'Đang tìm...';
    lyricsBadge.className = 'lyrics-badge';
    const caps = await fetchCaptions(video.videoId);
    if (currentVideo !== video) return;

    if (caps && caps.kind === 'manual' && caps.lines && caps.lines.length >= 4) {
      currentAsr = null;
      lyricsTracks = [];
      currentTrackDuration = 0;
      activeLineIndex = -1;
      parsedLrc = caps.lines.map((l) => ({ time: l.time, text: l.text }));
      syncOffset = 0;
      offsetVal.textContent = '0.0s';
      introHint.classList.add('hidden');
      renderSyncedLines(parsedLrc, '🎯 Phụ đề YouTube • Khớp 100%');
      return;
    }

    currentAsr = caps && caps.kind === 'asr' && caps.lines && caps.lines.length >= 4 ? caps.lines : null;
    await fetchLyrics(video.title, video.author);
  }

  function wordsOf(s) {
    return normalizeForMatch(s).split(' ').filter(Boolean);
  }

  // Compare lyric lines with YouTube auto-captions (speech recognition of the singer) to find the offset
  function autoAlignWithAsr(lrc, asr) {
    const asrWords = asr.map((a) => new Set(wordsOf(a.text)));
    const diffs = [];
    for (const line of lrc) {
      const w = wordsOf(line.text);
      if (w.length < 3) continue;
      let best = 0;
      let bestTime = null;
      for (let i = 0; i < asr.length; i++) {
        let hits = 0;
        for (const x of w) if (asrWords[i].has(x)) hits++;
        const score = hits / w.length;
        if (score > best) {
          best = score;
          bestTime = asr[i].time;
        }
      }
      if (best >= 0.5 && bestTime !== null) diffs.push(bestTime - line.time);
    }
    if (diffs.length < 3) return null;
    const sorted = [...diffs].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const inliers = diffs.filter((d) => Math.abs(d - median) <= 2);
    if (inliers.length < 3) return null;
    const mean = inliers.reduce((s, d) => s + d, 0) / inliers.length;
    return Math.round(-mean * 10) / 10;
  }

  // Fetch lyrics from backend
  async function fetchLyrics(query, author = '') {
    lyricsBadge.textContent = 'Đang tìm...';
    lyricsBadge.className = 'lyrics-badge';
    parsedLrc = [];
    activeLineIndex = -1;

    lyricsBody.innerHTML = `
      <div class="lyrics-empty">
        <div class="lyrics-empty-icon">⏳</div>
        <p>Đang tìm lời bài hát cho "${escapeHtml(query)}"...</p>
      </div>
    `;

    try {
      if (!isStaticHost) {
        const params = new URLSearchParams({ q: query });
        if (author) params.set('author', author);
        const resp = await fetch(`/api/lyrics?${params.toString()}`);
        if (resp.ok) {
          const data = await resp.json();
          lyricsTracks = data.tracks || [];
        } else {
          lyricsTracks = await fetchLyricsClientSide(query, author);
        }
      } else {
        lyricsTracks = await fetchLyricsClientSide(query, author);
      }

      if (lyricsTracks.length === 0) {
        lyricsBadge.textContent = 'Không tìm thấy';
        lyricsBody.innerHTML = `
          <div class="lyrics-empty">
            <div class="lyrics-empty-icon">🔍</div>
            <p>Chưa tìm thấy lời tự động cho bài này.</p>
            <small>Bạn thử gõ lại tên bài hát ngắn gọn hơn ở ô <b>Tìm lời</b> phía trên (bỏ chữ "Official MV", "Karaoke"...), hoặc bấm <b>✏️ Sửa lời</b> để dán lời vào nhé!</small>
          </div>
        `;
        return;
      }

      // Prefer the version whose length is closest to the video among top candidates
      const vSec = currentVideo && currentVideo.seconds;
      if (vSec) {
        const top = lyricsTracks.slice(0, 3);
        top.sort((a, b) => Math.abs((a.duration || 0) - vSec) - Math.abs((b.duration || 0) - vSec));
        lyricsTracks = [...top, ...lyricsTracks.slice(3)];
      }
      renderLyricsTrack(lyricsTracks[0]);

      // Auto-align LRC timing with the singer using YouTube auto-captions
      if (currentAsr && parsedLrc.length > 0 && currentVideo && typeof syncOffsetMap[currentVideo.videoId] !== 'number') {
        const off = autoAlignWithAsr(parsedLrc, currentAsr);
        if (off !== null) {
          syncOffset = off;
          offsetVal.textContent = `${off > 0 ? '+' : ''}${off.toFixed(1)}s`;
          introHint.classList.add('hidden');
          lyricsBadge.textContent = '🤖 Tự khớp theo giọng hát';
          lyricsBadge.className = 'lyrics-badge synced';
          activeLineIndex = -2;
          syncLyricsNow();
        }
      }
    } catch (err) {
      lyricsBadge.textContent = 'Lỗi';
      lyricsBody.innerHTML = `
        <div class="lyrics-empty">
          <div class="lyrics-empty-icon">⚠️</div>
          <p>${escapeHtml(err.message || 'Không thể tải lời bài hát.')}</p>
        </div>
      `;
    }
  }

  function renderLyricsTrack(track) {
    activeLineIndex = -1;
    currentTrackDuration = Number(track.duration) || 0;
    if (track.syncedLyrics) {
      parsedLrc = parseLrc(track.syncedLyrics);
      if (parsedLrc.length > 0) {
        renderSyncedLines(parsedLrc, '⚡ Đồng bộ');
        checkMvDurationMismatch();
        return;
      }
    }
    parsedLrc = [];
    renderPlainLyrics(track.plainLyrics || '', '📄 Lời thường');
  }

  function checkMvDurationMismatch() {
    if (!currentVideo || !currentTrackDuration) return;
    if (typeof syncOffsetMap[currentVideo.videoId] === 'number') return; // User already synced this video
    const videoDur = (ytPlayer && ytPlayer.getDuration ? ytPlayer.getDuration() : 0) || currentVideo.seconds || 0;
    if (videoDur > 0 && Math.abs(videoDur - currentTrackDuration) >= 8) {
      lyricsBadge.textContent = '⚡ MV có intro • Bấm Bắt đầu hát';
      introHint.classList.remove('hidden');
    }
  }

  function renderCustomOrRawLyrics(rawText, isCustom = false) {
    activeLineIndex = -1;
    const maybeLrc = parseLrc(rawText);
    if (maybeLrc.length > 0) {
      parsedLrc = maybeLrc;
      renderSyncedLines(parsedLrc, isCustom ? '✏️ Tự lưu (Đồng bộ)' : '⚡ Đồng bộ');
    } else {
      parsedLrc = [];
      renderPlainLyrics(rawText, isCustom ? '✏️ Tự lưu' : '📄 Lời thường');
    }
  }

  function renderSyncedLines(lines, badgeText) {
    lyricsBadge.textContent = badgeText;
    lyricsBadge.className = 'lyrics-badge synced';
    syncControlGroup.classList.remove('hidden');

    lyricsBody.innerHTML = '';
    const frag = document.createDocumentFragment();
    lines.forEach((line) => {
      const div = document.createElement('div');
      div.className = 'lyric-line';
      div.innerHTML = `<span class="lyric-time">${formatTime(line.time)}</span><span class="lyric-text">${escapeHtml(line.text)}</span>`;
      div.addEventListener('click', () => {
        if (!ytPlayer || typeof ytPlayer.getCurrentTime !== 'function') return;
        if (tapSyncMode) {
          const now = ytPlayer.getCurrentTime();
          syncOffset = Math.round((line.time - now) * 10) / 10;
          setTapSyncMode(false);
          updateOffsetUI();
          return;
        }
        if (typeof ytPlayer.seekTo === 'function') {
          const target = Math.max(0, line.time - syncOffset);
          ytPlayer.seekTo(target, true);
          if (ytPlayer.playVideo) ytPlayer.playVideo();
        }
      });
      frag.appendChild(div);
    });
    lyricsBody.appendChild(frag);
    lyricsBody.scrollTop = 0;
  }

  function renderPlainLyrics(text, badgeText) {
    lyricsBadge.textContent = badgeText;
    lyricsBadge.className = 'lyrics-badge plain';
    syncControlGroup.classList.add('hidden');
    lyricsBody.innerHTML = `<div class="plain-lyrics">${escapeHtml(text)}</div>`;
    lyricsBody.scrollTop = 0;
  }

  // A-B Loop UI
  function updateLoopUI() {
    if (loopA === null && loopB === null) {
      loopStatus.textContent = '';
      clearLoopBtn.classList.add('hidden');
      setPointABtn.classList.remove('active');
      setPointBBtn.classList.remove('active');
      return;
    }

    clearLoopBtn.classList.remove('hidden');
    setPointABtn.classList.toggle('active', loopA !== null);
    setPointBBtn.classList.toggle('active', loopB !== null);

    if (loopA !== null && loopB === null) {
      loopStatus.textContent = `A: ${formatTime(loopA)} → Chọn B`;
    } else if (loopA !== null && loopB !== null) {
      loopStatus.textContent = `Đang lặp ${formatTime(loopA)} → ${formatTime(loopB)}`;
    }
  }

  // Favorites & Recents
  function isFavorite(videoId) {
    return favorites.some((f) => f.videoId === videoId);
  }

  function updateFavoriteButton() {
    if (!currentVideo) return;
    favoriteBtn.textContent = isFavorite(currentVideo.videoId) ? '❤️' : '🤍';
  }

  function renderSavedList() {
    const items = activeSavedTab === 'favorites' ? favorites : recents;
    savedList.innerHTML = '';
    if (items.length === 0) {
      savedList.innerHTML = `<div style="color: var(--text-muted); font-size: 13px; padding: 6px 0;">Chưa có bài hát nào ở mục này.</div>`;
      return;
    }

    for (const v of items) {
      const el = document.createElement('div');
      el.className = 'saved-item';
      el.innerHTML = `
        <img src="${v.thumbnail}" alt="" />
        <div class="saved-item-info">
          <div class="saved-item-title">${escapeHtml(v.title)}</div>
          <div class="saved-item-author">${escapeHtml(v.author)}</div>
        </div>
      `;
      el.addEventListener('click', () => selectVideo(v));
      savedList.appendChild(el);
    }
  }

  // Event Listeners
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (window.innerWidth <= 980) setMobileView('search');
    searchYouTube(searchInput.value);
  });

  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (window.innerWidth <= 980) setMobileView('search');
      searchYouTube(chip.dataset.query);
    });
  });

  if (mobileNav) {
    mobileNav.addEventListener('click', (e) => {
      const btn = e.target.closest('.mobile-nav-btn');
      if (!btn) return;
      setMobileView(btn.dataset.view);
    });
  }

  document.getElementById('brandHome').addEventListener('click', () => {
    searchInput.focus();
  });

  lyricsSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = lyricsSearchInput.value.trim();
    if (q) fetchLyrics(q);
  });

  fontDecBtn.addEventListener('click', () => {
    fontSize = Math.max(14, fontSize - 2);
    applyFontSize();
  });

  fontIncBtn.addEventListener('click', () => {
    fontSize = Math.min(34, fontSize + 2);
    applyFontSize();
  });

  offsetDecBtn.addEventListener('click', () => {
    syncOffset = Math.round((syncOffset - 0.5) * 10) / 10;
    updateOffsetUI();
  });

  offsetIncBtn.addEventListener('click', () => {
    syncOffset = Math.round((syncOffset + 0.5) * 10) / 10;
    updateOffsetUI();
  });

  firstLineBtn.addEventListener('click', () => {
    if (!ytPlayer || typeof ytPlayer.getCurrentTime !== 'function' || parsedLrc.length === 0) return;
    const now = ytPlayer.getCurrentTime();
    syncOffset = Math.round((parsedLrc[0].time - now) * 10) / 10;
    introHint.classList.add('hidden');
    updateOffsetUI();
  });

  closeIntroHintBtn.addEventListener('click', () => introHint.classList.add('hidden'));

  tapSyncBtn.addEventListener('click', () => {
    setTapSyncMode(!tapSyncMode);
  });

  cancelTapSyncBtn.addEventListener('click', () => {
    setTapSyncMode(false);
  });

  autoScrollBtn.addEventListener('click', () => {
    autoScroll = !autoScroll;
    autoScrollBtn.classList.toggle('active', autoScroll);
    autoScrollBtn.textContent = autoScroll ? 'Tự cuộn: Bật' : 'Tự cuộn: Tắt';
  });

  editLyricsBtn.addEventListener('click', () => {
    const isOpening = lyricsEditor.classList.contains('hidden');
    lyricsEditor.classList.toggle('hidden');
    if (isOpening) {
      if (currentVideo && customLyricsMap[currentVideo.videoId]) {
        lyricsTextarea.value = customLyricsMap[currentVideo.videoId];
      } else if (lyricsTracks.length > 0) {
        const t = lyricsTracks[0];
        lyricsTextarea.value = t.syncedLyrics || t.plainLyrics || '';
      } else {
        lyricsTextarea.value = '';
      }
      lyricsTextarea.focus();
    }
  });

  cancelEditLyricsBtn.addEventListener('click', () => {
    lyricsEditor.classList.add('hidden');
  });

  saveCustomLyricsBtn.addEventListener('click', () => {
    const text = lyricsTextarea.value.trim();
    if (!text) return;
    if (currentVideo) {
      customLyricsMap[currentVideo.videoId] = text;
      saveJson('singtube_custom_lyrics', customLyricsMap);
    }
    lyricsEditor.classList.add('hidden');
    renderCustomOrRawLyrics(text, true);
  });

  // Video Overlay Controls (auto-hide on mouseout + CC toggle)
  function togglePlayPause() {
    if (!ytPlayer || typeof ytPlayer.getPlayerState !== 'function') return;
    if (ytPlayer.getPlayerState() === 1) {
      ytPlayer.pauseVideo();
    } else {
      ytPlayer.playVideo();
    }
  }

  videoOverlay.addEventListener('click', (e) => {
    if (e.target.closest('.video-controls-bar')) return;
    if (isTouchDevice) {
      if (!videoWrapper.classList.contains('controls-visible')) {
        showTouchControlsTemporarily();
        return;
      }
      togglePlayPause();
      showTouchControlsTemporarily();
      return;
    }
    togglePlayPause();
  });

  videoControlsBar.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isTouchDevice) showTouchControlsTemporarily();
  });

  centerPlayBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePlayPause();
  });

  playPauseBtn.addEventListener('click', () => {
    togglePlayPause();
  });

  muteBtn.addEventListener('click', () => {
    if (!ytPlayer || typeof ytPlayer.isMuted !== 'function') return;
    if (ytPlayer.isMuted()) {
      ytPlayer.unMute();
    } else {
      ytPlayer.mute();
    }
    updatePlayerOverlayUI();
  });

  seekBarWrap.addEventListener('click', (e) => {
    if (!ytPlayer || typeof ytPlayer.getDuration !== 'function') return;
    const dur = ytPlayer.getDuration();
    if (!dur) return;
    const rect = seekBarWrap.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    ytPlayer.seekTo(ratio * dur, true);
    updatePlayerOverlayUI();
  });

  ccToggleBtn.addEventListener('click', () => {
    ccEnabled = !ccEnabled;
    applyCcState();
  });

  fullscreenBtn.addEventListener('click', () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (videoWrapper.requestFullscreen) {
      videoWrapper.requestFullscreen().catch(() => {});
    }
  });

  // Video Practice Controls
  seekBackBtn.addEventListener('click', () => {
    if (ytPlayer && ytPlayer.getCurrentTime) {
      ytPlayer.seekTo(Math.max(0, ytPlayer.getCurrentTime() - 5), true);
    }
  });

  seekFwdBtn.addEventListener('click', () => {
    if (ytPlayer && ytPlayer.getCurrentTime) {
      ytPlayer.seekTo(ytPlayer.getCurrentTime() + 5, true);
    }
  });

  speedPills.addEventListener('click', (e) => {
    const btn = e.target.closest('.speed-btn');
    if (!btn) return;
    const rate = Number(btn.dataset.rate);
    speedPills.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    if (ytPlayer && ytPlayer.setPlaybackRate) {
      try { ytPlayer.setPlaybackRate(rate); } catch {}
    }
  });

  setPointABtn.addEventListener('click', () => {
    if (!ytPlayer || !ytPlayer.getCurrentTime) return;
    loopA = ytPlayer.getCurrentTime();
    if (loopB !== null && loopB <= loopA) loopB = null;
    updateLoopUI();
  });

  setPointBBtn.addEventListener('click', () => {
    if (!ytPlayer || !ytPlayer.getCurrentTime) return;
    const now = ytPlayer.getCurrentTime();
    if (loopA === null) {
      loopA = Math.max(0, now - 10);
    }
    if (now > loopA + 1) {
      loopB = now;
      ytPlayer.seekTo(loopA, true);
      updateLoopUI();
    }
  });

  clearLoopBtn.addEventListener('click', () => {
    loopA = null;
    loopB = null;
    updateLoopUI();
  });

  // Favorite button
  favoriteBtn.addEventListener('click', () => {
    if (!currentVideo) return;
    if (isFavorite(currentVideo.videoId)) {
      favorites = favorites.filter((f) => f.videoId !== currentVideo.videoId);
    } else {
      favorites = [currentVideo, ...favorites];
    }
    saveJson('singtube_favorites', favorites);
    updateFavoriteButton();
    if (!savedBar.classList.contains('hidden')) renderSavedList();
  });

  // Saved drawer toggle
  toggleSavedBtn.addEventListener('click', () => {
    savedBar.classList.toggle('hidden');
    if (!savedBar.classList.contains('hidden')) renderSavedList();
  });

  closeSavedBtn.addEventListener('click', () => {
    savedBar.classList.add('hidden');
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeSavedTab = btn.dataset.tab;
      renderSavedList();
    });
  });

  // Init
  setMobileView('search');
  applyFontSize();
  updateOffsetUI();
})();
