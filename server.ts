import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractSpotifySongToFourTracks } from './server/spotifyExtractor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.post('/api/spotify/extract', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        spotifyUrl?: unknown;
        segmentBars?: unknown;
        segmentsCount?: unknown;
      };

      const spotifyUrl = typeof body.spotifyUrl === 'string' ? body.spotifyUrl : '';
      if (!spotifyUrl.trim()) {
        res.status(400).json({ error: 'Please provide a Spotify track link.' });
        return;
      }

      const segmentBars =
        typeof body.segmentBars === 'number' ? body.segmentBars : 4;
      const segmentsCount: number | 'auto' =
        body.segmentsCount === 'auto'
          ? 'auto'
          : typeof body.segmentsCount === 'number' && Number.isFinite(body.segmentsCount)
            ? Math.max(1, Math.round(body.segmentsCount))
            : 2;

      const result = await extractSpotifySongToFourTracks({
        spotifyUrl,
        segmentBars,
        segmentsCount,
      });

      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to extract tracks from Spotify link.';
      const status =
        message.includes('valid Spotify') || message.includes('Spotify track ID')
          ? 400
          : 500;
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`StooperLooper server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
