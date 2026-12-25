from fastapi import FastAPI

from app import __version__
from app.routers import constraints, health, optimize, summary

app = FastAPI(
    title="FleetFlow Route Engine",
    version=__version__,
    description="AI route optimizer (OR-Tools VRPTW).",
)
app.include_router(health.router)
app.include_router(optimize.router)
app.include_router(constraints.router)
app.include_router(summary.router)
