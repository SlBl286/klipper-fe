import { useState, useEffect } from 'react';
import { moonraker, type PrinterStatus, type ConnectionStatus } from './services/moonraker';
import { DashboardView } from './components/DashboardView';
import { ControlsView } from './components/ControlsView';
import { ConsoleView } from './components/ConsoleView';
import { FileManagerView } from './components/FileManagerView';
import { SettingsView } from './components/SettingsView';

type TabType = 'dashboard' | 'controls' | 'console' | 'files' | 'settings';

function App() {
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [printerStatus, setPrinterStatus] = useState<PrinterStatus>({
    klippyState: 'unknown',
    extruder: { temperature: 0, target: 0 },
    heaterBed: { temperature: 0, target: 0 },
    printStats: {
      state: 'standby',
      filename: '',
      progress: 0,
      duration: 0,
      filamentUsed: 0,
    },
    toolhead: {
      position: [0, 0, 0, 0],
      estimatedTime: 0,
    },
    gcodeMove: {
      speed: 0,
      speedFactor: 1,
      extrudeFactor: 1,
    },
  });

  // Reconnect handler
  const handleReconnect = () => {
    moonraker.reconnect();
  };

  // Connect on mount & register listeners
  useEffect(() => {
    moonraker.connect();

    const unsubConn = moonraker.addConnectionListener((status) => {
      setConnectionStatus(status);
    });

    const unsubStatus = moonraker.addStatusListener((status) => {
      setPrinterStatus(status);
    });

    return () => {
      unsubConn();
      unsubStatus();
      moonraker.disconnect();
    };
  }, []);

  const handleEmergencyStop = () => {
    if (window.confirm('⚠️ EMERGENCY STOP: Stop all printer operations immediately?')) {
      moonraker.emergencyStop();
    }
  };

  const getPageTitle = () => {
    switch (activeTab) {
      case 'dashboard': return 'Dashboard';
      case 'controls': return 'Control Panel';
      case 'console': return 'G-Code Console';
      case 'files': return 'File Manager';
      case 'settings': return 'Settings';
      default: return 'Klipper Dashboard';
    }
  };

  return (
    <div className="app-wrapper">
      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">K</div>
          <span className="brand-name">Klipper App</span>
        </div>

        <nav>
          <ul className="nav-menu">
            <li 
              className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('dashboard')}
            >
              <span className="nav-icon">📊</span>
              <span className="nav-label">Dashboard</span>
            </li>
            <li 
              className={`nav-item ${activeTab === 'controls' ? 'active' : ''}`}
              onClick={() => setActiveTab('controls')}
            >
              <span className="nav-icon">🕹️</span>
              <span className="nav-label">Controls</span>
            </li>
            <li 
              className={`nav-item ${activeTab === 'console' ? 'active' : ''}`}
              onClick={() => setActiveTab('console')}
            >
              <span className="nav-icon">💻</span>
              <span className="nav-label">Console</span>
            </li>
            <li 
              className={`nav-item ${activeTab === 'files' ? 'active' : ''}`}
              onClick={() => setActiveTab('files')}
            >
              <span className="nav-icon">📂</span>
              <span className="nav-label">Files</span>
            </li>
            <li 
              className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <span className="nav-icon">⚙️</span>
              <span className="nav-label">Settings</span>
            </li>
          </ul>
        </nav>

        {/* Sidebar Connection Widget */}
        <div className="connection-widget">
          <div className="connection-info">
            <div className={`status-dot ${connectionStatus}`} />
            <span className="connection-text" style={{ textTransform: 'capitalize', fontWeight: 600 }}>{connectionStatus}</span>
          </div>
          <div className="connection-host" title={moonraker.getHost()}>
            {moonraker.getHost() || 'No host configured'}
          </div>
        </div>
      </aside>

      {/* Main Panel Area */}
      <main className="main-content">
        
        {/* Top Header */}
        <header className="top-header">
          <div className="page-title">
            <h1>{getPageTitle()}</h1>
          </div>
          <div className="header-actions">
            <button className="btn-emergency" onClick={handleEmergencyStop}>
              Emergency Stop
            </button>
          </div>
        </header>

        {/* Scrollable Panel Content */}
        <div className="content-scrollable">
          
          {/* Disconnection Banner for other tabs */}
          {connectionStatus !== 'connected' && activeTab !== 'settings' && (
            <div 
              style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                padding: '16px',
                borderRadius: 'var(--radius-md)',
                marginBottom: '24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <span style={{ color: 'var(--color-text-main)', fontSize: '14px' }}>
                ⚠️ <strong>Printer disconnected.</strong> Connecting to <code>{moonraker.getHost() || 'localhost:7125'}</code>... 
                Configure your host in Settings to establish a connection.
              </span>
              <button 
                className="btn btn-primary" 
                style={{ padding: '8px 16px', fontSize: '13px' }}
                onClick={() => setActiveTab('settings')}
              >
                Go to Settings
              </button>
            </div>
          )}

          {/* Conditional rendering of views */}
          {activeTab === 'dashboard' && <DashboardView status={printerStatus} />}
          {activeTab === 'controls' && <ControlsView status={printerStatus} />}
          {activeTab === 'console' && <ConsoleView />}
          {activeTab === 'files' && <FileManagerView printerStatus={printerStatus} />}
          {activeTab === 'settings' && (
            <SettingsView 
              connectionStatus={connectionStatus} 
              onReconnect={handleReconnect} 
            />
          )}

        </div>
      </main>
    </div>
  );
}

export default App;
