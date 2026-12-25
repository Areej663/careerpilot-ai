from fastapi import APIRouter

from app.services.llm_service import ai_status

router = APIRouter()


@router.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "CareerPilot AI",
        # ai_configured/provider/model only — never the API key.
        **ai_status(),
    }
