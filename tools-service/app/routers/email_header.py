from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.schemas.risk import RiskResponse
from app.services.email_header import analyze_email_headers

router = APIRouter(prefix="/email-header", tags=["Email Header Analysis"])

class EmailHeaderRequest(BaseModel):
    raw_headers: str = Field(..., min_length=10, description="Analiz edilecek ham e-posta başlığı")

@router.post("/analyze", response_model=RiskResponse)
async def analyze_header(request: EmailHeaderRequest):
    try:
        result = analyze_email_headers(request.raw_headers)
        return RiskResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Başlık analizi sırasında hata: {str(e)}")