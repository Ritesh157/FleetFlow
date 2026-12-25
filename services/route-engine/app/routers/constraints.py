from fastapi import APIRouter, HTTPException

from app.llm import LLMError, LLMNotConfiguredError, get_llm_client
from app.llm.constraint_parser import parse_constraints
from app.schemas import ParseConstraintsRequest, ParseConstraintsResponse

router = APIRouter(tags=["constraints"])


@router.post(
    "/constraints/parse",
    response_model=ParseConstraintsResponse,
    summary="Parse free-text delivery constraints into structured rules",
)
async def parse(req: ParseConstraintsRequest) -> ParseConstraintsResponse:
    try:
        return await parse_constraints(get_llm_client(), req.text, req.stop_ids)
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail="LLM is not configured") from exc
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
