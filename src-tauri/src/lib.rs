use std::process::Command;
use serde::{Serialize, Deserialize};

#[derive(Serialize, Deserialize)]
pub struct WifiNetwork {
    ssid: String,
    signal: String,
    security: String,
}

#[tauri::command]
fn get_network_info() -> Result<String, String> {
    if cfg!(target_os = "windows") {
        let output = Command::new("ipconfig")
            .output()
            .map_err(|e| e.to_string())?;
        let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
        Ok(stdout)
    } else {
        // Linux / macOS
        let output = Command::new("ip")
            .arg("addr")
            .output()
            .or_else(|_| Command::new("ifconfig").output())
            .map_err(|e| e.to_string())?;
        let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
        Ok(stdout)
    }
}

#[tauri::command]
fn scan_wifi() -> Result<Vec<WifiNetwork>, String> {
    let mut networks = Vec::new();

    if cfg!(target_os = "windows") {
        let output = Command::new("netsh")
            .args(&["wlan", "show", "networks"])
            .output()
            .map_err(|e| e.to_string())?;
        
        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut current_ssid = String::new();

        for line in stdout.lines() {
            let line = line.trim();
            if line.starts_with("SSID") {
                if let Some(pos) = line.find(':') {
                    current_ssid = line[pos + 1..].trim().to_string();
                }
            } else if line.starts_with("Authentication") || line.starts_with("Xác thực") {
                if let Some(pos) = line.find(':') {
                    let security = line[pos + 1..].trim().to_string();
                    if !current_ssid.is_empty() {
                        networks.push(WifiNetwork {
                            ssid: current_ssid.clone(),
                            signal: "70%".to_string(),
                            security,
                        });
                        current_ssid.clear();
                    }
                }
            }
        }
    } else {
        // Linux using nmcli
        let output = Command::new("nmcli")
            .args(&["-t", "-f", "SSID,SIGNAL,SECURITY", "dev", "wifi", "list"])
            .output();

        match output {
            Ok(out) => {
                let stdout = String::from_utf8_lossy(&out.stdout);
                for line in stdout.lines() {
                    let parts: Vec<&str> = line.split(':').collect();
                    if parts.len() >= 3 && !parts[0].is_empty() {
                        networks.push(WifiNetwork {
                            ssid: parts[0].to_string(),
                            signal: format!("{}%", parts[1]),
                            security: parts[2].to_string(),
                        });
                    }
                }
            }
            Err(_) => {
                // If nmcli fails or is not present, fall back to parsing iwlist
                let output = Command::new("iwlist")
                    .args(&["wlan0", "scanning"])
                    .output();
                    
                if let Ok(out) = output {
                    let stdout = String::from_utf8_lossy(&out.stdout);
                    for line in stdout.lines() {
                        let line = line.trim();
                        if line.starts_with("ESSID") {
                            if let Some(pos) = line.find(':') {
                                let current_ssid = line[pos + 1..].replace("\"", "").trim().to_string();
                                if !current_ssid.is_empty() {
                                    networks.push(WifiNetwork {
                                        ssid: current_ssid,
                                        signal: "Unknown".to_string(),
                                        security: "Unknown".to_string(),
                                    });
                                }
                            }
                        }
                    }
                } else {
                    return Err("WiFi scan commands (nmcli, iwlist) not available on this system".to_string());
                }
            }
        }
    }

    Ok(networks)
}

#[tauri::command]
fn connect_wifi(ssid: String, password: String) -> Result<String, String> {
    if cfg!(target_os = "windows") {
        let output = Command::new("netsh")
            .args(&["wlan", "connect", &format!("name={}", ssid)])
            .output()
            .map_err(|e| e.to_string())?;
        
        let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
        if output.status.success() {
            Ok(format!("Connection command initiated. Output: {}", stdout))
        } else {
            Err(format!("Failed to connect: {}", stdout))
        }
    } else {
        // Linux nmcli connection handles SSID + Passphrase easily
        let output = Command::new("nmcli")
            .args(&["dev", "wifi", "connect", &ssid, "password", &password])
            .output()
            .map_err(|e| e.to_string())?;
        
        let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
        if output.status.success() {
            Ok(format!("Successfully connected to WiFi network: {}", ssid))
        } else {
            Err(format!("Failed to connect: {}", stdout))
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![get_network_info, scan_wifi, connect_wifi])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
