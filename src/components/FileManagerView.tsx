import React, { useState, useEffect } from 'react';
import { moonraker, type GCodeFile, type PrinterStatus } from '../services/moonraker';
import { GCodeThumbnail, getCachedMetadata } from './GCodeThumbnail';

export const FileManagerView: React.FC<{ 
  printerStatus: PrinterStatus;
  showConfirm: (message: string, onConfirm: () => void, isDestructive?: boolean) => void;
}> = ({ printerStatus, showConfirm }) => {
  const [files, setFiles] = useState<GCodeFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedFileMetadata, setSelectedFileMetadata] = useState<{ filename: string; metadata: any } | null>(null);

  // Formatting helpers for Gcode metadata
  const formatDuration = (seconds?: number) => {
    if (!seconds) return 'Unknown';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.round(seconds % 60);
    return [
      h > 0 ? `${h}h` : null,
      m > 0 ? `${m}m` : null,
      h === 0 && m === 0 ? `${s}s` : null
    ].filter(Boolean).join(' ');
  };

  const formatFilament = (mm?: number) => {
    if (!mm) return 'Unknown';
    const meters = mm / 1000;
    return `${meters.toFixed(2)} m`;
  };

  const loadFiles = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const gcodeFiles = await moonraker.getGCodeFiles();
      // Sort by modified date descending
      gcodeFiles.sort((a, b) => b.modified - a.modified);
      setFiles(gcodeFiles);
    } catch (e) {
      setErrorMsg('Failed to load files from Moonraker.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFiles();
  }, []);

  const handlePrint = (filename: string) => {
    showConfirm(`Are you sure you want to start printing "${filename}"?`, async () => {
      try {
        await moonraker.startPrint(filename);
      } catch (e: any) {
        alert(`Failed to start print: ${e.message || JSON.stringify(e)}`);
      }
    });
  };

  const handleDelete = (filename: string) => {
    showConfirm(`Are you sure you want to permanently delete "${filename}"? This action cannot be undone.`, async () => {
      try {
        await moonraker.deleteGCodeFile(filename);
        loadFiles();
      } catch (e: any) {
        alert(`Failed to delete file: ${e.message || JSON.stringify(e)}`);
      }
    }, true);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = event.target.files;
    if (!uploadedFiles || uploadedFiles.length === 0) return;

    setUploading(true);
    try {
      for (let i = 0; i < uploadedFiles.length; i++) {
        await moonraker.uploadGCodeFile(uploadedFiles[i]);
      }
      loadFiles();
    } catch (e: any) {
      alert(`Upload failed: ${e.message || JSON.stringify(e)}`);
    } finally {
      setUploading(false);
      event.target.value = ''; // Reset file input
    }
  };

  // Helper format file size
  const formatBytes = (bytes: number, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // Helper format date
  const formatDate = (timestamp: number) => {
    return new Date(timestamp * 1000).toLocaleString();
  };

  return (
    <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div>
          <h2 style={{ fontSize: '16px', margin: 0, color: '#fff' }}>G-Code Files</h2>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>Upload and manage files stored on Moonraker</p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn" onClick={loadFiles} disabled={loading || uploading}>
            Refresh Files
          </button>
          
          <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
            {uploading ? 'Uploading...' : 'Upload G-Code'}
            <input
              type="file"
              accept=".gcode,.g"
              multiple
              style={{ display: 'none' }}
              onChange={handleFileUpload}
              disabled={uploading}
            />
          </label>
        </div>
      </div>

      {errorMsg && (
        <div style={{ color: 'var(--color-danger)', fontSize: '14px' }}>
          ⚠️ {errorMsg}
        </div>
      )}

      {/* Uploading progress bar indicator */}
      {uploading && (
        <div style={{ width: '100%', padding: '10px 0' }}>
          <div style={{ fontSize: '13px', color: 'var(--accent-blue-light)', marginBottom: '6px' }}>Uploading file(s) to Moonraker...</div>
          <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '2px', overflow: 'hidden' }}>
            <div style={{ width: '100%', height: '100%', background: 'var(--accent-blue)', animation: 'pulse 1.5s infinite ease-in-out' }} />
          </div>
        </div>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table 
          style={{ 
            width: '100%', 
            borderCollapse: 'collapse', 
            textAlign: 'left',
            fontSize: '13px',
          }}
        >
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--color-text-muted)' }}>
              <th style={{ padding: '12px 16px', width: '50px' }}>Preview</th>
              <th style={{ padding: '12px 16px' }}>Name</th>
              <th style={{ padding: '12px 16px' }}>Size</th>
              <th style={{ padding: '12px 16px' }}>Modified</th>
              <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4} style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                  Loading file list...
                </td>
              </tr>
            ) : files.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                  No files found. Upload some Gcode files to start.
                </td>
              </tr>
            ) : (
              files.map((file) => (
                <tr 
                  key={file.filename} 
                  style={{ 
                    borderBottom: '1px solid rgba(255,255,255,0.02)',
                    transition: 'background 0.15s'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.01)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                >
                  <td style={{ padding: '12px 16px', verticalAlign: 'middle' }}>
                    <GCodeThumbnail 
                      filename={file.filename} 
                      size={36} 
                      onClick={(meta) => setSelectedFileMetadata({ filename: file.filename, metadata: meta })}
                    />
                  </td>
                  <td 
                    style={{ 
                      padding: '12px 16px', 
                      fontWeight: '500', 
                      color: '#fff', 
                      wordBreak: 'break-all',
                      cursor: 'pointer',
                      verticalAlign: 'middle'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--accent-blue-light)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = '#fff'; }}
                    onClick={() => {
                      getCachedMetadata(file.filename)
                        .then((meta) => setSelectedFileMetadata({ filename: file.filename, metadata: meta }))
                        .catch(() => setSelectedFileMetadata({ filename: file.filename, metadata: {} }));
                    }}
                  >
                    {file.filename}
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)', verticalAlign: 'middle' }}>{formatBytes(file.size)}</td>
                  <td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', verticalAlign: 'middle' }}>{formatDate(file.modified)}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '8px' }}>
                      <button 
                        className="btn btn-accent" 
                        style={{ padding: '4px 10px', fontSize: '11px' }}
                        onClick={() => handlePrint(file.filename)}
                        disabled={printerStatus.printStats.state === 'printing' || printerStatus.printStats.state === 'paused'}
                        title={printerStatus.printStats.state === 'printing' ? 'Already printing' : 'Start printing file'}
                      >
                        Print
                      </button>
                      <button 
                        className="btn" 
                        style={{ padding: '4px 10px', fontSize: '11px', borderColor: 'rgba(239, 68, 68, 0.2)', color: 'var(--color-danger)' }}
                        onClick={() => handleDelete(file.filename)}
                        disabled={printerStatus.printStats.state === 'printing' && printerStatus.printStats.filename === file.filename}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedFileMetadata && (
        <div 
          className="confirm-overlay" 
          onClick={() => setSelectedFileMetadata(null)}
          style={{ zIndex: 100 }}
        >
          <div 
            className="confirm-card" 
            onClick={(e) => e.stopPropagation()}
            style={{ 
              maxWidth: '520px', 
              width: '90%', 
              background: 'rgba(15, 23, 42, 0.85)', 
              backdropFilter: 'blur(16px)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 'var(--radius-lg, 12px)',
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5), 0 10px 10px -5px rgba(0,0,0,0.5)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              padding: '24px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', color: '#fff', wordBreak: 'break-all', paddingRight: '20px' }}>
                  {selectedFileMetadata.filename}
                </h3>
                <span style={{ fontSize: '11px', color: 'var(--color-text-darker)', display: 'block', marginTop: '4px' }}>
                  G-code Metadata Details
                </span>
              </div>
              <button 
                onClick={() => setSelectedFileMetadata(null)}
                style={{ 
                  background: 'none', 
                  border: 'none', 
                  color: 'var(--color-text-muted)', 
                  cursor: 'pointer',
                  fontSize: '18px',
                  lineHeight: 1,
                  padding: '2px 6px'
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
              {/* Large Thumbnail Container */}
              <div style={{ display: 'flex', justifyContent: 'center', margin: '0 auto' }}>
                <GCodeThumbnail 
                  filename={selectedFileMetadata.filename} 
                  size={140} 
                  style={{
                    borderRadius: '8px',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    background: 'rgba(0,0,0,0.25)',
                    boxShadow: 'inset 0 0 10px rgba(0,0,0,0.5)'
                  }}
                />
              </div>

              {/* Details List */}
              <div style={{ flex: 1.2, minWidth: '200px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '4px' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Slicer</span>
                  <span style={{ fontWeight: '500', color: '#fff' }}>{selectedFileMetadata.metadata.slicer || 'Unknown'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '4px' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Estimated Time</span>
                  <span style={{ fontWeight: '500', color: 'var(--accent-blue-light)' }}>
                    {formatDuration(selectedFileMetadata.metadata.estimated_time)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '4px' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Filament Total</span>
                  <span style={{ fontWeight: '500', color: '#fff' }}>
                    {formatFilament(selectedFileMetadata.metadata.filament_total)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '4px' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Layer Height</span>
                  <span style={{ fontWeight: '500', color: '#fff' }}>
                    {selectedFileMetadata.metadata.layer_height ? `${selectedFileMetadata.metadata.layer_height.toFixed(2)} mm` : 'Unknown'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '4px' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Total Layers</span>
                  <span style={{ fontWeight: '500', color: '#fff' }}>
                    {selectedFileMetadata.metadata.layer_count || 'Unknown'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '4px' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Object Height</span>
                  <span style={{ fontWeight: '500', color: '#fff' }}>
                    {selectedFileMetadata.metadata.object_height ? `${selectedFileMetadata.metadata.object_height.toFixed(2)} mm` : 'Unknown'}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <button 
                className="btn" 
                onClick={() => setSelectedFileMetadata(null)}
              >
                Close
              </button>
              <button 
                className="btn btn-primary" 
                onClick={() => {
                  handlePrint(selectedFileMetadata.filename);
                  setSelectedFileMetadata(null);
                }}
                disabled={printerStatus.printStats.state === 'printing' || printerStatus.printStats.state === 'paused'}
              >
                Print File
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
