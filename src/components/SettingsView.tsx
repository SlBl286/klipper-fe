import React, { useState } from 'react';
import { moonraker, type ConnectionStatus } from '../services/moonraker';

export const SettingsView: React.FC<{ 
  connectionStatus: ConnectionStatus;
  onReconnect: () => void;
}> = ({ connectionStatus, onReconnect }) => {
  const [hostInput, setHostInput] = useState(moonraker.getHost() || 'localhost:7125');

  const handleSaveHost = () => {
    let cleanHost = hostInput.trim();
    if (!cleanHost) return;
    
    // Add port if not specified
    if (!cleanHost.includes(':') && !cleanHost.startsWith('http') && !cleanHost.startsWith('ws')) {
      cleanHost = `${cleanHost}:7125`;
    }

    moonraker.setHost(cleanHost);
    onReconnect();
  };

  const handleFirmwareRestart = () => {
    if (window.confirm('Are you sure you want to perform a Klipper firmware restart?')) {
      moonraker.sendGCode('FIRMWARE_RESTART')
        .then(() => alert('Firmware restart request sent.'))
        .catch((err) => alert(`Error sending command: ${err.message}`));
    }
  };

  const handleHostRestart = () => {
    if (window.confirm('Are you sure you want to restart Moonraker server?')) {
      moonraker.sendRequest('server.restart')
        .then(() => alert('Server restart request sent.'))
        .catch((err) => alert(`Error sending command: ${err.message}`));
    }
  };

  return (
    <div className="dashboard-grid">
      
      {/* Connection Settings */}
      <div className="glass-card col-6">
        <div className="card-title">Moonraker Connection</div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ fontSize: '13px', color: 'var(--color-text-muted)', display: 'block', marginBottom: '8px' }}>
              Moonraker Host IP & Port
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. localhost:7125, 192.168.1.100"
              value={hostInput}
              onChange={(e) => setHostInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSaveHost()}
            />
            <span style={{ fontSize: '11px', color: 'var(--color-text-darker)', display: 'block', marginTop: '6px' }}>
              Typically `localhost:7125` for local installs, or your Raspberry Pi IP.
            </span>
          </div>

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <button className="btn btn-primary" onClick={handleSaveHost}>
              Save & Connect
            </button>
            <button className="btn" onClick={onReconnect}>
              Reconnect
            </button>
          </div>

          <div 
            style={{ 
              marginTop: '10px', 
              padding: '12px', 
              background: 'rgba(255,255,255,0.02)', 
              border: '1px solid var(--border-color)', 
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <span style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>Status:</span>
            <span 
              style={{ 
                fontWeight: 'bold', 
                fontSize: '14px', 
                textTransform: 'uppercase',
                color: 
                  connectionStatus === 'connected' ? 'var(--color-success)' :
                  connectionStatus === 'connecting' ? 'var(--color-warning)' : 'var(--color-danger)'
              }}
            >
              {connectionStatus}
            </span>
          </div>
        </div>
      </div>

      {/* Advanced Printer Operations */}
      <div className="glass-card col-6">
        <div className="card-title">System Commands</div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <div style={{ fontWeight: '500', color: '#fff', fontSize: '14px' }}>Klipper Firmware Restart</div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
              Restarts the Klipper micro-controller connection. Useful after configuration changes or error shutdowns.
            </div>
            <button className="btn btn-accent" onClick={handleFirmwareRestart}>
              Firmware Restart
            </button>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '4px 0' }} />

          <div>
            <div style={{ fontWeight: '500', color: '#fff', fontSize: '14px' }}>Restart Moonraker Server</div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
              Restarts the underlying Moonraker Python service on the host computer.
            </div>
            <button className="btn" style={{ borderColor: 'rgba(245, 158, 11, 0.4)', color: 'var(--color-warning)' }} onClick={handleHostRestart}>
              Restart Server
            </button>
          </div>
        </div>
      </div>

      {/* About Section */}
      <div className="glass-card col-12">
        <div className="card-title">About Klipper Dashboard</div>
        <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
          <div 
            style={{ 
              width: '80px', 
              height: '80px', 
              borderRadius: 'var(--radius-lg)', 
              background: 'linear-gradient(135deg, var(--accent-purple), var(--accent-cyan))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '32px',
              color: '#fff',
              fontWeight: 'bold',
              boxShadow: '0 4px 15px var(--accent-purple-glow)'
            }}
          >
            K
          </div>
          <div>
            <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff' }}>Klipper Tauri Dashboard</div>
            <div style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
              Version 1.0.0 • Powered by Tauri Rust Backend & React Vite Frontend via Bun.
            </div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-darker)', marginTop: '8px', lineHeight: '140%' }}>
              This is a premium high-performance desktop interface for 3D printers running Klipper firmware. It uses direct JSON-RPC WebSockets for sub-millisecond status updates and action latency.
            </div>
          </div>
        </div>
      </div>

    </div>
  );
};
