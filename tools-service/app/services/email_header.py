import email
from email import policy
import re
from typing import Any


def analyze_email_headers(raw_headers: str) -> dict[str, Any]:
    """E-posta başlıklarını ayrıştırarak SPF, DKIM, DMARC ve kimlik sahtekarlığı kontrollerini yapar."""
    msg = email.message_from_string(raw_headers, policy=policy.default)

    auth_results = msg.get("Authentication-Results", "").lower()
    received_spf = msg.get("Received-SPF", "").lower()

    reasons: list[str] = []
    risk_score = 0  # 0: Düşük, 1-2: Orta, 3+: Yüksek/Kritik
    details: dict[str, Any] = {}

    from_header = msg.get("From", "")
    reply_to = msg.get("Reply-To", "")
    return_path = msg.get("Return-Path", "")

    details["from"] = from_header
    details["reply_to"] = reply_to
    details["return_path"] = return_path

    # SPF Kontrolü
    if "spf=fail" in auth_results or "fail" in received_spf:
        reasons.append("SPF doğrulaması başarısız (Sender Spoofing şüphesi).")
        risk_score += 2
    elif "spf=pass" in auth_results or "pass" in received_spf:
        details["spf"] = "pass"

    # DKIM Kontrolü
    if "dkim=fail" in auth_results:
        reasons.append("DKIM imzası doğrulanamadı veya geçersiz.")
        risk_score += 2
    elif "dkim=pass" in auth_results:
        details["dkim"] = "pass"

    # DMARC Kontrolü
    if "dmarc=fail" in auth_results:
        reasons.append("DMARC politikası ihlal edildi.")
        risk_score += 2
    elif "dmarc=pass" in auth_results:
        details["dmarc"] = "pass"

    # Gönderici ve Dönüş Adresi Tutarsızlığı
    from_match = re.search(r"@([\w.-]+)", from_header)
    return_match = re.search(r"@([\w.-]+)", return_path)
    if from_match and return_match:
        from_domain = from_match.group(1).lower()
        return_domain = return_match.group(1).lower()
        if from_domain != return_domain:
            reasons.append(
                f"Gönderici alan adı ({from_domain}) ile dönüş yolu ({return_domain}) uyuşmuyor."
            )
            risk_score += 2

    if risk_score >= 3:
        risk_level = "high"
    elif risk_score >= 1:
        risk_level = "medium"
    else:
        risk_level = "low"
        if not reasons:
            reasons.append("Tüm güvenlik başlıkları geçerli görünüyor.")

    return {
        "risk_level": risk_level,
        "reasons": reasons,
        "details": details,
    }