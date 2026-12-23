from fastapi import FastAPI

from app import __version__
from app.routers import health, optimize

app = FastAPI(
    title="FleetFlow Route Engine",
    version=__version__,
    description="AI route optimizer (OR-Tools VRPTW).",
)
app.include_router(health.router)
app.include_router(optimize.router)
