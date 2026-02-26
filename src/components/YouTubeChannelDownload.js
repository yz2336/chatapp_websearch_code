import { useState, useMemo } from 'react';
import './Chat.css';

const API = process.env.REACT_APP_API_URL || '';

export default function YouTubeChannelDownload({ user }) {
  const [channelUrl, setChannelUrl] = useState('https://www.youtube.com/@veritasium');
  const [maxVideos, setMaxVideos] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [downloadUrl, setDownloadUrl] = useState(null);

  const prettyJson = useMemo(
    () => (data ? JSON.stringify(data, null, 2) : ''),
    [data]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setData(null);
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }
    const n = Number(maxVideos) || 10;
    const safeN = Math.min(100, Math.max(1, Math.floor(n)));
    setMaxVideos(safeN);
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/youtube/channel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelUrl, maxVideos: safeN }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || res.statusText);
      }
      setData(json);
      const blob = new Blob([JSON.stringify(json, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
    } catch (err) {
      setError(err.message || 'Failed to download channel data');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadClick = () => {
    if (!downloadUrl || !data) return;
    const a = document.createElement('a');
    const safeHandle = data.channel?.handle?.replace(/^@/, '') || 'channel';
    a.href = downloadUrl;
    a.download = `${safeHandle}-channel-videos.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="chat-layout">
      <aside className="chat-sidebar">
        <div className="sidebar-top">
          <h1 className="sidebar-title">YouTube Tools</h1>
        </div>
        <div className="sidebar-sessions sidebar-sessions-empty">
          <p>Signed in as</p>
          <p className="sidebar-username">
            {user.firstName || user.lastName
              ? `${user.firstName} ${user.lastName}`.trim()
              : user.username}
          </p>
        </div>
      </aside>
      <div className="chat-main">
        <header className="chat-header">
          <h2 className="chat-header-title">YouTube Channel Download</h2>
          <p className="chat-header-subtitle">
            Fetch structured JSON for a channel&apos;s recent videos to use in chat
            analysis tools.
          </p>
        </header>
        <div className="chat-messages youtube-download-pane">
          <form className="yt-download-form" onSubmit={handleSubmit}>
            <label className="yt-field">
              <span className="yt-label">Channel URL</span>
              <input
                type="url"
                value={channelUrl}
                onChange={(e) => setChannelUrl(e.target.value)}
                required
                placeholder="https://www.youtube.com/@channelhandle"
              />
            </label>
            <label className="yt-field yt-field-inline">
              <span className="yt-label">Max videos (1–100)</span>
              <input
                type="number"
                min={1}
                max={100}
                value={maxVideos}
                onChange={(e) => setMaxVideos(e.target.value)}
                required
              />
            </label>
            <button type="submit" className="yt-download-btn" disabled={loading}>
              {loading ? 'Downloading…' : 'Download Channel Data'}
            </button>
          </form>

          {loading && (
            <div className="yt-progress">
              <div className="yt-progress-bar">
                <div className="yt-progress-fill" />
              </div>
              <p className="yt-progress-text">
                Fetching videos, statistics, and transcripts… this can take a few
                seconds.
              </p>
            </div>
          )}

          {error && <p className="auth-error" style={{ marginTop: '1rem' }}>{error}</p>}

          {data && (
            <div className="yt-result">
              <div className="yt-result-header">
                <div>
                  <h3>{data.channel?.title || 'Channel'}</h3>
                  <p className="yt-result-sub">
                    {data.videoCount} videos · handle {data.channel?.handle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadClick}
                  className="yt-json-download-btn"
                >
                  ⬇ Download JSON
                </button>
              </div>
              <pre className="yt-json-preview">
{prettyJson}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

