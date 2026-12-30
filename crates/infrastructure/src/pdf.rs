use bazar_application::{
    Dashboard, ItemActivity, LedgerEntryView, PartyView, PaymentView, SaleView, StoreProfile,
};
use bazar_domain::{ChargeBasis, CommissionMode, Money, PartyKind, PaymentDirection, RecordStatus};
use chrono::{DateTime, Datelike, Local, NaiveDate, Timelike};
use krilla::color::rgb;
use krilla::geom::{PathBuilder, Point};
use krilla::metadata::Metadata;
use krilla::num::NormalizedF32;
use krilla::page::PageSettings;
use krilla::paint::{Fill, Stroke};
use krilla::text::{Font, TextDirection};
use krilla::Document;
use rust_decimal::Decimal;
use std::collections::HashMap;
use std::sync::Arc;

const PAGE_W: f32 = 595.28;
const PAGE_H: f32 = 841.89;
const MARGIN: f32 = 32.0;
const CONTENT_W: f32 = PAGE_W - MARGIN * 2.0;
const CONTENT_BOTTOM: f32 = 800.0;
/// Party ledger date column. Sized so the widest date plus time cell
/// (Bangla long format at 12 o'clock, "৩১ ডিসে ২০২৬ ১২:৩১ অপরাহ্ণ",
/// about 105pt at 8.5pt) stays on one line; at 96pt it wrapped and
/// doubled every row height around midday (CI 2026-12-30).
const PARTY_DATE_COL_W: f32 = 118.0;
const VIOLET: (u8, u8, u8) = (62, 42, 120);
const INK: (u8, u8, u8) = (29, 25, 41);
const MUTED: (u8, u8, u8) = (88, 78, 116);
const LINE: (u8, u8, u8) = (199, 193, 215);
const RED: (u8, u8, u8) = (156, 58, 28);

const PLEX_REGULAR: &[u8] = include_bytes!("../assets/fonts/IBMPlexSans-Regular.ttf");
const PLEX_SEMIBOLD: &[u8] = include_bytes!("../assets/fonts/IBMPlexSans-SemiBold.ttf");
const NOTO_REGULAR: &[u8] = include_bytes!("../assets/fonts/NotoSansBengali-Regular.ttf");
const NOTO_SEMIBOLD: &[u8] = include_bytes!("../assets/fonts/NotoSansBengali-SemiBold.ttf");

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PdfLocale {
    English,
    Bangla,
}

#[derive(Debug, Clone)]
pub struct PdfOptions {
    pub locale: PdfLocale,
    pub date_format: String,
    pub time_format: String,
    pub app_version: String,
    pub generated_at: Option<DateTime<Local>>,
}

impl PdfOptions {
    pub fn english() -> Self {
        Self {
            locale: PdfLocale::English,
            date_format: "d-mmm-yy".to_string(),
            time_format: "12h".to_string(),
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            generated_at: None,
        }
    }

    pub fn bangla() -> Self {
        Self {
            locale: PdfLocale::Bangla,
            ..Self::english()
        }
    }

    pub fn from_preferences(
        locale: Option<&str>,
        date_format: Option<&str>,
        time_format: Option<&str>,
        app_version: &str,
    ) -> Self {
        Self {
            locale: if locale == Some("bn") {
                PdfLocale::Bangla
            } else {
                PdfLocale::English
            },
            date_format: date_format.unwrap_or("d-mmm-yy").to_string(),
            time_format: time_format.unwrap_or("12h").to_string(),
            app_version: app_version.to_string(),
            generated_at: None,
        }
    }

    fn bn(&self) -> bool {
        self.locale == PdfLocale::Bangla
    }

    fn generated(&self) -> DateTime<Local> {
        self.generated_at.unwrap_or_else(Local::now)
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
enum Weight {
    Regular,
    Semibold,
}

#[derive(Clone, Copy, PartialEq)]
enum Align {
    Left,
    Right,
}

#[derive(Clone)]
enum Op {
    Text {
        x: f32,
        y: f32,
        width: f32,
        size: f32,
        weight: Weight,
        color: (u8, u8, u8),
        align: Align,
        text: String,
    },
    Line {
        x1: f32,
        y1: f32,
        x2: f32,
        y2: f32,
        color: (u8, u8, u8),
        width: f32,
    },
    Logo {
        x: f32,
        y: f32,
        size: f32,
    },
}

struct Labels {
    daily_title: &'static str,
    party_title: &'static str,
    sale_date: &'static str,
    generated: &'static str,
    total_sales: &'static str,
    received: &'static str,
    paid: &'static str,
    due_farmers: &'static str,
    due_wholesalers: &'static str,
    saved_sales: &'static str,
    sales: &'static str,
    farmer: &'static str,
    wholesaler: &'static str,
    items: &'static str,
    total: &'static str,
    status: &'static str,
    saved: &'static str,
    cancelled: &'static str,
    no_sales: &'static str,
    payments: &'static str,
    party: &'static str,
    detail: &'static str,
    reference: &'static str,
    amount: &'static str,
    no_payments: &'static str,
    item_activity: &'static str,
    item: &'static str,
    quantity: &'static str,
    no_items: &'static str,
    check: &'static str,
    saved_sales_total: &'static str,
    cancelled_sales: &'static str,
    received_total: &'static str,
    paid_total: &'static str,
    kind_farmer: &'static str,
    kind_wholesaler: &'static str,
    phone: &'static str,
    address: &'static str,
    opening: &'static str,
    added: &'static str,
    settled: &'static str,
    closing: &'static str,
    date: &'static str,
    movement: &'static str,
    balance: &'static str,
    no_entries: &'static str,
    prepared_by: &'static str,
    received_by: &'static str,
    page: &'static str,
    of: &'static str,
    paid_to_farmer: &'static str,
    received_from_wholesaler: &'static str,
    cash: &'static str,
    bank: &'static str,
    mobile: &'static str,
    cheque: &'static str,
    period: &'static str,
    all_entries: &'static str,
    payable_due: &'static str,
    advance_paid: &'static str,
    outstanding_due: &'static str,
    advance_received: &'static str,
    settled_balance: &'static str,
    commission: &'static str,
    commission_per_product: &'static str,
    commission_full_sale: &'static str,
    farmer_net: &'static str,
    khajna: &'static str,
    wholesaler_total: &'static str,
    total_kg: &'static str,
    expenses: &'static str,
    other_income: &'static str,
    net_profit: &'static str,
}

fn labels(bn: bool) -> Labels {
    if bn {
        Labels {
            daily_title: "দৈনিক সারসংক্ষেপ",
            party_title: "পার্টি লেজার",
            sale_date: "বিক্রির তারিখ",
            generated: "তৈরি করা হয়েছে",
            total_sales: "মোট বিক্রি",
            received: "পাইকারের কাছ থেকে পাওয়া",
            paid: "কৃষককে দেওয়া",
            due_farmers: "কৃষকের পাওনা",
            due_wholesalers: "পাইকারের কাছে বাকি",
            saved_sales: "সংরক্ষিত বিক্রি",
            sales: "বিক্রি",
            farmer: "কৃষক",
            wholesaler: "পাইকার",
            items: "পণ্য",
            total: "মোট",
            status: "অবস্থা",
            saved: "সংরক্ষিত",
            cancelled: "বাতিল",
            no_sales: "এই তারিখে কোনো বিক্রি নেই।",
            payments: "পেমেন্ট ও রসিদ",
            party: "পার্টি",
            detail: "বিবরণ",
            reference: "রসিদ নং",
            amount: "পরিমাণ",
            no_payments: "এই তারিখে কোনো পেমেন্ট নেই।",
            item_activity: "পণ্য অনুযায়ী বিক্রি",
            item: "পণ্য",
            quantity: "পরিমাণ",
            no_items: "এই তারিখে কোনো পণ্য বিক্রি হয়নি।",
            check: "হিসাব মিলিয়ে দেখা",
            saved_sales_total: "সংরক্ষিত বিক্রির মোট",
            cancelled_sales: "বাতিল বিক্রি (মোটে ধরা হয়নি)",
            received_total: "পাওয়া টাকার মোট",
            paid_total: "দেওয়া টাকার মোট",
            kind_farmer: "কৃষক",
            kind_wholesaler: "পাইকার",
            phone: "ফোন",
            address: "গ্রাম / ঠিকানা",
            opening: "শুরুর বাকি",
            added: "যোগ হয়েছে",
            settled: "পরিশোধ হয়েছে",
            closing: "শেষ বাকি",
            date: "তারিখ",
            movement: "লেনদেন",
            balance: "বাকি",
            no_entries: "এই পার্টির এখনো কোনো লেনদেন নেই।",
            prepared_by: "তৈরি করেছেন",
            received_by: "বুঝে পেয়েছেন",
            page: "পৃষ্ঠা",
            of: "/",
            paid_to_farmer: "কৃষককে দেওয়া",
            received_from_wholesaler: "পাইকারের কাছ থেকে পাওয়া",
            cash: "নগদ",
            bank: "ব্যাংক",
            mobile: "মোবাইল ব্যাংকিং",
            cheque: "চেক",
            period: "সময়কাল",
            all_entries: "সব লেনদেন",
            payable_due: "পাওনা বাকি",
            advance_paid: "অগ্রিম দেওয়া",
            outstanding_due: "বকেয়া",
            advance_received: "অগ্রিম পাওয়া",
            settled_balance: "পরিশোধিত",
            commission: "কমিশন",
            commission_per_product: "প্রতি পণ্যে",
            commission_full_sale: "পুরো বিক্রিতে",
            farmer_net: "কৃষকের নিট পাওনা",
            khajna: "খাজনা",
            wholesaler_total: "পাইকারের মোট",
            total_kg: "মোট কেজি",
            expenses: "খরচ",
            other_income: "অন্য আয়",
            net_profit: "নিট লাভ",
        }
    } else {
        Labels {
            daily_title: "Daily summary",
            party_title: "Party ledger",
            sale_date: "Sale date",
            generated: "Generated",
            total_sales: "Total sales",
            received: "Received from wholesalers",
            paid: "Paid to farmers",
            due_farmers: "Due to farmers",
            due_wholesalers: "Due from wholesalers",
            saved_sales: "Saved sales",
            sales: "Sales",
            farmer: "Farmer",
            wholesaler: "Wholesaler",
            items: "Items",
            total: "Total",
            status: "Status",
            saved: "Saved",
            cancelled: "Cancelled",
            no_sales: "No sales recorded for this date.",
            payments: "Payments and receipts",
            party: "Party",
            detail: "Detail",
            reference: "Receipt no.",
            amount: "Amount",
            no_payments: "No payments recorded for this date.",
            item_activity: "Item activity by unit",
            item: "Item",
            quantity: "Quantity",
            no_items: "No item activity for this date.",
            check: "Reconciliation",
            saved_sales_total: "Saved sales total",
            cancelled_sales: "Cancelled sales (not in total)",
            received_total: "Received total",
            paid_total: "Paid total",
            kind_farmer: "Farmer",
            kind_wholesaler: "Wholesaler",
            phone: "Phone",
            address: "Village / address",
            opening: "Opening balance",
            added: "Added",
            settled: "Settled",
            closing: "Closing balance",
            date: "Date",
            movement: "Movement",
            balance: "Balance",
            no_entries: "No ledger entries for this party yet.",
            prepared_by: "Prepared by",
            received_by: "Received by",
            page: "Page",
            of: "of",
            paid_to_farmer: "Paid to farmer",
            received_from_wholesaler: "Received from wholesaler",
            cash: "Cash",
            bank: "Bank",
            mobile: "Mobile banking",
            cheque: "Cheque",
            period: "Period",
            all_entries: "All entries",
            payable_due: "Payable due",
            advance_paid: "Advance paid",
            outstanding_due: "Outstanding due",
            advance_received: "Advance received",
            settled_balance: "Settled",
            commission: "Commission",
            commission_per_product: "Per product",
            commission_full_sale: "Full sale",
            farmer_net: "Farmer net",
            khajna: "Khajna",
            wholesaler_total: "Wholesaler total",
            total_kg: "Total kg",
            expenses: "Expenses",
            other_income: "Other income",
            net_profit: "Net profit",
        }
    }
}

fn font_bytes(weight: Weight, bengali: bool) -> &'static [u8] {
    match (weight, bengali) {
        (Weight::Regular, false) => PLEX_REGULAR,
        (Weight::Semibold, false) => PLEX_SEMIBOLD,
        (Weight::Regular, true) => NOTO_REGULAR,
        (Weight::Semibold, true) => NOTO_SEMIBOLD,
    }
}

fn is_bengali(ch: char) -> bool {
    ('\u{0980}'..='\u{09ff}').contains(&ch)
}

/// Split into single-script runs. Krilla shapes one script per run, and
/// Bengali conjuncts and vowel signs only form correctly when the run
/// handed to the shaper is Bengali. Neutral characters (spaces and
/// punctuation) stay with the run before them.
fn segments(text: &str) -> Vec<(bool, String)> {
    let mut runs: Vec<(bool, String)> = Vec::new();
    for ch in text.chars() {
        let bengali = if is_bengali(ch) {
            Some(true)
        } else if ch.is_alphanumeric() {
            Some(false)
        } else {
            None
        };
        match bengali {
            Some(kind) => {
                if let Some((last_kind, last)) = runs.last_mut() {
                    if *last_kind == kind {
                        last.push(ch);
                        continue;
                    }
                }
                runs.push((kind, ch.to_string()));
            }
            None => {
                if let Some((_, last)) = runs.last_mut() {
                    last.push(ch);
                } else {
                    runs.push((false, ch.to_string()));
                }
            }
        }
    }
    runs
}

fn shaped_width(text: &str, weight: Weight, bengali: bool, size: f32) -> f32 {
    let bytes = font_bytes(weight, bengali);
    let Some(face) = rustybuzz::Face::from_slice(bytes, 0) else {
        return text.chars().count() as f32 * size * 0.55;
    };
    let units = face.units_per_em() as f32;
    let mut buffer = rustybuzz::UnicodeBuffer::new();
    buffer.push_str(text);
    buffer.guess_segment_properties();
    let shaped = rustybuzz::shape(&face, &[], buffer);
    shaped
        .glyph_positions()
        .iter()
        .map(|pos| pos.x_advance as f32)
        .sum::<f32>()
        / units
        * size
}

fn text_width(text: &str, weight: Weight, size: f32) -> f32 {
    segments(text)
        .iter()
        .map(|(bengali, run)| shaped_width(run, weight, *bengali, size))
        .sum()
}

/// Split a long word without breaking a Bengali cluster: a consonant
/// joined by a virama, or carrying a vowel sign, stays together.
fn clusters(word: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut previous_virama = false;
    for ch in word.chars() {
        let combining = matches!(ch,
            '\u{0981}'..='\u{0983}'
            | '\u{09bc}'
            | '\u{09be}'..='\u{09c4}'
            | '\u{09c7}'..='\u{09c8}'
            | '\u{09cb}'..='\u{09cd}'
            | '\u{09d7}'
            | '\u{09e2}'..='\u{09e3}'
            | '\u{09fe}'
            | '\u{200c}'..='\u{200d}'
            | '\u{0300}'..='\u{036f}');
        if (combining || previous_virama) && !out.is_empty() {
            if let Some(last) = out.last_mut() {
                last.push(ch);
            }
        } else {
            out.push(ch.to_string());
        }
        previous_virama = ch == '\u{09cd}' || ch == '\u{200d}';
    }
    out
}

fn wrap(text: &str, width: f32, weight: Weight, size: f32) -> Vec<String> {
    let mut lines = Vec::new();
    for paragraph in text.split('\n') {
        let mut current = String::new();
        for word in paragraph.split_whitespace() {
            let candidate = if current.is_empty() {
                word.to_string()
            } else {
                format!("{current} {word}")
            };
            if text_width(&candidate, weight, size) <= width {
                current = candidate;
                continue;
            }
            if !current.is_empty() {
                lines.push(std::mem::take(&mut current));
            }
            if text_width(word, weight, size) <= width {
                current = word.to_string();
            } else {
                let mut piece = String::new();
                for cluster in clusters(word) {
                    let next = format!("{piece}{cluster}");
                    if !piece.is_empty() && text_width(&next, weight, size) > width {
                        lines.push(std::mem::take(&mut piece));
                        piece = cluster;
                    } else {
                        piece = next;
                    }
                }
                current = piece;
            }
        }
        lines.push(current);
    }
    if lines.is_empty() {
        lines.push(String::new());
    }
    lines
}

fn localize_digits(text: &str, bn: bool) -> String {
    if !bn {
        return text.to_string();
    }
    text.chars()
        .map(|ch| match ch {
            '0'..='9' => char::from_u32(0x09e6 + ch as u32 - '0' as u32).unwrap_or(ch),
            _ => ch,
        })
        .collect()
}

/// Taka with lakh grouping, matching the app (en-IN / bn-BD).
fn money(value: Money, bn: bool) -> String {
    money_decimal(value.decimal(), bn)
}

fn money_decimal(value: Decimal, bn: bool) -> String {
    let negative = value.is_sign_negative() && !value.is_zero();
    let text = format!("{:.2}", value.abs());
    let (whole, fraction) = text.split_once('.').unwrap_or((&text, "00"));
    let grouped = group_lakh(whole);
    let sign = if negative { "-" } else { "" };
    localize_digits(&format!("{sign}৳{grouped}.{fraction}"), bn)
}

fn signed_money(value: Money, bn: bool) -> String {
    if value.decimal().is_sign_positive() && !value.decimal().is_zero() {
        format!("+{}", money(value, bn))
    } else {
        money(value, bn)
    }
}

fn group_lakh(whole: &str) -> String {
    let digits: Vec<char> = whole.chars().collect();
    let mut grouped = String::new();
    for (index, digit) in digits.iter().enumerate() {
        let remaining = digits.len() - index;
        if index > 0 && (remaining == 3 || (remaining > 3 && remaining % 2 == 1)) {
            grouped.push(',');
        }
        grouped.push(*digit);
    }
    grouped
}

/// Quantity/count with lakh grouping and localized digits.
fn plain_number(text: &str, bn: bool) -> String {
    let (sign, unsigned) = match text.strip_prefix('-') {
        Some(rest) => ("-", rest),
        None => ("", text),
    };
    let (whole, fraction) = match unsigned.split_once('.') {
        Some((whole, fraction)) => (whole, Some(fraction)),
        None => (unsigned, None),
    };
    if whole.is_empty() || !whole.chars().all(|ch| ch.is_ascii_digit()) {
        return localize_digits(text, bn);
    }
    let grouped = group_lakh(whole);
    let value = match fraction {
        Some(fraction) if !fraction.is_empty() => format!("{sign}{grouped}.{fraction}"),
        _ => format!("{sign}{grouped}"),
    };
    localize_digits(&value, bn)
}

fn format_date(iso: &str, options: &PdfOptions) -> String {
    let Some(date) = NaiveDate::parse_from_str(&iso[..iso.len().min(10)], "%Y-%m-%d").ok() else {
        return iso.to_string();
    };
    format_naive_date(date, options)
}

fn format_naive_date(date: NaiveDate, options: &PdfOptions) -> String {
    let bn = options.bn();
    let day = date.day();
    let month = date.month();
    let year = date.year();
    let text = match options.date_format.as_str() {
        "yyyy-mm-dd" => format!("{year:04}-{month:02}-{day:02}"),
        "dd/mm/yyyy" => format!("{day:02}/{month:02}/{year:04}"),
        "dd-mm-yyyy" => format!("{day:02}-{month:02}-{year:04}"),
        "d-mmm-yyyy" => format!("{day} {} {year}", month_name(month, bn)),
        _ => format!("{day} {} {:02}", month_name(month, bn), year % 100),
    };
    localize_digits(&text, bn)
}

fn month_name(month: u32, bn: bool) -> &'static str {
    let en = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let bn_names = [
        "জানু",
        "ফেব্রু",
        "মার্চ",
        "এপ্রিল",
        "মে",
        "জুন",
        "জুলাই",
        "আগস্ট",
        "সেপ্টে",
        "অক্টো",
        "নভে",
        "ডিসে",
    ];
    let index = (month.saturating_sub(1) % 12) as usize;
    if bn {
        bn_names[index]
    } else {
        en[index]
    }
}

fn format_time(hour: u32, minute: u32, options: &PdfOptions) -> String {
    let bn = options.bn();
    let text = if options.time_format == "24h" {
        format!("{hour:02}:{minute:02}")
    } else {
        let suffix = if bn {
            if hour < 12 {
                "পূর্বাহ্ণ"
            } else {
                "অপরাহ্ণ"
            }
        } else if hour < 12 {
            "AM"
        } else {
            "PM"
        };
        let hour12 = match hour % 12 {
            0 => 12,
            value => value,
        };
        format!("{hour12}:{minute:02} {suffix}")
    };
    localize_digits(&text, bn)
}

fn format_generated(options: &PdfOptions) -> String {
    let generated = options.generated();
    format!(
        "{}, {}",
        format_naive_date(generated.date_naive(), options),
        format_time(generated.hour(), generated.minute(), options)
    )
}

fn entry_time(created_at: &str, options: &PdfOptions) -> Option<String> {
    let parsed = DateTime::parse_from_rfc3339(created_at).ok()?;
    let local = parsed.with_timezone(&Local);
    Some(format_time(local.hour(), local.minute(), options))
}

struct Builder {
    pages: Vec<Vec<Op>>,
    y: f32,
    title: String,
    store_name: String,
    options: PdfOptions,
}

impl Builder {
    fn new(title: String, store_name: String, options: PdfOptions) -> Self {
        Self {
            pages: vec![Vec::new()],
            y: MARGIN,
            title,
            store_name,
            options,
        }
    }

    fn op(&mut self, op: Op) {
        if let Some(page) = self.pages.last_mut() {
            page.push(op);
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn text(
        &mut self,
        x: f32,
        y: f32,
        width: f32,
        size: f32,
        weight: Weight,
        color: (u8, u8, u8),
        align: Align,
        text: impl Into<String>,
    ) {
        self.op(Op::Text {
            x,
            y,
            width,
            size,
            weight,
            color,
            align,
            text: text.into(),
        });
    }

    fn line(&mut self, x1: f32, y1: f32, x2: f32, y2: f32, color: (u8, u8, u8), width: f32) {
        self.op(Op::Line {
            x1,
            y1,
            x2,
            y2,
            color,
            width,
        });
    }

    fn new_page(&mut self) {
        self.pages.push(Vec::new());
        self.y = MARGIN;
        let title = self.title.clone();
        let store = self.store_name.clone();
        self.text(
            MARGIN,
            self.y + 8.0,
            340.0,
            8.0,
            Weight::Semibold,
            MUTED,
            Align::Left,
            title,
        );
        self.text(
            PAGE_W - MARGIN - 180.0,
            self.y + 8.0,
            180.0,
            8.0,
            Weight::Regular,
            MUTED,
            Align::Right,
            store,
        );
        self.line(
            MARGIN,
            self.y + 13.0,
            PAGE_W - MARGIN,
            self.y + 13.0,
            LINE,
            0.6,
        );
        self.y += 19.0;
    }

    fn ensure(&mut self, height: f32) {
        if self.y + height > CONTENT_BOTTOM {
            self.new_page();
        }
    }

    fn header(&mut self, store: Option<&StoreProfile>, title: &str, meta: Vec<(String, String)>) {
        let store_name = store
            .map(|profile| profile.store_name.clone())
            .unwrap_or_else(|| "Bazar Ledger".to_string());
        self.op(Op::Logo {
            x: MARGIN,
            y: self.y,
            size: 27.0,
        });
        let text_x = MARGIN + 34.0;
        let mut cursor = self.y + 11.0;
        for line in wrap(&store_name, 255.0, Weight::Semibold, 13.0) {
            self.text(
                text_x,
                cursor,
                255.0,
                13.0,
                Weight::Semibold,
                INK,
                Align::Left,
                line,
            );
            cursor += 14.5;
        }
        if let Some(profile) = store {
            let mut details = Vec::new();
            if !profile.owner_name.trim().is_empty() {
                details.push(profile.owner_name.clone());
            }
            if let Some(phone) = &profile.phone {
                details.push(localize_digits(phone, self.options.bn()));
            }
            if let Some(address) = &profile.address {
                details.push(address.clone());
            }
            for line in wrap(&details.join("  |  "), 255.0, Weight::Regular, 8.0) {
                if line.is_empty() {
                    continue;
                }
                self.text(
                    text_x,
                    cursor,
                    255.0,
                    8.0,
                    Weight::Regular,
                    MUTED,
                    Align::Left,
                    line,
                );
                cursor += 10.0;
            }
        }
        let meta_x = PAGE_W - MARGIN - 205.0;
        self.text(
            meta_x,
            self.y + 11.0,
            205.0,
            13.0,
            Weight::Semibold,
            INK,
            Align::Right,
            title.to_string(),
        );
        let mut meta_y = self.y + 23.0;
        for (label, value) in meta {
            self.text(
                meta_x,
                meta_y,
                205.0,
                8.0,
                Weight::Regular,
                MUTED,
                Align::Right,
                format!("{label}: {value}"),
            );
            meta_y += 10.0;
        }
        self.y = cursor.max(meta_y).max(self.y + 29.0) + 3.0;
        self.line(MARGIN, self.y, PAGE_W - MARGIN, self.y, VIOLET, 1.0);
        self.y += 8.0;
    }

    fn summary_band(&mut self, metrics: Vec<(String, String)>) {
        let columns = 3usize;
        let rows = metrics.len().div_ceil(columns);
        let cell_w = CONTENT_W / columns as f32;
        let prepared: Vec<(Vec<String>, String, f32)> = metrics
            .iter()
            .map(|(label, value)| {
                let label_lines = wrap(label, cell_w - 12.0, Weight::Regular, 7.5);
                let mut value_size = 10.0;
                while value_size > 8.0
                    && text_width(value, Weight::Semibold, value_size) > cell_w - 12.0
                {
                    value_size -= 0.5;
                }
                (label_lines, value.clone(), value_size)
            })
            .collect();
        let row_heights: Vec<f32> = (0..rows)
            .map(|row| {
                let label_lines = prepared
                    .iter()
                    .skip(row * columns)
                    .take(columns)
                    .map(|item| item.0.len())
                    .max()
                    .unwrap_or(1);
                19.0 + label_lines as f32 * 8.5
            })
            .collect();
        let total_h: f32 = row_heights.iter().sum();
        self.ensure(total_h + 8.0);
        let top = self.y;
        self.line(MARGIN, top, PAGE_W - MARGIN, top, LINE, 0.7);
        let mut row_top = top;
        for (row, cell_h) in row_heights.iter().copied().enumerate() {
            if row > 0 {
                self.line(MARGIN, row_top, PAGE_W - MARGIN, row_top, LINE, 0.5);
            }
            for col in 0..columns {
                let Some((label_lines, value, value_size)) = prepared.get(row * columns + col)
                else {
                    continue;
                };
                let x = MARGIN + col as f32 * cell_w;
                if col > 0 {
                    self.line(x, row_top + 3.0, x, row_top + cell_h - 3.0, LINE, 0.5);
                }
                for (index, line) in label_lines.iter().enumerate() {
                    self.text(
                        x + 6.0,
                        row_top + 9.5 + index as f32 * 8.5,
                        cell_w - 12.0,
                        7.5,
                        Weight::Regular,
                        MUTED,
                        Align::Left,
                        line.clone(),
                    );
                }
                self.text(
                    x + 6.0,
                    row_top + cell_h - 5.0,
                    cell_w - 12.0,
                    *value_size,
                    Weight::Semibold,
                    INK,
                    Align::Left,
                    value.clone(),
                );
            }
            row_top += cell_h;
        }
        self.line(MARGIN, row_top, PAGE_W - MARGIN, row_top, LINE, 0.7);
        self.y = row_top + 7.0;
    }

    fn section_title(&mut self, title: &str) {
        self.ensure(38.0);
        self.text(
            MARGIN,
            self.y + 10.0,
            CONTENT_W,
            10.0,
            Weight::Semibold,
            INK,
            Align::Left,
            title.to_string(),
        );
        self.y += 14.0;
    }

    fn empty_state(&mut self, message: &str) {
        let lines = wrap(message, CONTENT_W - 8.0, Weight::Regular, 8.5);
        let height = 7.0 + lines.len() as f32 * 10.5;
        self.ensure(height + 6.0);
        self.line(MARGIN, self.y, PAGE_W - MARGIN, self.y, LINE, 0.6);
        for (index, line) in lines.iter().enumerate() {
            self.text(
                MARGIN + 4.0,
                self.y + 12.0 + index as f32 * 10.5,
                CONTENT_W - 8.0,
                8.5,
                Weight::Regular,
                MUTED,
                Align::Left,
                line.clone(),
            );
        }
        self.y += height;
        self.line(MARGIN, self.y, PAGE_W - MARGIN, self.y, LINE, 0.6);
        self.y += 8.0;
    }

    fn table(&mut self, columns: &[Column], rows: Vec<Vec<Cell>>) {
        let header_h = 16.0;
        self.draw_table_header(columns, header_h);
        for row in rows.iter() {
            let mut prepared: Vec<Vec<String>> = row
                .iter()
                .zip(columns.iter())
                .map(|(cell, column)| wrap(&cell.text, column.width - 8.0, cell.weight, 8.5))
                .collect();
            loop {
                let line_count = prepared.iter().map(Vec::len).max().unwrap_or(1);
                let available_lines =
                    (((CONTENT_BOTTOM - self.y - 3.8) / 10.2).floor() as usize).max(1);
                let draw_lines = line_count.min(available_lines);
                let row_h = draw_lines as f32 * 10.2 + 3.8;
                if self.y + row_h > CONTENT_BOTTOM {
                    self.new_page();
                    self.draw_table_header(columns, header_h);
                    continue;
                }
                let top = self.y;
                let mut x = MARGIN;
                for ((cell, column), lines) in row.iter().zip(columns.iter()).zip(prepared.iter()) {
                    for (line_index, line) in lines.iter().take(draw_lines).enumerate() {
                        self.text(
                            x + 4.0,
                            top + 10.6 + line_index as f32 * 10.2,
                            column.width - 8.0,
                            8.5,
                            cell.weight,
                            cell.color,
                            column.align,
                            line.clone(),
                        );
                    }
                    x += column.width;
                }
                self.line(
                    MARGIN,
                    top + row_h,
                    PAGE_W - MARGIN,
                    top + row_h,
                    LINE,
                    0.45,
                );
                self.y = top + row_h;
                if draw_lines >= line_count {
                    break;
                }
                for lines in &mut prepared {
                    let rest = lines.split_off(draw_lines.min(lines.len()));
                    *lines = if rest.is_empty() {
                        vec![String::new()]
                    } else {
                        rest
                    };
                }
                self.new_page();
                self.draw_table_header(columns, header_h);
            }
        }
        self.y += 8.0;
    }

    fn draw_table_header(&mut self, columns: &[Column], height: f32) {
        self.ensure(height + 16.0);
        let top = self.y;
        self.line(MARGIN, top, PAGE_W - MARGIN, top, INK, 0.8);
        let mut x = MARGIN;
        for column in columns {
            self.text(
                x + 4.0,
                top + 11.5,
                column.width - 8.0,
                8.0,
                Weight::Semibold,
                INK,
                column.align,
                column.title.clone(),
            );
            x += column.width;
        }
        self.line(
            MARGIN,
            top + height,
            PAGE_W - MARGIN,
            top + height,
            INK,
            0.6,
        );
        self.y = top + height;
    }

    fn totals_block(&mut self, title: &str, rows: Vec<(String, String, bool)>) {
        // Compact closing block aligned under the Amount/Balance
        // columns (audit 2026-12-28): label and value sit close
        // together instead of scattered across the full page width.
        let block_w = 262.0;
        let box_x = PAGE_W - MARGIN - block_w;
        let label_w = 150.0;
        let value_w = block_w - label_w - 8.0;
        let prepared: Vec<(Vec<String>, String, bool)> = rows
            .into_iter()
            .map(|(label, value, strong)| {
                (
                    wrap(
                        &label,
                        label_w,
                        if strong {
                            Weight::Semibold
                        } else {
                            Weight::Regular
                        },
                        8.5,
                    ),
                    value,
                    strong,
                )
            })
            .collect();
        let rows_h: f32 = prepared
            .iter()
            .map(|(lines, _, _)| (lines.len() as f32 * 10.2 + 3.3).max(13.5))
            .sum();
        self.ensure(15.0 + rows_h + 6.0);
        self.text(
            box_x,
            self.y + 10.0,
            block_w,
            10.0,
            Weight::Semibold,
            INK,
            Align::Left,
            title.to_string(),
        );
        self.y += 14.0;
        let mut y = self.y;
        self.line(box_x, y, PAGE_W - MARGIN, y, LINE, 0.6);
        for (label_lines, value, strong) in prepared.iter() {
            let row_h = (label_lines.len() as f32 * 10.2 + 3.3).max(13.5);
            if *strong {
                self.line(box_x, y + 1.5, PAGE_W - MARGIN, y + 1.5, INK, 0.7);
                self.line(box_x, y + 3.5, PAGE_W - MARGIN, y + 3.5, INK, 0.7);
            }
            let weight = if *strong {
                Weight::Semibold
            } else {
                Weight::Regular
            };
            for (index, line) in label_lines.iter().enumerate() {
                self.text(
                    box_x + 4.0,
                    y + 10.0 + index as f32 * 10.2,
                    label_w,
                    8.5,
                    weight,
                    if *strong { INK } else { MUTED },
                    Align::Left,
                    line.clone(),
                );
            }
            let mut value_size = 9.0;
            while value_size > 7.5 && text_width(value, weight, value_size) > value_w {
                value_size -= 0.5;
            }
            self.text(
                box_x + label_w + 4.0,
                y + 10.0,
                value_w,
                value_size,
                weight,
                INK,
                Align::Right,
                value.clone(),
            );
            y += row_h;
            if *strong {
                self.line(box_x, y - 1.5, PAGE_W - MARGIN, y - 1.5, INK, 0.7);
                self.line(box_x, y + 0.5, PAGE_W - MARGIN, y + 0.5, INK, 0.7);
            } else {
                self.line(box_x, y, PAGE_W - MARGIN, y, LINE, 0.45);
            }
        }
        self.y = y + 6.0;
    }

    fn finish(mut self) -> Vec<u8> {
        let total = self.pages.len();
        let labels = labels(self.options.bn());
        for (index, page) in self.pages.iter_mut().enumerate() {
            page.push(Op::Line {
                x1: MARGIN,
                y1: 810.0,
                x2: PAGE_W - MARGIN,
                y2: 810.0,
                color: LINE,
                width: 0.7,
            });
            page.push(Op::Text {
                x: MARGIN,
                y: 822.0,
                width: 360.0,
                size: 7.5,
                weight: Weight::Regular,
                color: MUTED,
                align: Align::Left,
                text: format!(
                    "{}  |  Bazar Ledger {}",
                    self.store_name,
                    localize_digits(&self.options.app_version, self.options.bn())
                ),
            });
            page.push(Op::Text {
                x: PAGE_W - MARGIN - 150.0,
                y: 822.0,
                width: 150.0,
                size: 7.5,
                weight: Weight::Regular,
                color: MUTED,
                align: Align::Right,
                text: localize_digits(
                    &format!("{} {} {} {}", labels.page, index + 1, labels.of, total),
                    self.options.bn(),
                ),
            });
        }
        render(self.pages, &self.title, &self.options)
    }
}

struct Column {
    title: String,
    width: f32,
    align: Align,
}

impl Column {
    fn left(title: &str, width: f32) -> Self {
        Self {
            title: title.to_string(),
            width,
            align: Align::Left,
        }
    }
    fn right(title: &str, width: f32) -> Self {
        Self {
            title: title.to_string(),
            width,
            align: Align::Right,
        }
    }
}

struct Cell {
    text: String,
    weight: Weight,
    color: (u8, u8, u8),
}

impl Cell {
    fn new(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            weight: Weight::Regular,
            color: INK,
        }
    }
    fn strong(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            weight: Weight::Semibold,
            color: INK,
        }
    }
    fn muted(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            weight: Weight::Regular,
            color: MUTED,
        }
    }
    fn red(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            weight: Weight::Semibold,
            color: RED,
        }
    }
}

#[allow(clippy::expect_used)]
fn krilla_font(weight: Weight, bengali: bool) -> Font {
    Font::new(Arc::new(font_bytes(weight, bengali).to_vec()).into(), 0)
        .expect("bundled PDF font must parse")
}

fn fill(color: (u8, u8, u8)) -> Fill {
    Fill {
        paint: rgb::Color::new(color.0, color.1, color.2).into(),
        opacity: NormalizedF32::ONE,
        rule: Default::default(),
    }
}

#[allow(clippy::expect_used)]
fn render(pages: Vec<Vec<Op>>, title: &str, options: &PdfOptions) -> Vec<u8> {
    let mut document = Document::new();
    document.set_metadata(
        Metadata::new()
            .title(title.to_string())
            .creator("Bazar Ledger".to_string())
            .producer(format!("Bazar Ledger {}", options.app_version))
            .language(if options.bn() { "bn" } else { "en" }.to_string()),
    );
    let fonts: HashMap<(bool, bool), Font> = [
        ((false, false), krilla_font(Weight::Regular, false)),
        ((true, false), krilla_font(Weight::Semibold, false)),
        ((false, true), krilla_font(Weight::Regular, true)),
        ((true, true), krilla_font(Weight::Semibold, true)),
    ]
    .into_iter()
    .collect();
    for ops in pages {
        let mut page =
            document.start_page_with(PageSettings::from_wh(PAGE_W, PAGE_H).expect("A4 page"));
        let mut surface = page.surface();
        for op in ops {
            match op {
                Op::Text {
                    x,
                    y,
                    width,
                    size,
                    weight,
                    color,
                    align,
                    text,
                } => {
                    surface.set_stroke(None);
                    surface.set_fill(Some(fill(color)));
                    let total_width = text_width(&text, weight, size);
                    let mut cursor = match align {
                        Align::Left => x,
                        Align::Right => x + width - total_width,
                    };
                    for (bengali, run) in segments(&text) {
                        let font = fonts
                            .get(&(weight == Weight::Semibold, bengali))
                            .expect("font")
                            .clone();
                        surface.draw_text(
                            Point::from_xy(cursor, y),
                            font,
                            size,
                            &run,
                            false,
                            TextDirection::Auto,
                        );
                        cursor += shaped_width(&run, weight, bengali, size);
                    }
                }
                Op::Line {
                    x1,
                    y1,
                    x2,
                    y2,
                    color,
                    width,
                } => {
                    surface.set_fill(None);
                    surface.set_stroke(Some(Stroke {
                        paint: rgb::Color::new(color.0, color.1, color.2).into(),
                        width,
                        ..Default::default()
                    }));
                    let mut builder = PathBuilder::new();
                    builder.move_to(x1, y1);
                    builder.line_to(x2, y2);
                    if let Some(path) = builder.finish() {
                        surface.draw_path(&path);
                    }
                }
                Op::Logo { x, y, size } => {
                    draw_logo(&mut surface, x, y, size);
                }
            }
        }
        surface.finish();
        page.finish();
    }
    document.finish().expect("PDF document must serialize")
}

/// The abstract ব mark: matra bar, stem, and bowl ring, one stroke.
fn draw_logo(surface: &mut krilla::surface::Surface<'_>, x: f32, y: f32, size: f32) {
    let s = size / 96.0;
    let px = |value: f32| x + value * s;
    let py = |value: f32| y + value * s;
    surface.set_stroke(None);
    surface.set_fill(Some(fill(VIOLET)));
    for (rx, ry, rw, rh) in [(18.0, 20.0, 60.0, 10.0), (66.0, 20.0, 10.0, 60.0)] {
        let mut rect = PathBuilder::new();
        rect.move_to(px(rx), py(ry));
        rect.line_to(px(rx + rw), py(ry));
        rect.line_to(px(rx + rw), py(ry + rh));
        rect.line_to(px(rx), py(ry + rh));
        rect.close();
        if let Some(path) = rect.finish() {
            surface.draw_path(&path);
        }
    }
    surface.set_fill(None);
    surface.set_stroke(Some(Stroke {
        paint: rgb::Color::new(VIOLET.0, VIOLET.1, VIOLET.2).into(),
        width: 10.0 * s,
        ..Default::default()
    }));
    let mut circle = PathBuilder::new();
    let (cx, cy, radius) = (px(42.0), py(56.0), 19.0 * s);
    let k = 0.5523 * radius;
    circle.move_to(cx + radius, cy);
    circle.cubic_to(cx + radius, cy + k, cx + k, cy + radius, cx, cy + radius);
    circle.cubic_to(cx - k, cy + radius, cx - radius, cy + k, cx - radius, cy);
    circle.cubic_to(cx - radius, cy - k, cx - k, cy - radius, cx, cy - radius);
    circle.cubic_to(cx + k, cy - radius, cx + radius, cy - k, cx + radius, cy);
    circle.close();
    if let Some(path) = circle.finish() {
        surface.draw_path(&path);
    }
}

fn store_name(store: Option<&StoreProfile>) -> String {
    store
        .map(|profile| profile.store_name.clone())
        .unwrap_or_else(|| "Bazar Ledger".to_string())
}

fn party_label(name: &str, code: &Option<String>) -> String {
    match code {
        Some(code) if !code.is_empty() => format!("{name} ({code})"),
        _ => name.to_string(),
    }
}

fn method_label(method: &str, labels: &Labels) -> String {
    match method {
        "cash" => labels.cash.to_string(),
        "bank" => labels.bank.to_string(),
        "mobile_banking" | "mobile" => labels.mobile.to_string(),
        "cheque" | "check" => labels.cheque.to_string(),
        other => other.replace('_', " "),
    }
}

pub fn daily_summary_pdf(
    store: Option<&StoreProfile>,
    dashboard: &Dashboard,
    sales: &[SaleView],
    payments: &[PaymentView],
    activity: &[ItemActivity],
    options: &PdfOptions,
) -> Vec<u8> {
    let bn = options.bn();
    let labels = labels(bn);
    let mut sales = sales.iter().collect::<Vec<_>>();
    sales.sort_by(|a, b| {
        a.business_date
            .cmp(&b.business_date)
            .then_with(|| a.created_at.cmp(&b.created_at))
            .then_with(|| a.id.cmp(&b.id))
    });
    let mut payments = payments.iter().collect::<Vec<_>>();
    payments.sort_by(|a, b| {
        a.business_date
            .cmp(&b.business_date)
            .then_with(|| a.created_at.cmp(&b.created_at))
            .then_with(|| a.id.cmp(&b.id))
    });
    let title = format!(
        "{} {}",
        labels.daily_title,
        format_date(&dashboard.business_date, options)
    );
    let mut doc = Builder::new(title, store_name(store), options.clone());
    doc.header(
        store,
        labels.daily_title,
        vec![
            (
                labels.sale_date.to_string(),
                format_date(&dashboard.business_date, options),
            ),
            (labels.generated.to_string(), format_generated(options)),
        ],
    );
    doc.summary_band(vec![
        (
            labels.total_sales.to_string(),
            money(dashboard.turnover, bn),
        ),
        (labels.received.to_string(), money(dashboard.received, bn)),
        (labels.paid.to_string(), money(dashboard.paid, bn)),
        (
            labels.due_farmers.to_string(),
            money(dashboard.farmer_payable, bn),
        ),
        (
            labels.due_wholesalers.to_string(),
            money(dashboard.wholesaler_outstanding, bn),
        ),
        (
            labels.saved_sales.to_string(),
            plain_number(&dashboard.sale_count.to_string(), bn),
        ),
    ]);

    doc.section_title(labels.sales);
    if sales.is_empty() {
        doc.empty_state(labels.no_sales);
    } else {
        let rows = sales
            .iter()
            .copied()
            .map(|sale| {
                let mut item_lines = sale
                    .lines
                    .iter()
                    .map(|line| {
                        let kg =
                            if line.total_kg.is_positive() && unit_label(&line.unit_name) != "kg" {
                                format!(" ({} kg)", plain_number(&line.total_kg.to_string(), bn))
                            } else {
                                String::new()
                            };
                        let commission = if sale.commission_mode == CommissionMode::PerProduct
                            && line.commission_amount.is_positive()
                        {
                            format!(
                                " - {} {}{}",
                                labels.commission,
                                money(line.commission_amount, bn),
                                commission_rate_label(
                                    line.commission_basis,
                                    line.commission_rate.as_deref(),
                                    bn,
                                )
                            )
                        } else {
                            String::new()
                        };
                        format!(
                            "{} {} {} × {} = {}{}{}",
                            line.item_name,
                            plain_number(&line.quantity.to_string(), bn),
                            unit_label(&line.unit_name),
                            money(line.unit_price, bn),
                            money(line.line_total, bn),
                            kg,
                            commission
                        )
                    })
                    .collect::<Vec<_>>();
                if sale.commission_total.is_positive() {
                    item_lines.push(format!(
                        "{} ({}){} {} - {} {}",
                        labels.commission,
                        commission_mode_label(sale.commission_mode, &labels),
                        if sale.commission_mode == CommissionMode::FullSale {
                            commission_rate_label(
                                sale.commission_basis,
                                sale.commission_rate.as_deref(),
                                bn,
                            )
                        } else {
                            String::new()
                        },
                        money(sale.commission_total, bn),
                        labels.farmer_net,
                        money(sale.farmer_net_total, bn)
                    ));
                }
                if sale.khajna_total.is_positive() {
                    item_lines.push(format!(
                        "{} {} - {} {}",
                        labels.khajna,
                        money(sale.khajna_total, bn),
                        labels.wholesaler_total,
                        money(sale.wholesaler_total, bn)
                    ));
                }
                let items = item_lines.join("\n");
                let status = match sale.status {
                    RecordStatus::Posted => Cell::muted(labels.saved),
                    RecordStatus::Voided => Cell::red(labels.cancelled),
                };
                vec![
                    Cell::new(party_label(&sale.farmer_name, &sale.farmer_code)),
                    Cell::new(party_label(&sale.wholesaler_name, &sale.wholesaler_code)),
                    Cell::new(items),
                    Cell::strong(money(sale.total, bn)),
                    status,
                ]
            })
            .collect();
        doc.table(
            &[
                Column::left(labels.farmer, 96.0),
                Column::left(labels.wholesaler, 96.0),
                Column::left(labels.items, 201.28),
                Column::right(labels.total, 80.0),
                Column::left(labels.status, 58.0),
            ],
            rows,
        );
    }

    doc.section_title(labels.payments);
    if payments.is_empty() {
        doc.empty_state(labels.no_payments);
    } else {
        let rows = payments
            .iter()
            .copied()
            .map(|payment| {
                let direction = match payment.direction {
                    PaymentDirection::PaidToFarmer => labels.paid_to_farmer,
                    PaymentDirection::ReceivedFromWholesaler => labels.received_from_wholesaler,
                };
                vec![
                    Cell::new(party_label(&payment.party_name, &payment.party_code)),
                    Cell::new(format!(
                        "{}, {}",
                        direction,
                        method_label(&payment.method, &labels)
                    )),
                    Cell::muted(payment.reference.clone().unwrap_or_else(|| "-".to_string())),
                    Cell::strong(money(payment.amount, bn)),
                    match payment.status {
                        RecordStatus::Posted => Cell::muted(labels.saved),
                        RecordStatus::Voided => Cell::red(labels.cancelled),
                    },
                ]
            })
            .collect();
        doc.table(
            &[
                Column::left(labels.party, 150.0),
                Column::left(labels.detail, 170.0),
                Column::left(labels.reference, 73.28),
                Column::right(labels.amount, 80.0),
                Column::left(labels.status, 57.28),
            ],
            rows,
        );
    }

    doc.section_title(labels.item_activity);
    if activity.is_empty() {
        doc.empty_state(labels.no_items);
    } else {
        let rows = activity
            .iter()
            .map(|row| {
                vec![
                    Cell::new(row.item_name.clone()),
                    Cell::new(format!(
                        "{} {}",
                        plain_number(&row.quantity, bn),
                        unit_label(&row.unit_name)
                    )),
                    Cell::new(plain_number(&row.sale_count.to_string(), bn)),
                    Cell::strong(money(row.total, bn)),
                ]
            })
            .collect();
        doc.table(
            &[
                Column::left(labels.item, 250.28),
                Column::right(labels.quantity, 100.0),
                Column::right(labels.sales, 60.0),
                Column::right(labels.total, 121.0),
            ],
            rows,
        );
    }

    let saved_sales_total: Decimal = sales
        .iter()
        .filter(|sale| sale.status == RecordStatus::Posted)
        .map(|sale| sale.total.decimal())
        .sum();
    let cancelled_total: Decimal = sales
        .iter()
        .filter(|sale| sale.status == RecordStatus::Voided)
        .map(|sale| sale.total.decimal())
        .sum();
    let received_total: Decimal = payments
        .iter()
        .filter(|payment| {
            payment.status == RecordStatus::Posted
                && payment.direction == PaymentDirection::ReceivedFromWholesaler
        })
        .map(|payment| payment.amount.decimal())
        .sum();
    let paid_total: Decimal = payments
        .iter()
        .filter(|payment| {
            payment.status == RecordStatus::Posted
                && payment.direction == PaymentDirection::PaidToFarmer
        })
        .map(|payment| payment.amount.decimal())
        .sum();
    // Arot rows print only when money moved: a column of ৳0.00
    // lines is wasted page space on a compact ledger document.
    let mut check_rows: Vec<(String, String, bool)> = vec![
        (
            labels.saved_sales_total.to_string(),
            money_decimal(saved_sales_total, bn),
            false,
        ),
        (
            labels.cancelled_sales.to_string(),
            money_decimal(cancelled_total, bn),
            false,
        ),
        (
            labels.received_total.to_string(),
            money_decimal(received_total, bn),
            false,
        ),
        (
            labels.paid_total.to_string(),
            money_decimal(paid_total, bn),
            false,
        ),
        (
            labels.total_kg.to_string(),
            plain_number(&dashboard.total_kg.to_string(), bn),
            false,
        ),
    ];
    for (label, value) in [
        (labels.commission, dashboard.commission_total),
        (labels.khajna, dashboard.khajna_total),
        (labels.expenses, dashboard.expenses_total),
        (labels.other_income, dashboard.other_income_total),
        (labels.net_profit, dashboard.net_profit),
    ] {
        if !value.decimal().is_zero() {
            check_rows.push((label.to_string(), money(value, bn), false));
        }
    }
    check_rows.push((
        labels.total_sales.to_string(),
        money(dashboard.turnover, bn),
        true,
    ));
    doc.totals_block(labels.check, check_rows);
    doc.finish()
}

fn commission_mode_label(mode: CommissionMode, labels: &Labels) -> &'static str {
    match mode {
        CommissionMode::PerProduct => labels.commission_per_product,
        CommissionMode::FullSale => labels.commission_full_sale,
    }
}

fn commission_rate_label(basis: Option<ChargeBasis>, rate: Option<&str>, bn: bool) -> String {
    match (basis, rate) {
        (Some(ChargeBasis::Percent), Some(rate)) => {
            format!(" ({}%)", plain_number(rate, bn))
        }
        (Some(ChargeBasis::PerKg), Some(rate)) => {
            format!(
                " ({}/{})",
                plain_number(rate, bn),
                if bn { "কেজি" } else { "kg" }
            )
        }
        _ => String::new(),
    }
}

fn movement_label(movement: &str, bn: bool) -> String {
    if let Some(base) = movement.strip_suffix("_reversal") {
        return format!(
            "{} ({})",
            movement_label(base, bn),
            if bn { "বাতিল" } else { "cancelled" }
        );
    }
    let text = match (movement, bn) {
        ("farmer_payable_increase", true) | ("wholesaler_receivable_increase", true) => "বিক্রয়",
        ("farmer_payable_increase", false) | ("wholesaler_receivable_increase", false) => "Sale",
        ("farmer_payment", true) => "কৃষককে দেওয়া",
        ("farmer_payment", false) => "Paid to farmer",
        ("wholesaler_receipt", true) => "পাইকারের কাছ থেকে পাওয়া",
        ("wholesaler_receipt", false) => "Received from wholesaler",
        ("farmer_commission", true) => "কমিশন",
        ("farmer_commission", false) => "Commission",
        ("wholesaler_khajna", true) => "খাজনা",
        ("wholesaler_khajna", false) => "Khajna",
        ("opening_balance", true) => "পুরনো বাকি",
        ("opening_balance", false) => "Old due (before app)",
        ("opening_balance_void", true) => "পুরনো বাকি বাতিল",
        ("opening_balance_void", false) => "Old due cancelled",
        (other, _) => return other.replace('_', " "),
    };
    text.to_string()
}

fn balance_label(party: &PartyView, labels: &Labels) -> &'static str {
    let value = party.balance.decimal();
    if value.is_zero() {
        labels.settled_balance
    } else {
        match (party.kind, value.is_sign_positive()) {
            (PartyKind::Farmer, true) => labels.payable_due,
            (PartyKind::Farmer, false) => labels.advance_paid,
            (PartyKind::Wholesaler, true) => labels.outstanding_due,
            (PartyKind::Wholesaler, false) => labels.advance_received,
        }
    }
}

/// Movement cell with the real detail: counterparty and item lines for
/// a sale, method and receipt number for money, reference for old due.
/// Cancelled and edited are named plainly (audit 2026-12-28).
fn movement_detail(entry: &LedgerEntryView, labels: &Labels, bn: bool) -> String {
    let base = movement_label(&entry.movement_type, bn);
    let Some(detail) = &entry.detail else {
        return base;
    };
    // Compact ruled statement (owner, 2026-12-30): the sale row shows
    // the items once; the commission and khajna rows that follow it
    // show one equation line each instead of repeating every item,
    // total, and the other party's charge. Farmer rows never carry
    // khajna detail and wholesaler rows never carry commission.
    let kind = entry
        .movement_type
        .strip_suffix("_reversal")
        .unwrap_or(&entry.movement_type);
    let mut parts = vec![base];
    match kind {
        "farmer_commission" => {
            if let Some(mode) = detail.commission_mode {
                parts[0] = format!("{} ({})", parts[0], commission_mode_label(mode, labels));
            }
            if let (Some(gross), Some(commission), Some(net)) = (
                detail.gross_total,
                detail.commission_total,
                detail.farmer_net_total,
            ) {
                if commission.is_positive() {
                    let rate = if detail.commission_mode == Some(CommissionMode::FullSale) {
                        commission_rate_label(
                            detail.commission_basis,
                            detail.commission_rate.as_deref(),
                            bn,
                        )
                    } else {
                        String::new()
                    };
                    parts.push(format!(
                        "{} {} - {}{} {} = {} {}",
                        labels.total,
                        money(gross, bn),
                        labels.commission,
                        rate,
                        money(commission, bn),
                        if bn {
                            "নিট পাওনা"
                        } else {
                            "Net"
                        },
                        money(net, bn)
                    ));
                }
            }
        }
        "wholesaler_khajna" => {
            if let Some(recipient) = &detail.khajna_recipient_name {
                if !recipient.trim().is_empty() {
                    parts[0] = format!("{} ({})", parts[0], recipient);
                }
            }
            if let (Some(gross), Some(khajna), Some(total)) = (
                detail.gross_total,
                detail.khajna_total,
                detail.wholesaler_total,
            ) {
                if khajna.is_positive() {
                    parts.push(format!(
                        "{} {} + {} {} = {} {}",
                        labels.total,
                        money(gross, bn),
                        labels.khajna,
                        money(khajna, bn),
                        labels.total,
                        money(total, bn)
                    ));
                }
            }
        }
        _ => {
            if let Some(counterparty) = &detail.counterparty {
                parts[0] = format!("{} - {}", parts[0], counterparty);
            }
            if let Some(method) = &detail.method {
                parts[0] = format!("{} - {}", parts[0], method_label(method, labels));
            }
            if let Some(reference) = &detail.reference {
                if !reference.trim().is_empty() {
                    parts[0] = format!("{} - {} {}", parts[0], labels.reference, reference);
                }
            }
            for line in &detail.lines {
                let kg = if line.total_kg.is_positive() && unit_label(&line.unit_name) != "kg" {
                    format!(" ({} kg)", plain_number(&line.total_kg.to_string(), bn))
                } else {
                    String::new()
                };
                let commission = if kind == "farmer_payable_increase"
                    && detail.commission_mode == Some(CommissionMode::PerProduct)
                    && line.commission_amount.is_positive()
                {
                    format!(
                        " - {} {}{}",
                        labels.commission,
                        money(line.commission_amount, bn),
                        commission_rate_label(
                            line.commission_basis,
                            line.commission_rate.as_deref(),
                            bn,
                        )
                    )
                } else {
                    String::new()
                };
                parts.push(format!(
                    "{} {} {} × {}{}{}",
                    line.item_name,
                    plain_number(&line.quantity, bn),
                    unit_label(&line.unit_name),
                    money(line.unit_price, bn),
                    kg,
                    commission
                ));
            }
        }
    }
    if let Some(note) = &detail.note {
        if !note.trim().is_empty() {
            parts.push(note.clone());
        }
    }
    let mut marks = Vec::new();
    if detail.edited {
        marks.push(if bn {
            "সম্পাদিত"
        } else {
            "Edited"
        });
    }
    if detail.cancelled && !entry.movement_type.ends_with("_reversal") {
        marks.push(labels.cancelled);
    }
    if !marks.is_empty() {
        parts.push(marks.join(" - "));
    }
    parts.join("\n")
}

/// Short unit label for dense PDF lines: the stored snapshot name
/// "Kilogram" eats a third of the movement column on every row.
fn unit_label(name: &str) -> &str {
    match name {
        "Kilogram" => "kg",
        other => other,
    }
}

pub fn party_ledger_pdf(
    store: Option<&StoreProfile>,
    party: &PartyView,
    entries: &[LedgerEntryView],
    options: &PdfOptions,
) -> Vec<u8> {
    let bn = options.bn();
    let labels = labels(bn);
    let title = format!("{} {} {}", labels.party_title, party.code, party.name);
    let mut doc = Builder::new(title, store_name(store), options.clone());
    // A statement reads in business-date order. Edits and cancellations
    // are recorded later, so created order alone would distort both the
    // period and the running balance.
    let mut ordered: Vec<LedgerEntryView> = entries.to_vec();
    ordered.sort_by(|a, b| {
        a.business_date
            .cmp(&b.business_date)
            .then_with(|| a.created_at.cmp(&b.created_at))
            .then_with(|| a.id.cmp(&b.id))
    });
    let mut running = Decimal::ZERO;
    for entry in &mut ordered {
        running += entry.amount.decimal();
        entry.running_balance = Money::new(running);
    }
    let period = match (ordered.first(), ordered.last()) {
        (Some(first), Some(last)) if first.business_date != last.business_date => format!(
            "{} - {}",
            format_date(&first.business_date, options),
            format_date(&last.business_date, options)
        ),
        (Some(first), _) => format_date(&first.business_date, options),
        _ => labels.all_entries.to_string(),
    };
    doc.header(
        store,
        labels.party_title,
        vec![
            (labels.period.to_string(), period.clone()),
            (labels.generated.to_string(), format_generated(options)),
        ],
    );

    let kind = match party.kind {
        PartyKind::Farmer => labels.kind_farmer,
        PartyKind::Wholesaler => labels.kind_wholesaler,
    };
    let name_lines = wrap(&party.name, 340.0, Weight::Semibold, 12.5);
    let mut details = vec![format!("{}  |  {}", party.code, kind)];
    if let Some(phone) = &party.phone {
        details.push(format!("{}: {}", labels.phone, localize_digits(phone, bn)));
    }
    if let Some(address) = &party.address {
        details.push(format!("{}: {}", labels.address, address));
    }
    let detail_lines = wrap(&details.join("  |  "), 340.0, Weight::Regular, 8.0);
    let party_h =
        (name_lines.len() as f32 * 14.0 + detail_lines.len() as f32 * 10.0 + 8.0).max(38.0);
    doc.ensure(party_h + 6.0);
    let party_top = doc.y;
    let mut name_y = party_top + 12.0;
    for line in &name_lines {
        doc.text(
            MARGIN,
            name_y,
            340.0,
            12.5,
            Weight::Semibold,
            INK,
            Align::Left,
            line.clone(),
        );
        name_y += 14.0;
    }
    let mut detail_y = name_y + 1.0;
    for line in &detail_lines {
        if line.is_empty() {
            continue;
        }
        doc.text(
            MARGIN,
            detail_y,
            340.0,
            8.0,
            Weight::Regular,
            MUTED,
            Align::Left,
            line.clone(),
        );
        detail_y += 10.0;
    }
    doc.text(
        PAGE_W - MARGIN - 170.0,
        party_top + 10.0,
        170.0,
        7.5,
        Weight::Regular,
        MUTED,
        Align::Right,
        balance_label(party, &labels).to_string(),
    );
    let balance_text = money_decimal(party.balance.decimal().abs(), bn);
    let mut balance_size = 13.0;
    while balance_size > 9.0 && text_width(&balance_text, Weight::Semibold, balance_size) > 170.0 {
        balance_size -= 0.5;
    }
    doc.text(
        PAGE_W - MARGIN - 170.0,
        party_top + 27.0,
        170.0,
        balance_size,
        Weight::Semibold,
        INK,
        Align::Right,
        balance_text,
    );
    doc.y = party_top + party_h;
    doc.line(MARGIN, doc.y, PAGE_W - MARGIN, doc.y, LINE, 0.6);
    doc.y += 7.0;

    let opening = ordered
        .first()
        .map(|entry| entry.running_balance.decimal() - entry.amount.decimal())
        .unwrap_or(Decimal::ZERO);
    let added: Decimal = entries
        .iter()
        .map(|entry| entry.amount.decimal())
        .filter(|amount| amount.is_sign_positive())
        .sum();
    let settled: Decimal = entries
        .iter()
        .map(|entry| entry.amount.decimal())
        .filter(|amount| amount.is_sign_negative())
        .sum::<Decimal>()
        .abs();
    // No summary band here: opening/added/settled/closing live once,
    // in the compact closing block under the table (audit 2026-12-28).
    if ordered.is_empty() {
        doc.empty_state(labels.no_entries);
    } else {
        let rows = ordered
            .iter()
            .map(|entry| {
                let date = match entry_time(&entry.created_at, options) {
                    Some(time) => {
                        format!("{} {}", format_date(&entry.business_date, options), time)
                    }
                    None => format_date(&entry.business_date, options),
                };
                vec![
                    Cell::muted(date),
                    Cell::new(movement_detail(entry, &labels, bn)),
                    Cell::strong(signed_money(entry.amount, bn)),
                    Cell::strong(money(entry.running_balance, bn)),
                ]
            })
            .collect();
        doc.table(
            &[
                Column::left(labels.date, PARTY_DATE_COL_W),
                Column::left(labels.movement, 263.28),
                Column::right(labels.amount, 74.0),
                Column::right(labels.balance, 76.0),
            ],
            rows,
        );
    }

    doc.totals_block(
        labels.check,
        vec![
            (
                labels.opening.to_string(),
                money_decimal(opening, bn),
                false,
            ),
            (labels.added.to_string(), money_decimal(added, bn), false),
            (
                labels.settled.to_string(),
                money_decimal(-settled, bn),
                false,
            ),
            (labels.closing.to_string(), money(party.balance, bn), true),
        ],
    );

    doc.ensure(26.0);
    let signature_y = doc.y + 14.0;
    for (x, label) in [
        (MARGIN, labels.prepared_by),
        (PAGE_W - MARGIN - 160.0, labels.received_by),
    ] {
        doc.line(x, signature_y, x + 160.0, signature_y, MUTED, 0.7);
        doc.text(
            x,
            signature_y + 10.0,
            160.0,
            8.0,
            Weight::Regular,
            MUTED,
            Align::Left,
            label.to_string(),
        );
    }
    doc.y = signature_y + 14.0;
    doc.finish()
}

/// Professional save-dialog filename: store, document, party or date.
pub fn daily_pdf_filename(store: Option<&StoreProfile>, date: &str) -> String {
    format!(
        "{}-daily-summary-{date}.pdf",
        filename_part(&store_name(store))
    )
}

pub fn party_pdf_filename(store: Option<&StoreProfile>, party: &PartyView) -> String {
    format!(
        "{}-party-ledger-{}-{}.pdf",
        filename_part(&store_name(store)),
        party.code,
        filename_part(&party.name)
    )
}

fn filename_part(value: &str) -> String {
    let mut out = String::new();
    let mut last_dash = false;
    for ch in value.trim().chars() {
        if ch.is_alphanumeric() || is_bengali(ch) || ch == '\u{200c}' || ch == '\u{200d}' {
            out.push(ch);
            last_dash = false;
        } else if !last_dash && !out.is_empty() {
            out.push('-');
            last_dash = true;
        }
    }
    let trimmed = out.trim_matches('-');
    if trimmed.is_empty() {
        "bazar-ledger".to_string()
    } else {
        trimmed
            .chars()
            .take(60)
            .collect::<String>()
            .trim_matches('-')
            .to_string()
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn money_uses_lakh_grouping_and_bangla_digits() {
        let value = Money::parse("12345678.5").expect("money");
        assert_eq!(money(value, false), "৳1,23,45,678.50");
        assert_eq!(money(value, true), "৳১,২৩,৪৫,৬৭৮.৫০");
    }

    #[test]
    fn quantity_and_counts_use_lakh_grouping_and_bangla_digits() {
        assert_eq!(plain_number("38344", true), "৩৮,৩৪৪");
        assert_eq!(plain_number("1234567.5", false), "12,34,567.5");
        assert_eq!(plain_number("8", true), "৮");
        assert_eq!(localize_digits("01700000101", true), "০১৭০০০০০১০১");
    }

    #[test]
    fn segments_keep_bengali_runs_together() {
        let runs = segments("F-0001 মোঃ আব্দুর রহিম (Farmer)");
        assert!(runs.iter().any(|(bn, text)| *bn && text.contains("আব্দুর")));
        assert!(runs
            .iter()
            .any(|(bn, text)| !*bn && text.contains("F-0001")));
    }

    #[test]
    fn clusters_do_not_split_conjuncts() {
        assert_eq!(clusters("ক্ষ্মা"), vec!["ক্ষ্মা".to_string()]);
        assert_eq!(clusters("কৃষি"), vec!["কৃ".to_string(), "ষি".to_string()]);
    }

    #[test]
    fn party_date_time_cell_fits_one_line_at_twelve() {
        // Regression (CI 2026-12-30): at 12 o'clock the Bangla time
        // suffix made every date cell wrap, doubling row height and
        // ballooning an 80-row ledger from 2 pages to 3. The cell
        // must fit one line in every locale and date format.
        for locale in [PdfLocale::English, PdfLocale::Bangla] {
            for date_format in [
                "d-mmm-yy",
                "d-mmm-yyyy",
                "yyyy-mm-dd",
                "dd/mm/yyyy",
                "dd-mm-yyyy",
            ] {
                let options = PdfOptions {
                    locale,
                    date_format: date_format.to_string(),
                    ..PdfOptions::english()
                };
                for hour in [0, 11, 12, 23] {
                    let cell = format!(
                        "{} {}",
                        format_date("2026-12-31", &options),
                        format_time(hour, 31, &options)
                    );
                    assert_eq!(
                        wrap(&cell, PARTY_DATE_COL_W - 8.0, Weight::Regular, 8.5).len(),
                        1,
                        "date cell wraps: {cell:?}"
                    );
                }
            }
        }
    }

    #[test]
    fn filename_keeps_bangla_name() {
        assert_eq!(filename_part("রহিম ট্রেডার্স"), "রহিম-ট্রেডার্স");
    }
}
