//! Wireless phone photo (Option A, owner approved 2026-12-28).
//!
//! Clicking the button starts a temporary HTTP server on a random LAN
//! port. The phone on the same Wi-Fi scans a QR code, opens one page,
//! takes a photo with its own camera, crops it, and uploads it. The
//! server stops on accept, close, or after five minutes. Closing
//! invalidates the token at once; the listener stays for a short
//! grace period only so the phone page can learn the session closed
//! and ask for a fresh QR scan. Nothing leaves the local network
//! and no cloud is involved.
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
const CLOSE_GRACE_SECONDS: u64 = 30;

#[derive(Clone)]
pub struct WirelessSession {
    pub token: String,
    pub kind: String,
    pub target_id: Uuid,
    pub locale_bn: bool,
    pub expires: Instant,
    pub received: Arc<Mutex<Option<Vec<u8>>>>,
    pub stop: Arc<AtomicBool>,
    pub closed: Arc<AtomicBool>,
    pub phone_closed: Arc<AtomicBool>,
    pub phone_connected: Arc<AtomicBool>,
    pub closed_at: Arc<Mutex<Option<Instant>>>,
    pub attempts: Arc<Mutex<u32>>,
}

impl WirelessSession {
    /// Invalidate the token immediately. The listener lingers for
    /// CLOSE_GRACE_SECONDS so an open phone page can poll, learn the
    /// session is closed, clear its preview, and ask for a rescan.
    pub fn close(&self, by_phone: bool) {
        if by_phone {
            self.phone_closed.store(true, Ordering::Relaxed);
        }
        if !self.closed.swap(true, Ordering::Relaxed) {
            if let Ok(mut slot) = self.closed_at.lock() {
                *slot = Some(Instant::now());
            }
        }
    }

    pub fn is_closed(&self) -> bool {
        self.closed.load(Ordering::Relaxed) || Instant::now() >= self.expires
    }

    fn grace_over(&self) -> bool {
        if Instant::now() >= self.expires + Duration::from_secs(CLOSE_GRACE_SECONDS) {
            return true;
        }
        match self.closed_at.lock().ok().and_then(|slot| *slot) {
            Some(at) => Instant::now() >= at + Duration::from_secs(CLOSE_GRACE_SECONDS),
            None => false,
        }
    }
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
        closed: Arc::new(AtomicBool::new(false)),
        phone_closed: Arc::new(AtomicBool::new(false)),
        phone_connected: Arc::new(AtomicBool::new(false)),
        closed_at: Arc::new(Mutex::new(None)),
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
    while !session.stop.load(Ordering::Relaxed) && !session.grace_over() {
        if Instant::now() >= session.expires {
            session.close(false);
        }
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
    let status_path = format!("/p/{}/status", session.token);
    let close_path = format!("/p/{}/close", session.token);
    let closed = session.is_closed() || session.stop.load(Ordering::Relaxed);
    if closed {
        session.close(false);
    }

    if method == "GET" && path == status_path {
        if closed {
            respond(&mut stream, "200 OK", "text/plain", b"closed");
        } else {
            session.phone_connected.store(true, Ordering::Relaxed);
            respond(&mut stream, "200 OK", "text/plain", b"open");
        }
        return;
    }
    if method == "POST" && path == close_path {
        if closed {
            respond(
                &mut stream,
                "410 Gone",
                "text/plain; charset=utf-8",
                closed_message(session.locale_bn).as_bytes(),
            );
        } else {
            session.close(true);
            respond(&mut stream, "200 OK", "text/plain", b"closed");
        }
        return;
    }
    if method == "GET" && path == page_path {
        if closed {
            let html = closed_page(session.locale_bn);
            respond(
                &mut stream,
                "410 Gone",
                "text/html; charset=utf-8",
                html.as_bytes(),
            );
            return;
        }
        session.phone_connected.store(true, Ordering::Relaxed);
        let html = phone_page(session.locale_bn, &session.kind);
        respond(
            &mut stream,
            "200 OK",
            "text/html; charset=utf-8",
            html.as_bytes(),
        );
        return;
    }
    if method == "POST" && path == upload_path && closed {
        respond(
            &mut stream,
            "410 Gone",
            "text/plain; charset=utf-8",
            closed_message(session.locale_bn).as_bytes(),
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
        if session.is_closed() || session.stop.load(Ordering::Relaxed) {
            respond(
                &mut stream,
                "410 Gone",
                "text/plain; charset=utf-8",
                closed_message(session.locale_bn).as_bytes(),
            );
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

fn closed_message(bn: bool) -> &'static str {
    if bn {
        "সেশন বন্ধ হয়েছে। নতুন সেশনের জন্য কম্পিউটারের QR কোডটি আবার স্ক্যান করুন।"
    } else {
        "Session closed. Scan the QR code on the computer again for a new session."
    }
}

fn closed_page(bn: bool) -> String {
    let (title, message) = if bn {
        ("সেশন বন্ধ হয়েছে", closed_message(true))
    } else {
        ("Session closed", closed_message(false))
    };
    format!(
        r#"<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
body{{font-family:system-ui,sans-serif;margin:0;padding:20px;background:#f4f3f7;color:#1d1929}}
h1{{font-size:22px;margin:0 0 8px}} p{{color:#584e74;line-height:1.5}}
</style></head><body>
<h1>{title}</h1><p>{message}</p>
</body></html>"#,
        lang = if bn { "bn" } else { "en" },
    )
}

fn phone_page(bn: bool, kind: &str) -> String {
    let square = kind == "party";
    let (title, take, retake, send, done, hint, close, closed_title, bad_photo) = if bn {
        (
            "ছবি পাঠান",
            "ছবি তুলুন",
            "আবার তুলুন",
            "পাঠান",
            "হয়ে গেছে। এই পেজটি বন্ধ করতে পারেন।",
            "ছবিটি সরাসরি কম্পিউটারে যাবে। কোথাও আপলোড হবে না।",
            "সেশন বন্ধ করুন",
            "সেশন বন্ধ হয়েছে",
            "এই ছবিটি খোলা যায়নি। আবার ছবি তুলুন, অথবা JPG ছবি বেছে নিন।",
        )
    } else {
        (
            "Send photo",
            "Take photo",
            "Retake",
            "Send",
            "Done. You can close this page.",
            "The photo goes straight to the computer. It is not uploaded anywhere.",
            "Close session",
            "Session closed",
            "This photo could not be opened. Take the photo again, or choose a JPG photo.",
        )
    };
    let closed = closed_message(bn);
    format!(
        r##"<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
body{{font-family:system-ui,sans-serif;margin:0;padding:20px;background:#f4f3f7;color:#1d1929}}
h1{{font-size:22px;margin:0 0 6px}} p{{color:#584e74;margin:0 0 18px;line-height:1.5}}
button,label.btn{{display:block;width:100%;box-sizing:border-box;padding:16px;margin:10px 0;border:0;border-radius:4px;background:#3e2a78;color:#fff;font-size:18px;font-weight:700;text-align:center}}
button.secondary{{background:#fff;color:#1d1929;border:1px solid #c7c1d7}}
canvas{{width:100%;border-radius:4px;background:#e8e6ef;display:none}}
input{{display:none}}
</style></head><body>
<svg width="44" height="44" viewBox="0 0 96 96" aria-hidden="true"><rect width="96" height="96" rx="4" fill="#3e2a78"/><g transform="translate(16.8 16.8) scale(0.65)" fill="#fff"><rect x="18" y="20" width="60" height="10"/><rect x="66" y="20" width="10" height="60"/><circle cx="42" cy="56" r="19" fill="none" stroke="#fff" stroke-width="10"/></g></svg><h1 id="title">{title}</h1><p id="hint">{hint}</p>
<div id="controls">
<label class="btn" id="take" for="file">{take}</label>
<input id="file" type="file" accept="image/*" capture="{capture}">
<canvas id="canvas"></canvas>
<button id="retake" class="secondary" style="display:none">{retake}</button>
<button id="send" style="display:none">{send}</button>
<button id="close" class="secondary">{close}</button>
</div>
<p id="done" style="display:none;font-weight:700"></p>
<script>
const square={square};
const file=document.getElementById('file'),canvas=document.getElementById('canvas');
const send=document.getElementById('send'),retake=document.getElementById('retake'),done=document.getElementById('done');
const title=document.getElementById('title'),hint=document.getElementById('hint'),controls=document.getElementById('controls');
const closeButton=document.getElementById('close');
let sessionClosed=false;
function showClosed(){{
  if(sessionClosed)return;
  sessionClosed=true;
  clearInterval(pollTimer);
  file.value='';
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  canvas.width=0;canvas.height=0;
  controls.style.display='none';
  title.textContent='{closed_title}';
  hint.textContent='{closed}';
  done.style.display='none';
}}
async function checkSession(){{
  if(sessionClosed)return;
  try{{
    const res=await fetch(location.pathname+'/status',{{cache:'no-store'}});
    const text=await res.text();
    if(!res.ok||text.trim()!=='open')showClosed();
  }}catch(e){{showClosed();}}
}}
const pollTimer=setInterval(checkSession,800);
checkSession();
closeButton.addEventListener('click',async()=>{{
  closeButton.disabled=true;
  try{{await fetch(location.pathname+'/close',{{method:'POST'}});}}catch(e){{}}
  showClosed();
}});
file.addEventListener('change',()=>{{
  if(sessionClosed)return;
  const img=new Image();
  img.onload=()=>{{
    if(sessionClosed)return;
    let w=img.naturalWidth,h=img.naturalHeight,sx=0,sy=0;
    if(square){{const side=Math.min(w,h);sx=(w-side)/2;sy=(h-side)/2;w=side;h=side;}}
    const max=1600,scale=Math.min(1,max/Math.max(w,h));
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    canvas.getContext('2d').drawImage(img,sx,sy,w,h,0,0,canvas.width,canvas.height);
    canvas.style.display='block';send.style.display='block';retake.style.display='block';
    URL.revokeObjectURL(img.src);
  }};
  img.onerror=()=>{{done.textContent='{bad_photo}';done.style.display='block';}};
  if(file.files[0])img.src=URL.createObjectURL(file.files[0]);
}});
retake.addEventListener('click',()=>file.click());
send.addEventListener('click',()=>{{
  if(sessionClosed)return;
  send.disabled=true;
  canvas.toBlob(async blob=>{{
    try{{
      const res=await fetch(location.pathname+'/upload',{{method:'POST',body:blob,headers:{{'Content-Type':'image/jpeg'}}}});
      if(res.status===410){{showClosed();return;}}
      if(!res.ok)throw new Error('bad');
      done.textContent='{done}';done.style.display='block';
      send.style.display='none';retake.style.display='none';
    }}catch(e){{if(!sessionClosed){{send.disabled=false;done.textContent='!';done.style.display='block';}}}}
  }},'image/jpeg',0.88);
}});
</script></body></html>"##,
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

    fn request(port: u16, method: &str, path: &str, body: &[u8]) -> String {
        use std::io::{Read, Write};
        let mut stream = TcpStream::connect(("127.0.0.1", port)).expect("connect");
        let head = format!(
            "{method} {path} HTTP/1.1\r\nHost: localhost\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            body.len()
        );
        stream.write_all(head.as_bytes()).expect("head");
        stream.write_all(body).expect("body");
        let mut response = String::new();
        stream.read_to_string(&mut response).expect("read");
        response
    }

    fn port_and_token(url: &str) -> (u16, String) {
        let after_scheme = url.split("://").nth(1).expect("scheme");
        let authority = after_scheme.split('/').next().expect("authority");
        let port = authority.rsplit(':').next().expect("port").parse().expect("port number");
        let token = url.rsplit('/').next().expect("token").to_string();
        (port, token)
    }

    #[test]
    fn desktop_close_disconnects_phone_and_rejects_upload() {
        let (session, started) = start_session("party", Uuid::new_v4(), false).expect("start");
        let (port, token) = port_and_token(&started.url);
        assert!(request(port, "GET", &format!("/p/{token}/status"), &[]).contains("open"));
        assert!(session.phone_connected.load(Ordering::Relaxed));
        session.close(false);
        assert!(request(port, "GET", &format!("/p/{token}/status"), &[]).contains("closed"));
        let page = request(port, "GET", &format!("/p/{token}"), &[]);
        assert!(page.contains("410"), "{page}");
        assert!(page.contains("Scan the QR code"), "{page}");
        let upload = request(port, "POST", &format!("/p/{token}/upload"), &[0xFF, 0xD8, 0xFF, 0x00]);
        assert!(upload.contains("410"), "{upload}");
        session.stop.store(true, Ordering::Relaxed);
    }

    #[test]
    fn phone_close_disconnects_desktop_and_wrong_token_is_404() {
        let (session, started) = start_session("receipt", Uuid::new_v4(), false).expect("start");
        let (port, token) = port_and_token(&started.url);
        assert!(request(port, "GET", "/p/wrong-token/status", &[]).contains("404"));
        assert!(request(port, "POST", &format!("/p/{token}/close"), &[]).contains("200"));
        assert!(session.phone_closed.load(Ordering::Relaxed));
        assert!(session.is_closed());
        let upload = request(port, "POST", &format!("/p/{token}/upload"), &[0xFF, 0xD8, 0xFF, 0x00]);
        assert!(upload.contains("410"), "{upload}");
        session.stop.store(true, Ordering::Relaxed);
    }

    #[test]
    fn upload_stores_photo_and_rejects_non_image() {
        let (session, started) = start_session("receipt_sale", Uuid::new_v4(), true).expect("start");
        let (port, token) = port_and_token(&started.url);
        let page = request(port, "GET", &format!("/p/{token}"), &[]);
        assert!(page.contains("capture=\"environment\""), "{page}");
        assert!(page.contains("accept=\"image/*\""), "{page}");
        let bad = request(port, "POST", &format!("/p/{token}/upload"), b"not an image");
        assert!(bad.contains("400"), "{bad}");
        let ok = request(
            port,
            "POST",
            &format!("/p/{token}/upload"),
            &[0xFF, 0xD8, 0xFF, 0x00],
        );
        assert!(ok.contains("200"), "{ok}");
        assert!(session.received.lock().expect("lock").is_some());
        session.stop.store(true, Ordering::Relaxed);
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
