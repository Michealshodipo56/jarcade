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
  async function setFile(file) {
    if (!file || $('dropZone').hasAttribute('aria-busy')) return;

    // Show scanning state
    const dropZone = $('dropZone');
    dropZone?.classList.add('is-scanning');
    feedback('uploadFileStatus', 'Checking the game file…');
    dropZone.setAttribute('aria-busy', 'true');

    const done = (message = '', state = '') => {
      dropZone?.classList.remove('is-scanning');
      feedback('uploadFileStatus', message, state);
      dropZone.removeAttribute('aria-busy');
    };

    try {
      if (window.JarcadeJarValidator?.validateJar) {
        const result = await window.JarcadeJarValidator.validateJar(file);
        if (!result.valid) {
          done(result.error, 'error');
          $('gameFile').value = '';
          return;
        }
        if (result.warnings?.length) {
          result.warnings.forEach(w => console.warn('[JarcadeUpload]', w));
        }
      } else {
        // Basic fallback if validator not loaded
        const isJar = /\.jar$/i.test(file.name);
        if (!isJar) { done('Only .jar files are accepted.', 'error'); return; }
        const limit = window.JarcadeStorage?.maxUploadBytes?.() || MAX_JAR_BYTES;
        if (file.size > limit) {
          done(`File too large (max ${Math.round(limit/(1024*1024))} MB).`, 'error');
          return;
        }
        const buf = await file.slice(0, 4).arrayBuffer();
        const b = new Uint8Array(buf);
        if (b[0] !== 0x50 || b[1] !== 0x4B || b[2] !== 0x03 || b[3] !== 0x04) {
          done('That file is not a valid .jar.', 'error'); return;
        }
      }

      done('Game file ready.', 'success');
      selectedFile = file;
      $('fileName').textContent = file.name;
      $('fileSize').textContent = humanSize(file.size);
      $('dropDefault').classList.add('hidden');
      $('dropFile').classList.remove('hidden');
      dropZone?.classList.add('has-file');
      if (document.activeElement === $('importBtn')) $('fileRemove').focus({ preventScroll: true });
    } catch (err) {
      done(err?.message || 'Could not read that file.', 'error');
      $('gameFile').value = '';
    }
  }

  function clearFile() {
    selectedFile = null;
    $('gameFile').value = '';
    $('dropDefault').classList.remove('hidden');
    $('dropFile').classList.add('hidden');
    $('dropZone').classList.remove('has-file');
    feedback('uploadFileStatus', '');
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
            ${status !== 'Rejected' ? `<button type="button" class="intake-primary my-upload-play" data-id="${esc(g.id)}">Play</button>` : ''}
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
        await window.JarcadeUploads.addUpload({
          name,
          category,
          description,
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          thumbnail: thumbnailDataUrl,
        }, selectedFile);

        form.reset();
        clearFile();
        clearThumb();
        $('descCount').textContent = '0';
        renderMyUploads();
        feedback('uploadFormStatus', 'Game submitted. You can track the review in Your uploads.', 'success');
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
