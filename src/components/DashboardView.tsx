import React, { useState, useEffect, useRef } from 'react';
import { moonraker, type PrinterStatus } from '../services/moonraker';
import { GCodeThumbnail, getCachedMetadata } from './GCodeThumbnail';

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
  const [currentFileMeta, setCurrentFileMeta] = useState<any>(null);

  // Fetch G-code metadata for currently printing file
  useEffect(() => {
    if (status.printStats.filename) {
      getCachedMetadata(status.printStats.filename)
        .then((meta) => setCurrentFileMeta(meta))
        .catch((err) => {
          console.warn('Could not fetch active print file metadata:', err);
          setCurrentFileMeta(null);
        });
    } else {
      setCurrentFileMeta(null);
    }
  }, [status.printStats.filename]);

  
  // Dashboard Mini Console States
  const [cmdInput, setCmdInput] = useState('');
  const [miniLogs, setMiniLogs] = useState<string[]>([]);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  // Autocomplete suggestions states for mini-console
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filteredMatches, setFilteredMatches] = useState<{ name: string; help: string }[]>([]);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);

  const FALLBACK_COMMANDS: Record<string, string> = {
    'G0': 'Non-extrusion move',
    'G1': 'Coordinated movement (extrusion)',
    'G2': 'Clockwise arc move',
    'G3': 'Counter-clockwise arc move',
    'G4': 'Dwell (pause execution)',
    'G28': 'Home all or specified axes',
    'G29': 'Bed mesh calibration',
    'G90': 'Set absolute positioning',
    'G91': 'Set relative positioning',
    'G92': 'Set position (offset coordinates)',
    'M82': 'Set extruder to absolute mode',
    'M83': 'Set extruder to relative mode',
    'M84': 'Disable stepper motors',
    'M104': 'Set extruder temperature (no wait)',
    'M105': 'Get temperatures',
    'M106': 'Set fan speed',
    'M107': 'Turn fan off',
    'M109': 'Set extruder temperature and wait',
    'M112': 'Emergency stop',
    'M114': 'Get current toolhead position',
    'M115': 'Get firmware version and capabilities',
    'M117': 'Display message on LCD',
    'M140': 'Set bed temperature (no wait)',
    'M190': 'Set bed temperature and wait',
    'M220': 'Set speed factor override percentage',
    'M221': 'Set extrude factor override percentage',
    'SET_LED': 'Set LED color and brightness parameters',
    'SET_HEATER_TEMPERATURE': 'Set temperature for a heater',
    'GET_POSITION': 'Get printer stepper positions',
    'BED_MESH_CALIBRATE': 'Perform bed mesh calibration',
    'BED_MESH_CLEAR': 'Clear active bed mesh profile',
    'BED_MESH_PROFILE': 'Manage bed mesh profiles',
    'SAVE_CONFIG': 'Save current configuration to printer.cfg and restart',
    'FIRMWARE_RESTART': 'Restart the host firmware (Klippy)',
    'RESTART': 'Restart the Klipper host software',
    'STATUS': 'Get Klipper printer status',
    'CANCEL_PRINT': 'Cancel the active print job',
    'PAUSE': 'Pause the active print job',
    'RESUME': 'Resume the paused print job',
    'SET_GCODE_OFFSET': 'Set Z-axis or other coordinate offset',
    'QUERY_ENDSTOPS': 'Query endstop trigger status',
    'PID_CALIBRATE': 'Run PID calibration on a heater'
  };

  const getCommandsMap = () => {
    return {
      ...FALLBACK_COMMANDS,
      ...moonraker.gcodeHelp
    };
  };

  const handleInputChange = (val: string) => {
    setCmdInput(val);

    const firstWord = val.split(' ')[0] || '';
    if (val.trim() && !val.includes(' ')) {
      const query = firstWord.toUpperCase();
      const allCmds = getCommandsMap();
      const matches = Object.keys(allCmds)
        .filter((cmd) => cmd.toUpperCase().startsWith(query))
        .map((cmd) => ({ name: cmd, help: allCmds[cmd] }))
        .sort((a, b) => a.name.localeCompare(b.name));

      setFilteredMatches(matches);
      setShowSuggestions(true);
      setActiveSuggestionIndex(0);
    } else {
      setShowSuggestions(false);
      setFilteredMatches([]);
    }
  };

  const selectSuggestion = (name: string) => {
    const parts = cmdInput.split(' ');
    parts[0] = name;
    const completed = parts.join(' ') + ' ';
    setCmdInput(completed);
    setShowSuggestions(false);
    setFilteredMatches([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggestions && filteredMatches.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveSuggestionIndex((prev) => (prev + 1) % filteredMatches.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveSuggestionIndex((prev) => (prev - 1 + filteredMatches.length) % filteredMatches.length);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        selectSuggestion(filteredMatches[activeSuggestionIndex].name);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        selectSuggestion(filteredMatches[activeSuggestionIndex].name);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setShowSuggestions(false);
      }
    } else {
      if (e.key === 'Enter') {
        handleSendQuickCmd(cmdInput);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const query = cmdInput.trim().toUpperCase();
        const allCmds = getCommandsMap();
        const matches = Object.keys(allCmds)
          .filter((cmd) => cmd.toUpperCase().startsWith(query))
          .map((cmd) => ({ name: cmd, help: allCmds[cmd] }))
          .sort((a, b) => a.name.localeCompare(b.name));

        if (matches.length > 0) {
          setFilteredMatches(matches);
          setShowSuggestions(true);
          setActiveSuggestionIndex(0);
        }
      }
    }
  };

  const handleBlur = () => {
    setTimeout(() => {
      setShowSuggestions(false);
    }, 150);
  };

  const handleFocus = () => {
    if (cmdInput.trim() && !cmdInput.includes(' ')) {
      handleInputChange(cmdInput);
    }
  };

  // Tuning sliders states (Fan, Speed, Flow)
  const [fanSpeed, setFanSpeed] = useState<number>(0);

  // Collect temperature history for the chart
  useEffect(() => {
    setTempHistory((prev) => {
      const now = Date.now();
      const newPoint: any = {
        time: now,
        extruder: status.extruder.temperature,
        bed: status.heaterBed.temperature,
      };

      // Add all dynamic sensors to the history point
      for (const [name, temp] of Object.entries(status.sensors)) {
        newPoint[name] = temp;
      }

      const newHistory = [...prev, newPoint];
      if (newHistory.length > 40) {
        newHistory.shift();
      }
      return newHistory;
    });
  }, [status.extruder.temperature, status.heaterBed.temperature, status.sensors]);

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
    return () => {
      unsubscribe();
    };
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

  const getSvgPath = (key: string, width: number, height: number) => {
    if (tempHistory.length < 2) return '';
    const maxTemp = key === 'extruder' ? 300 : key === 'bed' ? 120 : 100;
    const points = tempHistory
      .filter((d: any) => d[key] !== undefined)
      .map((d: any, index) => {
        const x = (index / (tempHistory.length - 1)) * width;
        const y = height - (d[key] / maxTemp) * height;
        return `${x},${y}`;
      });
    return points.length > 1 ? `M ${points.join(' L ')}` : '';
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
        
        {/* UNIFIED CARD: Temperatures & Heaters & Graph */}
        <div className="glass-card col-8" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
            <div className="card-title" style={{ margin: 0 }}>🌡️ Temperatures & Sensors</div>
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

          <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginTop: '4px' }}>
            {/* Left side: Controls and list of current values */}
            <div style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* Extruder */}
              <div style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '2px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--accent-blue-light)', fontWeight: 600 }}>EXTRUDER</span>
                  <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Target: {status.extruder.target.toFixed(0)}°</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '24px', fontWeight: 'bold', color: '#fff' }}>{status.extruder.temperature.toFixed(0)}°C</span>
                  <div style={{ display: 'flex', gap: '3px' }}>
                    <input
                      type="number"
                      className="input-field"
                      placeholder="200"
                      style={{ padding: '4px 6px', fontSize: '11px', textAlign: 'center', width: '45px', minHeight: '26px' }}
                      value={extTargetInput}
                      onChange={(e) => setExtTargetInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSetExtruderTemp(Number(extTargetInput))}
                    />
                    <button className="btn btn-primary" style={{ padding: '4px 8px', fontSize: '10px', minHeight: '26px' }} onClick={() => handleSetExtruderTemp(Number(extTargetInput))}>Set</button>
                    <button className="btn" style={{ padding: '4px 6px', fontSize: '10px', color: 'var(--color-danger)', minHeight: '26px' }} onClick={() => handleSetExtruderTemp(0)}>Off</button>
                  </div>
                </div>
              </div>

              {/* Bed */}
              <div style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '2px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--accent-orange)', fontWeight: 600 }}>HEATED BED</span>
                  <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Target: {status.heaterBed.target.toFixed(0)}°</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '24px', fontWeight: 'bold', color: '#fff' }}>{status.heaterBed.temperature.toFixed(0)}°C</span>
                  <div style={{ display: 'flex', gap: '3px' }}>
                    <input
                      type="number"
                      className="input-field"
                      placeholder="60"
                      style={{ padding: '4px 6px', fontSize: '11px', textAlign: 'center', width: '45px', minHeight: '26px' }}
                      value={bedTargetInput}
                      onChange={(e) => setBedTargetInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSetBedTemp(Number(bedTargetInput))}
                    />
                    <button className="btn btn-primary" style={{ padding: '4px 8px', fontSize: '10px', minHeight: '26px' }} onClick={() => handleSetBedTemp(Number(bedTargetInput))}>Set</button>
                    <button className="btn" style={{ padding: '4px 6px', fontSize: '10px', color: 'var(--color-danger)', minHeight: '26px' }} onClick={() => handleSetBedTemp(0)}>Off</button>
                  </div>
                </div>
              </div>

              {/* Dynamic sensors (e.g. MCU Temp) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {Object.keys(status.sensors).length === 0 ? (
                  <div style={{ fontSize: '11px', color: 'var(--color-text-darker)', fontStyle: 'italic', padding: '4px 0' }}>
                    No dynamic sensors detected.
                  </div>
                ) : (
                  Object.entries(status.sensors).map(([name, temp]) => (
                    <div 
                      key={name} 
                      style={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center', 
                        padding: '6px 8px', 
                        background: 'rgba(255,255,255,0.01)', 
                        borderRadius: '4px',
                        border: '1px solid rgba(255,255,255,0.02)'
                      }}
                    >
                      <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', textTransform: 'uppercase', fontWeight: 500 }}>
                        📟 {name.replace(/_|-/g, ' ')}
                      </span>
                      <span style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--color-success)' }}>
                        {temp.toFixed(1)}°C
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right side: SVB scrollable temperature graph */}
            <div style={{ flex: '1.5 1 320px', display: 'flex', flexDirection: 'column', gap: '8px', justifyContent: 'center' }}>
              <div style={{ height: '144px', width: '100%', position: 'relative' }}>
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

                    {/* Dynamic curves for temperature sensors */}
                    {Object.keys(status.sensors).map((sensorName, i) => (
                      <path
                        key={sensorName}
                        d={getSvgPath(sensorName, 500, 200)}
                        fill="none"
                        stroke={i === 0 ? 'var(--color-success)' : 'var(--color-warning)'}
                        strokeWidth="2.2"
                        strokeDasharray={i > 0 ? '4,4' : undefined}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                  </svg>
                ) : (
                  <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)' }}>
                    Waiting for temperature updates...
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: '14px', marginTop: '4px', fontSize: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <div style={{ width: '10px', height: '4px', background: 'var(--accent-blue-light)' }} />
                  <span style={{ color: 'var(--color-text-muted)' }}>Extruder (300°C)</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <div style={{ width: '10px', height: '4px', background: 'var(--accent-orange)' }} />
                  <span style={{ color: 'var(--color-text-muted)' }}>Bed (120°C)</span>
                </div>
                {Object.keys(status.sensors).map((sensorName, i) => (
                  <div key={sensorName} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <div style={{ width: '10px', height: '4px', background: i === 0 ? 'var(--color-success)' : 'var(--color-warning)' }} />
                    <span style={{ color: 'var(--color-text-muted)' }}>{sensorName.replace(/_|-/g, ' ')} (100°C)</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Motion Control & Homing & Babystepping */}
        <div className="glass-card col-4" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '200px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="card-title" style={{ margin: 0 }}>🕹️ Motion Control</div>
            <span 
              onClick={() => onNavigate('controls')} 
              style={{ fontSize: '11px', color: 'var(--accent-blue-light)', cursor: 'pointer', textDecoration: 'underline' }}
            >
              Panel →
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '4px' }}>
              <span>X: <strong style={{ color: '#fff' }}>{status.toolhead.position[0].toFixed(1)}</strong></span>
              <span>Y: <strong style={{ color: '#fff' }}>{status.toolhead.position[1].toFixed(1)}</strong></span>
              <span>Z: <strong style={{ color: '#fff' }}>{status.toolhead.position[2].toFixed(3)}</strong></span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', fontSize: '11px', marginTop: '2px' }}>
              <span 
                style={{ color: 'var(--color-warning)', cursor: 'pointer' }}
                onClick={() => moonraker.sendGCode('M18')}
                title="Unlock stepper motors"
              >
                🔓 Unlock Steppers
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
            {/* Quick Homing Grid */}
            <div style={{ display: 'flex', gap: '4px' }}>
              <button className="btn" style={{ padding: '6px', fontSize: '10px', flex: 1.2 }} onClick={() => moonraker.homeAll()} title="Home All">🏡 Home All</button>
              <button className="btn" style={{ padding: '6px', fontSize: '10px', flex: 0.8 }} onClick={() => moonraker.sendGCode('G28 X')} title="Home X">X</button>
              <button className="btn" style={{ padding: '6px', fontSize: '10px', flex: 0.8 }} onClick={() => moonraker.sendGCode('G28 Y')} title="Home Y">Y</button>
              <button className="btn" style={{ padding: '6px', fontSize: '10px', flex: 0.8 }} onClick={() => moonraker.sendGCode('G28 Z')} title="Home Z">Z</button>
            </div>
            
            {/* Z-Offsets */}
            <div style={{ display: 'flex', gap: '4px' }}>
              <button className="btn btn-accent" style={{ padding: '6px 8px', fontSize: '10px', flex: 1, fontWeight: 'bold' }} onClick={() => handleBabystep('+')}>
                Z +0.05
              </button>
              <button className="btn btn-accent" style={{ padding: '6px 8px', fontSize: '10px', flex: 1, fontWeight: 'bold' }} onClick={() => handleBabystep('-')}>
                Z -0.05
              </button>
            </div>
          </div>
        </div>

        {/* Card 3: Printer Tuning & Speeds */}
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

        {/* Card 4: Print Job Status & Files Shortcut */}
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
            <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexGrow: 1, justifyContent: 'center' }}>
              {/* Active Print Thumbnail */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <GCodeThumbnail 
                  filename={status.printStats.filename} 
                  size={80} 
                  style={{
                    borderRadius: '6px',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    background: 'rgba(0,0,0,0.25)',
                    boxShadow: 'inset 0 0 10px rgba(0,0,0,0.5)'
                  }}
                />
              </div>

              {/* Progress and Stats Details */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#fff', wordBreak: 'break-all' }}>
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

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--color-text-muted)', marginBottom: '4px' }}>
                  <span>Duration: <strong style={{ color: '#fff' }}>{formatTime(status.printStats.duration)}</strong></span>
                  <span>Filament: <strong style={{ color: '#fff' }}>{(status.printStats.filamentUsed / 1000).toFixed(2)} m</strong></span>
                </div>

                {/* 3-Column Remaining Estimators Grid */}
                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'repeat(3, 1fr)', 
                  gap: '8px', 
                  padding: '8px', 
                  background: 'rgba(0, 0, 0, 0.2)', 
                  borderRadius: '6px', 
                  border: '1px solid rgba(255,255,255,0.03)',
                  marginTop: '4px'
                }}>
                  {/* Slicer ETA */}
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '9px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Slicer ETA</div>
                    <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#fff', marginTop: '2px' }}>
                      {currentFileMeta?.estimated_time 
                        ? formatTime(Math.max(0, currentFileMeta.estimated_time - status.printStats.duration)) 
                        : 'N/A'}
                    </div>
                    <div style={{ fontSize: '9px', color: 'var(--color-text-darker)', marginTop: '1px' }}>
                      Total: {currentFileMeta?.estimated_time ? formatTime(currentFileMeta.estimated_time) : 'N/A'}
                    </div>
                  </div>

                  {/* File ETA */}
                  <div style={{ textAlign: 'center', borderLeft: '1px solid rgba(255,255,255,0.05)', borderRight: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ fontSize: '9px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px' }}>File ETA</div>
                    <div style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--accent-blue-light)', marginTop: '2px' }}>
                      {status.printStats.progress > 0 
                        ? formatTime(Math.max(0, status.printStats.duration / status.printStats.progress - status.printStats.duration)) 
                        : 'Estimating...'}
                    </div>
                    <div style={{ fontSize: '9px', color: 'var(--color-text-darker)', marginTop: '1px' }}>
                      By byte position
                    </div>
                  </div>

                  {/* Filament ETA */}
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '9px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Filament ETA</div>
                    <div style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--accent-cyan, #06b6d4)', marginTop: '2px' }}>
                      {currentFileMeta?.filament_total && status.printStats.filamentUsed > 0 
                        ? formatTime(Math.max(0, status.printStats.duration * (currentFileMeta.filament_total / status.printStats.filamentUsed) - status.printStats.duration)) 
                        : 'Estimating...'}
                    </div>
                    <div style={{ fontSize: '9px', color: 'var(--color-text-darker)', marginTop: '1px' }}>
                      Total: {currentFileMeta?.filament_total ? `${(currentFileMeta.filament_total / 1000).toFixed(1)}m` : 'N/A'}
                    </div>
                  </div>
                </div>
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

        {/* Card 5: Full-width Dashboard Console (col-12, adapted from col-4) */}
        <div className="glass-card col-12" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '180px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="card-title" style={{ margin: 0 }}>💻 Live Console Log</div>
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
              padding: '8px 10px', 
              fontFamily: 'var(--font-mono)', 
              fontSize: '11px', 
              color: '#34d399', 
              height: '96px', 
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              margin: '6px 0'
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

          <div style={{ display: 'flex', gap: '6px', position: 'relative' }}>
            <div style={{ position: 'relative', flexGrow: 1, display: 'flex' }}>
              <input
                type="text"
                className="input-field"
                placeholder="Send G-code command..."
                style={{ padding: '8px 12px', fontSize: '12px', fontFamily: 'var(--font-mono)', width: '100%' }}
                value={cmdInput}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={handleBlur}
                onFocus={handleFocus}
              />
              {showSuggestions && filteredMatches.length > 0 && (
                <div 
                  style={{
                    position: 'absolute',
                    bottom: 'calc(100% + 6px)',
                    left: 0,
                    right: 0,
                    background: 'rgba(15, 23, 42, 0.95)',
                    backdropFilter: 'blur(12px)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: '0 -4px 20px rgba(0,0,0,0.5)',
                    maxHeight: '180px',
                    overflowY: 'auto',
                    zIndex: 50,
                    padding: '4px'
                  }}
                >
                  {filteredMatches.map((match, idx) => (
                    <div
                      key={match.name}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-sm)',
                        cursor: 'pointer',
                        background: idx === activeSuggestionIndex ? 'var(--accent-blue)' : 'transparent',
                        color: idx === activeSuggestionIndex ? '#fff' : 'var(--color-text-main)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        gap: '12px',
                        fontSize: '11px',
                        fontFamily: 'var(--font-mono)'
                      }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectSuggestion(match.name);
                      }}
                      onMouseEnter={() => setActiveSuggestionIndex(idx)}
                    >
                      <strong style={{ color: idx === activeSuggestionIndex ? '#fff' : 'var(--accent-blue-light)' }}>
                        {match.name}
                      </strong>
                      {match.help && (
                        <span 
                          style={{ 
                            fontSize: '9px', 
                            color: idx === activeSuggestionIndex ? 'rgba(255,255,255,0.7)' : 'var(--color-text-muted)', 
                            textOverflow: 'ellipsis', 
                            overflow: 'hidden', 
                            whiteSpace: 'nowrap',
                            maxWidth: '70%'
                          }}
                        >
                          {match.help}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button className="btn btn-primary" style={{ padding: '8px 14px', fontSize: '12px' }} onClick={() => handleSendQuickCmd(cmdInput)}>
              Send Command
            </button>
          </div>
        </div>


      </div>
    </div>
  );
};
