import { useState, useEffect } from 'react';
import { moonraker, type PrinterStatus, type ConnectionStatus } from './services/moonraker';
import { DashboardView } from './components/DashboardView';
import { ControlsView } from './components/ControlsView';
import { ConsoleView } from './components/ConsoleView';
import { FileManagerView } from './components/FileManagerView';
import { SettingsView } from './components/SettingsView';

export interface PrinterProfile {
  id: string;
  name: string;
  host: string;
}

type TabType = 'dashboard' | 'controls' | 'console' | 'files' | 'settings';

// Minimalist SVG Icons
const DashboardIcon = () => (
  <svg className="nav-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="9" />
    <rect x="14" y="3" width="7" height="5" />
    <rect x="14" y="12" width="7" height="9" />
    <rect x="3" y="16" width="7" height="5" />
  </svg>
);

const ControlsIcon = () => (
  <svg className="nav-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <line x1="12" y1="2" x2="12" y2="22" />
  </svg>
);

const ConsoleIcon = () => (
  <svg className="nav-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="4 17 10 11 4 5" />
    <line x1="12" y1="19" x2="20" y2="19" />
  </svg>
);

const FilesIcon = () => (
  <svg className="nav-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
);

const SettingsIcon = () => (
  <svg className="nav-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

// Custom Dropdown Component
interface CustomSelectProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (val: string) => void;
}

const CustomSelect: React.FC<CustomSelectProps> = ({ options, value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOption = options.find(o => o.value === value);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = () => setIsOpen(false);
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, [isOpen]);

  return (
    <div className="custom-select-container" onClick={(e) => e.stopPropagation()}>
      <div 
        className={`custom-select-trigger ${isOpen ? 'active' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>{selectedOption ? selectedOption.label : 'Select Printer...'}</span>
        <div className="custom-select-arrow" />
      </div>
      {isOpen && (
        <div className="custom-select-dropdown">
          {options.map(opt => (
            <div 
              key={opt.value}
              className={`custom-select-option ${opt.value === value ? 'selected' : ''}`}
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
            >
              {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

function App() {
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  
  // Custom Confirm Dialog State
  const [confirmModal, setConfirmModal] = useState<{
    message: string;
    onConfirm: () => void;
    isDestructive?: boolean;
  } | null>(null);

  const showConfirm = (message: string, onConfirm: () => void, isDestructive = false) => {
    setConfirmModal({ message, onConfirm, isDestructive });
  };

  // Multi-Printer State
  const [printers, setPrinters] = useState<PrinterProfile[]>(() => {
    const saved = localStorage.getItem('klipper_printers');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved printers', e);
      }
    }
    return [{ id: 'default', name: 'Neptune 3 pro', host: '10.10.10.6:7125' }];
  });

  const [activePrinterId, setActivePrinterId] = useState<string>(() => {
    return localStorage.getItem('klipper_active_id') || 'default';
  });

  const activePrinter = printers.find(p => p.id === activePrinterId) || printers[0] || { id: 'default', name: 'Default Printer', host: 'localhost:7125' };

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
    sensors: {},
  });

  // Save printers list and active ID to localStorage
  useEffect(() => {
    localStorage.setItem('klipper_printers', JSON.stringify(printers));
  }, [printers]);

  useEffect(() => {
    localStorage.setItem('klipper_active_id', activePrinterId);
  }, [activePrinterId]);

  // Connect to Moonraker & register listeners when active profile host changes
  useEffect(() => {
    if (activePrinter.host) {
      moonraker.connect(activePrinter.host);
    }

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
  }, [activePrinterId, activePrinter.host]);

  const handleReconnect = () => {
    moonraker.reconnect();
  };

  const handleEmergencyStop = () => {
    showConfirm(
      '⚠️ EMERGENCY STOP: Are you sure you want to stop all printer operations immediately? This will abort any running print job and halt motors.',
      () => {
        moonraker.emergencyStop();
      },
      true // Destructive action
    );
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

        {/* Multi-printer Switcher Dropdown */}
        <div className="printer-selector-wrapper">
          <CustomSelect
            options={printers.map(p => ({ value: p.id, label: p.name }))}
            value={activePrinterId}
            onChange={setActivePrinterId}
          />
        </div>

        <nav>
          <ul className="nav-menu">
            <li 
              className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('dashboard')}
            >
              <DashboardIcon />
              <span className="nav-label">Dashboard</span>
            </li>
            <li 
              className={`nav-item ${activeTab === 'controls' ? 'active' : ''}`}
              onClick={() => setActiveTab('controls')}
            >
              <ControlsIcon />
              <span className="nav-label">Controls</span>
            </li>
            <li 
              className={`nav-item ${activeTab === 'console' ? 'active' : ''}`}
              onClick={() => setActiveTab('console')}
            >
              <ConsoleIcon />
              <span className="nav-label">Console</span>
            </li>
            <li 
              className={`nav-item ${activeTab === 'files' ? 'active' : ''}`}
              onClick={() => setActiveTab('files')}
            >
              <FilesIcon />
              <span className="nav-label">Files</span>
            </li>
            <li 
              className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <SettingsIcon />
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
          <div className="connection-host" title={activePrinter.host}>
            {activePrinter.host || 'No host configured'}
          </div>
        </div>
      </aside>

      {/* Main Panel Area */}
      <main className="main-content">
        
        {/* Top Header */}
        <header className="top-header">
          <div className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <h1>{getPageTitle()}</h1>
            {/* Show active printer badge in topbar on small screens */}
            <span style={{ fontSize: '11px', background: 'rgba(2, 132, 199, 0.15)', color: 'var(--accent-blue-light)', border: '1px solid rgba(2,132,199,0.3)', padding: '2px 8px', borderRadius: '10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              {activePrinter.name}
            </span>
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
                padding: '12px 16px',
                borderRadius: 'var(--radius-md)',
                marginBottom: '16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <span style={{ color: 'var(--color-text-main)', fontSize: '13px' }}>
                ⚠️ <strong>Printer offline.</strong> Connecting to <code>{activePrinter.host || 'localhost:7125'}</code>... 
                Configure printer settings to establish connection.
              </span>
              <button 
                className="btn btn-primary" 
                style={{ padding: '6px 12px', fontSize: '12px' }}
                onClick={() => setActiveTab('settings')}
              >
                Go to Settings
              </button>
            </div>
          )}

          {/* Conditional rendering of views */}
          {activeTab === 'dashboard' && <DashboardView status={printerStatus} onNavigate={setActiveTab} />}
          {activeTab === 'controls' && <ControlsView status={printerStatus} />}
          {activeTab === 'console' && <ConsoleView />}
          {activeTab === 'files' && (
            <FileManagerView 
              printerStatus={printerStatus} 
              showConfirm={showConfirm}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsView 
              connectionStatus={connectionStatus} 
              onReconnect={handleReconnect} 
              printers={printers}
              activePrinterId={activePrinterId}
              onUpdatePrinters={setPrinters}
              onSwitchPrinter={setActivePrinterId}
              showConfirm={showConfirm}
            />
          )}

        </div>
      </main>

      {/* Custom Confirm Dialog Modal */}
      {confirmModal && (
        <div className="confirm-overlay" onClick={() => setConfirmModal(null)}>
          <div className="confirm-card" onClick={(e) => e.stopPropagation()}>
            <h3>
              <span style={{ color: confirmModal.isDestructive ? 'var(--color-danger)' : 'var(--accent-blue-light)' }}>⚠️</span>
              Confirm Action
            </h3>
            <p>{confirmModal.message}</p>
            <div className="confirm-actions">
              <button className="btn" onClick={() => setConfirmModal(null)}>
                Cancel
              </button>
              <button 
                className={`btn ${confirmModal.isDestructive ? 'btn-danger' : 'btn-primary'}`}
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
