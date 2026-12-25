const fs = require('fs');
const path = require('path');
const https = require('https');

const API_BASE = 'https://api.modrinth.com/v2';

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'FrostLauncher/1.0.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(fetchJson(res.headers.location));
      }
      if (res.statusCode !== 200) {
        return reject(new Error('HTTP ' + res.statusCode + ' for ' + url));
      }
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (err) {
          reject(err);
        }
      });
    }).on('error', reject);
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const file = fs.createWriteStream(destPath);
    https.get(url, { headers: { 'User-Agent': 'FrostLauncher/1.0.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        try { fs.unlinkSync(destPath); } catch {}
        return resolve(downloadFile(res.headers.location, destPath));
      }
      if (res.statusCode !== 200) {
        file.close();
        try { fs.unlinkSync(destPath); } catch {}
        return reject(new Error('Download failed: HTTP ' + res.statusCode));
      }
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve(destPath)));
    }).on('error', (err) => {
      file.close();
      try { fs.unlinkSync(destPath); } catch {}
      reject(err);
    });
  });
}

async function resolveAndDownloadMod(modsDir, slugOrId, mcVersion, loader, autoDeps, seen, isDependency, onLog) {
  if (seen.has(slugOrId)) return [];
  seen.add(slugOrId);

  const loadersParam = loader && loader !== 'vanilla'
    ? '&loaders=' + encodeURIComponent(JSON.stringify([loader]))
    : '';
  const versionsParam = 'game_versions=' + encodeURIComponent(JSON.stringify([mcVersion]));
  const versions = await fetchJson(API_BASE + '/project/' + encodeURIComponent(slugOrId) + '/version?' + versionsParam + loadersParam);

  if (!Array.isArray(versions) || versions.length === 0) {
    onLog('WARN', 'Modrinth', slugOrId + ' (' + loader + ' ' + mcVersion + ') not found');
    return [];
  }

  const best = versions[0];
  const file = best.files.find((f) => f.primary) || best.files[0];
  if (!file) return [];

  const installed = [];
  if (autoDeps && Array.isArray(best.dependencies)) {
    for (const dep of best.dependencies) {
      if (dep.dependency_type === 'required' && dep.project_id) {
        const sub = await resolveAndDownloadMod(modsDir, dep.project_id, mcVersion, loader, true, seen, true, onLog);
        installed.push(...sub);
      }
    }
  }

  const destPath = path.join(modsDir, file.filename);
  if (!fs.existsSync(destPath)) {
    onLog('FROST', 'Modrinth', 'Downloading: ' + file.filename);
    await downloadFile(file.url, destPath);
  }
  installed.push({
    name: best.name || slugOrId,
    slug: slugOrId,
    filename: file.filename,
    isDependency: Boolean(isDependency),
  });
  return installed;
}

module.exports = { resolveAndDownloadMod };
