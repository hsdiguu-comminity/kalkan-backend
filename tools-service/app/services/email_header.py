import email
from email import policy
import re
from typing import Dict, Any, List

def analyze_email_headers(raw_headers: str) -> Dict[str, Any]:
    """
    E-posta başlıklarını ayrıştırarak SPF, DKIM, DMARC ve kimlik sahtekarlığı kontrollerini yapar.
    """
    msg = email.message_from_string(raw_headers, policy=policy.default)
    
    from_header = msg.get("From", "")
    return_path = msg.get("Return-Path", "")
    auth_results = msg.get("Authentication-Results", "").lower()
    received_spf = msg.get("Received-SPF", "").lower()
    
    reasons: List[str] = []
    risk_score = 0  # 0: Düşük, 1-2: Orta, 3+: Yüksek/Kritik
    
    # SPF Kontrolü
    if "spf=pass" in auth_results or "pass" in received_spf:
        reasons.append("SPF doğrulaması başarılı (Gönderici sunucu yetkili).")
    elif "spf=fail" in auth_results or "fail" in received_spf:
        reasons.append("SPF doğrulaması BAŞARISIZ: Gönderici sunucu e-posta atmaya yetkili değil.")
        risk_score += 2
    elif "spf=softfail" in auth_results or "softfail" in received_spf:
        reasons.append("SPF şüpheli (Softfail).")
        risk_score += 1
    else:
        reasons.append("SPF kaydı veya sonucu tespit edilemedi.")
        risk_score += 1

    # DKIM Kontrolü
    if "dkim=pass" in auth_results:
        reasons.append("DKIM imzası geçerli (E-posta içeriği yolda değiştirilmemiş).")
    elif "dkim=fail" in auth_results:
        reasons.append("DKIM imzası GEÇERSİZ: Mesaj içeriği manipüle edilmiş olabilir.")
        risk_score += 2
    else:
        reasons.append("Geçerli bir DKIM imzası bulunamadı.")
        risk_score += 1

    # DMARC Kontrolü
    if "dmarc=pass" in auth_results:
        reasons.append("DMARC politikası doğrulandı.")
    elif "dmarc=fail" in auth_results:
        reasons.append("DMARC doğrulaması BAŞARISIZ.")
        risk_score += 2

    # Gönderici Tutarsızlığı (Spoofing) Kontrolü
    from_email_match = re.search(r'<([^>]+)>', from_header)
    from_addr = from_email_match.group(1) if from_email_match else from_header
    
    return_email_match = re.search(r'<([^>]+)>', return_path)
    return_addr = return_email_match.group(1) if return_email_match else return_path

    if from_addr and return_addr:
        from_domain = from_addr.split("@")[-1].strip().lower()
        return_domain = return_addr.split("@")[-1].strip().lower()
        if from_domain != return_domain:
            reasons.append(f"Gönderici alan adı ({from_domain}) ile dönüş yolu ({return_domain}) uyuşmuyor.")
            risk_score += 2

    # Nihai risk seviyesi belirleme
    if risk_score >= 4:
        risk_level = "Kritik"
    elif risk_score >= 2:
        risk_level = "Yüksek"
    elif risk_score == 1:
        risk_level = "Orta"
    else:
        risk_level = "Düşük"

    return {
        "risk_level": risk_level,
        "reasons": reasons,
        "details": {
            "from": from_header,
            "return_path": return_path,
            "auth_results": auth_results
        }
    }