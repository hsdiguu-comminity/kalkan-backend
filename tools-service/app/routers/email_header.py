from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.schemas.risk import RiskResponse
from app.services.email_header import analyze_email_headers

router = APIRouter(prefix="/email-header", tags=["Email Header Analysis"])


class EmailHeaderRequest(BaseModel):
    raw_header: str = Field(
        ..., min_length=10, description="E-posta kaynak kodundaki ham başlık"
    )


@router.post("/analyze", response_model=RiskResponse)
def analyze_header_endpoint(payload: EmailHeaderRequest) -> RiskResponse:
    try:
        result = analyze_email_headers(payload.raw_header)
        return RiskResponse(**result)
    except Exception as e:
        raise HTTPException(
            status_code=400, detail=f"Başlık analizi sırasında hata: {str(e)}"
        ) from e