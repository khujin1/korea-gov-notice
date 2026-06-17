/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';

// Load environment variables
dotenv.config();

import { readDb, writeDb, addLog } from './src/server/db';
import { runCrawlJob, summarizeWithAI } from './src/server/crawler';
import { sendNotification } from './src/server/notifier';
import { DatabaseSchema, NoticeSource, NotificationSettings, AppConfig } from './src/types';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Core Scheduler state
let schedulerInterval: NodeJS.Timeout | null = null;

function startBackgroundScheduler(minutes: number) {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
  }
  const ms = minutes * 60 * 1000;
  console.log(`Starting background crawler scheduler. Interval: ${minutes} minutes (${ms} ms)`);
  schedulerInterval = setInterval(async () => {
    try {
      console.log('Running scheduled crawl job...');
      await runCrawlJob();
    } catch (e: any) {
      console.error('Scheduled crawl job failed:', e);
      addLog('system', 'error', `자동 모니터링 크롤링 오류: ${e.message}`);
    }
  }, ms);
}

// ----------------------------------------------------
// API ENDPOINTS (Must be registered FIRST)
// ----------------------------------------------------

// Get complete database schema (settings, logs, notices, sources, configs)
app.get('/api/db', (req, res) => {
  try {
    const db = readDb();
    res.json(db);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Update notification channel configurations
app.post('/api/settings', (req, res) => {
  try {
    const settings = req.body as NotificationSettings;
    const db = readDb();
    db.settings = { ...db.settings, ...settings };
    writeDb(db);
    addLog('system', 'info', '알림 채널 설정이 업데이트되었습니다.');
    res.json({ success: true, settings: db.settings });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Update monitoring app config (intervals, toggle schedulers)
app.post('/api/config', (req, res) => {
  try {
    const appConfig = req.body as AppConfig;
    const db = readDb();
    db.config = { ...db.config, ...appConfig };
    writeDb(db);
    
    // Toggle scheduler on the server dynamically
    if (db.config.autoFetchEnabled) {
      startBackgroundScheduler(db.config.intervalMinutes);
      addLog('system', 'info', `자동 모니터링 활성화됨 (주기: ${db.config.intervalMinutes}분)`);
    } else {
      if (schedulerInterval) {
        clearInterval(schedulerInterval);
        schedulerInterval = null;
      }
      addLog('system', 'warning', '자동 모니터링이 중지되었습니다.');
    }
    
    res.json({ success: true, config: db.config });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Manage (add/edit/delete) crawler Notice Sources
app.post('/api/sources', (req, res) => {
  try {
    const source = req.body as NoticeSource;
    const db = readDb();
    
    const index = db.sources.findIndex(s => s.id === source.id);
    if (index >= 0) {
      // Edit
      db.sources[index] = { ...db.sources[index], ...source };
      addLog('system', 'info', `모니터링 대상을 수정했습니다: ${source.name}`);
    } else {
      // Add
      db.sources.push(source);
      addLog('system', 'info', `신규 모니터링 대상을 추가했습니다: ${source.name}`);
    }
    writeDb(db);
    res.json({ success: true, sources: db.sources });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Delete a source
app.delete('/api/sources/:id', (req, res) => {
  try {
    const { id } = req.params;
    const db = readDb();
    const sourceToDelete = db.sources.find(s => s.id === id);
    if (sourceToDelete) {
      db.sources = db.sources.filter(s => s.id !== id);
      addLog('system', 'warning', `모니터링 대상을 제거했습니다: ${sourceToDelete.name}`);
      writeDb(db);
      res.json({ success: true, sources: db.sources });
    } else {
      res.status(444).json({ error: 'Source not found' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Toggle notice source enabled status easily
app.post('/api/sources/toggle', (req, res) => {
  try {
    const { id, enabled } = req.body;
    const db = readDb();
    const source = db.sources.find(s => s.id === id);
    if (source) {
      source.enabled = enabled;
      addLog('system', 'info', `모집 채널 [${source.name}]을(를) ${enabled ? '활성화' : '비활성화'} 처리했습니다.`);
      writeDb(db);
      res.json({ success: true, sources: db.sources });
    } else {
      res.status(404).json({ error: 'Source not found' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Mark notices read/unread
app.post('/api/notices/read', (req, res) => {
  try {
    const { id, readAll } = req.body;
    const db = readDb();
    
    if (readAll) {
      db.notices.forEach(n => { n.isRead = true; });
      addLog('system', 'info', '모든 알림을 읽음으로 표시했습니다.');
    } else if (id) {
      const notice = db.notices.find(n => n.id === id);
      if (notice) {
        notice.isRead = true;
      }
    }
    writeDb(db);
    res.json({ success: true, notices: db.notices });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Trigger crawler fetch manually immediately
app.post('/api/fetch', async (req, res) => {
  try {
    addLog('system', 'info', '사용자 트리거로 수동 크롤링 수집을 강제 시작합니다.');
    const result = await runCrawlJob();
    res.json({ success: true, ...result });
  } catch (error: any) {
    addLog('system', 'error', `수동 수집 오류: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

// Get AI explanation/summary using Gemini
app.post('/api/notices/summarize', async (req, res) => {
  try {
    const { id } = req.body;
    const db = readDb();
    const notice = db.notices.find(n => n.id === id);
    
    if (!notice) {
      return res.status(404).json({ error: 'Notice not found' });
    }

    if (notice.aiSummary) {
      return res.json({ success: true, summary: notice.aiSummary });
    }

    // Call summarize helper
    const summary = await summarizeWithAI(notice.title, notice.description || '');
    
    // Save to DB
    notice.aiSummary = summary;
    writeDb(db);

    res.json({ success: true, summary });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Resend notification manually (for testing or re-routing)
app.post('/api/notices/notify', async (req, res) => {
  try {
    const { id } = req.body;
    const db = readDb();
    const notice = db.notices.find(n => n.id === id);
    if (!notice) {
      return res.status(404).json({ error: 'Notice not found' });
    }

    addLog('notification', 'info', `공지사항 [${notice.title.substring(0, 20)}...] 채널 수동 재발송 시도.`);
    await sendNotification(notice, db.settings);
    
    notice.isNotificationSent = true;
    writeDb(db);
    
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get Telegram updates to discover Chat IDs
app.post('/api/telegram/get-updates', async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ error: 'Telegram Bot Token이 제공되지 않았습니다.' });
    }
    const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=20`);
    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: `Telegram Error: ${errText}` });
    }
    const data = await response.json();
    if (!data.ok) {
      return res.status(400).json({ error: data.description || 'API call failed' });
    }

    const updates = data.result || [];
    const interactions = updates.map((u: any) => {
      const msg = u.message || u.edited_message || u.channel_post || u.callback_query?.message;
      if (!msg) return null;
      const chat = msg.chat;
      const from = msg.from;
      return {
        updateId: u.update_id,
        chatId: chat?.id,
        chatTitle: chat?.title || '',
        chatType: chat?.type || '',
        firstName: from?.first_name || '',
        lastName: from?.last_name || '',
        username: from?.username || '',
        text: msg.text || '',
        date: msg.date
      };
    }).filter(Boolean);

    // Group or filter unique chatIds to make it easy for users to pick theirs
    const uniqueChats: any[] = [];
    const seen = new Set();
    // Read list backwards to get the most recent messages first
    for (let i = interactions.length - 1; i >= 0; i--) {
      const item = interactions[i];
      if (!item || seen.has(item.chatId)) continue;
      seen.add(item.chatId);
      uniqueChats.push(item);
    }

    res.json({ success: true, chats: uniqueChats });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get sent simulation emails
app.get('/api/emails', (req, res) => {
  try {
    const db = readDb();
    res.json(db.sentEmails || []);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Clear sent emails
app.delete('/api/emails', (req, res) => {
  try {
    const db = readDb();
    db.sentEmails = [];
    writeDb(db);
    res.json({ success: true, emails: [] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ----------------------------------------------------
// VITE OR STATIC FILE SERVING
// ----------------------------------------------------

async function startServer() {
  const distPath = path.join(process.cwd(), 'dist');
  const isProduction = process.env.NODE_ENV === 'production' || fs.existsSync(path.join(distPath, 'index.html'));

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Pre-seed and initial scheduler start
  const db = readDb();
  if (db.config.autoFetchEnabled) {
    startBackgroundScheduler(db.config.intervalMinutes);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Korea Portal Notice Service] running on http://localhost:${PORT}`);
  });
}

startServer();
