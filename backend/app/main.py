from fastapi import FastAPI

from .routers import floor, jobs, schedule, shop

app = FastAPI(title="ShopPlan")
app.include_router(shop.router)
app.include_router(jobs.router)
app.include_router(schedule.router)
app.include_router(floor.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
