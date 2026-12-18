from pathlib import Path

from fastapi.staticfiles import StaticFiles
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from sqlalchemy import text

from database import engine
import auth
import tickets

app = FastAPI(title="Building Desk")
app.include_router(auth.router)
app.include_router(tickets.router)


@app.get("/health")
def health():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    # Keep passwords and other submitted values out of error responses.
    errors = [{"loc": e["loc"], "msg": e["msg"]} for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": errors})


# The hosted image includes the compiled portal. Local development uses Vite.
portal = Path(__file__).with_name("portal")
if portal.is_dir():
    app.mount("/", StaticFiles(directory=portal, html=True), name="portal")
