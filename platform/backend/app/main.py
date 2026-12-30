import os

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .api.catalog import router as catalog_router
from .api.identity import router as identity_router
from .api.inference import router as inference_router
from .api.replay import router as replay_router
from .api.router import router

cloud = os.getenv("LENDING_CLOUD") == "1" or bool(os.getenv("RENDER"))
app = FastAPI(
    title="AI Consumer Lending Platform", openapi_url=None if cloud else "/openapi.json"
)


@app.middleware("http")
async def private_response(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


app.include_router(router)
app.include_router(identity_router)

app.include_router(replay_router)

app.include_router(inference_router)

app.include_router(catalog_router)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422, content={"detail": "Dữ liệu gửi lên không hợp lệ."}
    )
