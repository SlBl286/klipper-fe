# Klipper Moonraker Desktop Client

A premium, high-performance desktop dashboard for 3D printers running Klipper firmware. This application connects to the Klipper controller via the Moonraker API, using real-time WebSockets (JSON-RPC 2.0) for zero-latency status tracking and control.

Built with **Tauri v2** (Rust), **React 19** (TypeScript), **Vite 8**, and **Bun**.

---

## 🎨 Design & Visuals
The interface is designed with a premium, sleek dark aesthetic featuring:
* **Glassmorphic panels**: Modern translucent card overlays with frosted glass effect (`backdrop-filter`).
* **Vibrant neon accents**: Tailored glow effects highlighting heat states (extruder/bed) and printing progress.
* **SVG-based Charts**: A custom, zero-dependency, lightweight real-time temperature graph.
* **Fully Responsive Grid**: Designed to adapt gracefully to desktop window scaling and tablet/mobile sizes.

---

## 🚀 Features
1. **Dashboard View**: Real-time extruder and bed actual/target temperature display, heating status indicators, quick presets (PLA/PETG/ABS/Off), and current print job statistics.
2. **Control Panel**: Visual jogging circle pad for X and Y axes, separate Z-axis navigation, homing controls, motor lock/unlock, extrusion/retraction distance selectors, and part cooling fan speed slider.
3. **G-Code Console**: Interactive retro command-line terminal displaying printer logs, responses, and macro action buttons (G28, M114, M105, etc.).
4. **File Manager**: Table list of G-code files currently stored on Moonraker. Allows uploading new files via HTTP POST multipart, starting print jobs, and deleting G-code files.
5. **Settings**: Configurable Moonraker Host connection profile saved locally, active WebSocket connection check banners, and advanced system commands (Klipper Firmware Restart, Moonraker Server Restart).

---

## 📁 Project Structure
```
klipper-fe/
├── package.json               # Node/Bun dependencies & commands script
├── vite.config.ts             # Vite server configuration (Port 1420)
├── src/
│   ├── main.tsx               # App entry point
│   ├── App.tsx                # Shell layout with Sidebar and Tab routing
│   ├── index.css              # Styling system (glassmorphism, variables, utilities)
│   ├── services/
│   │   └── moonraker.ts       # WS JSON-RPC Client and HTTP Upload connection
│   └── components/
│       ├── DashboardView.tsx  # Temperatures gauges, stats and SVG charts
│       ├── ControlsView.tsx   # Homing, motor controls, extruders and fans
│       ├── ConsoleView.tsx    # Interactive terminal and quick macros
│       ├── FileManagerView.tsx# Gcode list table, uploads and deletes
│       └── SettingsView.tsx   # Moonraker configuration profiles and restarts
└── src-tauri/
    ├── Cargo.toml             # Rust backend dependencies (Tauri v2)
    ├── tauri.conf.json        # Tauri desktop window and build definitions
    └── src/
        ├── main.rs            # Binary executor
        └── lib.rs             # Tauri app logic and logs plugin
```

---

## 🛠️ Development & Installation

### Prerequisites
Make sure you have the following installed on your machine:
* **Rust** (nightly/stable) & C++ build tools (required for Tauri compilation).
* **Bun** package manager (for package installations and dev scripts).

### 1. Install Dependencies
Initialize the project packages:
```bash
bun install
```

### 2. Run Tauri Desktop Dev Mode
Launch the Tauri desktop application window with the Vite frontend combined:
```bash
bun run tauri dev
```
*Note: The dev server is configured to run on port **`1420`** (using `strictPort: true` in `vite.config.ts`) to avoid conflicting with standard web server ports or other local dev projects.*

### 3. Run Standalone Frontend Dev Mode
If you want to view and debug the web app UI inside your standard web browser (Chrome, Edge, Firefox):
```bash
bun run dev
```
Access the web frontend directly at [http://localhost:1420](http://localhost:1420).

### 4. Build Production Desktop Application
Compile the Rust binary and bundle the assets into a production installer:
```bash
bun run tauri build
```
The compiled executable will be located in `src-tauri/target/release/bundle/`.
