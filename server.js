const express = require('express');
const path = require('path');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = '0.0.0.0';

app.disable('x-powered-by');

app.get(['/healthz', '/health'], (req, res) => {
  res.status(200).json({ ok: true });
});

const BLOCKED_BASENAMES = new Set([
  'server.js',
  'package.json',
  'package-lock.json',
  'bun.lock',
  'metadata.json'
]);

app.use((req, res, next) => {
  let decoded = '';
  try {
    decoded = decodeURIComponent(req.path || '/');
  } catch (e) {
    return res.status(400).sendFile(path.join(__dirname, '404.html'));
  }
  const normalized = path.posix.normalize(decoded);
  const segments = normalized.split('/').filter(Boolean);
  const base = segments.length ? segments[segments.length - 1].toLowerCase() : '';
  const hasDotSegment = segments.some(seg => seg.startsWith('.'));
  const hasBlockedDir = segments.some(seg => seg.toLowerCase() === 'node_modules');

  if (
    hasDotSegment ||
    hasBlockedDir ||
    BLOCKED_BASENAMES.has(base) ||
    base.startsWith('.env') ||
    base.endsWith('.md') ||
    base.endsWith('.ts')
  ) {
    return res.status(404).sendFile(path.join(__dirname, '404.html'));
  }
  return next();
});

app.use(express.static(__dirname, {
  dotfiles: 'deny',
  setHeaders(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const base = path.basename(filePath).toLowerCase();
    if (ext === '.html' || ext === '.js' || ext === '.css' || base === 'sw.js' || ext === '.webmanifest') {
      res.setHeader('Cache-Control', 'no-cache');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
  }
}));

app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, '404.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`TradeVault server listening at http://${HOST}:${PORT}`);
});
