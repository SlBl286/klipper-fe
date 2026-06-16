import React, { useState, useEffect } from 'react';
import { moonraker, type ConnectionStatus } from '../services/moonraker';
import { invoke } from '@tauri-apps/api/core';
import { type PrinterProfile } from '../App';

interface WifiNetwork {
  ssid: String;
  signal: String;
  security: String;
}

export const SettingsView: React.FC<{ 
  connectionStatus: ConnectionStatus;
  onReconnect: () => void;
  printers: PrinterProfile[];
  activePrinterId: string;
  onUpdatePrinters: (printers: PrinterProfile[]) => void;
  onSwitchPrinter: (id: string) => void;
  showConfirm: (message: string, onConfirm: () => void, isDestructive?: boolean) => void;
}> = ({ 
  connectionStatus, 
  onReconnect,
  printers,
  activePrinterId,
  onUpdatePrinters,
  onSwitchPrinter,
  showConfirm
}) => {
  const [hostInput, setHostInput] = useState('');
  
  // Add Printer Form States
  const [newPrinterName, setNewPrinterName] = useState('');
  const [newPrinterHost, setNewPrinterHost] = useState('');

  // Local PC Network States
  const [localIpInfo, setLocalIpInfo] = useState<string>('');
  const [loadingIps, setLoadingIps] = useState<boolean>(false);
  const [wifiNetworks, setWifiNetworks] = useState<WifiNetwork[]>([]);
  const [loadingWifi, setLoadingWifi] = useState<boolean>(false);
  const [selectedSSID, setSelectedSSID] = useState<string>('');
  const [wifiPassword, setWifiPassword] = useState<string>('');
  const [wifiStatus, setWifiStatus] = useState<string>('');
  const [klipperHostNetwork, setKlipperHostNetwork] = useState<string>('');
  const [loadingKlipperNet, setLoadingKlipperNet] = useState<boolean>(false);

  // Sync connection input field with the active printer host
  useEffect(() => {
    const active = printers.find(p => p.id === activePrinterId);
    if (active) {
      setHostInput(active.host);
    }
  }, [activePrinterId, printers]);

  const handleSaveHost = () => {
    let cleanHost = hostInput.trim();
    if (!cleanHost) return;
    
    // Add port if not specified
    if (!cleanHost.includes(':') && !cleanHost.startsWith('http') && !cleanHost.startsWith('ws')) {
      cleanHost = `${cleanHost}:7125`;
    }

    // Update the active printer host in the profiles list
    const updated = printers.map(p => {
      if (p.id === activePrinterId) {
        return { ...p, host: cleanHost };
      }
      return p;
    });
    
    onUpdatePrinters(updated);
    moonraker.setHost(cleanHost);
    onReconnect();
  };

  const handleAddPrinter = () => {
    const name = newPrinterName.trim();
    let host = newPrinterHost.trim();
    if (!name || !host) return;

    if (!host.includes(':') && !host.startsWith('http') && !host.startsWith('ws')) {
      host = `${host}:7125`;
    }

    const newProfile: PrinterProfile = {
      id: `printer_${Date.now()}`,
      name,
      host
    };

    onUpdatePrinters([...printers, newProfile]);
    setNewPrinterName('');
    setNewPrinterHost('');
  };

  const handleDeletePrinter = (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent switching printer when clicking delete
    if (id === activePrinterId) {
      alert("Cannot delete the active printer profile. Switch to another printer first.");
      return;
    }
    if (printers.length <= 1) {
      alert("You must keep at least one printer profile.");
      return;
    }
    
    showConfirm("Are you sure you want to delete this printer profile?", () => {
      const updated = printers.filter(p => p.id !== id);
      onUpdatePrinters(updated);
    }, true);
  };

  const handleFirmwareRestart = () => {
    showConfirm('Are you sure you want to perform a Klipper firmware restart? This will briefly disconnect Klipper.', () => {
      moonraker.sendGCode('FIRMWARE_RESTART')
        .then(() => alert('Firmware restart request sent.'))
        .catch((err) => alert(`Error sending command: ${err.message}`));
    });
  };

  const handleHostRestart = () => {
    showConfirm('Are you sure you want to restart Moonraker server?', () => {
      moonraker.sendRequest('server.restart')
        .then(() => alert('Server restart request sent.'))
        .catch((err) => alert(`Error sending command: ${err.message}`));
    });
  };

  // Local PC Network commands (Tauri backend)
  const fetchLocalNetworkInfo = async () => {
    setLoadingIps(true);
    try {
      const info = await invoke<string>('get_network_info');
      setLocalIpInfo(info);
    } catch (err: any) {
      setLocalIpInfo(`Error: ${err.message || 'Tauri backend not available. Desktop commands are active only when running in the Tauri desktop window.'}`);
    } finally {
      setLoadingIps(false);
    }
  };

  const handleScanWifi = async () => {
    setLoadingWifi(true);
    setWifiStatus('Scanning local WiFi networks...');
    try {
      const list = await invoke<any[]>('scan_wifi');
      setWifiNetworks(list);
      setWifiStatus(`Found ${list.length} WiFi network(s) nearby.`);
    } catch (err: any) {
      setWifiStatus(`WiFi Scan failed: ${err.message || JSON.stringify(err)}. Make sure WiFi adapter is enabled.`);
    } finally {
      setLoadingWifi(false);
    }
  };

  const handleConnectWifi = async () => {
    if (!selectedSSID) return;
    setWifiStatus(`Connecting to "${selectedSSID}"...`);
    try {
      const res = await invoke<string>('connect_wifi', { ssid: selectedSSID, password: wifiPassword });
      setWifiStatus(`Connection successful: ${res}`);
      setWifiPassword('');
    } catch (err: any) {
      setWifiStatus(`Failed to connect to WiFi: ${err.message || JSON.stringify(err)}`);
    }
  };

  // Klipper Host Network via Moonraker API
  const fetchKlipperHostNetwork = async () => {
    setLoadingKlipperNet(true);
    setKlipperHostNetwork('');
    try {
      const res = await moonraker.sendRequest('machine.system_info');
      if (res && res.network) {
        let details = '';
        for (const [iface, data] of Object.entries(res.network)) {
          const info = data as any;
          const ipList = info.ip_addresses 
            ? info.ip_addresses.map((addr: any) => `${addr.address} (${addr.family})`).join('\n      ') 
            : 'No IP addresses';
          const rxMb = info.rx_bytes ? (info.rx_bytes / 1024 / 1024).toFixed(2) : '0';
          const txMb = info.tx_bytes ? (info.tx_bytes / 1024 / 1024).toFixed(2) : '0';
          
          details += `Interface: [ ${iface} ]\n`;
          details += `  IPs: ${ipList}\n`;
          details += `  Traffic: Rx ${rxMb} MB / Tx ${txMb} MB\n\n`;
        }
        setKlipperHostNetwork(details || 'No network interface information returned.');
      } else {
        setKlipperHostNetwork('Network stats not reported. Ensure Moonraker [machine] component is loaded.');
      }
    } catch (err: any) {
      setKlipperHostNetwork(`Error fetching Klipper host info: ${err.message || JSON.stringify(err)}\nMake sure Moonraker is online and Klipper is running.`);
    } finally {
      setLoadingKlipperNet(false);
    }
  };

  // Fetch host info on connection success
  useEffect(() => {
    if (connectionStatus === 'connected') {
      fetchKlipperHostNetwork();
    } else {
      setKlipperHostNetwork('Klipper printer is currently offline.');
    }
  }, [connectionStatus]);

  return (
    <div className="dashboard-grid">
      
      {/* Active Printer Connection Settings */}
      <div className="glass-card col-6">
        <div className="card-title">Printer Connection</div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--color-text-muted)', display: 'block', marginBottom: '6px' }}>
              Moonraker Host (Active Printer)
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
              Host address edits affect the currently selected profile.
            </span>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button className="btn btn-primary" onClick={handleSaveHost}>
              Apply Changes
            </button>
            <button className="btn" onClick={onReconnect}>
              Reconnect
            </button>
          </div>

          <div 
            style={{ 
              padding: '10px 12px', 
              background: 'var(--bg-primary)', 
              border: '1px solid var(--border-color)', 
              borderRadius: 'var(--radius-sm)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '13px'
            }}
          >
            <span style={{ color: 'var(--color-text-muted)' }}>Status:</span>
            <span 
              style={{ 
                fontWeight: 'bold', 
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

      {/* Multi-Printer Profile Manager */}
      <div className="glass-card col-6" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="card-title">Profiles Manager</div>
        
        {/* Printers List */}
        <div 
          style={{ 
            maxHeight: '120px', 
            overflowY: 'auto', 
            border: '1px solid var(--border-color)', 
            borderRadius: 'var(--radius-sm)', 
            background: 'var(--bg-primary)',
            marginBottom: '12px'
          }}
        >
          {printers.map(p => (
            <div 
              key={p.id}
              onClick={() => onSwitchPrinter(p.id)}
              style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                padding: '8px 12px', 
                borderBottom: '1px solid rgba(255,255,255,0.02)',
                cursor: 'pointer',
                background: activePrinterId === p.id ? 'rgba(2, 132, 199, 0.1)' : 'transparent',
                fontSize: '13px'
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontWeight: '600', color: activePrinterId === p.id ? 'var(--accent-blue-light)' : '#fff' }}>
                  {p.name} {activePrinterId === p.id && '✓'}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{p.host}</span>
              </div>
              <button 
                className="btn" 
                style={{ padding: '4px 8px', fontSize: '10px', color: 'var(--color-danger)', borderColor: 'transparent', background: 'transparent' }}
                onClick={(e) => handleDeletePrinter(p.id, e)}
                disabled={p.id === activePrinterId}
              >
                Delete
              </button>
            </div>
          ))}
        </div>

        {/* Add Printer Profile Form */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <input 
            type="text" 
            className="input-field" 
            placeholder="Printer Name..." 
            style={{ flex: 1, minWidth: '100px', padding: '8px 10px', fontSize: '12px' }}
            value={newPrinterName}
            onChange={(e) => setNewPrinterName(e.target.value)}
          />
          <input 
            type="text" 
            className="input-field" 
            placeholder="Host (IP:Port)..." 
            style={{ flex: 1.5, minWidth: '130px', padding: '8px 10px', fontSize: '12px' }}
            value={newPrinterHost}
            onChange={(e) => setNewPrinterHost(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddPrinter()}
          />
          <button 
            className="btn btn-primary" 
            style={{ padding: '8px 12px', fontSize: '12px' }}
            onClick={handleAddPrinter}
            disabled={!newPrinterName || !newPrinterHost}
          >
            Add Profile
          </button>
        </div>
      </div>

      {/* Advanced Printer Operations */}
      <div className="glass-card col-6">
        <div className="card-title">System Commands</div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <div style={{ fontWeight: '500', color: '#fff', fontSize: '13px' }}>Klipper Firmware Restart</div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
              Restarts the Klipper micro-controller connection. Useful after configuration changes or error shutdowns.
            </div>
            <button className="btn btn-accent" onClick={handleFirmwareRestart}>
              Firmware Restart
            </button>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '4px 0' }} />

          <div>
            <div style={{ fontWeight: '500', color: '#fff', fontSize: '13px' }}>Restart Moonraker Server</div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
              Restarts the underlying Moonraker Python service on the host computer.
            </div>
            <button className="btn" style={{ borderColor: 'rgba(245, 158, 11, 0.4)', color: 'var(--color-warning)' }} onClick={handleHostRestart}>
              Restart Server
            </button>
          </div>
        </div>
      </div>

      {/* Klipper Host Printer Network */}
      <div className="glass-card col-6">
        <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Klipper Host Network (Moonraker Host)</span>
          <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={fetchKlipperHostNetwork} disabled={loadingKlipperNet}>
            Refresh
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>
            Real-time interface statuses and traffic rates collected from the Klipper host.
          </p>
          <pre 
            style={{ 
              background: '#040711', 
              border: '1px solid rgba(255,255,255,0.05)', 
              borderRadius: 'var(--radius-sm)', 
              padding: '10px', 
              fontFamily: 'var(--font-mono)', 
              fontSize: '11px', 
              color: 'var(--accent-blue-light)', 
              height: '144px', 
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
              margin: '4px 0'
            }}
          >
            {loadingKlipperNet ? 'Fetching host network details...' : klipperHostNetwork || 'Klipper Host offline or network data unavailable.'}
          </pre>
        </div>
      </div>

      {/* Local Client Desktop Network */}
      <div className="glass-card col-6">
        <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Local Desktop Network (PC Client)</span>
          <button className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={fetchLocalNetworkInfo} disabled={loadingIps}>
            Get Adapters
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>
            Local network adapters and IP configurations running on your local machine (Windows/Linux).
          </p>
          <pre 
            style={{ 
              background: '#040711', 
              border: '1px solid rgba(255,255,255,0.05)', 
              borderRadius: 'var(--radius-sm)', 
              padding: '10px', 
              fontFamily: 'var(--font-mono)', 
              fontSize: '11px', 
              color: 'var(--color-success)', 
              height: '144px', 
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
              margin: '4px 0'
            }}
          >
            {loadingIps ? 'Reading local ip adapters...' : localIpInfo || 'Click "Get Adapters" to execute network diagnostics.'}
          </pre>
        </div>
      </div>

      {/* Local WiFi Config Settings */}
      <div className="glass-card col-6">
        <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Local WiFi Setup</span>
          <button className="btn btn-accent" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={handleScanWifi} disabled={loadingWifi}>
            {loadingWifi ? 'Scanning...' : 'Scan WiFi'}
          </button>
        </div>

        <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '12px' }}>
          Scan local wireless networks. Works on Windows and Linux (nmcli).
        </p>

        {wifiStatus && (
          <div style={{ padding: '8px 12px', background: 'var(--bg-primary)', borderLeft: '3px solid var(--accent-blue)', borderRadius: '4px', fontSize: '12px', marginBottom: '12px', color: 'var(--color-text-main)' }}>
            ℹ️ {wifiStatus}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* WiFi Scan List */}
          <div style={{ maxHeight: '110px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-primary)' }}>
            {wifiNetworks.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', color: 'var(--color-text-darker)', fontSize: '12px' }}>
                Click "Scan WiFi" to list available SSIDs.
              </div>
            ) : (
              wifiNetworks.map((net, i) => (
                <div 
                  key={i} 
                  onClick={() => setSelectedSSID(String(net.ssid))}
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    padding: '8px 12px', 
                    borderBottom: '1px solid rgba(255,255,255,0.02)',
                    cursor: 'pointer',
                    background: selectedSSID === net.ssid ? 'rgba(2, 132, 199, 0.1)' : 'transparent',
                    color: selectedSSID === net.ssid ? '#fff' : 'var(--color-text-main)',
                    fontSize: '12px'
                  }}
                >
                  <span style={{ fontWeight: '500' }}>📡 {net.ssid}</span>
                  <span style={{ color: 'var(--color-text-muted)' }}>{net.signal}</span>
                </div>
              ))
            )}
          </div>

          {/* Connect Form */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input 
              type="text" 
              className="input-field" 
              placeholder="SSID..."
              style={{ flex: 1, padding: '8px 10px', fontSize: '12px' }}
              value={selectedSSID}
              onChange={(e) => setSelectedSSID(e.target.value)}
            />
            <input 
              type="password" 
              className="input-field" 
              placeholder="Password..."
              style={{ flex: 1, padding: '8px 10px', fontSize: '12px' }}
              value={wifiPassword}
              onChange={(e) => setWifiPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleConnectWifi()}
            />
            <button 
              className="btn btn-primary" 
              style={{ padding: '8px 12px', fontSize: '12px' }} 
              onClick={handleConnectWifi}
              disabled={!selectedSSID}
            >
              Connect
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
              width: '60px', 
              height: '60px', 
              borderRadius: 'var(--radius-lg)', 
              background: 'var(--accent-blue)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '24px',
              color: '#fff',
              fontWeight: 'bold',
            }}
          >
            K
          </div>
          <div>
            <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#fff' }}>Klipper Tauri Dashboard</div>
            <div style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
              Version 1.2.0 • Powered by Tauri Rust Backend & React Vite Frontend via Bun.
            </div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-darker)', marginTop: '6px', lineHeight: '140%' }}>
              This is a minimalist, high-performance desktop interface for 3D printers running Klipper firmware. Supports multiple connection profiles, local network diagnostics, and wireless config controls.
            </div>
          </div>
        </div>
      </div>

    </div>
  );
};
