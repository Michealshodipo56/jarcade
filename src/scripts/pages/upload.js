/**
 * JARCADE — Upload Game page logic
 */
(function () {
  'use strict';

  const MAX_JAR_BYTES = 15 * 1024 * 1024;   // 15 MB enforced limit
  const MAX_THUMB_BYTES = 4 * 1024 * 1024;  // 4 MB before downscale

  let selectedFile = null;
  let thumbnailDataUrl = '';
  let coverBusy = false;
  let metadata = null;
  let scan = { state: 'idle' };
  let scanController = null;
  let previewId = '';
  let previewVersion = 0;
  const written = new Set();
  const autoValues = new Map();

  function $(id) { return document.getElementById(id); }

  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  function humanSize(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function notify(message, type) {
    if (typeof window.showNotification === 'function') window.showNotification(message, type);
  }

  function feedback(id, message, state = '') {
    const target = $(id);
    target.textContent = message;
    target.dataset.state = state;
  }

  /* ── Populate category dropdown ───────────────────────────── */
  function populateCategories() {
    const select = $('gameCategory');
    if (!select || !window.JarcadeUploads) return;
    window.JarcadeUploads.CATEGORIES.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat.key;
      opt.textContent = cat.label;
      select.appendChild(opt);
    });
  }

  /* ── .jar file selection ──────────────────────────────────── */
  const draftFields = ['gameName', 'gameDescription', 'gameCategory'];
  const suggestions = { gameName: 'name', gameDescription: 'description', gameCategory: 'category' };
  function inferPlatform() {
    return window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 820 ? 'mobile' : 'desktop';
  }

  function applySuggestions(result, file) {
    const data = window.JarcadeUploadIntake.suggest(result.manifest, file.name,
      window.JarcadePublished);
    data.canvasSize = result.sizeKey ? 'size-' + result.sizeKey : '';
    data.sizeSource = result.sizeSource;
    data.estimatedSize = result.estimated;
    data.fingerprint = result.fingerprint;
    data.orientation = result.orientation;
    data.touch = result.touch;
    data.rotation = result.rotation;
    data.playable = !!result.midlet;
    for (const id of draftFields) {
      const field = $(id);
      if (written.has(id) || (field.value && field.value !== autoValues.get(id))) continue;
      field.value = data[suggestions[id]];
      autoValues.set(id, field.value);
    }
    $('descCount').textContent = String($('gameDescription').value.length);
    return data;
  }

  function renderInspection() {
    const box = $('uploadInspection');
    box.hidden = !selectedFile || !metadata;
    if (box.hidden) return;
    $('uploadScreenChoice').hidden = !!metadata.canvasSize && !metadata.estimatedSize;
    const override = $('uploadScreenOverride').value;
    const chosenSize = override || metadata.canvasSize;
    $('detectedSize').textContent = chosenSize ? chosenSize.slice(5).replace('x', ' × ') : 'Not detected';
    $('detectedSource').textContent = override ? 'Selected for this upload' : metadata.sizeSource;
    $('detectedInput').textContent = metadata.touch === true ? 'Touch' : metadata.touch === false ? 'Keypad' : 'Automatic · verify in preview';
    $('uploadPreviewPlay').disabled = scan.state !== 'clean' || !metadata.playable;
    $('uploadRescan').hidden = scan.state !== 'offline';
    $('uploadScanStatus').textContent = scan.state === 'scanning' ? 'Checking with the server…'
      : scan.state === 'clean' ? 'Scan passed. No known malware detected.'
      : scan.state === 'rejected' ? scan.message
      : scan.message || 'Server scan isn’t available yet. Play preview is off until the file can be scanned.';
    $('uploadScanStatus').dataset.state = scan.state === 'clean' ? 'success' : scan.state === 'rejected' ? 'error' : '';
    if (!metadata.playable) $('uploadPreviewNote').textContent = 'This file does not identify a playable Java ME entry point.';
    else $('uploadPreviewNote').textContent = 'Play the game and check the controls and fit before submitting. Unknown builds may need manual review.';
  }

  async function scanSelected(file) {
    scanController?.abort();
    const controller = new AbortController();
    scanController = controller;
    const timer = setTimeout(() => controller.abort(), 45000);
    scan = { state: 'scanning' };
    renderInspection();
    try {
      const result = await window.JarcadeUploads.scanUpload(file, controller.signal);
      if (selectedFile !== file || scanController !== controller) return;
      scan = result;
    } catch {
      if (selectedFile !== file || scanController !== controller) return;
      scan = { state: 'offline', message: 'Could not reach the scanner. Try the scan again.' };
    } finally {
      clearTimeout(timer);
      if (selectedFile === file && scanController === controller) {
        scanController = null;
        renderInspection();
      }
    }
  }

  function closePreview() {
    previewVersion++;
    const frameSlot = $('uploadPreviewStage');
    const frame = frameSlot.querySelector('iframe');
    if (frame) frame.remove();
    frameSlot.hidden = true;
    if (previewId) void window.JarcadeUploads.removeInstalledJar(previewId);
    previewId = '';
  }

  async function previewSelected() {
    if (!selectedFile || !metadata?.playable || scan.state !== 'clean') return;
    closePreview();
    const version = previewVersion;
    const file = selectedFile;
    const temp = 'upload-preview-' + (crypto.randomUUID?.() || Math.random().toString(36).slice(2)) + '.jar';
    const button = $('uploadPreviewPlay');
    button.disabled = true;
    feedback('uploadPreviewStatus', 'Preparing preview…');
    try {
      await window.JarcadeUploads.installJarBuffer(temp, await file.arrayBuffer());
      if (file !== selectedFile || version !== previewVersion || scan.state !== 'clean') {
        await window.JarcadeUploads.removeInstalledJar(temp);
        return;
      }
      previewId = temp;
      const platform = $('uploadPreviewDevice').value;
      const target = window.JarcadeLauncher.playerUrl({
        platform, localJar: temp, sourceJar: file.name, canvasSize: $('uploadScreenOverride').value || metadata.canvasSize || (metadata.orientation === 'landscape' ? 'size-320x240' : ''),
        touch: metadata.touch, archiveProfile: true, archiveRotation: metadata.rotation, archiveFingerprint: metadata.fingerprint, storageProfile: 'upload-preview',
      });
      target.searchParams.delete('fit');
      target.searchParams.set('uploadPreview', '1');
      const frame = document.createElement('iframe');
      frame.title = 'Playable preview of ' + ($('gameName').value || 'your game');
      frame.allow = 'fullscreen';
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      frame.src = target.href;
      const stage = $('uploadPreviewStage');
      stage.dataset.device = platform;
      stage.append(frame);
      stage.hidden = false;
      feedback('uploadPreviewStatus', '');
      stage.scrollIntoView({ block: 'nearest' });
    } catch (error) {
      await window.JarcadeUploads.removeInstalledJar(temp);
      if (file === selectedFile && version === previewVersion) {
        closePreview();
        feedback('uploadPreviewStatus', error?.message || 'Could not open the preview.', 'error');
      }
    } finally {
      renderInspection();
    }
  }

  async function setFile(file) {
    if (!file || $('dropZone').hasAttribute('aria-busy')) return;
    clearFile();
    $('dropZone').setAttribute('aria-busy', 'true');
    feedback('uploadFileStatus', 'Checking the file format…');
    try {
      if (!window.JarcadeJarValidator?.validateJar) throw new Error('The file checker did not load. Refresh and try again.');
      const result = await window.JarcadeJarValidator.validateJar(file);
      if (!result.valid) throw new Error(result.error || 'This is not a valid JAR.');
      const playback = await window.JarcadeUploads.inspectPlayback(file);
      selectedFile = file;
      metadata = applySuggestions(playback, file);
      $('fileName').textContent = file.name;
      $('fileSize').textContent = humanSize(file.size);
      $('dropDefault').classList.add('hidden');
      $('dropFile').classList.remove('hidden');
      $('dropZone').classList.add('has-file');
      feedback('uploadFileStatus', 'JAR format checked.');
      if (document.activeElement === $('importBtn')) $('fileRemove').focus({ preventScroll: true });
      void scanSelected(file);
    } catch (error) {
      feedback('uploadFileStatus', error?.message || 'Could not read that file.', 'error');
      $('gameFile').value = '';
    } finally {
      $('dropZone').removeAttribute('aria-busy');
    }
  }

  function clearFile() {
    scanController?.abort();
    scanController = null;
    selectedFile = null;
    metadata = null;
    $('uploadScreenOverride').value = '';
    scan = { state: 'idle' };
    closePreview();
    $('gameFile').value = '';
    $('dropDefault').classList.remove('hidden');
    $('dropFile').classList.add('hidden');
    $('dropZone').classList.remove('has-file');
    feedback('uploadFileStatus', '');
    feedback('uploadPreviewStatus', '');
    renderInspection();
  }

  function wireDropzone() {
    const dropZone = $('dropZone');
    const input = $('gameFile');
    const importBtn = $('importBtn');
    if (!dropZone || !input) return;

    importBtn.addEventListener('click', () => input.click());
    input.addEventListener('change', () => setFile(input.files[0]));

    ['dragenter', 'dragover'].forEach((evt) =>
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropZone.classList.add('dragging');
      })
    );
    ['dragleave', 'dragend'].forEach((evt) =>
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        if (evt === 'dragleave' && dropZone.contains(e.relatedTarget)) return;
        dropZone.classList.remove('dragging');
      })
    );
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragging');
      const file = e.dataTransfer?.files?.[0];
      if (file) setFile(file);
    });

    $('fileRemove')?.addEventListener('click', () => { clearFile(); importBtn.focus(); });
  }

  /* ── Thumbnail (downscaled to a data URL) ─────────────────── */
  function downscaleImage(file, maxDim) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read error'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('image error'));
        img.onload = () => {
          let { width, height } = img;
          if (width > height && width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d').drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function setThumb(file) {
    if (!file || coverBusy) return;
    if (!file.type.startsWith('image/')) {
      notify('Please choose an image file.', 'error');
      return;
    }
    if (file.size > MAX_THUMB_BYTES) {
      notify('Thumbnail is too large (max 4 MB).', 'error');
      return;
    }
    coverBusy = true;
    $('thumbZone').disabled = true;
    try {
      thumbnailDataUrl = await downscaleImage(file, 480);
      const preview = $('thumbPreview');
      preview.src = thumbnailDataUrl;
      preview.classList.remove('hidden');
      $('thumbPlaceholder').classList.add('hidden');
      $('thumbRemove').classList.remove('hidden');
      $('thumbZone').textContent = 'Replace';
    } catch {
      notify('Could not process that image.', 'error');
    } finally {
      coverBusy = false;
      $('thumbZone').disabled = false;
      $('thumbFile').value = '';
    }
  }

  function clearThumb() {
    thumbnailDataUrl = '';
    $('thumbFile').value = '';
    $('thumbPreview').classList.add('hidden');
    $('thumbPreview').removeAttribute('src');
    $('thumbPlaceholder').classList.remove('hidden');
    $('thumbRemove').classList.add('hidden');
    $('thumbZone').textContent = 'Add cover';
  }

  function wireThumb() {
    const zone = $('thumbZone');
    const input = $('thumbFile');
    if (!zone || !input) return;
    zone.addEventListener('click', () => input.click());
    input.addEventListener('change', () => setThumb(input.files[0]));
    $('thumbRemove')?.addEventListener('click', () => { clearThumb(); zone.focus(); });
  }

  /* ── Description counter ──────────────────────────────────── */
  function wireDescCount() {
    const ta = $('gameDescription');
    const count = $('descCount');
    if (!ta || !count) return;
    const update = () => { count.textContent = String(ta.value.length); };
    ta.addEventListener('input', update);
    update();
  }

  /* ── My uploaded games list ───────────────────────────────── */
  function renderMyUploads() {
    const grid = $('myUploadsGrid');
    const empty = $('myUploadsEmpty');
    const countEl = $('myUploadsCount');
    if (!grid || !window.JarcadeUploads) return;

    const games = window.JarcadeUploads.getMine();
    grid.innerHTML = '';

    if (countEl) countEl.textContent = `${games.length} game${games.length === 1 ? '' : 's'}`;
    if (empty) empty.hidden = games.length > 0;

    const esc = window.JarcadeUploads.escapeHtml;
    games.forEach((g) => {
      const card = document.createElement('article');
      card.className = 'intake-entry';
      card.dataset.uploadId = g.id;
      const status = g.status || 'Pending';
      const theme = status === 'Approved' ? 'approved' : status === 'Rejected' ? 'rejected' : 'pending';
      const thumbSrc = window.JarcadeStorage?.resolveUrl?.(g.thumbnail) || g.thumbnail;
      const thumb = g.thumbnail
        ? `<img loading="lazy" src="${esc(thumbSrc)}" alt="">`
        : '<i class="fa-solid fa-gamepad" aria-hidden="true"></i>';
      card.innerHTML = `
        <div class="intake-entry-thumb">${thumb}</div>
        <div>
          <div class="intake-entry-head">
            <h3>${esc(g.name)}</h3><span class="intake-badge" data-status="${theme}">${esc(status === 'Pending' ? 'In review' : status)}</span>
          </div>
          <p class="intake-entry-meta">${esc(window.JarcadeUploads.categoryLabel(g.category))} · ${esc(window.JarcadeUploads.formatDate(g.createdAt))}</p>
          ${g.description ? `<p class="intake-entry-description">${esc(g.description)}</p>` : ''}
          ${status === 'Rejected' && g.rejectionReason ? `<p class="intake-rejection"><strong>Review feedback:</strong> ${esc(g.rejectionReason)}</p>` : ''}
          <div class="intake-entry-actions">
            ${!['Rejected', 'Awaiting safety scan'].includes(status) ? `<button type="button" class="intake-primary my-upload-play" data-id="${esc(g.id)}">Play</button>` : ''}
            <button type="button" class="intake-secondary my-upload-delete" data-id="${esc(g.id)}">Remove</button>
          </div>
        </div>`;
      card.querySelector('.intake-entry-thumb img')?.addEventListener('error', (event) => {
        window.JarcadeStorage?.onThumbError(event.currentTarget, g.name);
      });
      grid.appendChild(card);
    });

    grid.querySelectorAll('.my-upload-play').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.JarcadeUploads.play(btn.dataset.id);
      });
    });

    grid.querySelectorAll('.my-upload-delete').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const confirmed = window.JarcadeUI?.showConfirm
          ? await window.JarcadeUI.showConfirm({
              title: 'Remove this game?',
              message: 'This removes your submission and its public listing if it was published.',
              confirmText: 'Remove',
              cancelText: 'Keep',
              danger: true,
            })
          : window.confirm('Remove this game?');
        if (!confirmed) return;
        btn.disabled = true;
        try {
          await window.JarcadeUploads.removeUpload(id);
          renderMyUploads();
          notify('Game removed.', 'success');
        } catch (error) {
          notify(error.message || 'Could not remove the game. Try again.', 'error');
          btn.disabled = false;
        }
      });
    });

    if (window.JarcadeAnimations) window.JarcadeAnimations.refresh(grid);
  }

  /* ── Submit ───────────────────────────────────────────────── */
  function wireForm() {
    const form = $('uploadForm');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!window.JarcadeAuth.isLoggedIn()) {
        $('uploadSignIn').hidden = false;
        $('uploadSignIn').querySelector('a').focus();
        return;
      }
      if ($('dropZone').hasAttribute('aria-busy') || $('uploadSubmit').disabled) return;
      feedback('uploadFormStatus', '');
      if (coverBusy) { feedback('uploadFormStatus', 'Wait for the cover image to finish processing.', 'error'); return; }
      const name = $('gameName').value.trim();
      const category = $('gameCategory').value;
      const description = $('gameDescription').value.trim();

      if (!selectedFile) { feedback('uploadFileStatus', 'Choose a .jar game file first.', 'error'); $('importBtn').focus(); return; }
      if (scan.state !== 'clean' && scan.state !== 'pending' && !scan.legacy) {
        feedback('uploadFormStatus', scan.state === 'scanning' ? 'Wait for the server scan to finish.' : 'The file must pass the server scan before submission.', 'error');
        return;
      }
      if (!name) { feedback('uploadFormStatus', 'Enter a game name.', 'error'); $('gameName').focus(); return; }
      if (!category) { feedback('uploadFormStatus', 'Choose a category.', 'error'); $('gameCategory').focus(); return; }
      if (description.length > $('gameDescription').maxLength) {
        feedback('uploadFormStatus', 'Keep the description to 160 characters or fewer.', 'error');
        $('gameDescription').focus();
        return;
      }

      const btn = $('uploadSubmit');
      btn.disabled = true;
      const submitText = $('uploadSubmitText');
      submitText.textContent = 'Submitting…';
      form.setAttribute('aria-busy', 'true');

      try {
        const uploaded = await window.JarcadeUploads.addUpload({
          name,
          category,
          description,
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          canvasSize: $('uploadScreenOverride').value || metadata?.canvasSize,
          touch: metadata?.touch ?? null,
          thumbnail: thumbnailDataUrl,
        }, selectedFile);

        form.reset();
        written.clear();
        autoValues.clear();
        clearFile();
        clearThumb();
        $('descCount').textContent = '0';
        renderMyUploads();
        feedback('uploadFormStatus', uploaded.status === 'Awaiting safety scan' ? 'Game received and securely stored. Safety scan pending.' : 'Game submitted. You can track the review in Your uploads.', 'success');
      } catch (err) {
        feedback('uploadFormStatus', err?.message || 'Could not submit the game. Please try again.', 'error');
      } finally {
        form.removeAttribute('aria-busy');
        submitText.textContent = 'Submit for review';
        btn.disabled = false;
      }
    });
  }

  ready(() => {
    populateCategories();
    for (const id of draftFields) {
      $(id).addEventListener('input', () => written.add(id));
      $(id).addEventListener('change', () => written.add(id));
    }
    $('uploadPreviewDevice').value = inferPlatform();
    $('uploadScreenOverride').addEventListener('change', () => { closePreview(); renderInspection(); });
    $('uploadPreviewPlay').addEventListener('click', previewSelected);
    $('uploadPreviewClose').addEventListener('click', () => {
      closePreview();
      $('uploadPreviewPlay').focus();
    });
    $('uploadPreviewDevice').addEventListener('change', closePreview);
    $('uploadRescan').addEventListener('click', () => { if (selectedFile) void scanSelected(selectedFile); });
    window.addEventListener('message', event => {
      const frame = $('uploadPreviewStage').querySelector('iframe');
      if (frame && event.source === frame.contentWindow && event.origin === window.location.origin
        && event.data?.type === 'jarcade:upload-preview-close') {
        closePreview();
        $('uploadPreviewPlay').focus();
      }
    });
    window.addEventListener('pagehide', () => { scanController?.abort(); closePreview(); });
    const showLimit = () => {
      const max = window.JarcadeStorage?.maxUploadBytes?.() || MAX_JAR_BYTES;
      $('uploadSizeLimit').textContent = `${Math.round(max / (1024 * 1024))} MB`;
    };
    showLimit();
    window.addEventListener('jarcade:storage-config', showLimit);
    wireDropzone();
    wireThumb();
    wireDescCount();
    wireForm();
    renderMyUploads();

    const checkAuth = () => {
      const loggedIn = window.JarcadeAuth?.isLoggedIn?.() || false;
      const form = $('uploadForm');
      if (!form) return;

      form.inert = !loggedIn;
      form.hidden = !loggedIn;
      $('uploadSignIn').hidden = loggedIn;
      $('uploadWorkspace').hidden = !loggedIn;
      $('myUploadsSection').hidden = !loggedIn;
    };

    checkAuth();
    document.addEventListener('jarcade:auth-changed', checkAuth);
    window.JarcadeAuth.whenReady().then(checkAuth).catch(checkAuth);

    window.addEventListener('jarcade:uploads-changed', renderMyUploads);
    document.body.classList.add('is-ready');
  });
})();
