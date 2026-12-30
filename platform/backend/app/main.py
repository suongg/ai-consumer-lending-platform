from fastapi import FastAPI

from .api.catalog import router as catalog_router
from .api.inference import router as inference_router
from .api.replay import router as replay_router
from .api.router import router

app = FastAPI(title="AI Consumer Lending Platform")
app.include_router(router)

app.include_router(replay_router)

app.include_router(inference_router)

app.include_router(catalog_router)
