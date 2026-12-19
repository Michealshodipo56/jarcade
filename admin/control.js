/* Jarcade operations. All changes are sent to the Go API; no sample data. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const escape = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = (n) => Number(n || 0).toLocaleString();
  const size = (n) => n ? (n / 1048576).toFixed(1) + ' MB' : '—';
  const date = (s) => s ? new Date(s).toLocaleDateString() : '—';
  const base = () => String(window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || '').replace(/\/$/, '');
  const state = { role:'', view:'overview', uploads:[], catalog:[], users:[], activity:[], policies:{}, storage:null, reports:[], settings:{}, bundledDeleteConfigured:false };
  const reportReasons = {
    wrong_orientation: 'Sideways or upside down',
    not_showing: 'Blank screen or won’t load',
    not_touching: 'Touch controls don’t work',
    crashes: 'Crash or freeze',
    other: 'Other issue',
  };
  const reportStatuses = { open: 'New', 'under review': 'In review', testing: 'In Test Lab', dismissed: 'Working as expected', resolved: 'Fixed and published', withdrawn: 'Withdrawn by player' };
  const reportGroups = { active: ['open', 'under review'], testing: ['testing'], closed: ['dismissed', 'resolved', 'withdrawn'] };
  let reportGroup = 'active';
  let reportQuery = '';
  let publishing = false;
  let testUploadBusy = false;
  let testZipResult = null;
  let repoTests = [];
  let repoTestsUnavailable = false;
  let repoTestsRequest;
  let reportTargets = new Map();
  let reportTargetsByName = new Map();
  const categories=['racing','sports','action','adventure','puzzle','shooting','arcade','rpg','strategy','horror','simulation','casual','general'];
  const listingId=(category,name)=>'catalog-'+String(category).toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+String(name).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const token = () => localStorage.getItem('jarcadeAuthToken') || window.JarcadeAuth?.getToken?.() || '';
  async function api(path, opts={}) {
    const response = await fetch(base()+path, { ...opts, headers:{Accept:'application/json', Authorization:'Bearer '+token(), ...(opts.body instanceof FormData ? {} : {'Content-Type':'application/json'}), ...opts.headers}});
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'Request failed ('+response.status+').');
    return body;
  }
  function message(text, error=false) { const n=$('notice'); n.textContent=text; n.hidden=false; n.style.borderColor=error?'#d67d6d':'#89ad75'; }
  function clear() { $('notice').hidden=true; }
  const pill = s => `<span class="pill ${escape(String(s||'').toLowerCase())}">${escape(s||'pending')}</span>`;
  function table(headers, rows) { return rows.length ? `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<div class="empty">Nothing here yet.</div>'; }
  function metric(label,value,detail='') { return `<div class="metric"><span>${label}</span><strong>${escape(value)}</strong><span>${escape(detail)}</span></div>`; }
  async function refresh() {
    clear();
    const isSuperAdmin = state.role === 'super_admin';
    const tasks = [api('/uploads?status=all', { cache: 'no-store' }), api('/catalog-policy', { cache: 'no-store' }), fetch('../games/published.json').then(r=>r.ok?r.json():{games:[]})];
    if (isSuperAdmin) tasks.push(api('/admin/users'), api('/admin/activity'), api('/storage/stats'), api('/admin/reports'), api('/admin/settings', { cache: 'no-store' }));
    const configTask = isSuperAdmin ? fetch('/api/admin/delete-bundled').then(r=>r.ok?r.json():{}).catch(()=>({})) : {};
    const listingTasks = categories.map(async category => {
      try { const r=await fetch('../games/categories/'+category+'.json'); const games=await r.json(); return games.map(g=>({id:listingId(category,g.n),name:g.n,category,description:'Catalog listing',source:'Listing',fileName:g.u||''})); }
      catch { return []; }
    });
    const [results, config, listings] = await Promise.all([
      Promise.allSettled(tasks), configTask, Promise.all(listingTasks),
    ]);
    state.bundledDeleteConfigured = Boolean(config.configured);
    state.uploads = results[0].status==='fulfilled' ? results[0].value.games||[] : [];
    state.policies = results[1].status==='fulfilled' ? results[1].value.policies||{} : {};
    const published = results[2].status==='fulfilled' ? results[2].value.games||[] : [];
    const quarantined = new Set(results[2].value?.quarantinedJars || []);
    state.catalog = [...published.map(g=>({...g,description:g.description||g.desc,thumbnail:g.thumbnail||g.thumb,source:'Registry',quarantined:quarantined.has(g.jar)})),...listings.flat()];
    if (isSuperAdmin) {
      indexReportGames();
      state.users=results[3].status==='fulfilled' ? results[3].value.users||[] : [];
      state.activity=results[4].status==='fulfilled' ? results[4].value.activity||[] : [];
      state.storage=results[5].status==='fulfilled' ? results[5].value : null;
      setReports(results[6].status==='fulfilled' ? results[6].value : null);
      state.settings=results[7].status==='fulfilled' ? results[7].value.settings||{} : {};
    }
    if (results.some(r => r.status === 'rejected')) message('Some live data could not load. Refresh to retry; unavailable figures are not estimates.',true);
    $('pendingBadge').textContent=state.uploads.filter(g=>g.status==='pending').length || '';
    render();
  }
  function navigate(view) {
    if (state.role!=='super_admin' && ['people','storage','activity','reports','settings'].includes(view)) return;
    const url = new URL(location.href);
    url.searchParams.set('view', view);
    if (view !== 'test') url.searchParams.delete('test');
    history.replaceState({}, '', url);
    state.view=view; document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
    $('breadcrumb').textContent=labels[view]; $('title').textContent=labels[view]; $('eyebrow').textContent=view==='overview'?'PLATFORM OPERATIONS':'CONTROL ROOM';
    $('subtitle').textContent=subtitles[view]; $('headingAction').innerHTML=''; $('detail').close?.(); render();
    if (view === 'test') void loadRepoTests();
    document.querySelector('.rail').classList.remove('open');
  }
  const labels={overview:'Overview',catalog:'Game catalog',inbox:'Upload inbox',test:'Test lab',issues:'Game issues',ready:'Ready to publish',people:'People & roles',storage:'Storage',activity:'Activity',reports:'Player reports',settings:'Platform settings'};
  const subtitles={overview:'A live view of games, uploads and the community.',catalog:'Manage published games and their visibility.',inbox:'Review new submissions before testing.',test:'Play, inspect and record a result for each JAR.',issues:'Games that need another pass.',ready:'Tested games awaiting your final approval.',people:'Manage access to the control room.',storage:'Storage usage and largest files.',activity:'Recent platform events.',reports:'Send reports straight to Test Lab, or play the game to review it here.',settings:'Current platform configuration.'};
  function render() { const view=state.view; $('content').innerHTML=({overview, catalog, inbox, test, issues, ready, people, storage, activity, reports, settings})[view](); bind(); }
  function overview() {
    const published=state.catalog.filter(g=>g.source==='Registry' && state.policies[g.id]?.status!=='paused' && state.policies[g.id]?.status!=='blocked').length+state.uploads.filter(g=>g.status==='approved' && !['paused','blocked'].includes(state.policies[g.id]?.status)).length;
    const recent=state.uploads.filter(g=>g.status==='pending').slice(0,5);
    return `<div class="metrics">${metric('Published games',fmt(published),'Manifest + approved uploads')}${metric('Awaiting review',fmt(state.uploads.filter(g=>g.status==='pending').length),'New submissions')}${metric('Ready to publish',fmt(state.uploads.filter(g=>g.status==='ready').length),'Passed testing')}${metric('Users',state.role==='super_admin'?fmt(state.users.length):'Restricted','Online presence is not tracked')}</div><div class="split"><div><h2 class="section-title">New submissions</h2>${gameTable(recent)}</div><div class="panel"><h3>Moderation queue</h3><p>Test each JAR before it can be published. An admin can record the result; only a super admin can publish it.</p><button class="btn primary" data-go="inbox">Open upload inbox</button><h3 class="section-title">Storage</h3><p>${state.storage?size(state.storage.totalBytes)+' used across '+fmt(state.storage.fileCount)+' objects':'Storage figures require super admin access.'}</p></div></div>`;
  }
  const gameTitle = game => window.JarcadeReadyPreview?.displayTitle?.(game) || game?.name || "Untitled game";
  function gameName(g) { const img=g.thumbnail||g.cover||g.thumb||''; return `<div class="item">${img?`<img class="cover" src="${escape(img)}" alt="">`:''}<div><b>${escape(gameTitle(g))}</b><small>${escape(g.description||g.fileName||g.jar||'No description')}</small></div></div>`; }
  function gameTable(games, mode='upload') { return table(['Game','Category','Size','Submitted','Status','Actions'],games.map(g=>`<tr><td>${gameName(g)}</td><td>${escape(g.category)}</td><td>${size(g.fileSize)}</td><td>${date(g.createdAt)}</td><td>${pill(g.status)}</td><td><div class="row-actions"><button data-detail="${escape(mode+':'+g.id)}">Details</button>${g.status !== 'rejected' ? `<button data-test="${escape(g.id)}">Test</button>` : ''}</div></td></tr>`)); }
  function catalog() {
    $('headingAction').innerHTML='<span class="muted">Static registry + community uploads</span>';
    const staticGames=state.catalog.map(g=>({...g, policy:state.policies[g.id]||{status:'active',ageRating:0}}));
    const community=state.uploads.filter(g=>g.status==='approved').map(g=>({...g, source:'Community', policy:state.policies[g.id]||{status:'active',ageRating:0}}));
    const all=[...staticGames,...community];
    return `<div class="toolbar"><input id="search" type="search" placeholder="Search title, category or uploader" aria-label="Search games"><select id="statusFilter" aria-label="Filter status"><option value="">All visibility</option><option>active</option><option>paused</option><option>blocked</option></select><span class="muted">${fmt(all.length)} games</span></div>${state.role==='super_admin'&&!state.bundledDeleteConfigured?'<p class="muted">Deleting bundled games requires the repository credential to be configured on Vercel. Community uploads can be deleted now.</p>':''}<div id="catalogTable">${catalogTable(all)}</div>`;
  }
  function catalogTable(all) { const q=($('search')?.value||'').toLowerCase(), filter=$('statusFilter')?.value||''; const matches=all.filter(g=>!catalogReview(g.id)&&(!filter||g.policy.status===filter)&&[g.name,g.category,g.userId].join(' ').toLowerCase().includes(q)); const rows=matches.slice(0,100).map(g=>`<tr><td>${gameName(g)}</td><td>${escape(g.source)}</td><td>${size(g.fileSizeBytes||g.fileSize)}</td><td>${pill(g.policy.status)}</td><td>${g.policy.ageRating?escape(g.policy.ageRating)+'+':'All ages'}</td><td><div class="row-actions"><button data-detail="${escape((g.source==='Community'?'upload:':'catalog:')+g.id)}">Details</button>${state.role==='super_admin' && g.policy.status==='active'? `<button data-queue-id="${escape(g.id)}">Move to Test Lab</button>` : ''}${state.role==='super_admin'?`<button data-policy="${escape(g.id)}">Manage</button>${g.source==='Community'?`<button class="text-btn" data-delete-game="${escape(g.id)}">Delete</button>`:`<button class="text-btn" data-delete-bundled="${escape(g.id)}" ${state.bundledDeleteConfigured?'':'disabled title="Configure repository credential on Vercel"'}>Delete</button>`}`:''}</div></td></tr>`); return `<p class="muted">Showing ${Math.min(100,matches.length)} of ${fmt(matches.length)} matches. Search by title to find more.</p>`+table(['Game','Source','Size','Visibility','Age','Actions'],rows); }
  function inbox() {
    const pending = state.uploads.filter(game => game.status === 'pending');
    const rejected = state.uploads.filter(game => game.status === 'rejected');
    return `<h2 class="section-title">Pending submissions · ${pending.length}</h2>${gameTable(pending)}
      <h2 class="section-title">Rejected submissions · ${rejected.length}</h2>${gameTable(rejected)}`;
  }
  function issues() { return `<h2 class="section-title">Needs attention</h2>${gameTable(state.uploads.filter(g=>g.status==='issues'))}${catalogReviewList('issues')}`; }
  function publishCheckbox(game, source) {
    return state.role === 'super_admin'
      ? `<input class="publish-check" type="checkbox" value="${escape(game.id)}" data-publish-source="${source}" aria-label="Select ${escape(gameTitle(game))}" ${publishing ? 'disabled' : ''}>` : '';
  }

  function readyArtwork(game, treatment) {
    return window.JarcadeReadyPreview.artwork(game, treatment,
      window.JarcadeGameArt?.get, window.JarcadeStorage?.resolveUrl);
  }

  function readyImage({ src, fallback = '', custom = false }, attrs = '') {
    return `<img src="${escape(src)}" alt="" decoding="async" referrerpolicy="no-referrer"
      data-ready-fallback="${escape(fallback)}"${custom ? ' data-ready-custom' : ''}${attrs}>`;
  }

  const readyPlayIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>';

  function compatibilityLabel(platform) {
    if (platform === 'desktop') return ' · Desktop only';
    if (platform === 'both') return ' · Mobile + desktop';
    return '';
  }

  function readyCard(game, source, notes) {
    const category = game.category || 'General';
    const description = game.description || game.desc;
    const artwork = readyArtwork(game, 'card');
    return `<article class="ready-game-card">
      <button type="button" class="ready-game-art" data-play-ready="${escape(game.id)}" data-ready-source="${source}"
        aria-label="Play ${escape(gameTitle(game))}" ${game.quarantined ? 'disabled' : ''}>
        ${readyImage(artwork, ' width="288" height="162" loading="lazy"')}
        <span class="ready-play-badge">${readyPlayIcon}</span>
      </button>
      <div class="ready-game-copy">
        <h3>${escape(gameTitle(game))}</h3>
        <p class="ready-game-genre">${escape(category)}${compatibilityLabel(source === 'catalog' ? catalogReview(game.id)?.platform : game.platform)}</p>
        ${description ? `<p class="ready-game-description">${escape(description)}</p>` : ''}
      </div>
      <footer class="ready-game-admin">
        <p class="ready-game-note"><strong>Test notes:</strong> ${escape(notes || 'Passed')}</p>
        ${(game.fileSize || game.fileSizeBytes) ? `<small>${size(game.fileSize || game.fileSizeBytes)}</small>` : ''}
        ${game.quarantined ? '<small>Playback on hold</small>' : state.role === 'super_admin' ? `<label>${publishCheckbox(game, source)} Select to publish</label>` : ''}
        ${source === 'catalog' ? `<button type="button" class="text-btn" data-catalog-review="testing" data-catalog-id="${escape(game.id)}">Move to Test Lab</button>` : ''}
      </footer>
    </article>`;
  }

  function ready() {
    const uploads = state.uploads.filter(game => game.status === 'ready');
    const catalog = catalogGames().filter(game => catalogReview(game.id)?.stage === 'ready');
    $('headingAction').innerHTML = state.role === 'super_admin'
      ? `<button class="btn primary" id="publishSelected" ${publishing ? 'disabled' : ''}>Publish selected</button>` : '';
    return `${state.role === 'super_admin'
      ? '<p class="muted">Play a game to check it, then select the games you want to publish to the main platform.</p>'
      : '<p class="muted">Only the super admin can publish games.</p>'}
      ${uploads.length ? `<h2 class="section-title">Tested uploads</h2><div class="ready-game-grid">
        ${uploads.map(game => readyCard(game, 'upload', game.rejectionReason)).join('')}</div>` : ''}
      ${catalog.length ? `<h2 class="section-title">Catalog retests</h2><div class="ready-game-grid">
        ${catalog.map(game => { const review = catalogReview(game.id);
          const notes = [...(review.issues || []).map(issue => testIssues.find(([key]) => key === issue)?.[1]), review.notes].filter(Boolean).join(' · ');
          return readyCard(game, 'catalog', notes);
        }).join('')}</div>` : ''}
      ${!uploads.length && !catalog.length ? '<div class="empty">No games ready to publish.</div>' : ''}`;
  }

  function parseRepoTests(data) {
    if (data?.version !== 1 || !Array.isArray(data.games)) throw new Error('Invalid repository test list.');
    const ids = new Set();
    return data.games.map(entry => {
      if (!/^[a-z0-9][a-z0-9-]{0,70}$/.test(entry?.id) || ids.has(entry.id) ||
          typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 80 ||
          !/^\/admin\/test-jars\/[a-z0-9][a-z0-9._-]{0,110}\.jar$/.test(entry.jar) ||
          !/^[a-f0-9]{64}$/.test(entry.sha256) || !['480x800','800x480'].includes(entry.canvasSize) ||
          entry.touch !== true) throw new Error('Invalid repository game entry.');
      ids.add(entry.id);
      return { id: 'repo-' + entry.id, name: entry.name.trim(), path: entry.jar,
        fileName: entry.jar.split('/').pop(), sha256: entry.sha256, canvasSize: 'size-' + entry.canvasSize,
        touch: true, source: 'Repo Test' };
    });
  }

  function loadRepoTests() {
    if (repoTestsRequest) return repoTestsRequest;
    repoTestsRequest = fetch('/admin/repo-test-games.json', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error('Repository test list unavailable.');
      repoTests = parseRepoTests(await response.json());
      repoTestsUnavailable = false;
    }).catch(() => { repoTestsUnavailable = true; }).finally(() => {
      repoTestsRequest = null;
      if (state.view === 'test') render();
    });
    return repoTestsRequest;
  }

  function test() {
    const selectedId = new URLSearchParams(location.search).get('test');
    const testing = gamesToTest(selectedId);
    const reportsByGame = new Map();
    for (const report of state.reports) {
      if (report.status !== 'testing') continue;
      const reports = reportsByGame.get(report.gameId) || [];
      reports.push(report);
      reportsByGame.set(report.gameId, reports);
    }
    return `<div class="test-upload-grid" id="testUploadGrid" aria-busy="${testUploadBusy}">
    <label class="drop" id="drop">
      <strong>Upload a JAR for testing</strong>
      <small>Drag and drop or choose a file. All admins can see the upload.</small>
      <input id="testUpload" type="file" accept=".jar,application/java-archive" ${testUploadBusy ? 'disabled' : ''}>
    </label>
    <label class="drop test-zip-drop">
      <strong>Import a ZIP for testing</strong>
      <small>Choose one ZIP with up to 1,000 JARs (512 MB). Each game is scanned and kept unpublished.</small>
      <input id="testZipUpload" type="file" accept=".zip,application/zip,application/x-zip-compressed" ${testUploadBusy ? 'disabled' : ''}>
    </label>
    </div>
    <div id="testZipResult">${testZipReport()}</div>
    <h2 class="section-title">Games to test · ${testing.length}</h2>
    <div class="toolbar"><label>Player <select id="testPlatform"><option value="auto">Automatic</option><option value="mobile">Mobile</option><option value="desktop">Desktop</option></select></label></div>
    <div class="test-cards" id="testCards">
      ${testing.length ? testing.map(game => testCard(game, game.id === selectedId, reportsByGame.get(game.id))).join('') : '<div class="empty">No games waiting to be tested.</div>'}
      ${repoTestsUnavailable ? '<p class="muted">The repository test list could not load. Refresh to retry.</p>' : ''}
    </div>`;
  }

  const testIssues = [
    ['orientation', 'Sideways or upside down'],
    ['size', 'Incorrect size'],
    ['blank', 'Black or white screen'],
    ['crash', 'Crash or freeze'],
    ['game', 'Game does not work'],
  ];

  function testPlayerReports(reports) {
    if (!reports.length) return '';
    const heading = reports.length === 1 ? 'Player report' : `Player reports (${fmt(reports.length)})`;
    return `<section class="test-player-reports" aria-label="Player reports">
      <h4>${heading}</h4>
      <ul>
        ${reports.map(report => `<li>
          <div class="test-player-report-meta">
            <strong>${escape(reportReasons[report.reason] || 'Reported issue')}</strong>
            ${report.createdAt ? `<time datetime="${escape(report.createdAt)}">${escape(date(report.createdAt))}</time>` : ''}
          </div>
          <p>${escape(report.details || 'The player didn’t add any notes.')}</p>
        </li>`).join('')}
      </ul>
    </section>`;
  }

  function testCard(game, expanded, reports = []) {
    const displayName = gameTitle(game);
    if (game.source === 'Repo Test') return `<article class="panel test-card"><div class="test-card-header">
      <img class="cover" src="/images/logo.webp" alt="" loading="lazy">
      <div><h3>${escape(displayName)}</h3><small class="muted">From repository · ${escape(game.canvasSize.slice(5))} · Test only</small></div>
      <div class="row-actions">${testPlayButton(game)}</div>
    </div></article>`;
    const thumbnail = game.thumbnail
      ? (game.source === 'Registry' ? new URL(game.thumbnail, location.origin + '/').href : window.JarcadeStorage.resolveUrl(game.thumbnail))
      : '/images/logo.webp';
    return `<article class="panel test-card">
      <div class="test-card-header">
        <img class="cover" src="${escape(thumbnail)}" alt="" loading="lazy">
        <div><h3>${escape(displayName)}</h3><small class="muted">${escape(game.fileName)} · ${size(game.fileSize)}</small></div>
        <div class="row-actions">${game.quarantined ? '<span class="muted">Playback on hold</span>' : testPlayButton(game)}
        </div>
      </div>
      ${testPlayerReports(reports)}
      <details ${expanded ? 'open' : ''}>
        <summary>Report test result</summary>
        <form class="stack" data-review-id="${escape(game.id)}" data-review-source="${escape(testSource(game))}">
          <label>Result<select class="field" name="result" required><option value="">Choose a result</option><option value="issues">Found issues</option><option value="ready" ${game.quarantined ? 'disabled' : ''}>Passed</option></select></label>
          <fieldset class="test-issues" hidden disabled>
            <legend>What went wrong?</legend>
            <div class="checklist">${testIssues.map(([value, label]) => `<label><input type="checkbox" name="issue" value="${value}"> ${label}</label>`).join('')}</div>
          </fieldset>
          <label>Observations<textarea class="field" name="notes" maxlength="${game.source ? 120 : 2000}"></textarea></label>
          <button class="btn primary" type="submit">Save result</button>
        </form>
      </details>
    </article>`;
  }

  function testZipReport() {
    if (!testZipResult) return '';
    const { completed, total, imported, duplicates, ignored, failures, stopped, fileName } = testZipResult;
    const pendingCount = total - completed;
    return `<section class="panel test-zip-result" aria-label="ZIP import results">
      <h3>${escape(fileName)}</h3>
      <p>${fmt(imported)} added · ${fmt(duplicates)} duplicate${duplicates === 1 ? '' : 's'} in ZIP · ${fmt(failures.length)} failed · ${fmt(ignored)} non-JAR or metadata entries ignored${stopped && pendingCount > 0 ? ' · ' + fmt(pendingCount) + ' not attempted' : ''}.</p>
      ${failures.length ? `<details><summary>See failed entries</summary><ul>${failures.map(file => `<li><strong>${escape(file.name)}</strong>: ${escape(file.reason)}</li>`).join('')}</ul></details>` : ''}
      ${stopped ? '<p>The remaining files were not submitted. Refresh Test Lab before retrying an unconfirmed upload.</p>' : ''}
    </section>`;
  }

  function setTestUploadBusy(busy) {
    testUploadBusy = busy;
    if ($('testUpload')) $('testUpload').disabled = busy;
    if ($('testZipUpload')) $('testZipUpload').disabled = busy;
    $('refresh').disabled = busy;
    $('testUploadGrid')?.setAttribute('aria-busy', String(busy));
  }

  async function intakeTestJar(file) {
    const game = await window.JarcadeUploads.addUpload({ category: 'arcade' }, file);
    state.uploads = [{ ...game, status: 'pending' }, ...state.uploads.filter(item => item.id !== game.id)];
    return game;
  }

  function bindTestUploads() {
    const input = $('testUpload');
    const zipInput = $('testZipUpload');
    const drop = $('drop');
    if (!input || !zipInput || !drop) return;

    const process = (file, action) => {
      if (!file || testUploadBusy) return;
      setTestUploadBusy(true);
      run(async () => {
        try { await action(file); }
        finally {
          input.value = '';
          zipInput.value = '';
          setTestUploadBusy(false);
          if (state.view === 'test') render();
        }
      });
    };

    const upload = file => process(file, async file => {
      message('Uploading ' + file.name + '…');
      const game = await intakeTestJar(file);
      message(game.name + ' is ready for testing.');
    });

    const importZip = file => process(file, async file => {
      testZipResult = null;
      if ($('testZipResult')) $('testZipResult').innerHTML = '';
      message('Checking ' + file.name + '…');
      const zip = window.JarcadeTestZip;
      const batch = await zip.inspect(file, window.JarcadeStorage?.maxUploadBytes?.());
      const result = {
        fileName: file.name, total: batch.entries.length + batch.rejected.length,
        completed: batch.rejected.length, imported: 0, duplicates: 0,
        ignored: batch.ignored, failures: batch.rejected, stopped: false,
      };
      const seen = new Set();
      const fileNames = new Set();
      for (const item of batch.entries) {
        message(`ZIP import · ${fmt(result.completed + 1)} of ${fmt(result.total)}: ${item.fileName}. Keep this tab open.`);
        let submitted = false;
        try {
          const entry = await zip.extract(file, item, batch.directoryStart);
          if (seen.has(entry.digest)) result.duplicates++;
          else {
            seen.add(entry.digest);
            submitted = true;
            const name = entry.file.name.toLowerCase();
            const jar = fileNames.has(name)
              ? new File([entry.file], entry.file.name.replace(/\.jar$/i, '-' + entry.digest.slice(0, 12) + '.jar'), { type: entry.file.type })
              : entry.file;
            fileNames.add(name);
            fileNames.add(jar.name.toLowerCase());
            await intakeTestJar(jar);
            result.imported++;
          }
        } catch (error) {
          const reason = error.message || 'Upload failed.';
          result.failures.push({ name: item.name, reason });
          if (submitted && /session expired|sign in|authorization required|could not confirm/i.test(reason)) result.stopped = true;
        }
        result.completed++;
        if (result.stopped) break;
      }
      testZipResult = result;
      message(`ZIP import ${result.stopped ? 'stopped' : 'finished'}: ${fmt(result.imported)} added to Test Lab.`, !!result.failures.length);
    });

    input.onchange = () => upload(input.files[0]);
    zipInput.onchange = () => importZip(zipInput.files[0]);
    drop.ondragover = event => event.preventDefault();
    drop.ondrop = event => {
      event.preventDefault();
      upload(event.dataTransfer.files[0]);
    };
  }

  function bindTestReports() {
    document.querySelectorAll('[data-review-id]').forEach(form => {
      const result = form.elements.namedItem('result');
      const issues = form.querySelector('fieldset');
      result.onchange = () => {
        issues.hidden = result.value !== 'issues';
        issues.disabled = issues.hidden;
      };
      form.onsubmit = event => {
        event.preventDefault();
        run(async () => {
          const values = new FormData(form);
          const status = values.get('result');
          const categories = values.getAll('issue');
          const notes = values.get('notes').trim();
          const supported = status === 'ready' ? 'both' : undefined;
          if (!['issues', 'ready'].includes(status)) throw new Error('Choose a test result.');
          if (status === 'issues' && !categories.length && !notes) throw new Error('Select a problem or describe what happened.');
          const submit = form.querySelector('button[type="submit"]');
          submit.disabled = true;
          try {
            if (form.dataset.reviewSource !== 'upload') {
              await changeCatalogReview(form.dataset.reviewId, status, categories, notes, supported);
            } else {
              const { game } = await api('/uploads/' + encodeURIComponent(form.dataset.reviewId) + '/review', {
                method: 'PATCH',
                body: JSON.stringify({ result: status, issues: categories, notes, platform: supported }),
              });
              state.uploads = state.uploads.map(item => item.id === game.id ? game : item);
            }
            if (status === 'issues') {
              // A directly opened retest must also leave the testing list after saving.
              const url = new URL(location.href);
              if (url.searchParams.get('test') === form.dataset.reviewId) {
                url.searchParams.delete('test');
                history.replaceState({}, '', url);
              }
              navigate('test');
            } else {
              navigate(status);
            }
            message(status === 'ready' ? 'Game passed and is ready to publish.' : 'Report saved. Game moved to Game Issues.');
          } finally {
            submit.disabled = false;
          }
        });
      };
    });
  }

  const testSource = game => game.source || 'upload';
  const reviewPrefix = 'test-lab:';

  function catalogGames() {
    return [...state.catalog, ...state.uploads.filter(game => game.status === 'approved')
      .map(game => ({ ...game, source: 'Community' }))];
  }

  function catalogReview(id) {
    const policy = state.settings.catalogPolicies?.[id];
    if (policy?.status !== 'paused' || !policy.reason?.startsWith(reviewPrefix)) return null;
    try {
      const review = JSON.parse(policy.reason.slice(reviewPrefix.length));
      return ['testing', 'issues', 'ready'].includes(review.stage) ? review : null;
    } catch {
      return null;
    }
  }

  function gamesToTest(selectedId) {
    return [
      ...state.uploads.filter(game => game.status === 'pending' ||
        (game.id === selectedId && ['issues', 'ready'].includes(game.status))),
      ...catalogGames().filter(game => catalogReview(game.id)?.stage === 'testing'),
      ...repoTests,
    ];
  }

  function testPlayButton(game) {
    return `<button class="btn" data-play-test="${escape(game.id)}" data-test-source="${escape(testSource(game))}">Play</button>`;
  }

  function catalogReviewList(stage) {
    const games = catalogGames().filter(game => catalogReview(game.id)?.stage === stage);
    if (!games.length) return '';
    return '<h2 class="section-title">Catalog retests</h2>' + table(['Game', 'Test notes', 'Actions'], games.map(game => {
      const review = catalogReview(game.id);
      const notes = [...(review.issues || []).map(issue => testIssues.find(([key]) => key === issue)?.[1]), review.notes].filter(Boolean).join(' · ');
      return `<tr><td>${gameName(game)}</td><td>${escape(notes || 'Passed')}</td><td><div class="row-actions">
        <button data-catalog-review="testing" data-catalog-id="${escape(game.id)}">Move to Test Lab</button>
      </div></td></tr>`;
    }));
  }

  async function changeCatalogReview(id, stage, issues = [], notes = '', supported = '') {
    if (state.role !== 'super_admin') throw new Error('Super Admin access is required.');
    const { settings } = await api('/admin/settings', { cache: 'no-store' });
    state.settings = settings;
    if (['ready', 'publish'].includes(stage) && state.catalog.some(game => game.id === id && game.quarantined)) {
      throw new Error('Playback is on hold for this build.');
    }
    const current = settings.catalogPolicies?.[id] || { status: 'active', ageRating: 0 };
    const previous = catalogReview(id);
    const allowed = stage === 'testing' ? (current.status === 'active' || ['issues', 'ready'].includes(previous?.stage))
      : stage === 'publish' ? previous?.stage === 'ready'
      : previous?.stage === 'testing' && ['issues', 'ready'].includes(stage);
    if (!allowed) throw new Error('This game’s status has changed. Refresh and try again.');
    const reason = stage === 'publish' ? '' : reviewPrefix + JSON.stringify({ stage, issues, notes, platform: supported || previous?.platform || undefined });
    if (new TextEncoder().encode(reason).length > 500) throw new Error('Shorten the test notes and try again.');
    const { policy, reportersNotified, emailFailed } = await api('/admin/catalog/' + encodeURIComponent(id), {
      method: 'PUT',
      body: JSON.stringify({ status: stage === 'publish' ? 'active' : 'paused', ageRating: current.ageRating || 0, reason, platform: stage === 'publish' ? (previous?.platform || current.platform) : current.platform }),
    });
    state.policies[id] = policy;
    (state.settings.catalogPolicies ||= {})[id] = policy;
    return { reportersNotified, emailFailed };
  }

  function bindCatalogQueue() {
    const catalog = $('catalogTable');
    if (catalog) catalog.onclick = event => {
      const button = event.target.closest('[data-queue-id]');
      if (!button || button.disabled) return;
      run(async () => {
        button.disabled = true;
        try {
          await changeCatalogReview(button.dataset.queueId, 'testing');
          navigate('test');
          message('Game moved to Test Lab and hidden from the public catalog.');
        } finally { button.disabled = false; }
      });
    };
    document.querySelectorAll('[data-catalog-review]').forEach(button => {
      button.onclick = () => run(async () => {
        const stage = button.dataset.catalogReview;
        button.disabled = true;
        try {
          const result = await changeCatalogReview(button.dataset.catalogId, stage);
          navigate(stage === 'publish' ? 'ready' : 'test');
          const published = result.reportersNotified
            ? 'Game returned to the public catalog. Reporters were notified in their inbox.'
            : 'Game returned to the public catalog.';
          message(stage === 'publish' ? emailOutcome(published, result.emailFailed) : 'Game moved to Test Lab.', Boolean(result.emailFailed));
        } finally { button.disabled = false; }
      });
    });
  }

  function testPlatform(game, useDeviceHint = false) {
    const selected = $('testPlatform')?.value;
    if (selected === 'mobile' || selected === 'desktop') return selected;
    if (useDeviceHint) {
      if (game.devices?.length === 1) return game.devices[0];
      if (game.platform === 'mobile' || game.platform === 'desktop') return game.platform;
    }
    return window.matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop';
  }

  async function playTestGame(game, { adaptive = true, useDeviceHint = false } = {}) {
    if (game.quarantined) throw new Error('Playback is on hold for this build.');
    const platform = testPlatform(game, useDeviceHint);
    if (game.source === 'Registry' && game.jar) {
      const avengersReady = useDeviceHint && /^the_avengers_touch_480x800_259321\.jar$/i.test(game.jar);
      const r2Key = avengersReady && platform === 'mobile'
        && !window.JarcadeStorage?.hasGame?.(game.jar, 'mobile')
        && window.JarcadeStorage?.hasGame?.(game.jar, 'desktop')
        ? window.JarcadeStorage.gameKey(game.jar, 'desktop') : undefined;
      await window.JarcadeLauncher.play({
        jar: game.jar, midlet: game.className, canvasSize: game.canvasSize, r2Key,
        platform, name: game.name, thumbnail: game.thumbnail, localFallback: true, adaptive, touch: game.touch,
        defaultRotation: avengersReady,
      });
      return;
    }
    let phase = 'Opening the archive';
    const options = { platform, game, reportErrors: true, adaptive, onProgress: value => {
      phase = value.replace(/…$/, '');
      message(value);
    } };
    try {
      if (game.source === 'Repo Test') {
        const signal = AbortSignal.timeout(20000);
        const response = await fetch(game.path, { redirect: 'error', signal });
        if (!response.ok) throw new Error('The repository JAR could not load.');
        const limit = window.JarcadeStorage?.maxUploadBytes?.() || 15 * 1024 * 1024;
        const reader = response.body?.getReader();
        if (!reader) throw new Error('The repository JAR is empty.');
        const chunks = [];
        let size = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > limit) { void reader.cancel(); throw new Error('The repository JAR exceeds the size limit.'); }
          chunks.push(value);
        }
        const file = new File(chunks, game.fileName, { type: 'application/java-archive' });
        options.jarBuffer = await file.arrayBuffer();
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', options.jarBuffer)),
          byte => byte.toString(16).padStart(2, '0')).join('');
        if (hash !== game.sha256) throw new Error('The repository JAR no longer matches the verified file.');
        message('Checking game safety…');
        const scan = await window.JarcadeUploads.scanUpload(file, AbortSignal.timeout(45000));
        if (scan.state !== 'clean') throw new Error(scan.message || 'The game did not pass the safety check.');
        options.canvasSize = game.canvasSize;
      }
      if (game.source === 'Listing') {
        if (!/^https:\/\//i.test(game.fileName)) throw new Error('This listing has no playable JAR link.');
        options.jarBuffer = await window.JarcadeStorage.fetchJar(game.fileName, { timeoutMs: 16000 });
      }
      await window.JarcadeUploads.play(game.id, options);
    } catch (error) {
      console.warn('[Jarcade] Test launch failed', phase, error?.name, error?.message);
      throw new Error(error?.message || phase + ' failed' + (error?.name ? ' (' + error.name + ')' : '') + '. Try Play again.');
    }
  }

  function readyArtFallbacks(section) {
    section.querySelectorAll('img[data-ready-fallback]').forEach(image => {
      const fitOriginalIcon = () => {
        if (!image.parentElement.classList.contains('ready-preview-visual') || !image.naturalWidth || image.hasAttribute('data-ready-custom')) return;
        image.style.setProperty('--ready-native-icon-size', Math.min(144, Math.round(image.naturalWidth * 2.25)) + 'px');
      };
      image.onload = fitOriginalIcon;
      image.onerror = () => {
        image.removeAttribute('data-ready-custom');
        image.parentElement.removeAttribute('data-compact-icon');
        const src = image.dataset.readyFallback;
        if (src && image.getAttribute('src') !== src) image.src = src;
        else if (image.getAttribute('src') !== window.JarcadeReadyPreview.icon) image.src = window.JarcadeReadyPreview.icon;
        else image.onerror = null;
      };
      if (image.complete) {
        if (image.naturalWidth) fitOriginalIcon();
        else image.onerror();
      }
    });
  }

  function openReadyPreview(game, trigger) {
    const dialog = $('readyPreview');
    const body = $('readyPreviewBody');
    const art = readyArtwork(game, 'modal');
    const platform = testPlatform(game, true);
    const input = window.JarcadeGameInput.details(game);
    const languages = Array.isArray(game.languages) ? game.languages.join(', ') : game.languages;
    body.innerHTML = `<div class="ready-preview-left">
        <div class="ready-preview-visual"${art.theme ? ` data-compact-icon="${escape(art.theme)}"` : ''}>${readyImage(art)}</div>
        <div class="ready-preview-details">
          <h3>Game details</h3>
          <dl>
            ${languages ? `<div><dt>Language</dt><dd>${escape(languages)}</dd></div>` : ''}
            <div><dt>Developer</dt><dd>${escape(game.developer || 'Not verified')}</dd></div>
            <div><dt>Touch support</dt><dd>${escape(input.label)}</dd></div>
          </dl>
        </div>
      </div>
      <div class="ready-preview-copy">
        <div class="ready-preview-tags"><span>${escape(game.category || 'General')}</span></div>
        <h2 id="readyPreviewTitle">${escape(gameTitle(game))}</h2>
        <p>${escape(game.description || game.desc || 'Preview this tested game before publishing.')}</p>
        <section class="info-controls-section" aria-labelledby="readyPreviewControlsTitle">
          <h3 id="readyPreviewControlsTitle" class="info-controls-header"><i class="fa-solid fa-gamepad" aria-hidden="true"></i> How to play this game</h3>
          <div id="readyInputGrid" class="info-input-grid"></div>
          <p id="readyInputNote" class="info-controls-note" hidden></p>
        </section>
        <button type="button" class="ready-preview-play" id="readyPreviewPlay">${readyPlayIcon} Play now</button>
      </div>`;
    window.JarcadeGameInput.render(input, platform, $('readyInputGrid'), $('readyInputNote'));
    readyArtFallbacks(body);
    $('readyPreviewPlay').onclick = () => {
      dialog.close();
      trigger.disabled = true;
      run(async () => {
        try { await playTestGame(game, { useDeviceHint: true }); }
        finally { trigger.disabled = false; if (trigger.isConnected) trigger.focus(); }
      });
    };
    dialog.showModal();
  }

  function bindTestGames() {
    const cards = $('testCards');
    if (!cards) return;
    cards.onclick = event => {
      const button = event.target.closest('[data-play-test]');
      if (!button || button.disabled) return;
      const selectedId = new URLSearchParams(location.search).get('test');
      const game = gamesToTest(selectedId).find(item => item.id === button.dataset.playTest &&
        testSource(item) === button.dataset.testSource);
      if (!game) return;
      run(async () => {
        button.disabled = true;
        try { await playTestGame(game); }
        finally { button.disabled = false; }
      });
    };
  }
  function people() { return `<div class="toolbar"><input id="peopleSearch" type="search" placeholder="Search users" aria-label="Search users"></div><div id="peopleTable">${userTable(state.users)}</div>`; }
  function userTable(users) {return table(['User','Joined','Status','Role','Actions'],users.map(u=>`<tr><td><b>${escape(u.display||u.email)}</b><small style="display:block">${escape(u.email)}</small></td><td>${date(u.createdAt)}</td><td>${pill(u.status)}</td><td>${pill(u.role)}</td><td><div class="row-actions"><button data-user="${escape(u.id)}">Manage</button></div></td></tr>`));}
  function storage() {const s=state.storage;if(!s)return '<div class="empty">Storage service unavailable.</div>'; return `<div class="metrics">${metric('Total used',size(s.totalBytes))}${metric('Games',size(s.jarBytes),fmt(s.jarCount)+' JARs')}${metric('Pending',size(s.pendingBytes),fmt(s.pendingCount)+' files')}${metric('Other files',size(s.imageBytes),fmt(s.imageCount)+' images')}</div><h2 class="section-title">Largest objects</h2>${table(['Object key','Size'],(s.largest||[]).map(o=>`<tr><td>${escape(o.key)}</td><td>${size(o.size)}</td></tr>`))}`; }
  function activity() {return state.activity.length?state.activity.map(a=>`<div class="activity"><span>${escape(a.description||a.category||'Event')}</span><time>${date(a.createdAt)}</time></div>`).join(''):'<div class="empty">No activity recorded.</div>';}
  function setReports(payload) {
    state.reports = payload?.reports || [];
    state.reportReviewAvailable = payload?.reviewAvailable === true;
    state.directReportTesting = payload?.directTestAvailable === true;
    state.reportsUnavailable = !payload;
  }

  function indexReportGames() {
    reportTargets = new Map();
    reportTargetsByName = new Map();
    for (const game of catalogGames()) {
      reportTargets.set(game.id, game);
      const name = game.name.trim().toLowerCase();
      const matches = reportTargetsByName.get(name) || [];
      matches.push(game);
      reportTargetsByName.set(name, matches);
    }
  }

  function reportTarget(report) {
    const direct = reportTargets.get(report.gameId);
    if (direct) return direct;
    const name = String(report.gameName || report.gameId).trim().toLowerCase();
    const matches = reportTargetsByName.get(name) || [];
    const uploader = report.uploaderId || 'jarcade';
    if (uploader !== 'jarcade') {
      const owned = matches.filter(game => game.source === 'Community' && String(game.userId) === uploader);
      return owned.length === 1 ? owned[0] : null;
    }
    const registry = matches.filter(game => game.source === 'Registry');
    if (registry.length) return registry.length === 1 ? registry[0] : null;
    const listings = matches.filter(game => game.source === 'Listing');
    return listings.length === 1 ? listings[0] : null;
  }

  function canPlayReport(game) {
    return !!game && (game.source !== 'Listing' || /^https:\/\//i.test(game.fileName));
  }

  function reportCard(report) {
    const game = reportTarget(report);
    const name = game?.name || report.gameName || report.gameId;
    const active = reportGroups.active.includes(report.status);
    const playable = canPlayReport(game);
    const canSend = active && playable && state.reportReviewAvailable;
    const reviewLink = `?view=reports&playReport=${encodeURIComponent(report.id)}`;
    const stage = game && catalogReview(game.id)?.stage;
    return `<article class="report-card">
      <div class="report-card-head"><div><h2>${escape(name)}</h2><p class="report-reason">${escape(reportReasons[report.reason] || 'Reported issue')}</p></div>
      <span class="report-state" data-state="${escape(report.status)}">${escape(reportStatuses[report.status] || 'Unknown')}</span></div>
      <p class="report-details">${escape(report.details || 'The player didn’t add any notes.')}</p>
      <footer class="report-card-footer">
        <time datetime="${escape(report.createdAt)}">${date(report.createdAt)}</time>
        <div class="report-actions">
          ${active && playable ? `<a class="btn" href="${escape(reviewLink)}" target="_blank" rel="noopener">Play to review</a>` : ''}
          ${active && !playable ? '<span class="muted">Playable game unavailable</span>' : ''}
          ${report.status === 'under review' && state.reportReviewAvailable
            ? `<button class="btn" data-report-action="dismiss" data-report-id="${escape(report.id)}">Working as expected</button>` : ''}
          ${canSend ? `<button class="btn primary" data-report-action="test" data-report-id="${escape(report.id)}">Send to Test Lab</button>` : ''}
          ${report.status === 'testing' && stage ? `<button class="btn" data-report-action="view-test" data-report-id="${escape(report.id)}">View ${stage === 'issues' ? 'game issues' : stage === 'ready' ? 'ready to publish' : 'Test Lab'}</button>` : ''}
        </div>
      </footer>
    </article>`;
  }

  function reportList() {
    if (state.reportsUnavailable) return '<div class="empty">Reports couldn’t load. Select Refresh to try again.</div>';
    const query = reportQuery.trim().toLowerCase();
    const entries = state.reports.filter(report => reportGroups[reportGroup].includes(report.status) &&
      (!query || [report.gameName, report.gameId, reportReasons[report.reason], report.details].filter(Boolean)
        .some(value => value.toLowerCase().includes(query))));
    return entries.length ? entries.map(reportCard).join('') : '<div class="empty">No matching reports.</div>';
  }

  function reportTabs() {
    return [['active', 'Needs review'], ['testing', 'In Test Lab'], ['closed', 'Closed']].map(([group, label]) =>
      `<button class="btn" data-report-group="${group}" aria-pressed="${reportGroup === group}">${label} <span>${fmt(state.reports.filter(report => reportGroups[group].includes(report.status)).length)}</span></button>`
    ).join('');
  }

  function reports() {
    return `<div class="report-tools"><div id="reportGroups" class="report-groups" role="group" aria-label="Filter by report status">${reportTabs()}</div>
      <input id="reportSearch" class="field" type="search" aria-label="Search reports" placeholder="Search reports" value="${escape(reportQuery)}"></div>
      ${!state.reportReviewAvailable && !state.reportsUnavailable ? '<p class="muted">Review decisions and reporter notifications require the Oracle backend update.</p>' : ''}
      <div class="report-list" id="reportList">${reportList()}</div>`;
  }

  function emailOutcome(text, failures) {
    return failures ? text + ' Email could not be sent to ' + fmt(failures) + (failures === 1 ? ' reporter.' : ' reporters.') : text;
  }

  async function refreshReports() {
    setReports(await api('/admin/reports', { cache: 'no-store' }));
    if (state.view === 'reports' && $('reportList')) {
      $('reportGroups').innerHTML = reportTabs();
      $('reportList').innerHTML = reportList();
    }
  }

  function openReportTest(game) {
    const stage = catalogReview(game.id)?.stage;
    if (stage === 'testing') {
      const url = new URL(location.href);
      url.searchParams.set('test', game.id);
      history.replaceState({}, '', url);
    }
    navigate(stage === 'issues' || stage === 'ready' ? stage : 'test');
  }

  function bindReports() {
    if (!$('reportList')) return;
    $('reportGroups').onclick = (event) => {
      const button = event.target.closest('[data-report-group]');
      if (!button) return;
      reportGroup = button.dataset.reportGroup;
      $('reportGroups').querySelectorAll('button').forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
      $('reportList').innerHTML = reportList();
    };
    $('reportSearch').oninput = (event) => {
      reportQuery = event.target.value;
      $('reportList').innerHTML = reportList();
    };
    $('reportList').onclick = (event) => {
      const button = event.target.closest('[data-report-action]');
      if (!button || button.disabled) return;
      const report = state.reports.find(item => item.id === button.dataset.reportId);
      if (!report) return;
      const game = reportTarget(report);
      const action = button.dataset.reportAction;
      if (action === 'view-test' && game) { openReportTest(game); return; }
      run(async () => {
        button.disabled = true;
        try {
          const reviewPath = '/admin/reports/' + encodeURIComponent(report.id) + '/review';
          if (action === 'test' && report.status === 'open' && !state.directReportTesting) {
            await api(reviewPath, { method: 'POST', body: JSON.stringify({ action: 'start' }) });
          }
          const result = await api(reviewPath, {
            method: 'POST',
            body: JSON.stringify({ action, gameId: game?.id }),
          });
          if (action === 'test') {
            await refresh();
            openReportTest(game);
            message('Sent to Test Lab. The game is hidden from the public catalog while it’s being tested.');
          } else {
            await refreshReports();
            message(emailOutcome('Report closed. The player was notified in their inbox.', result.emailFailed), Boolean(result.emailFailed));
          }
        } finally { button.disabled = false; }
      });
    };
  }

  async function playReport(id) {
    const report = state.reports.find(item => item.id === id);
    const game = report && reportTarget(report);
    if (!canPlayReport(game) || !reportGroups.active.includes(report.status)) {
      throw new Error('This report no longer has a playable game to review.');
    }
    const url = new URL(location.href);
    url.searchParams.delete('playReport');
    history.replaceState({}, '', url);
    if (state.reportReviewAvailable) {
      await api('/admin/reports/' + encodeURIComponent(id) + '/review', {
        method: 'POST',
        body: JSON.stringify({ action: 'start' }),
      });
    }
    await playTestGame(game);
  }
  function settings() {const s=state.settings;return `<form id="settingsForm" class="panel stack"><label>Site name<input class="field" name="siteName" value="${escape(s.siteName||'Jarcade')}"></label><label>Site description<textarea class="field" name="siteDesc">${escape(s.siteDesc||'')}</textarea></label><label><input type="checkbox" name="maintenanceMode" ${s.maintenanceMode?'checked':''}> Maintenance mode</label><p class="muted">These values are saved to platform settings. The public site must consume each setting before it can affect the visitor experience.</p><button class="btn primary">Save settings</button></form>`;}
  function detail(kind,id) { const g=kind==='catalog'?state.catalog.find(x=>x.id===id):state.uploads.find(x=>x.id===id);if(!g)return;const p=state.policies[id]||{status:'active'}; $('detailBody').innerHTML=`<p class="eyebrow">${kind==='catalog'?'PUBLISHED REGISTRY':'USER UPLOAD'}</p><h2>${escape(gameTitle(g))}</h2><p>${escape(g.description||'No description provided.')}</p><dl><dt>Category</dt><dd>${escape(g.category||'—')}</dd><dt>Developer / uploader</dt><dd>${escape(g.publisher||g.userId||'Jarcade catalog')}</dd><dt>File</dt><dd>${escape(g.fileName||g.jar||'—')}</dd><dt>File size</dt><dd>${size(g.fileSize||g.fileSizeBytes)}</dd><dt>Uploaded</dt><dd>${date(g.createdAt||g.publishedAt)}</dd><dt>Display</dt><dd>${escape(g.canvasSize||'—')}</dd><dt>Status</dt><dd>${escape(g.status||p.status)}</dd><dt>Test notes</dt><dd>${escape(g.rejectionReason||'—')}</dd></dl>${kind==='upload'?`${g.status!=='rejected'?`<button class="btn" data-test="${escape(g.id)}">Test game</button>`:''} ${state.role==='super_admin'?`${['pending','issues','ready'].includes(g.status)?`<button class="btn danger" data-reject="${escape(g.id)}">Reject with reason</button>`:''} <button class="btn danger" data-delete-game="${escape(g.id)}">Delete upload</button>`:''}`:''}`; $('detail').showModal();bind(); }
  function policy(id) { const g=[...state.catalog,...state.uploads].find(x=>x.id===id);const p=state.policies[id]||{status:'active',ageRating:0};$('detailBody').innerHTML=`<p class="eyebrow">CATALOG CONTROL</p><h2>${escape(g?.name||id)}</h2><form id="policyForm" class="stack"><label>Visibility<select class="field" name="status"><option value="active" ${p.status==='active'?'selected':''}>Active</option><option value="paused" ${p.status==='paused'?'selected':''}>Paused / hidden</option><option value="blocked" ${p.status==='blocked'?'selected':''}>Blocked</option></select></label><label>Age label<select class="field" name="ageRating">${[0,13,16,18].map(n=>`<option value="${n}" ${p.ageRating===n?'selected':''}>${n?n+'+':'All ages'}</option>`).join('')}</select></label><label>Internal reason<input class="field" name="reason" maxlength="500" value="${escape(p.reason||'')}"></label><p class="muted">Age labels are informational until player age verification is implemented.</p><button class="btn primary">Save catalog control</button></form>`;$('detail').showModal();$('policyForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);await run(async()=>{await api('/admin/catalog/'+encodeURIComponent(id),{method:'PUT',body:JSON.stringify({status:f.get('status'),ageRating:Number(f.get('ageRating')),reason:f.get('reason'),platform:p.platform})});$('detail').close();await refresh();message('Game visibility updated.');});}; }
  function user(id) {const u=state.users.find(x=>x.id===id);if(!u)return;$('detailBody').innerHTML=`<p class="eyebrow">ACCOUNT CONTROL</p><h2>${escape(u.display||u.email)}</h2><p>${escape(u.email)}</p><form id="userForm" class="stack"><label>Role<select class="field" name="role">${['User','Admin','Super Admin'].map(v=>`<option ${u.role===v?'selected':''}>${v}</option>`).join('')}</select></label><label>Status<select class="field" name="status"><option ${u.status==='Active'?'selected':''}>Active</option><option ${u.status==='Suspended'?'selected':''}>Suspended</option></select></label><button class="btn primary">Save changes</button></form><p class="muted">Account deletion is a separate action.</p><button class="btn danger" id="deleteUser">Delete account</button>`;$('detail').showModal();$('userForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);await run(async()=>{if(f.get('role')!==u.role)await api('/admin/users/'+encodeURIComponent(id)+'/role',{method:'PATCH',body:JSON.stringify({role:f.get('role')})});if(f.get('status')!==u.status)await api('/admin/users/'+encodeURIComponent(id)+'/status',{method:'PATCH',body:JSON.stringify({status:f.get('status')})});$('detail').close();await refresh();message('Account updated.');});};$('deleteUser').onclick=()=>{if(confirm('Delete this account permanently? This cannot be undone.'))run(async()=>{await api('/admin/users/'+encodeURIComponent(id),{method:'DELETE'});$('detail').close();await refresh();message('Account deleted.');});};}
  async function run(fn) {try{await fn();}catch(e){message(e.message||'Action failed.',true);}}
  function bindDeleteGame() {
    document.querySelectorAll('[data-delete-game]').forEach(b=>b.onclick=()=>{
      const game=state.uploads.find(g=>g.id===b.dataset.deleteGame);
      if (!game || state.role!=='super_admin') return;
      if (!confirm(`Permanently delete ${game.name} and its uploaded files? This cannot be undone.`)) return;
      run(async()=>{
        await api('/uploads/'+encodeURIComponent(game.id)+'/admin',{method:'DELETE'});
        $('detail').close?.();
        await refresh();
        message('Game deleted.');
      });
    });
  }
  function bindBundledDelete() {
    document.querySelectorAll('[data-delete-bundled]').forEach(b=>b.onclick=()=>{
      const game=state.catalog.find(g=>g.id===b.dataset.deleteBundled);
      if (!game || state.role!=='super_admin') return;
      if (!confirm(`Permanently remove ${game.name} from Jarcade? The website will update after the new deployment finishes.`)) return;
      run(async()=>{
        const response=await fetch('/api/admin/delete-bundled',{
          method:'POST',
          headers:{Authorization:'Bearer '+token(),'Content-Type':'application/json',Accept:'application/json'},
          body:JSON.stringify({id:game.id,kind:game.source==='Registry'?'registry':'listing'}),
        });
        const result=await response.json().catch(()=>({}));
        if (!response.ok) throw new Error(result.error||'Could not remove game.');
        $('detail').close?.();
        message('Removal committed. The public site will update when deployment finishes.');
      });
    });
  }
  function bind() {
    bindCatalogQueue();
    document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go));
    document.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>detail(...b.dataset.detail.split(':')));
    document.querySelectorAll('[data-policy]').forEach(b=>b.onclick=()=>policy(b.dataset.policy));
    document.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>user(b.dataset.user));
    document.querySelectorAll('[data-reject]').forEach(button => {
      button.onclick = () => {
        const reason = prompt('Tell the uploader why this game was rejected:')?.trim();
        if (reason === undefined) return;
        run(async () => {
          if (!reason || Array.from(reason).length > 500) throw new Error('Enter a rejection reason of 1 to 500 characters.');
          button.disabled = true;
          try {
            const result = await api('/uploads/' + encodeURIComponent(button.dataset.reject) + '/reject', {
              method: 'POST', body: JSON.stringify({ reason }),
            });
            $('detail').close();
            await refresh();
            const failed = result.notified === false;
            message(failed ? 'Game rejected. The inbox notification could not be sent.' : 'Game rejected and uploader notified.', failed);
          } finally {
            button.disabled = false;
          }
        });
      };
    });
    bindDeleteGame();
    bindBundledDelete();
    document.querySelectorAll('[data-test]').forEach(b=>b.onclick=()=>{const g=state.uploads.find(item=>item.id===b.dataset.test);if(g?.status==='approved'){message('Use Move to Test Lab in Game catalog to test a published game.',true);return;}const params=new URLSearchParams(location.search);params.set('test',b.dataset.test);history.replaceState({},'',location.pathname+'?'+params);$('detail').close?.();navigate('test');});
    if($('search')) $('search').oninput=()=>{$('catalogTable').innerHTML=catalogTable([...state.catalog.map(g=>({...g,policy:state.policies[g.id]||{status:'active'}})),...state.uploads.filter(g=>g.status==='approved').map(g=>({...g,source:'Community',policy:state.policies[g.id]||{status:'active'}}))]);document.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>detail(...b.dataset.detail.split(':')));document.querySelectorAll('[data-policy]').forEach(b=>b.onclick=()=>policy(b.dataset.policy));bindDeleteGame();bindBundledDelete();};
    if($('statusFilter')) $('statusFilter').onchange=()=>$('search').dispatchEvent(new Event('input'));
    if($('peopleSearch')) $('peopleSearch').oninput=e=>{ $('peopleTable').innerHTML=userTable(state.users.filter(u=>[u.email,u.display].join(' ').toLowerCase().includes(e.target.value.toLowerCase()))); document.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>user(b.dataset.user)); };
    bindReports();
    if($('settingsForm')) $('settingsForm').onsubmit=e=>{e.preventDefault();run(async()=>{const f=new FormData(e.target);await api('/admin/settings',{method:'PUT',body:JSON.stringify({...state.settings,siteName:String(f.get('siteName')||''),siteDesc:String(f.get('siteDesc')||''),maintenanceMode:f.has('maintenanceMode')})});await refresh();message('Settings saved.');});};
    if (state.view === 'ready') readyArtFallbacks($('content'));
    document.querySelectorAll('[data-play-ready]').forEach(button => {
      button.onclick = () => run(async () => {
        const game = button.dataset.readySource === 'catalog'
          ? catalogGames().find(item => item.id === button.dataset.playReady && catalogReview(item.id)?.stage === 'ready')
          : state.uploads.find(item => item.id === button.dataset.playReady && item.status === 'ready');
        if (!game) throw new Error('This game is no longer ready to publish. Refresh the page.');
        openReadyPreview(game, button);
      });
    });
    if ($('publishSelected')) $('publishSelected').onclick = () => run(async () => {
      if (publishing) return;
      const selected = [...document.querySelectorAll('.publish-check:checked')]
        .map(input => ({ id: input.value, source: input.dataset.publishSource }));
      if (!selected.length || selected.length > 100) throw new Error('Select between 1 and 100 games.');
      const button = $('publishSelected');
      publishing = true;
      button.disabled = true;
      document.querySelectorAll('.publish-check').forEach(input => { input.disabled = true; });
      try {
        const result = await window.JarcadePublishing.publishSelection({
          selected,
          publishUploads: ids => api('/uploads/publish', { method: 'POST', body: JSON.stringify({ ids }) }),
          publishCatalog: id => changeCatalogReview(id, 'publish'),
        });
        publishing = false;
        await refresh();
        const summary = [`Published ${result.published.length} games to the main platform.`];
        if (result.failed.length) {
          summary.push(`${result.failed.length} could not be published and can be retried.`);
          const firstError = result.failed.find(item => item.error)?.error;
          if (firstError) summary.push(firstError);
          document.querySelectorAll('.publish-check').forEach(input => {
            input.checked = result.failed.some(item => item.id === input.value && item.source === input.dataset.publishSource);
          });
        }
        if (result.notificationFailed) summary.push(`${result.notificationFailed} email or inbox notifications could not be sent.`);
        message(summary.join(' '), Boolean(result.failed.length || result.notificationFailed));
      } finally {
        publishing = false;
        button.disabled = false;
        const current = $('publishSelected');
        if (current) current.disabled = false;
        document.querySelectorAll('.publish-check').forEach(input => { input.disabled = false; });
      }
    });
    bindTestGames();
    bindTestUploads();
    bindTestReports();
  }
  document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view));$('refresh').onclick=()=>run(async()=>{await refresh(); if(state.view==='test') await loadRepoTests();});$('menuToggle').onclick=()=>document.querySelector('.rail').classList.toggle('open');$('closeDetail').onclick=()=>$('detail').close();
  window.addEventListener('focus', () => {
    if (state.role === 'super_admin' && state.view === 'reports') run(refreshReports);
  });
  async function boot() {
    const gate = $('gate');
    try {
      if (!token()) throw new Error('Sign in to Jarcade before opening the control room.');
      await window.JarcadeAuth?.selectHealthyApi?.();
      const info = await api('/admin/me');
      state.role = info.role;
      $('roleLabel').textContent = info.role === 'super_admin' ? 'SUPER ADMIN' : 'ADMIN · TESTING';
      document.querySelectorAll('.super-only').forEach(node => node.hidden = info.role !== 'super_admin');

      const params = new URLSearchParams(location.search);
      const initial = params.get('view');
      $('gateStatus').textContent = initial === 'test' ? 'Loading Test Lab…' : 'Loading the control room…';
      await refresh();
      if (initial && Object.hasOwn(labels, initial)) navigate(initial);
      gate.hidden = true;
      $('app').hidden = false;
      if (params.has('playReport') && state.role === 'super_admin') await run(() => playReport(params.get('playReport')));
    } catch (error) {
      gate.classList.remove('gate--loading');
      gate.innerHTML = '<h1>Control room unavailable</h1><p>' + escape(error.message) +
        '</p><a class="btn" href="../login.html?redirect=admin">Sign in to Jarcade</a>';
    }
  }
  boot();
})();
