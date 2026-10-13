#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::{Client, Response};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    io::Write,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

const MAX_FILE: usize = 20 * 1024 * 1024;
const MAX_TOTAL: usize = 100 * 1024 * 1024;
const MAX_OUTPUT_TOTAL: u64 = 500 * 1024 * 1024;

struct Input {
    name: String,
    bytes: Arc<Vec<u8>>,
    source: Option<String>,
}
#[derive(Clone)]
struct Output {
    path: PathBuf,
    name: String,
    size: u64,
}
#[derive(Default)]
struct Session {
    key: Option<String>,
    inputs: HashMap<String, Input>,
    outputs: HashMap<String, Output>,
    serial: u64,
}
struct AppState {
    session: Mutex<Session>,
    client: Client,
    temp: tempfile::TempDir,
}

fn credentials() -> Result<keyring::Entry, String> {
    keyring::Entry::new("com.tinifystudio.desktop", "tinify-api-key")
        .map_err(|e| format!("无法访问系统钥匙串：{e}"))
}
#[tauri::command]
fn key_status(state: State<'_, AppState>) -> Result<bool, String> {
    let key = match credentials()?.get_password() {
        Ok(key) => Some(key),
        Err(keyring::Error::NoEntry) => None,
        Err(e) => return Err(format!("无法读取钥匙串，可重新输入 API Key：{e}")),
    };
    let mut session = state.session.lock().map_err(|e| e.to_string())?;
    session.key = key;
    Ok(session.key.is_some())
}
#[tauri::command]
fn save_key(key: String, remember: bool, state: State<'_, AppState>) -> Result<(), String> {
    let key = key.trim();
    if key.len() < 8
        || key.len() > 128
        || !key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("API Key 格式不正确，请复制完整密钥。".into());
    }
    if remember {
        credentials()?
            .set_password(key)
            .map_err(|e| format!("钥匙串保存失败，请取消记住密钥后重试：{e}"))?;
    } else {
        match credentials()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => (),
            Err(e) => return Err(format!("无法清除钥匙串中的旧密钥：{e}")),
        }
    }
    let mut session = state.session.lock().map_err(|e| e.to_string())?;
    session.key = Some(key.to_owned());
    for input in session.inputs.values_mut() {
        input.source = None;
    }
    Ok(())
}
#[tauri::command]
fn forget_key(state: State<'_, AppState>) -> Result<(), String> {
    match credentials()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => (),
        Err(e) => return Err(format!("删除密钥失败：{e}")),
    }
    let mut session = state.session.lock().map_err(|e| e.to_string())?;
    session.key = None;
    for input in session.inputs.values_mut() {
        input.source = None;
    }
    Ok(())
}

#[derive(Serialize)]
struct ImageInfo {
    id: String,
    name: String,
    size: usize,
    preview: String,
}
#[derive(Serialize)]
struct ImportReport {
    files: Vec<ImageInfo>,
    errors: Vec<String>,
}
#[tauri::command]
async fn import_images(
    app: tauri::AppHandle,
    paths: Option<Vec<String>>,
    state: State<'_, AppState>,
) -> Result<ImportReport, String> {
    let paths: Vec<PathBuf> = match paths {
        Some(paths) => paths.into_iter().map(PathBuf::from).collect(),
        None => app
            .dialog()
            .file()
            .add_filter("图片", &["png", "jpg", "jpeg", "webp", "avif"])
            .blocking_pick_files()
            .unwrap_or_default()
            .into_iter()
            .filter_map(|p| p.into_path().ok())
            .collect(),
    };
    let mut report = ImportReport {
        files: vec![],
        errors: vec![],
    };
    let mut session = state.session.lock().map_err(|e| e.to_string())?;
    let mut total: usize = session.inputs.values().map(|f| f.bytes.len()).sum();
    for path in paths {
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        let result = (|| -> Result<ImageInfo, String> {
            if session.inputs.len() >= 20 {
                return Err("最多同时导入 20 张图片".into());
            }
            let mime = match path
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_lowercase()
                .as_str()
            {
                "png" => "image/png",
                "jpg" | "jpeg" => "image/jpeg",
                "webp" => "image/webp",
                "avif" => "image/avif",
                _ => return Err("仅支持 PNG、JPEG、WebP 和 AVIF".into()),
            };
            let meta = fs::metadata(&path).map_err(|e| e.to_string())?;
            if !meta.is_file() || meta.len() == 0 || meta.len() > MAX_FILE as u64 {
                return Err("图片不能为空，单张最大 20 MB".into());
            }
            if total + meta.len() as usize > MAX_TOTAL {
                return Err("图片总大小不能超过 100 MB".into());
            }
            // Read through a bound even if the file changes after metadata was read.
            let mut file = fs::File::open(&path).map_err(|e| e.to_string())?;
            let mut bytes = Vec::new();
            std::io::Read::read_to_end(
                &mut std::io::Read::take(&mut file, MAX_FILE as u64 + 1),
                &mut bytes,
            )
            .map_err(|e| e.to_string())?;
            if bytes.is_empty() || bytes.len() > MAX_FILE || total + bytes.len() > MAX_TOTAL {
                return Err("图片大小超出限制".into());
            }
            total += bytes.len();
            session.serial += 1;
            let id = format!("image-{}", session.serial);
            let info = ImageInfo {
                id: id.clone(),
                name: name.clone(),
                size: bytes.len(),
                preview: format!("data:{mime};base64,{}", STANDARD.encode(&bytes)),
            };
            session.inputs.insert(
                id,
                Input {
                    name: name.clone(),
                    bytes: Arc::new(bytes),
                    source: None,
                },
            );
            Ok(info)
        })();
        match result {
            Ok(info) => report.files.push(info),
            Err(e) => report.errors.push(format!("{name}：{e}")),
        }
    }
    Ok(report)
}
#[tauri::command]
fn remove_image(id: String, state: State<'_, AppState>) -> Result<(), String> {
    state
        .session
        .lock()
        .map_err(|e| e.to_string())?
        .inputs
        .remove(&id);
    Ok(())
}

#[derive(Clone, Deserialize)]
struct ResizeSpec {
    method: String,
    width: Option<u32>,
    height: Option<u32>,
    label: String,
}
impl ResizeSpec {
    fn payload(&self) -> Result<Value, String> {
        let mut resize = json!({"method": self.method});
        let valid = |v: Option<u32>| v.is_some_and(|n| (1..=10000).contains(&n));
        match self.method.as_str() {
            "scale"
                if (valid(self.width) && self.height.is_none())
                    || (valid(self.height) && self.width.is_none()) =>
            {
                ()
            }
            "fit" | "cover" | "thumb" if valid(self.width) && valid(self.height) => (),
            _ => {
                return Err("尺寸参数无效：宽高须为 1–10000 的整数，单边缩放只能指定一边。".into())
            }
        }
        if let Some(w) = self.width {
            resize["width"] = json!(w);
        }
        if let Some(h) = self.height {
            resize["height"] = json!(h);
        }
        Ok(json!({"resize": resize}))
    }
}
fn safe_name(value: &str) -> String {
    let value: String = value
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .take(60)
        .collect();
    if value.is_empty() {
        "image".into()
    } else {
        value
    }
}
async fn checked(response: Response) -> Result<Response, String> {
    if response.status().is_success() {
        return Ok(response);
    }
    let code = response.status().as_u16();
    let body = response.json::<Value>().await.unwrap_or_default();
    let message = body["message"].as_str().unwrap_or("TinyPNG 请求失败");
    let hint = match code {
        401 => "API Key 无效，请重新设置。",
        402 => "TinyPNG 额度不足，请检查账户。",
        415 | 422 => "图片格式或尺寸参数不受支持。",
        429 => "请求过于频繁，请稍后重试。",
        500..=599 => "TinyPNG 暂时不可用，请稍后重试。",
        _ => "处理未完成。",
    };
    Err(format!("{hint} {message} (HTTP {code})"))
}
fn network_error(e: reqwest::Error) -> String {
    if e.is_timeout() {
        "网络请求超时；TinyPNG 可能已经计入用量，请检查网络后重试。".into()
    } else {
        format!("无法连接 TinyPNG：{}", e.without_url())
    }
}
#[derive(Serialize)]
struct ProcessResult {
    id: String,
    name: String,
    size: u64,
    width: u32,
    height: u32,
    count: Option<u64>,
}
#[tauri::command]
async fn process_image(
    id: String,
    spec: ResizeSpec,
    state: State<'_, AppState>,
) -> Result<ProcessResult, String> {
    let payload = spec.payload()?;
    let (key, bytes, name, source) = {
        let session = state.session.lock().map_err(|e| e.to_string())?;
        if session.outputs.len() >= 200
            || session.outputs.values().map(|o| o.size).sum::<u64>() >= MAX_OUTPUT_TOTAL
        {
            return Err("当前结果已达缓存上限，请导出并清空结果后继续。".into());
        }
        let key = session.key.clone().ok_or("请先设置 TinyPNG API Key。")?;
        let input = session.inputs.get(&id).ok_or("图片已移除，请重新导入。")?;
        (
            key,
            Arc::clone(&input.bytes),
            input.name.clone(),
            input.source.clone(),
        )
    };
    let mut count = None;
    let source = if let Some(source) = source {
        source
    } else {
        let response = checked(
            state
                .client
                .post("https://api.tinify.com/shrink")
                .basic_auth("api", Some(&key))
                .body(bytes.as_ref().clone())
                .send()
                .await
                .map_err(network_error)?,
        )
        .await?;
        count = response
            .headers()
            .get("Compression-Count")
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.parse().ok());
        let location = response
            .headers()
            .get("Location")
            .and_then(|v| v.to_str().ok())
            .ok_or("TinyPNG 未返回图片地址。")?
            .to_owned();
        let url = reqwest::Url::parse(&location).map_err(|_| "TinyPNG 返回了无效图片地址。")?;
        if url.scheme() != "https"
            || url.host_str() != Some("api.tinify.com")
            || !url.path().starts_with("/output/")
        {
            return Err("TinyPNG 返回了非预期的图片地址。".into());
        }
        let mut session = state.session.lock().map_err(|e| e.to_string())?;
        if session.key.as_ref() == Some(&key) {
            if let Some(input) = session.inputs.get_mut(&id) {
                input.source = Some(location.clone());
            }
        }
        location
    };
    let mut response = checked(
        state
            .client
            .post(&source)
            .basic_auth("api", Some(&key))
            .json(&payload)
            .send()
            .await
            .map_err(network_error)?,
    )
    .await?;
    let headers = response.headers();
    count = headers
        .get("Compression-Count")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .or(count);
    let width = headers
        .get("Image-Width")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .ok_or("响应缺少图片宽度。")?;
    let height = headers
        .get("Image-Height")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .ok_or("响应缺少图片高度。")?;
    let ext = match headers
        .get("Content-Type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
    {
        "image/png" => "png",
        "image/jpeg" => "jpg",
        "image/webp" => "webp",
        "image/avif" => "avif",
        _ => return Err("TinyPNG 返回了非预期的图片格式。".into()),
    };
    let mut result = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(network_error)? {
        if result.len() + chunk.len() > MAX_FILE * 2 {
            return Err("输出图片超过 40 MB，已停止接收。".into());
        }
        result.extend_from_slice(&chunk);
    }
    let mut session = state.session.lock().map_err(|e| e.to_string())?;
    if session.outputs.values().map(|o| o.size).sum::<u64>() + result.len() as u64
        > MAX_OUTPUT_TOTAL
    {
        return Err("输出缓存超过 500 MB，请导出并清空结果。".into());
    }
    session.serial += 1;
    let output_id = format!("result-{}", session.serial);
    let stem = PathBuf::from(&name)
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();
    let filename = format!(
        "{}-{}-{}x{}-{}.{}",
        safe_name(&stem),
        safe_name(&spec.label),
        width,
        height,
        session.serial,
        ext
    );
    let path = state.temp.path().join(&filename);
    fs::write(&path, &result).map_err(|e| format!("无法缓存输出：{e}"))?;
    let size = result.len() as u64;
    session.outputs.insert(
        output_id.clone(),
        Output {
            path,
            name: filename.clone(),
            size,
        },
    );
    Ok(ProcessResult {
        id: output_id,
        name: filename,
        width,
        height,
        size,
        count,
    })
}
#[tauri::command]
async fn export_results(
    app: tauri::AppHandle,
    ids: Vec<String>,
    zip: bool,
    state: State<'_, AppState>,
) -> Result<Option<String>, String> {
    if ids.is_empty() || ids.len() > 200 {
        return Err("请选择要导出的结果。".into());
    }
    let outputs = {
        let session = state.session.lock().map_err(|e| e.to_string())?;
        ids.iter()
            .map(|id| {
                session
                    .outputs
                    .get(id)
                    .cloned()
                    .ok_or_else(|| "结果已清除，请重新处理。".to_string())
            })
            .collect::<Result<Vec<_>, _>>()?
    };
    if !zip && outputs.len() != 1 {
        return Err("单张导出仅支持一个结果。".into());
    }
    let name = if zip {
        "tinify-export.zip"
    } else {
        &outputs[0].name
    };
    let Some(path) = app.dialog().file().set_file_name(name).blocking_save_file() else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    let parent = path.parent().ok_or("保存路径无效。")?;
    // Write next to the destination, then atomically replace only after a successful export.
    let mut temp =
        tempfile::NamedTempFile::new_in(parent).map_err(|e| format!("无法创建文件：{e}"))?;
    if zip {
        let mut archive = zip::ZipWriter::new(temp.as_file_mut());
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Stored);
        for output in outputs {
            archive
                .start_file(&output.name, options)
                .map_err(|e| e.to_string())?;
            let mut file = fs::File::open(&output.path).map_err(|e| e.to_string())?;
            std::io::copy(&mut file, &mut archive).map_err(|e| e.to_string())?;
        }
        archive.finish().map_err(|e| e.to_string())?;
    } else {
        let mut file = fs::File::open(&outputs[0].path).map_err(|e| e.to_string())?;
        std::io::copy(&mut file, temp.as_file_mut()).map_err(|e| e.to_string())?;
    }
    temp.as_file_mut().flush().map_err(|e| e.to_string())?;
    temp.persist(&path)
        .map_err(|e| format!("保存失败，原文件未被替换：{e}"))?;
    Ok(Some(path.to_string_lossy().to_string()))
}
#[tauri::command]
fn clear_results(state: State<'_, AppState>) -> Result<(), String> {
    let mut session = state.session.lock().map_err(|e| e.to_string())?;
    for output in session.outputs.values() {
        fs::remove_file(&output.path).map_err(|e| e.to_string())?;
    }
    session.outputs.clear();
    Ok(())
}

fn main() {
    let client = Client::builder()
        .timeout(Duration::from_secs(120))
        .connect_timeout(Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .expect("HTTP client initialization failed");
    let temp = tempfile::Builder::new()
        .prefix("tinify-studio-")
        .tempdir()
        .expect("Temporary directory unavailable");
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            session: Mutex::new(Session::default()),
            client,
            temp,
        })
        .invoke_handler(tauri::generate_handler![
            key_status,
            save_key,
            forget_key,
            import_images,
            remove_image,
            process_image,
            export_results,
            clear_results
        ])
        .build(tauri::generate_context!())
        .expect("Application startup failed")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                let state = app.state::<AppState>();
                let _ = fs::remove_dir_all(state.temp.path());
            }
        });
}
