// Moonraker JSON-RPC WebSocket client

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface PrinterStatus {
  klippyState: 'ready' | 'startup' | 'shutdown' | 'error' | 'unknown';
  extruder: { temperature: number; target: number };
  heaterBed: { temperature: number; target: number };
  printStats: {
    state: 'standby' | 'printing' | 'paused' | 'complete' | 'error' | 'cancelled';
    filename: string;
    progress: number; // 0 to 1
    duration: number; // seconds
    filamentUsed: number; // mm
  };
  toolhead: {
    position: [number, number, number, number]; // X, Y, Z, E
    estimatedTime: number;
  };
  gcodeMove: {
    speed: number;
    speedFactor: number;
    extrudeFactor: number;
  };
  sensors: Record<string, number>;
}

export interface GCodeFile {
  filename: string;
  size: number;
  modified: number;
  duration?: number;
}

export type ConnectionCallback = (status: ConnectionStatus) => void;
export type StatusCallback = (status: PrinterStatus) => void;
export type LogCallback = (logLine: string) => void;

class MoonrakerService {
  private ws: WebSocket | null = null;
  private host: string = '';
  private statusListeners = new Set<StatusCallback>();
  private connectionListeners = new Set<ConnectionCallback>();
  private logListeners = new Set<LogCallback>();
  private pendingRequests = new Map<number, { resolve: (val: any) => void; reject: (err: any) => void }>();
  private requestId = 0;
  private reconnectTimeout: any = null;

  public connectionStatus: ConnectionStatus = 'disconnected';
  public printerStatus: PrinterStatus = {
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
  };

  public gcodeHelp: Record<string, string> = {};

  constructor() {
    // Attempt to load saved host from localStorage
    const savedHost = localStorage.getItem('moonraker_host');
    if (savedHost) {
      this.host = savedHost;
    }
  }

  public getHost(): string {
    return this.host;
  }

  public setHost(host: string) {
    this.host = host;
    localStorage.setItem('moonraker_host', host);
    this.reconnect();
  }

  public connect(host?: string) {
    if (host) {
      this.host = host;
      localStorage.setItem('moonraker_host', host);
    }

    if (!this.host) {
      this.updateConnectionStatus('disconnected');
      return;
    }

    this.disconnect();
    this.updateConnectionStatus('connecting');

    // Clean up host string to extract IP/domain
    let wsUrl = this.host.trim();
    if (!wsUrl.startsWith('ws://') && !wsUrl.startsWith('wss://')) {
      // If host is HTTP, convert it
      if (wsUrl.startsWith('http://')) {
        wsUrl = wsUrl.replace('http://', 'ws://');
      } else if (wsUrl.startsWith('https://')) {
        wsUrl = wsUrl.replace('https://', 'wss://');
      } else {
        wsUrl = `ws://${wsUrl}`;
      }
    }
    
    // Ensure it ends with /websocket if not present
    if (!wsUrl.endsWith('/websocket')) {
      wsUrl = wsUrl.replace(/\/$/, '') + '/websocket';
    }

    try {
      this.ws = new WebSocket(wsUrl);
      this.ws.onopen = this.handleOpen.bind(this);
      this.ws.onmessage = this.handleMessage.bind(this);
      this.ws.onerror = this.handleError.bind(this);
      this.ws.onclose = this.handleClose.bind(this);
    } catch (e) {
      console.error('WebSocket connection error:', e);
      this.updateConnectionStatus('error');
      this.scheduleReconnect();
    }
  }

  public disconnect() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.updateConnectionStatus('disconnected');
  }

  public reconnect() {
    this.disconnect();
    this.connect();
  }

  private scheduleReconnect() {
    if (this.reconnectTimeout) return;
    this.reconnectTimeout = setTimeout(() => {
      this.reconnectTimeout = null;
      console.log('Attempting to reconnect...');
      this.connect();
    }, 5000);
  }

  private updateConnectionStatus(status: ConnectionStatus) {
    this.connectionStatus = status;
    this.connectionListeners.forEach((cb) => cb(status));
  }

  private handleOpen() {
    console.log('Moonraker connection established');
    this.updateConnectionStatus('connected');
    
    // 1. Get initial printer state and list of objects
    this.queryServerInfo();
    this.queryKlippyState();

    // 2. Subscribe to printer objects
    this.subscribeToObjects();

    // 3. Fetch G-code help list for autocomplete hints
    this.fetchGCodeHelp();
  }

  private handleClose(e: CloseEvent) {
    console.log('Moonraker connection closed:', e.reason);
    this.updateConnectionStatus('disconnected');
    this.scheduleReconnect();
  }

  private handleError(e: Event) {
    console.error('Moonraker connection error:', e);
    this.updateConnectionStatus('error');
  }

  private handleMessage(event: MessageEvent) {
    try {
      const data = JSON.parse(event.data);

      // Handle RPC Responses
      if (data.id !== undefined && this.pendingRequests.has(data.id)) {
        const { resolve, reject } = this.pendingRequests.get(data.id)!;
        this.pendingRequests.delete(data.id);
        if (data.error) {
          reject(data.error);
        } else {
          resolve(data.result);
        }
        return;
      }

      // Handle Notifications/Events from Moonraker
      if (data.method) {
        this.handleNotification(data.method, data.params);
      }
    } catch (e) {
      console.error('Failed to parse WebSocket message:', e);
    }
  }

  private handleNotification(method: string, params: any) {
    if (method === 'notify_status_update') {
      const update = params[0];
      this.applyStatusUpdate(update);
    } else if (method === 'notify_gcode_response') {
      const line = params[0];
      this.logListeners.forEach((cb) => cb(line));
    } else if (method === 'notify_klippy_ready') {
      this.printerStatus.klippyState = 'ready';
      this.notifyStatusUpdate();
    } else if (method === 'notify_klippy_shutdown') {
      this.printerStatus.klippyState = 'shutdown';
      this.notifyStatusUpdate();
    } else if (method === 'notify_klippy_error') {
      this.printerStatus.klippyState = 'error';
      this.notifyStatusUpdate();
    }
  }

  private applyStatusUpdate(update: any) {
    let changed = false;

    if (update.extruder) {
      if (update.extruder.temperature !== undefined) {
        this.printerStatus.extruder.temperature = update.extruder.temperature;
        changed = true;
      }
      if (update.extruder.target !== undefined) {
        this.printerStatus.extruder.target = update.extruder.target;
        changed = true;
      }
    }

    if (update.heater_bed) {
      if (update.heater_bed.temperature !== undefined) {
        this.printerStatus.heaterBed.temperature = update.heater_bed.temperature;
        changed = true;
      }
      if (update.heater_bed.target !== undefined) {
        this.printerStatus.heaterBed.target = update.heater_bed.target;
        changed = true;
      }
    }

    if (update.print_stats) {
      if (update.print_stats.state !== undefined) {
        this.printerStatus.printStats.state = update.print_stats.state.toLowerCase();
        changed = true;
      }
      if (update.print_stats.filename !== undefined) {
        this.printerStatus.printStats.filename = update.print_stats.filename;
        changed = true;
      }
      if (update.print_stats.filename === null) {
        this.printerStatus.printStats.filename = '';
        changed = true;
      }
      if (update.print_stats.progress !== undefined) {
        this.printerStatus.printStats.progress = update.print_stats.progress;
        changed = true;
      }
      if (update.print_stats.print_duration !== undefined) {
        this.printerStatus.printStats.duration = update.print_stats.print_duration;
        changed = true;
      }
      if (update.print_stats.filament_used !== undefined) {
        this.printerStatus.printStats.filamentUsed = update.print_stats.filament_used;
        changed = true;
      }
    }

    if (update.toolhead) {
      if (update.toolhead.position !== undefined) {
        this.printerStatus.toolhead.position = update.toolhead.position;
        changed = true;
      }
      if (update.toolhead.estimated_print_time !== undefined) {
        this.printerStatus.toolhead.estimatedTime = update.toolhead.estimated_print_time;
        changed = true;
      }
    }

    if (update.gcode_move) {
      if (update.gcode_move.speed !== undefined) {
        this.printerStatus.gcodeMove.speed = update.gcode_move.speed;
        changed = true;
      }
      if (update.gcode_move.speed_factor !== undefined) {
        this.printerStatus.gcodeMove.speedFactor = update.gcode_move.speed_factor;
        changed = true;
      }
      if (update.gcode_move.extrude_factor !== undefined) {
        this.printerStatus.gcodeMove.extrudeFactor = update.gcode_move.extrude_factor;
        changed = true;
      }
    }

    // Handle dynamic temperature sensors
    for (const [key, value] of Object.entries(update)) {
      if (key.startsWith('temperature_sensor ')) {
        const sensorName = key.replace('temperature_sensor ', '');
        const sensorData = value as any;
        if (sensorData && sensorData.temperature !== undefined) {
          this.printerStatus.sensors[sensorName] = sensorData.temperature;
          changed = true;
        }
      }
    }

    if (changed) {
      this.notifyStatusUpdate();
    }
  }

  private notifyStatusUpdate() {
    this.statusListeners.forEach((cb) => cb({ ...this.printerStatus }));
  }

  // Send a JSON-RPC request and wait for a response
  public sendRequest<T = any>(method: string, params: any = {}): Promise<T> {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('WebSocket is not connected'));
        return;
      }

      const id = ++this.requestId;
      const payload = {
        jsonrpc: '2.0',
        method,
        params,
        id,
      };

      this.pendingRequests.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  // G-code operations
  public sendGCode(script: string): Promise<string> {
    this.logListeners.forEach((cb) => cb(`> ${script}`));
    return this.sendRequest('printer.gcode.script', { script });
  }

  public async subscribeToObjects() {
    try {
      // 1. Fetch all available Klipper objects
      const listRes = await this.sendRequest('printer.objects.list');
      const availableObjects = (listRes && listRes.objects) || [];

      // 2. Identify dynamic sensors starting with "temperature_sensor "
      const sensorObjects = availableObjects.filter((obj: string) => obj.startsWith('temperature_sensor '));

      // 3. Build subscription list
      const objectsToSubscribe: Record<string, any> = {
        extruder: ['temperature', 'target'],
        heater_bed: ['temperature', 'target'],
        print_stats: ['state', 'filename', 'progress', 'print_duration', 'filament_used'],
        toolhead: ['position', 'estimated_print_time'],
        gcode_move: ['speed', 'speed_factor', 'extrude_factor'],
      };

      // Add all detected sensors
      sensorObjects.forEach((sensor: string) => {
        objectsToSubscribe[sensor] = ['temperature'];
      });

      const subscriptionParams = {
        objects: objectsToSubscribe,
      };

      const res = await this.sendRequest('printer.objects.subscribe', subscriptionParams);
      if (res && res.status) {
        this.applyStatusUpdate(res.status);
      }
    } catch (err) {
      console.error('Failed to subscribe to printer status:', err);
    }
  }

  private queryKlippyState() {
    this.sendRequest('server.info')
      .then((res) => {
        if (res && res.klippy_state) {
          this.printerStatus.klippyState = res.klippy_state.toLowerCase();
          this.notifyStatusUpdate();
        }
      })
      .catch((err) => console.error('Failed to get server info:', err));
  }

  private queryServerInfo() {
    this.sendRequest('printer.info')
      .then((res) => {
        if (res && res.state) {
          this.printerStatus.klippyState = res.state.toLowerCase();
          this.notifyStatusUpdate();
        }
      })
      .catch((err) => console.error('Failed to get printer info:', err));
  }

  private fetchGCodeHelp() {
    this.sendRequest('printer.gcode.help')
      .then((res) => {
        if (res) {
          this.gcodeHelp = res;
        }
      })
      .catch((err) => console.warn('Failed to fetch G-code help:', err));
  }

  // Printer control commands
  public homeAll() {
    return this.sendGCode('G28');
  }

  public homeX() {
    return this.sendGCode('G28 X');
  }

  public homeY() {
    return this.sendGCode('G28 Y');
  }

  public homeZ() {
    return this.sendGCode('G28 Z');
  }

  public moveAxis(axis: 'X' | 'Y' | 'Z', distance: number, feedrate = 3000) {
    return this.sendGCode(`G91\nG1 ${axis}${distance} F${feedrate}\nG90`);
  }

  public extrude(length: number, feedrate = 300) {
    return this.sendGCode(`M83\nG1 E${length} F${feedrate}`);
  }

  public retract(length: number, feedrate = 300) {
    return this.sendGCode(`M83\nG1 E-${length} F${feedrate}`);
  }

  public setTemperature(heater: 'extruder' | 'bed', value: number) {
    const cmd = heater === 'extruder' ? 'M104' : 'M140';
    const param = heater === 'extruder' ? 'S' : 'S';
    return this.sendGCode(`${cmd} ${param}${value}`);
  }

  public emergencyStop() {
    return this.sendRequest('server.emergency_stop').catch(() => {
      // Emergency stop might close connection, ignore errors
    });
  }

  public firmwareRestart() {
    return this.sendRequest('status.firmware_restart').catch(() => {});
  }

  public startPrint(filename: string) {
    return this.sendRequest('printer.print.start', { filename });
  }

  public pausePrint() {
    return this.sendRequest('printer.print.pause');
  }

  public resumePrint() {
    return this.sendRequest('printer.print.resume');
  }

  public cancelPrint() {
    return this.sendRequest('printer.print.cancel');
  }

  // Files operations
  public async getGCodeFiles(): Promise<GCodeFile[]> {
    try {
      const res = await this.sendRequest('server.files.list', { root: 'gcodes' });
      return (res || []).map((file: any) => ({
        filename: file.path || file.filename,
        size: file.size,
        modified: file.modified,
        duration: file.estimated_time,
      }));
    } catch (e) {
      console.error('Failed to load GCode files:', e);
      return [];
    }
  }

  public async getGCodeMetadata(filename: string): Promise<any> {
    return this.sendRequest('server.files.metadata', { filename });
  }

  // Upload file to Moonraker via HTTP POST
  public async uploadGCodeFile(file: File): Promise<void> {
    const cleanHost = this.host.replace(/^ws/, 'http').replace('/websocket', '');
    const uploadUrl = `${cleanHost}/server/files/upload`;
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('root', 'gcodes');

    const response = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error(`Upload failed: ${response.statusText}`);
    }
  }

  public async deleteGCodeFile(filename: string): Promise<void> {
    await this.sendRequest('server.files.delete', { path: `gcodes/${filename}` });
  }

  // Callback listeners
  public addStatusListener(cb: StatusCallback) {
    this.statusListeners.add(cb);
    // Trigger immediately with current status
    cb({ ...this.printerStatus });
    return () => this.statusListeners.delete(cb);
  }

  public addConnectionListener(cb: ConnectionCallback) {
    this.connectionListeners.add(cb);
    // Trigger immediately with current connection
    cb(this.connectionStatus);
    return () => this.connectionListeners.delete(cb);
  }

  public addLogListener(cb: LogCallback) {
    this.logListeners.add(cb);
    return () => this.logListeners.delete(cb);
  }
}

export const moonraker = new MoonrakerService();
