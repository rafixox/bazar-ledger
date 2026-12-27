use bazar_application::{
    Dashboard, ItemActivity, LedgerEntryView, PartyView, PaymentView, SaleView, StoreProfile,
};

const LINES_PER_PAGE: usize = 46;
const MAX_LINE_CHARS: usize = 112;

fn pdf_text(value: &str) -> String {
    let mut text = String::new();
    for ch in value.chars() {
        match ch {
            '(' | ')' | '\\' => {
                text.push('\\');
                text.push(ch);
            }
            '\u{20}'..='\u{7e}' => text.push(ch),
            _ => text.push('?'),
        }
    }
    text
}

fn wrap_line(value: &str) -> Vec<String> {
    let mut wrapped = Vec::new();
    let mut current = String::new();
    for word in value.split_whitespace() {
        if current.is_empty() {
            current = word.to_string();
        } else if current.chars().count() + 1 + word.chars().count() <= MAX_LINE_CHARS {
            current.push(' ');
            current.push_str(word);
        } else {
            wrapped.push(current);
            current = word.to_string();
        }
        while current.chars().count() > MAX_LINE_CHARS {
            let head: String = current.chars().take(MAX_LINE_CHARS).collect();
            let tail: String = current.chars().skip(MAX_LINE_CHARS).collect();
            wrapped.push(head);
            current = tail;
        }
    }
    if !current.is_empty() || wrapped.is_empty() {
        wrapped.push(current);
    }
    wrapped
}

fn has_non_latin(value: &str) -> bool {
    value.chars().any(|ch| !('\u{20}'..='\u{7e}').contains(&ch))
}

fn render_pdf(title: &str, lines: &[String]) -> Vec<u8> {
    let wrapped: Vec<String> = lines.iter().flat_map(|line| wrap_line(line)).collect();
    let pages: Vec<&[String]> = if wrapped.is_empty() {
        vec![&[]]
    } else {
        wrapped.chunks(LINES_PER_PAGE).collect()
    };
    let page_count = pages.len();
    let font_id = 3 + page_count * 2;
    let mut objects: Vec<Vec<u8>> = Vec::new();
    objects.push(b"<< /Type /Catalog /Pages 2 0 R >>".to_vec());
    let kids = (0..page_count)
        .map(|index| format!("{} 0 R", 3 + index * 2))
        .collect::<Vec<_>>()
        .join(" ");
    objects.push(format!("<< /Type /Pages /Kids [{kids}] /Count {page_count} >>").into_bytes());
    for (index, page_lines) in pages.iter().enumerate() {
        let content_id = 4 + index * 2;
        objects.push(
            format!(
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 {font_id} 0 R >> >> /Contents {content_id} 0 R >>"
            )
            .into_bytes(),
        );
        let mut content = String::from("BT /F1 16 Tf 48 794 Td ");
        content.push_str(&format!("({}) Tj /F1 10 Tf 0 -26 Td ", pdf_text(title)));
        for line in page_lines.iter() {
            content.push_str(&format!("({}) Tj 0 -15 Td ", pdf_text(line)));
        }
        content.push_str(&format!(
            "/F1 8 Tf 0 -24 Td (Bazar Ledger - page {} of {}) Tj ET",
            index + 1,
            page_count
        ));
        objects.push(
            format!(
                "<< /Length {} >>\nstream\n{}\nendstream",
                content.len(),
                content
            )
            .into_bytes(),
        );
    }
    objects.push(
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
            .to_vec(),
    );

    let mut pdf = Vec::from(&b"%PDF-1.4\n"[..]);
    let mut offsets = Vec::new();
    for (index, object) in objects.iter().enumerate() {
        offsets.push(pdf.len());
        pdf.extend_from_slice(format!("{} 0 obj\n", index + 1).as_bytes());
        pdf.extend_from_slice(object);
        pdf.extend_from_slice(b"\nendobj\n");
    }
    let xref = pdf.len();
    pdf.extend_from_slice(format!("xref\n0 {}\n", objects.len() + 1).as_bytes());
    pdf.extend_from_slice(b"0000000000 65535 f \n");
    for offset in offsets {
        pdf.extend_from_slice(format!("{offset:010} 00000 n \n").as_bytes());
    }
    pdf.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n",
            objects.len() + 1
        )
        .as_bytes(),
    );
    pdf
}

fn store_lines(store: Option<&StoreProfile>) -> Vec<String> {
    let mut lines = Vec::new();
    if let Some(store) = store {
        lines.push(store.store_name.clone());
        let mut contact = Vec::new();
        if let Some(phone) = &store.phone {
            contact.push(phone.clone());
        }
        if let Some(address) = &store.address {
            contact.push(address.clone());
        }
        if !contact.is_empty() {
            lines.push(contact.join(" | "));
        }
        lines.push(String::new());
    }
    lines
}

pub fn daily_summary_pdf(
    store: Option<&StoreProfile>,
    dashboard: &Dashboard,
    sales: &[SaleView],
    payments: &[PaymentView],
    activity: &[ItemActivity],
) -> Vec<u8> {
    let mut lines = store_lines(store);
    lines.extend([
        format!("Business date: {}", dashboard.business_date),
        format!("Turnover (BDT): {}", dashboard.turnover),
        format!("Received from wholesalers (BDT): {}", dashboard.received),
        format!("Paid to farmers (BDT): {}", dashboard.paid),
        format!("Farmer payable (BDT): {}", dashboard.farmer_payable),
        format!(
            "Wholesaler outstanding (BDT): {}",
            dashboard.wholesaler_outstanding
        ),
        format!("Posted sales: {}", dashboard.sale_count),
        String::new(),
        "Sales".to_string(),
    ]);
    if sales.is_empty() {
        lines.push("No sales recorded for this date.".to_string());
    }
    for sale in sales {
        lines.push(format!(
            "{} -> {} : {} BDT ({})",
            sale.farmer_name,
            sale.wholesaler_name,
            sale.total,
            match sale.status {
                bazar_domain::RecordStatus::Posted => "posted",
                bazar_domain::RecordStatus::Voided => "voided",
            }
        ));
        for line in &sale.lines {
            lines.push(format!(
                "    {} {} x {} = {} BDT",
                line.quantity, line.item_name, line.unit_price, line.line_total
            ));
        }
    }
    lines.push(String::new());
    lines.push("Payments and receipts".to_string());
    if payments.is_empty() {
        lines.push("No payments recorded for this date.".to_string());
    }
    for payment in payments {
        lines.push(format!(
            "{} : {} BDT ({}, {})",
            payment.party_name,
            payment.amount,
            payment.method,
            match payment.status {
                bazar_domain::RecordStatus::Posted => "posted",
                bazar_domain::RecordStatus::Voided => "voided",
            }
        ));
    }
    lines.push(String::new());
    lines.push("Item activity by unit".to_string());
    for row in activity {
        lines.push(format!(
            "{}: {} {} in {} sale(s) = {} BDT",
            row.item_name, row.quantity, row.unit_name, row.sale_count, row.total
        ));
    }
    if sales.iter().any(|sale| {
        has_non_latin(&sale.farmer_name)
            || has_non_latin(&sale.wholesaler_name)
            || sale.lines.iter().any(|line| has_non_latin(&line.item_name))
    }) || payments
        .iter()
        .any(|payment| has_non_latin(&payment.party_name))
        || activity
            .iter()
            .any(|row| has_non_latin(&row.item_name) || has_non_latin(&row.unit_name))
    {
        lines.push(String::new());
        lines.push("Note: PDF uses a Latin font; non-Latin names appear as ? here.".to_string());
        lines.push("Full names remain in the app and CSV export.".to_string());
    }
    render_pdf(
        &format!("Bazar Ledger daily summary - {}", dashboard.business_date),
        &lines,
    )
}

pub fn party_ledger_pdf(
    store: Option<&StoreProfile>,
    party: &PartyView,
    entries: &[LedgerEntryView],
) -> Vec<u8> {
    let mut lines = store_lines(store);
    lines.extend(vec![
        format!("Party: {} {}", party.code, party.name),
        format!(
            "Kind: {}",
            match party.kind {
                bazar_domain::PartyKind::Farmer => "Farmer",
                bazar_domain::PartyKind::Wholesaler => "Wholesaler",
            }
        ),
    ]);
    if let Some(phone) = &party.phone {
        lines.push(format!("Phone: {phone}"));
    }
    if let Some(address) = &party.address {
        lines.push(format!("Village / address: {address}"));
    }
    lines.push(format!("Current balance (BDT): {}", party.balance));
    lines.push(String::new());
    lines.push(
        "Date        Movement                         Amount (BDT)   Balance (BDT)".to_string(),
    );
    if entries.is_empty() {
        lines.push("No ledger entries yet.".to_string());
    }
    for entry in entries {
        lines.push(format!(
            "{}  {:<32} {:>12} {:>14}",
            entry.business_date, entry.movement_type, entry.amount, entry.running_balance
        ));
    }
    if has_non_latin(&party.name)
        || party.address.as_deref().is_some_and(has_non_latin)
        || party.phone.as_deref().is_some_and(has_non_latin)
    {
        lines.push(String::new());
        lines.push("Note: PDF uses a Latin font; non-Latin names appear as ? here.".to_string());
        lines.push("Full names remain in the app and CSV export.".to_string());
    }
    render_pdf(
        &format!("Bazar Ledger party ledger - {} {}", party.code, party.name),
        &lines,
    )
}
