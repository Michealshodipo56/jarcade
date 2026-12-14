/* Publish a mixed selection of uploads and catalog retests through their existing APIs. */
(() => {
  'use strict';
  async function publishSelection({ selected, publishUploads, publishCatalog }) {
    if (!selected.length || selected.length > 100) throw new Error('Select between 1 and 100 games.');
    if (selected.some(item => !item.id || !['upload', 'catalog'].includes(item.source))) {
      throw new Error('Refresh the page and select the games again.');
    }
    const result = { published: [], failed: [], notificationFailed: 0 };
    const uploads = selected.filter(item => item.source === 'upload');
    if (uploads.length) {
      try {
        const response = await publishUploads(uploads.map(item => item.id));
        const published = new Set((response.published || []).map(item => typeof item === 'string' ? item : item.id));
        for (const item of uploads) {
          (published.has(item.id) ? result.published : result.failed).push(item);
        }
        result.notificationFailed += response.notificationFailed?.length || 0;
      } catch (error) {
        result.failed.push(...uploads.map(item => ({ ...item, error: error.message })));
      }
    }
    // Catalog transitions read current policies; serialize them to avoid stale settings.
    for (const item of selected.filter(item => item.source === 'catalog')) {
      try {
        const response = await publishCatalog(item.id);
        result.published.push(item);
        result.notificationFailed += Number(response.emailFailed) || 0;
      } catch (error) {
        result.failed.push({ ...item, error: error.message });
      }
    }
    return result;
  }
  window.JarcadePublishing = { publishSelection };
})();
