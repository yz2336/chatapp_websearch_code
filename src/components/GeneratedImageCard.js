import { useState } from 'react';

export default function GeneratedImageCard({ baseImageDataUrl, prompt, anchorName }) {
  const [open, setOpen] = useState(false);

  const handleDownload = () => {
    if (!baseImageDataUrl) return;
    const a = document.createElement('a');
    a.href = baseImageDataUrl;
    const safeName = (anchorName || 'generated-image').replace(/\s+/g, '-');
    a.download = `${safeName}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  if (!baseImageDataUrl) return null;

  return (
    <>
      <div className="generated-image-card" onClick={() => setOpen(true)}>
        <img src={baseImageDataUrl} alt={prompt || 'Generated image'} />
        <div className="generated-image-caption">
          <span className="generated-image-title">Generated image</span>
          {prompt && <span className="generated-image-prompt">{prompt}</span>}
        </div>
      </div>
      {open && (
        <div className="lightbox-backdrop" onClick={() => setOpen(false)}>
          <div
            className="lightbox-content"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lightbox-toolbar">
              <span className="lightbox-title">Generated image</span>
              <button type="button" onClick={handleDownload}>
                Download PNG
              </button>
            </div>
            <div className="lightbox-image-wrap">
              <img src={baseImageDataUrl} alt={prompt || 'Generated image'} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

