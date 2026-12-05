from fastapi import FastAPI

from .routers import jobs, shop

app = FastAPI(title="ShopPlan")
app.include_router(shop.router)
app.include_router(jobs.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
