import React, { useState } from 'react';
import { moonraker, type PrinterStatus } from '../services/moonraker';

export const ControlsView: React.FC<{ status: PrinterStatus }> = ({ status }) => {
  const [jogDistance, setJogDistance] = useState<number>(10);
  const [extrudeDistance, setExtrudeDistance] = useState<number>(10);
  const [extrudeSpeed, setExtrudeSpeed] = useState<number>(5); // mm/s
  const [fanSpeed, setFanSpeed] = useState<number>(0);

  const handleHome = (axis: 'all' | 'X' | 'Y' | 'Z') => {
    if (axis === 'all') moonraker.homeAll();
    else if (axis === 'X') moonraker.homeX();
    else if (axis === 'Y') moonraker.homeY();
    else if (axis === 'Z') moonraker.homeZ();
  };

  const handleDisableMotors = () => {
    moonraker.sendGCode('M18');
  };

  const handleMove = (axis: 'X' | 'Y' | 'Z', direction: '+' | '-') => {
    const value = direction === '+' ? jogDistance : -jogDistance;
    moonraker.moveAxis(axis, value);
  };

  const handleExtrude = (direction: 'extrude' | 'retract') => {
    const speed = extrudeSpeed * 60; // Convert to F (mm/min)
    if (direction === 'extrude') {
      moonraker.extrude(extrudeDistance, speed);
    } else {
      moonraker.retract(extrudeDistance, speed);
    }
  };

  const handleFanChange = (speedPercent: number) => {
    setFanSpeed(speedPercent);
    // Convert 0-100% to 0-255 S parameter
    const sVal = Math.round((speedPercent / 100) * 255);
    moonraker.sendGCode(`M106 S${sVal}`);
  };

  return (
    <div className="dashboard-grid">
      
      {/* Homing & Main Controls */}
      <div className="glass-card col-6" style={{ minHeight: '340px' }}>
        <div className="card-title">Homing & Motors</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '24px' }}>
          <button className="btn btn-primary" onClick={() => handleHome('all')}>
            Home All (XYZ)
          </button>
          <button className="btn" onClick={() => handleHome('X')}>Home X</button>
          <button className="btn" onClick={() => handleHome('Y')}>Home Y</button>
          <button className="btn" onClick={() => handleHome('Z')}>Home Z</button>
          <button className="btn btn-emergency" style={{ backgroundColor: 'transparent', border: '1px solid var(--color-danger)', color: 'var(--color-danger)', boxShadow: 'none' }} onClick={handleDisableMotors}>
            Disable Motors
          </button>
        </div>

        {/* Jog Distance Select */}
        <div style={{ marginBottom: '20px' }}>
          <div style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Move Distance (mm)</div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {[0.1, 1, 10, 50, 100].map((dist) => (
              <button
                key={dist}
                className={`btn ${jogDistance === dist ? 'btn-accent' : ''}`}
                style={{ padding: '8px 12px', flexGrow: 1 }}
                onClick={() => setJogDistance(dist)}
              >
                {dist}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Jog Toolhead Pad */}
      <div className="glass-card col-6" style={{ minHeight: '340px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div className="card-title" style={{ width: '100%' }}>Jog Toolhead</div>
        
        <div style={{ display: 'flex', gap: '40px', alignItems: 'center', marginTop: '10px' }}>
          
          {/* X/Y Jog Circle */}
          <div style={{ position: 'relative', width: '180px', height: '180px', background: 'rgba(255,255,255,0.02)', borderRadius: '50%', border: '1px solid var(--border-color)' }}>
            {/* Y+ Button */}
            <button 
              className="btn" 
              style={{ position: 'absolute', top: '10px', left: '50%', transform: 'translateX(-50%)', borderRadius: '50%', width: '40px', height: '40px', padding: 0 }}
              onClick={() => handleMove('Y', '+')}
              title="Move Y Forward"
            >
              Y+
            </button>
            {/* X- Button */}
            <button 
              className="btn" 
              style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', borderRadius: '50%', width: '40px', height: '40px', padding: 0 }}
              onClick={() => handleMove('X', '-')}
              title="Move X Left"
            >
              X-
            </button>
            {/* Center Home */}
            <button 
              className="btn btn-primary" 
              style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', borderRadius: '50%', width: '50px', height: '50px', padding: 0 }}
              onClick={() => handleHome('all')}
              title="Home All"
            >
              Home
            </button>
            {/* X+ Button */}
            <button 
              className="btn" 
              style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', borderRadius: '50%', width: '40px', height: '40px', padding: 0 }}
              onClick={() => handleMove('X', '+')}
              title="Move X Right"
            >
              X+
            </button>
            {/* Y- Button */}
            <button 
              className="btn" 
              style={{ position: 'absolute', bottom: '10px', left: '50%', transform: 'translateX(-50%)', borderRadius: '50%', width: '40px', height: '40px', padding: 0 }}
              onClick={() => handleMove('Y', '-')}
              title="Move Y Backward"
            >
              Y-
            </button>
          </div>

          {/* Z Jog Bar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
            <div style={{ fontSize: '13px', fontWeight: 'bold' }}>Z Axis</div>
            <button 
              className="btn" 
              style={{ borderRadius: 'var(--radius-md)', width: '45px', height: '45px', padding: 0 }}
              onClick={() => handleMove('Z', '+')}
              title="Move Z Up"
            >
              Z+
            </button>
            <button 
              className="btn" 
              style={{ borderRadius: 'var(--radius-md)', width: '45px', height: '45px', padding: 0 }}
              onClick={() => handleMove('Z', '-')}
              title="Move Z Down"
            >
              Z-
            </button>
          </div>
        </div>
      </div>

      {/* Extruder Jog (Filament Control) */}
      <div className="glass-card col-6">
        <div className="card-title">Extrusion (Filament)</div>
        
        <div style={{ display: 'flex', gap: '20px', flexDirection: 'column' }}>
          
          {/* Distance selection */}
          <div>
            <div style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Length (mm)</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[1, 5, 10, 50, 100].map((dist) => (
                <button
                  key={dist}
                  className={`btn ${extrudeDistance === dist ? 'btn-accent' : ''}`}
                  style={{ padding: '8px 12px', flexGrow: 1 }}
                  onClick={() => setExtrudeDistance(dist)}
                >
                  {dist}
                </button>
              ))}
            </div>
          </div>

          {/* Speed selection */}
          <div>
            <div style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Speed (mm/s)</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[1, 2, 5, 10].map((spd) => (
                <button
                  key={spd}
                  className={`btn ${extrudeSpeed === spd ? 'btn-accent' : ''}`}
                  style={{ padding: '8px 12px', flexGrow: 1 }}
                  onClick={() => setExtrudeSpeed(spd)}
                >
                  {spd}
                </button>
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
            <button 
              className="btn btn-primary" 
              style={{ flexGrow: 1, padding: '12px' }}
              onClick={() => handleExtrude('extrude')}
              disabled={status.extruder.temperature < 170}
              title={status.extruder.temperature < 170 ? 'Extruder is too cold (< 170°C)' : ''}
            >
              Extrude
            </button>
            <button 
              className="btn" 
              style={{ flexGrow: 1, padding: '12px', border: '1px solid rgba(255,255,255,0.1)' }}
              onClick={() => handleExtrude('retract')}
              disabled={status.extruder.temperature < 170}
              title={status.extruder.temperature < 170 ? 'Extruder is too cold (< 170°C)' : ''}
            >
              Retract
            </button>
          </div>

          {status.extruder.temperature < 170 && (
            <div style={{ fontSize: '12px', color: 'var(--color-danger)', textAlign: 'center' }}>
              ⚠️ Cold extrusion prevented. Heat Extruder above 170°C first.
            </div>
          )}
        </div>
      </div>

      {/* Fan Speed Panel */}
      <div className="glass-card col-6">
        <div className="card-title">Fan Control</div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', justifyContent: 'center', height: '100%' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ color: 'var(--color-text-muted)', fontSize: '14px' }}>Part Cooling Fan</span>
              <span style={{ fontWeight: 'bold', color: 'var(--accent-cyan)' }}>{fanSpeed}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={fanSpeed}
              onChange={(e) => handleFanChange(Number(e.target.value))}
              style={{
                width: '100%',
                height: '6px',
                background: 'rgba(255, 255, 255, 0.1)',
                borderRadius: '5px',
                outline: 'none',
                cursor: 'pointer',
                accentColor: 'var(--accent-cyan)'
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn" style={{ flexGrow: 1 }} onClick={() => handleFanChange(0)}>Off</button>
            <button className="btn" style={{ flexGrow: 1 }} onClick={() => handleFanChange(25)}>25%</button>
            <button className="btn" style={{ flexGrow: 1 }} onClick={() => handleFanChange(50)}>50%</button>
            <button className="btn" style={{ flexGrow: 1 }} onClick={() => handleFanChange(100)}>100%</button>
          </div>
        </div>
      </div>

    </div>
  );
};
