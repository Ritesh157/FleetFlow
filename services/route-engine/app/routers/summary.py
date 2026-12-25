from fastapi import APIRouter

from app.llm import LLMNotConfiguredError, get_llm_client
from app.llm.route_summary import summarize_route
from app.schemas import SummarizeRouteRequest, SummarizeRouteResponse

router = APIRouter(tags=["summary"])


@router.post(
    "/routes/summary",
    response_model=SummarizeRouteResponse,
    summary="Plain-language summary of an optimized route (template fallback if LLM is down)",
)
async def summary(req: SummarizeRouteRequest) -> SummarizeRouteResponse:
    try:
        client = get_llm_client()
    except LLMNotConfiguredError:
        client = None
    return await summarize_route(client, req.stops, req.result)
