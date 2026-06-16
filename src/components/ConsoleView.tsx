import React, { useState, useRef, useEffect } from 'react';
import { moonraker } from '../services/moonraker';

export const ConsoleView: React.FC = () => {
  const [commandInput, setCommandInput] = useState('');
  const [consoleLogs, setConsoleLogs] = useState<string[]>([]);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  // Autocomplete suggestions states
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
    setCommandInput(val);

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
    const parts = commandInput.split(' ');
    parts[0] = name;
    const completed = parts.join(' ') + ' ';
    setCommandInput(completed);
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
        handleSendCommand();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const query = commandInput.trim().toUpperCase();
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
    if (commandInput.trim() && !commandInput.includes(' ')) {
      handleInputChange(commandInput);
    }
  };

  // Subscribe to notify_gcode_response and local service logs
  useEffect(() => {
    // Add local logger callback
    const unsubscribeLog = moonraker.addLogListener((logLine) => {
      setConsoleLogs((prev) => [...prev, logLine]);
    });

    return () => {
      unsubscribeLog();
    };
  }, []);

  // Autoscroll to bottom on new logs
  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [consoleLogs]);

  const handleSendCommand = (cmd: string = commandInput) => {
    const cleanCmd = cmd.trim();
    if (!cleanCmd) return;

    moonraker.sendGCode(cleanCmd)
      .then((res) => {
        if (res && typeof res === 'string') {
          setConsoleLogs((prev) => [...prev, res]);
        }
      })
      .catch((err) => {
        setConsoleLogs((prev) => [...prev, `Error: ${err.message || JSON.stringify(err)}`]);
      });

    if (cmd === commandInput) {
      setCommandInput('');
    }
  };

  const handleClearConsole = () => {
    setConsoleLogs([]);
  };

  return (
    <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 180px)' }}>
      <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>Console Terminal</span>
        <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={handleClearConsole}>
          Clear Console
        </button>
      </div>

      {/* Terminal logs list */}
      <div 
        style={{ 
          flexGrow: 1, 
          background: '#040711', 
          border: '1px solid rgba(255,255,255,0.05)', 
          borderRadius: 'var(--radius-md)', 
          padding: '16px', 
          overflowY: 'auto', 
          fontFamily: 'var(--font-mono)', 
          fontSize: '13px', 
          color: '#34d399', 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '6px',
          boxShadow: 'inset 0 4px 15px rgba(0,0,0,0.6)'
        }}
      >
        {consoleLogs.length === 0 ? (
          <div style={{ color: 'var(--color-text-darker)', fontStyle: 'italic' }}>
            Terminal idle. Send G-code commands or trigger actions...
          </div>
        ) : (
          consoleLogs.map((log, index) => {
            const isCommand = log.startsWith('>');
            const isError = log.toLowerCase().startsWith('error');
            let color = '#34d399'; // default response green
            if (isCommand) color = 'var(--accent-purple)'; // command purple
            else if (isError) color = 'var(--color-danger)'; // error red

            return (
              <div 
                key={index} 
                style={{ 
                  color, 
                  whiteSpace: 'pre-wrap', 
                  wordBreak: 'break-all',
                  paddingLeft: isCommand ? '0px' : '12px',
                  borderLeft: isCommand ? 'none' : '2px solid rgba(52, 211, 153, 0.2)'
                }}
              >
                {log}
              </div>
            );
          })
        )}
        <div ref={consoleEndRef} />
      </div>

      {/* Quick command buttons */}
      <div style={{ display: 'flex', gap: '8px', margin: '16px 0 12px 0', flexWrap: 'wrap' }}>
        <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSendCommand('G28')}>G28 (Home All)</button>
        <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSendCommand('M114')}>M114 (Get Pos)</button>
        <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSendCommand('M105')}>M105 (Get Temp)</button>
        <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSendCommand('M115')}>M115 (Firmware)</button>
        <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSendCommand('M84')}>M84 (Stop Motors)</button>
      </div>

      {/* Terminal command input */}
      <div style={{ display: 'flex', gap: '10px', position: 'relative' }}>
        <div style={{ position: 'relative', flexGrow: 1, display: 'flex' }}>
          <input
            type="text"
            className="input-field"
            placeholder="Send G-code command (e.g. G28 X0, M106 S255)..."
            style={{ fontFamily: 'var(--font-mono)', width: '100%' }}
            value={commandInput}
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
                maxHeight: '200px',
                overflowY: 'auto',
                zIndex: 50,
                padding: '4px'
              }}
            >
              {filteredMatches.map((match, idx) => (
                <div
                  key={match.name}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    background: idx === activeSuggestionIndex ? 'var(--accent-blue)' : 'transparent',
                    color: idx === activeSuggestionIndex ? '#fff' : 'var(--color-text-main)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: '12px',
                    fontSize: '12px',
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
                        fontSize: '10px', 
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
        <button className="btn btn-primary" style={{ padding: '12px 24px' }} onClick={() => handleSendCommand()}>
          Send
        </button>
      </div>

    </div>
  );
};
