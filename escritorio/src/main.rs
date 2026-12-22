// Chirptenna Log — versión de escritorio (Tauri). Envuelve la misma web que se publica en GitHub Pages
// y le da lo que el navegador no puede: guardar archivos donde se elija, copias automáticas en la
// carpeta de datos, lanzar TQSL para subir a LoTW, hablar con LoTW y QRZ Logbook, guardar sus
// claves en el almacén seguro del sistema y recibir los QSOs de WSJT-X por UDP.
//
// Dónde van los datos:
//   - Instalada: Documentos\Chirptenna Log
//   - Portable (hay un archivo «portable» junto al .exe): carpeta «datos» junto al .exe
// Dentro, «webview» guarda el log (IndexedDB de WebView2), «copias» las copias diarias y «lotw» el
// último archivo enviado a TQSL.
//
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use chirptenna_udp::Escucha;
use serde::Serialize;
use std::net::Ipv4Addr;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Emitter, State};

const SERVICIO_CLAVES: &str = "Chirptenna Log";
/// Solo se habla con estos servidores, y siempre por HTTPS.
const SERVIDORES: [&str; 2] = ["lotw.arrl.org", "logbook.qrz.com"];

struct Estado {
    datos: PathBuf,
    portable: bool,
    wsjtx: Mutex<Option<Escucha>>,
}

fn carpeta_datos() -> (PathBuf, bool) {
    let dir_exe = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf));
    if let Some(d) = dir_exe {
        if d.join("portable").exists() {
            return (d.join("datos"), true);
        }
    }
    let base = dirs::document_dir().or_else(dirs::home_dir).unwrap_or_else(|| PathBuf::from("."));
    (base.join("Chirptenna Log"), false)
}

// ---------- información ----------

#[derive(Serialize)]
struct Info {
    datos: String,
    copias: String,
    portable: bool,
    version: String,
    tqsl: Option<String>,
}

#[tauri::command]
fn info(estado: State<Estado>, app: tauri::AppHandle) -> Info {
    Info {
        datos: estado.datos.display().to_string(),
        copias: estado.datos.join("copias").display().to_string(),
        portable: estado.portable,
        version: app.package_info().version.to_string(),
        tqsl: ruta_tqsl().map(|p| p.display().to_string()),
    }
}

// ---------- archivos ----------

/// «Guardar como…» del sistema; devuelve la ruta elegida o nada si se cancela.
#[tauri::command]
async fn guardar_como(app: tauri::AppHandle, nombre: String, contenido: String) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let Some(ruta) = app.dialog().file().set_file_name(&nombre).blocking_save_file() else {
        return Ok(None);
    };
    let ruta = ruta.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&ruta, contenido).map_err(|e| format!("No se ha podido guardar {}: {e}", ruta.display()))?;
    Ok(Some(ruta.display().to_string()))
}

fn nombre_seguro(nombre: &str) -> bool {
    !nombre.is_empty()
        && nombre.len() < 120
        && nombre.chars().all(|c| c.is_ascii_alphanumeric() || "_-.".contains(c))
        && !nombre.contains("..")
}

/// Escribe la copia del día en «copias» y deja solo las `conservar` más recientes.
#[tauri::command]
fn guardar_copia(estado: State<Estado>, nombre: String, contenido: String, conservar: usize) -> Result<String, String> {
    if !nombre_seguro(&nombre) || !nombre.starts_with("chirptenna-log_") || !nombre.ends_with(".json") {
        return Err(format!("Nombre de copia no válido: {nombre}"));
    }
    let dir = estado.datos.join("copias");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let ruta = dir.join(&nombre);
    std::fs::write(&ruta, contenido).map_err(|e| format!("No se ha podido escribir la copia: {e}"))?;

    let mut copias: Vec<(std::time::SystemTime, PathBuf)> = std::fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .filter_map(Result::ok)
        .filter(|e| {
            let n = e.file_name().to_string_lossy().to_string();
            n.starts_with("chirptenna-log_") && n.ends_with(".json")
        })
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    copias.sort_by(|a, b| b.0.cmp(&a.0));
    for (_, vieja) in copias.into_iter().skip(conservar.max(1)) {
        let _ = std::fs::remove_file(vieja);
    }
    Ok(ruta.display().to_string())
}

// ---------- LoTW con TQSL ----------

fn ruta_tqsl() -> Option<PathBuf> {
    let mut candidatas: Vec<PathBuf> = Vec::new();
    for var in ["ProgramFiles(x86)", "ProgramFiles"] {
        if let Ok(p) = std::env::var(var) {
            candidatas.push(PathBuf::from(p).join("TrustedQSL").join("tqsl.exe"));
        }
    }
    candidatas.push(PathBuf::from("/Applications/TrustedQSL/tqsl.app/Contents/MacOS/tqsl"));
    candidatas.push(PathBuf::from("/usr/bin/tqsl"));
    candidatas.push(PathBuf::from("/usr/local/bin/tqsl"));
    candidatas.into_iter().find(|p| p.exists())
}

#[derive(Serialize)]
struct SalidaTqsl {
    codigo: Option<i32>,
    salida: String,
}

/// Firma y sube un ADIF con TQSL, sin ventanas: tqsl -d -u -a compliant -x -l <ubicación> archivo.adi
/// TQSL usa el certificado y la contraseña que ya tiene el usuario; Chirptenna Log no los ve.
#[tauri::command]
async fn subir_lotw(estado: State<'_, Estado>, adif: String, ubicacion: String, tqsl: Option<String>) -> Result<SalidaTqsl, String> {
    let exe = tqsl
        .map(PathBuf::from)
        .filter(|p| p.exists())
        .or_else(ruta_tqsl)
        .ok_or("No se encuentra TQSL. Instálalo desde la web de la ARRL (lotw.arrl.org) o indica dónde está.")?;
    if ubicacion.trim().is_empty() {
        return Err("Falta la ubicación de estación de TQSL (Station Location).".into());
    }
    let dir = estado.datos.join("lotw");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let archivo = dir.join("ultima-subida.adi");
    std::fs::write(&archivo, adif).map_err(|e| e.to_string())?;

    let mut orden = Command::new(&exe);
    orden.args(["-d", "-u", "-a", "compliant", "-x", "-l"]).arg(ubicacion.trim()).arg(&archivo);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        orden.creation_flags(0x0800_0000); // sin ventana de consola
    }
    let salida = tauri::async_runtime::spawn_blocking(move || orden.output())
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| format!("No se ha podido lanzar TQSL ({}): {e}", exe.display()))?;
    let mut texto = String::from_utf8_lossy(&salida.stdout).to_string();
    texto.push_str(&String::from_utf8_lossy(&salida.stderr));
    Ok(SalidaTqsl { codigo: salida.status.code(), salida: texto })
}

// ---------- LoTW y QRZ por HTTPS ----------

#[derive(Serialize)]
struct Respuesta {
    estado: u16,
    texto: String,
}

/// GET (sin cuerpo) o POST de formulario a LoTW o QRZ Logbook. El navegador no puede: lo bloquea por CORS.
#[tauri::command]
async fn peticion(url: String, cuerpo: Option<String>, agente: String) -> Result<Respuesta, String> {
    let u = reqwest::Url::parse(&url).map_err(|_| "Dirección no válida".to_string())?;
    let host = u.host_str().unwrap_or_default().to_string();
    if u.scheme() != "https" || !SERVIDORES.contains(&host.as_str()) {
        return Err(format!("Chirptenna Log solo habla con {}", SERVIDORES.join(" y ")));
    }
    let cliente = reqwest::Client::builder()
        .user_agent(agente)
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|e| e.to_string())?;
    let envio = match cuerpo {
        Some(c) => cliente.post(u).header("Content-Type", "application/x-www-form-urlencoded").body(c).send().await,
        None => cliente.get(u).send().await,
    };
    let r = envio.map_err(|e| format!("No se ha podido conectar con {host}: {e}"))?;
    let estado = r.status().as_u16();
    let texto = r.text().await.map_err(|e| e.to_string())?;
    Ok(Respuesta { estado, texto })
}

// ---------- claves (Administrador de credenciales de Windows, Llavero de macOS) ----------

fn entrada(clave: &str) -> Result<keyring::Entry, String> {
    if !["lotw", "qrz"].contains(&clave) {
        return Err("Clave desconocida".into());
    }
    keyring::Entry::new(SERVICIO_CLAVES, clave).map_err(|e| e.to_string())
}

#[tauri::command]
fn secreto_guardar(clave: String, valor: String) -> Result<(), String> {
    entrada(&clave)?.set_password(&valor).map_err(|e| e.to_string())
}

#[tauri::command]
fn secreto_leer(clave: String) -> Result<Option<String>, String> {
    match entrada(&clave)?.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn secreto_borrar(clave: String) -> Result<(), String> {
    match entrada(&clave)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

// ---------- WSJT-X y JTDX por UDP ----------

/// Escucha el puerto y manda cada paquete a la ventana en el evento «wsjtx». Si ya escuchaba, vuelve a empezar.
#[tauri::command]
fn wsjtx_escuchar(app: tauri::AppHandle, estado: State<Estado>, puerto: u16, grupo: Option<String>) -> Result<(), String> {
    let grupo = match grupo {
        Some(g) => Some(g.parse::<Ipv4Addr>().map_err(|e| e.to_string())?),
        None => None,
    };
    let mut actual = estado.wsjtx.lock().map_err(|e| e.to_string())?;
    *actual = None; // suelta el puerto antes de volver a abrirlo
    let escucha = Escucha::nueva(puerto, grupo, move |p| {
        let _ = app.emit("wsjtx", p.to_vec());
    })
    .map_err(|e| e.to_string())?;
    *actual = Some(escucha);
    Ok(())
}

#[tauri::command]
fn wsjtx_parar(estado: State<Estado>) -> Result<(), String> {
    *estado.wsjtx.lock().map_err(|e| e.to_string())? = None;
    Ok(())
}

fn main() {
    let (datos, portable) = carpeta_datos();
    let datos_ventana = datos.clone();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Estado { datos, portable, wsjtx: Mutex::new(None) })
        .setup(move |app| {
            std::fs::create_dir_all(&datos_ventana)?;
            tauri::WebviewWindowBuilder::new(app, "principal", tauri::WebviewUrl::App("index.html".into()))
                .title("Chirptenna Log")
                .inner_size(1280.0, 820.0)
                .min_inner_size(900.0, 600.0)
                .data_directory(datos_ventana.join("webview"))
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            info,
            guardar_como,
            guardar_copia,
            subir_lotw,
            peticion,
            secreto_guardar,
            secreto_leer,
            secreto_borrar,
            wsjtx_escuchar,
            wsjtx_parar
        ])
        .run(tauri::generate_context!())
        .expect("no se ha podido arrancar Chirptenna Log");
}
