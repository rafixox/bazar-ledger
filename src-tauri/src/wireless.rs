//! Wireless phone photo (Option A, owner approved 2026-12-28).
//!
//! Clicking the button starts a temporary HTTP server on a random LAN
//! port. The phone on the same Wi-Fi scans a QR code, opens one page,
//! takes a photo with its own camera, crops it, and uploads it. The
//! server stops on accept, close, or after five minutes. Nothing
//! leaves the local network and no cloud is involved.
//!
//! A live in-page camera would need HTTPS (secure context), which a
//! plain LAN address is not, so the page uses the phone camera via a
//! capture file input instead. See docs/WIRELESS_PHOTO_PLAN.md.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use uuid::Uuid;

pub const SESSION_MINUTES: u64 = 5;
const MAX_UPLOAD: usize = 12 * 1024 * 1024;
const MAX_ATTEMPTS: u32 = 20;

#[derive(Clone)]
pub struct WirelessSession {
    pub token: String,
    pub kind: String,
    pub target_id: Uuid,
    pub locale_bn: bool,
    pub expires: Instant,
    pub received: Arc<Mutex<Option<Vec<u8>>>>,
    pub stop: Arc<AtomicBool>,
    pub attempts: Arc<Mutex<u32>>,
}

#[derive(Serialize)]
pub struct WirelessStart {
    pub url: String,
    pub qr_svg: String,
    pub expires_in_seconds: u64,
}

#[derive(Serialize)]
pub struct WirelessStatus {
    pub state: String,
    pub preview_data_url: Option<String>,
}

fn lan_ip() -> String {
    // UDP connect sends no packet; it only asks the OS which local
    // address would reach the outside, which is the LAN address.
    if let Ok(socket) = UdpSocket::bind("0.0.0.0:0") {
        if socket.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = socket.local_addr() {
                return addr.ip().to_string();
            }
        }
    }
    "127.0.0.1".to_string()
}

fn new_token() -> String {
    // Two random UUIDs: over 128 bits of entropy, hex only.
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

pub fn start_session(
    kind: &str,
    target_id: Uuid,
    locale_bn: bool,
) -> Result<(WirelessSession, WirelessStart), String> {
    let listener = TcpListener::bind("0.0.0.0:0").map_err(|_| {
        "validation: could not start the phone photo page on this computer".to_string()
    })?;
    let port = listener
        .local_addr()
        .map_err(|_| "validation: could not start the phone photo page".to_string())?
        .port();
    listener
        .set_nonblocking(true)
        .map_err(|_| "validation: could not start the phone photo page".to_string())?;
    let session = WirelessSession {
        token: new_token(),
        kind: kind.to_string(),
        target_id,
        locale_bn,
        expires: Instant::now() + Duration::from_secs(SESSION_MINUTES * 60),
        received: Arc::new(Mutex::new(None)),
        stop: Arc::new(AtomicBool::new(false)),
        attempts: Arc::new(Mutex::new(0)),
    };
    let url = format!("http://{}:{}/p/{}", lan_ip(), port, session.token);
    let qr_svg = qrcode::QrCode::new(url.as_bytes())
        .map(|code| {
            code.render::<qrcode::render::svg::Color>()
                .min_dimensions(220, 220)
                .quiet_zone(true)
                .build()
        })
        .unwrap_or_default();
    let worker = session.clone();
    std::thread::spawn(move || serve(listener, worker));
    Ok((
        session,
        WirelessStart {
            url,
            qr_svg,
            expires_in_seconds: SESSION_MINUTES * 60,
        },
    ))
}

fn serve(listener: TcpListener, session: WirelessSession) {
    while !session.stop.load(Ordering::Relaxed) && Instant::now() < session.expires {
        match listener.accept() {
            Ok((stream, _)) => {
                let session = session.clone();
                std::thread::spawn(move || handle(stream, session));
            }
            Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(120));
            }
            Err(_) => break,
        }
    }
    session.stop.store(true, Ordering::Relaxed);
}

fn respond(stream: &mut TcpStream, status: &str, content_type: &str, body: &[u8]) {
    let header = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(body);
    let _ = stream.flush();
}

fn handle(mut stream: TcpStream, session: WirelessSession) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(15)));
    let mut buffer = Vec::new();
    let mut chunk = [0u8; 8192];
    // Read headers first.
    let header_end = loop {
        match stream.read(&mut chunk) {
            Ok(0) => return,
            Ok(n) => {
                buffer.extend_from_slice(&chunk[..n]);
                if let Some(pos) = find(&buffer, b"\r\n\r\n") {
                    break pos + 4;
                }
                if buffer.len() > 16384 {
                    respond(&mut stream, "404 Not Found", "text/plain", b"Not found");
                    return;
                }
            }
            Err(_) => return,
        }
    };
    let head = String::from_utf8_lossy(&buffer[..header_end]).to_string();
    let mut parts = head.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("").to_string();
    let page_path = format!("/p/{}", session.token);
    let upload_path = format!("/p/{}/upload", session.token);

    if Instant::now() >= session.expires || session.stop.load(Ordering::Relaxed) {
        respond(&mut stream, "404 Not Found", "text/plain", b"Not found");
        return;
    }
    if method == "GET" && path == page_path {
        let html = phone_page(session.locale_bn, &session.kind);
        respond(
            &mut stream,
            "200 OK",
            "text/html; charset=utf-8",
            html.as_bytes(),
        );
        return;
    }
    if method == "POST" && path == upload_path {
        {
            let mut attempts = session.attempts.lock().unwrap_or_else(|e| e.into_inner());
            *attempts += 1;
            if *attempts > MAX_ATTEMPTS {
                respond(
                    &mut stream,
                    "429 Too Many Requests",
                    "text/plain",
                    b"Too many tries",
                );
                return;
            }
        }
        let length = head
            .lines()
            .find_map(|line| {
                let (name, value) = line.split_once(':')?;
                if name.eq_ignore_ascii_case("content-length") {
                    value.trim().parse::<usize>().ok()
                } else {
                    None
                }
            })
            .unwrap_or(0);
        if length == 0 || length > MAX_UPLOAD {
            respond(
                &mut stream,
                "413 Payload Too Large",
                "text/plain",
                b"Photo is too large",
            );
            return;
        }
        let mut body = buffer[header_end..].to_vec();
        while body.len() < length {
            match stream.read(&mut chunk) {
                Ok(0) => break,
                Ok(n) => body.extend_from_slice(&chunk[..n]),
                Err(_) => break,
            }
            if body.len() > MAX_UPLOAD {
                respond(
                    &mut stream,
                    "413 Payload Too Large",
                    "text/plain",
                    b"Photo is too large",
                );
                return;
            }
        }
        body.truncate(length);
        if body.len() != length || !is_image(&body) {
            respond(&mut stream, "400 Bad Request", "text/plain", b"Not a photo");
            return;
        }
        if let Ok(mut slot) = session.received.lock() {
            *slot = Some(body);
        }
        respond(&mut stream, "200 OK", "text/plain", b"OK");
        return;
    }
    respond(&mut stream, "404 Not Found", "text/plain", b"Not found");
}

fn find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

fn is_image(bytes: &[u8]) -> bool {
    bytes.starts_with(&[0xFF, 0xD8, 0xFF])
        || bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A])
        || (bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP")
}

fn phone_page(bn: bool, kind: &str) -> String {
    let square = kind == "party";
    let (title, take, retake, send, done, hint) = if bn {
        (
            "ছবি পাঠান",
            "ছবি তুলুন",
            "আবার তুলুন",
            "পাঠান",
            "হয়ে গেছে। এই পেজটি বন্ধ করতে পারেন।",
            "ছবিটি সরাসরি কম্পিউটারে যাবে। কোথাও আপলোড হবে না।",
        )
    } else {
        (
            "Send photo",
            "Take photo",
            "Retake",
            "Send",
            "Done. You can close this page.",
            "The photo goes straight to the computer. It is not uploaded anywhere.",
        )
    };
    format!(
        r#"<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
body{{font-family:system-ui,sans-serif;margin:0;padding:20px;background:#f4f6f4;color:#17211a}}
h1{{font-size:22px;margin:0 0 6px}} p{{color:#55645a;margin:0 0 18px}}
button,label.btn{{display:block;width:100%;box-sizing:border-box;padding:16px;margin:10px 0;border:0;border-radius:4px;background:#176b3a;color:#fff;font-size:18px;font-weight:700;text-align:center}}
button.secondary{{background:#fff;color:#17211a;border:1px solid #b9c4bb}}
canvas{{width:100%;border-radius:4px;background:#dde5dd;display:none}}
input{{display:none}}
</style></head><body>
<h1>{title}</h1><p>{hint}</p>
<label class="btn" for="file">{take}</label>
<input id="file" type="file" accept="image/jpeg,image/png,image/webp" capture="{capture}">
<canvas id="canvas"></canvas>
<button id="retake" class="secondary" style="display:none">{retake}</button>
<button id="send" style="display:none">{send}</button>
<p id="done" style="display:none;font-weight:700"></p>
<script>
const square={square};
const file=document.getElementById('file'),canvas=document.getElementById('canvas');
const send=document.getElementById('send'),retake=document.getElementById('retake'),done=document.getElementById('done');
file.addEventListener('change',()=>{{
  const img=new Image();
  img.onload=()=>{{
    let w=img.naturalWidth,h=img.naturalHeight,sx=0,sy=0;
    if(square){{const side=Math.min(w,h);sx=(w-side)/2;sy=(h-side)/2;w=side;h=side;}}
    const max=1600,scale=Math.min(1,max/Math.max(w,h));
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    canvas.getContext('2d').drawImage(img,sx,sy,w,h,0,0,canvas.width,canvas.height);
    canvas.style.display='block';send.style.display='block';retake.style.display='block';
    URL.revokeObjectURL(img.src);
  }};
  if(file.files[0])img.src=URL.createObjectURL(file.files[0]);
}});
retake.addEventListener('click',()=>file.click());
send.addEventListener('click',()=>{{
  send.disabled=true;
  canvas.toBlob(async blob=>{{
    try{{
      const res=await fetch(location.pathname+'/upload',{{method:'POST',body:blob,headers:{{'Content-Type':'image/jpeg'}}}});
      if(!res.ok)throw new Error('bad');
      done.textContent='{done}';done.style.display='block';
      send.style.display='none';retake.style.display='none';
    }}catch(e){{send.disabled=false;done.textContent='!';done.style.display='block';}}
  }},'image/jpeg',0.88);
}});
</script></body></html>"#,
        lang = if bn { "bn" } else { "en" },
        capture = if square { "user" } else { "environment" },
        square = square,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_is_128_bit_hex() {
        let token = new_token();
        assert_eq!(token.len(), 64);
        assert!(token.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(token, new_token());
    }

    #[test]
    fn image_magic_bytes_only() {
        assert!(is_image(&[0xFF, 0xD8, 0xFF, 0x00]));
        assert!(!is_image(b"not an image"));
        assert!(!is_image(&[]));
    }

    #[test]
    fn phone_page_has_capture_and_no_external_resources() {
        let page = phone_page(false, "party");
        assert!(page.contains("capture=\"user\""));
        assert!(!page.contains("http://"));
        assert!(!page.contains("https://"));
        let receipt = phone_page(true, "receipt");
        assert!(receipt.contains("capture=\"environment\""));
    }
}
