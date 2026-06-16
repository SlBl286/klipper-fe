import React, { useState, useRef, useEffect } from 'react';
import { moonraker } from '../services/moonraker';

export const ConsoleView: React.FC = () => {
  const [commandInput, setCommandInput] = useState('');
  const [consoleLogs, setConsoleLogs] = useState<string[]>([]);
  const consoleEndRef = useRef<HTMLDivElement>(null);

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
      <div style={{ display: 'flex', gap: '10px' }}>
        <input
          type="text"
          className="input-field"
          placeholder="Send G-code command (e.g. G28 X0, M106 S255)..."
          style={{ fontFamily: 'var(--font-mono)' }}
          value={commandInput}
          onChange={(e) => setCommandInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSendCommand()}
        />
        <button className="btn btn-primary" style={{ padding: '12px 24px' }} onClick={() => handleSendCommand()}>
          Send
        </button>
      </div>

    </div>
  );
};
