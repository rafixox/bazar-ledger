//! Party photo processing. The original file is never stored: every
//! photo is decoded in Rust, center-cropped square, resized to at most
//! 256x256, and re-encoded as JPEG (which strips EXIF and all other
//! metadata) until it fits the byte cap. Storage is a SQLite BLOB,
//! never base64 text.

use bazar_application::AppError;
use image::{DynamicImage, GenericImageView, ImageEncoder};
use sha2::{Digest, Sha256};

/// Reject absurd inputs before decoding (a phone photo is a few MB).
pub const MAX_INPUT_BYTES: usize = 15 * 1024 * 1024;
/// Stored avatar cap. Target is under 30 KB per party so 100 photos
/// add under ~3 MB to the database.
pub const MAX_STORED_BYTES: usize = 30 * 1024;
pub const AVATAR_SIZE: u32 = 256;

pub struct ProcessedPhoto {
    pub mime: &'static str,
    pub width: u32,
    pub height: u32,
    pub sha256: String,
    pub data: Vec<u8>,
}

fn invalid(message: &str) -> AppError {
    AppError::Validation(message.to_string())
}

fn sniff_format(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("jpeg")
    } else if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        Some("png")
    } else if bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("webp")
    } else {
        None
    }
}

fn encode_jpeg(image: &DynamicImage, quality: u8) -> Result<Vec<u8>, AppError> {
    let rgb = image.to_rgb8();
    let mut out = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, quality)
        .write_image(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            image::ExtendedColorType::Rgb8,
        )
        .map_err(|_| invalid("photo could not be processed; choose a JPG, PNG, or WebP image"))?;
    Ok(out)
}

/// Validate and shrink an uploaded party photo. The UI is untrusted:
/// format is sniffed from magic bytes, the image is fully decoded
/// here, and only the small re-encoded avatar leaves this function.
pub fn process_party_photo(bytes: &[u8]) -> Result<ProcessedPhoto, AppError> {
    if bytes.is_empty() {
        return Err(invalid("choose a photo file first"));
    }
    if bytes.len() > MAX_INPUT_BYTES {
        return Err(invalid(
            "photo file is larger than 15 MB; choose a smaller photo",
        ));
    }
    if sniff_format(bytes).is_none() {
        return Err(invalid("photo must be a JPG, PNG, or WebP image"));
    }
    let image = image::load_from_memory(bytes)
        .map_err(|_| invalid("photo file is damaged or not a real image"))?;
    let (width, height) = image.dimensions();
    if width == 0 || height == 0 {
        return Err(invalid("photo file is damaged or not a real image"));
    }
    // Center-crop square, then resize. Re-encoding strips EXIF.
    let side = width.min(height);
    let cropped = image.crop_imm((width - side) / 2, (height - side) / 2, side, side);
    for size in [AVATAR_SIZE, 192, 160, 128] {
        let resized = if side > size {
            cropped.resize_exact(size, size, image::imageops::FilterType::Triangle)
        } else {
            cropped.clone()
        };
        for quality in [82u8, 72, 62, 52, 42] {
            let data = encode_jpeg(&resized, quality)?;
            if data.len() <= MAX_STORED_BYTES {
                let sha256 = Sha256::digest(&data)
                    .iter()
                    .map(|byte| format!("{byte:02x}"))
                    .collect();
                return Ok(ProcessedPhoto {
                    mime: "image/jpeg",
                    width: resized.width(),
                    height: resized.height(),
                    sha256,
                    data,
                });
            }
        }
    }
    Err(invalid(
        "photo could not be made small enough; choose a simpler photo",
    ))
}

/// Receipt photo: keep the whole frame (no square crop), at most
/// 1200px on the long side and 250 KB stored. EXIF stripped by
/// re-encoding, original never stored.
pub fn process_receipt_photo(bytes: &[u8]) -> Result<ProcessedPhoto, AppError> {
    if bytes.is_empty() {
        return Err(invalid("choose a photo first"));
    }
    if bytes.len() > MAX_INPUT_BYTES {
        return Err(invalid(
            "photo file is larger than 15 MB; choose a smaller photo",
        ));
    }
    if sniff_format(bytes).is_none() {
        return Err(invalid("photo must be a JPG, PNG, or WebP image"));
    }
    let image = image::load_from_memory(bytes)
        .map_err(|_| invalid("photo file is damaged or not a real image"))?;
    for max_side in [1200u32, 1000, 800, 640] {
        let resized = image.thumbnail(max_side, max_side);
        for quality in [80u8, 70, 60, 50] {
            let data = encode_jpeg(&resized, quality)?;
            if data.len() <= 250 * 1024 {
                let sha256 = Sha256::digest(&data)
                    .iter()
                    .map(|byte| format!("{byte:02x}"))
                    .collect();
                return Ok(ProcessedPhoto {
                    mime: "image/jpeg",
                    width: resized.width(),
                    height: resized.height(),
                    sha256,
                    data,
                });
            }
        }
    }
    Err(invalid(
        "photo could not be made small enough; choose a simpler photo",
    ))
}

const BASE64: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/// Base64 for the single-photo IPC response only. Stored data stays a
/// binary BLOB; lists never carry photo bytes.
pub fn base64_encode(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b = [
            chunk[0],
            *chunk.get(1).unwrap_or(&0),
            *chunk.get(2).unwrap_or(&0),
        ];
        out.push(BASE64[(b[0] >> 2) as usize] as char);
        out.push(BASE64[(((b[0] & 3) << 4) | (b[1] >> 4)) as usize] as char);
        out.push(if chunk.len() > 1 {
            BASE64[(((b[1] & 15) << 2) | (b[2] >> 6)) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            BASE64[(b[2] & 63) as usize] as char
        } else {
            '='
        });
    }
    out
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    fn noisy_png(width: u32, height: u32) -> Vec<u8> {
        // Deterministic pseudo-random pixels: worst case for JPEG size,
        // like a detailed phone photo.
        let mut seed = 0x1234_5678u32;
        let mut next = move || {
            seed ^= seed << 13;
            seed ^= seed >> 17;
            seed ^= seed << 5;
            (seed >> 24) as u8
        };
        let image =
            image::RgbImage::from_fn(width, height, |_, _| image::Rgb([next(), next(), next()]));
        let mut out = Vec::new();
        image::codecs::png::PngEncoder::new(&mut out)
            .write_image(
                image.as_raw(),
                width,
                height,
                image::ExtendedColorType::Rgb8,
            )
            .unwrap();
        out
    }

    #[test]
    fn large_photo_shrinks_under_cap() {
        let input = noisy_png(1200, 900);
        let processed = process_party_photo(&input).unwrap();
        assert!(processed.data.len() <= MAX_STORED_BYTES);
        assert_eq!(processed.mime, "image/jpeg");
        assert!(processed.width <= AVATAR_SIZE);
        assert_eq!(processed.width, processed.height);
        // JPEG magic, no EXIF segment from the source.
        assert!(processed.data.starts_with(&[0xFF, 0xD8]));
        assert!(!processed.data.windows(4).any(|window| window == b"Exif"));
    }

    #[test]
    fn rejects_wrong_format_and_corrupt() {
        assert!(process_party_photo(b"not an image at all").is_err());
        assert!(process_party_photo(&[0xFF, 0xD8, 0xFF, 0x00, 0x01]).is_err());
        assert!(process_party_photo(&[]).is_err());
    }

    #[test]
    fn receipt_photo_keeps_frame_and_shrinks_under_cap() {
        let input = noisy_png(2400, 1600);
        let processed = process_receipt_photo(&input).unwrap();
        assert!(processed.data.len() <= 250 * 1024);
        assert!(processed.width <= 1200 && processed.height <= 1200);
        assert_ne!(processed.width, processed.height);
        assert!(!processed.data.windows(4).any(|window| window == b"Exif"));
        // HEIC magic is not accepted directly; export as JPG first.
        assert!(process_receipt_photo(b"\x00\x00\x00\x18ftypheic").is_err());
    }

    #[test]
    fn base64_round_trip_shape() {
        assert_eq!(base64_encode(b"abc"), "YWJj");
        assert_eq!(base64_encode(b"a"), "YQ==");
        assert_eq!(base64_encode(b"ab"), "YWI=");
    }
}
