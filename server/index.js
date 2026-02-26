require('dotenv').config();
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const { google } = require('googleapis');
const { YoutubeTranscript } = require('youtube-transcript');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const URI = process.env.REACT_APP_MONGODB_URI || process.env.MONGODB_URI || process.env.REACT_APP_MONGO_URI;
const DB = 'chatapp';

let db;

function requireDb(req, res, next) {
  if (!db) {
    return res.status(503).json({ error: 'Database not connected. Set REACT_APP_MONGODB_URI or MONGODB_URI in .env (see .env.example).' });
  }
  next();
}

async function connect() {
  if (!URI || typeof URI !== 'string' || !URI.startsWith('mongodb')) {
    console.warn('MongoDB URI missing or invalid. API will return 503 until you set REACT_APP_MONGODB_URI or MONGODB_URI in .env');
    return;
  }
  try {
    const client = await MongoClient.connect(URI);
    db = client.db(DB);
    console.log('MongoDB connected');
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
  }
}

app.get('/', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;padding:2rem;background:#00356b;color:white;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0">
        <div style="text-align:center">
          <h1>Chat API Server</h1>
          <p>Backend is running. Use the React app at <a href="http://localhost:3002" style="color:#ffd700">localhost:3002</a></p>
          <p><a href="/api/status" style="color:#ffd700">Check DB status</a></p>
        </div>
      </body>
    </html>
  `);
});

app.get('/api/status', requireDb, async (req, res) => {
  try {
    const usersCount = await db.collection('users').countDocuments();
    const sessionsCount = await db.collection('sessions').countDocuments();
    res.json({ usersCount, sessionsCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Users ────────────────────────────────────────────────────────────────────

app.post('/api/users', requireDb, async (req, res) => {
  try {
    const { username, password, email, firstName, lastName } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = String(username).trim().toLowerCase();
    const existing = await db.collection('users').findOne({ username: name });
    if (existing) return res.status(400).json({ error: 'Username already exists' });
    const hashed = await bcrypt.hash(password, 10);
    await db.collection('users').insertOne({
      username: name,
      password: hashed,
      email: email ? String(email).trim().toLowerCase() : null,
      firstName: firstName ? String(firstName).trim() : null,
      lastName: lastName ? String(lastName).trim() : null,
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users/login', requireDb, async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = username.trim().toLowerCase();
    const user = await db.collection('users').findOne({ username: name });
    if (!user) return res.status(401).json({ error: 'User not found' });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid password' });
    res.json({
      ok: true,
      username: name,
      firstName: user.firstName || null,
      lastName: user.lastName || null,
      email: user.email || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── YouTube channel download ─────────────────────────────────────────────────

app.post('/api/youtube/channel', async (req, res) => {
  try {
    const { channelUrl, maxVideos } = req.body || {};
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
      return res
        .status(503)
        .json({ error: 'YOUTUBE_API_KEY not set in environment. See .env.example.' });
    }
    if (!channelUrl || typeof channelUrl !== 'string') {
      return res.status(400).json({ error: 'channelUrl is required' });
    }
    const limit =
      typeof maxVideos === 'number'
        ? Math.max(1, Math.min(100, Math.floor(maxVideos)))
        : 10;

    const youtube = google.youtube({ version: 'v3', auth: apiKey });

    // Extract handle (e.g. "@veritasium") from common channel URL formats
    const handleMatch = channelUrl.match(/@[^/]+/);
    if (!handleMatch) {
      return res.status(400).json({
        error:
          'Unable to parse channel handle from URL. Use a URL like https://www.youtube.com/@channelhandle',
      });
    }
    const handle = handleMatch[0];

    // Look up channel and uploads playlist
    const channelResp = await youtube.channels.list({
      part: ['id', 'snippet', 'contentDetails'],
      forHandle: handle,
      maxResults: 1,
    });
    const channel = channelResp.data.items?.[0];
    if (!channel) {
      return res.status(404).json({ error: 'Channel not found for handle ' + handle });
    }

    const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsPlaylistId) {
      return res
        .status(500)
        .json({ error: 'No uploads playlist found for this channel.' });
    }

    // Page through playlistItems until we have limit videos
    const videos = [];
    let nextPageToken = undefined;
    while (videos.length < limit) {
      const remaining = limit - videos.length;
      const pageResp = await youtube.playlistItems.list({
        part: ['contentDetails', 'snippet'],
        playlistId: uploadsPlaylistId,
        maxResults: Math.min(50, remaining),
        pageToken: nextPageToken,
      });
      const items = pageResp.data.items || [];
      for (const it of items) {
        const vid = it.contentDetails?.videoId;
        if (!vid) continue;
        videos.push({
          videoId: vid,
          title: it.snippet?.title || '',
          description: it.snippet?.description || '',
          publishedAt: it.contentDetails?.videoPublishedAt || it.snippet?.publishedAt || null,
          thumbnail:
            it.snippet?.thumbnails?.medium?.url ||
            it.snippet?.thumbnails?.default?.url ||
            null,
        });
        if (videos.length >= limit) break;
      }
      nextPageToken = pageResp.data.nextPageToken;
      if (!nextPageToken || videos.length >= limit) break;
    }

    const videoIds = videos.map((v) => v.videoId);
    if (videoIds.length === 0) {
      return res.status(500).json({ error: 'No videos found for this channel.' });
    }

    // Fetch statistics & duration in batches of 50
    for (let i = 0; i < videoIds.length; i += 50) {
      const batchIds = videoIds.slice(i, i + 50);
      const vidsResp = await youtube.videos.list({
        part: ['contentDetails', 'statistics', 'snippet'],
        id: batchIds,
        maxResults: batchIds.length,
      });
      const byId = new Map(
        (vidsResp.data.items || []).map((item) => [item.id, item])
      );
      for (const v of videos) {
        const full = byId.get(v.videoId);
        if (!full) continue;
        const stats = full.statistics || {};
        const details = full.contentDetails || {};
        v.view_count = parseInt(stats.viewCount || '0', 10);
        v.like_count = parseInt(stats.likeCount || '0', 10);
        v.comment_count = parseInt(stats.commentCount || '0', 10);
        // ISO 8601 duration to seconds
        const dur = details.duration || null;
        if (dur) {
          const match = dur.match(
            /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i
          );
          if (match) {
            const hours = parseInt(match[1] || '0', 10);
            const mins = parseInt(match[2] || '0', 10);
            const secs = parseInt(match[3] || '0', 10);
            v.duration_seconds = hours * 3600 + mins * 60 + secs;
          }
        }
        v.url = `https://www.youtube.com/watch?v=${v.videoId}`;
      }
    }

    // Fetch transcripts (best-effort, may fail)
    for (const v of videos) {
      try {
        const transcript = await YoutubeTranscript.fetchTranscript(v.videoId);
        v.transcript = transcript
          .map((t) => t.text)
          .join(' ')
          .trim();
      } catch (err) {
        console.warn('Transcript fetch failed for', v.videoId, err.message);
        v.transcript = null;
      }
    }

    const payload = {
      channel: {
        id: channel.id,
        title: channel.snippet?.title || '',
        description: channel.snippet?.description || '',
        url: `https://www.youtube.com/channel/${channel.id}`,
        handle,
      },
      fetchedAt: new Date().toISOString(),
      videoCount: videos.length,
      videos,
    };

    res.json(payload);
  } catch (err) {
    console.error('YouTube channel download failed:', err);
    res.status(500).json({ error: err.message || 'YouTube channel download failed' });
  }
});

// ── Sessions ─────────────────────────────────────────────────────────────────

app.get('/api/sessions', requireDb, async (req, res) => {
  try {
    const { username } = req.query;
    if (!username) return res.status(400).json({ error: 'username required' });
    const sessions = await db
      .collection('sessions')
      .find({ username })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(
      sessions.map((s) => ({
        id: s._id.toString(),
        agent: s.agent || null,
        title: s.title || null,
        createdAt: s.createdAt,
        messageCount: (s.messages || []).length,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions', requireDb, async (req, res) => {
  try {
    const { username, agent } = req.body;
    if (!username) return res.status(400).json({ error: 'username required' });
    const { title } = req.body;
    const result = await db.collection('sessions').insertOne({
      username,
      agent: agent || null,
      title: title || null,
      createdAt: new Date().toISOString(),
      messages: [],
    });
    res.json({ id: result.insertedId.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/sessions/:id', requireDb, async (req, res) => {
  try {
    await db.collection('sessions').deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/sessions/:id/title', requireDb, async (req, res) => {
  try {
    const { title } = req.body;
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { title } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Messages ─────────────────────────────────────────────────────────────────

app.post('/api/messages', requireDb, async (req, res) => {
  try {
    const { session_id, role, content, imageData, charts, toolCalls } = req.body;
    if (!session_id || !role || content === undefined)
      return res.status(400).json({ error: 'session_id, role, content required' });
    const msg = {
      role,
      content,
      timestamp: new Date().toISOString(),
      ...(imageData && {
        imageData: Array.isArray(imageData) ? imageData : [imageData],
      }),
      ...(charts?.length && { charts }),
      ...(toolCalls?.length && { toolCalls }),
    };
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(session_id) },
      { $push: { messages: msg } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/messages', requireDb, async (req, res) => {
  try {
    const { session_id } = req.query;
    if (!session_id) return res.status(400).json({ error: 'session_id required' });
    const doc = await db
      .collection('sessions')
      .findOne({ _id: new ObjectId(session_id) });
    const raw = doc?.messages || [];
    const msgs = raw.map((m, i) => {
      const arr = m.imageData
        ? Array.isArray(m.imageData)
          ? m.imageData
          : [m.imageData]
        : [];
      return {
        id: `${doc._id}-${i}`,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        images: arr.length
          ? arr.map((img) => ({ data: img.data, mimeType: img.mimeType }))
          : undefined,
        charts: m.charts?.length ? m.charts : undefined,
        toolCalls: m.toolCalls?.length ? m.toolCalls : undefined,
      };
    });
    res.json(msgs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;

connect().then(() => {
  app.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
});
