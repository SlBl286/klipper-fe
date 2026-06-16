import React, { useState, useEffect } from 'react';
import { moonraker,type PrinterStatus } from '../services/moonraker';

interface TempDataPoint {
  time: number;
  extruder: number;
  bed: number;
}

export const DashboardView: React.FC<{ status: PrinterStatus }> = ({ status }) => {
  const [extTargetInput, setExtTargetInput] = useState('');
  const [bedTargetInput, setBedTargetInput] = useState('');
  const [tempHistory, setTempHistory] = useState<TempDataPoint[]>([]);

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
      // Keep last 40 data points (approx 40 seconds of updates)
      if (newHistory.length > 40) {
        newHistory.shift();
      }
      return newHistory;
    });
  }, [status.extruder.temperature, status.heaterBed.temperature]);

  const handleSetExtruderTemp = (temp: number) => {
    moonraker.setTemperature('extruder', temp);
    setExtTargetInput('');
  };

  const handleSetBedTemp = (temp: number) => {
    moonraker.setTemperature('bed', temp);
    setBedTargetInput('');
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

  // Helper to generate SVG path for history graph
  const getSvgPath = (key: 'extruder' | 'bed', width: number, height: number) => {
    if (tempHistory.length < 2) return '';
    const temps = tempHistory.map((d) => d[key]);
    const maxTemp = key === 'extruder' ? 300 : 120;
    
    const points = tempHistory.map((d, index) => {
      const x = (index / (tempHistory.length - 1)) * width;
      const y = height - (d[key] / maxTemp) * height;
      return `${x},${y}`;
    });

    return `M ${points.join(' L ')}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Printer State Ribbon */}
      <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div 
            className="status-dot connected" 
            style={{ 
              backgroundColor: 
                status.printStats.state === 'printing' ? 'var(--color-success)' :
                status.printStats.state === 'paused' ? 'var(--color-warning)' : 'var(--accent-purple)',
              boxShadow: 
                status.printStats.state === 'printing' ? '0 0 12px var(--color-success)' :
                status.printStats.state === 'paused' ? '0 0 12px var(--color-warning)' : '0 0 12px var(--accent-purple)'
            }}
          />
          <div>
            <div style={{ fontSize: '13px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>Klipper Status</div>
            <div style={{ fontSize: '20px', fontWeight: 'bold', textTransform: 'capitalize' }}>
              {status.printStats.state === 'standby' ? `Ready (${status.klippyState})` : status.printStats.state}
            </div>
          </div>
        </div>

        {status.printStats.state === 'printing' && (
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn" onClick={() => moonraker.pausePrint()}>Pause</button>
            <button className="btn btn-emergency" style={{ boxShadow: 'none' }} onClick={() => moonraker.cancelPrint()}>Cancel</button>
          </div>
        )}

        {status.printStats.state === 'paused' && (
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn btn-primary" onClick={() => moonraker.resumePrint()}>Resume</button>
            <button className="btn btn-emergency" style={{ boxShadow: 'none' }} onClick={() => moonraker.cancelPrint()}>Cancel</button>
          </div>
        )}
      </div>

      <div className="dashboard-grid">
        
        {/* Extruder Temp Card */}
        <div className="glass-card col-6" style={{ minHeight: '220px' }}>
          <div className="card-title">
            <span style={{ color: 'var(--accent-cyan)' }}>✦</span> Extruder
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <div style={{ fontSize: '40px', fontWeight: 'bold', color: '#fff', display: 'flex', alignItems: 'baseline' }}>
                {status.extruder.temperature.toFixed(1)}
                <span style={{ fontSize: '20px', color: 'var(--color-text-muted)', marginLeft: '4px' }}>°C</span>
              </div>
              <div style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>Actual Temperature</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '24px', fontWeight: '500', color: 'var(--color-text-muted)' }}>
                {status.extruder.target.toFixed(0)}°C
              </div>
              <div style={{ fontSize: '13px', color: 'var(--color-text-darker)' }}>Target Temperature</div>
            </div>
          </div>

          {/* Quick Temp Set */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
            <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSetExtruderTemp(0)}>Off</button>
            <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSetExtruderTemp(200)}>PLA (200)</button>
            <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSetExtruderTemp(240)}>PETG (240)</button>
            <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSetExtruderTemp(260)}>ABS (260)</button>
          </div>

          {/* Target Input */}
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="number"
              className="input-field"
              placeholder="Custom temp..."
              style={{ padding: '8px 12px', fontSize: '13px' }}
              value={extTargetInput}
              onChange={(e) => setExtTargetInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSetExtruderTemp(Number(extTargetInput))}
            />
            <button className="btn btn-accent" style={{ padding: '8px 16px' }} onClick={() => handleSetExtruderTemp(Number(extTargetInput))}>Set</button>
          </div>
        </div>

        {/* Heated Bed Temp Card */}
        <div className="glass-card col-6" style={{ minHeight: '220px' }}>
          <div className="card-title">
            <span style={{ color: 'var(--accent-orange)' }}>✦</span> Heated Bed
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <div style={{ fontSize: '40px', fontWeight: 'bold', color: '#fff', display: 'flex', alignItems: 'baseline' }}>
                {status.heaterBed.temperature.toFixed(1)}
                <span style={{ fontSize: '20px', color: 'var(--color-text-muted)', marginLeft: '4px' }}>°C</span>
              </div>
              <div style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>Actual Temperature</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '24px', fontWeight: '500', color: 'var(--color-text-muted)' }}>
                {status.heaterBed.target.toFixed(0)}°C
              </div>
              <div style={{ fontSize: '13px', color: 'var(--color-text-darker)' }}>Target Temperature</div>
            </div>
          </div>

          {/* Quick Temp Set */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
            <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSetBedTemp(0)}>Off</button>
            <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSetBedTemp(60)}>PLA (60)</button>
            <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSetBedTemp(80)}>PETG (80)</button>
            <button className="btn" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleSetBedTemp(100)}>ABS (100)</button>
          </div>

          {/* Target Input */}
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="number"
              className="input-field"
              placeholder="Custom temp..."
              style={{ padding: '8px 12px', fontSize: '13px' }}
              value={bedTargetInput}
              onChange={(e) => setBedTargetInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSetBedTemp(Number(bedTargetInput))}
            />
            <button className="btn btn-primary" style={{ padding: '8px 16px', backgroundImage: 'linear-gradient(135deg, var(--accent-orange), #ea580c)', boxShadow: '0 4px 12px var(--accent-orange-glow)' }} onClick={() => handleSetBedTemp(Number(bedTargetInput))}>Set</button>
          </div>
        </div>

        {/* Real-time Graph Card */}
        <div className="glass-card col-8">
          <div className="card-title">Real-time Temperatures</div>
          <div style={{ height: '200px', width: '100%', position: 'relative', marginTop: '10px' }}>
            {tempHistory.length > 1 ? (
              <svg viewBox="0 0 500 200" preserveAspectRatio="none" width="100%" height="100%" style={{ overflow: 'visible' }}>
                {/* Horizontal Grid lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((r, i) => (
                  <line
                    key={i}
                    x1="0%"
                    y1={`${r * 100}%`}
                    x2="100%"
                    y2={`${r * 100}%`}
                    stroke="rgba(255, 255, 255, 0.05)"
                    strokeWidth="1"
                  />
                ))}

                {/* Extruder Line */}
                <path
                  d={getSvgPath('extruder', 500, 200)}
                  fill="none"
                  stroke="var(--accent-cyan)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    filter: 'drop-shadow(0px 0px 4px var(--accent-cyan-glow))',
                    transition: 'd 0.1s linear'
                  }}
                  vectorEffect="non-scaling-stroke"
                />

                {/* Bed Line */}
                <path
                  d={getSvgPath('bed', 500, 200)}
                  fill="none"
                  stroke="var(--accent-orange)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    filter: 'drop-shadow(0px 0px 4px var(--accent-orange-glow))',
                    transition: 'd 0.1s linear'
                  }}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            ) : (
              <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)' }}>
                Waiting for data...
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '20px', marginTop: '16px', fontSize: '12px', justifyContent: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '4px', background: 'var(--accent-cyan)' }} />
              <span style={{ color: 'var(--color-text-muted)' }}>Extruder (Max 300°C)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '4px', background: 'var(--accent-orange)' }} />
              <span style={{ color: 'var(--color-text-muted)' }}>Heated Bed (Max 120°C)</span>
            </div>
          </div>
        </div>

        {/* Quick Info & Stats */}
        <div className="glass-card col-4" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="card-title">Printer Statistics</div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
              <span style={{ color: 'var(--color-text-muted)', fontSize: '14px' }}>Extruder Speed</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '14px' }}>{status.gcodeMove.speed.toFixed(0)} mm/s</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
              <span style={{ color: 'var(--color-text-muted)', fontSize: '14px' }}>Speed Factor</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '14px' }}>{(status.gcodeMove.speedFactor * 100).toFixed(0)}%</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
              <span style={{ color: 'var(--color-text-muted)', fontSize: '14px' }}>Flow Factor</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '14px' }}>{(status.gcodeMove.extrudeFactor * 100).toFixed(0)}%</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
              <span style={{ color: 'var(--color-text-muted)', fontSize: '14px' }}>Position Z</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '14px' }}>{status.toolhead.position[2].toFixed(3)} mm</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-text-muted)', fontSize: '14px' }}>Position X, Y</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '14px' }}>
                X: {status.toolhead.position[0].toFixed(1)}, Y: {status.toolhead.position[1].toFixed(1)}
              </span>
            </div>
          </div>
        </div>

        {/* Print Progress Card (Expanded when printing) */}
        {(status.printStats.state === 'printing' || status.printStats.state === 'paused') && (
          <div className="glass-card col-12" style={{ border: '1px solid rgba(168, 85, 247, 0.3)' }}>
            <div className="card-title" style={{ color: 'var(--accent-purple)' }}>
              <span>✦</span> Printing: {status.printStats.filename}
            </div>

            <div style={{ margin: '16px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '14px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Progress</span>
                <span style={{ color: 'var(--accent-purple)', fontWeight: 'bold' }}>{(status.printStats.progress * 100).toFixed(1)}%</span>
              </div>
              <div style={{ width: '100%', height: '10px', background: 'rgba(255, 255, 255, 0.05)', borderRadius: '10px', overflow: 'hidden' }}>
                <div 
                  style={{ 
                    width: `${status.printStats.progress * 100}%`, 
                    height: '100%', 
                    background: 'linear-gradient(90deg, var(--accent-purple), var(--accent-cyan))',
                    boxShadow: '0 0 10px var(--accent-purple-glow)',
                    transition: 'width 0.5s ease-out'
                  }} 
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '20px', fontSize: '14px' }}>
              <div>
                <div style={{ color: 'var(--color-text-muted)', fontSize: '12px' }}>Time Elapsed</div>
                <div style={{ fontWeight: '500', fontSize: '18px', color: '#fff' }}>{formatTime(status.printStats.duration)}</div>
              </div>
              <div>
                <div style={{ color: 'var(--color-text-muted)', fontSize: '12px' }}>Est. Time Remaining</div>
                <div style={{ fontWeight: '500', fontSize: '18px', color: '#fff' }}>
                  {status.printStats.progress > 0 
                    ? formatTime(Math.max(0, status.printStats.duration / status.printStats.progress - status.printStats.duration))
                    : 'Estimating...'}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--color-text-muted)', fontSize: '12px' }}>Filament Used</div>
                <div style={{ fontWeight: '500', fontSize: '18px', color: '#fff' }}>
                  {(status.printStats.filamentUsed / 1000).toFixed(2)} m
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
