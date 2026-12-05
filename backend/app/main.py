from fastapi import FastAPI

from .routers import shop

app = FastAPI(title="ShopPlan")
app.include_router(shop.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
