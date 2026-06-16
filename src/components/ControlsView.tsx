import React, { useState } from 'react';
import { moonraker, type PrinterStatus } from '../services/moonraker';

export const ControlsView: React.FC<{ status: PrinterStatus }> = ({ status }) => {
  const [jogDistance, setJogDistance] = useState<number>(10);
  const [extrudeDistance, setExtrudeDistance] = useState<number>(10);
  const [extrudeSpeed, setExtrudeSpeed] = useState<number>(5); // mm/s
  const [fanSpeed, setFanSpeed] = useState<number>(0);

  // LED Controller States
  const [ledName, setLedName] = useState<string>('LED_Light');
  const [ledType, setLedType] = useState<'monochrome' | 'rgbw'>('monochrome');
  const [ledColor, setLedColor] = useState<string>('#ffffff');
  const [ledRed, setLedRed] = useState<number>(255);
  const [ledGreen, setLedGreen] = useState<number>(255);
  const [ledBlue, setLedBlue] = useState<number>(255);
  const [ledWhite, setLedWhite] = useState<number>(0);

  const sendLedCommand = (name: string, r: number, g: number, b: number, w: number, type: 'monochrome' | 'rgbw') => {
    const rf = (r / 255).toFixed(3);
    const gf = (g / 255).toFixed(3);
    const bf = (b / 255).toFixed(3);
    const wf = (w / 255).toFixed(3);
    
    if (type === 'monochrome') {
      moonraker.sendGCode(`SET_LED LED=${name} WHITE=${wf}`);
    } else {
      let cmd = `SET_LED LED=${name} RED=${rf} GREEN=${gf} BLUE=${bf}`;
      if (w > 0) {
        cmd += ` WHITE=${wf}`;
      }
      moonraker.sendGCode(cmd);
    }
  };

  const handleColorSliderChange = (type: 'r' | 'g' | 'b' | 'w', val: number) => {
    let nr = ledRed;
    let ng = ledGreen;
    let nb = ledBlue;
    let nw = ledWhite;
    
    if (type === 'r') {
      nr = val;
      setLedRed(val);
    } else if (type === 'g') {
      ng = val;
      setLedGreen(val);
    } else if (type === 'b') {
      nb = val;
      setLedBlue(val);
    } else if (type === 'w') {
      nw = val;
      setLedWhite(val);
    }

    const hex = '#' + [nr, ng, nb].map(x => {
      const hexStr = x.toString(16);
      return hexStr.length === 1 ? '0' + hexStr : hexStr;
    }).join('');
    setLedColor(hex);

    sendLedCommand(ledName, nr, ng, nb, nw, ledType);
  };

  const handleColorPickerChange = (hex: string) => {
    setLedColor(hex);
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    
    setLedRed(r);
    setLedGreen(g);
    setLedBlue(b);
    
    sendLedCommand(ledName, r, g, b, ledWhite, ledType);
  };

  const handleLedPreset = (r: number, g: number, b: number, w: number) => {
    setLedRed(r);
    setLedGreen(g);
    setLedBlue(b);
    setLedWhite(w);

    const hex = '#' + [r, g, b].map(x => {
      const hexStr = x.toString(16);
      return hexStr.length === 1 ? '0' + hexStr : hexStr;
    }).join('');
    setLedColor(hex);

    sendLedCommand(ledName, r, g, b, w, ledType);
  };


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

      {/* LED Control Panel */}
      <div className="glass-card col-6">
        <div className="card-title">💡 LED Control</div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* LED Mode Switcher */}
          <div style={{ display: 'flex', gap: '6px', background: 'rgba(0,0,0,0.15)', padding: '2px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
            <button 
              className="btn" 
              style={{ 
                flex: 1, 
                padding: '6px 10px', 
                fontSize: '11px', 
                border: 'none',
                background: ledType === 'monochrome' ? 'var(--accent-blue)' : 'transparent',
                color: '#fff',
                minHeight: '26px'
              }} 
              onClick={() => setLedType('monochrome')}
            >
              Monochrome (White-only)
            </button>
            <button 
              className="btn" 
              style={{ 
                flex: 1, 
                padding: '6px 10px', 
                fontSize: '11px', 
                border: 'none',
                background: ledType === 'rgbw' ? 'var(--accent-blue)' : 'transparent',
                color: '#fff',
                minHeight: '26px'
              }} 
              onClick={() => setLedType('rgbw')}
            >
              RGB / RGBW
            </button>
          </div>

          {/* LED Name and Color Picker row */}
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '11px', color: 'var(--color-text-muted)', display: 'block', marginBottom: '4px' }}>
                LED Strip Name
              </label>
              <input
                type="text"
                className="input-field"
                style={{ padding: '8px 10px', fontSize: '12px' }}
                value={ledName}
                onChange={(e) => setLedName(e.target.value)}
                placeholder="e.g. LED_Light, sb_leds"
              />
            </div>
            {ledType === 'rgbw' && (
              <div>
                <label style={{ fontSize: '11px', color: 'var(--color-text-muted)', display: 'block', marginBottom: '4px', textAlign: 'center' }}>
                  Color
                </label>
                <div style={{ position: 'relative', width: '36px', height: '36px', borderRadius: '4px', overflow: 'hidden', border: '1px solid var(--border-color)', cursor: 'pointer' }}>
                  <input
                    type="color"
                    value={ledColor}
                    onChange={(e) => handleColorPickerChange(e.target.value)}
                    style={{
                      position: 'absolute',
                      top: '-6px',
                      left: '-6px',
                      width: '48px',
                      height: '48px',
                      border: 'none',
                      cursor: 'pointer',
                      background: 'none'
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Color Sliders */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
            {ledType === 'rgbw' ? (
              <>
                {/* Red */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '2px' }}>
                    <span style={{ color: 'var(--color-text-muted)' }}>Red</span>
                    <span style={{ fontWeight: '500', color: 'var(--color-danger)' }}>{ledRed}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="255"
                    value={ledRed}
                    onChange={(e) => handleColorSliderChange('r', Number(e.target.value))}
                    style={{
                      width: '100%',
                      height: '4px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      outline: 'none',
                      accentColor: 'var(--color-danger)',
                      cursor: 'pointer'
                    }}
                  />
                </div>

                {/* Green */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '2px' }}>
                    <span style={{ color: 'var(--color-text-muted)' }}>Green</span>
                    <span style={{ fontWeight: '500', color: 'var(--color-success)' }}>{ledGreen}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="255"
                    value={ledGreen}
                    onChange={(e) => handleColorSliderChange('g', Number(e.target.value))}
                    style={{
                      width: '100%',
                      height: '4px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      outline: 'none',
                      accentColor: 'var(--color-success)',
                      cursor: 'pointer'
                    }}
                  />
                </div>

                {/* Blue */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '2px' }}>
                    <span style={{ color: 'var(--color-text-muted)' }}>Blue</span>
                    <span style={{ fontWeight: '500', color: 'var(--accent-blue-light)' }}>{ledBlue}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="255"
                    value={ledBlue}
                    onChange={(e) => handleColorSliderChange('b', Number(e.target.value))}
                    style={{
                      width: '100%',
                      height: '4px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      outline: 'none',
                      accentColor: 'var(--accent-blue-light)',
                      cursor: 'pointer'
                    }}
                  />
                </div>

                {/* White */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '2px' }}>
                    <span style={{ color: 'var(--color-text-muted)' }}>White (For RGBW)</span>
                    <span style={{ fontWeight: '500', color: '#fff' }}>{ledWhite}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="255"
                    value={ledWhite}
                    onChange={(e) => handleColorSliderChange('w', Number(e.target.value))}
                    style={{
                      width: '100%',
                      height: '4px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      outline: 'none',
                      accentColor: '#fff',
                      cursor: 'pointer'
                    }}
                  />
                </div>
              </>
            ) : (
              /* Monochrome Brightness Slider Only */
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '2px' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Brightness</span>
                  <span style={{ fontWeight: '500', color: '#fff' }}>{Math.round((ledWhite / 255) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="255"
                  value={ledWhite}
                  onChange={(e) => handleColorSliderChange('w', Number(e.target.value))}
                  style={{
                    width: '100%',
                    height: '6px',
                    background: 'rgba(255, 255, 255, 0.05)',
                    borderRadius: '3px',
                    outline: 'none',
                    accentColor: 'var(--accent-blue-light)',
                    cursor: 'pointer'
                  }}
                />
              </div>
            )}
          </div>

          {/* Preset Buttons */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
            {ledType === 'monochrome' ? (
              <>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1 }} onClick={() => handleLedPreset(0, 0, 0, 0)}>Off</button>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1 }} onClick={() => handleLedPreset(0, 0, 0, 64)}>25%</button>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1 }} onClick={() => handleLedPreset(0, 0, 0, 128)}>50%</button>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1 }} onClick={() => handleLedPreset(0, 0, 0, 192)}>75%</button>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1 }} onClick={() => handleLedPreset(0, 0, 0, 255)}>100%</button>
              </>
            ) : (
              <>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1 }} onClick={() => handleLedPreset(0, 0, 0, 0)}>Off</button>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1 }} onClick={() => handleLedPreset(255, 255, 255, 255)}>White</button>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1, color: 'var(--color-danger)' }} onClick={() => handleLedPreset(255, 0, 0, 0)}>Red</button>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1, color: 'var(--color-success)' }} onClick={() => handleLedPreset(0, 255, 0, 0)}>Green</button>
                <button className="btn" style={{ padding: '6px 10px', fontSize: '11px', flex: 1, color: 'var(--accent-blue-light)' }} onClick={() => handleLedPreset(0, 0, 255, 0)}>Blue</button>
              </>
            )}
          </div>
        </div>
      </div>

    </div>
  );
};
