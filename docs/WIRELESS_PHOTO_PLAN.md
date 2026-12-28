# Wireless phone photo (Option A shipped v0.7.0, disconnect v0.7.2)

Idea: click a button in the desktop app, a QR code appears, the phone
on the same Wi-Fi opens a page served by the app itself, takes a
photo, crops it, uploads it, and the page closes. No cloud, no
account, nothing hosted by us. Option A was owner approved and
shipped in v0.7.0 for party and receipt photos. Closing a session on
the computer, accepting or removing the photo, timeout, or closing
from the phone invalidates the token at once. The phone page polls
every 800 ms, clears any preview, and asks the user to scan the QR
code again for a new session; uploads after close are rejected with
410. The listener lingers 30 seconds after close only so an open
phone page can learn the session ended. Phone close shows
"Phone disconnected" on the computer, and Start again issues a new
QR code.

## The hard limit

A live in-page camera (`getUserMedia`) only works in a secure
context: HTTPS with a trusted certificate, or localhost. A plain
HTTP page at a LAN address such as `http://192.168.1.20:PORT` is not
a secure context, so the phone browser hides the camera API
entirely. Localhost on the phone is the phone itself, not the
computer. This is a browser rule, not something app code can bypass.

## Options

### A. Capture file over plain HTTP (recommended)

The phone page uses a file input with `accept="image/*"` and
`capture="environment"` (rear camera for receipts, `user` for party
photos). Android Chrome and iOS Safari open the camera directly;
the user takes the photo with the phone's own camera UI, then our
page shows it with crop (square for party photo, free for receipt),
retake, and upload. Works over plain HTTP on the LAN, no certificate
warning, no install. Limits: no live preview inside our page, the
camera UI is the phone's, HEIC from iPhones must be handled
(restrict accept types so iOS transcodes to JPEG, and validate in
Rust anyway).

### B. Self-signed HTTPS with live camera

The app generates a certificate and serves HTTPS. Live preview and
our own shutter button work after the user taps through a browser
privacy warning on the phone (Advanced / Show Details, then visit).
The warning returns when the certificate or address changes, and
teaching market users to bypass security warnings is bad practice.
More moving parts: certificate generation, storage, expiry.

### C. WebRTC stream

Same secure-context requirement as B for capturing, plus signaling,
ICE, and DTLS complexity, to stream video we only need one frame
from. Not justified for a still photo.

### D. Platform extras

mDNS (`.local` name) can make the address stable but does not make
HTTP a secure context. A public domain with a real certificate
pointing at a LAN address needs DNS control and breaks the
standalone, no-server rule. A tunnel service sends data through a
third party; rejected.

## Recommended design (Option A)

- Desktop button "Take photo with phone" beside the existing photo
  field, and later on sale/payment for a receipt photo.
- Clicking starts a temporary HTTP server in Rust on a random free
  port, bound to the LAN interface, only while the dialog is open.
  It stops on accept, remove, close, or timeout (5 minutes).
- The QR code encodes `http://<lan-ip>:<port>/p/<token>` where the
  token is 128-bit random, single purpose, expires with the dialog.
  No directory listing, no other routes, wrong token gets 404.
- The phone page is one small self-contained page in Bangla/English:
  take photo, crop, retake, upload, done. After upload it shows
  "Done, you can close this page" and the token dies.
- Desktop dialog shows waiting / received / accepted states with
  the photo preview, Accept, Retake (new token), Remove, Close.
- Upload limits: one image, max size (for example 12 MB), content
  type checked by magic bytes in Rust, decoded, EXIF stripped,
  re-encoded. Party photo reuses the existing pipeline (square
  crop, max 256px, JPEG at most 30 KB, SQLite BLOB, never synced).
  Receipt photo is a separate decision: bigger size, attached to a
  sale or payment, shown in profile/PDF or not, backup size impact,
  never cloud-synced like party photos.
- Network reality: phone and computer must share Wi-Fi (or the
  computer joins the phone hotspot). Multiple interfaces (VPN,
  Ethernet plus Wi-Fi) means offering the likely LAN address and
  showing the address as text under the QR for manual entry.
  Windows Firewall may ask once to allow the app on private
  networks; the dialog explains this in plain words. Guest Wi-Fi
  with client isolation will block it; the help text says so.
- Security: token entropy 128 bit, short expiry, one upload,
  rate-limited attempts, no listing, no logs with token or image,
  server only while dialog open, LAN only, nothing leaves the
  network. Plain HTTP means someone on the same Wi-Fi could in
  theory see the photo in transit; acceptable for a market LAN,
  stated plainly, and Option B exists if the owner wants encryption
  with the warning cost.

## Milestones if approved

1. Temporary server + token + QR dialog + phone page with capture,
   crop, upload; party photo only. Exit: Android and iPhone on the
   same Wi-Fi complete a party photo, timeout and wrong token fail,
   server stops on close.
2. Receipt photo on sale/payment with storage, backup, and display
   decisions. Exit: dummy backup round trip, PDF choice honored.
3. Polish: interface picker when several LAN addresses exist,
   firewall help, Bangla copy check, small-screen dialog.

Effort: milestone 1 is a medium feature (server, QR rendering, phone
page, crop UI, tests). Risk is mostly network variety, not code.

## Decisions for the owner

1. Option A (no warning, phone camera UI) or B (live preview,
   security warning on the phone)?
2. Party photo first, receipt photo first, or both?
3. Receipt photo in PDF and backup, or screen only?
4. Timeout length and whether retake keeps the same QR.
