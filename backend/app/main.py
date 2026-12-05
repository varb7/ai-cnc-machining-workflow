import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import backup
from .routers import backplot, files, floor, jobs, parts, schedule, shop, templates


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(backup.daily())
    yield
    task.cancel()


app = FastAPI(title="ShopPlan", lifespan=lifespan)
app.include_router(shop.router)
app.include_router(jobs.router)
app.include_router(schedule.router)
app.include_router(floor.router)
app.include_router(parts.router)
app.include_router(templates.router)
app.include_router(files.router)
app.include_router(backplot.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
