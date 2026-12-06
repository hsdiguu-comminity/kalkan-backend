from pydantic import BaseModel, Field
from typing import List, Optional, Literal

class RiskResponse(BaseModel):
    risk_level: Literal["Düşük", "Orta", "Yüksek", "Kritik", "Bilinmiyor"] = Field(
        ..., description="Hesaplanan risk seviyesi"
    )
    reasons: List[str] = Field(
        default_factory=list, description="Risk seviyesinin gerekçeleri ve tespit edilen bulgular"
    )
    details: Optional[dict] = Field(
        default=None, description="Ham doğrulama ve analiz detayları"
    )