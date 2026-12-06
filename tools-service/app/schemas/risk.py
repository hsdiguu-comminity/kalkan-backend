from typing import Literal

from pydantic import BaseModel, Field


class RiskResponse(BaseModel):
    risk_level: Literal["low", "medium", "high", "critical"] = Field(
        ..., description="Hesaplanan risk seviyesi"
    )
    reasons: list[str] = Field(
        default_factory=list,
        description="Risk seviyesinin gerekçeleri ve tespit edilen bulgular",
    )
    details: dict | None = Field(
        default=None, description="Ham doğrulama ve analiz detayları"
    )