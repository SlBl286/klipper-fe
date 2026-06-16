import React, { useState, useEffect, useRef } from 'react';
import { moonraker, type PrinterStatus } from '../services/moonraker';

interface TempDataPoint {
  time: number;
  extruder: number;
  bed: number;
}

// Reusable custom dropdown for presets inside Dashboard
interface PresetDropdownProps {
  label: string;
  options: { label: string; value: number }[];
  onSelect: (val: number) => void;
}

const PresetDropdown: React.FC<PresetDropdownProps> = ({ label, options, onSelect }) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleClose = () => setIsOpen(false);
    window.addEventListener('click', handleClose);
    return () => window.removeEventListener('click', handleClose);
  }, [isOpen]);

  return (
    <div style={{ position: 'relative', flex: 1 }} onClick={(e) => e.stopPropagation()}>
      <button 
        className="btn" 
        style={{ 
          width: '100%', 
          padding: '8px 10px', 
          fontSize: '12px', 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          borderColor: 'var(--border-color)',
          background: 'var(--bg-primary)'
        }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>{label}</span>
        <span style={{ fontSize: '8px', color: 'var(--color-text-muted)' }}>▼</span>
      </button>
      {isOpen && (
        <div 
          style={{ 
            position: 'absolute', 
            top: 'calc(100% + 4px)', 
            left: 0, 
            right: 0, 
            background: 'var(--bg-card)', 
            border: '1px solid var(--border-color)', 
            borderRadius: 'var(--radius-sm)', 
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
            zIndex: 10,
            overflow: 'hidden'
          }}
        >
          {options.map((opt, i) => (
            <div 
              key={i}
              style={{ 
                padding: '8px 12px', 
                fontSize: '12px', 
                cursor: 'pointer', 
                color: 'var(--color-text-main)',
                transition: 'background 0.15s'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-card-hover)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              onClick={() => {
                onSelect(opt.value);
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

export const DashboardView: React.FC<{ 
  status: PrinterStatus;
  onNavigate: (tab: 'dashboard' | 'controls' | 'console' | 'files' | 'settings') => void;
}> = ({ status, onNavigate }) => {
  const [extTargetInput, setExtTargetInput] = useState('');
  const [bedTargetInput, setBedTargetInput] = useState('');
  const [tempHistory, setTempHistory] = useState<TempDataPoint[]>([]);
  
  // Dashboard Mini Console States
  const [cmdInput, setCmdInput] = useState('');
  const [miniLogs, setMiniLogs] = useState<string[]>([]);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  // Tuning sliders states (Fan, Speed, Flow)
  const [fanSpeed, setFanSpeed] = useState<number>(0);

  // Collect temperature history for the chart
  useEffect(() => {
    setTempHistory((prev) => {
      const now = Date.now();
      const newHistory = [
        ...prev,
        {
          time: now,
          extruder: status.extruder.temperature,
          bed: status.heaterBed.temperature,
        },
      ];
      if (newHistory.length > 40) {
        newHistory.shift();
      }
      return newHistory;
    });
  }, [status.extruder.temperature, status.heaterBed.temperature]);

  // Subscribe to mini G-code logs
  useEffect(() => {
    const unsubscribe = moonraker.addLogListener((logLine) => {
      setMiniLogs((prev) => {
        const updated = [...prev, logLine];
        if (updated.length > 5) {
          updated.shift();
        }
        return updated;
      });
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [miniLogs]);

  const handleSetExtruderTemp = (temp: number) => {
    moonraker.setTemperature('extruder', temp);
    setExtTargetInput('');
  };

  const handleSetBedTemp = (temp: number) => {
    moonraker.setTemperature('bed', temp);
    setBedTargetInput('');
  };

  const handleSendQuickCmd = (cmd: string) => {
    if (!cmd.trim()) return;
    moonraker.sendGCode(cmd.trim());
    if (cmd === cmdInput) {
      setCmdInput('');
    }
  };

  // Preheat profile combinations
  const handlePreheatProfile = (profileVal: number) => {
    // 0 = Off, 1 = PLA (200/60), 2 = PETG (240/80), 3 = ABS (255/100)
    if (profileVal === 1) {
      moonraker.setTemperature('extruder', 200);
      moonraker.setTemperature('bed', 60);
    } else if (profileVal === 2) {
      moonraker.setTemperature('extruder', 240);
      moonraker.setTemperature('bed', 80);
    } else if (profileVal === 3) {
      moonraker.setTemperature('extruder', 255);
      moonraker.setTemperature('bed', 100);
    } else {
      moonraker.setTemperature('extruder', 0);
      moonraker.setTemperature('bed', 0);
    }
  };

  const handleBabystep = (direction: '+' | '-') => {
    const val = direction === '+' ? 0.05 : -0.05;
    moonraker.sendGCode(`SET_GCODE_OFFSET Z_ADJUST=${val} MOVE=1`);
  };

  const handleFanChange = (speedPercent: number) => {
    setFanSpeed(speedPercent);
    const sVal = Math.round((speedPercent / 100) * 255);
    moonraker.sendGCode(`M106 S${sVal}`);
  };

  const handleTuneFactor = (type: 'speed' | 'flow', adjustment: number) => {
    // Klipper commands: M220 S<factor> for speed, M221 S<factor> for flow
    const currentFactor = type === 'speed' ? status.gcodeMove.speedFactor : status.gcodeMove.extrudeFactor;
    let newFactorPercent = Math.round(currentFactor * 100) + adjustment;
    newFactorPercent = Math.max(10, Math.min(500, newFactorPercent)); // Clamp between 10% and 500%
    
    const cmd = type === 'speed' ? 'M220' : 'M221';
    moonraker.sendGCode(`${cmd} S${newFactorPercent}`);
  };

  // Format time (seconds to HH:MM:SS)
  const formatTime = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    return [h > 0 ? h : null, m, s]
      .filter((x) => x !== null)
      .map((x) => String(x).padStart(2, '0'))
      .join(':');
  };

  const getSvgPath = (key: 'extruder' | 'bed', width: number, height: number) => {
    if (tempHistory.length < 2) return '';
    const maxTemp = key === 'extruder' ? 300 : 120;
    const points = tempHistory.map((d, index) => {
      const x = (index / (tempHistory.length - 1)) * width;
      const y = height - (d[key] / maxTemp) * height;
      return `${x},${y}`;
    });
    return `M ${points.join(' L ')}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', userSelect: 'none' }}>
      
      {/* 1. Header Status Ribbon */}
      <div 
        className="glass-card" 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          padding: '10px 16px',
          background: 'var(--bg-secondary)',
          borderColor: 'var(--border-color)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div 
            className="status-dot connected" 
            style={{ 
              width: '8px',
              height: '8px',
              backgroundColor: 
                status.printStats.state === 'printing' ? 'var(--color-success)' :
                status.printStats.state === 'paused' ? 'var(--color-warning)' : 'var(--accent-blue)',
            }}
          />
          <div>
            <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Klipper status</div>
            <div style={{ fontSize: '16px', fontWeight: 'bold', textTransform: 'capitalize' }}>
              {status.printStats.state === 'standby' ? `Ready (${status.klippyState})` : status.printStats.state}
            </div>
          </div>
        </div>

        {/* Action Controls for Printing state */}
        <div style={{ display: 'flex', gap: '8px' }}>
          {status.printStats.state === 'printing' && (
            <>
              <button className="btn" style={{ padding: '8px 14px', fontSize: '12px' }} onClick={() => moonraker.pausePrint()}>Pause</button>
              <button className="btn btn-emergency" style={{ padding: '8px 14px', fontSize: '12px' }} onClick={() => moonraker.cancelPrint()}>Cancel</button>
            </>
          )}
          {status.printStats.state === 'paused' && (
            <>
              <button className="btn btn-primary" style={{ padding: '8px 14px', fontSize: '12px' }} onClick={() => moonraker.resumePrint()}>Resume</button>
              <button className="btn btn-emergency" style={{ padding: '8px 14px', fontSize: '12px' }} onClick={() => moonraker.cancelPrint()}>Cancel</button>
            </>
          )}
          {status.printStats.state === 'standby' && (
            <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
              Connected: <strong>{moonraker.getHost()}</strong>
            </span>
          )}
        </div>
      </div>

      {/* 2. Combined Information-Rich Grid */}
      <div className="dashboard-grid" style={{ gap: '14px', marginBottom: 0 }}>
        
        {/* MERGED CARD: Heaters & Thermal Controls */}
        <div className="glass-card col-6" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '200px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div className="card-title" style={{ margin: 0 }}>🌡️ Thermal Control</div>
            <div style={{ width: '130px' }}>
              <PresetDropdown 
                label="Preheat..."
                options={[
                  { label: 'Cooldown All', value: 0 },
                  { label: 'Preheat PLA', value: 1 },
                  { label: 'Preheat PETG', value: 2 },
                  { label: 'Preheat ABS', value: 3 }
                ]}
                onSelect={handlePreheatProfile}
              />
            </div>
          </div>

          <div className="dashboard-grid" style={{ gap: '12px', marginBottom: 0 }}>
            {/* Extruder column */}
            <div className="col-6" style={{ borderRight: '1px solid var(--border-color)', paddingRight: '10px' }}>
              <div style={{ fontSize: '12px', color: 'var(--accent-blue-light)', fontWeight: 600, marginBottom: '4px' }}>EXTRUDER</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: '28px', fontWeight: 'bold', color: '#fff' }}>{status.extruder.temperature.toFixed(0)}°C</span>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Target: {status.extruder.target.toFixed(0)}°</span>
              </div>
              <div style={{ display: 'flex', gap: '4px', marginTop: '6px' }}>
                <input
                  type="number"
                  className="input-field"
                  placeholder="200"
                  style={{ padding: '6px 8px', fontSize: '12px', textAlign: 'center', width: '50px' }}
                  value={extTargetInput}
                  onChange={(e) => setExtTargetInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSetExtruderTemp(Number(extTargetInput))}
                />
                <button className="btn btn-primary" style={{ padding: '6px 10px', fontSize: '11px', flexGrow: 1 }} onClick={() => handleSetExtruderTemp(Number(extTargetInput))}>Set</button>
                <button className="btn" style={{ padding: '6px 8px', fontSize: '11px', color: 'var(--color-danger)' }} onClick={() => handleSetExtruderTemp(0)}>Off</button>
              </div>
            </div>

            {/* Heated Bed column */}
            <div className="col-6">
              <div style={{ fontSize: '12px', color: 'var(--accent-orange)', fontWeight: 600, marginBottom: '4px' }}>HEATED BED</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: '28px', fontWeight: 'bold', color: '#fff' }}>{status.heaterBed.temperature.toFixed(0)}°C</span>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Target: {status.heaterBed.target.toFixed(0)}°</span>
              </div>
              <div style={{ display: 'flex', gap: '4px', marginTop: '6px' }}>
                <input
                  type="number"
                  className="input-field"
                  placeholder="60"
                  style={{ padding: '6px 8px', fontSize: '12px', textAlign: 'center', width: '50px' }}
                  value={bedTargetInput}
                  onChange={(e) => setBedTargetInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSetBedTemp(Number(bedTargetInput))}
                />
                <button className="btn btn-primary" style={{ padding: '6px 10px', fontSize: '11px', flexGrow: 1 }} onClick={() => handleSetBedTemp(Number(bedTargetInput))}>Set</button>
                <button className="btn" style={{ padding: '6px 8px', fontSize: '11px', color: 'var(--color-danger)' }} onClick={() => handleSetBedTemp(0)}>Off</button>
              </div>
            </div>
          </div>
        </div>

        {/* MERGED CARD: Motion Control & Homing & Babystepping */}
        <div className="glass-card col-6" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '200px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="card-title" style={{ margin: 0 }}>🕹️ Motion & Babystepping</div>
            <span 
              onClick={() => onNavigate('controls')} 
              style={{ fontSize: '11px', color: 'var(--accent-blue-light)', cursor: 'pointer', textDecoration: 'underline' }}
            >
              Control Panel →
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '6px', margin: '4px 0' }}>
            <span>X: <strong style={{ color: '#fff' }}>{status.toolhead.position[0].toFixed(1)}</strong></span>
            <span>Y: <strong style={{ color: '#fff' }}>{status.toolhead.position[1].toFixed(1)}</strong></span>
            <span>Z: <strong style={{ color: '#fff' }}>{status.toolhead.position[2].toFixed(3)}</strong></span>
            <span 
              style={{ color: 'var(--color-warning)', cursor: 'pointer' }}
              onClick={() => moonraker.sendGCode('M18')}
              title="Unlock stepper motors"
            >
              🔓 Unlock
            </span>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            {/* Quick Homing Grid */}
            <div style={{ display: 'flex', gap: '4px', flex: 1.2 }}>
              <button className="btn" style={{ padding: '8px', fontSize: '11px', flex: 1 }} onClick={() => moonraker.homeAll()} title="Home All">🏡</button>
              <button className="btn" style={{ padding: '8px', fontSize: '11px', flex: 1 }} onClick={() => moonraker.sendGCode('G28 X')} title="Home X">X</button>
              <button className="btn" style={{ padding: '8px', fontSize: '11px', flex: 1 }} onClick={() => moonraker.sendGCode('G28 Y')} title="Home Y">Y</button>
              <button className="btn" style={{ padding: '8px', fontSize: '11px', flex: 1 }} onClick={() => moonraker.sendGCode('G28 Z')} title="Home Z">Z</button>
            </div>
            
            {/* Z-Offsets */}
            <div style={{ display: 'flex', gap: '4px', flex: 1 }}>
              <button className="btn btn-accent" style={{ padding: '8px 10px', fontSize: '11px', flex: 1, fontWeight: 'bold' }} onClick={() => handleBabystep('+')}>
                Z +0.05
              </button>
              <button className="btn btn-accent" style={{ padding: '8px 10px', fontSize: '11px', flex: 1, fontWeight: 'bold' }} onClick={() => handleBabystep('-')}>
                Z -0.05
              </button>
            </div>
          </div>
        </div>

        {/* NEW CARD: Printer Tuning & Speeds (Dashboard Direct Adjustment) */}
        <div className="glass-card col-4" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '190px' }}>
          <div className="card-title" style={{ margin: 0 }}>⚙️ Printer Tuning</div>
          
          {/* Fan control slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px' }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Cooling Fan</span>
              <strong style={{ color: 'var(--accent-blue-light)' }}>{fanSpeed}%</strong>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={fanSpeed}
              onChange={(e) => handleFanChange(Number(e.target.value))}
              style={{
                width: '100%',
                height: '4px',
                background: 'rgba(255, 255, 255, 0.1)',
                outline: 'none',
                accentColor: 'var(--accent-blue-light)',
                cursor: 'pointer'
              }}
            />
          </div>

          {/* Speed & Flow tuning factors */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {/* Speed Factor */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                Speed: <strong>{(status.gcodeMove.speedFactor * 100).toFixed(0)}%</strong>
              </span>
              <div style={{ display: 'flex', gap: '2px' }}>
                <button className="btn" style={{ padding: '4px 6px', fontSize: '10px' }} onClick={() => handleTuneFactor('speed', -10)}>-10%</button>
                <button className="btn" style={{ padding: '4px 6px', fontSize: '10px' }} onClick={() => handleTuneFactor('speed', 10)}>+10%</button>
                <button className="btn" style={{ padding: '4px 6px', fontSize: '10px', color: 'var(--accent-blue-light)' }} onClick={() => moonraker.sendGCode('M220 S100')}>100%</button>
              </div>
            </div>

            {/* Flow Factor */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                Flow: <strong>{(status.gcodeMove.extrudeFactor * 100).toFixed(0)}%</strong>
              </span>
              <div style={{ display: 'flex', gap: '2px' }}>
                <button className="btn" style={{ padding: '4px 6px', fontSize: '10px' }} onClick={() => handleTuneFactor('flow', -10)}>-10%</button>
                <button className="btn" style={{ padding: '4px 6px', fontSize: '10px' }} onClick={() => handleTuneFactor('flow', 10)}>+10%</button>
                <button className="btn" style={{ padding: '4px 6px', fontSize: '10px', color: 'var(--accent-blue-light)' }} onClick={() => moonraker.sendGCode('M221 S100')}>100%</button>
              </div>
            </div>
          </div>
        </div>

        {/* Real-time Temperatures SVG Graph */}
        <div className="glass-card col-8">
          <div className="card-title" style={{ margin: 0, marginBottom: '6px' }}>Real-time Graph</div>
          <div style={{ height: '124px', width: '100%', position: 'relative' }}>
            {tempHistory.length > 1 ? (
              <svg viewBox="0 0 500 200" preserveAspectRatio="none" width="100%" height="100%" style={{ overflow: 'visible' }}>
                {[0, 0.25, 0.5, 0.75, 1].map((r, i) => (
                  <line
                    key={i}
                    x1="0%"
                    y1={`${r * 100}%`}
                    x2="100%"
                    y2={`${r * 100}%`}
                    stroke="rgba(255, 255, 255, 0.04)"
                    strokeWidth="1"
                  />
                ))}

                <path
                  d={getSvgPath('extruder', 500, 200)}
                  fill="none"
                  stroke="var(--accent-blue-light)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />

                <path
                  d={getSvgPath('bed', 500, 200)}
                  fill="none"
                  stroke="var(--accent-orange)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            ) : (
              <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)' }}>
                Waiting for temperature updates...
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '20px', marginTop: '6px', fontSize: '11px', justifyContent: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '10px', height: '4px', background: 'var(--accent-blue-light)' }} />
              <span style={{ color: 'var(--color-text-muted)' }}>Extruder (Max 300°C)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '10px', height: '4px', background: 'var(--accent-orange)' }} />
              <span style={{ color: 'var(--color-text-muted)' }}>Bed (Max 120°C)</span>
            </div>
          </div>
        </div>

        {/* Dashboard Mini Console */}
        <div className="glass-card col-4" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '180px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="card-title" style={{ margin: 0 }}>💻 Mini Console</div>
            <span 
              onClick={() => onNavigate('console')} 
              style={{ fontSize: '11px', color: 'var(--accent-blue-light)', cursor: 'pointer', textDecoration: 'underline' }}
            >
              Full Terminal →
            </span>
          </div>

          <div 
            style={{ 
              background: '#040711', 
              border: '1px solid rgba(255,255,255,0.03)', 
              borderRadius: 'var(--radius-sm)', 
              padding: '6px 8px', 
              fontFamily: 'var(--font-mono)', 
              fontSize: '11px', 
              color: '#34d399', 
              height: '80px', 
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              margin: '4px 0'
            }}
          >
            {miniLogs.length === 0 ? (
              <div style={{ color: 'var(--color-text-darker)', fontStyle: 'italic' }}>Terminal outputs display here...</div>
            ) : (
              miniLogs.map((log, idx) => (
                <div key={idx} style={{ 
                  color: log.startsWith('>') ? 'var(--accent-blue-light)' : log.toLowerCase().startsWith('error') ? 'var(--color-danger)' : '#34d399',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  {log}
                </div>
              ))
            )}
            <div ref={consoleEndRef} />
          </div>

          <div style={{ display: 'flex', gap: '4px' }}>
            <input
              type="text"
              className="input-field"
              placeholder="Send G-code..."
              style={{ padding: '6px 10px', fontSize: '12px', fontFamily: 'var(--font-mono)' }}
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendQuickCmd(cmdInput)}
            />
            <button className="btn btn-primary" style={{ padding: '6px 10px', fontSize: '12px' }} onClick={() => handleSendQuickCmd(cmdInput)}>
              Send
            </button>
          </div>
        </div>

        {/* Active Job Status & Files Shortcut */}
        <div className="glass-card col-8" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '180px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="card-title" style={{ margin: 0 }}>🛠️ Print Job Status</div>
            <span 
              onClick={() => onNavigate('files')} 
              style={{ fontSize: '11px', color: 'var(--accent-blue-light)', cursor: 'pointer', textDecoration: 'underline' }}
            >
              Files Manager →
            </span>
          </div>

          {status.printStats.state === 'printing' || status.printStats.state === 'paused' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flexGrow: 1, justifyContent: 'center' }}>
              <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#fff' }}>
                Printing File: <code style={{ color: 'var(--accent-blue-light)', background: 'transparent', padding: 0 }}>{status.printStats.filename}</code>
              </div>
              
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '11px' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Progress</span>
                  <span style={{ color: 'var(--accent-blue-light)', fontWeight: 'bold' }}>{(status.printStats.progress * 100).toFixed(1)}%</span>
                </div>
                
                <div style={{ width: '100%', height: '6px', background: 'rgba(255, 255, 255, 0.05)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div 
                    style={{ 
                      width: `${status.printStats.progress * 100}%`, 
                      height: '100%', 
                      background: 'var(--accent-blue)',
                      transition: 'width 0.4s ease-out'
                    }} 
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--color-text-muted)' }}>
                <span>Duration: <strong>{formatTime(status.printStats.duration)}</strong></span>
                <span>Remaining: <strong>{status.printStats.progress > 0 ? formatTime(Math.max(0, status.printStats.duration / status.printStats.progress - status.printStats.duration)) : 'Estimating...'}</strong></span>
                <span>Filament: <strong>{(status.printStats.filamentUsed / 1000).toFixed(2)} m</strong></span>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexGrow: 1 }}>
              <span style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>
                No active print job. Choose a file from storage to start printing.
              </span>
              <button 
                className="btn btn-primary" 
                style={{ padding: '10px 16px', fontSize: '13px' }}
                onClick={() => onNavigate('files')}
              >
                Browse Gcode Files
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
