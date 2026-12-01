(() => {
  'use strict';

  const video = document.querySelector('#source-video');
  const output = document.querySelector('#ascii-canvas');
  const sample = document.querySelector('#sample-canvas');
  const ctx = output.getContext('2d');
  const sampleCtx = sample.getContext('2d', { willReadFrequently: true });
  const runProgram = document.querySelector('#run-program');
  const cover = document.querySelector('#cover');
  const mainContent = document.querySelector('#main-content');
  const systemLog = document.querySelector('#system-log');
  const retryVideo = document.querySelector('#retry-video');
  const mediaError = document.querySelector('#media-error');
  const sourceCode = document.querySelector('#source-code');
  const codeViewport = document.querySelector('#code-viewport');
  const sourceUrl = (document.currentScript && document.currentScript.getAttribute('src')) || './script.js';
  const ramp = '.:-=+*#%@';
  const columns = 108;
  const fontSize = 12;
  const lineHeight = 13;
  const font = `${fontSize}px Consolas, "Liberation Mono", monospace`;
  let cellWidth = 0;
  let rows = 0;
  let frameHandle = null;
  let frameMethod = null;
  let failed = false;
  const isMobile = window.matchMedia('(pointer: coarse)').matches;
  let frameRate = 30;
  let nextFrameAt = 0;
  let lastMediaTime = -1;
  let averageRenderMs = 0;
  let samples = 0;
  let frameGeneration = 0;
  let started = false;

  function log(message, warning = false) {
    if (!started) return;
    const line = document.createElement('div');
    const marker = document.createElement('span');
    marker.className = warning ? 'log-marker log-warning' : 'log-marker';
    marker.textContent = warning ? '!' : '›';
    line.append(marker, document.createTextNode(message));
    systemLog.append(line);
    while (systemLog.children.length > 3) systemLog.firstElementChild.remove();
  }

  function sizeGrid() {
    if (!video.videoWidth || !video.videoHeight) return;
    ctx.font = font;
    cellWidth = ctx.measureText('M').width;
    rows = Math.max(1, Math.round(columns * (video.videoHeight / video.videoWidth) * cellWidth / lineHeight));
    sample.width = columns;
    sample.height = rows;
    output.width = Math.ceil(columns * cellWidth);
    output.height = rows * lineHeight;
    ctx.font = font;
    ctx.textBaseline = 'middle';
  }

  function renderFrame() {
    if (!started || failed || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !rows) return false;
    try {
      sampleCtx.drawImage(video, 0, 0, columns, rows);
      const pixels = sampleCtx.getImageData(0, 0, columns, rows).data;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, output.width, output.height);
      let previousColor = -1;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
          const index = (y * columns + x) * 4;
          const r = pixels[index];
          const g = pixels[index + 1];
          const b = pixels[index + 2];
          const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const character = ramp[Math.min(ramp.length - 1, Math.floor(luminance / 256 * ramp.length))];
          const color = (r << 16) | (g << 8) | b;
          if (color !== previousColor) {
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            previousColor = color;
          }
          ctx.fillText(character, x * cellWidth, (y + 0.5) * lineHeight);
        }
      }
      return true;
    } catch (error) {
      failed = true;
      stopFrames();
      video.pause();
      showMediaError('영상 화면을 읽을 수 없습니다. 다시 불러오거나 로컬 서버에서 실행해 주세요.', true);
      console.error(error);
      return false;
    }
  }

  function stopFrames() {
    if (frameHandle === null) return;
    if (frameMethod === 'video') {
      if (typeof video.cancelVideoFrameCallback === 'function') video.cancelVideoFrameCallback(frameHandle);
    } else cancelAnimationFrame(frameHandle);
    frameHandle = null;
    frameGeneration++;
  }

  function renderScheduledFrame(now, mediaTime) {
    if (document.hidden || now + 1 < nextFrameAt || mediaTime === lastMediaTime) return;
    const started = performance.now();
    if (!renderFrame()) return;
    lastMediaTime = mediaTime;
    const elapsed = performance.now() - started;
    if (isMobile) {
      averageRenderMs = samples ? averageRenderMs * 0.9 + elapsed * 0.1 : elapsed;
      samples++;
      if (samples >= 20) {
        if (averageRenderMs > 32) frameRate = 15;
        else if (averageRenderMs > 20) frameRate = 24;
        else if (averageRenderMs < 12) frameRate = 30;
      }
    }
    const interval = 1000 / frameRate;
    nextFrameAt = Math.max(nextFrameAt, now - interval) + interval;
  }

  function scheduleFrame() {
    if (!started || document.hidden || video.paused || video.ended || failed || frameHandle !== null) return;
    const generation = frameGeneration;
    if (typeof video.requestVideoFrameCallback === 'function') {
      frameMethod = 'video';
      frameHandle = video.requestVideoFrameCallback((now, metadata) => {
        if (generation !== frameGeneration) return;
        frameHandle = null;
        renderScheduledFrame(now, metadata.mediaTime);
        scheduleFrame();
      });
    } else {
      frameMethod = 'animation';
      frameHandle = requestAnimationFrame(now => {
        if (generation !== frameGeneration) return;
        frameHandle = null;
        renderScheduledFrame(now, video.currentTime);
        scheduleFrame();
      });
    }
  }

  function showMediaError(message, canRetry = false) {
    mediaError.textContent = message;
    mediaError.hidden = false;
    retryVideo.hidden = !canRetry;
  }

  function playbackFailed(error) {
    if (!started) return;
    showMediaError('영상을 시작하지 못했어요. 버튼을 눌러 다시 시도해 주세요.', true);
    log('재생이 차단되어 다시 시도가 필요합니다.', true);
    console.error(error);
  }

  function watchPlayback(request) {
    if (!request || typeof request.then !== 'function') return;
    request.then(() => {
      mediaError.hidden = true;
      retryVideo.hidden = true;
    }).catch(playbackFailed);
  }

  runProgram.addEventListener('click', () => {
    if (started) return;
    started = true;
    video.muted = false;
    video.volume = 1;
    video.loop = true;
    if (failed) { failed = false; video.load(); }
    let playback;
    try { playback = video.play(); }
    catch (error) { playbackFailed(error); }

    mainContent.hidden = false;
    mainContent.classList.add('is-active');
    cover.classList.add('is-leaving');
    cover.setAttribute('aria-hidden', 'true');
    runProgram.disabled = true;
    mainContent.focus({ preventScroll: true });
    log(video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA ? '영상 데이터 준비 완료' : '영상 데이터를 불러오는 중');
    log('Canvas 렌더러 초기화 중');
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      sizeGrid();
      renderFrame();
      if (rows) log(`ASCII 격자 준비: ${columns} × ${rows}`);
    }
    watchPlayback(playback);
    loadSource();
  });

  video.addEventListener('loadedmetadata', () => {
    sizeGrid();
    log(`영상 준비: ${video.videoWidth} × ${video.videoHeight}`);
  });
  video.addEventListener('loadeddata', () => {
    if (!started) return;
    renderFrame();
  });
  video.addEventListener('seeked', () => { lastMediaTime = -1; nextFrameAt = 0; renderFrame(); });
  video.addEventListener('play', () => { nextFrameAt = 0; lastMediaTime = -1; scheduleFrame(); });
  video.addEventListener('playing', () => log('영상 재생 및 ASCII 프레임 변환 중'));
  video.addEventListener('pause', stopFrames);
  video.addEventListener('error', () => {
    failed = true;
    stopFrames();
    if (started) {
      showMediaError('영상을 불러오지 못했습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요.', true);
      log('영상 로드 실패', true);
    }
  });
  retryVideo.addEventListener('click', () => {
    failed = false;
    mediaError.hidden = true;
    retryVideo.hidden = true;
    nextFrameAt = 0;
    lastMediaTime = -1;
    video.muted = false;
    video.volume = 1;
    video.loop = true;
    if (video.error) video.load();
    try { watchPlayback(video.play()); }
    catch (error) { playbackFailed(error); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopFrames();
    else if (!video.paused && !failed) { nextFrameAt = 0; lastMediaTime = -1; scheduleFrame(); }
  });

  function highlightLine(line) {
    const fragment = document.createDocumentFragment();
    const tokens = /(\/\/.*|\/\*.*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|if|else|for|while|try|catch|finally|new|true|false|null|async|await|throw|this|typeof|class|of|in)\b|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_$][\w$]*(?=\s*\())/g;
    let cursor = 0;
    for (const match of line.matchAll(tokens)) {
      fragment.append(document.createTextNode(line.slice(cursor, match.index)));
      const token = document.createElement('span');
      const value = match[0];
      if (value.startsWith('//') || value.startsWith('/*')) token.className = 'token-comment';
      else if (/^["'`]/.test(value)) token.className = 'token-string';
      else if (/^\d/.test(value)) token.className = 'token-number';
      else if (/^(const|let|var|function|return|if|else|for|while|try|catch|finally|new|true|false|null|async|await|throw|this|typeof|class|of|in)$/.test(value)) token.className = 'token-keyword';
      else token.className = 'token-function';
      token.textContent = value;
      fragment.append(token);
      cursor = match.index + value.length;
    }
    fragment.append(document.createTextNode(line.slice(cursor)));
    return fragment;
  }

  function startCodeScroll() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let previous = null;
    let position = codeViewport.scrollTop;
    let interacting = false;
    codeViewport.addEventListener('pointerenter', () => { interacting = true; });
    codeViewport.addEventListener('pointerleave', () => { interacting = false; position = codeViewport.scrollTop; });
    codeViewport.addEventListener('focusin', () => { interacting = true; });
    codeViewport.addEventListener('focusout', () => { interacting = false; position = codeViewport.scrollTop; });
    function scrollCode(timestamp) {
      if (previous !== null && !interacting && !document.hidden) {
        const max = codeViewport.scrollHeight - codeViewport.clientHeight;
        if (max > 0) {
          position += Math.min(timestamp - previous, 100) * 0.018;
          if (position >= max) position = 0;
          codeViewport.scrollTop = position;
        }
      }
      previous = timestamp;
      requestAnimationFrame(scrollCode);
    }
    requestAnimationFrame(scrollCode);
  }

  async function loadSource() {
    try {
      const response = await fetch(sourceUrl, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const lines = (await response.text()).replace(/\r\n/g, '\n').split('\n');
      const fragment = document.createDocumentFragment();
      lines.forEach((line, index) => {
        const row = document.createElement('div');
        row.className = 'code-line';
        const number = document.createElement('span');
        number.className = 'line-number';
        number.setAttribute('aria-hidden', 'true');
        number.textContent = String(index + 1);
        const content = document.createElement('span');
        content.className = 'line-content';
        content.append(highlightLine(line));
        row.append(number, content);
        fragment.append(row);
      });
      sourceCode.replaceChildren(fragment);
      log('변환 소스코드 로드 완료');
      startCodeScroll();
    } catch (error) {
      sourceCode.classList.add('source-error');
      sourceCode.textContent = '소스코드를 읽을 수 없습니다. 로컬 서버에서 페이지를 실행해 주세요.';
      log('변환 소스코드 로드 실패', true);
      console.error(error);
    }
  }

  if (video.readyState >= HTMLMediaElement.HAVE_METADATA) sizeGrid();
})();
