#![allow(clippy::expect_used)]

use bazar_application::{CreateParty, LedgerService};
use bazar_domain::PartyKind;
use bazar_infrastructure::SqliteStore;
use image::ImageEncoder;
use std::sync::Arc;
use uuid::Uuid;

fn noisy_png(width: u32, height: u32) -> Vec<u8> {
    let mut seed = 0x9e37_79b9u32;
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
        .expect("png");
    out
}

fn farmer(service: &LedgerService, name: &str) -> bazar_application::PartyView {
    service
        .create_party(CreateParty {
            kind: PartyKind::Farmer,
            name: name.into(),
            phone: None,
            address: None,
            confirm_distinct: true,
            opening_balance: None,
            business_date: None,
        })
        .expect("enroll")
}

#[test]
fn photo_shrinks_stores_blob_and_travels_in_backup() {
    let dir = std::env::temp_dir().join(format!("bazar-photo-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).expect("dir");
    let store = Arc::new(SqliteStore::open(&dir.join("main.db")).expect("store"));
    let service = LedgerService::new(store.clone());
    let party = farmer(&service, "Photo Farmer");
    assert!(!party.has_photo);

    // Large detailed image, like a phone photo.
    let input = noisy_png(1600, 1200);
    let updated = service
        .set_party_photo(party.id, &input)
        .expect("set photo");
    assert!(updated.has_photo);
    let photo = service
        .get_party_photo(party.id)
        .expect("get photo")
        .expect("photo exists");
    assert!(
        photo.byte_size <= 30 * 1024,
        "stored {} bytes",
        photo.byte_size
    );
    assert!(photo.width <= 256 && photo.height <= 256);
    assert_eq!(photo.mime, "image/jpeg");
    assert!(photo.data_url.starts_with("data:image/jpeg;base64,"));

    // Lists carry only the flag, never photo bytes.
    let listed = service.list_parties(None, "").expect("list");
    let json = serde_json::to_string(&listed).expect("json");
    assert!(json.contains("\"has_photo\":true"));
    assert!(!json.contains("data_url"));
    assert!(json.len() < 2000, "list payload {} bytes", json.len());

    // Corrupt and wrong-format uploads are rejected, photo untouched.
    assert!(service.set_party_photo(party.id, b"hello").is_err());
    assert!(service
        .set_party_photo(party.id, &[0xFF, 0xD8, 0xFF, 0x00])
        .is_err());
    assert!(service.get_party_photo(party.id).expect("get").is_some());

    // Backup preview counts the photo; import restores it identically.
    let backup = dir.join("photo.bazarledger");
    store.export_backup_file(&backup).expect("backup");
    let restored_store = Arc::new(SqliteStore::open(&dir.join("restored.db")).expect("restored"));
    let preview = restored_store
        .preview_backup_file(&backup)
        .expect("preview");
    assert_eq!(preview.counts.party_photos, 1);
    assert_eq!(preview.summary.counts.party_photos, 1);
    restored_store
        .import_backup_file(&backup, Some(&preview.file_sha256))
        .expect("import");
    let restored = LedgerService::new(restored_store);
    let restored_photo = restored
        .get_party_photo(party.id)
        .expect("get restored")
        .expect("restored photo");
    assert_eq!(restored_photo.data_url, photo.data_url);
    assert_eq!(restored_photo.byte_size, photo.byte_size);

    // Remove works and is optional/idempotent.
    let removed = service.remove_party_photo(party.id).expect("remove");
    assert!(!removed.has_photo);
    assert!(service.get_party_photo(party.id).expect("get").is_none());
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn hundred_photos_stay_small() {
    let store = Arc::new(SqliteStore::in_memory().expect("store"));
    let service = LedgerService::new(store);
    let input = noisy_png(1200, 900);
    let mut total: i64 = 0;
    for index in 0..100 {
        let party = farmer(&service, &format!("Photo Farmer {index}"));
        service.set_party_photo(party.id, &input).expect("set");
        let photo = service
            .get_party_photo(party.id)
            .expect("get")
            .expect("exists");
        assert!(photo.byte_size <= 30 * 1024);
        total += photo.byte_size;
    }
    // 100 worst-case photos add under 3 MB of stored avatar data.
    assert!(total < 3 * 1024 * 1024, "100 photos = {total} bytes");
    let listed = service.list_parties(None, "").expect("list");
    assert_eq!(listed.iter().filter(|party| party.has_photo).count(), 100);
}
