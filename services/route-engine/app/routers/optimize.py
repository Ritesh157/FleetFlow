from fastapi import APIRouter, HTTPException

from app.fallback import solve_with_fallback
from app.schemas import OptimizeRequest, OptimizeResponse
from app.solver import SolverError

router = APIRouter(tags=["optimize"])


@router.post("/optimize", response_model=OptimizeResponse, summary="Solve a VRPTW route")
def optimize(req: OptimizeRequest) -> OptimizeResponse:
    # Sync handler: FastAPI runs it in a worker thread so the event loop isn't blocked.
    try:
        return solve_with_fallback(req)
    except SolverError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
