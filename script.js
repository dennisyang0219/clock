/* ==========================================================================
   Clockwise Reveal Timer - Application Logic
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // --- DOM Elements ---
  const clearLayer = document.getElementById('clearLayer');
  const baseLayer = document.getElementById('baseLayer');
  const baseImage = document.getElementById('baseImage');
  const clearImage = document.getElementById('clearImage');
  const sweepHand = document.getElementById('sweepHand');
  const progressRing = document.getElementById('progressRing');
  const dialTicksContainer = document.getElementById('dialTicks');
  const clockDial = document.getElementById('clockDial');

  const timeDisplay = document.getElementById('timeDisplay');
  const fractionDisplay = document.getElementById('fractionDisplay');
  const statusBadge = document.getElementById('statusBadge');
  const statusText = document.getElementById('statusText');
  const progressPercent = document.getElementById('progressPercent');

  const startPauseBtn = document.getElementById('startPauseBtn');
  const startIcon = document.getElementById('startIcon');
  const pauseIcon = document.getElementById('pauseIcon');
  const startPauseText = document.getElementById('startPauseText');
  const resetBtn = document.getElementById('resetBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const exitFullscreenFloatingBtn = document.getElementById('exitFullscreenFloatingBtn');

  const pictureCards = document.querySelectorAll('.pic-card');
  const picFilterBtns = document.querySelectorAll('.pic-filter-btn');
  const fileInput = document.getElementById('fileInput');
  const uploadDropZone = document.getElementById('uploadDropZone');

  const presetBtns = document.querySelectorAll('.preset-btn, .test-pill-btn');
  const inputMinutes = document.getElementById('inputMinutes');
  const inputSeconds = document.getElementById('inputSeconds');
  const applyCustomBtn = document.getElementById('applyCustomBtn');
  const stepperBtns = document.querySelectorAll('.step-btn');

  const effectStyleSelect = document.getElementById('effectStyle');
  const soundToggle = document.getElementById('soundToggle');
  const needleToggle = document.getElementById('needleToggle');
  const testSoundBtn = document.getElementById('testSoundBtn');
  const toggleAdvOptions = document.getElementById('toggleAdvOptions');
  const collapsibleCard = toggleAdvOptions.closest('.panel-card');

  // --- Timer State ---
  let totalDurationMs = 5 * 60 * 1000; // default 5 minutes
  let remainingMs = totalDurationMs;
  let isRunning = false;
  let isFinished = false;
  let animationFrameId = null;
  let lastTimestamp = 0;

  // --- SVG Ring Setup ---
  const ringRadius = 206;
  const ringCircumference = 2 * Math.PI * ringRadius;
  progressRing.style.strokeDasharray = `${ringCircumference} ${ringCircumference}`;
  progressRing.style.strokeDashoffset = ringCircumference;

  // --- Generate Clock Face Ticks ---
  const totalTicks = 60;
  const tickElements = [];
  for (let i = 0; i < totalTicks; i++) {
    const tick = document.createElement('div');
    tick.className = 'tick' + (i % 5 === 0 ? ' major' : '');
    const angle = i * 6; // 360 / 60 = 6 deg
    tick.style.transform = `rotate(${angle}deg)`;
    dialTicksContainer.appendChild(tick);
    tickElements.push({ el: tick, angle });
  }

  // --- Audio Synthesis via Web Audio API (10-second Completion Chime) ---
  let audioCtx = null;
  let activeMasterGain = null;
  let activeChimeTimeout = null;
  let isChimePlaying = false;

  function getAudioContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function stopCompletionChime() {
    if (activeChimeTimeout) {
      clearTimeout(activeChimeTimeout);
      activeChimeTimeout = null;
    }
    if (activeMasterGain && audioCtx) {
      try {
        const now = audioCtx.currentTime;
        activeMasterGain.gain.cancelScheduledValues(now);
        activeMasterGain.gain.setValueAtTime(activeMasterGain.gain.value, now);
        activeMasterGain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
        const gainToDisconnect = activeMasterGain;
        setTimeout(() => {
          try { gainToDisconnect.disconnect(); } catch (e) {}
        }, 100);
      } catch (e) {}
      activeMasterGain = null;
    }
    isChimePlaying = false;
    if (testSoundBtn) {
      testSoundBtn.textContent = '🔊 試聽';
    }
  }

  function playCompletionChime() {
    if (!soundToggle.checked) return;
    stopCompletionChime();

    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(1.0, now);
      masterGain.connect(ctx.destination);
      activeMasterGain = masterGain;
      isChimePlaying = true;

      if (testSoundBtn) {
        testSoundBtn.textContent = '🔇 停止';
      }

      // 10-second celebratory melody (5 phrases of 2 seconds each = 10.0s total)
      const phrases = [
        // 0.0s - 2.0s: C Major uplifting bell arpeggio
        { offset: 0.0, freqs: [523.25, 659.25, 783.99, 1046.50] },
        // 2.0s - 4.0s: D Minor / F Major bright progression
        { offset: 2.0, freqs: [587.33, 698.46, 880.00, 1174.66] },
        // 4.0s - 6.0s: E Minor / G Major progression
        { offset: 4.0, freqs: [659.25, 783.99, 987.77, 1318.51] },
        // 6.0s - 8.0s: G7 energetic build-up
        { offset: 6.0, freqs: [783.99, 987.77, 1174.66, 1567.98] },
        // 8.0s - 10.0s: C Major grand finale chime
        { offset: 8.0, freqs: [523.25, 659.25, 783.99, 1046.50] }
      ];

      phrases.forEach(({ offset, freqs }, index) => {
        const pattern = [
          { f: freqs[0], t: 0.00, d: 0.35, v: 0.30 },
          { f: freqs[1], t: 0.18, d: 0.35, v: 0.30 },
          { f: freqs[2], t: 0.36, d: 0.35, v: 0.32 },
          { f: freqs[3], t: 0.54, d: 0.65, v: 0.36 },
          { f: freqs[2], t: 1.15, d: 0.25, v: 0.28 },
          { f: freqs[3], t: 1.38, d: index === 4 ? 0.62 : 0.58, v: 0.38 }
        ];

        pattern.forEach(({ f, t, d, v }) => {
          const startTime = now + offset + t;

          // Main warm tone
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, startTime);

          gain.gain.setValueAtTime(0.0001, startTime);
          gain.gain.linearRampToValueAtTime(v, startTime + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, startTime + d);

          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(startTime);
          osc.stop(startTime + d);

          // Harmonic crystal bell overtone (octave higher)
          const oscBell = ctx.createOscillator();
          const gainBell = ctx.createGain();
          oscBell.type = 'sine';
          oscBell.frequency.setValueAtTime(f * 2, startTime);

          gainBell.gain.setValueAtTime(0.0001, startTime);
          gainBell.gain.linearRampToValueAtTime(v * 0.35, startTime + 0.02);
          gainBell.gain.exponentialRampToValueAtTime(0.0001, startTime + d * 0.8);

          oscBell.connect(gainBell);
          gainBell.connect(masterGain);
          oscBell.start(startTime);
          oscBell.stop(startTime + d);
        });
      });

      activeChimeTimeout = setTimeout(() => {
        isChimePlaying = false;
        activeMasterGain = null;
        if (testSoundBtn) {
          testSoundBtn.textContent = '🔊 試聽';
        }
      }, 10000);
    } catch (e) {
      console.warn('Audio playback error:', e);
    }
  }

  // --- Effect Style Update ---
  function updateBaseLayerEffect(progressRatio = 0) {
    const style = effectStyleSelect.value;
    baseLayer.className = `reveal-layer base-layer style-${style}`;

    // Dynamic gradual transition of the unrevealed portion as time advances
    if (style === 'blur') {
      const dynamicBlur = Math.max(0, (1 - progressRatio) * 22);
      const brightness = 0.65 + progressRatio * 0.35;
      const saturation = 0.7 + progressRatio * 0.3;
      baseImage.style.filter = `blur(${dynamicBlur.toFixed(1)}px) brightness(${brightness.toFixed(2)}) saturate(${saturation.toFixed(2)})`;
    } else if (style === 'grayscale') {
      const gray = Math.max(0, (1 - progressRatio) * 100);
      baseImage.style.filter = `grayscale(${gray.toFixed(0)}%) brightness(${0.7 + progressRatio * 0.3})`;
    } else if (style === 'dark') {
      const b = 0.18 + progressRatio * 0.82;
      baseImage.style.filter = `brightness(${b.toFixed(2)})`;
    } else {
      baseImage.style.filter = '';
    }
  }

  // --- Display & Visual Update ---
  function updateVisuals(progressRatio) {
    // Progress ratio between 0 and 1
    const clampedRatio = Math.max(0, Math.min(1, progressRatio));
    const sweepDeg = clampedRatio * 360;

    // 1. Update Conic Mask & Sweep Hand
    if (clampedRatio <= 0.0001) {
      clearLayer.style.opacity = '0';
      clearLayer.style.webkitMaskImage = 'none';
      clearLayer.style.maskImage = 'none';
      sweepHand.style.transform = 'rotate(0deg)';
    } else if (clampedRatio >= 0.9999) {
      clearLayer.style.opacity = '1';
      clearLayer.style.webkitMaskImage = 'none';
      clearLayer.style.maskImage = 'none';
      sweepHand.style.transform = 'rotate(360deg)';
    } else {
      clearLayer.style.opacity = '1';
      const maskStr = `conic-gradient(from 0deg at 50% 50%, #000 0deg, #000 ${sweepDeg}deg, transparent ${sweepDeg + 0.3}deg, transparent 360deg)`;
      clearLayer.style.webkitMaskImage = maskStr;
      clearLayer.style.maskImage = maskStr;
      sweepHand.style.transform = `rotate(${sweepDeg}deg)`;
    }

    // 2. Update SVG Outer Ring (fills clockwise with time elapsed)
    const offset = ringCircumference * (1 - clampedRatio);
    progressRing.style.strokeDashoffset = offset;

    // 3. Update Dial Ticks (highlight passed ticks)
    tickElements.forEach(tick => {
      if (clampedRatio >= 1 || (clampedRatio > 0 && tick.angle <= sweepDeg)) {
        tick.el.classList.add('active-pass');
      } else {
        tick.el.classList.remove('active-pass');
      }
    });

    // 4. Update Gradual Background Filter
    updateBaseLayerEffect(clampedRatio);

    // 5. Update Status Text
    const percentInt = Math.floor(clampedRatio * 100);
    progressPercent.textContent = `揭示進度 ${percentInt}%`;
  }

  function updateTimeDisplay(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    const formattedMins = String(minutes).padStart(2, '0');
    const formattedSecs = String(seconds).padStart(2, '0');
    timeDisplay.textContent = `${formattedMins}:${formattedSecs}`;

    // Fractional tenth of second for high precision readout
    const fraction = Math.floor((ms % 1000) / 100);
    fractionDisplay.textContent = `.${fraction}`;

    // Update document title for quick glance
    if (isRunning) {
      document.title = `(${formattedMins}:${formattedSecs}) 倒數中 | 揭秘時鐘`;
    } else {
      document.title = '順時針揭示倒數時鐘 | Clockwise Reveal Timer';
    }
  }

  // --- Timer Loop (Smooth 60fps) ---
  function timerLoop(timestamp) {
    if (!isRunning) return;

    if (!lastTimestamp) lastTimestamp = timestamp;
    const delta = timestamp - lastTimestamp;
    lastTimestamp = timestamp;

    remainingMs -= delta;

    if (remainingMs <= 0) {
      remainingMs = 0;
      finishTimer();
      return;
    }

    const elapsedMs = totalDurationMs - remainingMs;
    const progressRatio = elapsedMs / totalDurationMs;

    updateVisuals(progressRatio);
    updateTimeDisplay(remainingMs);

    animationFrameId = requestAnimationFrame(timerLoop);
  }

  // --- Fullscreen & Pokemon Focus Mode Controls ---
  let mouseIdleTimeout = null;

  function resetMouseIdleTimer() {
    document.body.classList.remove('mouse-idle');
    if (mouseIdleTimeout) {
      clearTimeout(mouseIdleTimeout);
    }
    if (isRunning && document.body.classList.contains('fullscreen-pokemon-mode')) {
      mouseIdleTimeout = setTimeout(() => {
        if (isRunning && document.body.classList.contains('fullscreen-pokemon-mode')) {
          document.body.classList.add('mouse-idle');
        }
      }, 2500);
    }
  }

  window.addEventListener('mousemove', resetMouseIdleTimer);
  window.addEventListener('touchstart', resetMouseIdleTimer);

  function enterFullscreenAndFocus() {
    document.body.classList.add('fullscreen-pokemon-mode');
    document.body.classList.add('is-running');
    resetMouseIdleTimer();

    if (!document.fullscreenElement) {
      const elem = document.documentElement;
      if (elem.requestFullscreen) {
        elem.requestFullscreen().catch(err => {
          console.warn('Fullscreen request blocked or not supported:', err);
        });
      } else if (elem.webkitRequestFullscreen) {
        elem.webkitRequestFullscreen();
      }
    }
  }

  function exitFullscreenAndFocus() {
    document.body.classList.remove('fullscreen-pokemon-mode', 'mouse-idle', 'is-running');
    if (mouseIdleTimeout) clearTimeout(mouseIdleTimeout);
    if (document.fullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(err => console.warn(err));
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
  }

  // --- Timer State Controls ---
  function startTimer() {
    stopCompletionChime();
    if (remainingMs <= 0) {
      resetTimer();
    }
    getAudioContext(); // user gesture unlock
    isRunning = true;
    lastTimestamp = 0;

    startIcon.classList.add('hidden');
    pauseIcon.classList.remove('hidden');
    startPauseText.textContent = '暫停倒數';
    startPauseBtn.classList.add('is-running');

    statusBadge.className = 'status-badge running';
    statusText.textContent = '倒數揭示中';
    clockDial.classList.remove('completed');

    // Automatically enter fullscreen and show ONLY the Pokemon
    enterFullscreenAndFocus();

    animationFrameId = requestAnimationFrame(timerLoop);
  }

  function pauseTimer() {
    isRunning = false;
    document.body.classList.remove('mouse-idle', 'is-running');
    if (mouseIdleTimeout) clearTimeout(mouseIdleTimeout);

    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }

    startIcon.classList.remove('hidden');
    pauseIcon.classList.add('hidden');
    startPauseText.textContent = '繼續倒數';
    startPauseBtn.classList.remove('is-running');

    statusBadge.className = 'status-badge paused';
    statusText.textContent = '已暫停';
  }

  function resetTimer() {
    stopCompletionChime();
    pauseTimer();
    isFinished = false;
    remainingMs = totalDurationMs;

    startIcon.classList.remove('hidden');
    pauseIcon.classList.add('hidden');
    startPauseText.textContent = '開始倒數';
    startPauseBtn.classList.remove('is-running');

    statusBadge.className = 'status-badge';
    statusText.textContent = '準備就緒';
    clockDial.classList.remove('completed');

    updateVisuals(0);
    updateTimeDisplay(totalDurationMs);
  }

  function finishTimer() {
    isRunning = false;
    isFinished = true;
    document.body.classList.remove('mouse-idle', 'is-running');
    if (mouseIdleTimeout) clearTimeout(mouseIdleTimeout);

    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }

    // Keep picture 100% revealed and clear
    updateVisuals(1);
    updateTimeDisplay(0);

    startIcon.classList.remove('hidden');
    pauseIcon.classList.add('hidden');
    startPauseText.textContent = '重新開始';
    startPauseBtn.classList.remove('is-running');

    statusBadge.className = 'status-badge finished';
    statusText.textContent = '倒數完成';
    progressPercent.textContent = '圖片已完全清晰 100%';

    clockDial.classList.add('completed');
    playCompletionChime();
  }

  // --- Set Total Time Helper ---
  function setDuration(seconds) {
    totalDurationMs = Math.max(1, seconds) * 1000;
    resetTimer();

    // Sync input boxes
    inputMinutes.value = Math.floor(seconds / 60);
    inputSeconds.value = seconds % 60;
  }

  // --- Picture Selection Handlers ---
  function selectPicture(src, targetCard = null) {
    baseImage.src = src;
    clearImage.src = src;

    pictureCards.forEach(card => card.classList.remove('active'));
    if (targetCard) {
      targetCard.classList.add('active');
    }
  }

  pictureCards.forEach(card => {
    card.addEventListener('click', () => {
      const src = card.dataset.src;
      selectPicture(src, card);
    });
  });

  // --- Category Filter Handler ---
  picFilterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      picFilterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const filter = btn.dataset.filter;
      pictureCards.forEach(card => {
        if (filter === 'all' || card.dataset.category === filter) {
          card.classList.remove('filtered-out');
        } else {
          card.classList.add('filtered-out');
        }
      });
    });
  });

  // --- File Upload / Drag & Drop Handler ---
  function handleFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      alert('請選擇有效的圖片檔案！');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      selectPicture(dataUrl, null);

      // Deselect preset picture cards
      pictureCards.forEach(card => card.classList.remove('active'));
    };
    reader.readAsDataURL(file);
  }

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  });

  uploadDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadDropZone.classList.add('dragover');
  });

  uploadDropZone.addEventListener('dragleave', () => {
    uploadDropZone.classList.remove('dragover');
  });

  uploadDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadDropZone.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  // --- Preset Times Buttons ---
  presetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      presetBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const sec = parseInt(btn.dataset.seconds, 10);
      setDuration(sec);
    });
  });

  // --- Number Steppers (+ / -) ---
  stepperBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.target;
      const input = document.getElementById(targetId);
      let val = parseInt(input.value, 10) || 0;
      const min = parseInt(input.min, 10) || 0;
      const max = parseInt(input.max, 10) || 999;

      if (btn.classList.contains('plus')) {
        val = Math.min(max, val + 1);
      } else {
        val = Math.max(min, val - 1);
      }
      input.value = val;
    });
  });

  // --- Apply Custom Time ---
  applyCustomBtn.addEventListener('click', () => {
    presetBtns.forEach(b => b.classList.remove('active'));
    const mins = parseInt(inputMinutes.value, 10) || 0;
    const secs = parseInt(inputSeconds.value, 10) || 0;
    const totalSecs = mins * 60 + secs;

    if (totalSecs <= 0) {
      alert('請輸入大於 0 秒的倒數時間！');
      return;
    }
    setDuration(totalSecs);
  });

  // Enter key in custom inputs
  [inputMinutes, inputSeconds].forEach(input => {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        applyCustomBtn.click();
      }
    });
  });

  // --- Control Buttons ---
  startPauseBtn.addEventListener('click', () => {
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  });

  resetBtn.addEventListener('click', resetTimer);

  // --- Options Toggles ---
  effectStyleSelect.addEventListener('change', () => {
    const elapsedMs = totalDurationMs - remainingMs;
    const ratio = totalDurationMs > 0 ? elapsedMs / totalDurationMs : 0;
    updateBaseLayerEffect(ratio);
  });

  needleToggle.addEventListener('change', () => {
    sweepHand.style.display = needleToggle.checked ? 'block' : 'none';
  });

  soundToggle.addEventListener('change', () => {
    if (!soundToggle.checked) {
      stopCompletionChime();
    }
  });

  testSoundBtn.addEventListener('click', () => {
    if (isChimePlaying) {
      stopCompletionChime();
    } else {
      playCompletionChime();
    }
  });

  toggleAdvOptions.addEventListener('click', () => {
    collapsibleCard.classList.toggle('collapsed');
  });

  // --- Fullscreen Toggle Button ---
  fullscreenBtn.addEventListener('click', () => {
    if (!document.body.classList.contains('fullscreen-pokemon-mode')) {
      enterFullscreenAndFocus();
    } else {
      exitFullscreenAndFocus();
    }
  });

  if (exitFullscreenFloatingBtn) {
    exitFullscreenFloatingBtn.addEventListener('click', exitFullscreenAndFocus);
  }

  // Listen to native exit fullscreen (e.g. ESC pressed)
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) {
      document.body.classList.remove('fullscreen-pokemon-mode', 'mouse-idle', 'is-running');
      if (mouseIdleTimeout) clearTimeout(mouseIdleTimeout);
    }
  });

  // Clicking on clock dial in fullscreen mode toggles start / pause
  clockDial.addEventListener('click', () => {
    if (document.body.classList.contains('fullscreen-pokemon-mode')) {
      startPauseBtn.click();
    }
  });

  // --- Keyboard Shortcuts ---
  window.addEventListener('keydown', (e) => {
    // Ignore if typing in text input
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      startPauseBtn.click();
    } else if (e.code === 'KeyR') {
      resetBtn.click();
    } else if (e.code === 'KeyF') {
      fullscreenBtn.click();
    } else if (e.code === 'Escape') {
      exitFullscreenAndFocus();
    }
  });

  // Initialize view
  updateBaseLayerEffect(0);
  resetTimer();
});
