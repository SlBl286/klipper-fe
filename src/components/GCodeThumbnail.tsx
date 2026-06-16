import React, { useState, useEffect } from 'react';
import { moonraker } from '../services/moonraker';

// Global cache for metadata promises and results to avoid duplicate network fetches
const metadataPromises = new Map<string, Promise<any>>();
const metadataCache = new Map<string, any>();

export const getCachedMetadata = (filename: string): Promise<any> => {
  if (metadataCache.has(filename)) {
    return Promise.resolve(metadataCache.get(filename));
  }
  if (metadataPromises.has(filename)) {
    return metadataPromises.get(filename)!;
  }
  const promise = moonraker.getGCodeMetadata(filename)
    .then((metadata) => {
      metadataCache.set(filename, metadata);
      metadataPromises.delete(filename);
      return metadata;
    })
    .catch((err) => {
      metadataPromises.delete(filename);
      throw err;
    });
  metadataPromises.set(filename, promise);
  return promise;
};

// Reusable clean SVG Placeholder for Gcode files without thumbnails
export const GCodePlaceholder: React.FC<{ size: number }> = ({ size }) => (
  <svg 
    width={size} 
    height={size} 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="1.5" 
    strokeLinecap="round" 
    strokeLinejoin="round"
    style={{
      color: 'rgba(255, 255, 255, 0.3)',
      background: 'rgba(255, 255, 255, 0.02)',
      border: '1px solid rgba(255, 255, 255, 0.05)',
      borderRadius: 'var(--radius-sm, 4px)',
      padding: '4px',
      boxSizing: 'border-box',
      display: 'block'
    }}
  >
    <path d="M12 2L2 7l10 5 10-5-10-5z" />
    <path d="M2 17l10 5 10-5" />
    <path d="M2 12l10 5 10-5" />
    <path d="M2 7v10" />
    <path d="M12 12v10" />
    <path d="M22 7v10" />
  </svg>
);

interface GCodeThumbnailProps {
  filename: string;
  size?: number;
  onClick?: (metadata: any) => void;
  style?: React.CSSProperties;
}

export const GCodeThumbnail: React.FC<GCodeThumbnailProps> = ({ 
  filename, 
  size = 40, 
  onClick, 
  style 
}) => {
  const [loading, setLoading] = useState(true);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<any>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!filename) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(false);
    setThumbnailUrl(null);

    getCachedMetadata(filename)
      .then((meta) => {
        setMetadata(meta);
        if (meta && Array.isArray(meta.thumbnails) && meta.thumbnails.length > 0) {
          // Sort thumbnails by size ascending to find a good fit
          const sorted = [...meta.thumbnails].sort((a, b) => a.width - b.width);
          
          // Find the smallest thumbnail that is larger or equal to our target size
          let bestThumb = sorted.find(t => t.width >= size);
          if (!bestThumb) {
            // Fallback to the largest available
            bestThumb = sorted[sorted.length - 1];
          }

          if (bestThumb && bestThumb.relative_path) {
            // Reconstruct the correct path: handle subdirectories in the filename
            let dir = '';
            const lastSlash = filename.lastIndexOf('/');
            if (lastSlash !== -1) {
              dir = filename.substring(0, lastSlash + 1); // e.g. "subdir/"
            }
            const fullRelativePath = dir + bestThumb.relative_path;

            // Format host to HTTP URL
            const host = moonraker.getHost();
            if (host) {
              const cleanHost = host.replace(/^ws/, 'http').replace('/websocket', '');
              const baseUrl = cleanHost.startsWith('http') ? cleanHost : `http://${cleanHost}`;
              setThumbnailUrl(`${baseUrl}/server/files/gcodes/${fullRelativePath}`);
            }
          }
        }
      })
      .catch((err) => {
        console.warn(`Could not load G-code metadata for ${filename}:`, err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [filename, size]);

  const handleImageError = () => {
    setLoadError(true);
  };

  const isClickable = !!onClick && metadata;

  const containerStyle: React.CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    cursor: isClickable ? 'pointer' : 'default',
    borderRadius: 'var(--radius-sm, 4px)',
    overflow: 'hidden',
    ...style
  };

  if (loading) {
    return (
      <div style={containerStyle}>
        <div 
          style={{
            width: '60%',
            height: '60%',
            border: '2px solid rgba(255, 255, 255, 0.1)',
            borderTopColor: 'var(--accent-blue-light, #38bdf8)',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }}
        />
        {/* Inject dynamic CSS animation for spin if not already defined */}
        <style dangerouslySetInnerHTML={{__html: `
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}} />
      </div>
    );
  }

  if (thumbnailUrl && !loadError) {
    return (
      <div 
        style={containerStyle} 
        onClick={() => isClickable && onClick(metadata)}
        title={isClickable ? 'Click to view print details' : undefined}
      >
        <img 
          src={thumbnailUrl} 
          alt={filename} 
          onError={handleImageError}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            borderRadius: 'var(--radius-sm, 4px)',
            transition: 'transform 0.2s',
          }}
          onMouseEnter={(e) => {
            if (isClickable) e.currentTarget.style.transform = 'scale(1.08)';
          }}
          onMouseLeave={(e) => {
            if (isClickable) e.currentTarget.style.transform = 'scale(1)';
          }}
        />
      </div>
    );
  }

  return (
    <div 
      style={containerStyle} 
      onClick={() => isClickable && onClick(metadata)}
      title={isClickable ? 'Click to view print details' : undefined}
    >
      <GCodePlaceholder size={size} />
    </div>
  );
};
