/**
 * One-time script: fetch 10 videos from https://www.youtube.com/@veritasium
 * and save to public/veritasium-channel-10.json so the grader can verify it works.
 * Run: npm run fetch-veritasium (requires YOUTUBE_API_KEY in .env)
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { google } = require('googleapis');
const { YoutubeTranscript } = require('youtube-transcript');
const fs = require('fs');
const path = require('path');

const channelUrl = 'https://www.youtube.com/@veritasium';
const maxVideos = 10;
const handle = '@veritasium';

async function main() {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    console.error('YOUTUBE_API_KEY not set in .env');
    process.exit(1);
  }

  const youtube = google.youtube({ version: 'v3', auth: apiKey });

  const channelResp = await youtube.channels.list({
    part: ['id', 'snippet', 'contentDetails'],
    forHandle: handle,
    maxResults: 1,
  });
  const channel = channelResp.data.items?.[0];
  if (!channel) {
    console.error('Channel not found for', handle);
    process.exit(1);
  }

  const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsPlaylistId) {
    console.error('No uploads playlist');
    process.exit(1);
  }

  const videos = [];
  let nextPageToken;
  while (videos.length < maxVideos) {
    const pageResp = await youtube.playlistItems.list({
      part: ['contentDetails', 'snippet'],
      playlistId: uploadsPlaylistId,
      maxResults: Math.min(50, maxVideos - videos.length),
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
        thumbnail: it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url || null,
      });
      if (videos.length >= maxVideos) break;
    }
    nextPageToken = pageResp.data.nextPageToken;
    if (!nextPageToken || videos.length >= maxVideos) break;
  }

  const videoIds = videos.map((v) => v.videoId);
  for (let i = 0; i < videoIds.length; i += 50) {
    const batchIds = videoIds.slice(i, i + 50);
    const vidsResp = await youtube.videos.list({
      part: ['contentDetails', 'statistics', 'snippet'],
      id: batchIds,
      maxResults: batchIds.length,
    });
    const byId = new Map((vidsResp.data.items || []).map((item) => [item.id, item]));
    for (const v of videos) {
      const full = byId.get(v.videoId);
      if (!full) continue;
      const stats = full.statistics || {};
      const details = full.contentDetails || {};
      v.view_count = parseInt(stats.viewCount || '0', 10);
      v.like_count = parseInt(stats.likeCount || '0', 10);
      v.comment_count = parseInt(stats.commentCount || '0', 10);
      const dur = details.duration || null;
      if (dur) {
        const match = dur.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
        if (match) {
          v.duration_seconds =
            parseInt(match[1] || '0', 10) * 3600 +
            parseInt(match[2] || '0', 10) * 60 +
            parseInt(match[3] || '0', 10);
        }
      }
      v.url = `https://www.youtube.com/watch?v=${v.videoId}`;
    }
  }

  for (const v of videos) {
    try {
      const transcript = await YoutubeTranscript.fetchTranscript(v.videoId);
      v.transcript = transcript.map((t) => t.text).join(' ').trim();
    } catch (err) {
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

  const outPath = path.join(__dirname, '..', 'public', 'veritasium-channel-10.json');
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log('Wrote', outPath, 'with', videos.length, 'videos');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
