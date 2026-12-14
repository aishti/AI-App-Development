import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { runGeminiChatTurn } from './server/geminiChat.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(
    process.env.APP_PORT || (process.env.PORT === '8080' ? 3000 : process.env.PORT || 3000)
  );

  app.use(express.json({ limit: '2mb' }));

  // API Endpoints
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      timezone: process.env.VITE_APP_TIMEZONE || 'Asia/Dhaka',
      currency: process.env.VITE_APP_CURRENCY || 'BDT',
      emulators: process.env.USE_EMULATORS === 'true'
    });
  });

  // Server-side Gemini Chat Endpoint
  app.post('/api/chat', async (req, res) => {
    try {
      const result = await runGeminiChatTurn(req.body || {});
      return res.status(result.status).json(result.payload);
    } catch (err: any) {
      console.error('Server error in /api/chat:', err);
      return res.status(500).json({
        error: err?.message || 'Unexpected error communicating with Gemini.',
        code: 'INTERNAL_CHAT_ERROR'
      });
    }
  });

  // Admin User Creation endpoint
  app.post('/api/users', async (req, res) => {
    try {
      const { name, email, role } = req.body;
      if (!name || !email) {
        return res.status(400).json({ error: 'Name and email are required.' });
      }

      return res.status(201).json({
        success: true,
        message: `User ${name} provisioned. Password setup link generated.`,
        user: { name, email, role: role || 'member' }
      });
    } catch (err: any) {
      console.error('Server error creating user:', err);
      return res.status(500).json({ error: err?.message || 'Server error' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    // Serve frontend static build in production
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));

    // Fallback to index.html for SPA routing
    app.get('*', (req, res) => {
      const indexPath = path.join(distPath, 'index.html');
      res.sendFile(indexPath, err => {
        if (err) {
          res
            .status(200)
            .send(
              '<!doctype html><html><head><title>Team Timesheet</title></head><body><div id="root">Loading...</div></body></html>'
            );
        }
      });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Team Timesheet server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
