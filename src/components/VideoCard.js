export default function VideoCard({ title, description, thumbnail, url }) {
  const handleClick = () => {
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="video-card" onClick={handleClick} role="button" tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && handleClick()}
    >
      {thumbnail && (
        <div className="video-card-thumb-wrap">
          <img src={thumbnail} alt={title || 'YouTube video'} className="video-card-thumb" />
        </div>
      )}
      <div className="video-card-body">
        <div className="video-card-title">{title || 'YouTube video'}</div>
        {description && (
          <div className="video-card-desc">
            {String(description).slice(0, 140)}
            {String(description).length > 140 ? '…' : ''}
          </div>
        )}
        <div className="video-card-cta">Open on YouTube ↗</div>
      </div>
    </div>
  );
}

