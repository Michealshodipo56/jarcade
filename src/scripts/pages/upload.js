/**
 * JARCADE — Upload Game page logic
 */
(function () {
  'use strict';

  const MAX_JAR_BYTES = 15 * 1024 * 1024;   // 15 MB enforced limit
  const MAX_THUMB_BYTES = 4 * 1024 * 1024;  // 4 MB before downscale

  let selectedFile = null;
  let thumbnailDataUrl = '';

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

  /* ── Sidebar mobile toggle (self-contained) ───────────────── */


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
    const status = $('uploadFileStatus');
    status.textContent = 'Scanning file…';
    dropZone.setAttribute('aria-busy', 'true');

    const done = () => {
      dropZone?.classList.remove('is-scanning');
      status.textContent = '';
      dropZone.removeAttribute('aria-busy');
    };

    try {
      if (window.JarcadeJarValidator?.validateJar) {
        const result = await window.JarcadeJarValidator.validateJar(file);
        if (!result.valid) {
          done();
          notify(result.error, 'error');
          $('gameFile').value = '';
          return;
        }
        if (result.warnings?.length) {
          result.warnings.forEach(w => console.warn('[JarcadeUpload]', w));
        }
      } else {
        // Basic fallback if validator not loaded
        const isJar = /\.jar$/i.test(file.name);
        if (!isJar) { done(); notify('Only .jar files are accepted.', 'error'); return; }
        const limit = window.JarcadeStorage?.maxUploadBytes?.() || MAX_JAR_BYTES;
        if (file.size > limit) {
          done();
          notify(`File too large (max ${Math.round(limit/(1024*1024))} MB).`, 'error');
          return;
        }
        const buf = await file.slice(0, 4).arrayBuffer();
        const b = new Uint8Array(buf);
        if (b[0] !== 0x50 || b[1] !== 0x4B || b[2] !== 0x03 || b[3] !== 0x04) {
          done(); notify('That file is not a valid .jar.', 'error'); return;
        }
      }

      done();
      selectedFile = file;
      $('fileName').textContent = file.name;
      $('fileSize').textContent = humanSize(file.size);
      $('dropDefault').classList.add('hidden');
      $('dropFile').classList.remove('hidden');
      dropZone?.classList.add('has-file');
      notify('File validated ✓ — looks good!', 'success');
    } catch (err) {
      done();
      notify(err?.message || 'Could not read that file.', 'error');
      $('gameFile').value = '';
    }
  }

  function clearFile() {
    selectedFile = null;
    $('gameFile').value = '';
    $('dropDefault').classList.remove('hidden');
    $('dropFile').classList.add('hidden');
    $('dropZone').classList.remove('has-file');
  }

  function wireDropzone() {
    const dropZone = $('dropZone');
    const input = $('gameFile');
    const importBtn = $('importBtn');
    if (!dropZone || !input) return;

    const browse = (e) => { e?.stopPropagation(); input.click(); };
    importBtn?.addEventListener('click', browse);
    dropZone.addEventListener('click', (e) => {
      if (e.target === input || e.target.closest('.file-remove') || e.target.closest('#dropFile')) return;
      input.click();
    });
    dropZone.addEventListener('keydown', (e) => {
      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); input.click(); }
    });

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

    $('fileRemove')?.addEventListener('click', (e) => { e.stopPropagation(); clearFile(); });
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
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Please choose an image file.', 'error');
      return;
    }
    if (file.size > MAX_THUMB_BYTES) {
      notify('Thumbnail is too large (max 4 MB).', 'error');
      return;
    }
    try {
      thumbnailDataUrl = await downscaleImage(file, 480);
      const preview = $('thumbPreview');
      preview.src = thumbnailDataUrl;
      preview.classList.remove('hidden');
      $('thumbPlaceholder').classList.add('hidden');
      $('thumbRemove').classList.remove('hidden');
    } catch {
      notify('Could not process that image.', 'error');
    }
  }

  function clearThumb() {
    thumbnailDataUrl = '';
    $('thumbFile').value = '';
    $('thumbPreview').classList.add('hidden');
    $('thumbPreview').removeAttribute('src');
    $('thumbPlaceholder').classList.remove('hidden');
    $('thumbRemove').classList.add('hidden');
  }

  function wireThumb() {
    const zone = $('thumbZone');
    const input = $('thumbFile');
    if (!zone || !input) return;
    zone.addEventListener('click', (e) => {
      if (e.target === input || e.target.closest('.thumb-remove')) return;
      input.click();
    });
    zone.addEventListener('keydown', (e) => {
      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); input.click(); }
    });
    input.addEventListener('change', () => setThumb(input.files[0]));
    $('thumbRemove')?.addEventListener('click', (e) => { e.stopPropagation(); clearThumb(); });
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
    if (empty) empty.style.display = games.length ? 'none' : '';

    const esc = window.JarcadeUploads.escapeHtml;
    games.forEach((g) => {
      const card = document.createElement('article');
      card.className = 'my-upload-card reveal-up';
      card.dataset.uploadId = g.id;
      const status = g.status || 'Pending';
      const statusBadge = status === 'Approved' 
        ? `<span class="my-upload-status badge-approved" style="background: rgba(34,197,94,0.2); color:#22c55e; padding:2px 8px; border-radius:4px; font-size:0.75rem; font-weight:700;"><i class="fa-solid fa-check"></i> Approved</span>`
        : status === 'Rejected'
        ? `<span class="my-upload-status badge-rejected" style="background: rgba(239,68,68,0.2); color:#ef4444; padding:2px 8px; border-radius:4px; font-size:0.75rem; font-weight:700;"><i class="fa-solid fa-xmark"></i> Rejected</span>`
        : `<span class="my-upload-status badge-pending" style="background: rgba(249,115,22,0.2); color:#f97316; padding:2px 8px; border-radius:4px; font-size:0.75rem; font-weight:700;"><i class="fa-solid fa-clock"></i> ${esc(status)}</span>`;

      const thumbSrc = window.JarcadeStorage?.resolveUrl?.(g.thumbnail) || g.thumbnail;
      const thumb = g.thumbnail
        ? `<img loading="lazy" src="${esc(thumbSrc)}" alt="${esc(g.name)}">`
        : `<div class="my-upload-thumb-fallback"><i class="fa-solid fa-gamepad"></i></div>`;
      card.innerHTML = `
        <div class="my-upload-thumb">
          ${thumb}
          <span class="my-upload-cat">${esc(window.JarcadeUploads.categoryLabel(g.category))}</span>
        </div>
        <div class="my-upload-body">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <h3 class="my-upload-name">${esc(g.name)}</h3>
            ${statusBadge}
          </div>
          <p class="my-upload-date"><i class="fa-regular fa-calendar"></i> ${esc(window.JarcadeUploads.formatDate(g.createdAt))}</p>
          ${g.description ? `<p class="my-upload-desc">${esc(g.description)}</p>` : ''}
          ${status === 'Rejected' && g.rejectionReason ? `<p style="color:#ef4444; font-size:0.8rem; margin-top:4px;"><strong>Rejection reason:</strong> ${esc(g.rejectionReason)}</p>` : ''}
          <div class="my-upload-actions" style="margin-top:10px;">
            ${status !== 'Rejected' ? `<button type="button" class="my-upload-play" data-id="${esc(g.id)}">
              <i class="fa-solid fa-play"></i> Play
            </button>` : ''}
            <button type="button" class="my-upload-delete" data-id="${esc(g.id)}">
              <i class="fa-solid fa-trash"></i> Remove
            </button>
          </div>
        </div>`;
      card.querySelector('.my-upload-thumb img')?.addEventListener('error', (event) => {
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
      const name = $('gameName').value.trim();
      const category = $('gameCategory').value;
      const description = $('gameDescription').value.trim();

      if (!name) { notify('Give your game a name.', 'error'); $('gameName').focus(); return; }
      if (!category) { notify('Pick a category.', 'error'); $('gameCategory').focus(); return; }
      if (!selectedFile) { notify('Add your .jar game file.', 'error'); return; }

      const btn = $('uploadSubmit');
      btn.classList.add('is-loading');
      btn.disabled = true;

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
        notify(`Submitted for approval — our team will review your game shortly`, 'success');
        document.getElementById('myUploadsGrid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        notify(err?.message || 'Could not publish that game. Please try again.', 'error');
      } finally {
        btn.classList.remove('is-loading');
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
